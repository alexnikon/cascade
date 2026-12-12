.timeout 5000
ATTACH DATABASE '/etc/wireguard/data/metrics.db' AS metrics;
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

CREATE TEMP TABLE fixture_numbers (n INTEGER PRIMARY KEY);
WITH RECURSIVE numbers(n) AS (
    SELECT 1 UNION ALL SELECT n + 1 FROM numbers WHERE n < 96
)
INSERT INTO fixture_numbers SELECT n FROM numbers;

INSERT OR IGNORE INTO interfaces (id, name, address, listen_port, enabled)
SELECT 'wg' || (80 + n), 'Preview interface ' || n, '10.253.' || n || '.1/24',
       51820 + n, 0
FROM fixture_numbers WHERE n <= 8;

INSERT OR IGNORE INTO peers (id, interface_id, name, allowed_ips, enabled)
SELECT 'fixture-peer-' || n, 'wg' || (81 + (n - 1) % 8), 'Preview peer ' || n,
       '10.253.' || (1 + (n - 1) % 8) || '.' || (2 + n) || '/32', n % 3 != 0
FROM fixture_numbers WHERE n <= 50;

INSERT OR IGNORE INTO gateways (id, name, interface, gateway_ip, enabled, monitor, monitor_rule)
SELECT 'fixture-gateway-' || n, 'Preview gateway ' || n, 'wg' || (80 + n),
       '10.253.' || n || '.254', 0, 0, CASE n % 2 WHEN 0 THEN 'icmp_only' ELSE 'http_only' END
FROM fixture_numbers WHERE n <= 5;

INSERT OR IGNORE INTO gateway_groups (id, name, members)
VALUES ('fixture-gateway-group', 'Preview gateway group',
        '[{"gatewayId":"fixture-gateway-1","tier":1,"weight":100},{"gatewayId":"fixture-gateway-2","tier":2,"weight":100}]');

INSERT OR IGNORE INTO aliases (id, name, type, entries)
SELECT 'fixture-alias-' || n, 'Preview_Alias_' || n,
       CASE n % 2 WHEN 0 THEN 'network' ELSE 'host' END,
       CASE n % 2 WHEN 0 THEN '["198.51.100.0/24"]' ELSE '["192.0.2.' || n || '"]' END
FROM fixture_numbers WHERE n <= 15;

INSERT OR IGNORE INTO routes (id, description, destination, dev, enabled)
SELECT 'fixture-route-' || n, 'Preview route ' || n, '198.51.100.' || n || '/32',
       'wg' || (81 + (n - 1) % 8), 0
FROM fixture_numbers WHERE n <= 15;

INSERT OR IGNORE INTO firewall_rules (id, name, interface, action, order_idx, enabled)
SELECT 'fixture-rule-' || n, 'Preview rule ' || n, 'wg' || (81 + (n - 1) % 8),
       CASE n % 2 WHEN 0 THEN 'ACCEPT' ELSE 'DROP' END, n, n % 4 != 0
FROM fixture_numbers WHERE n <= 30;

INSERT OR IGNORE INTO nat_rules (id, name, source, out_interface, order_idx, enabled)
SELECT 'fixture-nat-' || n, 'Preview NAT ' || n, '192.0.2.' || n || '/32',
       'wg' || (81 + (n - 1) % 8), n, 0
FROM fixture_numbers WHERE n <= 10;

DELETE FROM metrics.metrics_history WHERE key IN ('net:wg81:rx', 'net:wg81:tx');
WITH fixture_keys(key, base, period) AS (
    VALUES ('net:wg81:rx', 12, 19), ('net:wg81:tx', 6, 13), ('cpu', 16, 29), ('mem', 36, 11)
)
INSERT INTO metrics.metrics_history (ts, key, val)
SELECT unixepoch('now') / 900 * 900 - n * 900, key, base + ((n * 7) % period)
FROM fixture_numbers CROSS JOIN fixture_keys AS k
WHERE NOT EXISTS (
    SELECT 1 FROM metrics.metrics_history AS h
    WHERE h.key = k.key AND h.ts = unixepoch('now') / 900 * 900 - n * 900
);

COMMIT;
