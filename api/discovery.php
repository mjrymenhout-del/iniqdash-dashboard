<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

/**
 * SMART DISCOVERY (server/discovery/Discovery.php). Reached only through gate.php: signed-in session for every request; POST also needs
 * the CSRF token and the same origin. The Home Assistant connection is the server's own (its token never reaches the browser); a
 * simulated-home request (the online demo, a simulated dashboard) is answered by the simulated home and kept apart from the real one.
 *
 *   GET                                     → { ok, configured, simulated, settings, lastScan, lastFail, counts, notice, history, ignored, batches, due, baseline, scenarios? }
 *   POST { action: "scan" }                 → a scan + comparison (read-only): { ok, initial, mode, changes, rows, areas, devices, … } | { ok: false, error }
 *   POST { action: "auto" }                 → an automatic scan if one is due (interval, lock, back-off): { ok, ran, notice, counts }
 *   POST { action: "resolve", items }       → accept / ignore / unignore (no dashboard is touched)
 *   POST { action: "apply", batch, id, revision, dashboard, changes, summary } → the reviewed batch saved to ONE dashboard (revision checked), undo kept
 *   POST { action: "undo", batch }          → the dashboard as it was before that batch (only if not changed since)
 *   POST { action: "settings", auto }       → off | open | 15m | 30m | 1h | 6h | 1d
 *   POST { action: "notice", fp, how }      → later | dismissed | shown
 *   POST { action: "simulate", scenario }   → SIMULATED HOME ONLY: new | rename | move | remove | capability | reset
 * Errors: not_configured · storage_unavailable · busy · unreachable · timeout · auth · http · invalid · incomplete · conflict · changed_since ·
 *         not_found · too_large · bad_request
 */
if (!defined('IQ_GATED')) {
    http_response_code(404);
    exit;
}
require dirname(__DIR__) . '/server/ha/endpoint.php';
require_once dirname(__DIR__) . '/server/Dashboards.php';
require_once dirname(__DIR__) . '/server/discovery/Discovery.php';

const IQ_DISC_STATUS = ['not_configured' => 409, 'storage_unavailable' => 503, 'conflict' => 409, 'changed_since' => 409, 'not_found' => 404,
    'bad_request' => 400, 'invalid' => 400, 'too_large' => 413, 'too_many' => 409, 'unreachable' => 502, 'timeout' => 504, 'auth' => 502, 'http' => 502,
    'incomplete' => 503, 'write_failed' => 500, 'corrupt' => 500, 'name_invalid' => 400];
function iq_disc(array $r): never
{
    iq_json($r, $r['ok'] ? 200 : (IQ_DISC_STATUS[$r['error'] ?? 'bad_request'] ?? 400));
}

$sim = iq_simulated();
if (!Discovery::scope($sim)) {
    iq_disc(['ok' => false, 'error' => 'storage_unavailable']);
}
$client = iq_ha_client();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET') {
    $st = Discovery::status();
    $st['configured'] = $client !== null;
    $st['simulated'] = $sim;
    if ($sim) {
        $st['scenarios'] = SimHaClient::discoveryScenarios();
    }
    iq_disc($st);
}
if ($method !== 'POST') {
    iq_disc(['ok' => false, 'error' => 'bad_request']);
}
$max = Dashboards::MAX_BYTES + 256 * 1024;
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > $max) {
    iq_disc(['ok' => false, 'error' => 'too_large']);
}
$raw = (string) file_get_contents('php://input', false, null, 0, $max + 1);
if (strlen($raw) > $max) {
    iq_disc(['ok' => false, 'error' => 'too_large']);
}
$o = json_decode($raw, false, 64);                       // objects stay objects: a dashboard is stored exactly as sent
unset($raw);
$b = is_object($o) ? get_object_vars($o) : null;
if (!is_array($b) || !is_string($b['action'] ?? null)) {
    iq_disc(['ok' => false, 'error' => 'bad_request']);
}
$arr = static fn (mixed $v): array => is_array($v) ? json_decode((string) json_encode($v), true) : (is_object($v) ? json_decode((string) json_encode($v), true) : []);
$referenced = static fn (array $ids): array => Discovery::referenced($ids);

switch ($b['action']) {
    case 'scan':
    case 'auto':
        if ($client === null) {
            iq_disc(['ok' => false, 'error' => 'not_configured']);
        }
        $r = $b['action'] === 'scan' ? Discovery::scan($client, true, $referenced) : Discovery::auto($client, $referenced);
        if ($b['action'] === 'scan' && $r['ok']) {
            iq_log('discovery_scan', ['changes' => (string) count($r['changes']), 'mode' => $r['mode']]);
        }
        iq_disc($r);
    case 'resolve':
        $items = $arr($b['items'] ?? []);
        iq_disc(Discovery::resolve(array_is_list($items) ? $items : []));
    case 'apply':
        $model = $b['dashboard'] ?? null;
        if (!is_object($model)) {
            iq_disc(['ok' => false, 'error' => 'bad_request']);
        }
        $mj = json_encode($model, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        if (!is_string($mj) || strlen($mj) > Dashboards::MAX_BYTES) {
            iq_disc(['ok' => false, 'error' => 'too_large']);
        }
        if (Demo::enabled() && Dashboards::widgetCount($model) > Demo::config()['max_widgets']) {
            iq_disc(['ok' => false, 'error' => 'invalid', 'detail' => 'The online demo allows at most ' . Demo::config()['max_widgets'] . ' widgets per dashboard.', 'demo' => true]);
        }
        $changes = array_values(array_filter($arr($b['changes'] ?? []), static fn ($x) => is_string($x) && preg_match('/^[0-9a-f]{16}$/', $x)));
        $r = Discovery::apply((string) ($b['batch'] ?? ''), $b['id'] ?? null, $b['revision'] ?? null, $model, array_slice($changes, 0, 2000), $arr($b['summary'] ?? []));
        if ($r['ok'] && empty($r['repeat'])) {
            iq_log('discovery_apply', ['id' => (string) ($r['entry']['id'] ?? '')]);
        }
        iq_disc($r);
    case 'undo':
        iq_disc(Discovery::undo((string) ($b['batch'] ?? '')));
    case 'settings':
        iq_disc(Discovery::settings(['auto' => $b['auto'] ?? null]));
    case 'notice':
        iq_disc(Discovery::notice((string) ($b['fp'] ?? ''), (string) ($b['how'] ?? '')));
    case 'simulate':
        if (!$sim) {
            iq_disc(['ok' => false, 'error' => 'bad_request']);          // never on a real Home Assistant
        }
        iq_disc(SimHaClient::discoveryScenario((string) ($b['scenario'] ?? '')));
    default:
        iq_disc(['ok' => false, 'error' => 'bad_request']);
}
