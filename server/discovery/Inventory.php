<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

/**
 * SMART DISCOVERY — THE HOME ASSISTANT INVENTORY (read-only).
 *
 * One scan = GET /api/states (every entity with its attributes) + ONE WebSocket connection with three registry commands
 * (config/entity_registry/list · config/device_registry/list · config/area_registry/list). Nothing in Home Assistant is changed.
 *
 * IDENTITY. An entity is identified by its ENTITY REGISTRY ENTRY ID ("r:<id>"): Home Assistant keeps that id when the user renames the
 * entity id (light.living_main → light.living_ceiling) or its name, and when it is moved to another area. Its integration's own unique
 * id (platform + unique_id, kept as a short hash "u") recognises an entity that was deleted and created again by the same integration.
 * Without the registry (an older Home Assistant, a token that may not read it) the scan is LIMITED: entities are known by their entity
 * id only ("e:<entity id>"), areas come from the discovery template, and the change detection is conservative (Diff).
 *
 * The inventory keeps only what synchronisation needs (no states, no attributes beyond a capability signature, no credentials):
 *   entities  key → { k, e (entity id), u?, d? (device id), a? (area id: its own, else its device's), own? (entity has its own area),
 *                     n (name), dom, dc?, unit?, pl? (integration), cat? (config | diagnostic), hid?, dis? (disabled), st (ok | unavailable |
 *                     absent: registered but not in the state list), cap? (capability signature) }
 *   devices   id → { n, a?, mf?, md?, svc? (a service, not a physical device), dis? }
 *   areas     id → name
 * The scan also returns `rows`: the entities in the discovery format the generator already uses (api/ha_entities.php), plus `x` (the few
 * attributes a widget recommendation needs: colour modes, supported features, HVAC modes…) — for the browser, never stored.
 */
final class DiscoveryInventory
{
    public const VERSION = 1;
    private const ID = '/^[a-z_]+\.[a-z0-9_]+$/';
    private const RID = '/^[A-Za-z0-9_-]{1,64}$/';

    /**
     * @return array{ok:bool, error:?string, mode?:string, complete?:bool, entities?:array, devices?:array, areas?:array, rows?:array,
     *               notes?:list<string>, ms?:int}
     *   error: unreachable | timeout | auth | http | too_large | invalid (Home Assistant answered something that is not a state list)
     */
    public static function scan(HaClient $c): array
    {
        $t0 = microtime(true);
        $r = $c->request('GET', '/api/states', null, 30, 64 * 1024 * 1024);
        if ($r['error'] !== null) {
            return ['ok' => false, 'error' => $r['error'] === 'auth' || $r['status'] === 401 ? 'auth' : (string) $r['error']];
        }
        if (!is_array($r['body']) || !array_is_list($r['body'])) {
            return ['ok' => false, 'error' => 'invalid'];
        }
        $states = [];
        foreach ($r['body'] as $s) {
            if (is_array($s) && is_string($s['entity_id'] ?? null) && preg_match(self::ID, $s['entity_id']) && strlen($s['entity_id']) <= 255) {
                $states[$s['entity_id']] = $s;
            }
        }
        $notes = [];
        $ws = $c->ws([['type' => 'config/entity_registry/list'], ['type' => 'config/device_registry/list'], ['type' => 'config/area_registry/list']], 20, 64 * 1024 * 1024);
        $ok = static fn (int $i) => $ws['error'] === null && isset($ws['results'][$i]) && $ws['results'][$i]['success'] && is_array($ws['results'][$i]['result']);
        $full = $ok(0) && $ok(1) && $ok(2);
        $inv = $full ? self::fromRegistry($states, $ws['results'][0]['result'], $ws['results'][1]['result'], $ws['results'][2]['result'])
            : self::limited($c, $states, $notes);
        if (!$full) {
            $notes[] = $ws['error'] !== null ? 'registry_unreachable' : 'registry_refused';
        }
        $inv['ok'] = true;
        $inv['error'] = null;
        $inv['mode'] = $full ? 'full' : 'limited';
        $inv['complete'] = $states !== [];             // an empty state list is Home Assistant starting up — never "everything was removed"
        if ($states === []) {
            $notes[] = 'no_states';
        }
        $inv['notes'] = $notes;
        $inv['ms'] = (int) round((microtime(true) - $t0) * 1000);
        return $inv;
    }

    /** the full inventory from the three registries + the state list */
    public static function fromRegistry(array $states, array $er, array $dr, array $ar): array
    {
        $areas = [];
        foreach ($ar as $a) {
            if (is_array($a) && self::rid($a['area_id'] ?? null)) {
                $areas[$a['area_id']] = self::text($a['name'] ?? null, 100) ?? $a['area_id'];
            }
        }
        $devices = [];
        foreach ($dr as $d) {
            if (!is_array($d) || !self::rid($d['id'] ?? null)) {
                continue;
            }
            $n = self::text($d['name_by_user'] ?? null, 120) ?? self::text($d['name'] ?? null, 120);
            $devices[$d['id']] = array_filter([
                'n'   => $n ?? 'Device',
                'a'   => self::rid($d['area_id'] ?? null) && isset($areas[$d['area_id']]) ? $d['area_id'] : null,
                'mf'  => self::text($d['manufacturer'] ?? null, 80),
                'md'  => self::text($d['model'] ?? null, 80),
                'svc' => ($d['entry_type'] ?? null) === 'service' ? true : null,
                'dis' => !empty($d['disabled_by']) ? true : null,
            ], static fn ($v) => $v !== null);
        }
        $entities = [];
        $rows = [];
        $seen = [];
        foreach ($er as $e) {
            if (!is_array($e) || !is_string($e['entity_id'] ?? null) || !preg_match(self::ID, $e['entity_id'])) {
                continue;
            }
            $eid = $e['entity_id'];
            $seen[$eid] = true;
            $s = $states[$eid] ?? null;
            $a = is_array($s['attributes'] ?? null) ? $s['attributes'] : [];
            $dev = self::rid($e['device_id'] ?? null) ? $e['device_id'] : null;
            $own = self::rid($e['area_id'] ?? null) && isset($areas[$e['area_id']]) ? $e['area_id'] : null;
            $area = $own ?? ($dev !== null ? ($devices[$dev]['a'] ?? null) : null);
            $cat = in_array($e['entity_category'] ?? null, ['config', 'diagnostic'], true) ? $e['entity_category'] : null;
            $name = self::text($a['friendly_name'] ?? null, 160) ?? self::text($e['name'] ?? null, 160) ?? self::text($e['original_name'] ?? null, 160) ?? $eid;
            $key = self::rid($e['id'] ?? null) ? 'r:' . $e['id'] : 'e:' . $eid;
            $rec = self::record($key, $eid, $name, $s, $a, [
                'u'   => is_string($e['unique_id'] ?? null) && is_string($e['platform'] ?? null) ? substr(hash('sha256', $e['platform'] . '|' . $e['unique_id']), 0, 20) : null,
                'd'   => $dev,
                'a'   => $area,
                'own' => $own !== null ? true : null,
                'pl'  => is_string($e['platform'] ?? null) && preg_match('/^[a-z0-9_]{1,64}$/', $e['platform']) ? $e['platform'] : null,
                'cat' => $cat,
                'hid' => !empty($e['hidden_by']) ? true : null,
                'dis' => !empty($e['disabled_by']) ? true : null,
            ]);
            $entities[$key] = $rec;
            if ($s !== null) {
                $rows[] = self::row($rec, $s, $a, $areas, $devices);
            }
        }
        // entities WITHOUT a registry entry (no unique id: template / YAML entities, groups): known by their entity id
        foreach ($states as $eid => $s) {
            if (isset($seen[$eid])) {
                continue;
            }
            $a = is_array($s['attributes'] ?? null) ? $s['attributes'] : [];
            $rec = self::record('e:' . $eid, $eid, self::text($a['friendly_name'] ?? null, 160) ?? $eid, $s, $a, []);
            $entities[$rec['k']] = $rec;
            $rows[] = self::row($rec, $s, $a, $areas, $devices);
        }
        return ['entities' => $entities, 'devices' => $devices, 'areas' => $areas, 'rows' => $rows];
    }

    /** LIMITED: no registry — the state list, and the areas the discovery template can still tell (HaService::discover) */
    private static function limited(HaClient $c, array $states, array &$notes): array
    {
        $areas = [];
        $areaOf = [];
        $d = (new HaService($c))->discover(true);
        if ($d['connected']) {
            foreach ($d['areas'] ?? [] as $a) {
                if (self::rid($a['id'] ?? null)) {
                    $areas[$a['id']] = self::text($a['name'] ?? null, 100) ?? $a['id'];
                }
            }
            foreach ($d['entities'] as $row) {
                if (self::rid($row['areaId'] ?? null) && isset($areas[$row['areaId']])) {
                    $areaOf[$row['id']] = $row['areaId'];
                }
            }
        } else {
            $notes[] = 'areas_unavailable';
        }
        $entities = [];
        $rows = [];
        foreach ($states as $eid => $s) {
            $a = is_array($s['attributes'] ?? null) ? $s['attributes'] : [];
            $rec = self::record('e:' . $eid, $eid, self::text($a['friendly_name'] ?? null, 160) ?? $eid, $s, $a, ['a' => $areaOf[$eid] ?? null]);
            $entities[$rec['k']] = $rec;
            $rows[] = self::row($rec, $s, $a, $areas, []);
        }
        return ['entities' => $entities, 'devices' => [], 'areas' => $areas, 'rows' => $rows];
    }

    private static function record(string $key, string $eid, string $name, ?array $s, array $a, array $extra): array
    {
        $dom = explode('.', $eid, 2)[0];
        $state = $s === null ? null : (string) ($s['state'] ?? '');
        return array_filter([
            'k'    => $key,
            'e'    => $eid,
            'n'    => $name,
            'dom'  => $dom,
            'dc'   => self::token($a['device_class'] ?? null),
            'unit' => self::text($a['unit_of_measurement'] ?? null, 16),
            'st'   => $s === null ? 'absent' : ($state === 'unavailable' ? 'unavailable' : 'ok'),
            'cap'  => $s === null ? null : self::capabilities($dom, $a),
        ] + $extra, static fn ($v) => $v !== null);
    }

    /**
     * A device's CAPABILITY SIGNATURE (what the widgets can use): colour modes, supported feature bits, HVAC / fan / preset modes, the
     * extra readings a climate entity exposes, a sensor's unit and state class. Short, sorted, stable — a change means "new capability".
     */
    public static function capabilities(string $dom, array $a): ?string
    {
        $t = [];
        if (is_int($a['supported_features'] ?? null) && $a['supported_features'] > 0) {
            $t[] = 'sf' . $a['supported_features'];
        }
        foreach (['supported_color_modes' => 'cm', 'hvac_modes' => 'hv', 'fan_modes' => 'fm', 'preset_modes' => 'pm', 'swing_modes' => 'sw', 'source_list' => null] as $k => $p) {
            if ($p !== null && is_array($a[$k] ?? null)) {
                $v = array_values(array_filter($a[$k], static fn ($x) => is_string($x) && preg_match('/^[A-Za-z0-9_ -]{1,32}$/', $x)));
                sort($v);
                if ($v !== []) {
                    $t[] = $p . ':' . implode(',', array_slice($v, 0, 12));
                }
            }
        }
        foreach (['current_humidity' => 'hum', 'current_temperature' => 'cur', 'brightness' => 'br', 'percentage' => 'pct', 'current_position' => 'pos', 'battery_level' => 'bat'] as $k => $p) {
            if (array_key_exists($k, $a)) {
                $t[] = $p;
            }
        }
        if (is_string($a['state_class'] ?? null) && preg_match('/^[a-z_]{1,32}$/', $a['state_class'])) {
            $t[] = 'sc:' . $a['state_class'];
        }
        if ($t === []) {
            return null;
        }
        sort($t);
        return substr(implode(';', $t), 0, 240);
    }

    /** the generator's discovery row (api/ha_entities.php) + `x`: what a widget recommendation reads */
    private static function row(array $rec, array $s, array $a, array $areas, array $devices): array
    {
        $row = [
            'id' => $rec['e'], 'domain' => $rec['dom'], 'name' => $rec['n'], 'state' => mb_substr((string) ($s['state'] ?? ''), 0, 120),
            'unit' => $rec['unit'] ?? null, 'dc' => $rec['dc'] ?? null, 'area' => isset($rec['a']) ? ($areas[$rec['a']] ?? null) : null, 'areaId' => $rec['a'] ?? null,
            'key' => $rec['k'],
        ];
        foreach (['cat', 'pl' => 'platform', 'd' => 'device'] as $from => $to) {
            $f = is_int($from) ? $to : $from;
            if (isset($rec[$f])) {
                $row[$to] = $rec[$f];
            }
        }
        if (!empty($rec['hid'])) {
            $row['hidden'] = true;
        }
        if (isset($rec['d'], $devices[$rec['d']])) {
            $dv = $devices[$rec['d']];
            $row['deviceName'] = $dv['n'];
            if (isset($dv['md'])) {
                $row['model'] = $dv['md'];
            }
            if (!empty($dv['svc'])) {
                $row['service'] = true;
            }
        }
        if (is_string($a['state_class'] ?? null) && preg_match('/^[a-z_]{1,32}$/', $a['state_class'])) {
            $row['sc'] = $a['state_class'];
        }
        if (is_array($a['entity_id'] ?? null) && array_is_list($a['entity_id'])) {
            $m = array_values(array_filter($a['entity_id'], static fn ($x) => is_string($x) && preg_match(self::ID, $x)));
            if ($m !== []) {
                $row['members'] = array_slice($m, 0, 64);
            }
        }
        $x = [];
        if (is_int($a['supported_features'] ?? null)) {
            $x['sf'] = $a['supported_features'];
        }
        foreach (['supported_color_modes' => 'cm', 'hvac_modes' => 'hv', 'options' => 'opt'] as $k => $p) {
            if (is_array($a[$k] ?? null)) {
                $v = array_values(array_filter($a[$k], static fn ($y) => is_string($y) && strlen($y) <= 40));
                if ($v !== []) {
                    $x[$p] = array_slice($v, 0, 16);
                }
            }
        }
        foreach (['current_humidity' => 'hum', 'brightness' => 'br', 'current_position' => 'pos'] as $k => $p) {
            if (array_key_exists($k, $a)) {
                $x[$p] = true;
            }
        }
        if ($x !== []) {
            $row['x'] = $x;
        }
        // the ATTRIBUTE NAMES the entity reports (names only — never their values: a review lists what an entity offers)
        $names = array_values(array_filter(array_keys($a), static fn ($k) => is_string($k) && preg_match('/^[a-z0-9_]{1,48}$/', $k)
            && !in_array($k, ['friendly_name', 'icon', 'entity_picture', 'access_token', 'token', 'password', 'api_key'], true)));
        if ($names !== []) {
            sort($names);
            $row['attrs'] = array_slice($names, 0, 40);
        }
        return $row;
    }

    private static function rid(mixed $v): bool
    {
        return is_string($v) && (bool) preg_match(self::RID, $v);
    }

    /** a plain text from Home Assistant: untrusted — control characters and markup brackets removed, length capped */
    public static function text(mixed $v, int $max): ?string
    {
        if (!is_string($v) && !is_int($v) && !is_float($v)) {
            return null;
        }
        $t = trim(preg_replace('/\s+/u', ' ', str_replace(['<', '>'], '', preg_replace('/[\x00-\x1F\x7F]/u', '', (string) $v) ?? '')) ?? '');
        return $t === '' ? null : mb_substr($t, 0, $max);
    }

    private static function token(mixed $v): ?string
    {
        return is_string($v) && preg_match('/^[a-z0-9_]{1,40}$/', $v) ? $v : null;
    }
}
