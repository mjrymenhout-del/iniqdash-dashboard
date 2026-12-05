<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

/**
 * THE HOSTED PUBLIC DEMO's own controls (server/Demo.php). Exists only when the installation runs as the public demo; a normal
 * installation answers 404. Reached through gate.php, which has already bound THIS session's demo (POST: CSRF + same origin).
 *
 *   GET  api/demo.php                    → { ok, demo: { active, now, expires, created, maxEnd, canExtend, warning, extend, urls } }
 *   POST api/demo.php { action: "extend" } → { ok, demo } | { ok: false, error: "max_reached" | "expired", demo }
 *   POST api/demo.php { action: "reset" }  → { ok } — this demo is deleted and a fresh copy of the official demo begins (new session)
 * The times are the SERVER's (unix seconds); the browser uses now − its own clock only to count down correctly.
 */
if (!defined('IQ_GATED') || !Demo::enabled()) {
    http_response_code(404);
    exit;
}
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$reply = static function (array $d, int $status = 200): never {
    http_response_code($status);
    echo json_encode($d, JSON_UNESCAPED_SLASHES);
    exit;
};
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET' || $method === 'HEAD') {
    $reply(['ok' => true, 'demo' => Demo::status()]);
}
if ($method !== 'POST') {
    $reply(['ok' => false, 'error' => 'bad_request'], 405);
}
$b = json_decode((string) file_get_contents('php://input', false, null, 0, 1024), true);
$action = is_array($b) ? ($b['action'] ?? null) : null;
if ($action === 'extend') {
    $r = Demo::extend();
    $reply(['ok' => $r['ok'], 'error' => $r['error'] ?? null, 'demo' => array_diff_key($r, ['ok' => 1, 'error' => 1])], $r['ok'] ? 200 : 409);
}
if ($action === 'reset') {
    // the gate closed the session for this request: reopen it — reset gives this browser a new session id for its new demo
    session_start();
    $r = Demo::reset();
    session_write_close();
    $reply(['ok' => $r['ok'], 'error' => $r['error'] ?? null], $r['ok'] ? 200 : ['busy' => 503, 'limited' => 429][$r['error'] ?? ''] ?? 503);
}
$reply(['ok' => false, 'error' => 'bad_request'], 400);
