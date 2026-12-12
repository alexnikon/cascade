# Cascade PWA

The installed app uses the same URL, sign-in flow, and navigation as the browser.
Service workers require a secure context. Use trusted HTTPS on a device or
localhost for browser testing on the same machine.

Cascade serves the worker as `sw.js` relative to the panel URL. Its scope
includes the configured Caddy admin prefix when present. Go adds a fingerprint
of the embedded frontend to the worker response, so a change to a Vite chunk,
the shell, or a stable asset can trigger a worker update. Browsers revalidate
the script on registration. An open page also checks after reconnecting, on
return to the foreground, and periodically while visible.

When the browser installs a replacement, Cascade shows a web app update notice.
Choose Reload and confirm to activate the worker and reload the current tab.
Later dismisses the notice in that tab. Other tabs keep their work and reload
only when their user chooses to. A waiting worker also activates when all tabs
controlled by the previous worker close. Cascade release notices still come
from the release API.

The worker caches successful same-origin static resources within its scope.
Hashed Vite JavaScript and CSS use the cache first. The newest 192 cached
entries can survive worker upgrades. If an open tab needs an older section
chunk that never reached the cache, its section error offers a confirmed
reload. Stable assets revalidate over the network and can use a cached copy
when a network request fails. HTTP error responses, cache-excluded responses,
HTML navigation, login, APIs, and session data stay outside these caches.
A new launch needs a connection to the server.

On localhost, test the same browser profile against two different builds on
the same origin. Keep an edited form open in a second tab during activation.
For device acceptance, repeat the update in installed Safari through a trusted
HTTPS URL, including the configured admin prefix if used.
