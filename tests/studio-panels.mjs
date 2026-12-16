/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// PANELS (components/panels/panels.js): a Tab bar and Swipe pages split ONE design into panels — each element chooses its own with its
// Show setting ("Tabs shows ‘Details’"). The Home Assistant edition's counterpart: ha/tests/bench/popup.mjs (P7).
//   T1 the server saves a design with both (the element types and showWhen { control, is } are ordinary schema 2)
//   T2 on a dashboard: the first tab's panel shows; a click on another tab shows its panel only; arrow keys move along
//   T3 Swipe pages: a swipe left on the widget shows the next page (with the slide), a swipe right goes back, a dot jumps to its page;
//      a vertical drag does nothing
//   T4 Widget Studio: both are in Add element (Shapes and containers), and an element's Show lists "Tabs shows …" / "Pages shows …"
//   E  no page errors
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';
import path from 'node:path';
const SHOTS = process.env.SHOTS || null;

const txt = (id, text, x, y, showWhen) => ({ id, name: text.replace(/\s/g, '_'), type: 'text', x, y, w: 200, h: 40, config: { text }, data: {}, ...(showWhen ? { showWhen } : {}) });
const def = {
  schema: 2, meta: { name: 'Panels test', collection: 'iniqdash', category: 'time', icon: 'mdi:tab' }, canvas: { w: 320, h: 300 },
  components: [
    { id: 'shape-1', name: 'Card', type: 'shape', x: 0, y: 0, w: 320, h: 300, config: { shape: 'rounded', fill: '#1c2333' }, data: {} },
    { id: 'tabs-1', name: 'Tabs', type: 'tab-bar', x: 10, y: 10, w: 300, h: 44, config: { options: [{ id: 'tab-1', label: 'Overview' }, { id: 'tab-2', label: 'Details', icon: 'mdi:information-outline' }, { id: 'tab-3', label: 'More' }] }, data: { selected: 'tab-1' } },
    txt('text-1', 'Panel one', 20, 70, { control: 'tabs-1', is: 'tab-1' }), txt('text-2', 'Panel two', 20, 70, { control: 'tabs-1', is: 'tab-2' }), txt('text-3', 'Panel three', 20, 70, { control: 'tabs-1', is: 'tab-3' }),
    { id: 'pages-1', name: 'Pages', type: 'swipe-pages', x: 100, y: 260, w: 120, h: 24, config: { options: [{ id: 'page-1', label: 'A' }, { id: 'page-2', label: 'B' }, { id: 'page-3', label: 'C' }] }, data: { selected: 'page-1' } },
    txt('text-4', 'Page A', 20, 160, { control: 'pages-1', is: 'page-1' }), txt('text-5', 'Page B', 20, 160, { control: 'pages-1', is: 'page-2' }), txt('text-6', 'Page C', 20, 160, { control: 'pages-1', is: 'page-3' })],
};

let L, B;
try {
  L = await live();
  const me = L.client(); await me.login();
  const sv = await (await me.post('/api/studio_widgets.php', { action: 'save', definition: def })).json();
  const wid = (sv.widget || sv.entry || {}).id;
  check('T1 the server saves a design with a Tab bar, Swipe pages and elements shown per tab / page', sv.ok && !!wid, JSON.stringify(sv).slice(0, 300));
  const item = { id: 'pn', type: 'studio', parent: null, config: { definition: wid }, layout: { desktop: { x: 1, y: 1, w: 8, h: 8 } } };
  const dash = { version: 3, app: { id: 'pn', startPage: 'home', navigation: {} }, pages: [{ id: 'home', name: 'Home', nav: true, items: [item] }] };
  const created = await (await me.post('/api/dashboards.php', { action: 'create', name: 'Panels', dashboard: dash })).json();
  B = await liveBrowser(L, { viewport: { width: 1280, height: 900 } });
  const p = B.page, E = (fn, a) => p.evaluate(fn, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(`${L.base}/?d=${created.entry.id}`); await p.waitForFunction(() => window.editor && window.editor.viewing(), null, { timeout: 20000 }); await wait(1500);
  const shown = () => E(() => [...document.querySelectorAll('[data-grid-id="pn"] .stw__c')].filter((n) => !n.hasAttribute('data-absent') && /^text-/.test(n.dataset.cid)).map((n) => n.textContent.trim()));
  const s0 = await shown();
  await p.locator('[data-grid-id="pn"] .iqpn-tab[data-id="tab-2"]').click(); await wait(400);
  if (SHOTS) await p.locator('[data-grid-id="pn"]').screenshot({ path: path.join(SHOTS, 'panels-dashboard.png') });
  const s1 = await shown(), sel1 = await E(() => document.querySelector('[data-grid-id="pn"] .iqpn-tab[aria-selected=true]').dataset.id);
  await p.keyboard.press('ArrowRight'); await wait(400);
  const s2 = await shown();
  check('T2 the first tab shows its panel; a click on "Details" shows only that panel (selected); the arrow key moves to "More"',
    s0.join() === "Panel one,Page A" && s1.join() === "Panel two,Page A" && sel1 === "tab-2" && s2.join() === "Panel three,Page A", JSON.stringify({ s0, s1, sel1, s2 }));

  const box = await p.locator('[data-grid-id="pn"] .stw__stage').boundingBox();
  const swipe = async (dx, dy = 0) => { const x = box.x + box.width / 2, y = box.y + 200 * (box.height / 300); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await p.mouse.move(x + dx, y + dy, { steps: 4 }); await p.mouse.up(); await wait(120); };
  await swipe(-160);
  const slide = await E(() => document.querySelector('[data-grid-id="pn"] .stw__stage').dataset.iqpnSlide || null);
  await wait(400); const w1 = await shown();
  await swipe(160); await wait(400); const w2 = await shown();
  await swipe(0, -160); await wait(400); const w3 = await shown();
  await p.locator('[data-grid-id="pn"] .iqpn-dot[data-id="page-3"]').click(); await wait(400); const w4 = await shown();
  check('T3 swipe left → page B (sliding in), swipe right → back to A, a vertical drag changes nothing, a dot jumps to C',
    w1.includes('Page B') && slide === 'next' && w2.includes('Page A') && w3.includes('Page A') && w4.includes('Page C') && w4.includes('Panel three'), JSON.stringify({ w1, slide, w2, w3, w4 }));

  // ---- Widget Studio
  await p.goto(`${L.base}/`); await p.waitForFunction(() => window.editor, null, { timeout: 20000 }); await wait(800);
  await E(() => window.editor.setEditing(true)); await wait(400);
  const S = 'dialog.wst[open]';
  await p.click('[data-k=studio]'); await p.waitForSelector(S); await wait(400);
  await E(({ S, id }) => document.querySelector(S).studio.load(`def:${id}`), { S, id: wid }); await wait(700);
  await p.click(`${S} [data-k=wst-add-open]`); await p.waitForSelector(`${S} [data-k=wst-gallery]`); await wait(500);
  const inGallery = await E(() => [...document.querySelectorAll('dialog.wst[open] [data-k=wst-gallery] [data-k=wst-add]')].filter((c) => ['tab-bar', 'swipe-pages'].includes(c.dataset.type)).map((c) => [c.dataset.type, c.closest('[data-group]')?.dataset.group]));
  await p.keyboard.press('Escape'); await wait(300);
  await E(({ S }) => document.querySelector(S).studio.select('text-1'), { S }); await wait(400);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'panels-studio.png') });
  const drawn = () => E(() => [...document.querySelectorAll('dialog.wst[open] .wst__board .stw__c')].filter((n) => /^text-/.test(n.dataset.cid) && getComputedStyle(n).display !== 'none').map((n) => n.dataset.cid).sort());
  const v1 = await drawn();
  await E(({ S }) => document.querySelector(S).studio.select('text-5'), { S }); await wait(400);
  const v2 = await drawn(), tabSel = await E(() => document.querySelector('dialog.wst[open] .wst__board .iqpn-tab[aria-selected=true]')?.dataset.id);
  await E(({ S }) => document.querySelector(S).studio.select('text-2'), { S }); await wait(400);
  const v3 = await drawn(), tabSel3 = await E(() => document.querySelector('dialog.wst[open] .wst__board .iqpn-tab[aria-selected=true]')?.dataset.id);
  check('T5 Widget Studio draws one panel at a time: the selected element’s tab / page (the tab bar shows it), the others not drawn',
    v1.join() === 'text-1,text-4' && v2.join() === 'text-1,text-5' && tabSel === 'tab-1' && v3.join() === 'text-2,text-5' && tabSel3 === 'tab-2', JSON.stringify({ v1, v2, tabSel, v3, tabSel3 }));
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'panels-studio2.png') });
  const mode = await p.$(`${S} [data-key=showWhen] button`); void mode;
  const showOpts = await E(() => { const s = document.querySelector('dialog.wst[open] [data-k=wst-showwhen]'); return s ? [...s.options].map((o) => o.textContent) : null; });
  check('T4 Widget Studio: Tab bar and Swipe pages are in Add element (Shapes and containers); an element can be shown per tab / page',
    inGallery.length === 2 && inGallery.every(([, g]) => /Shapes/.test(g || '')) && Array.isArray(showOpts) && showOpts.some((t) => /Tabs shows “Details”/.test(t)) && showOpts.some((t) => /Pages shows “B”/.test(t)),
    JSON.stringify({ inGallery, showOpts }));
  check('E no page errors', B.errors.length === 0, JSON.stringify(B.errors.slice(0, 3)));
} finally {
  if (B) await B.close();
  if (L) await L.close();
}
