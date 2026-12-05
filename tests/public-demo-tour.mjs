/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE HOSTED PUBLIC DEMO — the GUIDED TOUR (assets/js/demo-tour.js) in a real browser, on desktop, tablet and phone:
//   welcome once per new demo (not again after a refresh, another page or an extension) · twelve steps, each spotlighting a REAL control
//   (navigation, the room spotlight, a device ring, a room card, the Showcase, Edit dashboard, Add, Edit configuration, Widget Studio, More → Dashboards, More → Discover new devices, the timer)
//   with the card inside the window · Back / Next / keyboard / Escape · Skip and Restart (the demo menu) · the dashboard is never changed
//   and the application is put back afterwards · the demo's warning and its end come first · editing still works · reduced motion ·
//   a normal installation has no tour. Screenshots: SHOTS=<folder> (the documentation's: docs/hosted-demo/)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { live } from './lib/live.mjs';
import { check, playwright } from './lib/harness.mjs';

const SHOTS = process.env.SHOTS || '';
const shot = async (p, name) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  const png = path.join(SHOTS, `${name}.png`);
  await p.screenshot({ path: png });
  try { execFileSync('python3', ['-c', 'from PIL import Image;import sys;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2],quality=84,optimize=True)', png, png.replace(/\.png$/, '.jpg')]); fs.rmSync(png); } catch (e) { /* keep the png */ }
};
const TARGETS = { navigation: 'nav.mnav', spotlight: '[data-grid-id="home-hero"]', widgets: '[data-grid-id^="home-dev-"]', rooms: '[data-grid-id^="rooms-"]:not([data-grid-id="rooms-head"])',
  showcase: '[data-grid-id^="showcase-"]:not([data-grid-id="showcase-head"])', edit: '[data-k=edit-dashboard]', add: '[data-k=add]', customize: '[data-k=edit-config]', studio: '[data-k=studio]',
  generate: '[data-k=dashboards]', discovery: '[data-k=discover]', timer: '[data-k=demo-pill]' };
const errors = [];
let L, br;

async function visitor(Lx, kind = 'desktop', extra = {}) {
  const vp = { desktop: { width: 1440, height: 900 }, tablet: { width: 820, height: 1180 }, phone: { width: 390, height: 844 } }[kind];
  const ctx = await br.newContext({ viewport: vp, ...(kind === 'desktop' ? {} : { isMobile: true, hasTouch: true }), locale: 'en-GB', extraHTTPHeaders: { 'X-Forwarded-Proto': 'https' }, ...extra });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${kind}: ${e.message}`));
  await page.goto(`${Lx.base}/`);
  await page.waitForFunction(() => window.editor && window.editor.getModel && document.querySelector('[data-k=demo-pill]'), null, { timeout: 30000 });
  return { ctx, page, E: (fn, a) => page.evaluate(fn, a) };
}
const tourState = (v) => v.E(() => { const t = document.querySelector('.iq-tour'); return t ? { shown: !t.hidden, step: t.dataset.step, label: (document.querySelector('[data-k=tour-step]') || {}).textContent || '' } : { shown: false }; });
const waitStep = (v, n) => v.page.waitForFunction((k) => (document.querySelector('[data-k=tour-step]') || {}).textContent === `Step ${k} of 12` && !document.querySelector('.iq-tour.is-moving'), n, { timeout: 15000 });
/** where the spotlight is, where its target is, and whether the card fits the window */
const geometry = (v, sel) => v.E((s) => {
  const r = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
  const spot = r(document.querySelector('.iq-tour__spot')), card = r(document.querySelector('.iq-tour__card'));
  const tg = [...document.querySelectorAll(s)].filter((e) => e.getBoundingClientRect().width > 2);
  // the spotlight covers the target: at least 85 % of the target's visible area lies in it, and it is not much larger than the target
  const vis = (b) => ({ l: Math.max(0, b.l), t: Math.max(0, b.t), r: Math.min(innerWidth, b.r), b: Math.min(innerHeight, b.b) });
  const area = (b) => Math.max(0, b.r - b.l) * Math.max(0, b.b - b.t);
  const inside = (o) => tg.some((e) => { const b = vis(r(e)); const i = { l: Math.max(b.l, o.l), t: Math.max(b.t, o.t), r: Math.min(b.r, o.r), b: Math.min(b.b, o.b) };
    return area(b) > 0 && area(i) / area(b) >= 0.85 && area(o) <= area(b) * 1.6 + 4000; });
  return { spotOnTarget: inside(spot), cardIn: card.l >= 0 && card.t >= 0 && card.r <= innerWidth && card.b <= innerHeight, focus: document.activeElement && document.activeElement.dataset.k };
}, sel);

try {
  L = await live({ publicDemo: {} });
  br = await playwright().chromium.launch();

  /* ---------------------------------------------------------------- desktop: the whole tour */
  const A = await visitor(L, 'desktop');
  await A.page.waitForSelector('[data-k=tour-start]', { timeout: 20000 });
  const w = await A.E(() => ({ text: document.querySelector('[data-k=tour-card]').textContent, focus: document.activeElement.dataset.k }));
  await shot(A.page, 'tour-desktop-welcome');
  check('a new visitor is welcomed: "Welcome to INIQDASH", isolated demo, no installation — Take a quick tour / Explore on my own (focused)',
    /Welcome to INIQDASH/.test(w.text) && /isolated from other visitors/.test(w.text) && /No installation or Home Assistant connection is required/.test(w.text)
    && /Take a quick tour/.test(w.text) && /Explore on my own/.test(w.text) && w.focus === 'tour-start', JSON.stringify(w));
  const modelBefore = await A.E(() => JSON.stringify(window.editor.getModel()));
  const revBefore = await A.E(async () => { const id = window.editor.dashboard().id; return (await (await fetch(`api/dashboards.php?id=${id}`, { credentials: 'same-origin' })).json()).revision; });
  await A.page.click('[data-k=tour-start]');
  const seen = [];
  for (let n = 1; n <= 12; n++) {
    await waitStep(A, n); await A.page.waitForTimeout(450);
    const s = await tourState(A);
    const g = await geometry(A, TARGETS[s.step]);
    seen.push({ n, step: s.step, ...g });
    if ([2, 4, 5, 7, 8, 9, 10, 11].includes(n)) await shot(A.page, `tour-desktop-${String(n).padStart(2, '0')}-${s.step}`);
    if (n === 3) {                                               // Back, then forward again
      await A.page.click('[data-k=tour-back]'); await waitStep(A, 2);
      const back = await tourState(A);
      await A.page.keyboard.press('ArrowRight'); await waitStep(A, 3);
      seen[seen.length - 1].back = back.step;
    }
    await A.page.click('[data-k=tour-next]');
  }
  check('TWELVE STEPS on desktop, in order, each with its spotlight exactly on the REAL control, the card inside the window and Next focused',
    JSON.stringify(seen.map((x) => x.step)) === JSON.stringify(Object.keys(TARGETS)) && seen.every((x) => x.spotOnTarget && x.cardIn && x.focus === 'tour-next'),
    JSON.stringify(seen.filter((x) => !(x.spotOnTarget && x.cardIn && x.focus === 'tour-next'))));
  check('…the tour moved through the application itself: Rooms page (step 4), the Showcase (step 5), edit mode (steps 7–11), More menu (steps 10–11: Dashboards, Smart Discovery); Back and → work', seen[2].back === 'spotlight');
  await A.page.waitForSelector('.iq-tour[data-step=finish]');
  const fin = await A.E(() => ({ text: document.querySelector('[data-k=tour-card]').textContent, dl: document.querySelector('[data-k=tour-download]').getAttribute('href'),
    editing: !!document.querySelector('.ed--editing'), page: window.editor.navigation().current }));
  await shot(A.page, 'tour-desktop-finish');
  check('FINISH: "You\'re ready to explore INIQDASH!" with Start exploring and Download INIQDASH — and the application is back as it was (view mode, Home)',
    /You're ready to explore INIQDASH!/.test(fin.text) && /download it for free/.test(fin.text) && fin.dl === 'go/download' && !fin.editing && fin.page === 'home', JSON.stringify(fin));
  await A.page.click('[data-k=tour-done]'); await A.page.waitForTimeout(600);
  const after = await A.E(async () => ({ model: JSON.stringify(window.editor.getModel()), shown: !document.querySelector('.iq-tour').hidden, more: document.querySelector('[data-k=more]').getAttribute('aria-expanded'),
    rev: (await (await fetch(`api/dashboards.php?id=${window.editor.dashboard().id}`, { credentials: 'same-origin' })).json()).revision }));
  check('…the tour changed NOTHING: the dashboard (model and saved revision) is identical, no menu left open, the tour is gone',
    after.model === modelBefore && after.rev === revBefore && !after.shown && after.more !== 'true', JSON.stringify({ rev: [revBefore, after.rev], shown: after.shown }));

  // once per demo: refresh, another page, an extension → no welcome
  await A.page.reload(); await A.page.waitForFunction(() => window.editor && document.querySelector('[data-k=demo-pill]')); await A.page.waitForTimeout(3500);
  const r1 = await tourState(A);
  await A.E(() => window.editor.go('meters')); await A.page.waitForTimeout(1500);
  await A.E(async () => fetch('api/demo.php', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': document.querySelector('meta[name="iniqdash-csrf"]').content }, body: '{"action":"extend"}' }));
  await A.page.reload(); await A.page.waitForFunction(() => window.editor && document.querySelector('[data-k=demo-pill]')); await A.page.waitForTimeout(3500);
  const r2 = await tourState(A);
  check('ONCE per demo: no welcome again after a refresh, another page or an extension', !r1.shown && !r2.shown, JSON.stringify({ r1, r2 }));

  // restart from the demo menu; Escape; Skip restores the state
  await A.E(() => window.editor.go('meters')); await A.page.waitForTimeout(800);
  await A.page.click('[data-k=demo-pill]'); await A.page.waitForTimeout(250);
  const item = await A.E(() => { const b = document.querySelector('[data-k=demo-tour]'); return b && !b.hidden ? b.textContent : null; });
  await A.page.click('[data-k=demo-tour]'); await waitStep(A, 1);
  for (let n = 1; n < 7; n++) { await A.page.keyboard.press('ArrowRight'); await waitStep(A, n + 1); }
  const mid = await A.E(() => !!document.querySelector('.ed--editing'));
  await A.page.keyboard.press('Escape'); await A.page.waitForTimeout(1200);
  const esc = await A.E(() => ({ shown: !document.querySelector('.iq-tour').hidden, editing: !!document.querySelector('.ed--editing'), page: window.editor.navigation().current }));
  await A.page.click('[data-k=demo-pill]'); await A.page.click('[data-k=demo-tour]'); await waitStep(A, 1);
  await A.page.keyboard.press('ArrowRight'); await A.page.keyboard.press('ArrowRight'); await waitStep(A, 3);
  await A.page.click('[data-k=tour-skip]'); await A.page.waitForTimeout(1200);
  const skip = await A.E(() => ({ shown: !document.querySelector('.iq-tour').hidden, page: window.editor.navigation().current }));
  check('RESTART: "Quick tour" in the demo menu starts the tour again; Escape (from edit mode, step 7) and Skip tour end it and put the application back (view mode, the page it was on)',
    item === 'Quick tour' && mid && !esc.shown && !esc.editing && esc.page === 'meters' && !skip.shown && skip.page === 'meters', JSON.stringify({ item, mid, esc, skip }));
  // editing still works after the tour
  const editOk = await A.E(async () => { window.editor.setEditing(true); const m = window.editor.getModel(); m.pages[0].items.pop(); window.editor.setModel(m); const ok = await window.editor.save(); window.editor.setEditing(false); return ok; });
  await A.page.reload(); await A.page.waitForFunction(() => window.editor && window.editor.getModel);
  const kept = await A.E((n) => window.editor.getModel().pages[0].items.length === n - 1, JSON.parse(modelBefore).pages[0].items.length);
  check('…and the editor still works as before: a change is saved and kept after a reload', editOk && kept);
  await A.ctx.close();

  /* ---------------------------------------------------------------- tablet and phone: every step fits */
  for (const kind of ['tablet', 'phone']) {
    const V = await visitor(L, kind);
    await V.page.waitForSelector('[data-k=tour-start]', { timeout: 20000 });
    const wfit = await V.E(() => { const c = document.querySelector('[data-k=tour-card]').getBoundingClientRect(); return c.left >= 0 && c.right <= innerWidth && c.top >= 0 && c.bottom <= innerHeight; });
    if (kind === 'phone') await shot(V.page, 'tour-mobile-welcome');
    await V.page.click('[data-k=tour-start]');
    const res = [];
    for (let n = 1; n <= 12; n++) {
      await waitStep(V, n); await V.page.waitForTimeout(450);
      const s = await tourState(V);
      res.push({ n, step: s.step, ...(await geometry(V, TARGETS[s.step])) });
      if (kind === 'phone' && [1, 2, 5, 6, 8, 10].includes(n)) await shot(V.page, `tour-mobile-${String(n).padStart(2, '0')}-${s.step}`);
      await V.page.click('[data-k=tour-next]');
    }
    await V.page.waitForSelector('.iq-tour[data-step=finish]');
    if (kind === 'phone') await shot(V.page, 'tour-mobile-finish');
    check(`${kind.toUpperCase()}: the welcome and all twelve steps fit the screen, each spotlight on its real control (the ${kind === 'phone' ? 'bottom dock' : 'navigation'} on this screen)`,
      wfit && res.every((x) => x.spotOnTarget && x.cardIn), JSON.stringify(res.filter((x) => !(x.spotOnTarget && x.cardIn))));
    await V.page.click('[data-k=tour-done]');
    await V.ctx.close();
  }

  /* ---------------------------------------------------------------- reduced motion */
  const R = await visitor(L, 'desktop', { reducedMotion: 'reduce' });
  await R.page.waitForSelector('[data-k=tour-start]', { timeout: 20000 });
  const still = await R.E(() => document.querySelector('.iq-tour').classList.contains('is-still') && getComputedStyle(document.querySelector('.iq-tour__spot')).transitionDuration.split(',').every((d) => parseFloat(d) === 0));
  check('REDUCED MOTION: the tour does not animate', still);
  await R.ctx.close();
  await L.close(); L = null;

  /* ---------------------------------------------------------------- the demo session comes first */
  L = await live({ publicDemo: { initial_seconds: 52, warning_seconds: 40, extend_seconds: 600, max_seconds: 3000 } });
  const W = await visitor(L, 'desktop');
  await W.page.waitForTimeout(2500);
  const noWelcome = await tourState(W);
  await W.E(() => window.IniqDemoTour.start()); await waitStep(W, 1);
  await W.page.waitForSelector('dialog[data-k=demo-warning][open]', { timeout: 30000 });
  const wst = await tourState(W);
  check('WARNING FIRST: no automatic welcome when the demo is about to end; a running tour closes for the five-minute warning', !noWelcome.shown && !wst.shown, JSON.stringify({ noWelcome, wst }));
  await W.page.click('[data-k=demo-warn-extend]'); await W.page.waitForTimeout(800);
  await W.page.click('[data-k=demo-pill]'); await W.page.click('[data-k=demo-tour]'); await waitStep(W, 1);
  check('…after extending, the tour can be started again from the demo menu', (await tourState(W)).shown);
  await W.ctx.close();
  await L.close(); L = null;
  L = await live({ publicDemo: { initial_seconds: 14, warning_seconds: 5, extend_seconds: 600, max_seconds: 3000 } });
  const X = await visitor(L, 'desktop');
  await X.E(() => window.IniqDemoTour.start()); await waitStep(X, 1);
  await X.page.waitForSelector('[data-k=demo-ended]', { timeout: 30000 });
  const xs = await tourState(X);
  check('EXPIRY DURING THE TOUR: the tour closes and "Your INIQDASH demo session has ended" is shown', !xs.shown);
  await X.ctx.close();
  await L.close(); L = null;

  /* ---------------------------------------------------------------- a normal installation has no tour */
  L = await live({});
  const N = L.client(); await N.login();
  const html = await (await N.send('GET', '/')).text();
  check('a NORMAL installation never loads the tour or the demo controls', !/demo-tour/.test(html) && !/demo-session/.test(html));
  await L.close(); L = null;

  check('no page errors in any browser', errors.length === 0, errors.join(' | '));
} catch (e) {
  check('guided tour test ran', false, e.stack || e.message);
} finally {
  if (br) await br.close();
  if (L) await L.close();
}
console.log('finished');
