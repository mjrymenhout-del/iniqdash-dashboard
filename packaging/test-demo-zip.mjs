/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// DEPLOY THE PUBLIC DEMO FROM ITS ZIP, as the hosting administrator would (docs/hosted-demo.md → Setting it up) — the ZIP itself:
//   unpack into a shared-hosting-like layout (account/sites/demo = the website root, PHP limited to the account by open_basedir), create an
//   empty private folder outside the website, copy server/local.demo-example.php to server/local.php with that folder, open the address in
//   two browsers (two visitors), check the demo and its isolation, let a short demo end and run the cleanup command from the unpacked files.
//   node packaging/test-demo-zip.mjs <iniqdash-demo-x.y.z.zip>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ZIP = path.resolve(process.argv[2] || '');
if (!fs.existsSync(ZIP)) { console.log('usage: node packaging/test-demo-zip.mjs <demo zip>'); process.exit(2); }
const require = createRequire(import.meta.url);
const pw = (() => { for (const p of ['playwright', path.join(execFileSync('npm', ['root', '-g']).toString().trim(), 'playwright')]) { try { return require(p); } catch { /* next */ } } throw new Error('playwright not found'); })();
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  ${detail}`}`); if (!ok) failed++; };

const ACCT = fs.mkdtempSync(path.join(os.tmpdir(), 'iniq-demozip-'));
const SITE = path.join(ACCT, 'sites', 'demo');
fs.mkdirSync(SITE, { recursive: true });
const UNPACK = path.join(ACCT, 'unpack');
execFileSync('unzip', ['-q', ZIP, '-d', UNPACK]);
fs.cpSync(path.join(UNPACK, 'iniqdash-demo'), SITE, { recursive: true });              // the folder's CONTENTS into the website root
const PRIV = path.join(ACCT, 'iniqdash-demo-private');
fs.mkdirSync(PRIV, { mode: 0o700 });
// server/local.php from the example: only private_dir changed; short lifetimes for this test only (the documented "testing expiry" step)
const example = fs.readFileSync(path.join(SITE, 'server/local.demo-example.php'), 'utf8');
fs.writeFileSync(path.join(SITE, 'server/local.php'), example
  .replace("'/absolute/path/to/iniqdash-demo-private'", JSON.stringify(PRIV).replace(/"/g, "'"))
  .replace("'initial_minutes'       => 60,", "'initial_minutes'       => 1,"));
const ROUTER = path.join(ACCT, 'router.php');
fs.writeFileSync(ROUTER, `<?php
$p = parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
if (in_array($p, ['/login.php', '/logout.php', '/demo-cron.php', '/demo-stats.php'], true)) { $_SERVER['SCRIPT_NAME'] = $p; require ${JSON.stringify(SITE)} . $p; return true; }
$_SERVER['SCRIPT_NAME'] = '/gate.php';
require ${JSON.stringify(SITE)} . '/gate.php';
`);
const port = await new Promise((res) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const php = spawn('php', ['-d', 'opcache.enable_cli=0', '-d', `open_basedir=${ACCT}`, '-S', `127.0.0.1:${port}`, ROUTER],
  { cwd: SITE, env: { ...process.env, INIQDASH_TRUSTED_PROXIES: '127.0.0.1', INIQDASH_PRIVATE: '', INIQDASH_PUBLIC_DEMO: '' }, stdio: 'ignore' });
const base = `http://127.0.0.1:${port}`;
for (let i = 0; i < 60; i++) { try { await fetch(`${base}/robots.txt`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
const browser = await pw.chromium.launch();
const errors = [];
const visitor = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, extraHTTPHeaders: { 'X-Forwarded-Proto': 'https' } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${base}/`);
  await p.waitForFunction(() => window.editor && window.editor.getModel && document.querySelector('[data-k=demo-pill]'), null, { timeout: 30000 });
  // a new demo opens with the guided tour's welcome: dismissed as a visitor would ("Explore on my own")
  const wel = await p.waitForSelector('[data-k=tour-skip]', { timeout: 8000 }).catch(() => null);
  if (wel) { await wel.click(); await p.waitForTimeout(600); } else await p.waitForTimeout(1000);
  return { ctx, p };
};
try {
  const files = execFileSync('unzip', ['-Z1', ZIP]).toString().split('\n').filter(Boolean);
  check(`the ZIP unpacks into one folder "iniqdash-demo" (${files.length} entries): the application, the demo, the example settings — no tests, Git data, settings or private data`,
    files.every((f) => f.startsWith('iniqdash-demo/')) && files.includes('iniqdash-demo/server/local.demo-example.php') && files.includes('iniqdash-demo/docs/hosted-demo.md')
    && !files.some((f) => /(^|\/)(tests|\.git)\/|iniqdash-secrets\.php$|server\/local\.php$/.test(f)));
  const A = await visitor(), B = await visitor();
  const a = await A.p.evaluate(() => ({ pages: window.editor.getModel().pages.map((x) => x.id), sim: !!document.querySelector('.ed-sim-badge'), widgets: document.querySelectorAll('[data-grid-id]').length }));
  check('a visitor opens the address and is on the demo\'s Home page at once (no login, no wizard), with the demo control',
    a.pages[0] === 'home' && ['meters', 'showcase'].every((x) => a.pages.includes(x)) && a.sim && a.widgets > 10, JSON.stringify(a));
  // A deletes three widgets that hold no others (a container's children would be left without it)
  await A.p.evaluate(async () => { const m = window.editor.getModel(), its = m.pages[0].items; const leaves = its.filter((x) => !its.some((y) => y.parent === x.id)).slice(0, 3).map((x) => x.id);
    m.pages[0].items = its.filter((x) => !leaves.includes(x.id)); window.editor.setModel(m); await window.editor.save(); });
  await B.p.reload(); await B.p.waitForFunction(() => window.editor && window.editor.getModel, null, { timeout: 20000 });
  const counts = [await A.p.evaluate(() => window.editor.getModel().pages[0].items.length), await B.p.evaluate(() => window.editor.getModel().pages[0].items.length)];
  check('two visitors, two separate demos: A\'s change (3 widgets deleted) is not in B\'s', counts[0] === counts[1] - 3, JSON.stringify(counts));
  const vis = fs.readdirSync(path.join(PRIV, 'demo/visitors'));
  check('the visitors\' demos live in the private folder outside the website (0700), nothing was written into the website', vis.length === 2
    && (fs.statSync(path.join(PRIV, 'demo/visitors', vis[0])).mode & 0o777) === 0o700 && !fs.existsSync(path.join(SITE, 'demo')) && !fs.readdirSync(SITE).includes('iniqdash-private'), vis.join());
  // B leaves (an abandoned demo: no more requests); the demos end (1 minute here); the cleanup command removes what is left
  await B.ctx.close();
  await A.p.waitForSelector('[data-k=demo-ended]', { timeout: 90000 });
  await A.p.waitForTimeout(10000);                                                     // B started a few seconds after A
  const out = execFileSync('php', ['-d', `open_basedir=${ACCT}`, path.join(SITE, 'server/demo-cleanup.php')], { encoding: 'utf8', env: { ...process.env, INIQDASH_PRIVATE: '', INIQDASH_PUBLIC_DEMO: '' } });
  const j = JSON.parse(out);
  check('after the end, "Your INIQDASH demo session has ended" — and the cleanup command (from the unpacked files) removes the ended demos',
    j.removed + 0 >= 1 && fs.readdirSync(path.join(PRIV, 'demo/visitors')).length === 0, out);
  const stats = JSON.parse(execFileSync('php', ['-d', `open_basedir=${ACCT}`, path.join(SITE, 'server/demo-cleanup.php'), 'stats'], { encoding: 'utf8', env: { ...process.env, INIQDASH_PRIVATE: '', INIQDASH_PUBLIC_DEMO: '' } }));
  check('statistics from the command line: 2 demos created', stats.created === 2, JSON.stringify(stats));
  check('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) {
  check('demo ZIP test ran', false, e.stack || e.message);
} finally {
  await browser.close(); php.kill();
  fs.rmSync(ACCT, { recursive: true, force: true });
}
console.log(failed ? `${failed} check(s) FAILED` : 'demo ZIP: all checks passed');
process.exit(failed ? 1 : 0);
