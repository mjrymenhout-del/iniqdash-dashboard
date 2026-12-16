<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

/**
 * THE ONLINE GALLERY (server/StudioCatalog.php). Reached only through gate.php: signed-in session; POST also needs the CSRF token.
 *
 *   GET  api/studio_catalog.php[?refresh=1]     → { ok, source, custom, default, packages: [{ id, name, version, description, category, widgets,
 *                                                    size, preview: bool, installed, update }], updates, skipped }
 *                                                  | 502 { error: unreachable | not_found | invalid (detail) }
 *   GET  ?preview=<id>                          → the picture (image/jpeg|png|webp) | 404
 *   POST { action: "install", id, reinstall? }  → StudioPackages::install's answer (installed | updated | reinstalled)
 *                                                  | 409 already_installed · downgrade · engine_too_old | 502 unreachable · checksum
 *   POST { action: "source", source }           → { ok, source, custom, default }   ("" / null: back to the default address)
 * Not in the hosted public demo.
 */
if (!defined('IQ_GATED')) {
    http_response_code(404);
    exit;
}
require_once dirname(__DIR__) . '/server/Dashboards.php';
require_once dirname(__DIR__) . '/server/StudioCatalog.php';

function iq_cat_reply(array $data, int $status = 200): never
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}
const IQ_CAT_STATUS = ['unreachable' => 502, 'not_found' => 404, 'invalid' => 502, 'checksum' => 502, 'too_large' => 413, 'already_installed' => 409,
    'downgrade' => 409, 'engine_too_old' => 409, 'not_a_package' => 400, 'zip_unavailable' => 501, 'storage_unavailable' => 503, 'write_failed' => 500,
    'corrupt' => 500, 'conflict' => 409, 'too_many' => 409, 'demo' => 403, 'bad_request' => 400];

if (Demo::enabled()) {
    iq_cat_reply(['ok' => false, 'error' => 'demo'], 403);
}
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET' || $method === 'HEAD') {
    if (isset($_GET['preview'])) {
        $p = StudioCatalog::preview($_GET['preview']);
        if ($p === null) {
            http_response_code(404);
            exit;
        }
        header('Content-Type: ' . $p[0]);
        header('Content-Length: ' . strlen($p[1]));
        header('Cache-Control: private, max-age=86400');
        header('X-Content-Type-Options: nosniff');
        echo $p[1];
        exit;
    }
    $r = StudioCatalog::list(!empty($_GET['refresh']));
    $r += StudioCatalog::source();
    iq_cat_reply($r, $r['ok'] ? 200 : (IQ_CAT_STATUS[$r['error']] ?? 502));
}
if ($method !== 'POST') {
    iq_cat_reply(['ok' => false, 'error' => 'bad_request'], 405);
}
$raw = (string) file_get_contents('php://input', false, null, 0, 4097);
$b = strlen($raw) <= 4096 ? json_decode($raw, true, 8) : null;
$act = is_array($b) ? ($b['action'] ?? null) : null;
if ($act === 'install') {
    $r = StudioCatalog::install($b['id'] ?? null, ($b['reinstall'] ?? false) === true);
    if ($r['ok']) {
        iq_log('studio_catalog_' . $r['action'], ['id' => $r['package']['id'], 'version' => $r['package']['version']]);
    }
    iq_cat_reply($r, $r['ok'] ? 200 : (IQ_CAT_STATUS[$r['error'] ?? 'bad_request'] ?? 400));
}
if ($act === 'source' && is_array($b) && array_key_exists('source', $b)) {
    $r = StudioCatalog::setSource($b['source']);
    if ($r['ok']) {
        iq_log('studio_catalog_source', ['custom' => $r['custom']]);
    }
    iq_cat_reply($r, $r['ok'] ? 200 : ($r['error'] === 'invalid' ? 400 : (IQ_CAT_STATUS[$r['error']] ?? 400)));
}
iq_cat_reply(['ok' => false, 'error' => 'bad_request'], 400);
