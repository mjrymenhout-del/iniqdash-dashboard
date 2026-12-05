<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

/**
 * WIDGET STUDIO DESIGN PACKAGES — one or more Studio designs delivered as ONE ZIP that a user installs, updates, exports and removes on
 * its own, without reinstalling INIQDASH. It is the Studio widget file (format "iniqdash-studio-widgets", version 1: exportFile /
 * importFile in components/studio/library.js) grown into version 2: the same definitions, plus a package identity, a version, the Studio
 * engine version it needs, and its pictures. A package holds DATA only — Widget Studio definitions and raster images — never code.
 *
 * ZIP layout (nothing else is accepted):
 *   iniqdash-design.json        the manifest
 *   assets/<name>.png|jpg|webp  pictures its definitions use (each checked like an upload: server/UserAssets.php)
 *   README.md · LICENSE · LICENSE.txt   text, optional (not installed)
 * Manifest:
 *   { format: "iniqdash-studio-widgets", version: 2,
 *     package: { id: "author.design" (a-z 0-9 . _ -), name, version: "x.y.z", description?, author?, license?, requires: { studioEngine: n } },
 *     collection: "Studio Design" (the collection its widgets go into, by NAME — created when missing),
 *     widgets: [{ key: "thermostat" (stable inside the package), definition: <a Widget Studio definition, schema 2> }] }
 *   A definition refers to a bundled picture as "package:assets/<name>" — on install that becomes the stored picture ("api/asset.php?id=…").
 *
 * INSTALL a new package: its widgets are saved as ordinary Studio widgets (fully editable; each placed copy chooses its own entities).
 * UPDATE (the same id, a higher version): each widget is saved again IN PLACE (same widget id), so every dashboard copy follows it; a
 *   widget the new version no longer has is deleted when no dashboard uses it, else kept. The same version again is refused unless the
 *   user asks to reinstall; an older version is refused (no silent downgrade).
 * REMOVE: only the package's own widgets and pictures — refused, with the dashboards named, while a dashboard places one of its widgets;
 *   a picture still used elsewhere is kept. Other widgets, collections and dashboards are never touched.
 * EXPORT: chosen widgets → a package ZIP, their stored pictures included.
 * Registry: <private>/studio-widgets/packages.json { format: 1, packages: { <id>: { name, version, …, collection, widgets: { key: widget id },
 *   assets: { name: asset id }, installed, updated } } }.
 * Needs PHP's zip extension (ZipArchive); without it the server says so ("zip_unavailable").
 */
require_once __DIR__ . '/StudioWidgets.php';
require_once __DIR__ . '/UserAssets.php';

final class StudioPackages
{
    public const MANIFEST = 'iniqdash-design.json';
    public const FORMAT = 'iniqdash-studio-widgets';
    public const MAX_ZIP = 8 * 1024 * 1024;
    public const MAX_ENTRIES = 64;
    public const MAX_UNPACKED = 32 * 1024 * 1024;
    public const MAX_WIDGETS = 16;
    public const ID = '/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/';
    public const VERSION = '/^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/';
    public const KEY = '/^[a-z0-9][a-z0-9_-]{0,39}$/';
    private const ENTRY = '/^(?:iniqdash-design\.json|README\.md|LICENSE|LICENSE\.txt|assets\/[A-Za-z0-9][A-Za-z0-9._-]{0,79}\.(?:png|jpe?g|webp))$/';
    private const ASSET_REF = '/^package:assets\/([A-Za-z0-9][A-Za-z0-9._-]{0,79}\.(?:png|jpe?g|webp))$/';

    public static function available(): bool
    {
        return class_exists('ZipArchive');
    }

    /** installed packages: [{ id, name, version, description, author, license, collection, widgets: [{ key, id }], installed, updated }] */
    public static function list(): array
    {
        $out = [];
        foreach (self::read() as $id => $p) {
            $out[] = ['id' => $id] + array_intersect_key($p, array_flip(['name', 'version', 'description', 'author', 'license', 'collection', 'installed', 'updated']))
                + ['widgets' => array_map(static fn ($k, $w) => ['key' => $k, 'id' => $w], array_keys($p['widgets'] ?? []), array_values($p['widgets'] ?? [])),
                    'requires' => $p['requires'] ?? null];
        }
        usort($out, static fn ($a, $b) => strcasecmp((string) $a['name'], (string) $b['name']));
        return $out;
    }

    /** the package a Studio widget came from: { id, name, version } | null */
    public static function ofWidget(string $wid): ?array
    {
        foreach (self::read() as $id => $p) {
            if (in_array($wid, $p['widgets'] ?? [], true)) {
                return ['id' => $id, 'name' => $p['name'], 'version' => $p['version']];
            }
        }
        return null;
    }

    /* ------------------------------------------------------------------ install / update */

    /**
     * Install (or update) the package in a ZIP file the server received. $reinstall: the same version may be installed again.
     * → { ok, action: 'installed' | 'updated' | 'reinstalled', package: { id, name, version }, from?: version, widgets: [{ key, id, name }],
     *     kept: [{ key, id, dashboards }] } | { ok: false, error, detail? }
     */
    public static function install(string $zipFile, bool $reinstall = false): array
    {
        if (!self::available()) {
            return ['ok' => false, 'error' => 'zip_unavailable'];
        }
        if (StudioWidgets::dir() === null) {
            return ['ok' => false, 'error' => 'storage_unavailable'];
        }
        $size = @filesize($zipFile);
        if ($size === false || $size < 22 || $size > self::MAX_ZIP) {
            return ['ok' => false, 'error' => $size !== false && $size > self::MAX_ZIP ? 'too_large' : 'not_a_package'];
        }
        $zip = new ZipArchive();
        if ($zip->open($zipFile, ZipArchive::RDONLY) !== true) {
            return ['ok' => false, 'error' => 'not_a_package'];
        }
        $tmpDir = null;
        try {
            // 1 · the ZIP's entries: only the manifest, text files and pictures under assets/ — no folders elsewhere, no traversal, bounded sizes
            if ($zip->numFiles < 1 || $zip->numFiles > self::MAX_ENTRIES) {
                return ['ok' => false, 'error' => 'not_a_package', 'detail' => 'entries'];
            }
            $files = [];
            $total = 0;
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $st = $zip->statIndex($i);
                $name = is_array($st) ? (string) $st['name'] : '';
                if ($name === 'assets/' || $name === '') {
                    continue;
                }
                if (!preg_match(self::ENTRY, $name)) {
                    return ['ok' => false, 'error' => 'not_a_package', 'detail' => 'unexpected file: ' . mb_substr(preg_replace('/[^\x20-\x7e]/', '?', $name), 0, 80)];
                }
                $total += (int) $st['size'];
                if ((int) $st['size'] > UserAssets::MAX_BYTES || $total > self::MAX_UNPACKED) {
                    return ['ok' => false, 'error' => 'too_large'];
                }
                $files[$name] = $i;
            }
            if (!isset($files[self::MANIFEST])) {
                return ['ok' => false, 'error' => 'not_a_package', 'detail' => 'no ' . self::MANIFEST];
            }
            $raw = $zip->getFromIndex($files[self::MANIFEST], 2 * 1024 * 1024 + 1);
            $m = is_string($raw) && strlen($raw) <= 2 * 1024 * 1024 ? json_decode($raw, false, 128) : null;
            $why = null;
            $man = self::manifest($m, $why);
            if ($man === null) {
                return ['ok' => false, 'error' => 'invalid', 'detail' => $why];
            }
            // 2 · the engine it needs
            if ($man['requires'] > StudioWidgets::ENGINE_VERSION) {
                return ['ok' => false, 'error' => 'engine_too_old', 'required' => $man['requires'], 'current' => StudioWidgets::ENGINE_VERSION];
            }
            // 3 · new / update / reinstall / downgrade
            $reg = self::read();
            $prev = $reg[$man['id']] ?? null;
            $action = 'installed';
            if ($prev !== null) {
                $cmp = self::compare($man['version'], (string) $prev['version']);
                if ($cmp < 0) {
                    return ['ok' => false, 'error' => 'downgrade', 'installed' => $prev['version'], 'version' => $man['version']];
                }
                if ($cmp === 0 && !$reinstall) {
                    return ['ok' => false, 'error' => 'already_installed', 'installed' => $prev['version']];
                }
                $action = $cmp === 0 ? 'reinstalled' : 'updated';
            }
            // 4 · the pictures the definitions use must be in the package
            $used = [];
            foreach ($man['widgets'] as $w) {
                self::walk($w['definition'], static function ($v) use (&$used) {
                    if (is_string($v) && preg_match(self::ASSET_REF, $v, $mm)) {
                        $used[$mm[1]] = true;
                    }
                    return $v;
                });
            }
            foreach (array_keys($used) as $f) {
                if (!isset($files['assets/' . $f])) {
                    return ['ok' => false, 'error' => 'invalid', 'detail' => "a definition uses assets/$f, which the package does not contain"];
                }
            }
            // 5 · the collection (by name), the definitions checked BEFORE anything is written
            $colName = $man['collection'];
            $col = null;
            foreach (StudioWidgets::collections() as $c) {
                if (strcasecmp($c['name'], $colName) === 0) {
                    $col = $c['id'];
                }
            }
            $probeCol = $col ?? 'c000000000000';
            foreach ($man['widgets'] as $w) {
                $d = self::copy($w['definition']);
                $d = self::walk($d, static fn ($v) => is_string($v) && preg_match(self::ASSET_REF, $v) ? 'api/asset.php?id=' . str_repeat('0', 32) : $v);
                $d->meta->collection = $probeCol;
                if (!StudioWidgets::check($d, $why)) {
                    return ['ok' => false, 'error' => 'invalid', 'detail' => $w['key'] . ': ' . $why];
                }
            }
            $existing = count(StudioWidgets::list());
            $new = count(array_filter($man['widgets'], static fn ($w) => !isset($prev['widgets'][$w['key']])));
            if ($existing + $new > StudioWidgets::MAX_WIDGETS) {
                return ['ok' => false, 'error' => 'too_many'];
            }
            // 6 · the pictures: stored like uploads (three independent checks)
            $tmpDir = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'iqpkg-' . bin2hex(random_bytes(6));
            if (!@mkdir($tmpDir, 0700)) {
                return ['ok' => false, 'error' => 'storage_unavailable'];
            }
            $assets = [];
            foreach (array_keys($files) as $name) {
                if (!str_starts_with($name, 'assets/')) {
                    continue;
                }
                $f = substr($name, 7);
                $data = $zip->getFromIndex($files[$name], UserAssets::MAX_BYTES + 1);
                $tmp = $tmpDir . DIRECTORY_SEPARATOR . 'a' . count($assets);
                if (!is_string($data) || strlen($data) > UserAssets::MAX_BYTES || @file_put_contents($tmp, $data) !== strlen($data)) {
                    self::dropAssets($assets);
                    return ['ok' => false, 'error' => 'too_large'];
                }
                $whyA = null;
                $st = UserAssets::storeFile($tmp, $whyA);
                @unlink($tmp);
                if ($st === null) {
                    self::dropAssets($assets);
                    return ['ok' => false, 'error' => 'invalid', 'detail' => "assets/$f: " . $whyA];
                }
                $assets[$f] = $st['id'];
            }
            // 7 · the collection, then each widget (in place when updating)
            if ($col === null) {
                $c = StudioWidgets::createCollection($colName);
                if (!($c['ok'] ?? false)) {
                    self::dropAssets($assets);
                    return ['ok' => false, 'error' => 'invalid', 'detail' => 'collection: ' . ($c['error'] ?? '')];
                }
                $col = $c['collection']['id'];
            }
            $map = [];
            $done = [];
            foreach ($man['widgets'] as $w) {
                $d = self::copy($w['definition']);
                $d = self::walk($d, static fn ($v) => is_string($v) && preg_match(self::ASSET_REF, $v, $mm) ? UserAssets::ref($assets[$mm[1]]) : $v);
                $d->meta->collection = $col;
                $wid = $prev['widgets'][$w['key']] ?? null;
                $e = $wid !== null ? StudioWidgets::get($wid) : null;
                $r = $e !== null ? StudioWidgets::save($e['id'], $e['revision'], $d) : StudioWidgets::save(null, null, $d);
                if (!($r['ok'] ?? false)) {
                    // nothing half-done for a NEW install: what this call created is removed again
                    if ($prev === null) {
                        foreach ($map as $id0) {
                            $x = StudioWidgets::get($id0);
                            if ($x !== null) {
                                StudioWidgets::delete($x['id'], $x['revision']);
                            }
                        }
                        self::dropAssets($assets);
                    }
                    return ['ok' => false, 'error' => $r['error'] ?? 'write_failed', 'detail' => $w['key'] . ': ' . ($r['detail'] ?? '')];
                }
                $map[$w['key']] = $r['widget']['id'];
                $done[] = ['key' => $w['key'], 'id' => $r['widget']['id'], 'name' => (string) $d->meta->name];
            }
            // 8 · an update: the widgets the new version no longer has (deleted when unused), the pictures it no longer uses
            $kept = [];
            if ($prev !== null) {
                foreach ($prev['widgets'] as $k => $wid) {
                    if (isset($map[$k])) {
                        continue;
                    }
                    $e = StudioWidgets::get($wid);
                    if ($e === null) {
                        continue;
                    }
                    $u = StudioWidgets::usage($e['id']);
                    if ($u) {
                        $kept[] = ['key' => $k, 'id' => $e['id'], 'dashboards' => $u];
                        $map[$k] = $e['id'];                       // still the package's: a later removal deals with it
                    } else {
                        StudioWidgets::delete($e['id'], $e['revision']);
                    }
                }
                self::dropUnused(array_values(array_diff($prev['assets'] ?? [], $assets)));
            }
            $now = gmdate('Y-m-d\TH:i:s\Z');
            $reg = self::read();
            $reg[$man['id']] = ['name' => $man['name'], 'version' => $man['version'], 'description' => $man['description'], 'author' => $man['author'],
                'license' => $man['license'], 'requires' => ['studioEngine' => $man['requires']], 'collection' => $col, 'widgets' => $map, 'assets' => $assets,
                'installed' => $prev['installed'] ?? $now, 'updated' => $now];
            if (!self::write($reg)) {
                return ['ok' => false, 'error' => 'write_failed'];
            }
            return ['ok' => true, 'action' => $action, 'package' => ['id' => $man['id'], 'name' => $man['name'], 'version' => $man['version']],
                'from' => $prev['version'] ?? null, 'widgets' => $done, 'kept' => $kept];
        } finally {
            $zip->close();
            if ($tmpDir !== null) {
                foreach (glob($tmpDir . DIRECTORY_SEPARATOR . '*') ?: [] as $f) {
                    @unlink($f);
                }
                @rmdir($tmpDir);
            }
        }
    }

    /* ------------------------------------------------------------------ remove */

    /** remove an installed package: its widgets and pictures. Refused (nothing removed) while a dashboard places one of its widgets. */
    public static function remove(mixed $id): array
    {
        if (!is_string($id) || !preg_match(self::ID, $id)) {
            return ['ok' => false, 'error' => 'not_found'];
        }
        $reg = self::read();
        $p = $reg[$id] ?? null;
        if ($p === null) {
            return ['ok' => false, 'error' => 'not_found'];
        }
        $inUse = [];
        foreach ($p['widgets'] as $k => $wid) {
            if (StudioWidgets::get($wid) !== null && ($u = StudioWidgets::usage($wid))) {
                $inUse[] = ['key' => $k, 'id' => $wid, 'dashboards' => $u];
            }
        }
        if ($inUse) {
            return ['ok' => false, 'error' => 'in_use', 'widgets' => $inUse];
        }
        $deleted = [];
        foreach ($p['widgets'] as $wid) {
            $e = StudioWidgets::get($wid);
            if ($e !== null && (StudioWidgets::delete($e['id'], $e['revision'])['ok'] ?? false)) {
                $deleted[] = $e['id'];
            }
        }
        $assets = self::dropUnused(array_values($p['assets'] ?? []));
        $reg = self::read();
        unset($reg[$id]);
        if (!self::write($reg)) {
            return ['ok' => false, 'error' => 'write_failed'];
        }
        return ['ok' => true, 'package' => ['id' => $id, 'name' => $p['name'], 'version' => $p['version']], 'deleted' => $deleted, 'assets' => $assets];
    }

    /* ------------------------------------------------------------------ export */

    /**
     * Chosen widgets → a package ZIP (written to $out). $meta: { id?, name?, version?, description?, author?, license? } — unset values come
     * from the package the widgets were installed with, else from the first widget. → { ok, file name, package } | { ok: false, error }
     */
    public static function export(mixed $ids, array $meta, string $out): array
    {
        if (!self::available()) {
            return ['ok' => false, 'error' => 'zip_unavailable'];
        }
        if (!is_array($ids) || !$ids || count($ids) > self::MAX_WIDGETS) {
            return ['ok' => false, 'error' => 'bad_request'];
        }
        $ws = [];
        foreach ($ids as $wid) {
            $e = is_string($wid) ? StudioWidgets::get($wid) : null;
            if ($e === null) {
                return ['ok' => false, 'error' => 'not_found'];
            }
            $ws[] = $e;
        }
        $from = self::ofWidget($ws[0]['id']);
        $reg = $from ? self::read()[$from['id']] : null;
        $str = static fn ($v, $max) => is_string($v) && trim($v) !== '' && mb_strlen(trim($v)) <= $max && !preg_match('/[\x00-\x1f<>]/u', $v) ? trim($v) : null;
        $name = $str($meta['name'] ?? null, 60) ?? ($reg['name'] ?? (string) $ws[0]['definition']->meta->name);
        $pid = is_string($meta['id'] ?? null) && preg_match(self::ID, $meta['id']) && strlen($meta['id']) <= 64 ? $meta['id']
            : ($from['id'] ?? (trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($name)), '-') ?: 'studio-design'));
        $version = is_string($meta['version'] ?? null) && preg_match(self::VERSION, $meta['version']) ? $meta['version'] : ($reg['version'] ?? '1.0.0');
        $colId = $ws[0]['definition']->meta->collection ?? null;
        $colName = 'Studio Design';
        foreach (StudioWidgets::collections() as $c) {
            if ($c['id'] === $colId) {
                $colName = $c['name'];
            }
        }
        // the stored pictures the definitions use → assets/<id>.<ext>
        $assets = [];
        $widgets = [];
        $keys = [];
        foreach ($ws as $e) {
            $d = self::walk(self::copy($e['definition']), static function ($v) use (&$assets) {
                if (is_string($v) && preg_match('/^api\/asset\.php\?id=([0-9a-f]{32})$/', $v, $mm)) {
                    $f = UserAssets::find($mm[1]);
                    if ($f !== null) {
                        $file = $mm[1] . '.' . pathinfo($f[0], PATHINFO_EXTENSION);
                        $assets[$file] = $f[0];
                        return 'package:assets/' . $file;
                    }
                }
                return $v;
            });
            unset($d->meta->collection);
            $key = array_search($e['id'], $reg['widgets'] ?? [], true);
            if (!is_string($key)) {
                $key = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower((string) $d->meta->name)), '-') ?: 'widget';
                $key = substr($key, 0, 32);
            }
            $base = $key;
            for ($n = 2; isset($keys[$key]); $n++) {
                $key = $base . '-' . $n;
            }
            $keys[$key] = true;
            $d->meta->collection = 'studio-design';                 // a placeholder: the installer sets the collection it uses
            $widgets[] = ['key' => $key, 'definition' => $d];
        }
        $manifest = ['format' => self::FORMAT, 'version' => 2, 'exported' => gmdate('Y-m-d\TH:i:s\Z'),
            'package' => array_filter(['id' => $pid, 'name' => $name, 'version' => $version, 'description' => $str($meta['description'] ?? null, 200) ?? ($reg['description'] ?? null),
                'author' => $str($meta['author'] ?? null, 60) ?? ($reg['author'] ?? null), 'license' => $str($meta['license'] ?? null, 40) ?? ($reg['license'] ?? null),
                'requires' => ['studioEngine' => StudioWidgets::ENGINE_VERSION]], static fn ($v) => $v !== null),
            'collection' => $colName, 'widgets' => $widgets];
        $zip = new ZipArchive();
        if ($zip->open($out, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            return ['ok' => false, 'error' => 'write_failed'];
        }
        $zip->addFromString(self::MANIFEST, (string) json_encode($manifest, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT | JSON_PRESERVE_ZERO_FRACTION) . "\n");
        foreach ($assets as $file => $path) {
            $zip->addFile($path, 'assets/' . $file);
        }
        $zip->close();
        return ['ok' => true, 'file' => $pid . '-' . $version . '.iniqdash-design.zip', 'package' => ['id' => $pid, 'name' => $name, 'version' => $version]];
    }

    /* ------------------------------------------------------------------ internals */

    /** the manifest, checked → [id, name, version, description, author, license, requires, collection, widgets] | null + $why */
    private static function manifest(mixed $m, ?string &$why): ?array
    {
        if (!is_object($m) || ($m->format ?? null) !== self::FORMAT || ($m->version ?? null) !== 2 || !is_object($m->package ?? null)) {
            $why = 'not a Widget Studio design package (format ' . self::FORMAT . ', version 2)';
            return null;
        }
        $p = $m->package;
        $txt = static fn ($v, $max) => is_string($v) && trim($v) !== '' && mb_strlen($v) <= $max && !preg_match('/[\x00-\x1f<>]/u', $v);
        if (!is_string($p->id ?? null) || strlen($p->id) > 64 || !preg_match(self::ID, $p->id)) {
            $why = 'package.id: lowercase letters, digits and . _ - (up to 64)';
            return null;
        }
        if (!$txt($p->name ?? null, 60)) {
            $why = 'package.name: plain text, 1–60 characters';
            return null;
        }
        if (!is_string($p->version ?? null) || !preg_match(self::VERSION, $p->version)) {
            $why = 'package.version: x.y.z';
            return null;
        }
        $req = is_object($p->requires ?? null) ? ($p->requires->studioEngine ?? null) : null;
        if (!is_int($req) || $req < 1 || $req > 999) {
            $why = 'package.requires.studioEngine: the Widget Studio engine version it needs (a whole number)';
            return null;
        }
        foreach (['description' => 200, 'author' => 60, 'license' => 40] as $k => $max) {
            if (isset($p->$k) && !$txt($p->$k, $max)) {
                $why = "package.$k: plain text, up to $max characters";
                return null;
            }
        }
        $col = $m->collection ?? 'Studio Design';
        if (!$txt($col, 60)) {
            $why = 'collection: a collection name';
            return null;
        }
        if (!is_array($m->widgets ?? null) || !$m->widgets || count($m->widgets) > self::MAX_WIDGETS) {
            $why = 'widgets: 1–' . self::MAX_WIDGETS . ' Widget Studio definitions';
            return null;
        }
        $widgets = [];
        $seen = [];
        foreach ($m->widgets as $w) {
            if (!is_object($w) || !is_string($w->key ?? null) || !preg_match(self::KEY, $w->key) || isset($seen[$w->key]) || !is_object($w->definition ?? null)
                || !is_object($w->definition->meta ?? null)) {
                $why = 'widgets[]: { key (unique, a-z 0-9 _ -), definition }';
                return null;
            }
            $seen[$w->key] = true;
            $widgets[] = ['key' => $w->key, 'definition' => $w->definition];
        }
        return ['id' => $p->id, 'name' => trim($p->name), 'version' => $p->version, 'description' => isset($p->description) ? trim($p->description) : null,
            'author' => isset($p->author) ? trim($p->author) : null, 'license' => isset($p->license) ? trim($p->license) : null, 'requires' => $req,
            'collection' => trim($col), 'widgets' => $widgets];
    }

    /** -1 · 0 · 1 */
    public static function compare(string $a, string $b): int
    {
        preg_match(self::VERSION, $a, $x);
        preg_match(self::VERSION, $b, $y);
        for ($i = 1; $i <= 3; $i++) {
            $d = (int) ($x[$i] ?? 0) <=> (int) ($y[$i] ?? 0);
            if ($d !== 0) {
                return $d;
            }
        }
        return 0;
    }

    /** every value of a decoded JSON structure, through $f (strings, numbers…; objects and arrays are walked) */
    private static function walk(mixed $v, callable $f): mixed
    {
        if (is_object($v)) {
            foreach (get_object_vars($v) as $k => $x) {
                $v->$k = self::walk($x, $f);
            }
            return $v;
        }
        if (is_array($v)) {
            foreach ($v as $k => $x) {
                $v[$k] = self::walk($x, $f);
            }
            return $v;
        }
        return $f($v);
    }

    private static function copy(object $o): object
    {
        return json_decode((string) json_encode($o, JSON_PRESERVE_ZERO_FRACTION), false, 128);
    }

    /** pictures a failed install stored — removed again */
    private static function dropAssets(array $assets): void
    {
        foreach ($assets as $aid) {
            UserAssets::remove($aid);
        }
    }

    /** remove these pictures unless a Studio widget, a dashboard or another package still uses one → the ids removed */
    private static function dropUnused(array $ids): array
    {
        if (!$ids) {
            return [];
        }
        require_once __DIR__ . '/Dashboards.php';
        $all = '';
        foreach (StudioWidgets::list() as $w) {
            $all .= json_encode($w['definition'], JSON_UNESCAPED_SLASHES);
        }
        foreach (Dashboards::list() as $d) {
            $e = Dashboards::get($d['id'] ?? null);
            $all .= $e !== null ? json_encode($e['dashboard'], JSON_UNESCAPED_SLASHES) : '"unreadable"';
        }
        if (str_contains($all, '"unreadable"')) {
            return [];                                              // nothing is removed on a guess
        }
        $owned = [];
        foreach (self::read() as $p) {
            foreach ($p['assets'] ?? [] as $aid) {
                $owned[$aid] = ($owned[$aid] ?? 0) + 1;
            }
        }
        $out = [];
        foreach ($ids as $aid) {
            if (is_string($aid) && preg_match(UserAssets::ID, $aid) && !str_contains($all, $aid) && ($owned[$aid] ?? 0) <= 1 && UserAssets::remove($aid)) {
                $out[] = $aid;
            }
        }
        return $out;
    }

    private static function file(): ?string
    {
        $d = StudioWidgets::dir();
        return $d === null ? null : $d . DIRECTORY_SEPARATOR . 'packages.json';
    }

    private static function read(): array
    {
        $f = self::file();
        $j = $f !== null && is_file($f) ? json_decode((string) @file_get_contents($f), true) : null;
        $out = [];
        foreach (is_array($j) && ($j['format'] ?? null) === 1 && is_array($j['packages'] ?? null) ? $j['packages'] : [] as $id => $p) {
            if (is_string($id) && preg_match(self::ID, $id) && is_array($p) && is_array($p['widgets'] ?? null) && is_string($p['version'] ?? null) && is_string($p['name'] ?? null)) {
                $p['widgets'] = array_filter($p['widgets'], static fn ($w, $k) => is_string($k) && is_string($w) && preg_match(StudioWidgets::ID, $w), ARRAY_FILTER_USE_BOTH);
                $p['assets'] = array_filter(is_array($p['assets'] ?? null) ? $p['assets'] : [], static fn ($a) => is_string($a) && preg_match(UserAssets::ID, $a));
                $out[$id] = $p;
            }
        }
        return $out;
    }

    private static function write(array $reg): bool
    {
        $f = self::file();
        if ($f === null) {
            return false;
        }
        $json = json_encode(['format' => 1, 'packages' => (object) $reg], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        $tmp = $f . '.' . bin2hex(random_bytes(6)) . '.tmp';
        $old = umask(0077);
        try {
            if (!is_string($json) || @file_put_contents($tmp, $json) !== strlen($json) || !@rename($tmp, $f)) {
                @unlink($tmp);
                return false;
            }
            return true;
        } finally {
            umask($old);
        }
    }
}
