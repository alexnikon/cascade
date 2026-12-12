# Cascade frontend preview

Run these commands from the repository root. Both previews use Linux x86-64 Docker images and bind to loopback. Docker Desktop can run them on Apple Silicon through emulation. Each Compose project has a separate network and data volume.

| Preview | URL | Image |
| --- | --- | --- |
| Current | <http://127.0.0.1:18445> | `cascade:frontend-current-8e53694` |
| Dev | <http://127.0.0.1:18446> | `cascade:frontend-dev-local` |

If the Current image is missing, build the reference source using a temporary checkout of commit `8e53694` and run this command from that checkout.

```sh
docker build --platform linux/amd64 --build-arg GIT_COMMIT=8e53694 \
  -t cascade:frontend-current-8e53694 .
```

Start both previews from the dev checkout.

```sh
CASCADE_PREVIEW_IMAGE=cascade:frontend-current-8e53694 \
CASCADE_PREVIEW_CONTAINER=cascade-frontend-current \
  docker compose -p cascade-frontend-current -f deploy/tests/frontend/compose.yml up -d --no-build --wait

CASCADE_PREVIEW_IMAGE=cascade:frontend-dev-local \
CASCADE_PREVIEW_CONTAINER=cascade-frontend-dev CASCADE_PREVIEW_PORT=18446 \
  docker compose -p cascade-frontend-dev -f deploy/tests/frontend/compose.yml up -d --build --wait
```

The Dev image now includes the Vue 3 and Vite shell. The Current image remains on the reference frontend for comparison. Rebuilding Dev preserves its existing local data volume.

Load the standard fixture. The script restarts its preview so the tunnel manager reads the seeded records. Allow health checks to recover before opening the browser.

```sh
bash deploy/tests/frontend/seed.sh current
bash deploy/tests/frontend/seed.sh dev
```

The fixture inserts 8 interfaces, 50 peers, 5 gateways, 1 gateway group, 30 firewall rules, 15 aliases plus Cascade's built-in group, 15 routes, and 10 NAT rules. It adds a day of synthetic history. Interfaces and gateway monitoring are disabled. Data is for UI checks and contains no real peer keys. The default Dashboard layout can be edited in the app. Select the seeded wg81 series in graph settings to inspect traffic history.

On a fresh volume, create a local admin in the first-run screen. The two previews have independent users and sessions. For a full reset, stop the intended Compose project and remove its dedicated `cascade-frontend-current_optimization-data` or `cascade-frontend-dev_optimization-data` volume, then start and seed that project again. Resetting the volume deletes its local admin and UI changes.

Run the baseline test suites with `node --test internal/frontend/*_test.mjs` and `go test ./internal/frontend ./internal/api ./internal/db ./internal/metrics`. Check the worker in a browser with service workers enabled. Confirm the first-run screen, manifest, worker control, cached CSS when offline, and a network failure when fetching the session offline.

The phase-one run passed all 180 JavaScript tests and the four Go package suites. Chrome passed the first-run and service worker checks on both origins. Health and fixture counts were verified through the API on both instances, including 95 traffic history points in the 24-hour window. Both images reported `linux/amd64`.

Docker Desktop reported unsupported nftables and ipset operations during fixture startup. Use this preview for frontend and API checks. Packet forwarding, kernel firewall behavior, and installed iOS PWA behavior require separate environments for acceptance.
