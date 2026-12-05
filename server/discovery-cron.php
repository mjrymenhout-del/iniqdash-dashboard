<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

/**
 * SMART DISCOVERY — the automatic check WITHOUT an open browser, from the COMMAND LINE only (an optional scheduled task, e.g. every
 * 15 minutes; docs/SMART-DISCOVERY.md → Automatic discovery). It does exactly what an open IniqDash screen does: a scan only when one is
 * due by the interval chosen in Smart Discovery's settings (off: nothing), one at a time (a lock), with back-off after failures. It never
 * changes a dashboard; a notable result is shown as a notification the next time IniqDash is opened.
 *
 *   php server/discovery-cron.php          → one JSON line: { ok, ran, scanOk?, error?, counts }
 *   php server/discovery-cron.php status   → the state (settings, last scan, pending counts)
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/bootstrap.php';
require_once __DIR__ . '/ha/HaClient.php';
require_once __DIR__ . '/ha/HaService.php';
require_once __DIR__ . '/Dashboards.php';
require_once __DIR__ . '/discovery/Discovery.php';

if (Demo::enabled()) {
    fwrite(STDERR, "This is a public demo: there is no Home Assistant to scan (each visitor's simulated home is scanned in the browser).\n");
    exit(2);
}
if (!Discovery::scope(false)) {
    fwrite(STDERR, "No private folder: " . (Paths::problem() ?? 'unknown') . "\n");
    exit(2);
}
if (($argv[1] ?? '') === 'status') {
    echo json_encode(Discovery::status(), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), "\n";
    exit(0);
}
$cfg = HaClient::config();
if ($cfg === null) {
    echo json_encode(['ok' => false, 'error' => 'not_configured']), "\n";
    exit(1);
}
$r = Discovery::auto(new HaClient($cfg), static fn (array $ids): array => Discovery::referenced($ids));
echo json_encode(['ok' => $r['ok'], 'ran' => $r['ran'], 'scanOk' => $r['scanOk'] ?? null, 'error' => $r['error'] ?? null, 'counts' => $r['counts']], JSON_UNESCAPED_SLASHES), "\n";
exit($r['ok'] ? 0 : 1);
