<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// MINIMUM PASSWORD LENGTH (Paths::minPasswordLength): 12 by default; INIQDASH_MIN_PASSWORD_LENGTH chooses another, kept within 8–128;
// nonsense falls back to 12. The first-run account refuses a password under the chosen minimum and accepts one at it.
// php tests/password-length.php  (exit 1 on a failure)
declare(strict_types=1);
if (($argv[1] ?? '') === 'probe') {
    $_SERVER += ['SCRIPT_NAME' => '/gate.php', 'REMOTE_ADDR' => '127.0.0.1'];
    require dirname(__DIR__) . '/server/bootstrap.php';
    require_once dirname(__DIR__) . '/server/FirstRun.php';
    $short = Setup::createAdmin('owner', str_repeat('a', Paths::minPasswordLength() - 1), str_repeat('a', Paths::minPasswordLength() - 1));
    echo json_encode(['min' => Paths::minPasswordLength(), 'short' => $short['error'] ?? 'ok']);
    exit;
}
$ok = 0; $fail = 0;
function check(string $label, bool $cond, string $extra = ''): void
{
    global $ok, $fail;
    $cond ? $ok++ : $fail++;
    echo ($cond ? 'ok   ' : 'FAIL ') . $label . ($cond ? '' : ' ' . $extra) . "\n";
}
function probe(?string $v): array
{
    $priv = sys_get_temp_dir() . '/iq-pwlen-' . bin2hex(random_bytes(4));
    @mkdir($priv, 0700);
    $env = ($v === null ? '' : 'INIQDASH_MIN_PASSWORD_LENGTH=' . escapeshellarg($v) . ' ') . 'INIQDASH_PRIVATE=' . escapeshellarg($priv);
    $out = (string) shell_exec("$env php " . escapeshellarg(__FILE__) . ' probe 2>&1');
    @rmdir($priv);
    return json_decode($out, true) ?? ['raw' => $out];
}
$r = probe(null);   check('default: 12 characters; 11 is refused', ($r['min'] ?? 0) === 12 && ($r['short'] ?? '') === 'password_short', json_encode($r));
$r = probe('10');   check('INIQDASH_MIN_PASSWORD_LENGTH=10: 10 characters; 9 is refused', ($r['min'] ?? 0) === 10 && ($r['short'] ?? '') === 'password_short', json_encode($r));
$r = probe('4');    check('below 8 is raised to 8', ($r['min'] ?? 0) === 8, json_encode($r));
$r = probe('999');  check('above 128 is lowered to 128', ($r['min'] ?? 0) === 128, json_encode($r));
$r = probe('abc');  check('nonsense falls back to 12', ($r['min'] ?? 0) === 12, json_encode($r));
echo "\n$ok ok, $fail failed\n";
exit($fail ? 1 : 0);
