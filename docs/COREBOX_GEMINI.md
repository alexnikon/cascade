# Gemini routing on corebox

## Cascade settings

The `Gemini` firewall rule matches the `Gemini` destination alias on `Any` input interface and selects `gw-usa-ny-s2s` (`wg14`). The alias contains:

```text
gemini.google.com
www.googleapis.com
googleapis.com
*.googleapis.com
geminiweb-pa.clients6.google.com
robinfrontend-pa.googleapis.com
```

- `to-fin` (`wg12`, `10.101.0.0/24`) and `to-nl` (`wg16`, `10.102.0.0/24`) use Cascade DNS at `10.101.0.1` and `10.102.0.1`. The DNS proxy learns wildcard alias addresses from client queries. Traffic outside the Gemini rule follows the existing routing policy. The US gateway already returned traffic to both subnets during verification.
- The outbound NAT rule `iPhone to-nl2 via USA` uses `MASQUERADE` with source `10.103.0.2/32` and outbound interface `wg14`. It only applies to packets that already route through that interface.
- The domain policy routing fix keeps the selected route for tracked connections after the destination IP expires from the alias. New connections are classified from the current alias. The Linux namespace regression test checks both address families.

## Local image and rollback

The deployed image is `cascade-local:b5d7d33-domain-pbr`. It was built from the `b5d7d33` base with the domain policy routing change and selected by `/opt/cascade/docker-compose.override.yml`. The previous image is tagged `cascade-local:b5d7d33-before-domain-pbr`. The pre-update database backup is under `/opt/cascade/backups/gemini-domain-pbr-20261201T204339Z/`.

To roll back the binary while retaining the current Cascade rules, edit the existing Compose override on corebox so `services.cascade.image` selects `cascade-local:b5d7d33-before-domain-pbr`. From `/opt/cascade`, run:

```sh
docker compose config --quiet
docker compose up -d --no-deps --pull never --force-recreate cascade
docker compose ps cascade
```

Recreating Cascade briefly interrupts its VPN service. Wait for healthy status, confirm the expected image, then test a message in the Gemini app through both `to-fin` and `to-nl`. Check that ordinary traffic still uses the expected gateways. See [Deployment](DEPLOY.md) for data and backup handling.
