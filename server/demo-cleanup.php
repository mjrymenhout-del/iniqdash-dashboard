<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

/**
 * THE HOSTED PUBLIC DEMO — cleanup and statistics, from the COMMAND LINE only (a scheduled task every 5–10 minutes; docs/hosted-demo.md).
 *
 *   php server/demo-cleanup.php           remove every ended demo (each re-checked under its lock), leftovers, old rate-limit and session files
 *   php server/demo-cleanup.php stats     the aggregate counters (created, active, different visitors per day, expired, extensions, resets, clicks, average, peak)
 *
 * Expired demos are refused on every request whether or not this runs; this frees their disk space. Prints one JSON line.
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/bootstrap.php';
if (!Demo::enabled()) {
    fwrite(STDERR, "The public demo is not enabled on this installation (server/local.php 'public_demo' => ['enabled' => true, ...]).\n");
    exit(2);
}
if (Paths::privateDir() === null) {
    fwrite(STDERR, "No private folder: " . (Paths::problem() ?? 'unknown') . " — the public demo needs its own private_dir in server/local.php.\n");
    exit(2);
}
if (Demo::unsafeFolder() !== null) {
    fwrite(STDERR, "The configured private folder belongs to a normal installation (it holds iniqdash-secrets.php): the demo never runs there.\n");
    exit(2);
}
$cmd = $argv[1] ?? 'cleanup';
if ($cmd === 'stats') {
    echo json_encode(Demo::stats(), JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT), "\n";
    exit(0);
}
if ($cmd !== 'cleanup') {
    fwrite(STDERR, "usage: php server/demo-cleanup.php [cleanup|stats]\n");
    exit(2);
}
$r = Demo::cleanup();
echo json_encode(['at' => gmdate('c')] + $r, JSON_UNESCAPED_SLASHES), "\n";
exit(0);
