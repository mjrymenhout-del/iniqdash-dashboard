/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE EDITOR IN LIGHT COLOURS — the default (More → Editor: Dark / Light / System), through the visible UI of a real server:
//   the generated stylesheet is up to date with assets/css/tokens.css · the choice switches the editor's own interface and is kept
//   after a reload · System follows the operating system · the dashboard on the canvas, its preview surfaces and Widget Studio's widget
//   keep the dashboard's colours · the editor's controls inside Widget Studio's canvas stay readable · Dark is kept · Light restores everything.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { live, liveBrowser, ROOT } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

// 1. The generated file matches the generator's output for the current tokens (nobody edited it by hand, nobody forgot to rebuild).
const GEN = path.join(ROOT, 'components/editor/editor-light.css');
const before = fs.readFileSync(GEN, 'utf8');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'iq-light-'));
try {
  fs.cpSync(path.join(ROOT, 'tools'), path.join(TMP, 'tools'), { recursive: true });
  fs.mkdirSync(path.join(TMP, 'assets/css'), { recursive: true }); fs.mkdirSync(path.join(TMP, 'components/editor'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'assets/css/tokens.css'), path.join(TMP, 'assets/css/tokens.css'));
  execFileSync('node', [path.join(TMP, 'tools/build-editor-light.mjs')], { cwd: TMP, stdio: 'pipe' });
  const fresh = fs.readFileSync(path.join(TMP, 'components/editor/editor-light.css'), 'utf8');
  check('editor-light.css is the generator\'s output for the current assets/css/tokens.css (node tools/build-editor-light.mjs)', fresh === before);
} catch (e) { check('the light stylesheet generator runs', false, e.message); } finally { fs.rmSync(TMP, { recursive: true, force: true }); }
const tokens = [...fs.readFileSync(path.join(ROOT, 'assets/css/tokens.css'), 'utf8').split(':root')[1].split('}')[0].matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]);
const firstRule = before.split('html[data-ui="light"] {')[1].split('}')[0];
check(`every token of the dashboard's default set (${tokens.length}) is defined for the light editor`, tokens.length > 50 && tokens.every((t) => firstRule.includes(`${t}:`)),
  tokens.filter((t) => !firstRule.includes(`${t}:`)).join(' '));
check('editor.html loads the light stylesheet', fs.readFileSync(path.join(ROOT, 'editor.html'), 'utf8').includes('components/editor/editor-light.css'));

let L, B;
try {
  L = await live(); B = await liveBrowser(L, { viewport: { width: 1440, height: 900 } }); const page = B.page;
  const E = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms) => page.waitForTimeout(ms);
  const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; };
  const look = () => E(() => {
    const cs = (el) => getComputedStyle(el), bar = document.querySelector('.ed-bar, .ed-toolbar') || document.querySelector('[data-k=add]').parentElement;
    let barBg = 'rgb(0, 0, 0)'; for (let n = bar; n; n = n.parentElement) { const b = cs(n).backgroundColor; if (!/rgba\(0, 0, 0, 0\)|transparent/.test(b)) { barBg = b; break; } }
    const frame = document.querySelector('.ed-frame');
    return { ui: document.documentElement.dataset.ui, barBg, text: cs(document.querySelector('[data-k=pages]') || document.body).color,
      body: (() => { const p = document.createElement('i'); p.style.color = 'var(--page-bg)'; document.body.append(p); const c = cs(p).color; p.remove(); return c; })(), frameSurface: cs(frame).getPropertyValue('--surface-primary').trim(), frameText: cs(frame).getPropertyValue('--text-primary').trim(),
      frameScheme: cs(frame).colorScheme };
  });
  await E(() => window.editor.setEditing(true)); await wait(400);
  const light = await look();
  check('Light is the default editor appearance (a new browser, nothing chosen)', light.ui === 'light' && lum(light.body) > 0.8 && lum(light.barBg) > 0.8 && lum(light.text) < 0.35, JSON.stringify(light));
  check('…the dashboard on the canvas keeps the dashboard\'s own colours (a dark dashboard stays dark)', light.frameScheme === 'dark' && lum(light.frameSurface.startsWith('#') ? `rgb(${parseInt(light.frameSurface.slice(1, 3), 16)},${parseInt(light.frameSurface.slice(3, 5), 16)},${parseInt(light.frameSurface.slice(5, 7), 16)})` : light.frameSurface) < 0.4,
    JSON.stringify(light));

  await page.click('[data-k=more]'); await wait(300);
  const opts = await E(() => ['ui-dark', 'ui-light', 'ui-system'].map((k) => { const b = document.querySelector(`[data-k=${k}]`); return b && b.offsetParent ? b.getAttribute('aria-pressed') : null; }));
  check('More shows Editor: Dark / Light / System with Light pressed', JSON.stringify(opts) === '["false","true","false"]', JSON.stringify(opts));
  await page.click('[data-k=more]'); await wait(300);

  // Widget Studio: the editor's controls on the empty canvas readable; a widget is drawn in the dashboard's colours.
  await E(() => document.querySelector('[data-k=studio]').click()); await wait(1500);
  const st = await E(() => { const b = document.querySelector('[data-k=wst-empty-pkg], [data-k=wst-empty-manage]'); const s = getComputedStyle(b); return { color: s.color, bg: s.backgroundColor }; });
  check('Widget Studio\'s empty canvas buttons are readable in light (dark text on a light button)', lum(st.color) < 0.35 && lum(st.bg) > 0.75, JSON.stringify(st));
  await page.click('[data-k=wst-new-empty]'); await wait(900);
  const board = await E(() => { const b = document.querySelector('[data-theme-scope]'); return b ? getComputedStyle(b).getPropertyValue('--text-primary').trim() : null; });
  check('the widget on Studio\'s canvas keeps the dashboard\'s colours', board === light.frameText, JSON.stringify({ board, want: light.frameText }));
  await page.keyboard.press('Escape'); await wait(400);
  await E(() => { const d = document.querySelector('dialog.wst[open]'); if (d) d.close(); }); await wait(300);

  await page.click('[data-k=more]'); await wait(300);
  await page.click('[data-k=ui-dark]'); await wait(500);
  const dark = await look();
  check('Dark switches the editor\'s own interface to dark colours', dark.ui === 'dark' && lum(dark.body) < 0.3, JSON.stringify(dark));
  check('the dashboard on the canvas keeps the dashboard\'s colours (same tokens as with the light editor)', light.frameSurface === dark.frameSurface && light.frameText === dark.frameText && dark.frameScheme === 'dark',
    JSON.stringify({ dark, light }));
  const pressed = await E(() => document.querySelector('[data-k=ui-dark]').getAttribute('aria-pressed'));
  check('Dark is shown as chosen', pressed === 'true');

  await page.reload(); await wait(900); await E(() => window.editor.setEditing(true)); await wait(300);
  const kept = await look();
  check('the choice is kept after a reload (this browser)', kept.ui === 'dark' && lum(kept.body) < 0.3, JSON.stringify(kept));

  // System follows the operating system.
  await E(() => localStorage.setItem('iq.editor.ui', 'system'));
  await page.emulateMedia({ colorScheme: 'light' }); await page.reload(); await wait(800);
  const sysL = await E(() => document.documentElement.dataset.ui);
  await page.emulateMedia({ colorScheme: 'dark' }); await wait(400);
  const sysD = await E(() => document.documentElement.dataset.ui);
  check('System follows the operating system (light → light editor, dark → dark editor, live)', sysL === 'light' && sysD === 'dark', JSON.stringify({ sysL, sysD }));

  await E(() => window.editor.setEditing(true)); await wait(300);
  await page.click('[data-k=more]'); await wait(300); await page.click('[data-k=ui-light]'); await wait(400);
  const back = await look();
  check('Light restores the light editor', back.ui === 'light' && back.body === light.body && back.barBg === light.barBg, JSON.stringify({ back, light }));
} catch (e) {
  check('editor light test ran', false, e.stack);
} finally {
  if (B) { if (B.errors.length) check('no page errors', false, B.errors.slice(0, 5).join(' | ')); await B.close(); }
  if (L) await L.close();
}
