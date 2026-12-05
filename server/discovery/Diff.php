<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

/**
 * SMART DISCOVERY — CHANGE DETECTION: the BASELINE (the inventory the user has reviewed) against the CURRENT scan. Pure: no I/O.
 *
 * Matching, most reliable first:
 *   1. the same key (entity registry entry id, or the entity id for entities without a registry entry)  → the same entity
 *   2. the same integration unique id (u) on a key that disappeared and one that appeared                 → the same entity, re-created
 *   3. LIMITED scans only (no registry): one vanished and one new entity of the same domain, device class, unit and area, with a
 *      similar name → a POSSIBLE rename (confidence "uncertain": never applied without the user's confirmation)
 *
 * Change kinds (each { id, kind, … }, id = a stable hash of what changed — the same change keeps its id from scan to scan):
 *   device_new · entity_new · area_new · area_renamed · area_removed · device_renamed · device_moved · entity_moved ·
 *   entity_renamed (entity id changed) · entity_name (display name changed) · capability_changed · entity_unavailable · entity_disabled ·
 *   entity_removed · device_removed · possible_rename
 *
 * REMOVALS are only reported from a COMPLETE scan (opts.complete) that is not suspiciously small (fewer than half the baseline's
 * entities: Home Assistant still starting, an integration reloading) — otherwise `withheld` says how many were held back. An entity that
 * is merely unavailable, or whose integration was disabled (the registry still lists it), is never "removed". LIMITED scans report a
 * removal only once it was missing in `minMisses` successive scans (opts.misses: key → count, kept by the caller).
 */
final class DiscoveryDiff
{
    /**
     * @param array $base { entities, devices, areas }   @param array $cur the same shape (a scan)
     * @param array $opts { complete: bool, mode: 'full'|'limited', misses: [key => n], minMisses: int }
     * @return array{changes:list<array>, withheld:int, missing:list<string>}
     */
    public static function diff(array $base, array $cur, array $opts = []): array
    {
        $be = $base['entities'] ?? [];
        $ce = $cur['entities'] ?? [];
        $bd = $base['devices'] ?? [];
        $cd = $cur['devices'] ?? [];
        $ba = $base['areas'] ?? [];
        $ca = $cur['areas'] ?? [];
        $limited = ($opts['mode'] ?? 'full') !== 'full';
        $out = [];
        $add = static function (array $c) use (&$out): void {
            $c['id'] = substr(hash('sha256', json_encode($c, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)), 0, 16);
            $out[] = $c;
        };

        // ---- AREAS
        foreach ($ca as $id => $name) {
            if (!isset($ba[$id])) {
                $add(['kind' => 'area_new', 'area' => $id, 'name' => $name]);
            } elseif ($ba[$id] !== $name) {
                $add(['kind' => 'area_renamed', 'area' => $id, 'old' => $ba[$id], 'new' => $name]);
            }
        }
        if (($opts['complete'] ?? false) && !$limited) {
            foreach ($ba as $id => $name) {
                if (!isset($ca[$id])) {
                    $add(['kind' => 'area_removed', 'area' => $id, 'name' => $name]);
                }
            }
        }

        // ---- ENTITIES: by key, then by unique id
        $gone = array_diff_key($be, $ce);
        $fresh = array_diff_key($ce, $be);
        $pairs = [];                                   // [baseRecord, curRecord, how]
        foreach (array_intersect_key($be, $ce) as $k => $b) {
            $pairs[] = [$b, $ce[$k], 'key'];
        }
        $byU = [];
        foreach ($fresh as $k => $c) {
            if (isset($c['u'])) {
                $byU[$c['u']][] = $k;
            }
        }
        foreach ($gone as $k => $b) {
            if (isset($b['u']) && count($byU[$b['u']] ?? []) === 1) {
                $nk = $byU[$b['u']][0];
                $pairs[] = [$b, $fresh[$nk], 'unique_id'];
                unset($gone[$k], $fresh[$nk]);
            }
        }
        // LIMITED: a conservative "possible rename" — same domain / class / unit / area and a similar name; one candidate only
        if ($limited) {
            foreach ($gone as $k => $b) {
                $cands = array_keys(array_filter($fresh, static fn ($c) => $c['dom'] === $b['dom'] && ($c['dc'] ?? null) === ($b['dc'] ?? null)
                    && ($c['unit'] ?? null) === ($b['unit'] ?? null) && ($c['a'] ?? null) === ($b['a'] ?? null) && self::similar($b['n'], $c['n'])));
                if (count($cands) === 1) {
                    $c = $fresh[$cands[0]];
                    $add(['kind' => 'possible_rename', 'key' => $c['k'], 'oldKey' => $k, 'old' => $b['e'], 'new' => $c['e'], 'name' => $c['n'], 'confidence' => 'uncertain']);
                    unset($gone[$k], $fresh[$cands[0]]);
                }
            }
        }

        foreach ($pairs as [$b, $c, $how]) {
            $k = $c['k'];
            if ($b['e'] !== $c['e']) {
                $add(['kind' => 'entity_renamed', 'key' => $k, 'oldKey' => $b['k'], 'old' => $b['e'], 'new' => $c['e'], 'name' => $c['n'], 'device' => $c['d'] ?? null,
                    'confidence' => 'confirmed', 'how' => $how]);
            } elseif ($b['n'] !== $c['n']) {
                $add(['kind' => 'entity_name', 'key' => $k, 'entity' => $c['e'], 'old' => $b['n'], 'new' => $c['n']]);
            }
            $deviceMoved = isset($c['d'], $bd[$c['d']], $cd[$c['d']]) && ($bd[$c['d']]['a'] ?? null) !== ($cd[$c['d']]['a'] ?? null);
            if (($b['a'] ?? null) !== ($c['a'] ?? null) && (!$deviceMoved || !empty($c['own']))) {
                $add(['kind' => 'entity_moved', 'key' => $k, 'entity' => $c['e'], 'name' => $c['n'], 'from' => $b['a'] ?? null, 'to' => $c['a'] ?? null]);
            }
            if (($b['cap'] ?? null) !== ($c['cap'] ?? null) && ($c['st'] ?? 'ok') === 'ok' && ($b['st'] ?? 'ok') === 'ok') {
                $add(['kind' => 'capability_changed', 'key' => $k, 'entity' => $c['e'], 'name' => $c['n'], 'old' => $b['cap'] ?? null, 'new' => $c['cap'] ?? null,
                    'added' => array_values(array_diff(self::caps($c['cap'] ?? null), self::caps($b['cap'] ?? null)))]);
            }
            if (empty($b['dis']) && !empty($c['dis'])) {
                $add(['kind' => 'entity_disabled', 'key' => $k, 'entity' => $c['e'], 'name' => $c['n']]);
            } elseif (($c['st'] ?? 'ok') === 'unavailable' && ($b['st'] ?? 'ok') !== 'unavailable') {
                $add(['kind' => 'entity_unavailable', 'key' => $k, 'entity' => $c['e'], 'name' => $c['n'], 'device' => $c['d'] ?? null]);
            }
        }

        // ---- DEVICES: new, renamed, moved
        $newDev = [];
        foreach ($cd as $id => $d) {
            if (!isset($bd[$id])) {
                $ents = array_values(array_map(static fn ($c) => $c['k'], array_filter($fresh, static fn ($c) => ($c['d'] ?? null) === $id)));
                if ($ents !== [] && empty($d['dis'])) {
                    $newDev[$id] = true;
                    $add(['kind' => 'device_new', 'device' => $id, 'name' => $d['n'], 'area' => $d['a'] ?? null, 'entities' => $ents]);
                }
                continue;
            }
            $b = $bd[$id];
            if ($b['n'] !== $d['n']) {
                $add(['kind' => 'device_renamed', 'device' => $id, 'old' => $b['n'], 'new' => $d['n']]);
            }
            if (($b['a'] ?? null) !== ($d['a'] ?? null)) {
                $add(['kind' => 'device_moved', 'device' => $id, 'name' => $d['n'], 'from' => $b['a'] ?? null, 'to' => $d['a'] ?? null]);
            }
        }
        foreach ($fresh as $k => $c) {
            if (isset($c['d']) && isset($newDev[$c['d']])) {
                continue;                              // part of a new device
            }
            if (!empty($c['dis'])) {
                continue;                              // a disabled entity is not "new": it shows nothing
            }
            $add(['kind' => 'entity_new', 'key' => $k, 'entity' => $c['e'], 'name' => $c['n'], 'device' => $c['d'] ?? null, 'area' => $c['a'] ?? null]);
        }

        // ---- REMOVALS (guarded)
        $withheld = 0;
        $missing = [];
        $complete = (bool) ($opts['complete'] ?? false);
        $suspicious = count($be) >= 20 && count($ce) < count($be) / 2;
        $minMisses = max(1, (int) ($opts['minMisses'] ?? 2));
        $goneDevices = [];
        foreach ($gone as $k => $b) {
            $missing[] = $k;
            if (!$complete || $suspicious || ($limited && (int) (($opts['misses'] ?? [])[$k] ?? 0) + 1 < $minMisses)) {
                $withheld++;
                continue;
            }
            if (isset($b['d']) && !isset($cd[$b['d']]) && isset($bd[$b['d']])) {
                $goneDevices[$b['d']][] = $b;
                continue;
            }
            $add(['kind' => 'entity_removed', 'key' => $k, 'entity' => $b['e'], 'name' => $b['n'], 'device' => $b['d'] ?? null, 'area' => $b['a'] ?? null,
                'confidence' => $limited ? 'uncertain' : 'confirmed']);
        }
        foreach ($goneDevices as $id => $list) {
            $add(['kind' => 'device_removed', 'device' => $id, 'name' => $bd[$id]['n'], 'area' => $bd[$id]['a'] ?? null, 'entities' => array_map(static fn ($b) => $b['k'], $list),
                'entityIds' => array_map(static fn ($b) => $b['e'], $list)]);
        }
        return ['changes' => $out, 'withheld' => $withheld, 'missing' => $missing];
    }

    /** two names that may be the same thing renamed: equal after folding, or one contains the other, or they share most words */
    public static function similar(string $a, string $b): bool
    {
        $f = static fn (string $s) => trim(preg_replace('/[^a-z0-9]+/', ' ', strtolower(iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $s) ?: $s)) ?? '');
        $x = $f($a);
        $y = $f($b);
        if ($x === '' || $y === '') {
            return false;
        }
        if ($x === $y || str_contains($x, $y) || str_contains($y, $x)) {
            return true;
        }
        $wx = array_unique(explode(' ', $x));
        $wy = array_unique(explode(' ', $y));
        $common = count(array_intersect($wx, $wy));
        return $common >= 1 && $common / max(count($wx), count($wy)) >= 0.5;
    }

    private static function caps(?string $s): array
    {
        return $s === null || $s === '' ? [] : explode(';', $s);
    }

    /**
     * Accept changes INTO the baseline (the user applied, ignored or reviewed them): the baseline then holds the current record of each
     * entity / device / area named. Returns the new baseline. Only what the changes name is touched.
     */
    public static function accept(array $base, array $cur, array $changes): array
    {
        foreach ($changes as $c) {
            switch ($c['kind']) {
                case 'area_new':
                case 'area_renamed':
                    $base['areas'][$c['area']] = $cur['areas'][$c['area']] ?? $c['name'] ?? $c['new'];
                    break;
                case 'area_removed':
                    unset($base['areas'][$c['area']]);
                    break;
                case 'device_new':
                    if (isset($cur['devices'][$c['device']])) {
                        $base['devices'][$c['device']] = $cur['devices'][$c['device']];
                    }
                    foreach ($c['entities'] as $k) {
                        if (isset($cur['entities'][$k])) {
                            $base['entities'][$k] = $cur['entities'][$k];
                        }
                    }
                    break;
                case 'device_renamed':
                case 'device_moved':
                    if (isset($cur['devices'][$c['device']])) {
                        $base['devices'][$c['device']] = $cur['devices'][$c['device']];
                    }
                    if ($c['kind'] === 'device_moved') {
                        // its entities moved with it (their area is the device's): their records follow, or they would look "moved" next time
                        foreach ($cur['entities'] as $k => $e) {
                            if (($e['d'] ?? null) === $c['device'] && isset($base['entities'][$k]) && empty($e['own'])) {
                                $base['entities'][$k]['a'] = $e['a'] ?? null;
                                if (!isset($e['a'])) {
                                    unset($base['entities'][$k]['a']);
                                }
                            }
                        }
                    }
                    break;
                case 'device_removed':
                    unset($base['devices'][$c['device']]);
                    foreach ($c['entities'] as $k) {
                        unset($base['entities'][$k]);
                    }
                    break;
                case 'entity_removed':
                    unset($base['entities'][$c['key']]);
                    break;
                case 'entity_renamed':
                case 'possible_rename':
                    unset($base['entities'][$c['oldKey']]);
                    // no break: the new record replaces it
                default:
                    if (isset($c['key'], $cur['entities'][$c['key']])) {
                        $base['entities'][$c['key']] = $cur['entities'][$c['key']];
                    }
            }
        }
        return $base;
    }
}
