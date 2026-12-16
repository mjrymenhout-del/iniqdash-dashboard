<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

/**
 * THE ONLINE GALLERY: ready-made Widget Studio designs published as a catalog (catalog/ — built by packaging/catalog.mjs):
 *
 *   <source>index.json            { format: "iniqdash-catalog", version: 1, packages: [{ id, name, version, description?, category?,
 *                                     widgets, zip, sha256, size, preview?, requires?: { studioEngine: n } }] }
 *   <source>packages/<file>.zip    the design package (server/StudioPackages.php)
 *   <source>previews/<file>.jpg    its picture
 *
 * The server fetches all of it (the browser never talks to the catalog: the page's CSP allows only this server), checks every index
 * entry, proxies the pictures, and installs a package ONLY after its SHA-256 matches the index — then StudioPackages::install does the
 * same checks as an uploaded ZIP, so an update is the package's ordinary version check. Mirrored by ha/custom_components/iniqdash/
 * catalogcheck.py (+ catalog.py); parity: ha/tests/catalog_parity.py.
 */
require_once __DIR__ . '/StudioPackages.php';

final class StudioCatalog
{
    public const FORMAT = 'iniqdash-catalog';
    public const DEFAULT_SOURCE = 'https://raw.githubusercontent.com/mjrymenhout-del/iniqdash-dashboard/main/catalog/';
    public const MAX_ENTRIES = 500;
    public const MAX_INDEX = 512 * 1024;
    public const MAX_PREVIEW = 1024 * 1024;
    public const TTL = 600;                                      // the index is fetched again after 10 minutes (or on "refresh")
    private const ZIP = '/^packages\/[A-Za-z0-9][A-Za-z0-9._-]{0,119}\.zip$/D';
    private const PREVIEW = '/^previews\/[A-Za-z0-9][A-Za-z0-9._-]{0,119}\.(?:jpe?g|png|webp)$/D';
    private const SHA = '/^[0-9a-f]{64}$/D';
    private const CATEGORY = '/^[a-z][a-z0-9-]{0,29}$/D';
    private const SOURCE = '/^https?:\/\/[A-Za-z0-9.-]{1,253}(?::\d{1,5})?(?:\/[A-Za-z0-9._~%@-]+)*\/?$/D';

    /** the catalog's address: http(s), a host, a path of plain segments; always ends with / (null: not acceptable) */
    public static function checkSource(mixed $u): ?string
    {
        if (!is_string($u) || strlen($u) > 300 || !preg_match(self::SOURCE, $u) || str_contains($u, '..')) {
            return null;
        }
        return str_ends_with($u, '/') ? $u : $u . '/';
    }

    /** one index entry → the checked entry | null (left out) */
    public static function entry(mixed $p): ?array
    {
        if (!is_object($p)) {
            return null;
        }
        $txt = static fn ($v, $max) => is_string($v) && trim($v) !== '' && mb_strlen($v) <= $max && !preg_match('/[\x00-\x1f<>]/u', $v);
        $int = static fn ($v, $lo, $hi) => is_int($v) && $v >= $lo && $v <= $hi;
        $id = $p->id ?? null;
        if (!is_string($id) || strlen($id) > 64 || !preg_match(StudioPackages::ID, $id)) {
            return null;
        }
        if (!$txt($p->name ?? null, 60) || !is_string($p->version ?? null) || !preg_match(StudioPackages::VERSION, $p->version)) {
            return null;
        }
        if (($p->description ?? null) !== null && !$txt($p->description, 200)) {
            return null;
        }
        if (($p->category ?? null) !== null && (!is_string($p->category) || !preg_match(self::CATEGORY, $p->category))) {
            return null;
        }
        if (!$int($p->widgets ?? null, 1, 16) || !$int($p->size ?? null, 22, StudioPackages::MAX_ZIP)) {
            return null;
        }
        if (!is_string($p->zip ?? null) || !preg_match(self::ZIP, $p->zip) || !is_string($p->sha256 ?? null) || !preg_match(self::SHA, $p->sha256)) {
            return null;
        }
        if (($p->preview ?? null) !== null && (!is_string($p->preview) || !preg_match(self::PREVIEW, $p->preview))) {
            return null;
        }
        // requires: { studioEngine: n } — the Widget Studio engine it needs (an older IniqDash shows it as "Incompatible")
        $req = null;
        if (($p->requires ?? null) !== null) {
            if (!is_object($p->requires) || !$int($p->requires->studioEngine ?? null, 1, 999)) {
                return null;
            }
            $req = $p->requires->studioEngine;
        }
        return ['id' => $id, 'name' => trim($p->name), 'version' => $p->version, 'widgets' => $p->widgets, 'zip' => $p->zip, 'sha256' => $p->sha256,
            'size' => $p->size, 'description' => is_string($p->description ?? null) ? trim($p->description) : null, 'category' => $p->category ?? null,
            'preview' => $p->preview ?? null, 'requires' => $req];
    }

    /** a decoded index.json → [{ packages, skipped }, null] | [null, why] */
    public static function index(mixed $raw): array
    {
        if (!is_object($raw) || ($raw->format ?? null) !== self::FORMAT || ($raw->version ?? null) !== 1) {
            return [null, 'not an IniqDash gallery (format ' . self::FORMAT . ', version 1)'];
        }
        $ps = $raw->packages ?? null;
        if (!is_array($ps) || count($ps) > self::MAX_ENTRIES) {
            return [null, 'packages: a list of at most ' . self::MAX_ENTRIES];
        }
        $out = [];
        $seen = [];
        $skipped = 0;
        foreach ($ps as $p) {
            $e = self::entry($p);
            if ($e === null || isset($seen[$e['id']])) {
                $skipped++;
                continue;
            }
            $seen[$e['id']] = true;
            $out[] = $e;
        }
        return [['packages' => $out, 'skipped' => $skipped], null];
    }

    // ---- the stored address and the cache (the data folder) ----

    private static function dir(): ?string
    {
        $d = Paths::dataDir();
        if ($d === null) {
            return null;
        }
        $c = $d . DIRECTORY_SEPARATOR . 'catalog';
        return is_dir($c) || @mkdir($c, 0700, true) ? $c : null;
    }

    /** { source, custom } — the default address unless an administrator chose another */
    public static function source(): array
    {
        $d = self::dir();
        $j = $d !== null && is_file($d . '/settings.json') ? json_decode((string) @file_get_contents($d . '/settings.json'), true) : null;
        $s = is_array($j) ? self::checkSource($j['source'] ?? null) : null;
        return ['source' => $s ?? self::DEFAULT_SOURCE, 'custom' => $s !== null, 'default' => self::DEFAULT_SOURCE];
    }

    /** null / '' → back to the default */
    public static function setSource(mixed $u): array
    {
        $d = self::dir();
        if ($d === null) {
            return ['ok' => false, 'error' => 'storage_unavailable'];
        }
        if ($u === null || $u === '') {
            @unlink($d . '/settings.json');
        } else {
            $s = self::checkSource($u);
            if ($s === null) {
                return ['ok' => false, 'error' => 'invalid', 'detail' => 'an http(s) address, e.g. ' . self::DEFAULT_SOURCE];
            }
            if (@file_put_contents($d . '/settings.json', json_encode(['source' => $s], JSON_UNESCAPED_SLASHES), LOCK_EX) === false) {
                return ['ok' => false, 'error' => 'write_failed'];
            }
        }
        @unlink($d . '/index.json');
        return ['ok' => true] + self::source();
    }

    /** GET <url> → [bytes, null] | [null, error code]; never more than $max bytes, no redirects to other schemes */
    private static function fetch(string $url, int $max, int $timeout = 20): array
    {
        if (!function_exists('curl_init')) {
            return [null, 'unreachable'];
        }
        $ch = curl_init($url);
        $buf = '';
        $big = false;
        curl_setopt_array($ch, [
            CURLOPT_HTTPGET => true, CURLOPT_CONNECTTIMEOUT => 6, CURLOPT_TIMEOUT => $timeout, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 3,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS, CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2, CURLOPT_USERAGENT => 'IniqDash',
            CURLOPT_WRITEFUNCTION => static function ($c, $chunk) use (&$buf, &$big, $max) {
                if (strlen($buf) + strlen($chunk) > $max) {
                    $big = true;
                    return 0;
                }
                $buf .= $chunk;
                return strlen($chunk);
            },
        ]);
        $ok = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        if ($big) {
            return [null, 'too_large'];
        }
        if ($ok === false || $code === 0) {
            return [null, 'unreachable'];
        }
        return $code === 200 ? [$buf, null] : [null, $code === 404 ? 'not_found' : 'unreachable'];
    }

    /** the checked index (cached for TTL seconds) → { ok, source, packages, skipped, fetched } | { ok: false, error, detail? } */
    private static function load(bool $refresh): array
    {
        $src = self::source()['source'];
        $d = self::dir();
        $cache = $d !== null ? $d . '/index.json' : null;
        if (!$refresh && $cache !== null && is_file($cache) && time() - (int) filemtime($cache) < self::TTL) {
            $c = json_decode((string) @file_get_contents($cache), true);
            if (is_array($c) && ($c['source'] ?? null) === $src && is_array($c['packages'] ?? null)) {
                return ['ok' => true] + $c;
            }
        }
        [$raw, $err] = self::fetch($src . 'index.json', self::MAX_INDEX);
        if ($raw === null) {
            return ['ok' => false, 'error' => $err === 'not_found' ? 'not_found' : 'unreachable', 'source' => $src];
        }
        [$idx, $why] = self::index(json_decode($raw, false, 32));
        if ($idx === null) {
            return ['ok' => false, 'error' => 'invalid', 'detail' => $why, 'source' => $src];
        }
        $c = ['source' => $src, 'fetched' => time()] + $idx;
        if ($cache !== null) {
            @file_put_contents($cache, json_encode($c, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), LOCK_EX);
        }
        return ['ok' => true] + $c;
    }

    /** the gallery: every entry + installed (the installed version | null) + update (true when the catalog's is newer) */
    public static function list(bool $refresh = false): array
    {
        $r = self::load($refresh);
        if (!$r['ok']) {
            return $r;
        }
        $have = [];
        foreach (StudioPackages::list() as $p) {
            $have[$p['id']] = $p['version'];
        }
        foreach ($r['packages'] as &$e) {
            $e['installed'] = $have[$e['id']] ?? null;
            $e['incompatible'] = $e['requires'] !== null && $e['requires'] > StudioWidgets::ENGINE_VERSION;
            $e['update'] = !$e['incompatible'] && $e['installed'] !== null && StudioPackages::compare($e['version'], $e['installed']) > 0;
            unset($e['zip'], $e['sha256']);
            $e['preview'] = $e['preview'] !== null;
        }
        unset($e);
        $r['updates'] = count(array_filter($r['packages'], static fn ($e) => $e['update']));
        return $r;
    }

    private static function find(mixed $id): ?array
    {
        if (!is_string($id) || !preg_match(StudioPackages::ID, $id)) {
            return null;
        }
        $r = self::load(false);
        foreach ($r['ok'] ? $r['packages'] : [] as $e) {
            if ($e['id'] === $id) {
                return $e + ['source' => $r['source']];
            }
        }
        return null;
    }

    /** a package's picture → [mime, bytes] | null (only real JPEG / PNG / WebP pictures; cached by id + version) */
    public static function preview(mixed $id): ?array
    {
        $e = self::find($id);
        if ($e === null || $e['preview'] === null) {
            return null;
        }
        $d = self::dir();
        $f = $d !== null ? $d . '/preview-' . hash('sha256', $e['source'] . $e['preview'] . '@' . $e['version']) : null;
        $bytes = $f !== null && is_file($f) ? (string) @file_get_contents($f) : null;
        if ($bytes === null || $bytes === '') {
            [$bytes] = self::fetch($e['source'] . $e['preview'], self::MAX_PREVIEW);
            if ($bytes === null) {
                return null;
            }
        }
        $mime = self::mime($bytes);
        if ($mime === null) {
            return null;
        }
        if ($f !== null && !is_file($f)) {
            @file_put_contents($f, $bytes, LOCK_EX);
        }
        return [$mime, $bytes];
    }

    public static function mime(string $b): ?string
    {
        return match (true) {
            str_starts_with($b, "\xFF\xD8\xFF") => 'image/jpeg',
            str_starts_with($b, "\x89PNG\r\n\x1A\n") => 'image/png',
            strlen($b) > 12 && str_starts_with($b, 'RIFF') && substr($b, 8, 4) === 'WEBP' => 'image/webp',
            default => null,
        };
    }

    /** install / update one package from the gallery: download, SHA-256 check, then StudioPackages::install (all its checks) */
    public static function install(mixed $id, bool $reinstall = false): array
    {
        if (!StudioPackages::available()) {
            return ['ok' => false, 'error' => 'zip_unavailable'];
        }
        $e = self::find($id);
        if ($e === null) {
            return ['ok' => false, 'error' => 'not_found'];
        }
        if ($e['requires'] !== null && $e['requires'] > StudioWidgets::ENGINE_VERSION) {
            return ['ok' => false, 'error' => 'engine_too_old', 'required' => $e['requires'], 'current' => StudioWidgets::ENGINE_VERSION];
        }
        [$bytes, $err] = self::fetch($e['source'] . $e['zip'], StudioPackages::MAX_ZIP, 60);
        if ($bytes === null) {
            return ['ok' => false, 'error' => $err === 'too_large' ? 'too_large' : 'unreachable'];
        }
        if (strlen($bytes) !== $e['size'] || !hash_equals($e['sha256'], hash('sha256', $bytes))) {
            return ['ok' => false, 'error' => 'checksum'];
        }
        $tmp = tempnam(sys_get_temp_dir(), 'iqcat');
        if ($tmp === false || @file_put_contents($tmp, $bytes) !== strlen($bytes)) {
            return ['ok' => false, 'error' => 'storage_unavailable'];
        }
        // the ZIP must be the package the index names (a catalog cannot slip another package in under a known name)
        $zip = new ZipArchive();
        $opened = $zip->open($tmp, ZipArchive::RDONLY) === true;
        $m = $opened ? json_decode((string) $zip->getFromName(StudioPackages::MANIFEST, 4 * 1024 * 1024), false, 512) : null;
        if ($opened) {
            $zip->close();
        }
        if (!is_object($m) || !is_object($m->package ?? null) || ($m->package->id ?? null) !== $e['id']) {
            @unlink($tmp);
            return ['ok' => false, 'error' => 'invalid', 'detail' => 'the package is not ' . $e['id']];
        }
        try {
            $r = StudioPackages::install($tmp, $reinstall);
        } finally {
            @unlink($tmp);
        }
        return $r;
    }
}
