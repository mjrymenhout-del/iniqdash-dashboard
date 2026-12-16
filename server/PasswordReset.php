<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

/**
 * FORGOTTEN PASSWORD — a reset without e-mail: whoever can put a file on the server may choose a new password.
 *
 *   1. login.php → "Forgot your password?" → Start: this browser gets a one-time code (kept in its session, 30 minutes).
 *   2. The owner creates an EMPTY FILE named  iniqdash-reset-<code>  in the PRIVATE folder (the one that holds iniqdash-secrets.php,
 *      outside the web site) — with FTP, the hosting file manager or SSH — then presses "I have created the file".
 *   3. The file exists (and is newer than the code): the browser may set a new password (twice, 12+ characters). The hash in
 *      iniqdash-secrets.php is replaced (every other setting is kept), the file is deleted, remembered devices are forgotten.
 *
 * A visitor without access to the server cannot create that file, so cannot reset anything. The code is random (40 bits), belongs to one
 * browser session only, expires, and starting a reset is rate-limited per address. The page never shows where the private folder is.
 * Not on the hosted public demo (no account there). The command line keeps working: php server/setup.php --password.
 */
final class PasswordReset
{
    public const PREFIX = 'iniqdash-reset-';
    private const TTL = 1800;
    private const MAX_STARTS = 6;            // per address and hour

    private static function dir(): ?string
    {
        return Paths::privateDir();
    }

    /** the current reset of THIS browser: [code, t, ok] — or null (none, or expired) */
    public static function pending(): ?array
    {
        $r = $_SESSION['iq_reset'] ?? null;
        if (!is_array($r) || !is_string($r['code'] ?? null) || !preg_match('/^[0-9a-f]{10}$/', $r['code']) || !is_int($r['t'] ?? null) || $r['t'] < time() - self::TTL) {
            unset($_SESSION['iq_reset']);
            return null;
        }
        return $r;
    }

    public static function fileName(string $code): string
    {
        return self::PREFIX . $code;
    }

    /** a new code for this browser → ['ok' => true, 'name' => file name] | ['ok' => false, 'error' => 'locked', 'wait' => seconds] */
    public static function start(): array
    {
        $wait = Auth::throttle('rs_' . hash('sha256', iq_client_ip() !== '' ? iq_client_ip() : 'cli'), self::MAX_STARTS, 3600);
        if ($wait > 0) {
            return ['ok' => false, 'error' => 'locked', 'wait' => $wait];
        }
        $code = bin2hex(random_bytes(5));
        $_SESSION['iq_reset'] = ['code' => $code, 't' => time(), 'ok' => false];
        iq_log('password_reset_started');
        return ['ok' => true, 'name' => self::fileName($code)];
    }

    /** is the file there (created after the code was given)? → true marks this browser's reset as proven */
    public static function check(): bool
    {
        $r = self::pending();
        $d = self::dir();
        if ($r === null || $d === null) {
            return false;
        }
        $f = $d . DIRECTORY_SEPARATOR . self::fileName($r['code']);
        clearstatcache(true, $f);
        if (!is_file($f) || (int) @filemtime($f) < $r['t'] - 120) {
            return false;
        }
        $_SESSION['iq_reset']['ok'] = true;
        iq_log('password_reset_proven');
        return true;
    }

    public static function proven(): bool
    {
        $r = self::pending();
        return $r !== null && ($r['ok'] ?? false) === true;
    }

    /** the account's user name (shown once the reset is proven — whoever can write the private folder may know it) */
    public static function userName(): string
    {
        $data = self::load();
        return (string) ($data['admin']['user'] ?? '');
    }

    private static function load(): array
    {
        $d = self::dir();
        $f = $d !== null ? $d . DIRECTORY_SEPARATOR . 'iniqdash-secrets.php' : null;
        $v = $f !== null && is_file($f) ? (static fn () => require $f)() : [];
        return is_array($v) ? $v : [];
    }

    /** set the new password → ['ok' => true] | ['ok' => false, 'error' => 'not_proven' | 'password_short' | 'password_long' | 'password_mismatch' | 'write_failed'] */
    public static function finish(string $password, string $repeat): array
    {
        if (!self::proven()) {
            return ['ok' => false, 'error' => 'not_proven'];
        }
        if (strlen($password) < Paths::minPasswordLength()) {
            return ['ok' => false, 'error' => 'password_short'];
        }
        if (strlen($password) > 1024) {
            return ['ok' => false, 'error' => 'password_long'];
        }
        if (!hash_equals($password, $repeat)) {
            return ['ok' => false, 'error' => 'password_mismatch'];
        }
        $d = self::dir();
        $data = self::load();
        if ($d === null || !is_array($data['admin'] ?? null) || !is_string($data['admin']['user'] ?? null)) {
            return ['ok' => false, 'error' => 'write_failed'];
        }
        $algo = defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT;
        $data['admin']['hash'] = password_hash($password, $algo);
        require_once __DIR__ . '/ha/HaSettings.php';
        if (!HaSettings::write($d . DIRECTORY_SEPARATOR . 'iniqdash-secrets.php', $data)) {
            return ['ok' => false, 'error' => 'write_failed'];
        }
        $code = (string) $_SESSION['iq_reset']['code'];
        @unlink($d . DIRECTORY_SEPARATOR . self::fileName($code));
        unset($_SESSION['iq_reset']);
        Auth::forgetDevices();                         // browsers remembered for the old password start over
        iq_log('password_reset_done');
        return ['ok' => true];
    }

    public static function cancel(): void
    {
        unset($_SESSION['iq_reset']);
    }
}
