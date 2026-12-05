<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

/**
 * THE HOSTED PUBLIC DEMO — the owner's statistics page:
 *   https://<demo address>/demo-stats.php?key=<the stats_key from server/local.php>          (a page; refreshes itself every minute)
 *   https://<demo address>/demo-stats.php?key=<the stats_key>&format=json                     (the same numbers as JSON)
 * It exists only on a public demo WITH a stats_key of at least 32 characters; everywhere else (and with a wrong key) it is "Not found".
 * Aggregate counts only: no addresses, no browsers, nothing a visitor made.
 */
require __DIR__ . '/server/bootstrap.php';

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: no-referrer');
$key = Demo::enabled() ? Demo::config()['stats_key'] : '';
$given = $_GET['key'] ?? '';
if ($key === '' || !is_string($given) || !hash_equals($key, $given)) {
    usleep(random_int(100000, 300000));
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    echo "Not found\n";
    exit;
}
$s = Demo::stats();
if (($_GET['format'] ?? '') === 'json') {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($s, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    exit;
}

$e = static fn ($v): string => htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8');
$n = static fn (int $v): string => number_format($v, 0, '.', ' ');
$when = static fn (?string $iso): string => $iso ? gmdate('j M Y, H:i', (int) strtotime($iso)) . ' UTC' : '—';

// the last 30 days, oldest first (days without a demo are zero)
$bars = [];
for ($i = 29; $i >= 0; $i--) {
    $d = gmdate('Y-m-d', time() - $i * 86400);
    $bars[$d] = $s['days'][$d] ?? ['demos' => 0, 'unique' => 0];
}
$max = max(1, ...array_values(array_column($bars, "demos")));
$total30 = array_sum(array_column($bars, 'demos'));

$tile = static fn (string $label, string $value, string $note = '', bool $big = false): string =>
    '<div class="t' . ($big ? ' big' : '') . '"><p class="l">' . $e($label) . '</p><p class="v">' . $e($value) . '</p>'
    . ($note !== '' ? '<p class="n">' . $e($note) . '</p>' : '') . '</div>';

header('Content-Type: text/html; charset=utf-8');
?><!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><meta http-equiv="refresh" content="60">
<title>Demo statistics · INIQDASH</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; background: #16171c; color: #eceef3; font: 15px/1.5 Manrope, system-ui, -apple-system, Segoe UI, sans-serif; }
  main { box-sizing: border-box; width: min(980px, 100% - 32px); margin: 28px auto 40px; }
  .k { margin: 0 0 6px; font-size: 12px; font-weight: 700; letter-spacing: .14em; color: #ffb547; }
  h1 { margin: 0 0 4px; font-size: 26px; line-height: 1.2; }
  .sub { margin: 0 0 22px; color: #8d919c; font-size: 13px; }
  h2 { margin: 28px 0 10px; font-size: 15px; color: #b7bac4; font-weight: 600; }
  .g { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 12px; }
  .t { margin: 0; padding: 16px 18px; border-radius: 18px; background: #22242b; box-shadow: 0 0 0 1px rgba(255,255,255,.07); }
  .t p { margin: 0; }
  .l { font-size: 12.5px; color: #b7bac4; }
  .v { font-size: 28px; font-weight: 700; line-height: 1.25; font-variant-numeric: tabular-nums; }
  .big .v { font-size: 40px; color: #ffb547; }
  .n { font-size: 12px; color: #8d919c; }
  .chart { padding: 18px 18px 10px; border-radius: 18px; background: #22242b; box-shadow: 0 0 0 1px rgba(255,255,255,.07); }
  .bars { display: flex; align-items: flex-end; gap: 4px; height: 160px; }
  .bar { flex: 1 1 0; display: flex; flex-direction: column; justify-content: flex-end; height: 100%; min-width: 0; }
  .bar span { display: block; border-radius: 4px 4px 0 0; background: #ffb547; min-height: 2px; }
  .bar span.u { background: #6aa7ff; border-radius: 0; }
  .bar.zero span { background: #2e3139; }
  .axis { display: flex; justify-content: space-between; margin-top: 6px; font-size: 11.5px; color: #8d919c; }
  .legend { display: flex; gap: 16px; margin: 0 0 12px; font-size: 12.5px; color: #b7bac4; }
  .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; font-variant-numeric: tabular-nums; }
  th, td { padding: 7px 10px; text-align: right; border-bottom: 1px solid rgba(255,255,255,.06); }
  th:first-child, td:first-child { text-align: left; }
  th { color: #8d919c; font-weight: 600; }
  .note { margin: 22px 0 0; font-size: 12.5px; color: #8d919c; }
  @media (max-width: 520px) { .g { grid-template-columns: 1fr 1fr; gap: 10px; } .t { padding: 14px; } .v { font-size: 24px; } .big .v { font-size: 32px; } .bars { gap: 2px; } }
</style></head>
<body><main data-k="demo-stats">
<p class="k">INIQDASH · ONLINE DEMO</p>
<h1>Demo statistics</h1>
<p class="sub">Updated <?= $e(gmdate('j M Y, H:i')) ?> UTC · refreshes every minute · counting since <?= $e($when($s['since'])) ?></p>

<div class="g">
  <?= $tile('Using it right now', $n($s['active']), 'demos open at this moment', true) ?>
  <?= $tile('Different visitors today', $n($s['visitors_today']), $n($s['demos_today']) . ' demos started today', true) ?>
  <?= $tile('Different visitors · 7 days', $n($s['visitors_7_days']), 'counted once per day') ?>
  <?= $tile('Different visitors · 30 days', $n($s['visitors_30_days']), 'counted once per day') ?>
  <?= $tile('Demos started · total', $n($s['created']), $n($total30) . ' in the last 30 days') ?>
</div>

<h2>Last 30 days</h2>
<div class="chart">
  <p class="legend"><span><i style="background:#ffb547"></i>demos started</span><span><i style="background:#6aa7ff"></i>different visitors</span></p>
  <div class="bars" data-k="demo-stats-bars">
<?php foreach ($bars as $d => $b):
    $hd = round($b['demos'] / $max * 100, 2);
    $hu = $b['demos'] > 0 ? round(min($b['unique'], $b['demos']) / $max * 100, 2) : 0; ?>
    <div class="bar<?= $b['demos'] === 0 ? ' zero' : '' ?>" title="<?= $e(gmdate('D j M', (int) strtotime($d . ' UTC')) . ': ' . $b['demos'] . ' demos, ' . $b['unique'] . ' different visitors') ?>">
      <span style="height:<?= $e(max(0, $hd - $hu)) ?>%"></span><?php if ($hu > 0): ?><span class="u" style="height:<?= $e($hu) ?>%"></span><?php endif ?>
    </div>
<?php endforeach ?>
  </div>
  <div class="axis"><span><?= $e(gmdate('j M', time() - 29 * 86400)) ?></span><span>today</span></div>
</div>

<h2>How visitors use it</h2>
<div class="g">
  <?= $tile('Average time in the demo', $s['average_minutes'] !== null ? $s['average_minutes'] . ' min' : '—', 'of demos that have ended') ?>
  <?= $tile('Most at the same time', $n($s['peak_concurrent']), $when($s['peak_at'])) ?>
  <?= $tile('Extended', $n($s['extensions']), 'times "+60 minutes" was used') ?>
  <?= $tile('Reset', $n($s['resets']), 'times a demo was started over') ?>
  <?= $tile('Download clicks', $n($s['download_clicks'])) ?>
  <?= $tile('GitHub clicks', $n($s['github_clicks'])) ?>
  <?= $tile('Turned away (busy)', $n($s['busy_refusals']), 'demo limit was reached') ?>
</div>

<h2>Per day</h2>
<div class="chart"><table>
  <thead><tr><th>Day</th><th>Demos</th><th>Different visitors</th></tr></thead>
  <tbody>
<?php foreach (array_reverse($bars, true) as $d => $b): if ($b['demos'] === 0) { continue; } ?>
    <tr><td><?= $e(gmdate('D j M', (int) strtotime($d . ' UTC'))) ?></td><td><?= $n($b['demos']) ?></td><td><?= $n($b['unique']) ?></td></tr>
<?php endforeach ?>
<?php if ($total30 === 0): ?>    <tr><td colspan="3">No demos in the last 30 days yet.</td></tr>
<?php endif ?>
  </tbody>
</table></div>

<p class="note">"Different visitors" are counted per day from a one-way code of address and browser, made with a random value that is
thrown away every day — nobody can be identified or followed from one day to the next, and the same person on two days counts twice.
Nothing a visitor builds is counted. Keep this page's address private.</p>
</main></body></html>
