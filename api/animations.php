<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

/**
 * YOUR ANIMATIONS (server/Animations.php) — the animation editor's storage. Reached only through gate.php (signed in; POST: CSRF + same
 * origin). Every save is cleaned and limited on the server; nothing the browser sends is stored as it is.
 *   GET                         → { ok, items: [{ id, name, ref, updated, rev, bytes }], legacy: [{ ref }] }   (legacy: SVGs uploaded
 *                                 before the editor, in the 'studio-animation' asset library — usable, and editable as a copy)
 *   GET  ?id=<id>               → { ok, item: { id, name, svg, updated, rev, hasPrevious } }
 *   GET  ?id=<id>&svg=1         → the cleaned SVG itself (image/svg+xml, sandbox CSP, revalidated — an edit shows at once)
 *   POST { action: "save", id?, name, svg }     → { ok, item, ref, removed } | { ok: false, error: too_large | not_svg | too_complex | … }
 *   POST { action: "rename", id, name } · { action: "duplicate", id } · { action: "revert", id } (to the previous saved version)
 *   POST { action: "delete", id, force? }        → refused with { error: "in_use", where } while a saved dashboard or Studio widget uses
 *                                                   it, unless force (the user confirmed)
 */
if (!defined('IQ_GATED')) {
    http_response_code(404);
    exit;
}
require_once dirname(__DIR__) . '/server/Animations.php';
require_once dirname(__DIR__) . '/server/Dashboards.php';
require_once dirname(__DIR__) . '/server/StudioWidgets.php';

function iq_an_reply(array $data, int $status = 200): never
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET' || $method === 'HEAD') {
    $id = is_string($_GET['id'] ?? null) ? $_GET['id'] : null;
    if ($id !== null && isset($_GET['svg'])) {
        $f = Animations::file($id);
        if ($f === null) {
            http_response_code(404);
            header('Content-Type: text/plain; charset=utf-8');
            echo "Not found\n";
            exit;
        }
        [$file, $etag] = $f;
        header('Content-Type: image/svg+xml');
        header('X-Content-Type-Options: nosniff');
        header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");
        header('Cache-Control: private, no-cache');
        header('ETag: ' . $etag);
        if (trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) {
            http_response_code(304);
            exit;
        }
        header('Content-Length: ' . (string) filesize($file));
        if ($method === 'GET') {
            readfile($file);
        }
        exit;
    }
    if ($id !== null) {
        $a = Animations::get($id);
        iq_an_reply($a === null ? ['ok' => false, 'error' => 'not_found'] : ['ok' => true, 'item' => $a + ['ref' => Animations::ref($id)]], $a === null ? 404 : 200);
    }
    $items = array_map(static fn ($i) => ['id' => $i['id'], 'name' => $i['name'], 'ref' => Animations::ref($i['id']), 'updated' => $i['updated'] ?? null, 'rev' => (int) ($i['rev'] ?? 1), 'bytes' => (int) ($i['bytes'] ?? 0)], Animations::list());
    $legacy = array_map(static fn ($x) => ['ref' => UserAssets::ref($x)], UserAssets::library('studio-animation'));
    iq_an_reply(['ok' => true, 'items' => $items, 'legacy' => $legacy, 'limits' => ['bytes' => Animations::MAX_BYTES, 'elements' => Animations::MAX_ELEMENTS, 'depth' => Animations::MAX_DEPTH]]);
}
if ($method !== 'POST') {
    iq_an_reply(['ok' => false, 'error' => 'method_not_allowed'], 405);
}
$raw = (string) file_get_contents('php://input', false, null, 0, Animations::MAX_BYTES + 64 * 1024);
$in = json_decode($raw, true);
if (!is_array($in) || !is_string($in['action'] ?? null)) {
    $big = strlen($raw) > Animations::MAX_BYTES;
    iq_an_reply(['ok' => false, 'error' => $big ? 'too_large' : 'bad_request'], $big ? 413 : 400);
}

/** where an animation is used: saved dashboards and Widget Studio widgets that name its reference */
function iq_an_used(string $id): array
{
    $where = [];
    foreach (Dashboards::list() as $e) {
        $d = Dashboards::get($e['id'] ?? null);
        if ($d !== null && str_contains(json_encode($d, JSON_UNESCAPED_SLASHES) ?: '', 'animations.php?id=' . $id)) {
            $where[] = 'Dashboard: ' . (string) ($e['name'] ?? $e['id']);
        }
    }
    foreach (StudioWidgets::list() as $w) {
        if (str_contains(json_encode($w['definition'], JSON_UNESCAPED_SLASHES) ?: '', 'animations.php?id=' . $id)) {
            $where[] = 'Studio widget: ' . (string) ($w['definition']->meta->name ?? $w['id']);
        }
    }
    return array_slice($where, 0, 20);
}

$id = is_string($in['id'] ?? null) ? $in['id'] : null;
switch ($in['action']) {
    case 'save':
        $r = Animations::save($id, $in['name'] ?? null, $in['svg'] ?? null);
        iq_log('animation_save', ['ok' => $r['ok'], 'error' => $r['error'] ?? null]);
        iq_an_reply($r, $r['ok'] ? 200 : (in_array($r['error'] ?? '', ['too_large'], true) ? 413 : (in_array($r['error'] ?? '', ['not_svg', 'too_complex'], true) ? 415 : 400)));
    case 'rename':
        iq_an_reply(Animations::rename($id, $in['name'] ?? null));
    case 'duplicate':
        iq_an_reply(Animations::duplicate($id));
    case 'revert':
        iq_an_reply(Animations::revert($id));
    case 'delete':
        if ($id !== null && preg_match(Animations::ID, $id) && empty($in['force'])) {
            $where = iq_an_used($id);
            if ($where !== []) {
                iq_an_reply(['ok' => false, 'error' => 'in_use', 'where' => $where], 409);
            }
        }
        iq_an_reply(Animations::delete($id));
}
iq_an_reply(['ok' => false, 'error' => 'bad_request'], 400);
