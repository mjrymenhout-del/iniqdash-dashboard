<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
declare(strict_types=1);

/**
 * THE INIQDASH DEMO ON A NEW INSTALLATION (assets/demo/iniq.json — the IniqDash design on the simulated home, the same pages the dashboard
 * generator makes; the hosted public demo gives each visitor the same, server/Demo.php): the first time the
 * dashboard list of a NEW installation is read, the demo is added as a dashboard and becomes the default dashboard, so a new user
 * starts on its Home page instead of an empty screen.
 *
 * Decided ONCE per installation and recorded in <private>/demo.json:
 *   - a new installation (no dashboard, no Widget Studio widget, never set up before): the demo is added and made the default;
 *   - an existing installation (anything of the above exists): nothing is added or changed — the demo stays available from
 *     Dashboards → "Add the INIQDASH demo";
 *   - once recorded, never again: a demo the user deletes does not come back.
 * INIQDASH_DEMO_INSTALL=off turns it off (the test suite's throwaway installations, unless a test asks for it).
 */
require_once __DIR__ . '/Dashboards.php';
require_once __DIR__ . '/StudioWidgets.php';

final class DemoInstall
{
    public const NAME = 'INIQDASH demo';
    private const MAX = 2 * 1024 * 1024;
    /** the demo of a new installation — and the one the hosted public demo gives each visitor (the same IniqDash demo) */
    public const FILE = 'assets/demo/iniq.json';
    public const HOSTED_FILE = self::FILE;

    /** the demo dashboard's model (null when it cannot be read). The IniqDash demo brings its own Widget Studio widgets (its BUNDLE,
        <demo>.widgets.json — the Showcase page's appliances): $install = true saves them into this installation's Studio library (a
        collection of their own) and points the dashboard's copies at them; the same as the editor's "Add the demo" (IniqDemoPackage). */
    public static function model(bool $hosted = false, bool $install = false): ?object
    {
        $file = dirname(__DIR__) . '/' . ($hosted ? self::HOSTED_FILE : self::FILE);
        $raw = @file_get_contents($file, false, null, 0, self::MAX + 1);
        $model = is_string($raw) && strlen($raw) <= self::MAX ? json_decode($raw, false, 128) : null;
        if (!is_object($model)) {
            return null;
        }
        if ($install) {
            self::installBundle($model, substr($file, 0, -5) . '.widgets.json');
        }
        return $model;
    }

    /** a demo's bundled Studio widgets: each saved as a NEW widget in the bundle's collection (created when missing), and every studio item
        of the dashboard that names a bundle key pointed at the saved widget. A widget that cannot be saved leaves its copies as they are. */
    private static function installBundle(object $model, string $file): void
    {
        $raw = is_file($file) ? @file_get_contents($file, false, null, 0, 4 * self::MAX) : false;
        $b = is_string($raw) ? json_decode($raw, false, 128) : null;
        if (!is_object($b) || !is_array($b->widgets ?? null) || $b->widgets === [] || StudioWidgets::dir() === null) {
            return;
        }
        $name = is_string($b->collection ?? null) && trim($b->collection) !== '' ? trim($b->collection) : 'Bundled widgets';
        $find = static function () use ($name) {
            foreach (StudioWidgets::collections() as $c) {
                if (mb_strtolower($c['name'], 'UTF-8') === mb_strtolower($name, 'UTF-8')) {
                    return $c['id'];
                }
            }
            return null;
        };
        $col = $find();
        if ($col === null) {
            $r = StudioWidgets::createCollection($name);
            $col = ($r['ok'] ?? false) ? $r['collection']['id'] : $find();
        }
        if ($col === null) {
            return;
        }
        $map = [];
        foreach ($b->widgets as $w) {
            if (!is_object($w) || !is_string($w->key ?? null) || !preg_match('/^w[0-9a-f]{16}$/', $w->key) || !is_object($w->definition ?? null) || !is_object($w->definition->meta ?? null)) {
                continue;
            }
            $def = $w->definition;
            $def->meta->collection = $col;
            $r = StudioWidgets::save(null, null, $def);
            if ($r['ok'] ?? false) {
                $map[$w->key] = $r['widget']['id'];
            }
        }
        foreach (is_array($model->pages ?? null) ? $model->pages : [] as $pg) {
            foreach (is_array($pg->items ?? null) ? $pg->items : [] as $it) {
                if (is_object($it) && ($it->type ?? null) === 'studio' && is_object($it->config ?? null) && is_string($it->config->definition ?? null) && isset($map[$it->config->definition])) {
                    $it->config->definition = $map[$it->config->definition];
                }
            }
        }
    }

    private static function marker(): ?string
    {
        $p = Paths::dataDir();
        return $p === null ? null : $p . DIRECTORY_SEPARATOR . 'demo.json';
    }

    /** → ['added' => id] | ['existing' => true] | [] (nothing to do, or not possible here). $hosted: a new visitor of the hosted public
        demo (server/Demo.php) — always installed, whatever INIQDASH_DEMO_INSTALL says */
    public static function ensure(bool $hosted = false): array
    {
        $m = self::marker();
        if ((!$hosted && getenv('INIQDASH_DEMO_INSTALL') === 'off') || $m === null || is_file($m) || Dashboards::dir() === null) {
            return [];
        }
        $h = @fopen($m . '.lock', 'c');
        if ($h === false || !flock($h, LOCK_EX | LOCK_NB)) {
            return [];
        }
        try {
            clearstatcache(true, $m);
            if (is_file($m)) {
                return [];
            }
            $p = (string) Paths::dataDir();
            // anything that shows this installation was used before: dashboards, Studio widgets, the earlier showcase marker
            $used = Dashboards::list() !== [] || (StudioWidgets::dir() !== null && StudioWidgets::list() !== []) || is_file($p . DIRECTORY_SEPARATOR . 'showcase.json');
            if ($used) {
                self::write($m, ['format' => 1, 'existing' => true, 'at' => gmdate('c')]);
                return ['existing' => true];
            }
            $model = self::model($hosted, true);
            $r = $model !== null ? Dashboards::create(self::NAME, $model, true) : ['ok' => false, 'error' => 'unreadable'];
            if (!$r['ok']) {
                // recorded: an installation that cannot take it is not retried on every page load
                self::write($m, ['format' => 1, 'error' => (string) ($r['error'] ?? 'failed'), 'at' => gmdate('c')]);
                return ['error' => (string) ($r['error'] ?? 'failed')];
            }
            $id = $r['entry']['id'];
            if ((Dashboards::settings()['default'] ?? null) === null) {
                Dashboards::setSettings(['default' => $id]);
            }
            self::write($m, ['format' => 1, 'added' => $id, 'at' => gmdate('c')]);
            return ['added' => $id];
        } finally {
            flock($h, LOCK_UN);
            fclose($h);
        }
    }

    private static function write(string $file, array $data): void
    {
        $json = json_encode($data, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
        $old = umask(0077);
        try {
            $tmp = $file . '.' . bin2hex(random_bytes(6)) . '.tmp';
            if (is_string($json) && @file_put_contents($tmp, $json) === strlen($json)) {
                @rename($tmp, $file);
            } else {
                @unlink($tmp);
            }
        } finally {
            umask($old);
        }
    }
}
