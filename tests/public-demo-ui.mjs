/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE HOSTED PUBLIC DEMO in a REAL browser (Chromium), as visitors use it — two independent browser contexts (two visitors):
//   A  isolation: visitor A edits the Home dashboard (a widget deleted, the theme), builds a Widget Studio design, switches a simulated
//      device → visitor B (another browser) sees the untouched demo
//   B  persistence: A reloads, changes pages, opens and closes Widget Studio: everything is still there and the countdown continues
//   C  the five-minute warning (short server times here): Extend keeps the work, the countdown jumps, the maximum is explained
//   D  Reset demo (confirmation): the original demo again; B unchanged; a tab of the old demo can no longer write ("earlier demo")
//   E  expiry: the "Your INIQDASH demo session has ended" screen; Start a new demo
//   + the controls on a phone, no page errors. Screenshots: SHOTS=<folder> (the documentation's: docs/hosted-demo/)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { live, ROOT } from './lib/live.mjs';
import { check, playwright } from './lib/harness.mjs';

const SHOTS = process.env.SHOTS || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const template = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/demo/iniq.json'), 'utf8'));
const homeCount = template.pages.find((p) => p.id === 'home').items.length;
const shot = async (p, name) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  const png = path.join(SHOTS, `${name}.png`);
  await p.screenshot({ path: png });
  try { execFileSync('python3', ['-c', 'from PIL import Image;import sys;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2],quality=84,optimize=True)', png, png.replace(/\.png$/, '.jpg')]); fs.rmSync(png); } catch (e) { /* keep the png */ }
};

let L, br;
const errors = [];
async function visitor(Lx, { phone = false } = {}) {
  const ctx = await br.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
    locale: 'en-GB', timezoneId: 'Europe/Amsterdam', extraHTTPHeaders: { 'X-Forwarded-Proto': 'https' } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const t0 = Date.now();
  await page.goto(`${Lx.base}/`);
  await page.waitForFunction(() => window.editor && window.editor.getModel && document.querySelector('[data-k=demo-pill]'), null, { timeout: 30000 });
  // a new demo opens with the guided tour's welcome (tests/public-demo-tour.mjs): this visitor chooses "Explore on my own"
  const wel = await page.waitForSelector('[data-k=tour-skip]', { timeout: 8000 }).catch(() => null);
  const ms = Date.now() - t0;
  if (wel) { await wel.click(); await page.waitForTimeout(600); } else await page.waitForTimeout(1500);
  return { ctx, page, ms, E: (fn, a) => page.evaluate(fn, a) };
}
const remaining = (v) => v.E(() => { const t = document.querySelector('[data-k=demo-time]').textContent.split(':').map(Number); return t.length === 3 ? t[0] * 3600 + t[1] * 60 + t[2] : t[0] * 60 + t[1]; });

try {
  L = await live({ publicDemo: {} });
  br = await playwright().chromium.launch();

  /* ---------------------------------------------------------------- A · two visitors */
  const A = await visitor(L);
  const B = await visitor(L);
  const a0 = await A.E(() => ({ pages: window.editor.getModel().pages.map((p) => p.id), home: window.editor.getModel().pages[0].items.length, sim: document.querySelector('[data-k=sim-badge], .ed-sim-badge') !== null }));
  check(`a visitor lands straight on the official Home dashboard (no login, no wizard) in ${A.ms} ms — pages Home … Security and the Showcase, marked as a simulated home`,
    JSON.stringify(a0.pages) === JSON.stringify(['home', 'lights', 'climate', 'rooms', 'meters', 'security', 'security-alerts', 'showcase']) && a0.home === homeCount && A.ms < 15000, JSON.stringify(a0));
  const t1 = await remaining(A);
  check('the demo control shows the time left (about 60:00)', t1 > 3540 && t1 <= 3600, String(t1));
  await shot(A.page, 'desktop-home');

  // A: a simulated device (a switch on the Home page, through the interface)
  const dev = await A.E(async () => {
    const sw = [...document.querySelectorAll('[data-grid-id^="home-dev-"] .iq-orb__r')].find((x) => x.offsetParent && !x.disabled);
    if (!sw) return null;
    const item = sw.closest('[data-grid-id]'); const it = window.editor.getModel().pages[0].items.find((i) => i.id === item.dataset.gridId);
    return { id: item.dataset.gridId, entity: it && it.config && it.config.entity, before: sw.closest('.iq-orb').dataset.on };
  });
  if (dev) { await A.page.click(`[data-grid-id="${dev.id}"] .iq-orb__r`); await A.page.waitForTimeout(1500); }
  const devAfter = dev ? await A.E((id) => document.querySelector(`[data-grid-id="${id}"] .iq-orb`).dataset.on, dev.id) : null;
  // A: the editor — a widget deleted, the theme's accent changed, saved (the editor's own save)
  await A.E(() => window.editor.setEditing(true)); await A.page.waitForTimeout(800);
  const removedId = await A.E(async () => {
    const m = window.editor.getModel(); const gone = m.pages[0].items.shift().id;
    m.app.theme = { ...(m.app.theme || {}), tokens: { ...((m.app.theme || {}).tokens || {}), accent: '#00c878' } };
    const r = window.editor.setModel(m); if (!r.ok) return `invalid: ${r.errors[0]}`;
    return (await window.editor.save()) ? gone : 'not saved';
  });
  // A: Widget Studio — a new design from the toolbox, named and saved
  const S = 'dialog.wst[open]';
  await A.page.click('[data-k=studio]'); await A.page.waitForSelector(S); await A.page.waitForTimeout(500);
  const pkgUi = await A.E(() => [...document.querySelectorAll('[data-k=wst-empty-pkg], [data-k=wst-wg-install], [data-k=wst-pkg-install], [data-k=wm-pkg-install]')].length);
  check('Widget Studio in the demo offers no "Install design package" (the server refuses installs there)', pkgUi === 0, String(pkgUi));
  // (the visitor already has the Showcase's widgets: Studio opens one of them — a new design starts from the toolbar's Create blank widget)
  await A.page.click(`${S} [data-k=wst-new-empty]:visible, ${S} [data-k=wst-new]:visible`); await A.page.waitForTimeout(400);
  await A.page.click(`${S} [data-k=wst-add-open]`).then(() => A.page.click(`${S} [data-k=wst-add][data-type=shape]`)); await A.page.waitForTimeout(400);
  await A.page.fill(`${S} [data-k=wst-name]`, 'My demo design');
  await A.page.click(`${S} [data-k=wst-save]`); await A.page.waitForTimeout(1500);
  await shot(A.page, 'desktop-widget-studio');
  const studioA = await A.E(async () => (await (await fetch('api/studio_widgets.php', { credentials: 'same-origin' })).json()).widgets.map((w) => w.definition.meta.name));
  await A.page.keyboard.press('Escape'); await A.page.waitForTimeout(600);
  check('A edits through the real interface: a device switched, a widget deleted and the theme changed (saved), a Widget Studio design saved',
    typeof removedId === 'string' && removedId.length > 2 && !/^(invalid|not saved)/.test(removedId) && studioA.includes('My demo design') && (!dev || devAfter !== dev.before),
    JSON.stringify({ removedId, studioA, dev, devAfter }));

  const b1 = await B.E(async () => ({ home: window.editor.getModel().pages[0].items.length, accent: ((window.editor.getModel().app.theme || {}).tokens || {}).accent || null,
    studio: (await (await fetch('api/studio_widgets.php', { credentials: 'same-origin' })).json()).widgets.length }));
  await B.page.reload(); await B.page.waitForFunction(() => window.editor && window.editor.getModel, null, { timeout: 20000 }); await B.page.waitForTimeout(1000);
  const b2 = await B.E((rid) => ({ home: window.editor.getModel().pages[0].items.length, has: window.editor.getModel().pages[0].items.some((i) => i.id === rid) }), removedId);
  const bDev = dev ? await B.E((id) => { const s = document.querySelector(`[data-grid-id="${id}"] .iq-orb`); return s && s.dataset.on; }, dev.id) : null;
  check('A · ISOLATION in the browser: visitor B still sees the original demo — the widget A deleted is there, the original theme, no Widget Studio design of A, the device as it was',
    b1.home === homeCount && b2.home === homeCount && b2.has && b1.accent !== '#00c878' && b1.studio === 7 && (!dev || bDev === dev.before), JSON.stringify({ b1, b2, bDev }));

  /* ---------------------------------------------------------------- B · persistence */
  const before = await remaining(A);
  await A.page.reload(); await A.page.waitForFunction(() => window.editor && window.editor.getModel && document.querySelector('[data-k=demo-time]'), null, { timeout: 20000 }); await A.page.waitForTimeout(1200);
  const afterReload = await remaining(A);
  const a2 = await A.E((rid) => ({ home: window.editor.getModel().pages[0].items.length, gone: !window.editor.getModel().pages[0].items.some((i) => i.id === rid),
    accent: ((window.editor.getModel().app.theme || {}).tokens || {}).accent }), removedId);
  await A.E(() => window.editor.go('meters')); await A.page.waitForTimeout(800);
  await A.E(() => window.editor.go('lights')); await A.page.waitForTimeout(800);
  await A.E(() => window.editor.setEditing(true)); await A.page.waitForTimeout(500);
  await A.page.click('[data-k=studio]'); await A.page.waitForSelector(S); await A.page.waitForTimeout(800);
  // the control is brought above Studio in the browser's top layer (raised after Studio opened) — visible; while Studio (a modal) is open the
  // browser keeps it inert, and it is clickable again when Studio closes
  const pillInStudio = await A.E(() => { const c = document.querySelector('[data-k=demo-controls]'); return c.matches(':popover-open') && Number(c.dataset.raised) > 0 && getComputedStyle(c).visibility === 'visible'; });
  await A.page.keyboard.press('Escape'); await A.page.waitForTimeout(500);
  const afterNav = await remaining(A);
  check('B · PERSISTENCE: after a reload, other pages and Widget Studio, A\'s work is all there (widget deleted, theme) and the countdown simply continues',
    a2.home === homeCount - 1 && a2.gone && a2.accent === '#00c878' && afterReload <= before && afterReload >= before - 15 && afterNav <= afterReload && afterNav >= afterReload - 20,
    JSON.stringify({ a2, before, afterReload, afterNav }));
  check('…the demo control (with the time) stays visible above Widget Studio', pillInStudio);

  // the demo menu
  await A.page.click('[data-k=demo-pill]'); await A.page.waitForTimeout(300);
  const menu = await A.E(() => ({ open: !document.querySelector('[data-k=demo-menu]').hidden, items: [...document.querySelectorAll('[data-k=demo-menu] .iq-demo__item')].map((x) => x.textContent),
    dl: document.querySelector('[data-k=demo-download]').getAttribute('href'), gh: document.querySelector('[data-k=demo-github]').getAttribute('href') }));
  await shot(A.page, 'desktop-demo-menu');
  check('the demo menu: time remaining, Extend by 60 minutes, Reset demo, Quick tour, Try Smart Discovery, Download INIQDASH, GitHub', menu.open && JSON.stringify(menu.items) === JSON.stringify(['Extend by 60 minutes', 'Reset demo…', 'Quick tour', 'Try Smart Discovery', 'Download INIQDASH', 'INIQDASH on GitHub'])
    && menu.dl === 'go/download' && menu.gh === 'go/github', JSON.stringify(menu));
  await A.page.keyboard.press('Escape');

  /* ---------------------------------------------------------------- D · reset (and a tab of the old demo) */
  const oldTab = await A.ctx.newPage(); oldTab.on('pageerror', (e) => errors.push(e.message));
  await oldTab.goto(`${L.base}/`); await oldTab.waitForFunction(() => window.editor && document.querySelector('[data-k=demo-pill]'), null, { timeout: 20000 }); await oldTab.waitForTimeout(800);
  await A.page.click('[data-k=demo-pill]'); await A.page.click('[data-k=demo-reset]'); await A.page.waitForSelector('dialog[data-k=demo-reset-dlg][open]');
  await shot(A.page, 'desktop-reset-confirm');
  const confirmText = await A.E(() => document.querySelector('dialog[data-k=demo-reset-dlg]').textContent);
  await Promise.all([A.page.waitForNavigation({ timeout: 20000 }), A.page.click('[data-k=demo-reset-confirm]')]);
  await A.page.waitForFunction(() => window.editor && window.editor.getModel && document.querySelector('[data-k=demo-pill]'), null, { timeout: 20000 }); await A.page.waitForTimeout(1200);
  const a3 = await A.E(async () => ({ home: window.editor.getModel().pages[0].items.length, accent: ((window.editor.getModel().app.theme || {}).tokens || {}).accent || null,
    studio: (await (await fetch('api/studio_widgets.php', { credentials: 'same-origin' })).json()).widgets.length }));
  const tReset = await remaining(A);
  check('D · RESET (after "Reset your demo?" — Cancel / Reset demo): the original demo returns (all widgets, original theme, no Widget Studio design) with a fresh 60 minutes',
    /All changes you have made to this demo will be permanently deleted/.test(confirmText) && a3.home === homeCount && a3.accent !== '#00c878' && a3.studio === 7 && tReset > 3540, JSON.stringify({ a3, tReset }));
  const b3 = await B.E(() => window.editor.getModel().pages[0].items.length);
  check('D · …visitor B\'s demo is not affected', b3 === homeCount);
  // the old tab tries to save
  await oldTab.evaluate(async () => { await window.editor.setEditing(true); const m = window.editor.getModel(); m.pages[0].items.pop(); window.editor.setModel(m); await window.editor.save(); });
  await oldTab.waitForTimeout(1200);
  const stale = await oldTab.evaluate(() => ({ shown: !!document.querySelector('[data-k=demo-stale]'), text: (document.querySelector('[data-k=demo-stale]') || {}).textContent || '' }));
  const a4 = await A.E(() => window.editor.getModel().pages[0].items.length);
  check('D · a tab still showing the OLD demo cannot save into the new one: it says it belongs to an earlier demo (Open my current demo)', stale.shown && /earlier demo/.test(stale.text) && a4 === homeCount, JSON.stringify(stale));
  await oldTab.close();
  await A.ctx.close(); await B.ctx.close();
  await L.close(); L = null;

  /* ---------------------------------------------------------------- C · warning and extension · E · expiry (short server times) */
  L = await live({ publicDemo: { initial_seconds: 308, warning_seconds: 300, extend_seconds: 3600, max_seconds: 7200 } });   // the real 5-minute warning and 60-minute extension
  const W = await visitor(L);
  const w0 = await W.E(() => window.editor.getModel().pages[0].items.length);
  await W.page.waitForSelector('dialog[data-k=demo-warning][open]', { timeout: 20000 });
  const warn = await W.E(() => { const d = document.querySelector('dialog[data-k=demo-warning]'); return { text: d.textContent, ext: !!d.querySelector('[data-k=demo-warn-extend]'), cont: !!d.querySelector('[data-k=demo-warn-continue]') }; });
  await shot(W.page, 'desktop-expiry-warning');
  check('C · WARNING: "Your demo session is about to expire" with the real time left, what will be deleted, and Extend / Continue',
    /about to expire/.test(warn.text) && /less than 5 minutes remaining \(0[45]:\d\d\)/.test(warn.text) && /will be deleted/.test(warn.text) && warn.ext && warn.cont, warn.text);
  const tw = await remaining(W);
  await W.page.click('[data-k=demo-warn-extend]'); await W.page.waitForTimeout(1200);
  const tx = await remaining(W);
  const w1 = await W.E(() => ({ items: window.editor.getModel().pages[0].items.length, open: !!document.querySelector('dialog[data-k=demo-warning][open]') }));
  const srv = await W.E(async () => (await (await fetch('api/demo.php', { credentials: 'same-origin' })).json()).demo);
  check('C · EXTEND: the warning closes, the countdown jumps by 60 minutes (the server\'s new end time), and the dashboard is unchanged',
    !w1.open && tx >= tw + 3590 && w1.items === w0 && Math.abs(srv.expires - srv.now - tx) <= 2, JSON.stringify({ tw, tx, w1, srv }));
  await W.page.waitForTimeout(1500);
  check('C · …"Continue" is not forced on again for the same end time (no repeated interruptions)', !(await W.E(() => !!document.querySelector('dialog[data-k=demo-warning][open]'))));
  // extend until the maximum: the menu explains it
  await W.E(async () => { for (let i = 0; i < 3; i++) await fetch('api/demo.php', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': document.querySelector('meta[name="iniqdash-csrf"]').content }, body: '{"action":"extend"}' }); });
  await W.page.waitForTimeout(500);
  await W.page.click('[data-k=demo-pill]'); await W.page.waitForTimeout(300);
  const mx = await W.E(() => ({ disabled: document.querySelector('[data-k=demo-extend]').disabled, note: document.querySelector('[data-k=demo-max-note]').hidden ? '' : document.querySelector('[data-k=demo-max-note]').textContent }));
  check('C · at the maximum lifetime, Extend is disabled and the menu says why ("maximum time of …")', mx.disabled && /maximum time of 2 hours/.test(mx.note), JSON.stringify(mx));
  await W.page.keyboard.press('Escape');
  await W.ctx.close();
  await L.close(); L = null;

  L = await live({ publicDemo: { initial_seconds: 12, warning_seconds: 5, extend_seconds: 30, max_seconds: 100 } });
  const X = await visitor(L);
  await X.page.waitForSelector('[data-k=demo-ended]', { timeout: 30000 });
  const ended = await X.E(() => ({ text: document.querySelector('[data-k=demo-ended]').textContent, links: [...document.querySelectorAll('[data-k=demo-ended] a')].map((a) => a.getAttribute('href')) }));
  await shot(X.page, 'desktop-ended');
  check('E · EXPIRY in the browser: "Your INIQDASH demo session has ended" with Start a new demo, Download INIQDASH and Visit GitHub',
    /session has ended/.test(ended.text) && /Thank you for exploring INIQDASH/.test(ended.text) && JSON.stringify(ended.links) === JSON.stringify(['./?start=1', 'go/download', 'go/github']), JSON.stringify(ended));
  const write = await X.E(async () => (await fetch('api/dashboards.php', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': document.querySelector('meta[name="iniqdash-csrf"]').content }, body: '{"action":"create","name":"late"}' })).status);
  check('E · …the ended demo\'s page can no longer write (401)', write === 401, String(write));
  await X.page.reload(); await X.page.waitForTimeout(800);
  const reloaded = await X.page.content();
  check('E · …a refresh shows the server\'s "ended" page — the demo is not silently replaced', /data-kind="ended"/.test(reloaded));
  await Promise.all([X.page.waitForNavigation(), X.page.click('[data-k=demo-start]')]);
  await X.page.waitForFunction(() => window.editor && window.editor.getModel && document.querySelector('[data-k=demo-pill]'), null, { timeout: 20000 });
  const xNew = await X.E(() => window.editor.getModel().pages[0].items.length);
  check('E · "Start a new demo" opens a fresh demo', xNew === homeCount);
  await X.ctx.close();
  await L.close(); L = null;

  /* ---------------------------------------------------------------- phone */
  L = await live({ publicDemo: { initial_seconds: 330, warning_seconds: 300 } });
  const P = await visitor(L, { phone: true });
  await shot(P.page, 'mobile-home');
  const pill = await P.E(() => { const r = document.querySelector('[data-k=demo-pill]').getBoundingClientRect(); const dock = document.querySelector('.ed-dock, [data-k=dock], nav'); const d = dock ? dock.getBoundingClientRect() : null;
    return { x: r.x, y: r.y, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight, overlapsDock: d ? !(r.bottom <= d.top || r.top >= d.bottom || r.right <= d.left || r.left >= d.right) : false }; });
  check('PHONE: the demo control is small, fully on screen and does not cover the navigation dock', pill.x >= 8 && pill.x + pill.w <= pill.vw && pill.y + pill.h <= pill.vh - 60 && pill.h <= 40 && !pill.overlapsDock, JSON.stringify(pill));
  await P.page.waitForSelector('dialog[data-k=demo-warning][open]', { timeout: 40000 });
  await shot(P.page, 'mobile-expiry-warning');
  const pw = await P.E(() => { const d = document.querySelector('dialog[data-k=demo-warning]').getBoundingClientRect(); return { l: d.left, r: d.right, vw: innerWidth }; });
  check('PHONE: the warning fits the screen', pw.l >= 0 && pw.r <= pw.vw, JSON.stringify(pw));
  await P.page.click('[data-k=demo-warn-continue]'); await P.page.waitForTimeout(300);
  await P.page.click('[data-k=demo-pill]'); await P.page.waitForTimeout(300);
  await shot(P.page, 'mobile-demo-menu');
  const pm = await P.E(() => { const m = document.querySelector('[data-k=demo-menu]').getBoundingClientRect(); return { l: m.left, r: m.right, t: m.top, vw: innerWidth }; });
  check('PHONE: the demo menu fits the screen', pm.l >= 0 && pm.r <= pm.vw && pm.t >= 0, JSON.stringify(pm));
  await P.ctx.close();

  check('no page errors in any visitor\'s browser', errors.length === 0, errors.join(' | '));
} catch (e) {
  check('public demo UI test ran', false, e.stack || e.message);
} finally {
  if (br) await br.close();
  if (L) await L.close();
}
console.log('finished');
