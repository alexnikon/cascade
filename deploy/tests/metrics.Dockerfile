# Isolated metrics integration fixture; no Docker socket or host network needed.
FROM caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
RUN apk add --no-cache iproute2 iptables ipset curl openssl python3 socat wireguard-tools
COPY cascade /usr/local/bin/cascade
COPY Caddyfile /fixture/Caddyfile
COPY metrics_e2e.py /fixture/metrics_e2e.py
CMD ["python3", "-u", "/fixture/metrics_e2e.py"]
