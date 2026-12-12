# ============================================================
# Cascade — Go/Fiber build
# ============================================================
# Compile frontend assets on the builder's architecture.
FROM --platform=$BUILDPLATFORM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS frontend-builder
WORKDIR /app/internal/frontend
COPY internal/frontend/package.json internal/frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY internal/frontend/vite.config.mjs ./
COPY internal/frontend/src/ ./src/
COPY internal/frontend/templates/ ./templates/
COPY internal/frontend/www/js/ ./www/js/
RUN npm run build

# Build the Go binary with the generated frontend assets.
FROM --platform=$BUILDPLATFORM golang:1.27.5-alpine@sha256:373193bcdbf03ded14f4fce730caddd5fd877bebf719d7829c50a75589e45c8d AS builder

WORKDIR /app

# Cache dependency downloads independently of application source changes.
COPY go.mod go.sum ./
RUN go mod download
COPY cmd/ ./cmd/
COPY internal/ ./internal/
COPY --from=frontend-builder /app/internal/frontend/www/build/ ./internal/frontend/www/build/

# Version metadata injected at build time so the binary knows its own version.
# ARG VERSION defaults to "dev" for local builds without explicit --build-arg.
# CI passes the git tag (e.g. "v1.2.3") and short commit hash.
ARG TARGETOS
ARG TARGETARCH
ARG VERSION=dev
ARG GIT_COMMIT=unknown

# Build static binary.
# CGO_ENABLED=0: fully static binary, no libc dependency.
# -ldflags="-s -w": strip debug symbols → smaller binary.
RUN CGO_ENABLED=0 GOOS=${TARGETOS} GOARCH=${TARGETARCH} go build -mod=readonly \
    -ldflags="-s -w \
      -X github.com/alexnikon/cascade/internal/version.Version=${VERSION} \
      -X github.com/alexnikon/cascade/internal/version.GitCommit=${GIT_COMMIT}" \
    -o cascade \
    ./cmd/cascade

# Use the upstream AWG binaries with a current Alpine runtime.
FROM amneziavpn/amneziawg-go:3.1.20261116@sha256:e6ac67745f024e3e41a4897b8e72f090cd15c375e42c7e3e6f9c981e057edafd AS awg-runtime

FROM alpine:3.25@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc
COPY --from=awg-runtime /usr/bin/amneziawg-go /usr/bin/awg /usr/bin/awg-quick /usr/bin/
RUN ln -s awg /usr/bin/wg && ln -s awg-quick /usr/bin/wg-quick

# Reduce Go heap RSS on hosts with transparent huge pages enabled.
ENV GODEBUG=disablethp=1

# The official image checks the fork's platform-neutral release manifest.
# Operators can override this value or set it to an empty string.

RUN awg --version | grep -F 'amneziawg-tools v3.1.20260812'

HEALTHCHECK --interval=1m --timeout=5s --retries=3 \
    CMD /usr/bin/timeout 5s /bin/sh -c "/usr/bin/wg show | /bin/grep -q interface || exit 1"

# Runtime dependencies:
# - dumb-init: proper PID 1 signal handling
# - iptables / iptables-legacy: firewall management
# - iproute2: ip route/rule commands
# - ipset: alias ipsets for firewall rules
# NOTE: no node, no libstdc++, no libgcc — Go binary is static
RUN apk add --no-cache \
    bash \
    dumb-init \
    nftables=1.1.7-r1 \
    libnftnl=1.3.2-r0 \
    libmnl=1.0.5-r2 \
    iptables \
    iptables-legacy \
    iproute2 \
    ipset \
    sqlite \
    kmod \
    conntrack-tools \
    iperf3 \
    iputils-ping \
    traceroute \
    mtr \
    coreutils

# Use iptables-legacy as default iptables.
# Alpine does not provide update-alternatives; that command belongs to dpkg/Debian.
RUN mkdir -p /usr/local/sbin && \
    for tool in iptables iptables-restore iptables-save; do \
      legacy=iptables-legacy${tool#iptables}; \
      target="$(command -v "$legacy")" && ln -sf "$target" "/usr/local/sbin/$tool" || exit 1; \
    done && iptables --version | grep -F '(legacy)'

# Copy the static Go binary and entrypoint from build stage
COPY --from=builder /app/cascade /usr/local/bin/cascade
COPY entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

# Data directory (mapped via volume in docker-compose)
RUN mkdir -p /etc/wireguard/data

# entrypoint.sh:
#   - enables ip_forward / src_valid_mark in this netns
#   - if WAIT_FOR_NETWORK=1: waits for a default route (OVS isolated mode)
#   - then exec's cascade
CMD ["/usr/bin/dumb-init", "/usr/local/bin/entrypoint.sh", "--data-dir", "/etc/wireguard/data"]
