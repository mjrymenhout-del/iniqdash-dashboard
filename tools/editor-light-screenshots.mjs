/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// Screenshots of THE EDITOR IN LIGHT COLOURS (the default; More → Editor) — docs/screenshots/editor-light/*.jpg: the editor with a
// widget selected and its item panel, a widget's configuration dialog, Pages, Sidebar, Popups, Notifications, Dashboard settings, Add
// widget, the More menu, Themes, Smart Discovery finding new devices and its review, and Widget Studio with the example Climate Card design package installed through its
// own "Install design package…" button (canvas, an element's properties, Widget settings, Add element, Layers).
// The real application on a throwaway server with the fictional demo home (tests/lib/live.mjs) — nothing outside the repository is
// touched. Captured at twice the pixel density, written 1440 px wide.   node tools/editor-light-screenshots.mjs   (Python 3 + Pillow)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { live, liveBrowser } from '../tests/lib/live.mjs';
import { designPackage } from '../tests/lib/design.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'docs', 'screenshots', 'editor-light'), TMP = fs.mkdtempSync(path.join(ROOT, '.edlight-'));
fs.mkdirSync(OUT, { recursive: true });
const jpeg = (src, dest) => execFileSync('python3', ['-c', `
from PIL import Image; import sys
im = Image.open(sys.argv[1]).convert('RGB'); im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
im.save(sys.argv[2], quality=88, optimize=True)`, src, dest]);

const L = await live({ configureHa: false }); const c = L.client(); await c.login();
const model = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'demo', 'iniqdash-demo.json'), 'utf8'));
const r = await (await c.post('/api/dashboards.php', { action: 'create', name: 'INIQDASH demo', dashboard: model })).json();
if (!r.ok) throw new Error(JSON.stringify(r));
const ZIP = designPackage(ROOT, TMP).zip;
const B = await liveBrowser(L, { viewport: { width: 1440, height: 900 } });
const ctx = await B.browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'en-GB', timezoneId: 'Europe/Amsterdam',
  extraHTTPHeaders: { 'X-Forwarded-Proto': 'https' } });
await ctx.addCookies(await B.ctx.cookies());
const p = await ctx.newPage(), errs = [], shots = [];
p.on('pageerror', (e) => errs.push(e.message));
const wait = (ms) => p.waitForTimeout(ms);
const shot = async (name) => { const f = path.join(TMP, `${name}.png`); await p.screenshot({ path: f }); jpeg(f, path.join(OUT, `${name}.jpg`)); shots.push(name); };
const esc = async () => { await p.keyboard.press('Escape'); await wait(700); };
const bar = (label) => p.locator('button').filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) }).first().click();
try {
  await p.goto(`${L.base}/editor.html?d=${r.entry.id}`); await p.waitForFunction(() => window.editor, null, { timeout: 25000 });
  // Light is the editor's default: nothing is chosen here (a new browser)
  await p.waitForFunction(() => window.editor && document.documentElement.dataset.ui === 'light', null, { timeout: 25000 }); await wait(2500);
  await p.evaluate(() => window.editor.setEditing(true)); await wait(1500);

  // the editor: a widget selected, its item panel on the right; then its configuration dialog
  await p.click('[data-grid-id="h-climate"]', { position: { x: 40, y: 20 } }); await wait(1200);
  await shot('01-editor-selected');
  await p.click('[data-k=edit-config]'); await wait(2000); await shot('02-configure-dialog'); await esc();
  await p.click('[data-k=deselect]'); await wait(600);
  // the toolbar's dialogs and side panels
  for (const [label, name] of [['Pages', '03-pages'], ['Sidebar', '04-sidebar'], ['Popups', '05-popups'], ['Notifications', '06-notifications']]) {
    await bar(label); await wait(2000); await shot(name); await esc();
  }
  await p.click('[aria-label="Dashboard settings"]'); await wait(1600); await shot('07-dashboard-settings'); await esc();
  await bar('Add'); await wait(2500); await shot('08-add-widget'); await esc();
  await bar('More'); await wait(900); await shot('09-more-menu');
  await p.locator('button').filter({ hasText: /^\s*Themes/ }).first().click(); await wait(2500); await shot('10-themes'); await esc();
  // Smart Discovery (More → Discover new devices…): the simulated home gains new devices; they are found, with a recommended widget and
  // place each, then reviewed before anything changes
  await p.evaluate(() => window.editor.save && window.editor.save()); await wait(1500);   // nothing unsaved: Smart Discovery can apply
  await bar('More'); await wait(700); await p.click('[data-k=discover]'); await p.waitForSelector('[data-k=sd-sim-new]', { timeout: 20000 }); await wait(1200);
  await p.click('[data-k=sd-sim-new]'); await p.waitForSelector('[data-k=sd-card]', { timeout: 30000 }); await wait(1500);
  await shot('16-smart-discovery');
  await p.click('[data-k=sd-next]'); await wait(2500); await shot('17-smart-discovery-review');
  await p.click('[data-k=sd-close]').catch(() => {}); await esc();

  // Widget Studio: the example Climate Card installed through "Install design package…" — it opens on the canvas
  await p.click('[data-k=studio]'); await wait(2500);
  await p.setInputFiles('[data-k=wst-empty-pkg-input]', ZIP);
  await p.waitForFunction(() => /installed/.test(document.querySelector('[data-k=wst-status]')?.textContent || ''), null, { timeout: 15000 }); await wait(1500);
  await shot('11-studio-canvas');
  const big = await p.evaluate(() => { const b = document.querySelector('[data-k=wst-board]'); const t = [...b.querySelectorAll('*')].find((n) => n.children.length === 0 && /21\.5/.test(n.textContent)); const r = t.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await p.mouse.click(big[0], big[1]); await wait(1200); await shot('12-studio-element-properties');
  await p.click('[data-k=wst-settings]'); await wait(1500); await shot('13-studio-widget-settings'); await esc();
  await p.click('[data-k=wst-add-open]'); await wait(1500); await shot('14-studio-add-element'); await esc();
  await p.click('[data-k=wst-layers-open]'); await wait(1200); await shot('15-studio-layers');
  console.log(`${shots.length} screenshots in ${path.relative(ROOT, OUT)}; page errors: ${errs.length ? errs.slice(0, 3).join(' | ') : 'none'}`);
  if (errs.length) process.exitCode = 1;
} finally {
  await ctx.close(); await B.close(); await L.close(); fs.rmSync(TMP, { recursive: true, force: true });
}
