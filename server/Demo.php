<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

/**
 * HOSTED PUBLIC DEMO MODE — an explicit deployment setting (server/local.php 'public_demo' => ['enabled' => true, …]). Off unless set:
 * a normal installation never runs any of this and keeps its login, its account and its Home Assistant connection exactly as before.
 *
 * When it is on, ONE installation serves many anonymous visitors, each in an ISOLATED, TEMPORARY copy of the official demo:
 *
 *   <private>/var/                       PHP sessions, rate limits, log (shared, as on every installation)
 *   <private>/demo/visitors/<id>/        ONE VISITOR: meta.json (created, expires, …), dashboards/, studio-widgets/, assets/,
 *                                        sim.json (the simulated home's device states), cache/ — everything a visitor can change
 *   <private>/demo/stats.json            aggregate counters only (never a visitor's content, address or identifier)
 *   <private>/demo/rl/                   session-creation rate limit per address (hashed)
 *   <private>/demo/trash/                a visitor folder is renamed here before it is deleted
 *
 * - <id> is 32 random hex characters chosen by the server and kept ONLY in the visitor's server-side PHP session. No request parameter,
 *   URL or header ever names a visitor folder: every data path of a request is derived from its own session (Paths::dataDir()).
 * - The demo template (assets/demo/iniq.json and its Studio widgets, iniq.widgets.json — in the application folder) is only ever READ: each
 *   visitor gets a copy (the Showcase page's appliance widgets go into the visitor's own Widget Studio).
 * - Expiry is decided by the server (meta.json 'expires'), checked on EVERY request; an expired visitor is refused, never revived.
 * - A request holds a SHARED lock on its visitor folder while it runs; deletion (expiry, reset, cleanup) takes an EXCLUSIVE lock, re-reads
 *   the expiry under it, renames the folder into trash/ and only then deletes it — inside trash/ only, never following a link.
 * - No Home Assistant connection exists: every Home Assistant request is answered by the simulated home (no network code at all).
 */
final class Demo
{
    public const ID = '/^[0-9a-f]{32}$/';

    /** defaults — every value can be changed in server/local.php without touching the source (docs/hosted-demo.md) */
    private const DEFAULTS = [
        'enabled'              => false,
        'initial_minutes'      => 60,
        'extend_minutes'       => 60,
        'warning_minutes'      => 5,
        'max_minutes'          => 240,      // total lifetime of one demo, extensions included
        'max_sessions'         => 100,      // demos active at the same time
        'create_per_ip'        => 20,       // new demos per address …
        'create_window_minutes' => 60,      // … in this window (shared addresses: offices, mobile networks — keep it generous)
        'quota_mb'             => 10,       // disk space of one demo
        'max_dashboards'       => 10,
        'max_widgets'          => 600,      // widgets per dashboard (the official demo has about 180)
        'max_studio_widgets'   => 50,
        'max_uploads'          => 10,
        'upload_max_kb'        => 1024,
        'requests_per_minute'  => 600,      // every API request of one demo
        'writes_per_minute'    => 120,      // its state-changing requests
        'cleanup_batch'        => 200,      // demos removed per cleanup run at most
        'cron_key'             => '',       // HTTP cleanup trigger (demo-cron.php?key=…); empty = only the command line
        'stats_key'            => '',       // the owner's statistics page (demo-stats.php?key=…); empty = only the command line
        'github_url'           => 'https://github.com/mjrymenhout-del/iniqdash-dashboard',
        'download_url'         => 'https://github.com/mjrymenhout-del/iniqdash-dashboard/releases',
        'support_url'          => 'https://buymeacoffee.com/iniqdash',
    ];
    /** [min, max] of the numbers (a wrong value falls back to its default, never to "unlimited") */
    private const RANGES = [
        'initial_minutes' => [1, 1440], 'extend_minutes' => [1, 1440], 'warning_minutes' => [1, 60], 'max_minutes' => [1, 10080],
        'max_sessions' => [1, 100000], 'create_per_ip' => [1, 100000], 'create_window_minutes' => [1, 1440], 'quota_mb' => [1, 1024],
        'max_dashboards' => [1, 200], 'max_widgets' => [10, 5000], 'max_studio_widgets' => [0, 200], 'max_uploads' => [0, 200],
        'upload_max_kb' => [16, 5120], 'requests_per_minute' => [10, 100000], 'writes_per_minute' => [5, 100000], 'cleanup_batch' => [1, 10000],
    ];

    private static ?array $cfg = null;
    /** the visitor of this request (meta), its folder and the shared lock held on it while the request runs */
    private static ?array $visitor = null;
    private static ?string $dir = null;
    /** @var resource|null */
    private static $lock = null;

    /* ------------------------------------------------------------------ configuration */

    public static function config(): array
    {
        if (self::$cfg !== null) {
            return self::$cfg;
        }
        $raw = iq_local()['public_demo'] ?? [];
        $raw = is_array($raw) ? $raw : [];
        // the server operator's environment may provide the same settings as JSON (a test server, a container); never a request
        $env = getenv('INIQDASH_PUBLIC_DEMO');
        if (is_string($env) && $env !== '') {
            $j = json_decode($env, true);
            if (is_array($j)) {
                $raw = array_replace($raw, $j);
            }
        }
        $c = self::DEFAULTS;
        $c['enabled'] = ($raw['enabled'] ?? false) === true;
        foreach (self::RANGES as $k => [$min, $max]) {
            if (isset($raw[$k]) && is_int($raw[$k]) && $raw[$k] >= $min && $raw[$k] <= $max) {
                $c[$k] = $raw[$k];
            }
        }
        // test servers only: lifetimes in SECONDS (to watch a demo expire in a test); ignored unless the value is a sane integer
        foreach (['initial_seconds', 'extend_seconds', 'warning_seconds', 'max_seconds'] as $k) {
            if (isset($raw[$k]) && is_int($raw[$k]) && $raw[$k] >= 5 && $raw[$k] <= 604800) {
                $c[$k] = $raw[$k];
            }
        }
        foreach (['github_url', 'download_url', 'support_url'] as $k) {
            $u = $raw[$k] ?? null;
            if (is_string($u) && str_starts_with($u, 'https://') && filter_var($u, FILTER_VALIDATE_URL) && !preg_match('/[\s"<>\'`]/', $u) && strlen($u) <= 300) {
                $c[$k] = $u;
            }
        }
        $key = $raw['cron_key'] ?? '';
        $c['cron_key'] = is_string($key) && strlen($key) >= 32 && strlen($key) <= 256 ? $key : '';
        $key = $raw['stats_key'] ?? '';
        $c['stats_key'] = is_string($key) && strlen($key) >= 32 && strlen($key) <= 256 ? $key : '';
        return self::$cfg = $c;
    }

    public static function enabled(): bool
    {
        return self::config()['enabled'];
    }

    /**
     * The demo's private folder must be ITS OWN: a folder that holds an account or a Home Assistant connection (iniqdash-secrets.php)
     * belongs to a normal installation, and the demo refuses to run there (nothing is read, written or created in it).
     * → null (fine) | a short reason
     */
    public static function unsafeFolder(): ?string
    {
        $p = Paths::privateDir();
        if ($p === null) {
            return 'no_private_folder';
        }
        return is_file($p . DIRECTORY_SEPARATOR . 'iniqdash-secrets.php') ? 'not_a_demo_folder' : null;
    }

    /** a lifetime in seconds: initial / extend / warning / max */
    public static function seconds(string $what): int
    {
        $c = self::config();
        return (int) ($c[$what . '_seconds'] ?? $c[$what . '_minutes'] * 60);
    }

    /* ------------------------------------------------------------------ folders */

    private static function root(): ?string
    {
        $p = Paths::privateDir();
        if ($p === null || self::unsafeFolder() !== null) {
            return null;                                               // never inside another installation's private folder
        }
        $r = $p . DIRECTORY_SEPARATOR . 'demo';
        foreach (['', '/visitors', '/rl', '/trash'] as $sub) {
            if (!is_dir($r . $sub)) {
                @mkdir($r . $sub, 0700, true);
            }
        }
        return is_dir($r . '/visitors') ? $r : null;
    }

    private static function visitorDir(string $id): ?string
    {
        $r = self::root();
        return $r !== null && preg_match(self::ID, $id) ? $r . '/visitors/' . $id : null;
    }

    private static function readMeta(string $dir): ?array
    {
        $raw = @file_get_contents($dir . '/meta.json', false, null, 0, 8192);
        $m = is_string($raw) ? json_decode($raw, true) : null;
        if (!is_array($m) || !is_string($m['id'] ?? null) || !is_int($m['created'] ?? null) || !is_int($m['expires'] ?? null)) {
            return null;
        }
        return $m;
    }

    private static function writeJson(string $file, array $data): bool
    {
        $json = json_encode($data, JSON_UNESCAPED_SLASHES);
        $old = umask(0077);
        try {
            $tmp = $file . '.' . bin2hex(random_bytes(6)) . '.tmp';
            if (!is_string($json) || @file_put_contents($tmp, $json) !== strlen($json)) {
                @unlink($tmp);
                return false;
            }
            if (!@rename($tmp, $file)) {
                @unlink($tmp);
                return false;
            }
            return true;
        } finally {
            umask($old);
        }
    }

    /** read-modify-write of a visitor's meta under its own small lock (extend and "last seen" never overwrite each other) */
    private static function updateMeta(string $dir, callable $fn): ?array
    {
        $h = @fopen($dir . '/meta.lock', 'c');
        if ($h === false) {
            return null;
        }
        try {
            flock($h, LOCK_EX);
            $m = self::readMeta($dir);
            if ($m === null) {
                return null;
            }
            $n = $fn($m);
            if (!is_array($n)) {
                return $m;
            }
            return self::writeJson($dir . '/meta.json', $n) ? $n : null;
        } finally {
            flock($h, LOCK_UN);
            fclose($h);
        }
    }

    /* ------------------------------------------------------------------ the visitor of this request */

    /**
     * Find this request's visitor from its server-side session and bind its folder (Paths::dataDir()), holding a shared lock until the
     * request ends. → 'ok' | 'expired' (it had a demo that has ended) | 'none' (no demo yet)
     */
    public static function resolve(): string
    {
        $id = $_SESSION['iq_demo'] ?? null;
        if (!is_string($id) || !preg_match(self::ID, $id)) {
            return isset($_SESSION['iq_demo_ended']) ? 'expired' : 'none';
        }
        $dir = self::visitorDir($id);
        $h = $dir !== null && is_dir($dir) ? @fopen($dir . '/.lock', 'c') : false;
        if ($h === false) {
            self::forget();
            return 'expired';
        }
        flock($h, LOCK_SH);                                            // waits while the folder is being deleted
        clearstatcache();
        $m = is_dir($dir) ? self::readMeta($dir) : null;              // re-read UNDER the lock: deleted or expired meanwhile?
        if ($m === null || $m['id'] !== $id || $m['expires'] <= time() || !empty($m['ended'])) {
            flock($h, LOCK_UN);
            fclose($h);
            if ($m !== null) {
                self::remove($id, true);                               // expired: removed now (the scheduled cleanup is the fallback)
            }
            self::forget();
            return 'expired';
        }
        self::$lock = $h;
        self::$visitor = $m;
        self::$dir = $dir;
        Paths::bindData($dir);
        if (time() - (int) ($m['seen'] ?? 0) >= 60) {                // "last seen", at most once a minute (average-duration statistics)
            $n = self::updateMeta($dir, static fn (array $x) => ['seen' => time()] + $x);
            if ($n !== null) {
                self::$visitor = $n;
            }
        }
        return 'ok';
    }

    /** the session no longer has a demo: the visitor sees the "your demo has ended" screen until they start a new one */
    private static function forget(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            unset($_SESSION['iq_demo'], $_SESSION['iq_csrf']);
            $_SESSION['iq_demo_ended'] = time();
        }
    }

    public static function visitor(): ?array
    {
        return self::$visitor;
    }

    /** let go of this request's shared lock (before this request deletes its own folder) */
    private static function release(): void
    {
        if (self::$lock !== null) {
            flock(self::$lock, LOCK_UN);
            fclose(self::$lock);
            self::$lock = null;
        }
        Paths::bindData(null);
        self::$visitor = self::$dir = null;
    }

    /** what the page and the API tell the browser: times as the SERVER counts them (the browser's clock is never trusted) */
    public static function status(): array
    {
        $m = self::$visitor;
        $c = self::config();
        $max = $m !== null ? $m['created'] + self::seconds('max') : 0;
        return [
            'active'    => $m !== null,
            'now'       => time(),
            'expires'   => $m['expires'] ?? 0,
            'created'   => $m['created'] ?? 0,
            'maxEnd'    => $max,
            'canExtend' => $m !== null && $m['expires'] < $max,
            'warning'   => self::seconds('warning'),
            'initial'   => min(self::seconds('initial'), self::seconds('max')),
            'extend'    => self::seconds('extend'),
            'urls'      => ['github' => 'go/github', 'download' => 'go/download'],
            'support'   => $c['support_url'],
        ];
    }

    /* ------------------------------------------------------------------ create · extend · reset · end */

    /** → ['ok' => true] | ['ok' => false, 'error' => 'busy' | 'limited' | 'storage'] — a NEW demo for this session (a fresh session id) */
    public static function create(): array
    {
        $root = self::root();
        if ($root === null) {
            return ['ok' => false, 'error' => 'storage'];
        }
        $c = self::config();
        if (!self::allowCreate()) {
            iq_log('demo_create_limited');
            return ['ok' => false, 'error' => 'limited'];
        }
        $gl = @fopen($root . '/create.lock', 'c');
        if ($gl === false) {
            return ['ok' => false, 'error' => 'storage'];
        }
        flock($gl, LOCK_EX);                                           // count + create as one step: the limit holds under load
        try {
            $active = self::activeCount();
            if ($active >= $c['max_sessions']) {
                self::cleanup(min(50, $c['cleanup_batch']));           // expired demos first make room …
                $active = self::activeCount();
                if ($active >= $c['max_sessions']) {
                    self::stat(['busy' => 1]);
                    iq_log('demo_busy');
                    return ['ok' => false, 'error' => 'busy'];
                }
            }
            $id = bin2hex(random_bytes(16));
            $dir = $root . '/visitors/' . $id;
            $old = umask(0077);
            $made = @mkdir($dir, 0700);
            umask($old);
            if (!$made) {
                return ['ok' => false, 'error' => 'storage'];
            }
            $now = time();
            $meta = ['format' => 1, 'id' => $id, 'created' => $now, 'expires' => $now + min(self::seconds('initial'), self::seconds('max')), 'seen' => $now, 'extensions' => 0];
            if (!self::writeJson($dir . '/meta.json', $meta)) {
                self::removeTree($dir, $root . '/visitors');
                return ['ok' => false, 'error' => 'storage'];
            }
            // the visitor's own copy of the official demo (the same step a new installation takes — server/DemoInstall.php)
            Paths::bindData($dir);
            require_once __DIR__ . '/DemoInstall.php';
            $r = DemoInstall::ensure(true);
            // an empty "My widgets" collection, so a visitor can save a Widget Studio design straight away (a design needs a collection)
            if (isset($r['added'])) {
                StudioWidgets::createCollection('My widgets');
            }
            Paths::bindData(null);
            if (!isset($r['added'])) {
                self::removeTree($dir, $root . '/visitors');
                iq_log('demo_template_failed', ['why' => (string) ($r['error'] ?? 'unknown')]);
                return ['ok' => false, 'error' => 'storage'];
            }
            // a NEW session id for the new demo (a planted or older id is worthless) and a new CSRF token: old tabs cannot write here
            if (session_status() === PHP_SESSION_ACTIVE) {
                session_regenerate_id(true);
                $_SESSION = ['iq_demo' => $id, 'iq_csrf' => bin2hex(random_bytes(32)), 'iq_since' => $now];
            }
            self::stat(['created' => 1], $active + 1, ['demos' => 1, 'unique' => self::newVisitorToday() ? 1 : 0]);
            iq_log('demo_created');
            return ['ok' => true];
        } finally {
            flock($gl, LOCK_UN);
            fclose($gl);
        }
    }

    /** +extend, never past created + max. → status | ['ok' => false, 'error' => 'max_reached' | 'expired'] */
    public static function extend(): array
    {
        if (self::$dir === null) {
            return ['ok' => false, 'error' => 'expired'];
        }
        $max = self::$visitor['created'] + self::seconds('max');
        $err = null;
        $n = self::updateMeta(self::$dir, static function (array $m) use ($max, &$err) {
            if ($m['expires'] <= time() || !empty($m['ended'])) {
                $err = 'expired';
                return null;
            }
            if ($m['expires'] >= $max) {
                $err = 'max_reached';
                return null;
            }
            $m['expires'] = min($max, $m['expires'] + self::seconds('extend'));
            $m['extensions'] = (int) ($m['extensions'] ?? 0) + 1;
            return $m;
        });
        if ($err !== null || $n === null) {
            return ['ok' => false, 'error' => $err ?? 'storage'] + self::status();
        }
        self::$visitor = $n;
        self::stat(['extensions' => 1]);
        iq_log('demo_extended');
        return ['ok' => true] + self::status();
    }

    /** RESET: this visitor's demo is deleted and a fresh one created (subject to the same limits as a first visit) */
    public static function reset(): array
    {
        $id = self::$visitor['id'] ?? null;
        if ($id === null) {
            return ['ok' => false, 'error' => 'expired'];
        }
        $dir = self::$dir;
        self::release();
        // INVALIDATED first (refused at once, counted as ended), then deleted — or, when another request of it is still running at
        // this very moment, deleted by the next cleanup
        if ($dir !== null) {
            self::updateMeta($dir, static fn (array $m) => ['ended' => true] + $m);
        }
        self::remove($id, false);
        self::stat(['resets' => 1]);
        $r = self::create();
        if (!$r['ok']) {
            self::forget();
        }
        return $r;
    }

    /**
     * Delete one visitor's demo — only when it has ended ($onlyExpired) or when its own session asks (reset). The folder is renamed into
     * trash/ under an EXCLUSIVE lock (no request of it is running), then deleted there. A folder still in use is left for later.
     */
    private static function remove(string $id, bool $onlyExpired): bool
    {
        $root = self::root();
        $dir = self::visitorDir($id);
        if ($root === null || $dir === null || !is_dir($dir) || is_link($dir)) {
            return false;
        }
        $h = @fopen($dir . '/.lock', 'c');
        if ($h === false || !flock($h, LOCK_EX | LOCK_NB)) {
            if ($h !== false) {
                fclose($h);
            }
            return false;                                              // a request of this demo is running: next time
        }
        try {
            $m = self::readMeta($dir);
            $now = time();
            if ($onlyExpired && $m !== null && $m['expires'] > $now && empty($m['ended'])) {
                return false;                                          // extended meanwhile: kept
            }
            if ($m === null && $onlyExpired && @filemtime($dir) > $now - 600) {
                return false;                                          // being created right now (no meta yet): not touched
            }
            $trash = $root . '/trash/' . $id . '.' . bin2hex(random_bytes(4));
            if (!@rename($dir, $trash)) {
                return false;
            }
            if ($m !== null) {
                $end = min($now, max((int) ($m['seen'] ?? $m['created']), $m['created']));
                self::stat(['expired' => $onlyExpired ? 1 : 0, 'duration_sum' => $end - $m['created'], 'duration_n' => 1]);
            }
        } finally {
            flock($h, LOCK_UN);
            fclose($h);
        }
        self::removeTree($trash, $root . '/trash');
        return true;
    }

    /** delete a folder tree that lies INSIDE $root: real paths only, never a link, never anything outside $root */
    private static function removeTree(string $path, string $root): bool
    {
        $rootReal = realpath($root);
        $real = realpath($path);
        if ($rootReal === false || $real === false || $real === $rootReal || !str_starts_with($real, $rootReal . DIRECTORY_SEPARATOR) || is_link($path)) {
            return false;
        }
        $ok = true;
        foreach (scandir($real) ?: [] as $n) {
            if ($n === '.' || $n === '..') {
                continue;
            }
            $p = $real . DIRECTORY_SEPARATOR . $n;
            if (is_link($p) || is_file($p)) {
                $ok = @unlink($p) && $ok;
            } elseif (is_dir($p)) {
                $ok = self::removeTree($p, $rootReal) && $ok;
            }
        }
        return @rmdir($real) && $ok;
    }

    /* ------------------------------------------------------------------ cleanup (command line, cron URL, and now and then) */

    /** demos that have not ended */
    public static function activeCount(): int
    {
        $root = self::root();
        $n = 0;
        $now = time();
        foreach ($root !== null ? (glob($root . '/visitors/*', GLOB_ONLYDIR) ?: []) : [] as $d) {
            $m = self::readMeta($d);
            if ($m === null ? @filemtime($d) > $now - 600 : ($m['expires'] > $now && empty($m['ended']))) {
                $n++;
            }
        }
        return $n;
    }

    /**
     * Remove ended demos (each one re-checked under its exclusive lock), leftovers in trash/, stale rate-limit files and old session files.
     * → ['removed' => n, 'active' => n, 'skipped' => n, 'ms' => n]
     */
    public static function cleanup(?int $batch = null): array
    {
        $t0 = microtime(true);
        $root = self::root();
        if ($root === null) {
            return ['removed' => 0, 'active' => 0, 'skipped' => 0, 'ms' => 0];
        }
        $batch ??= self::config()['cleanup_batch'];
        $now = time();
        $removed = $skipped = 0;
        foreach (glob($root . '/visitors/*', GLOB_ONLYDIR) ?: [] as $d) {
            $id = basename($d);
            if (!preg_match(self::ID, $id)) {
                continue;                                              // not ours: never touched
            }
            $m = self::readMeta($d);
            $ended = $m === null ? @filemtime($d) <= $now - 600 : ($m['expires'] <= $now || !empty($m['ended']));
            if (!$ended) {
                continue;
            }
            if ($removed >= $batch) {
                $skipped++;
                continue;
            }
            self::remove($id, true) ? $removed++ : $skipped++;
        }
        // half-deleted folders from an interrupted run
        foreach (glob($root . '/trash/*', GLOB_ONLYDIR) ?: [] as $d) {
            if (preg_match('/^[0-9a-f]{32}\.[0-9a-f]{8}$/', basename($d))) {
                self::removeTree($d, $root . '/trash');
            }
        }
        $win = self::config()['create_window_minutes'] * 60;
        foreach (glob($root . '/rl/*.json') ?: [] as $f) {
            if (@filemtime($f) < $now - $win) {
                @unlink($f);
            }
        }
        // PHP session files of this demo installation (only demo mode: a normal installation's sessions are never touched here)
        if (IQ_VAR !== null) {
            $keep = self::seconds('max') + 3600;
            foreach (glob(IQ_VAR . '/sessions/sess_*') ?: [] as $f) {
                if (preg_match('/^sess_[A-Za-z0-9,-]{20,256}$/', basename($f)) && @filemtime($f) < $now - $keep) {
                    @unlink($f);
                }
            }
        }
        return ['removed' => $removed, 'active' => self::activeCount(), 'skipped' => $skipped, 'ms' => (int) round((microtime(true) - $t0) * 1000)];
    }

    /** cleanup now and then from ordinary requests (the scheduled task is the main mechanism; expired demos are refused either way) */
    public static function maybeCleanup(): void
    {
        $root = self::root();
        $f = $root !== null ? $root . '/last-cleanup' : null;
        if ($f === null || (@filemtime($f) ?: 0) > time() - 300) {
            return;
        }
        @touch($f);
        self::cleanup(20);
    }

    /* ------------------------------------------------------------------ limits */

    /** at most create_per_ip new demos per address in the window (the address is stored hashed) */
    private static function allowCreate(): bool
    {
        $root = self::root();
        if ($root === null) {
            return false;
        }
        $c = self::config();
        $ip = iq_client_ip();
        $f = $root . '/rl/' . hash('sha256', 'iniqdash-demo|' . ($ip !== '' ? $ip : 'cli')) . '.json';
        $h = @fopen($f, 'c+');
        if ($h === false) {
            return false;
        }
        try {
            flock($h, LOCK_EX);
            $now = time();
            $win = $c['create_window_minutes'] * 60;
            $ev = json_decode((string) stream_get_contents($h), true);
            $ev = array_values(array_filter(is_array($ev) ? $ev : [], static fn ($t) => is_int($t) && $t > $now - $win));
            if (count($ev) >= $c['create_per_ip']) {
                return false;
            }
            $ev[] = $now;
            ftruncate($h, 0);
            rewind($h);
            fwrite($h, json_encode($ev));
            return true;
        } finally {
            flock($h, LOCK_UN);
            fclose($h);
        }
    }

    /** request-rate limit of this demo (counted in its server-side session): → null (fine) or seconds to wait */
    public static function rateLimited(bool $write): ?int
    {
        $c = self::config();
        $minute = intdiv(time(), 60);
        $r = $_SESSION['iq_demo_rate'] ?? null;
        $r = is_array($r) && ($r['m'] ?? null) === $minute ? $r : ['m' => $minute, 'all' => 0, 'w' => 0];
        $r['all']++;
        $r['w'] += $write ? 1 : 0;
        $_SESSION['iq_demo_rate'] = $r;
        return $r['all'] > $c['requests_per_minute'] || $r['w'] > $c['writes_per_minute'] ? 60 - time() % 60 : null;
    }

    /** bytes this demo occupies on disk */
    public static function usage(): int
    {
        $sum = 0;
        if (self::$dir === null) {
            return 0;
        }
        $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator(self::$dir, FilesystemIterator::SKIP_DOTS));
        foreach ($it as $f) {
            $sum += $f->isFile() ? (int) $f->getSize() : 0;
        }
        return $sum;
    }

    public static function overQuota(int $adding = 0): bool
    {
        return self::usage() + $adding > self::config()['quota_mb'] * 1024 * 1024;
    }

    /* ------------------------------------------------------------------ statistics (aggregate counters only) */

    /**
     * Different visitors per day, without knowing who they are: a hash of address + browser with a random salt that exists for ONE day
     * (demo/today.json). The next day the salt and the list are replaced, so nothing can be linked across days or traced back; only the
     * day's count stays (stats.json "days").
     */
    private static function newVisitorToday(): bool
    {
        $root = self::root();
        if ($root === null) {
            return false;
        }
        $h = @fopen($root . '/today.json', 'c+');
        if ($h === false) {
            return false;
        }
        try {
            flock($h, LOCK_EX);
            $t = json_decode((string) stream_get_contents($h), true);
            $day = gmdate('Y-m-d');
            if (!is_array($t) || ($t['date'] ?? '') !== $day || !is_string($t['salt'] ?? null) || !is_array($t['seen'] ?? null)) {
                $t = ['date' => $day, 'salt' => bin2hex(random_bytes(32)), 'seen' => []];
            }
            $ua = substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 512);
            $id = substr(hash_hmac('sha256', iq_client_ip() . '|' . $ua, $t['salt']), 0, 20);
            $seen = array_flip($t['seen']);
            if (isset($seen[$id])) {
                return false;
            }
            if (count($t['seen']) < 100000) {
                $t['seen'][] = $id;
            }
            ftruncate($h, 0);
            rewind($h);
            fwrite($h, json_encode($t, JSON_UNESCAPED_SLASHES));
            return true;
        } finally {
            flock($h, LOCK_UN);
            fclose($h);
        }
    }

    private static function stat(array $add, ?int $concurrent = null, array $day = []): void
    {
        $root = self::root();
        if ($root === null) {
            return;
        }
        $f = $root . '/stats.json';
        $h = @fopen($f, 'c+');
        if ($h === false) {
            return;
        }
        try {
            flock($h, LOCK_EX);
            $s = json_decode((string) stream_get_contents($h), true);
            $s = is_array($s) ? $s : ['since' => gmdate('c')];
            foreach ($add as $k => $v) {
                $s[$k] = (int) ($s[$k] ?? 0) + (int) $v;
            }
            if ($concurrent !== null && $concurrent > (int) ($s['peak'] ?? 0)) {
                $s['peak'] = $concurrent;
                $s['peak_at'] = gmdate('c');
            }
            if ($day !== []) {
                $d = gmdate('Y-m-d');
                $days = is_array($s['days'] ?? null) ? $s['days'] : [];
                foreach ($day as $k => $v) {
                    $days[$d][$k] = (int) ($days[$d][$k] ?? 0) + (int) $v;
                }
                ksort($days);
                $s['days'] = array_slice($days, -400, null, true);   // a little over a year of daily counts
            }
            ftruncate($h, 0);
            rewind($h);
            fwrite($h, json_encode($s, JSON_UNESCAPED_SLASHES));
        } finally {
            flock($h, LOCK_UN);
            fclose($h);
        }
    }

    /** a click on Download / GitHub (counted, then sent to the configured address — never one from the request) */
    public static function go(string $what): ?string
    {
        $url = ['download' => self::config()['download_url'], 'github' => self::config()['github_url']][$what] ?? null;
        if ($url !== null) {
            self::stat([$what . '_clicks' => 1]);
        }
        return $url;
    }

    /** for the administrator: the command line, and demo-stats.php with the stats_key */
    public static function stats(): array
    {
        $root = self::root();
        $s = $root !== null ? json_decode((string) @file_get_contents($root . '/stats.json'), true) : null;
        $s = is_array($s) ? $s : [];
        $n = (int) ($s['duration_n'] ?? 0);
        $days = [];
        foreach (is_array($s['days'] ?? null) ? $s['days'] : [] as $d => $v) {
            if (is_string($d) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) && is_array($v)) {
                $days[$d] = ['demos' => (int) ($v['demos'] ?? 0), 'unique' => (int) ($v['unique'] ?? 0)];
            }
        }
        ksort($days);
        // different visitors counted once per day, summed over the last n days (the same person on two days counts twice)
        $visitors = static function (int $n) use ($days): int {
            $sum = 0;
            for ($i = 0; $i < $n; $i++) {
                $sum += $days[gmdate('Y-m-d', time() - $i * 86400)]['unique'] ?? 0;
            }
            return $sum;
        };
        return [
            'since'                 => $s['since'] ?? null,
            'created'               => (int) ($s['created'] ?? 0),
            'active'                => self::activeCount(),
            'expired'               => (int) ($s['expired'] ?? 0),
            'extensions'            => (int) ($s['extensions'] ?? 0),
            'resets'                => (int) ($s['resets'] ?? 0),
            'busy_refusals'         => (int) ($s['busy'] ?? 0),
            'download_clicks'       => (int) ($s['download_clicks'] ?? 0),
            'github_clicks'         => (int) ($s['github_clicks'] ?? 0),
            'average_minutes'       => $n > 0 ? round(((int) $s['duration_sum']) / $n / 60, 1) : null,
            'peak_concurrent'       => (int) ($s['peak'] ?? 0),
            'peak_at'               => $s['peak_at'] ?? null,
            'visitors_today'        => $visitors(1),
            'visitors_7_days'       => $visitors(7),
            'visitors_30_days'      => $visitors(30),
            'demos_today'           => (int) ($days[gmdate('Y-m-d')]['demos'] ?? 0),
            'days'                  => $days,
        ];
    }

    /* ------------------------------------------------------------------ the demo's own pages (no application, no session needed) */

    /** ended · busy · limited · cookies · storage — a complete, self-contained page in the INIQDASH look (no script) */
    public static function page(string $kind, int $status = 200): never
    {
        $c = self::config();
        $base = iq_base();
        $e = static fn (string $s): string => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
        [$title, $lead, $text, $start] = match ($kind) {
            'ended' => ['Your INIQDASH demo session has ended', 'Thank you for exploring INIQDASH.',
                'Your temporary demo and any changes you made have been removed for privacy and security. You can start a new demo, or download INIQDASH and install your own permanent dashboard.', 'Start a new demo'],
            'busy' => ['Our demo is currently busy', 'Please try again in a few minutes.',
                'Many people are trying INIQDASH right now. Meanwhile you can download it and install your own dashboard, or have a look at the project on GitHub.', 'Try again'],
            'limited' => ['Too many demos were started from your network', 'Please try again a little later.',
                'To keep the demo available for everyone, the number of new demos from one address is limited. You can also download INIQDASH and install your own dashboard.', 'Try again'],
            'cookies' => ['Cookies are needed for the demo', 'Your personal demo is kept with a session cookie.',
                'Please allow cookies for this site and try again. The cookie is only used to keep your own demo apart from other visitors\' — there is no tracking.', 'Try again'],
            default => ['The demo is not available right now', 'Please try again in a few minutes.',
                'Meanwhile you can download INIQDASH and install your own dashboard.', 'Try again'],
        };
        if (!headers_sent()) {
            http_response_code($status);
            header('Content-Type: text/html; charset=utf-8');
            header('Cache-Control: no-store');
            if ($kind === 'busy' || $kind === 'limited') {
                header('Retry-After: 120');
            }
        }
        $btn = 'display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border-radius:12px;font-weight:600;text-decoration:none;';
        echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            . '<meta name="robots" content="noindex"><title>' . $e($title) . ' · INIQDASH</title></head>'
            . '<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#16171c;color:#eceef3;font:16px/1.55 Manrope,system-ui,-apple-system,Segoe UI,sans-serif">'
            . '<main data-k="demo-page" data-kind="' . $e($kind) . '" style="box-sizing:border-box;width:min(560px,100% - 32px);margin:24px auto;padding:32px 28px;border-radius:24px;background:#22242b;box-shadow:0 0 0 1px rgba(255,255,255,.07),0 24px 60px rgba(0,0,0,.35)">'
            . '<p style="margin:0 0 18px;font-size:12px;font-weight:700;letter-spacing:.14em;color:#ffb547">INIQDASH · ONLINE DEMO</p>'
            . '<h1 style="margin:0 0 8px;font-size:24px;line-height:1.25">' . $e($title) . '</h1>'
            . '<p style="margin:0 0 10px;font-weight:600">' . $e($lead) . '</p><p style="margin:0 0 24px;color:#b7bac4">' . $e($text) . '</p>'
            . '<p style="margin:0;display:flex;flex-wrap:wrap;gap:10px">'
            . '<a data-k="demo-start" href="' . $e($base . '?start=1') . '" style="' . $btn . 'background:#ffb547;color:#1b1407">' . $e($start) . '</a>'
            . '<a data-k="demo-download" href="' . $e($base . 'go/download') . '" style="' . $btn . 'background:#2e3139;color:#eceef3">Download INIQDASH</a>'
            . '<a data-k="demo-github" href="' . $e($base . 'go/github') . '" style="' . $btn . 'background:#2e3139;color:#eceef3">Visit GitHub</a></p>'
            . '<p style="margin:22px 0 0;font-size:13px;color:#8d919c">INIQDASH is a free, open-source dashboard for Home Assistant. '
            . '<a href="' . $e($c['support_url']) . '" rel="noopener noreferrer" style="color:#b7bac4">Support the project</a></p>'
            . '</main></body></html>';
        exit;
    }
}
