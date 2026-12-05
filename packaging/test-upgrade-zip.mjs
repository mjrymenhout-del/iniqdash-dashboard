/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// UPDATE AN EXISTING INSTALLATION, as a user would (docs/updating.md), from the release ZIPs themselves:
//   1. install the OLD release ZIP in a shared-hosting-like layout, create the account in the wizard, open the demo dashboard;
//   2. make it a used installation: a Home Assistant connection (a small local stand-in for Home Assistant that checks the token), a
//      changed and renamed dashboard, a second dashboard, a Studio widget, an uploaded picture, a widget folder of the user's own in
//      widgets/custom/, the application settings;
//   3. update it — A: the UPDATE ZIP unpacked over the installation; B: the folder replaced by the new INSTALL ZIP, keeping
//      server/local.php (when present) and the user's own widgets/custom/ folders;
//   4. check that everything is still there and unchanged (the private folder byte for byte, the password, the Home Assistant token —
//      proven by a connection test with the SAVED token), that the new version runs (VERSION, the editor opens the dashboard without
//      errors, the new sidebar settings and editor appearance exist), and that saving works.
// Needs PHP 8.1+, Node, Playwright (Chromium), unzip.
//   node packaging/test-upgrade-zip.mjs <old install zip> <new install zip> <update zip>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const [OLDZIP, NEWZIP, UPDZIP] = process.argv.slice(2, 5).map((p) => path.resolve(p || ''));
if (![OLDZIP, NEWZIP, UPDZIP].every((p) => fs.existsSync(p))) { console.log('usage: node packaging/test-upgrade-zip.mjs <old install zip> <new install zip> <update zip>'); process.exit(2); }
const require = createRequire(import.meta.url);
const pw = (() => { for (const p of ['playwright', path.join(execFileSync('npm', ['root', '-g']).toString().trim(), 'playwright')]) { try { return require(p); } catch { /* next */ } } throw new Error('playwright not found'); })();
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  ${detail}`}`); if (!ok) failed++; };
const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const zipVersion = (zip) => execFileSync('unzip', ['-p', zip, 'iniqdash/VERSION']).toString().trim();
const OLDV = zipVersion(OLDZIP), NEWV = zipVersion(NEWZIP);

// ---- a small stand-in for Home Assistant: answers /api/config and /api/states only for the right token
const TOKEN = `upgrade-test-token-${crypto.randomBytes(12).toString('hex')}`;
const haSeen = [];
const ha = http.createServer((req, res) => {
  const ok = req.headers.authorization === `Bearer ${TOKEN}`;
  haSeen.push({ url: req.url, ok });
  if (!ok) { res.writeHead(401); res.end('{"message":"Unauthorized"}'); return; }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  if (req.url.startsWith('/api/config')) res.end(JSON.stringify({ version: '2026.11.0', location_name: 'Test', unit_system: { temperature: '°C' }, time_zone: 'UTC' }));
  else if (req.url.startsWith('/api/states')) res.end(JSON.stringify([{ entity_id: 'light.kitchen', state: 'on', attributes: { friendly_name: 'Kitchen' } }]));
  else res.end('{"message":"API running."}');
});
const haPort = await freePort(); await new Promise((r) => ha.listen(haPort, '127.0.0.1', r));
const HAURL = `http://127.0.0.1:${haPort}`;

/** one installation of `zip` in its own account folder, served by PHP's built-in server with a router doing what .htaccess does */
async function site(zip) {
  const ACCT = fs.mkdtempSync(path.join(os.tmpdir(), 'iniq-upg-'));
  const SITE = path.join(ACCT, 'sites', 'site'); fs.mkdirSync(SITE, { recursive: true });
  execFileSync('unzip', ['-q', zip, '-d', SITE]);
  const APP = path.join(SITE, 'iniqdash'), ROUTER = path.join(ACCT, 'router.php');
  fs.writeFileSync(ROUTER, `<?php
$p = parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
$rel = substr($p, strlen('/iniqdash'));
if (in_array($rel, ['/login.php', '/logout.php'], true)) { $_SERVER['SCRIPT_NAME'] = '/iniqdash' . $rel; require ${JSON.stringify(APP)} . $rel; return true; }
$_SERVER['SCRIPT_NAME'] = '/iniqdash/gate.php';
require ${JSON.stringify(APP)} . '/gate.php';
`);
  const port = await freePort();
  const TMPD = path.join(ACCT, 'tmp'); fs.mkdirSync(TMPD);
  const php = spawn('php', ['-d', 'opcache.enable_cli=0', '-d', `open_basedir=${ACCT}`, '-d', `upload_tmp_dir=${TMPD}`, '-d', `sys_temp_dir=${TMPD}`, '-S', `127.0.0.1:${port}`, ROUTER],
    { cwd: SITE, env: { ...process.env, INIQDASH_TRUSTED_PROXIES: '127.0.0.1', INIQDASH_PRIVATE: '' }, stdio: ['ignore', 'ignore', fs.openSync(path.join(os.tmpdir(), `iniq-upg-php-${port}.log`), 'w')] });
  const base = `http://127.0.0.1:${port}/iniqdash`;
  for (let i = 0; i < 60; i++) { try { await fetch(`${base}/login.php`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  return { ACCT, SITE, APP, PRIV: path.join(ACCT, 'sites', 'iniqdash-private'), base, stop: () => { php.kill(); fs.rmSync(ACCT, { recursive: true, force: true }); } };
}
/** every file of a folder → sha256 (relative paths), leaving out what changes on every request (sessions, rate limits, log, cache) */
function tree(dir, skip = /^var\//) {
  const out = {};
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name), rel = path.relative(dir, f);
    if (skip.test(rel.replaceAll('\\', '/'))) continue; if (e.isDirectory()) walk(f); else out[rel] = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); } };
  walk(dir); return out;
}
const api = (page, url, body, multipart) => page.evaluate(async ({ url, body, multipart }) => {
  const csrf = document.querySelector('meta[name="iniqdash-csrf"]')?.content || '';
  let init = { credentials: 'same-origin', cache: 'no-store' };
  if (multipart) { const fd = new FormData(); fd.append('file', new Blob([Uint8Array.from(atob(multipart), (c) => c.charCodeAt(0))], { type: 'image/png' }), 'probe.png'); init = { ...init, method: 'POST', headers: { 'X-CSRF-Token': csrf }, body: fd }; }
  else if (body) init = { ...init, method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify(body) };
  const r = await fetch(url, init); return { status: r.status, json: await r.json().catch(() => null) };
}, { url, body, multipart });
// a real 64 × 48 PNG (orange)
const PNG = (() => { const w = 64, h = 48, raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([236, 100, 8], y * (w * 3 + 1) + 1 + x * 3);
  const crc = (b) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', (require('node:zlib')).deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]).toString('base64'); })();
const PASSWORD = 'a long upgrade-test password';

const browser = await pw.chromium.launch();
try {
  for (const way of ['A · update ZIP over the installation', 'B · folder replaced by the install ZIP']) {
    const S = await site(OLDZIP);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, extraHTTPHeaders: { 'X-Forwarded-Proto': 'https' } });
    const p = await ctx.newPage();
    const errors = []; p.on('pageerror', (e) => errors.push(e.message));
    try {
      // ---- 1 · the old version, installed and used
      await p.goto(`${S.base}/`);
      await p.fill('#user', 'owner'); await p.fill('#password', PASSWORD); await p.fill('#password2', PASSWORD);
      await Promise.all([p.waitForURL(/setup=1/, { timeout: 20000 }), p.click('button[type=submit]')]);
      await p.waitForSelector('[data-k=setup-demo]', { timeout: 20000 });
      await Promise.all([p.waitForURL(/\?d=/, { timeout: 30000 }), p.click('[data-k=setup-demo]')]);
      await p.waitForFunction(() => window.editor && window.editor.getModel && window.editor.getModel().pages.length >= 5, null, { timeout: 25000 });
      await p.waitForTimeout(1500); await p.reload(); await p.waitForFunction(() => window.editor && window.editor.getModel && window.editor.getModel().pages.length >= 5, null, { timeout: 25000 }); await p.waitForTimeout(1000);
      check(`[${way}] ${OLDV} installed: account, wizard and demo dashboard`, fs.existsSync(path.join(S.PRIV, 'iniqdash-secrets.php')));

      const haSave = await api(p, 'api/ha_settings.php', { action: 'save', url: HAURL, token: TOKEN });
      const list0 = (await api(p, 'api/dashboards.php')).json;
      const d0 = list0.dashboards[0];
      const full0 = (await api(p, `api/dashboards.php?id=${encodeURIComponent(d0.id)}`)).json;
      const changed = structuredClone(full0.dashboard); changed.pages[0].name = 'Upgrade probe page';
      const sv = await api(p, 'api/dashboards.php', { action: 'save', id: d0.id, revision: full0.revision, dashboard: changed });
      const rn = await api(p, 'api/dashboards.php', { action: 'rename', id: d0.id, name: 'My home (before the update)' });
      const dup = await api(p, 'api/dashboards.php', { action: 'duplicate', id: d0.id });
      const set = await api(p, 'api/dashboards.php', { action: 'settings', default: d0.id });
      const lib0 = (await api(p, 'api/studio_widgets.php')).json;
      const col = (lib0.collections[0] || {}).id || (await api(p, 'api/studio_widgets.php', { action: 'create_collection', name: 'My designs' })).json?.collection?.id;
      const sw = await api(p, 'api/studio_widgets.php', { action: 'save', id: null, definition: { meta: { name: 'Upgrade probe widget', collection: col, category: 'controls', description: 'made before the update', icon: 'mdi:home' },
        canvas: { w: 360, h: 240 }, components: [{ id: 'shape-1', name: 'Card', type: 'shape', x: 0, y: 0, w: 360, h: 240, config: { shape: 'rounded', radius: 20, fill: '#334455' }, data: {} }] } });
      const up = await api(p, 'api/asset_upload.php', null, PNG);
      check(`[${way}] used installation: Home Assistant connected (token checked by the stand-in), dashboard changed + renamed + duplicated, default set, a Studio widget, an uploaded picture`,
        haSave.json?.ok && haSave.json.settings?.tokenConfigured && sv.json?.ok && rn.json?.ok && dup.json?.ok && set.json?.ok && sw.json?.ok && up.json?.ok && /^api\/asset\.php\?id=/.test(up.json.ref || ''),
        JSON.stringify({ ha: haSave.json, sv: sv.status, rn: rn.status, dup: dup.status, set: set.status, sw: sw.json, up: up.json }));
      const mine = path.join(S.APP, 'widgets', 'custom', 'my-own-widget'); fs.mkdirSync(mine, { recursive: true }); fs.writeFileSync(path.join(mine, 'notes.txt'), 'the user\'s own folder\n');
      const local = path.join(S.APP, 'server', 'local.php'), hadLocal = fs.existsSync(local), localBefore = hadLocal ? fs.readFileSync(local, 'utf8') : null;
      const before = { list: (await api(p, 'api/dashboards.php')).json, dash: (await api(p, `api/dashboards.php?id=${encodeURIComponent(d0.id)}`)).json, lib: (await api(p, 'api/studio_widgets.php')).json,
        ha: (await api(p, 'api/ha_settings.php')).json, priv: tree(S.PRIV) };
      await ctx.clearCookies();

      // ---- 2 · the update
      if (way.startsWith('A')) {
        execFileSync('unzip', ['-o', '-q', UPDZIP, '-d', S.SITE]);
      } else {
        const old = path.join(S.SITE, 'iniqdash-old'); fs.renameSync(S.APP, old);
        execFileSync('unzip', ['-q', NEWZIP, '-d', S.SITE]);
        if (hadLocal) fs.copyFileSync(path.join(old, 'server', 'local.php'), local);
        fs.cpSync(path.join(old, 'widgets', 'custom', 'my-own-widget'), mine, { recursive: true });
      }
      // the installation now has exactly the new release's application files (the user's own files aside)
      const newFiles = execFileSync('unzip', ['-Z1', NEWZIP]).toString().split('\n').filter((f) => f && !f.endsWith('/'));
      const tmpNew = fs.mkdtempSync(path.join(os.tmpdir(), 'iniq-new-')); execFileSync('unzip', ['-q', NEWZIP, '-d', tmpNew]);
      const want = tree(path.join(tmpNew, 'iniqdash'), /^$/), have = tree(S.APP, /^(widgets\/custom\/my-own-widget\/|server\/local\.php$)/);
      fs.rmSync(tmpNew, { recursive: true, force: true });
      const diff = Object.keys(want).filter((f) => want[f] !== have[f]), extra = Object.keys(have).filter((f) => !(f in want));
      check(`[${way}] after the update the application folder holds exactly the ${NEWV} files (${newFiles.length}), plus only the user's own files`, diff.length === 0 && extra.length === 0,
        JSON.stringify({ diff: diff.slice(0, 8), extra: extra.slice(0, 8) }));
      check(`[${way}] the user's own widgets/custom folder${hadLocal ? ' and server/local.php are' : ' is'} kept`,
        fs.readFileSync(path.join(mine, 'notes.txt'), 'utf8') === 'the user\'s own folder\n' && (!hadLocal || fs.readFileSync(local, 'utf8') === localBefore));
      check(`[${way}] VERSION is ${NEWV}`, fs.readFileSync(path.join(S.APP, 'VERSION'), 'utf8').trim() === NEWV);
      check(`[${way}] the private folder is untouched by the update (every file byte for byte)`, JSON.stringify(tree(S.PRIV)) === JSON.stringify(before.priv));

      // ---- 3 · the new version with the old data
      // PHP's opcode cache re-checks file times every opcache.revalidate_freq seconds (2 by default): wait past it, as any real update does
      await p.waitForTimeout(3000);
      await p.goto(`${S.base}/`); await p.waitForTimeout(800);
      check(`[${way}] the updated site shows the sign-in page (not a new installation)`, await p.isVisible('#password') && !(await p.isVisible('#password2')));
      await p.fill('#user', 'owner'); await p.fill('#password', PASSWORD);
      await Promise.all([p.waitForURL((u) => !/login\.php/.test(u.toString()), { timeout: 20000 }), p.click('button[type=submit]')]);
      await p.waitForFunction(() => window.editor && window.editor.getModel && window.editor.getModel().pages.length >= 5, null, { timeout: 25000 })
        .catch(async (e) => { await p.screenshot({ path: path.join(os.tmpdir(), `iniq-upg-after-${way[0]}.png`) }); console.log('URL', p.url(), 'errors', errors.join(' | ')); throw e; });
      await p.waitForTimeout(2500);
      check(`[${way}] the same password signs in`, true);
      const after = { list: (await api(p, 'api/dashboards.php')).json, dash: (await api(p, `api/dashboards.php?id=${encodeURIComponent(d0.id)}`)).json, lib: (await api(p, 'api/studio_widgets.php')).json,
        ha: (await api(p, 'api/ha_settings.php')).json };
      const pick = (l) => JSON.stringify(l.dashboards.map((x) => [x.id, x.name, x.revision]));
      check(`[${way}] the dashboards (names, revisions) and the default dashboard are kept`, pick(after.list) === pick(before.list) && JSON.stringify(after.list.settings) === JSON.stringify(before.list.settings),
        JSON.stringify({ b: before.list, a: after.list }));
      check(`[${way}] the changed dashboard is exactly as saved`, JSON.stringify(after.dash.dashboard) === JSON.stringify(before.dash.dashboard) && after.dash.dashboard.pages[0].name === 'Upgrade probe page');
      const w0 = before.lib.widgets.find((w) => w.definition.meta.name === 'Upgrade probe widget'), w1 = after.lib.widgets.find((w) => w.id === w0.id);
      check(`[${way}] the Studio widget and the collections are kept`, !!w1 && JSON.stringify(w1.definition) === JSON.stringify(w0.definition)
        && before.lib.collections.every((c) => after.lib.collections.some((x) => x.id === c.id && x.name === c.name)), JSON.stringify({ w1, cols: after.lib.collections }));
      const pic = await p.evaluate(async (ref) => { const r = await fetch(ref, { credentials: 'same-origin' }); return { s: r.status, t: r.headers.get('content-type') }; }, up.json.ref);
      check(`[${way}] the uploaded picture is still served`, pic.s === 200 && /^image\/png/.test(pic.t || ''), JSON.stringify(pic));
      const seen0 = haSeen.length;
      const haTest = await api(p, 'api/ha_settings.php', { action: 'test', url: HAURL });
      check(`[${way}] the Home Assistant connection is kept: same address, token stored (never shown), and a test with the SAVED token is accepted`,
        after.ha.url === before.ha.url && after.ha.configured === before.ha.configured && after.ha.tokenConfigured && !JSON.stringify(after.ha).includes(TOKEN) && haTest.json?.ok
        && haSeen.slice(seen0).length > 0 && haSeen.slice(seen0).every((x) => x.ok), JSON.stringify({ ha: after.ha, test: haTest.json }));

      // the new version's features on the old dashboard, then a save
      await p.evaluate(() => window.editor.setEditing(true)); await p.waitForTimeout(500);
      const feat = await p.evaluate(() => ({ sidebar: !!document.querySelector('[data-k=sidebar]'), more: !!document.querySelector('[data-k=more]') }));
      await p.click('[data-k=sidebar]'); await p.waitForSelector('[data-k=sb-settings-dialog]', { timeout: 8000 });
      const mode = await p.evaluate(() => document.querySelector('[data-k=sb-mode-nav]')?.getAttribute('aria-pressed') || document.querySelector('[data-k=sb-mode-nav]')?.getAttribute('aria-checked'));
      await p.click('[data-k=sb-settings-cancel]'); await p.waitForTimeout(300);
      await p.click('[data-k=more]'); await p.waitForTimeout(300); await p.click('[data-k=ui-light]'); await p.waitForTimeout(400);
      const ui = await p.evaluate(() => document.documentElement.dataset.ui);
      await p.click('[data-k=more]'); await p.waitForTimeout(300); await p.click('[data-k=ui-dark]'); await p.waitForTimeout(300);
      check(`[${way}] ${NEWV} features on the old dashboard: Sidebar settings opens with the traditional navigation chosen; the light editor switches`,
        feat.sidebar && feat.more && mode === 'true' && ui === 'light', JSON.stringify({ feat, mode, ui }));
      const saved = await p.evaluate(async () => { const m = window.editor.getModel(); m.pages[0].name = 'Saved after the update'; window.editor.setModel(m); return await window.editor.save(); });
      const after2 = (await api(p, `api/dashboards.php?id=${encodeURIComponent(d0.id)}`)).json;
      check(`[${way}] saving the old dashboard with ${NEWV} works (a new revision, the change stored)`, after2.revision > after.dash.revision && after2.dashboard.pages[0].name === 'Saved after the update',
        JSON.stringify({ saved, rev: [after.dash.revision, after2.revision], name: after2.dashboard.pages[0].name }));
      check(`[${way}] no page errors`, errors.length === 0, errors.join(' | '));
    } catch (e) {
      check(`[${way}] upgrade test ran`, false, e.stack || e.message);
    } finally { await ctx.close(); S.stop(); }
  }
} finally {
  await browser.close(); ha.close();
}
console.log(failed ? `${failed} check(s) FAILED` : `update ${OLDV} → ${NEWV}: all checks passed`);
process.exit(failed ? 1 : 0);
