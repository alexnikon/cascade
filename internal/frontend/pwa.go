package frontend

import (
	"crypto/sha256"
	"fmt"
	"io/fs"
	"sync"
)

var serviceWorker = sync.OnceValues(func() ([]byte, error) {
	return renderServiceWorker(assets)
})

// ServiceWorker returns the worker with a fingerprint of the embedded frontend.
// Browsers compare the script bytes when checking for an updated worker.
func ServiceWorker() ([]byte, error) {
	return serviceWorker()
}

func renderServiceWorker(fsys fs.FS) ([]byte, error) {
	script, err := fs.ReadFile(fsys, "www/sw.js")
	if err != nil {
		return nil, err
	}

	fingerprint := sha256.New()
	for _, root := range []string{"templates", "www"} {
		err := fs.WalkDir(fsys, root, func(path string, entry fs.DirEntry, err error) error {
			if err != nil || entry.IsDir() {
				return err
			}
			data, err := fs.ReadFile(fsys, path)
			if err != nil {
				return err
			}
			fmt.Fprintf(fingerprint, "%q %d\n", path, len(data))
			fingerprint.Write(data)
			return nil
		})
		if err != nil {
			return nil, err
		}
	}
	return fmt.Appendf(script, "\n// Embedded frontend %x\n", fingerprint.Sum(nil)), nil
}
