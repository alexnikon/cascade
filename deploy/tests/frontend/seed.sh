#!/usr/bin/env bash
set -euo pipefail

case "${1:-}" in
  current|dev) project="cascade-frontend-$1" ;;
  *) echo "Usage: bash deploy/tests/frontend/seed.sh current|dev" >&2; exit 2 ;;
esac

# Fixed project and service labels restrict the fixture to the preview containers.
container=$(docker ps --filter "label=com.docker.compose.project=$project" \
  --filter "label=com.docker.compose.service=cascade-optimization" --format '{{.ID}}')
if [[ ! "$container" =~ ^[0-9a-f]{12}$ ]]; then
  echo "Expected one running preview container for $project" >&2
  exit 1
fi

docker exec -i "$container" sqlite3 -batch -bail /etc/wireguard/data/cascade.db \
  < "$(dirname "$0")/seed.sql"

# Interfaces and peers are loaded into memory on startup.
docker restart "$container" >/dev/null
