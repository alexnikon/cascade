// Package frontend embeds the compiled web UI into the binary.
//
// The //go:embed directive packs the entire www/ subtree at compile time,
// so the binary is fully self-contained and requires no external files at
// runtime (Phase 2 ISO goal).
package frontend

import (
	"bytes"
	"embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"html/template"
	"io/fs"
	"net/http"
	"strings"
)

//go:embed all:www all:templates
var assets embed.FS

var requiredTemplateNames = []string{
	"base",
	"header",
	"firewall-banner",
	"notifications",
	"firewall-toolbar",
}

var pageTemplate = template.Must(parseTemplates(assets))

type buildAssets struct {
	Entry string
	CSS   []string
}

func readBuildAssets(fsys fs.FS) (buildAssets, error) {
	data, err := fs.ReadFile(fsys, "www/build/manifest.json")
	if errors.Is(err, fs.ErrNotExist) {
		return buildAssets{}, fmt.Errorf("Vite assets missing (run npm ci --prefix internal/frontend and npm run --prefix internal/frontend build before go build): %w", err)
	}
	if err != nil {
		return buildAssets{}, err
	}
	var manifest map[string]struct {
		File string   `json:"file"`
		CSS  []string `json:"css"`
	}
	if err := json.Unmarshal(data, &manifest); err != nil {
		return buildAssets{}, err
	}
	entry := manifest["src/main.js"]
	for _, file := range append([]string{entry.File}, entry.CSS...) {
		if !fs.ValidPath(file) || !strings.HasPrefix(file, "assets/") {
			return buildAssets{}, fmt.Errorf("invalid Vite asset path %q", file)
		}
		if _, err := fs.Stat(fsys, "www/build/"+file); err != nil {
			return buildAssets{}, err
		}
	}
	return buildAssets{Entry: entry.File, CSS: entry.CSS}, nil
}

var frontendBuild, frontendBuildErr = readBuildAssets(assets)

func parseTemplates(fsys fs.FS) (*template.Template, error) {
	tmpl := template.New("frontend").Delims("[[", "]]").Funcs(template.FuncMap{
		"sidebarLogo": func(dark bool) (template.URL, error) {
			path := "www/img/logo.svg"
			if dark {
				path = "www/img/logo-dark.svg"
			}
			svg, err := fs.ReadFile(fsys, path)
			if err != nil {
				return "", err
			}
			return template.URL("data:image/svg+xml;base64," + base64.StdEncoding.EncodeToString(svg)), nil
		},
	})
	// The explicit patterns keep the public www/ asset tree separate from
	// the server-side template sources.
	parsed, err := tmpl.ParseFS(fsys,
		"templates/*.html",
		"templates/components/*.html",
	)
	if err != nil {
		return nil, err
	}
	for _, name := range requiredTemplateNames {
		if parsed.Lookup(name) == nil {
			return nil, fmt.Errorf("frontend template %q is not defined", name)
		}
	}
	return parsed, nil
}

// RenderIndex renders the complete frontend document from the embedded
// templates. Vue's {{ ... }} expressions remain literal because Go templates
// use the alternate [[ ... ]] delimiters above.
func RenderIndex() ([]byte, error) {
	if frontendBuildErr != nil {
		return nil, fmt.Errorf("read frontend build: %w", frontendBuildErr)
	}
	return renderIndex(frontendBuild)
}

func renderIndex(build buildAssets) ([]byte, error) {
	var rendered bytes.Buffer
	if err := pageTemplate.ExecuteTemplate(&rendered, "base", build); err != nil {
		return nil, err
	}
	return rendered.Bytes(), nil
}

// FS returns an http.FileSystem rooted at the embedded www/ directory.
// The "www/" prefix is stripped so files are served at their natural paths
// (e.g. "www/js/app.js" → "/js/app.js").
func FS() http.FileSystem {
	sub, err := fs.Sub(assets, "www")
	if err != nil {
		// Should never happen: "www" is always present (embed directive).
		panic("frontend: failed to sub embedded FS: " + err.Error())
	}
	return http.FS(sub)
}
