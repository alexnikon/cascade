#!/usr/bin/env bash
# Verify keepalive ranges against the pinned AWG runtime in an isolated container.
set -euo pipefail

repo_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
test_dir="$(mktemp -d)"
trap 'rm -rf "$test_dir"' EXIT

cd "$repo_dir"
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go test -c -o "$test_dir/tunnel.test" ./internal/tunnel

for protocol in 2.0 3.1; do
  docker run --rm --platform linux/amd64 --cap-add NET_ADMIN --device /dev/net/tun \
    --mount "type=bind,source=${test_dir}/tunnel.test,target=/tests/tunnel.test,readonly" \
    --env CASCADE_AWG_KEEPALIVE_TEST=1 --env CASCADE_AWG_KEEPALIVE_PROTOCOL="$protocol" \
    --entrypoint /tests/tunnel.test \
    amneziavpn/amneziawg-go:3.1.20261116@sha256:e6ac67745f024e3e41a4897b8e72f090cd15c375e42c7e3e6f9c981e057edafd \
    -test.run '^TestKeepaliveRangeRuntime$' -test.v -test.timeout 60s
done
