/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE ONLINE GALLERY (server/StudioCatalog.php, api/studio_catalog.php, components/studio/catalog.js) against a LOCAL catalog
// (packaging/catalog.mjs output, served by a tiny HTTP server):
//   C1  the address is set (a bad one refused); the gallery lists the designs, none installed; the pictures are proxied (JPEG only)
//   C2  install → in the library; the list says installed, no update
//   C3  a newer version in the catalog → "update" (and the count); updating keeps the widget id (dashboards follow)
//   C4  a ZIP that does not match its checksum, or names another package, is refused — nothing changes
//   C5  Studio: Widgets → "Online gallery" (with the update count) → the card says "Update to …" → a click updates it
//   C6  back to the default address; no page errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'iq-catalog-'));
const SHOTS = process.env.SHOTS || null;
const CAT = path.join(TMP, 'cat');
execFileSync('node', [path.join(ROOT, 'packaging/catalog.mjs'), CAT, '--no-previews', '--only', 'light,clock'], { stdio: 'pipe' });
// a picture for one design (any small JPEG) and a "picture" that is not one
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
fs.writeFileSync(path.join(CAT, 'previews', 'iniqdash.light.jpg'), JPEG);
fs.writeFileSync(path.join(CAT, 'previews', 'iniqdash.clock.jpg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
const idx = () => JSON.parse(fs.readFileSync(path.join(CAT, 'index.json'), 'utf8'));
const writeIdx = (j) => fs.writeFileSync(path.join(CAT, 'index.json'), JSON.stringify(j));
{ const j = idx(); j.packages.forEach((p) => { p.preview = `previews/${p.id}.jpg`; }); writeIdx(j); }
/** the light design again as version v (its own ZIP in the catalog) */
function publishLight(v) {
  const d = path.join(TMP, `light-${v}`); fs.cpSync(path.join(ROOT, 'studio-designs/light'), d, { recursive: true });
  const pj = JSON.parse(fs.readFileSync(path.join(d, 'package.json'), 'utf8')); pj.version = v; fs.writeFileSync(path.join(d, 'package.json'), JSON.stringify(pj));
  execFileSync(path.join(ROOT, 'packaging/design-zip.sh'), [d, path.join(CAT, 'packages')], { stdio: 'pipe' });
  const file = `packages/iniqdash.light-${v}.iniqdash-design.zip`, b = fs.readFileSync(path.join(CAT, file));
  const j = idx(); Object.assign(j.packages.find((p) => p.id === 'iniqdash.light'), { version: v, zip: file, size: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') }); writeIdx(j);
}
const srv = http.createServer((req, res) => {
  const f = path.join(CAT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, ''));
  if (!f.startsWith(CAT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200); res.end(fs.readFileSync(f));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const SRC = `http://127.0.0.1:${srv.address().port}/`;

let L, B;
try {
  L = await live();
  const c = L.client(); await c.login();
  const H = { Origin: L.base, 'X-CSRF-Token': c.csrf, 'Content-Type': 'application/json' };
  const post = async (b) => { const r = await c.send('POST', '/api/studio_catalog.php', { headers: H, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };
  const list = async (refresh = true) => (await c.send('GET', `/api/studio_catalog.php${refresh ? '?refresh=1' : ''}`)).json();
  const lib = async () => (await c.send('GET', '/api/studio_widgets.php')).json();

  // ---- C1
  const bad = await post({ action: 'source', source: 'ftp://example.com/x' });
  const set = await post({ action: 'source', source: SRC });
  const l0 = await list();
  const pic = await c.send('GET', '/api/studio_catalog.php?preview=iniqdash.light'), picBytes = Buffer.from(await pic.arrayBuffer());
  const svg = await c.send('GET', '/api/studio_catalog.php?preview=iniqdash.clock');
  check('C1 the gallery address is set (a bad one refused); both designs listed, none installed; the picture proxied as JPEG, a non-picture refused',
    bad.status === 400 && set.ok && set.custom && l0.ok && l0.packages.length === 2 && l0.packages.every((p) => p.installed === null && !p.update) && l0.updates === 0
      && pic.status === 200 && /image\/jpeg/.test(pic.headers.get('content-type')) && picBytes.equals(JPEG) && svg.status === 404 && !('sha256' in l0.packages[0]),
    JSON.stringify({ bad: bad.status, set, n: l0.packages && l0.packages.length, pic: pic.status, svg: svg.status }));

  // ---- C2
  const i1 = await post({ action: 'install', id: 'iniqdash.light' });
  const l1 = await list(false), lb1 = await lib();
  const wid = i1.widgets && i1.widgets[0] && i1.widgets[0].id;
  check('C2 install: the design is in the library; the gallery says installed, no update; installing again is refused',
    i1.ok && i1.action === 'installed' && lb1.widgets.some((w) => w.id === wid) && l1.packages.find((p) => p.id === 'iniqdash.light').installed === '1.1.0'
      && (await post({ action: 'install', id: 'iniqdash.light' })).error === 'already_installed', JSON.stringify({ i1: i1.action || i1.error }));

  // ---- C3
  publishLight('1.2.0');
  const l2 = await list();
  const e2 = l2.packages.find((p) => p.id === 'iniqdash.light');
  const i2 = await post({ action: 'install', id: 'iniqdash.light' });
  const l3 = await list(false);
  check('C3 a newer version in the gallery → "update" (count 1); updating installs it under the same widget id; then no update',
    e2.update === true && e2.installed === '1.1.0' && e2.version === '1.2.0' && l2.updates === 1 && i2.ok && i2.action === 'updated' && i2.widgets[0].id === wid
      && l3.updates === 0, JSON.stringify({ e2, i2: i2.action || i2.error }));

  // ---- C4
  publishLight('1.3.0');
  { const j = idx(); j.packages.find((p) => p.id === 'iniqdash.light').sha256 = 'f'.repeat(64); writeIdx(j); }
  await list();
  const i3 = await post({ action: 'install', id: 'iniqdash.light' });
  { const j = idx(), lt = j.packages.find((p) => p.id === 'iniqdash.light'), ck = j.packages.find((p) => p.id === 'iniqdash.clock'); Object.assign(ck, { zip: lt.zip, size: lt.size }); publishLight('1.3.0');
    const j2 = idx(), lt2 = j2.packages.find((p) => p.id === 'iniqdash.light'); Object.assign(j2.packages.find((p) => p.id === 'iniqdash.clock'), { zip: lt2.zip, size: lt2.size, sha256: lt2.sha256 }); writeIdx(j2); }
  await list();
  const i4 = await post({ action: 'install', id: 'iniqdash.clock' });
  const lb4 = await lib(), pk = lb4.packages.find((p) => p.id === 'iniqdash.light');
  check('C4 a ZIP that does not match its checksum is refused; a ZIP that is another package is refused; nothing changed (1.2.0 installed, no clock)',
    i3.error === 'checksum' && i4.error === 'invalid' && pk.version === '1.2.0' && !lb4.packages.some((p) => p.id === 'iniqdash.clock'), JSON.stringify({ i3: i3.error, i4: i4.error, v: pk.version }));

  // ---- C5 Studio
  publishLight('1.3.0');                     // a good index again: light 1.3.0 (an update), clock as published
  { const j = idx(); const cl = JSON.parse(execFileSync('node', ['-e', 'process.stdout.write(require("fs").readFileSync(process.argv[1],"utf8"))', path.join(CAT, 'index.json')]).toString()); void cl; j.packages = j.packages.filter((p) => p.id === 'iniqdash.light'); writeIdx(j); }
  execFileSync('node', [path.join(ROOT, 'packaging/catalog.mjs'), path.join(TMP, 'cat2'), '--no-previews', '--only', 'clock'], { stdio: 'pipe' });
  { const j2 = JSON.parse(fs.readFileSync(path.join(TMP, 'cat2', 'index.json'), 'utf8')), ck = j2.packages[0]; fs.cpSync(path.join(TMP, 'cat2', ck.zip), path.join(CAT, ck.zip)); const j = idx(); j.packages.push(ck); writeIdx(j); }
  await list();
  B = await liveBrowser(L, { viewport: { width: 1500, height: 1000 } }); const page = B.page;
  const S = 'dialog.wst[open]';
  page.on('dialog', (d) => d.accept());
  await page.waitForTimeout(800);
  await page.evaluate(() => window.editor.setEditing(true)); await page.waitForTimeout(400);
  await page.click('[data-k=studio]'); await page.waitForSelector(S); await page.waitForTimeout(300);
  await page.click(`${S} [data-k=wst-widget-open]`); await page.waitForSelector(`${S} [data-k=wst-wgallery]`);
  await page.waitForSelector(`${S} [data-k=wst-wg-catalog-updates]`, { timeout: 8000 }).catch(() => {});
  const count = await page.textContent(`${S} [data-k=wst-wg-catalog-updates]`).catch(() => null);
  const libBadge = await page.evaluate(() => [...document.querySelectorAll('dialog.wst[open] [data-k=wst-wgallery] .iqsg__badge--update')].map((b) => b.textContent));
  await page.click(`${S} [data-k=wst-wg-catalog]`); await page.waitForSelector(`${S} [data-k=wst-catalog] [data-k=wst-catcard]`, { timeout: 10000 });
  await page.waitForTimeout(600);
  const cards = await page.evaluate(() => [...document.querySelectorAll('dialog.wst[open] [data-k=wst-catalog] [data-k=wst-catcard]')].map((c) => ({ id: c.dataset.id, state: c.dataset.state, badges: [...c.querySelectorAll('.iqsg__badge')].map((b) => b.textContent) })));
  const img = await page.evaluate(() => { const i = document.querySelector('dialog.wst[open] [data-k=wst-catalog] [data-id="iniqdash.light"] img.iqcat__img'); return i ? i.naturalWidth : -1; });
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'catalog-gallery.png') });
  await page.click(`${S} [data-k=wst-catalog] [data-id="iniqdash.light"]`);
  await page.waitForFunction(() => { const c = document.querySelector('dialog.wst[open] [data-k=wst-catalog] [data-id="iniqdash.light"]'); return c && c.dataset.state === 'installed'; }, null, { timeout: 15000 }).catch(() => {});
  const after = (await lib()).packages.find((p) => p.id === 'iniqdash.light');
  const note = await page.textContent(`${S} [data-k=wst-catalog] .iqsg__ttl p`).catch(() => '');
  await page.click(`${S} [data-k=wst-catalog] [data-id="iniqdash.clock"]`);
  await page.waitForFunction(() => { const c = document.querySelector('dialog.wst[open] [data-k=wst-catalog] [data-id="iniqdash.clock"]'); return c && c.dataset.state === 'installed'; }, null, { timeout: 15000 }).catch(() => {});
  const clock = (await lib()).packages.find((p) => p.id === 'iniqdash.clock');
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'catalog-after.png') });
  check('C5 Studio: Widgets shows "Online gallery" with 1 update and the widget says "Update to 1.3.0"; the gallery card says so; a click updates it, another installs the clock',
    count === '1' && libBadge.includes('Update to 1.3.0') && cards.some((x) => x.id === 'iniqdash.light' && x.state === 'update' && x.badges.includes('Update to 1.3.0'))
      && cards.some((x) => x.id === 'iniqdash.clock' && x.state === 'new') && img > 0 && after.version === '1.3.0' && /updated/.test(note) && clock && clock.version === '1.1.0',
    JSON.stringify({ count, libBadge, cards, img, v: after.version, note, clock: clock && clock.version }));

  // ---- C6
  const reset = await post({ action: 'source', source: null });
  check('C6 back to the default gallery address; no page errors', reset.ok && reset.custom === false && /raw\.githubusercontent\.com/.test(reset.source) && B.errors.length === 0,
    JSON.stringify({ reset, errors: B.errors.slice(0, 3) }));
} finally {
  if (B) await B.close();
  if (L) await L.close();
  srv.close();
  fs.rmSync(TMP, { recursive: true, force: true });
}
