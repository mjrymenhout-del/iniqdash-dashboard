<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

require_once __DIR__ . '/Inventory.php';
require_once __DIR__ . '/Diff.php';

/**
 * SMART DISCOVERY — state, scans, review decisions, applying a batch to a dashboard, undo, automatic scans.
 *
 * FILES (in the private data folder; the hosted demo: the visitor's own folder, deleted with the demo; a simulated-home dashboard on a
 * normal installation: a separate "discovery-sim" folder, so the fictional home never mixes with the real one):
 *   discovery/baseline.json   the REVIEWED inventory (what the user has seen): { version, at, entities, devices, areas }
 *   discovery/current.json    the last successful scan's inventory (what accepting a change copies into the baseline)
 *   discovery/state.json      settings, the last scan / failure, missing counts, ignored items, applied batches, history, notice
 *   discovery/undo/<batch>.json   the dashboard as it was before an applied batch (the last 10 batches)
 *   discovery/.lock           one scan at a time (other callers get the last result, "busy")
 * Nothing here holds a Home Assistant address or token: the scan uses the server's existing connection.
 *
 * The FIRST scan of an installation becomes the baseline (nothing is reported as "new": the whole home is not new) — the browser
 * shows instead which existing devices are not on a dashboard yet ("not shown").
 */
final class Discovery
{
    public const AUTO = ['off' => 0, 'open' => 600, '15m' => 900, '30m' => 1800, '1h' => 3600, '6h' => 21600, '1d' => 86400];
    private const HISTORY_MAX = 40;
    private const UNDO_MAX = 10;
    private const IGNORED_MAX = 500;
    private static ?string $scopeDir = null;

    /** where this scope's files live (created 0700); null: no private storage */
    public static function dir(bool $simulated = false): ?string
    {
        $root = Paths::dataDir();
        if ($root === null) {
            return null;
        }
        $d = $root . DIRECTORY_SEPARATOR . ($simulated && !Demo::enabled() ? 'discovery-sim' : 'discovery');
        if (!is_dir($d) && !@mkdir($d, 0700, true) && !is_dir($d)) {
            return null;
        }
        return $d;
    }

    public static function scope(bool $simulated): bool
    {
        self::$scopeDir = self::dir($simulated);
        return self::$scopeDir !== null;
    }

    /* ------------------------------------------------------------------ storage */

    private static function read(string $name): ?array
    {
        $f = self::$scopeDir . DIRECTORY_SEPARATOR . $name;
        if (!is_file($f)) {
            return null;
        }
        $j = json_decode((string) @file_get_contents($f), true);
        return is_array($j) ? $j : null;
    }

    private static function write(string $name, array $data): bool
    {
        $f = self::$scopeDir . DIRECTORY_SEPARATOR . $name;
        $dir = dirname($f);
        if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
            return false;
        }
        $json = json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
        if (!is_string($json)) {
            return false;
        }
        $tmp = $f . '.' . bin2hex(random_bytes(4)) . '.tmp';
        $old = umask(0077);
        try {
            if (@file_put_contents($tmp, $json, LOCK_EX) !== strlen($json) || !@rename($tmp, $f)) {
                @unlink($tmp);
                return false;
            }
        } finally {
            umask($old);
        }
        return true;
    }

    public static function state(): array
    {
        $s = self::read('state.json') ?? [];
        return $s + ['settings' => ['auto' => 'off'], 'lastScan' => null, 'lastFail' => null, 'fails' => 0, 'misses' => [], 'ignored' => [], 'batches' => [],
            'history' => [], 'notice' => null, 'pending' => null, 'counts' => null];
    }

    private static function saveState(array $s): bool
    {
        $s['history'] = array_slice($s['history'], -self::HISTORY_MAX);
        $s['ignored'] = array_slice($s['ignored'], -self::IGNORED_MAX);
        return self::write('state.json', $s);
    }

    private static function history(array &$s, string $what, array $extra = []): void
    {
        $s['history'][] = ['at' => gmdate('Y-m-d\TH:i:s\Z'), 'what' => $what] + $extra;
    }

    /** run $fn under this scope's lock; $wait false: return null at once when another scan holds it */
    private static function locked(callable $fn, bool $wait = true): mixed
    {
        $h = @fopen(self::$scopeDir . DIRECTORY_SEPARATOR . '.lock', 'c');
        if ($h === false) {
            return null;
        }
        if (!flock($h, $wait ? LOCK_EX : LOCK_EX | LOCK_NB)) {
            fclose($h);
            return null;
        }
        try {
            return $fn();
        } finally {
            flock($h, LOCK_UN);
            fclose($h);
        }
    }

    /* ------------------------------------------------------------------ scan */

    /**
     * SCAN Home Assistant and compare with the baseline. Read-only towards Home Assistant and every dashboard.
     * @param ?callable $referenced fn(list<string> entity ids) → list<string> of those used on a dashboard (for notices)
     * @return array { ok, error?, busy?, initial?, mode, complete, notes, changes, withheld, rows, areas, devices, counts, scan: { at, ms, entities, devices, areas } }
     */
    public static function scan(HaClient $client, bool $manual, ?callable $referenced = null): array
    {
        $r = self::locked(static function () use ($client, $manual, $referenced) {
            $s = self::state();
            $inv = DiscoveryInventory::scan($client);
            if (!$inv['ok']) {
                $s['lastFail'] = ['at' => gmdate('Y-m-d\TH:i:s\Z'), 't' => time(), 'error' => $inv['error']];
                $s['fails'] = min(10, (int) $s['fails'] + 1);
                self::history($s, 'scan_failed', ['error' => $inv['error']]);
                self::saveState($s);
                return ['ok' => false, 'error' => $inv['error'], 'lastScan' => $s['lastScan']];
            }
            $cur = ['version' => DiscoveryInventory::VERSION, 'at' => gmdate('Y-m-d\TH:i:s\Z'), 'mode' => $inv['mode'],
                'entities' => $inv['entities'], 'devices' => $inv['devices'], 'areas' => $inv['areas']];
            $base = self::read('baseline.json');
            $initial = !is_array($base) || ($base['version'] ?? 0) !== DiscoveryInventory::VERSION || ($base['mode'] ?? 'full') !== $inv['mode'];
            if ($initial && !$inv['complete']) {
                // Home Assistant answered an empty state list: no baseline from that (it would make the whole home "new" next time)
                return ['ok' => false, 'error' => 'incomplete', 'lastScan' => $s['lastScan']];
            }
            if ($initial) {
                $base = $cur;
                self::write('baseline.json', $base);
            }
            $d = DiscoveryDiff::diff($base, $cur, ['complete' => $inv['complete'], 'mode' => $inv['mode'], 'misses' => $s['misses'], 'minMisses' => 2]);
            // misses: how many successive scans an entity was missing (LIMITED mode needs two before calling it removed)
            $m = [];
            foreach ($d['missing'] as $k) {
                $m[$k] = (int) ($s['misses'][$k] ?? 0) + 1;
            }
            $s['misses'] = $m;
            self::write('current.json', $cur);
            $changes = self::withoutIgnored($d['changes'], $s['ignored'], $cur);
            $counts = self::counts($changes);
            $s['lastScan'] = ['at' => $cur['at'], 't' => time(), 'mode' => $inv['mode'], 'ms' => $inv['ms'], 'entities' => count($cur['entities']), 'devices' => count($cur['devices']),
                'areas' => count($cur['areas']), 'manual' => $manual, 'mem' => (int) round(memory_get_peak_usage(true) / 1048576)];
            $s['fails'] = 0;
            $s['counts'] = $counts;
            $s['pending'] = array_values(array_map(static fn ($c) => $c['id'], $changes));
            $notice = self::buildNotice($changes, $referenced);
            if ($notice !== null && ($s['notice']['fp'] ?? null) !== $notice['fp']) {
                $s['notice'] = $notice + ['state' => 'new'];                     // a NEW set of notable changes: notify (once)
            } elseif ($notice === null) {
                $s['notice'] = null;
            }
            if ($initial) {
                self::history($s, 'baseline', ['entities' => count($cur['entities']), 'devices' => count($cur['devices'])]);
            } elseif ($changes !== []) {
                self::history($s, 'scan', ['changes' => count($changes)]);
            }
            self::saveState($s);
            return ['ok' => true, 'initial' => $initial, 'mode' => $inv['mode'], 'complete' => $inv['complete'], 'notes' => $inv['notes'], 'withheld' => $d['withheld'],
                'changes' => $changes, 'counts' => $counts, 'rows' => $inv['rows'], 'areas' => $cur['areas'], 'devices' => $cur['devices'],
                'baseAreas' => $base['areas'] ?? [], 'baseDevices' => self::baseDevicesFor($changes, $base), 'gone' => self::goneFor($changes, $base),
                'scan' => $s['lastScan'], 'ignored' => $s['ignored'], 'notice' => $s['notice']];
        }, true);
        return $r ?? ['ok' => false, 'error' => 'storage_unavailable'];
    }

    /** the BASELINE devices a change names (a removed device's old name and area — the browser shows what was there) */
    private static function baseDevicesFor(array $changes, array $base): array
    {
        $out = [];
        foreach ($changes as $c) {
            if (isset($c['device'], $base['devices'][$c['device']])) {
                $out[$c['device']] = $base['devices'][$c['device']];
            }
        }
        return $out;
    }

    /** the BASELINE records of removed entities (what they were: domain, class, unit, area — a possible replacement is judged on that) */
    private static function goneFor(array $changes, array $base): array
    {
        $out = [];
        foreach ($changes as $c) {
            $keys = $c['kind'] === 'entity_removed' ? [$c['key']] : ($c['kind'] === 'device_removed' ? $c['entities'] : []);
            foreach ($keys as $k) {
                if (isset($base['entities'][$k])) {
                    $out[$k] = $base['entities'][$k];
                }
            }
        }
        return $out;
    }

    /** ignored entities / devices are not offered again as NEW (a rename or a removal that affects a widget is still shown) */
    private static function withoutIgnored(array $changes, array $ignored, array $cur): array
    {
        $ig = [];
        foreach ($ignored as $i) {
            $ig[$i['type'] . ':' . $i['key']] = true;
        }
        return array_values(array_filter($changes, static function ($c) use ($ig) {
            if (isset($ig['suggestion:' . $c['id']])) {
                return false;
            }
            if (in_array($c['kind'], ['device_new', 'entity_new', 'capability_changed', 'entity_unavailable'], true)) {
                if (isset($c['device']) && isset($ig['device:' . $c['device']])) {
                    return false;
                }
                if (isset($c['key']) && isset($ig['entity:' . $c['key']])) {
                    return false;
                }
            }
            return true;
        }));
    }

    public static function counts(array $changes): array
    {
        $n = [];
        foreach ($changes as $c) {
            $n[$c['kind']] = ($n[$c['kind']] ?? 0) + 1;
        }
        return $n;
    }

    /**
     * THE NOTICE worth a notification: new devices, new rooms, and — only when a dashboard uses the entity — renamed entity ids and
     * removals. One grouped notice; its fingerprint (the sorted change ids) is what "already told" compares against.
     */
    private static function buildNotice(array $changes, ?callable $referenced): ?array
    {
        $ids = [];
        $n = ['devices' => 0, 'entities' => 0, 'areas' => 0, 'renamed' => 0, 'removed' => 0, 'capabilities' => 0];
        $refs = [];
        if ($referenced !== null) {
            $want = [];
            foreach ($changes as $c) {
                foreach (['old', 'entity'] as $k) {
                    if (in_array($c['kind'], ['entity_renamed', 'possible_rename', 'entity_removed'], true) && is_string($c[$k] ?? null) && str_contains($c[$k], '.')) {
                        $want[] = $c[$k];
                    }
                }
                foreach ($c['entityIds'] ?? [] as $e) {
                    $want[] = $e;
                }
            }
            $refs = $want === [] ? [] : array_flip($referenced(array_values(array_unique($want))));
        }
        foreach ($changes as $c) {
            $k = $c['kind'];
            $used = static fn (array $list) => array_filter($list, static fn ($e) => isset($refs[$e])) !== [];
            if ($k === 'device_new') {
                $n['devices']++;
            } elseif ($k === 'entity_new') {
                $n['entities']++;
            } elseif ($k === 'area_new') {
                $n['areas']++;
            } elseif (in_array($k, ['entity_renamed', 'possible_rename'], true) && $used([$c['old']])) {
                $n['renamed']++;
            } elseif ($k === 'entity_removed' && $used([$c['entity']])) {
                $n['removed']++;
            } elseif ($k === 'device_removed' && $used($c['entityIds'] ?? [])) {
                $n['removed']++;
            } elseif ($k === 'capability_changed' && ($c['added'] ?? []) !== []) {
                $n['capabilities']++;
            } else {
                continue;
            }
            $ids[] = $c['id'];
        }
        if ($ids === []) {
            return null;
        }
        sort($ids);
        return ['fp' => substr(hash('sha256', implode(',', $ids)), 0, 16), 'counts' => array_filter($n), 'at' => gmdate('Y-m-d\TH:i:s\Z')];
    }

    /** after the baseline changed (applied, reviewed, undone): the pending changes and their counts, recomputed without a new scan */
    private static function refreshPending(array &$s): void
    {
        $last = self::lastChanges();
        if ($last === null) {
            return;
        }
        $changes = self::withoutIgnored($last['changes'], $s['ignored'], $last['cur']);
        $s['counts'] = self::counts($changes);
        $s['pending'] = array_values(array_map(static fn ($c) => $c['id'], $changes));
    }

    /* ------------------------------------------------------------------ review decisions */

    /** the last scan's changes, recomputed from the stored inventories (no Home Assistant request) */
    private static function lastChanges(): ?array
    {
        $base = self::read('baseline.json');
        $cur = self::read('current.json');
        if (!is_array($base) || !is_array($cur)) {
            return null;
        }
        $s = self::state();
        $d = DiscoveryDiff::diff($base, $cur, ['complete' => true, 'mode' => $cur['mode'] ?? 'full', 'misses' => array_map(static fn ($n) => max(0, $n - 1), $s['misses']), 'minMisses' => 2]);
        return ['base' => $base, 'cur' => $cur, 'changes' => $d['changes']];
    }

    /**
     * RESOLVE changes without touching a dashboard: accept them into the baseline ("reviewed"), or IGNORE an entity / device / one
     * suggestion (reviewable and reversible: unignore). @param list<array{id?:string, decision:string, type?:string, key?:string, name?:string}> $items
     */
    public static function resolve(array $items): array
    {
        $r = self::locked(static function () use ($items) {
            $last = self::lastChanges();
            $s = self::state();
            $accept = [];
            $done = 0;
            foreach (array_slice($items, 0, 2000) as $it) {
                if (!is_array($it) || !is_string($it['decision'] ?? null)) {
                    continue;
                }
                $dec = $it['decision'];
                if ($dec === 'unignore' && is_string($it['type'] ?? null) && is_string($it['key'] ?? null)) {
                    $before = count($s['ignored']);
                    $s['ignored'] = array_values(array_filter($s['ignored'], static fn ($i) => !($i['type'] === $it['type'] && $i['key'] === $it['key'])));
                    $done += $before - count($s['ignored']);
                    continue;
                }
                // IGNORE (until something material changes: fp, the browser's fingerprint of what it offered) · DEFER ("Later": the same,
                // for `hours` — 1 to 720 — then it is suggested again; nothing is accepted or changed)
                if (in_array($dec, ['ignore', 'defer'], true) && in_array($it['type'] ?? null, ['entity', 'device', 'suggestion'], true) && is_string($it['key'] ?? null) && preg_match('/^[A-Za-z0-9:_.-]{1,80}$/', $it['key'])) {
                    $s['ignored'] = array_values(array_filter($s['ignored'], static fn ($i) => !($i['type'] === $it['type'] && $i['key'] === $it['key'])));
                    $entry = ['type' => $it['type'], 'key' => $it['key'], 'name' => DiscoveryInventory::text($it['name'] ?? null, 120) ?? $it['key'], 'at' => gmdate('Y-m-d\TH:i:s\Z')];
                    if (is_string($it['fp'] ?? null) && preg_match('/^[a-z0-9]{1,16}$/', $it['fp'])) {
                        $entry['fp'] = $it['fp'];
                    }
                    if ($dec === 'defer') {
                        $hours = is_int($it['hours'] ?? null) ? max(1, min(720, $it['hours'])) : 24;
                        $entry['until'] = gmdate('Y-m-d\TH:i:s\Z', time() + $hours * 3600);
                    }
                    $s['ignored'][] = $entry;
                    $done++;
                    if ($dec === 'defer') {
                        continue;                                  // a deferred suggestion stays pending (no change accepted)
                    }
                }
                if (in_array($dec, ['accept', 'ignore'], true) && is_string($it['id'] ?? null) && $last !== null) {
                    foreach ($last['changes'] as $c) {
                        if ($c['id'] === $it['id']) {
                            $accept[] = $c;
                        }
                    }
                }
            }
            if ($accept !== [] && $last !== null) {
                self::write('baseline.json', DiscoveryDiff::accept($last['base'], $last['cur'], $accept));
                $done += count($accept);
            }
            $s['notice'] = null;
            self::refreshPending($s);
            self::history($s, 'reviewed', ['n' => $done]);
            self::saveState($s);
            return ['ok' => true, 'resolved' => $done, 'ignored' => $s['ignored']];
        });
        return $r ?? ['ok' => false, 'error' => 'storage_unavailable'];
    }

    /* ------------------------------------------------------------------ apply / undo */

    /**
     * APPLY a reviewed batch to ONE dashboard: the browser built the new dashboard (only additions / the bindings the user approved)
     * and validated it; here it is saved through the dashboards' own storage — the revision it was based on must still be the stored
     * one (another device's newer work is never overwritten) — the version before is kept for UNDO, and the changes the batch handled
     * are accepted into the baseline. A batch id seen before returns its first result (a double submit changes nothing twice).
     */
    public static function apply(string $batch, mixed $dashId, mixed $revision, mixed $model, array $changeIds, array $summary): array
    {
        if (!preg_match('/^[a-z0-9]{8,32}$/', $batch)) {
            return ['ok' => false, 'error' => 'bad_request'];
        }
        $r = self::locked(static function () use ($batch, $dashId, $revision, $model, $changeIds, $summary) {
            $s = self::state();
            foreach ($s['batches'] as $b) {
                if ($b['id'] === $batch) {
                    return ['ok' => true, 'repeat' => true, 'entry' => $b['entry'], 'batch' => $b];
                }
            }
            $why = null;
            $before = Dashboards::get($dashId, $why);
            if ($before === null) {
                return ['ok' => false, 'error' => $why ?? 'not_found'];
            }
            if ($before['revision'] !== $revision) {
                return ['ok' => false, 'error' => 'conflict', 'revision' => $before['revision']];
            }
            if (!self::write('undo/' . $batch . '.json', ['dashboard' => $before['id'], 'revision' => $before['revision'], 'model' => $before['dashboard']])) {
                return ['ok' => false, 'error' => 'write_failed'];
            }
            $res = Dashboards::save($before['id'], $before['revision'], $model);
            if (!$res['ok']) {
                @unlink(self::$scopeDir . '/undo/' . $batch . '.json');
                return $res;
            }
            // the changes this batch handled are now part of the reviewed inventory (the baseline before is kept for undo)
            $last = self::lastChanges();
            $acceptedBase = null;
            if ($last !== null && $changeIds !== []) {
                $want = array_flip(array_filter($changeIds, 'is_string'));
                $acc = array_values(array_filter($last['changes'], static fn ($c) => isset($want[$c['id']])));
                if ($acc !== []) {
                    $acceptedBase = $last['base'];
                    self::write('baseline.json', DiscoveryDiff::accept($last['base'], $last['cur'], $acc));
                }
            }
            if ($acceptedBase !== null) {
                self::write('undo/' . $batch . '.base.json', $acceptedBase);
            }
            $clean = [];
            foreach (['added', 'popups', 'bindings', 'rooms', 'removed', 'pages', 'updated'] as $k) {
                $clean[$k] = max(0, min(9999, (int) ($summary[$k] ?? 0)));
            }
            $entry = ['id' => $batch, 'dashboard' => $before['id'], 'from' => $before['revision'], 'to' => $res['entry']['revision'], 'at' => gmdate('Y-m-d\TH:i:s\Z'),
                'summary' => $clean, 'entry' => $res['entry']];
            $s['batches'][] = $entry;
            // keep the last UNDO_MAX batches (and their saved versions)
            while (count($s['batches']) > self::UNDO_MAX) {
                $old = array_shift($s['batches']);
                @unlink(self::$scopeDir . '/undo/' . $old['id'] . '.json');
                @unlink(self::$scopeDir . '/undo/' . $old['id'] . '.base.json');
            }
            $s['notice'] = null;
            self::refreshPending($s);
            self::history($s, 'applied', ['dashboard' => $before['id']] + $clean);
            self::saveState($s);
            return ['ok' => true, 'entry' => $res['entry'], 'batch' => $entry];
        });
        return $r ?? ['ok' => false, 'error' => 'storage_unavailable'];
    }

    /** UNDO a batch: only while the dashboard is still the version the batch saved (later work is never thrown away) */
    public static function undo(string $batch): array
    {
        if (!preg_match('/^[a-z0-9]{8,32}$/', $batch)) {
            return ['ok' => false, 'error' => 'bad_request'];
        }
        $r = self::locked(static function () use ($batch) {
            $s = self::state();
            $b = null;
            foreach ($s['batches'] as $x) {
                if ($x['id'] === $batch) {
                    $b = $x;
                }
            }
            // objects stay objects ({} is written back as {}): the dashboard exactly as it was
            $raw = @file_get_contents(self::$scopeDir . '/undo/' . $batch . '.json');
            $saved = is_string($raw) ? json_decode($raw, false, 512) : null;
            if ($b === null || !is_object($saved) || !empty($b['undone'])) {
                return ['ok' => false, 'error' => 'not_found'];
            }
            $now = Dashboards::revisionOf($b['dashboard']);
            if ($now !== $b['to']) {
                return ['ok' => false, 'error' => 'changed_since', 'revision' => $now];
            }
            $res = Dashboards::save($b['dashboard'], $b['to'], $saved->model ?? null);
            if (!$res['ok']) {
                return $res;
            }
            $base = self::read('undo/' . $batch . '.base.json');
            if ($base !== null) {
                self::write('baseline.json', $base);              // the changes are pending again
            }
            foreach ($s['batches'] as &$x) {
                if ($x['id'] === $batch) {
                    $x['undone'] = true;
                }
            }
            unset($x);
            self::refreshPending($s);
            self::history($s, 'undone', ['dashboard' => $b['dashboard']]);
            self::saveState($s);
            return ['ok' => true, 'entry' => $res['entry']];
        });
        return $r ?? ['ok' => false, 'error' => 'storage_unavailable'];
    }

    /* ------------------------------------------------------------------ settings, status, automatic scans */

    public static function settings(array $patch): array
    {
        $r = self::locked(static function () use ($patch) {
            $s = self::state();
            if (isset($patch['auto'])) {
                if (!is_string($patch['auto']) || !isset(self::AUTO[$patch['auto']])) {
                    return ['ok' => false, 'error' => 'bad_request'];
                }
                $s['settings']['auto'] = $patch['auto'];
            }
            self::saveState($s);
            return ['ok' => true, 'settings' => $s['settings']];
        });
        return $r ?? ['ok' => false, 'error' => 'storage_unavailable'];
    }

    /** what the browser needs without scanning: settings, last scan / failure, pending counts, the notice, history, ignored items */
    public static function status(): array
    {
        $s = self::state();
        return ['ok' => true, 'settings' => $s['settings'], 'lastScan' => $s['lastScan'], 'lastFail' => $s['lastFail'], 'counts' => $s['counts'],
            'notice' => $s['notice'], 'history' => array_reverse($s['history']), 'ignored' => $s['ignored'],
            'batches' => array_reverse(array_map(static fn ($b) => array_diff_key($b, ['entry' => 1]), $s['batches'])), 'due' => self::due($s),
            'baseline' => is_file(self::$scopeDir . '/baseline.json')];
    }

    /** is an automatic scan due? interval elapsed since the last scan (or failure, with back-off after repeated failures) */
    public static function due(array $s): bool
    {
        $every = self::AUTO[$s['settings']['auto'] ?? 'off'] ?? 0;
        if ($every === 0) {
            return false;
        }
        $last = max((int) ($s['lastScan']['t'] ?? 0), (int) ($s['lastFail']['t'] ?? 0));
        $wait = $every * (2 ** min(4, max(0, (int) $s['fails'] - 1)));      // back-off: ×2, ×4… after repeated failures
        if ((int) $s['fails'] > 0) {
            $wait = min(max($wait, 300), 6 * 3600);
        }
        return time() - $last >= $wait;
    }

    /** AUTOMATIC SCAN: only when due and when no other scan is running; returns what to tell the user (the notice), never changes */
    public static function auto(HaClient $client, ?callable $referenced): array
    {
        $s = self::state();
        if (!self::due($s)) {
            return ['ok' => true, 'ran' => false, 'notice' => self::shownNotice($s), 'counts' => $s['counts']];
        }
        $h = @fopen(self::$scopeDir . DIRECTORY_SEPARATOR . '.lock', 'c');
        $free = $h !== false && flock($h, LOCK_EX | LOCK_NB);
        if ($h !== false) {
            if ($free) {
                flock($h, LOCK_UN);
            }
            fclose($h);
        }
        if (!$free) {
            return ['ok' => true, 'ran' => false, 'busy' => true, 'notice' => self::shownNotice($s), 'counts' => $s['counts']];
        }
        $r = self::scan($client, false, $referenced);
        $s = self::state();
        return ['ok' => true, 'ran' => true, 'scanOk' => $r['ok'], 'error' => $r['ok'] ? null : ($r['error'] ?? null), 'notice' => self::shownNotice($s), 'counts' => $s['counts']];
    }

    /** the notice to show now: new, or postponed until a time that has passed ("Remind me later"); never a dismissed one */
    private static function shownNotice(array $s): ?array
    {
        $n = $s['notice'];
        if (!is_array($n)) {
            return null;
        }
        if (($n['state'] ?? 'new') === 'dismissed') {
            return null;
        }
        if (($n['state'] ?? 'new') === 'later' && time() < (int) ($n['until'] ?? 0)) {
            return null;
        }
        return $n;
    }

    /** the user answered the notification: later (again in 4 hours) · dismissed (not again for this set of changes) · shown */
    public static function notice(string $fp, string $how): array
    {
        $r = self::locked(static function () use ($fp, $how) {
            $s = self::state();
            if (!is_array($s['notice']) || $s['notice']['fp'] !== $fp || !in_array($how, ['later', 'dismissed', 'shown'], true)) {
                return ['ok' => false, 'error' => 'not_found'];
            }
            $s['notice']['state'] = $how === 'shown' ? 'later' : $how;
            $s['notice']['until'] = time() + ($how === 'later' ? 4 * 3600 : 12 * 3600);
            self::saveState($s);
            return ['ok' => true];
        });
        return $r ?? ['ok' => false, 'error' => 'storage_unavailable'];
    }

    /**
     * Which of these entity ids a SAVED dashboard uses (any dashboard, pages and popups): a structured walk over every string value of
     * every dashboard (an entity id is a whole value — never a part of a longer text), notification rule events included.
     */
    public static function referenced(array $ids): array
    {
        if ($ids === []) {
            return [];
        }
        $want = array_flip($ids);
        $hit = [];
        $walk = static function (mixed $v) use (&$walk, &$hit, $want): void {
            if (is_string($v)) {
                if (isset($want[$v])) {
                    $hit[$v] = true;
                } elseif (str_starts_with($v, 'ha.') && preg_match('/^ha\.([a-z_]+\.[a-z0-9_]+)\.[a-z0-9_]+$/', $v, $m) && isset($want[$m[1]])) {
                    $hit[$m[1]] = true;
                }
            } elseif (is_array($v)) {
                foreach ($v as $x) {
                    $walk($x);
                }
            }
        };
        foreach (Dashboards::list() as $d) {
            $e = Dashboards::get($d['id']);
            if ($e !== null) {
                $walk(json_decode((string) json_encode($e['dashboard']), true));
            }
        }
        return array_keys($hit);
    }
}
