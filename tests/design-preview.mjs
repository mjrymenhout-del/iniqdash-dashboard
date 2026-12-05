/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// A WIDGET'S DESIGN, WHEREVER IT IS DRAWN: choosing a design for a widget (Configure → Appearance → Design) changes the Live preview at
// once — for every design, also for a widget the design has no look of its own for (its general card) — and the widget looks the same on
// a dashboard in another design (registry designContext). Real server and editor, no Home Assistant.
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const CFG = 'dialog[open]';
const L1 = (x, y, w, h) => ({ desktop: { x, y, w, h }, tablet: { x: 1, y, w: 8, h }, mobile: { w: 4, h } });
let L, B;
try {
  L = await live({ configureHa: false });
  B = await liveBrowser(L, { viewport: { width: 1500, height: 1000 } }); const p = B.page;
  const c = L.client(); await c.login();
  const dash = { version: 3, app: { id: 'plain', startPage: 'p', navigation: {} }, pages: [{ id: 'p', name: 'P', nav: true, items: [
    { id: 'se', type: 'sensor', parent: null, config: { name: 'Indoor', value: 21.4, unit: '°C' }, layout: L1(1, 1, 3, 3) },
    { id: 'iq', type: 'sensor', parent: null, config: { name: 'Outdoor', value: 9.5, unit: '°C', design: 'iniq' }, layout: L1(4, 1, 3, 3) }] }] };
  const id = (await (await c.post('/api/dashboards.php', { action: 'create', name: 'Designs', dashboard: dash })).json()).entry.id;
  const E = (f, a) => p.evaluate(f, a);
  await p.goto(`${L.base}/editor.html?d=${id}`); await p.waitForFunction(() => window.editor, null, { timeout: 20000 }); await p.waitForTimeout(1500);
  // ---- on a STANDARD dashboard, a widget in the IniqDash design looks like one
  const canvas = await E(() => { const w = document.querySelector('.ed-canvas [data-grid-id="iq"] [data-skin="iniq"]'); if (!w) return null; const cs = getComputedStyle(w);
    return { ctx: !!w.parentElement.closest('[data-dash-skin="iniq"]'), font: cs.fontFamily, bg: cs.backgroundImage.slice(0, 60) }; });
  check('a widget in the IniqDash design on a Standard dashboard: its design context, font and card', !!canvas && canvas.ctx && /Inter/.test(canvas.font) && /gradient/.test(canvas.bg), JSON.stringify(canvas));
  // ---- the Live preview follows the Design choice
  await E(() => window.editor.setEditing(true)); await p.waitForTimeout(700);
  await p.click('.ed-canvas [data-grid-id="se"]', { position: { x: 12, y: 12 }, force: true }); await p.waitForTimeout(300);
  await E(() => document.querySelector('[data-k="edit-config"]').click()); await p.waitForSelector(`${CFG} .ef`);
  await E((CFG) => document.querySelectorAll(`${CFG} details`).forEach((d) => { d.open = true; }), CFG); await p.waitForTimeout(800);
  const designs = await E((CFG) => [...document.querySelector(`${CFG} .ef-field[data-key="design"] select`).options].map((o) => o.value).filter(Boolean), CFG);
  const look = () => E(() => { const st = document.querySelector('dialog[open] .ecfg-pv__stage'); const w = st && (st.querySelector('[data-design]') || st.querySelector('[data-widget]'));
    if (!w) return null; const cs = getComputedStyle(w); return `${cs.fontFamily}|${cs.backgroundImage}|${cs.backgroundColor}|${cs.borderRadius}`; });
  const seen = { '': await look() };
  for (const d of designs) { await p.selectOption(`${CFG} .ef-field[data-key="design"] select`, d); await p.waitForTimeout(900); seen[d] = await look(); }
  const same = designs.filter((d) => seen[d] === seen['']);
  check(`the Live preview changes with every design (${designs.join(', ')}) — also where a design has no look of its own for the widget`, designs.length >= 2 && same.length === 0 && new Set(Object.values(seen)).size === designs.length + 1,
    JSON.stringify({ same, seen }).slice(0, 400));
  check('no page errors', B.errors.length === 0, JSON.stringify(B.errors.slice(0, 3)));
} catch (e) {
  check(`design-preview test ran ${e.message}`, false);
} finally {
  if (B) await B.close();
  if (L) await L.close();
}
