<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

/**
 * THE HOSTED PUBLIC DEMO — cleanup by URL, for hosting whose scheduled tasks can only call an address:
 *   https://<demo address>/demo-cron.php?key=<the cron_key from server/local.php>
 * It exists only on a public demo WITH a cron_key of at least 32 characters; everywhere else (and with a wrong key) it is "Not found".
 * It answers counts only. The command line (php server/demo-cleanup.php) is preferred where the hosting offers it.
 */
require __DIR__ . '/server/bootstrap.php';

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
$key = Demo::enabled() ? Demo::config()['cron_key'] : '';
$given = $_GET['key'] ?? ($_SERVER['HTTP_X_INIQDASH_CRON_KEY'] ?? '');
if ($key === '' || !is_string($given) || !hash_equals($key, $given)) {
    usleep(random_int(100000, 300000));
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    echo "Not found\n";
    exit;
}
header('Content-Type: application/json; charset=utf-8');
echo json_encode(['ok' => true] + Demo::cleanup(), JSON_UNESCAPED_SLASHES);
