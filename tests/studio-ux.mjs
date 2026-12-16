/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// WIDGET STUDIO — THE EDITOR EXPERIENCE, through the visible UI: the compact toolbar (icons with tooltips) · Add element (a gallery with
// categories, search and real miniatures; a click adds AND selects) · the widget gallery (thumbnails from the SAVED designs, the open one
// marked, same names told apart, collection / category filters, grid / list, sorting; unsaved changes ask Save · Discard · Cancel) ·
// Widget settings (whatever is selected; the selection survives) with entity bindings added / edited / removed there · the element panel:
// action bar (hide / lock active states, delete undoable), Visibility (dashboard · conditional · editor), Interaction (on tap),
// Customize each copy, pins · every dropdown in the shared style · no horizontal overflow at three window sizes · Preview · Layers.
//   SHOTS=<dir> node tests/studio-ux.mjs
import path from 'node:path';
import { live, liveBrowser, ENTITIES } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const SHOTS = process.env.SHOTS || '';
Object.assign(ENTITIES, { 'sensor.room_temperature': ['21.5', { name: 'Room temperature', unit: '°C', dc: 'temperature' }] });

let L, B;
try {
  L = await live();
  B = await liveBrowser(L, { viewport: { width: 1440, height: 900 } }); const page = B.page;
  await page.waitForTimeout(900);
  const E = (fn, ...a) => page.evaluate(fn, ...a);
  const wait = (ms = 200) => page.waitForTimeout(ms);
  const S = 'dialog.wst[open]', P = `${S} .wst__col--r .wst__props`, W = `${S} [data-k=wst-settings-body]`;
  const state = () => E((S) => document.querySelector(S).studio.state(), S);
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n) }); };
  const overflow = () => E((S) => [...document.querySelectorAll(`${S} .wst__col--r, ${S} .wst__wsbody, ${S} .iqsg__body, ${S} .wst__head`)].filter((n) => n.offsetParent && n.scrollWidth - n.clientWidth > 1).map((n) => `${n.className.split(' ')[0]}:${n.scrollWidth - n.clientWidth}`), S);

  // two saved widgets with the SAME name in two collections (the case of an earlier copy or a second import)
  await E(async () => {
    const L0 = window.IniqStudioLibrary, a = await L0.createCollection('Living'), b = await L0.createCollection('Kitchen');
    const def = (col, text) => ({ schema: 2, meta: { name: 'Room card', collection: col, category: 'time', icon: 'mdi:sofa' }, canvas: { w: 240, h: 160 },
      components: [{ id: 'shape-1', name: 'Card', type: 'shape', x: 0, y: 0, w: 240, h: 160, config: { shape: 'rounded', fill: '#2a3550' }, data: {} },
        { id: 'text-1', name: 'Title', type: 'text', x: 16, y: 16, w: 200, h: 40, config: { text }, data: {} }] });
    await L0.save(null, null, def(a.collection.id, 'Living'));
    await L0.save(null, null, def(b.collection.id, 'Kitchen'));
  });
  await page.reload(); await wait(1500);
  await E(() => window.editor.setEditing(true)); await wait(400);
  await page.click('[data-k=studio]'); await page.waitForSelector(S); await wait(800);

  // ---------------------------------------------------------------- the TOOLBAR
  const tb = await E((S) => ['wst-widget-open', 'wst-new', 'wst-name', 'wst-add-open', 'wst-settings', 'wst-layers-open', 'wst-undo', 'wst-redo', 'wst-preview', 'wst-save', 'wst-close']
    .map((k) => { const n = document.querySelector(`${S} [data-k=${k}]`); return n ? (n.title || n.getAttribute('aria-label') || '').length > 0 : false; }), S);
  const headH = await E((S) => document.querySelector(`${S} .wst__head`).getBoundingClientRect().height, S);
  check('TOOLBAR: Widgets · New · name · Add element · Widget settings · Layers · Undo · Redo · Preview · Save · Close — each with a tooltip, in one row (≤ 64 px)', tb.every(Boolean) && headH <= 64, JSON.stringify({ tb, headH }));
  check('NO permanent toolbox column: the canvas has the room (only the canvas and the properties)', !(await page.$(`${S} .wst__col--l`)) && !(await page.$(`${S} [data-k=wst-palette]`)));

  // ---------------------------------------------------------------- the WIDGET GALLERY
  await page.click(`${S} [data-k=wst-widget-open]`); await page.waitForSelector(`${S} [data-k=wst-wgallery]`); await wait(1200);
  const wg = await E((S) => [...document.querySelectorAll(`${S} [data-k=wst-wcard]`)].map((c) => ({ key: c.dataset.key, name: c.querySelector('b').textContent, sub: c.querySelector('.iqsg__sub')?.textContent,
    badges: [...c.querySelectorAll('.iqsg__badge')].map((b) => b.textContent), drawn: c.querySelector('.iqsg__pv').hasAttribute('data-drawn'), current: c.getAttribute('aria-current') === 'true', text: c.querySelector('.iqsg__pv .stw')?.textContent || '' })), S);
  const rc = wg.filter((x) => x.name === 'Room card');
  check('WIDGET GALLERY: every saved widget as a card with a THUMBNAIL drawn from its saved design (each shows its own title)', rc.length === 2 && rc.every((x) => x.drawn) && rc.some((x) => /Living/.test(x.text)) && rc.some((x) => /Kitchen/.test(x.text)), JSON.stringify(wg));
  check('…same names told apart: their collection (Living / Kitchen), the date and the id', rc.some((x) => /^Living/.test(x.sub)) && rc.some((x) => /^Kitchen/.test(x.sub)) && rc.every((x) => x.badges.some((b) => /^Changed /.test(b)) && x.badges.some((b) => /^id …/.test(b))), JSON.stringify(rc));
  check('…the widget open now is marked', wg.filter((x) => x.current).length === 1, JSON.stringify(wg.map((x) => [x.name, x.current])));
  await shot('ux-widget-gallery.png');
  await page.selectOption(`${S} [data-k=wst-wgallery-collection]`, { label: 'Kitchen' }); await wait(300);
  const onlyK = await E((S) => [...document.querySelectorAll(`${S} [data-k=wst-wcard]`)].map((c) => c.querySelector('.iqsg__sub').textContent), S);
  check('FILTER by collection: Kitchen only', onlyK.length === 1 && /^Kitchen/.test(onlyK[0]), JSON.stringify(onlyK));
  await page.selectOption(`${S} [data-k=wst-wgallery-collection]`, 'all'); await wait(200);
  await page.fill(`${S} [data-k=wst-wgallery-search]`, 'zzz'); await wait(200);
  check('SEARCH: no match → a clear empty state', !!(await page.$(`${S} [data-k=wst-wgallery-none]`)));
  await page.fill(`${S} [data-k=wst-wgallery-search]`, ''); await wait(200);
  await page.click(`${S} [data-k=wst-wgallery-view-list]`); await wait(200);
  check('LIST VIEW', (await E((S) => document.querySelector(`${S} [data-k=wst-wgallery-body]`).dataset.view, S)) === 'list');
  await page.click(`${S} [data-k=wst-wgallery-view-grid]`);
  await page.selectOption(`${S} [data-k=wst-wgallery-sort]`, 'recent'); await wait(200);
  const recent = await E((S) => [...document.querySelectorAll(`${S} [data-k=wst-wcard]`)].map((c) => c.dataset.key), S);
  check('SORT: recently changed first (the Kitchen card was saved last)', recent.length >= 2 && (await E(({ S, k }) => document.querySelector(`${S} [data-k=wst-wcard][data-key="${k}"] .iqsg__sub`).textContent, { S, k: recent[0] })).startsWith('Kitchen'), JSON.stringify(recent));
  const kitchen = rc.find((x) => /^Kitchen/.test(x.sub)).key, living = rc.find((x) => /^Living/.test(x.sub)).key;
  await page.click(`${S} [data-k=wst-wcard][data-key="${living}"]`); await wait(600);
  check('OPEN: a click opens that widget for editing', `def:${(await state()).defId}` === living);

  // unsaved changes → Save · Discard · Cancel
  await E((S) => document.querySelector(S).studio.select('text-1'), S); await wait(300);
  await page.fill(`${P} .ef-field[data-key="text"] input, ${P} .ef-field[data-key="text"] textarea`, 'Living room'); await wait(400);
  await page.click(`${S} [data-k=wst-widget-open]`); await wait(500);
  await page.click(`${S} [data-k=wst-wcard][data-key="${kitchen}"]`); await wait(300);
  check('UNSAVED CHANGES: opening another widget asks Save · Discard · Cancel', !!(await page.$(`${S} [data-k=wst-switch]`)));
  await shot('ux-unsaved.png');
  await page.click(`${S} [data-k=wst-switch-cancel]`); await wait(200);
  check('…Cancel: the changed widget stays open, the change kept', `def:${(await state()).defId}` === living && (await state()).dirty && (await state()).def.components.find((c) => c.id === 'text-1').config.text === 'Living room');
  await page.keyboard.press('Escape'); await wait(200);
  await page.click(`${S} [data-k=wst-widget-open]`); await wait(400); await page.click(`${S} [data-k=wst-wcard][data-key="${kitchen}"]`); await wait(300);
  await page.click(`${S} [data-k=wst-switch-save]`); await wait(1500);
  const saved = await E(async (id) => (await (await fetch('api/studio_widgets.php', { credentials: 'same-origin' })).json()).widgets.find((w) => `def:${w.id}` === id), living);
  check('…Save: the change is saved, then the other widget opens', `def:${(await state()).defId}` === kitchen && saved.definition.components.find((c) => c.id === 'text-1').config.text === 'Living room');

  // ---------------------------------------------------------------- ADD ELEMENT
  await page.click(`${S} [data-k=wst-add-open]`); await page.waitForSelector(`${S} [data-k=wst-gallery]`); await wait(900);
  await shot('ux-add-element.png');
  await page.fill(`${S} [data-k=wst-gallery-search]`, 'slider'); await wait(300);
  const sl = await E((S) => [...document.querySelectorAll(`${S} [data-k=wst-add]`)].map((c) => c.dataset.type), S);
  check('ADD ELEMENT: search "slider" → the Slider', JSON.stringify(sl) === JSON.stringify(['slider']), JSON.stringify(sl));
  await page.click(`${S} [data-k=wst-add][data-type=slider]`); await wait(400);
  let st = await state();
  check('…a click ADDS it and SELECTS it — its properties open on the right, the gallery closes', st.def.components.some((c) => c.type === 'slider' && c.id === st.sel) && !(await page.$(`${S} [data-k=wst-gallery]`))
    && /Slider/.test(await page.textContent(`${P} .wst__ptitle`)));
  const slider = st.sel;

  // ---------------------------------------------------------------- WIDGET SETTINGS while an element is selected
  await page.click(`${S} [data-k=wst-settings]`); await page.waitForSelector(`${S} [data-k=wst-settings-popup]`); await wait(300);
  const secs = await E((S) => [...document.querySelectorAll(`${S} [data-k=wst-settings-body] [data-sec]`)].map((x) => x.dataset.sec), S);
  check('WIDGET SETTINGS (gear) opens whatever is selected: General · Canvas and size · Appearance · Entity bindings · Customize each copy · File and library', JSON.stringify(secs) === JSON.stringify(['general', 'canvas', 'appearance', 'bindings', 'copies', 'file']), JSON.stringify(secs));
  check('…with the widget\'s name, collection, category, description, icon, canvas, dashboard sizing, smallest / recommended size', !!(await page.$(`${W} .ef-field[data-key="name"]`)) && !!(await page.$(`${W} [data-k=wst-collection]`))
    && !!(await page.$(`${W} [data-k=wst-canvas-w]`)) && !!(await page.$(`${W} [data-k=wst-canvas-mode-fit]`)) && !!(await page.$(`${W} [data-k=wst-canvas-minscale]`)) && /grid units/.test(await page.textContent(`${W} [data-k=wst-size-recommended]`)));
  // add an entity binding right here
  await page.click(`${S} [data-k=wst-settings-nav-bindings]`); await wait(300);
  await page.click(`${W} [data-k=wst-prop-add]`); await wait(250);
  await page.fill(`${W} [data-k=wst-pe-name]`, 'Room Temperature'); await page.selectOption(`${W} [data-k=wst-pe-family]`, 'sensor'); await wait(150);
  await page.fill(`${W} [data-k=wst-pe-sname]`, 'Room sensor');
  await page.click(`${W} [data-k=iqp-choose]`); await wait(250); await page.fill(`${W} .iqp__search`, 'sensor.room_temperature'); await wait(250);
  await page.click(`${W} .iqp__item[data-entity="sensor.room_temperature"]`); await wait(500);
  await page.click(`${W} [data-k=wst-pe-save]`); await wait(400);
  const src = await page.textContent(`${W} [data-k=wst-source][data-source="Room sensor"]`).catch(() => '');
  check('ENTITY BINDINGS: a property added in Widget settings — its source lists the entity types (sensor), Required / Optional and the preview entity', /Sensor/.test(src) && /sensor/.test(src) && /Required/.test(src) && /sensor\.room_temperature/.test(src), src);
  await page.click(`${W} [data-k=wst-optional][data-group="Room sensor"]`); await wait(200);
  check('…optional in a copy: one switch, explained', /Optional — a copy may leave it empty/.test(await page.textContent(`${W} [data-k=wst-source][data-source="Room sensor"]`)) && (await state()).def.slots.find((x) => x.label === 'Room sensor').optional === true);
  await page.click(`${W} [data-k=wst-prop][data-prop="Room Temperature"] [data-k=wst-propedit]`); await wait(250);
  await page.fill(`${W} [data-k=wst-pe-name]`, 'Room temp'); await page.click(`${W} [data-k=wst-pe-save]`); await wait(300);
  check('…edited in place (renamed)', (await state()).def.properties.some((p) => p.name === 'Room temp'));
  await shot('ux-settings-bindings.png');
  check('NO horizontal overflow in Widget settings', (await overflow()).length === 0, JSON.stringify(await overflow()));
  await page.click(`${S} [data-k=wst-settings-close]`); await wait(300);
  check('…closed: the SAME element is still selected', (await state()).sel === slider);

  // ---------------------------------------------------------------- the ELEMENT panel
  await E((S) => document.querySelector(S).studio.select('text-1'), S); await wait(300);
  await page.click(`${P} [data-k=wst-show-data]`); await wait(250);
  st = await state();
  check('VISIBILITY "Show → With data": the element shows only when Room temp has an entity in the copy', st.def.components.find((c) => c.id === 'text-1').showWhen?.property === st.def.properties.find((p) => p.name === 'Room temp').id);
  await page.click(`${P} [data-k=wst-show-always]`); await wait(200);
  check('…"Always" clears it', !(await state()).def.components.find((c) => c.id === 'text-1').showWhen);
  await page.click(`${P} [data-k=wst-vis-switch]`); await wait(300);
  check('"Shown on the dashboard" off → hidden; the action bar\'s eye shows the active state', (await state()).def.components.find((c) => c.id === 'text-1').hidden === true && (await page.getAttribute(`${P} [data-k=wst-visible]`, 'aria-pressed')) === 'true');
  await page.click(`${P} [data-k=wst-visible]`); await wait(300);
  await page.click(`${P} [data-k=wst-lock]`); await wait(300);
  check('LOCK from the action bar: locked, its pressed state shown, the Visibility switch agrees', (await state()).def.components.find((c) => c.id === 'text-1').locked === true && (await page.getAttribute(`${P} [data-k=wst-lock]`, 'aria-pressed')) === 'true'
    && (await page.getAttribute(`${P} [data-k=wst-lock-switch]`, 'aria-checked')) === 'true');
  await page.click(`${P} [data-k=wst-lock]`); await wait(300);
  const pages = await E(() => (window.editor.getModel().pages || []).length);
  if (pages > 0) {
    await page.click(`${P} [data-k=wst-tap-page]`); await wait(200);
    const tap = (await state()).def.components.find((c) => c.id === 'text-1').tap;
    check('INTERACTION "Open a page": the page chooser appears, the first page is set', !!tap && !!tap.page && await page.isVisible(`${P} [data-k=wst-tap]`), JSON.stringify(tap));
    await page.click(`${P} [data-k=wst-tap-none]`); await wait(200);
    check('…"Nothing" clears it', !(await state()).def.components.find((c) => c.id === 'text-1').tap);
  }
  // ON TAP: Show details · Open the popup (the popup its host assigned) — stored as { open }, the page chooser hidden
  await page.click(`${P} [data-k=wst-tap-details]`); await wait(200);
  let tapx = (await state()).def.components.find((c) => c.id === 'text-1').tap;
  check('INTERACTION "Show details": stored as { open: "details" }, no page chooser', JSON.stringify(tapx) === '{"open":"details"}' && !(await page.isVisible(`${P} [data-k=wst-tap]`)), JSON.stringify(tapx));
  await page.click(`${P} [data-k=wst-tap-popup]`); await wait(200);
  tapx = (await state()).def.components.find((c) => c.id === 'text-1').tap;
  check('…"Open the popup": { open: "popup" }, its card marked', JSON.stringify(tapx) === '{"open":"popup"}' && (await page.getAttribute(`${P} [data-k=wst-tap-popup]`, 'aria-checked')) === 'true', JSON.stringify(tapx));
  await page.click(`${P} [data-k=wst-tap-none]`); await wait(200);
  check('…"Nothing" clears it again', !(await state()).def.components.find((c) => c.id === 'text-1').tap);
  await page.click(`${P} [data-k=wst-copyset][data-key="text"]`); await wait(250);
  await page.fill(`${P} [data-k=wst-copyset-name][data-key="text"]`, 'Room name'); await wait(250);
  st = await state();
  check('CUSTOMIZE EACH COPY: Text on, named "Room name" inline; the section says "1 on"', st.def.settings.some((x) => x.component === 'text-1' && x.key === 'text' && x.label === 'Room name') && /1 on/.test(await page.textContent(`${P} [data-k=wst-badge-copy]`)));
  await page.click(`${P} [data-k=wst-copyset-more]`); await wait(200);
  await page.fill(`${P} [data-k=wst-copyset-find]`, 'font'); await wait(250);
  const found = await E((P) => [...document.querySelectorAll(`${P} .wst__csmore .wst__cs`)].map((r) => r.dataset.label), P);
  check('…"More properties" searchable: "font" → the font properties only', found.length >= 1 && found.every((x) => /font/.test(x)), JSON.stringify(found));
  await page.selectOption(`${P} [data-k=wst-pin-h]`, 'stretch'); await wait(200);
  check('PINS: horizontal Stretch set from its dropdown', (await state()).def.components.find((c) => c.id === 'text-1').pin?.h === 'stretch');
  // every Studio dropdown in the shared style (no native look): appearance none, the chevron, the well
  const sels = await E((S) => [...document.querySelectorAll(`${S} select`)].filter((x) => x.offsetParent).map((x) => { const c = getComputedStyle(x); return { k: x.dataset.k || x.className, ok: c.appearance === 'none' && /svg/.test(c.backgroundImage) }; }), S);
  check('DROPDOWNS: every visible select in Studio uses the shared style (no native control look)', sels.length >= 3 && sels.every((x) => x.ok), JSON.stringify(sels.filter((x) => !x.ok)));
  await shot('ux-element-panel.png');
  // DELETE from the action bar, undone
  await E(({ S, id }) => document.querySelector(S).studio.select(id), { S, id: slider }); await wait(200);
  await page.click(`${P} [data-k=wst-del]`); await wait(300);
  const gone = !(await state()).def.components.some((c) => c.id === slider);
  await page.click(`${S} [data-k=wst-undo]`); await wait(400);
  check('DELETE (red, in the action bar) removes it; Undo brings it back', gone && (await state()).def.components.some((c) => c.id === slider));
  // nothing selected: the empty state
  await E((S) => document.querySelector(S).studio.select(null), S); await wait(300);
  check('NOTHING SELECTED: a clean empty state with Add element and Widget settings', !!(await page.$(`${P} [data-k=wst-empty-add]`)) && !!(await page.$(`${P} [data-k=wst-empty-settings]`)));
  // preview · layers
  await page.click(`${S} [data-k=wst-preview]`); await wait(300);
  check('PREVIEW: no selection chrome or grid on the canvas', (await E((S) => getComputedStyle(document.querySelector(`${S} .wst__selhost`)).display, S)) === 'none');
  await page.click(`${S} [data-k=wst-preview]`); await wait(200);
  await page.click(`${S} [data-k=wst-layers-open]`); await wait(300);
  check('LAYERS: a floating panel over the canvas, from the toolbar (the canvas makes room)', await page.isVisible(`${S} [data-k=wst-layers-panel]`) && (await E((S) => document.querySelector(`${S} .wst__viewport`).getBoundingClientRect().left - document.querySelector(`${S} .wst__col--c`).getBoundingClientRect().left, S)) > 200);
  await page.click(`${S} [data-k=wst-layers-open]`); await wait(200);
  // no horizontal overflow at three window sizes, with an element selected
  await E((S) => document.querySelector(S).studio.select('text-1'), S);
  const ov = {};
  for (const [w, h] of [[1280, 720], [1440, 900], [1920, 1080]]) { await page.setViewportSize({ width: w, height: h }); await wait(500); ov[`${w}x${h}`] = await overflow(); }
  check('NO horizontal overflow (properties panel, toolbar) at 1280 × 720, 1440 × 900 and 1920 × 1080', Object.values(ov).every((x) => x.length === 0), JSON.stringify(ov));
  check('no page errors', B.errors.length === 0, B.errors.slice(0, 3).join(' | '));
} catch (e) {
  check('studio-ux test ran', false, e.stack);
} finally {
  if (B) await B.close();
  if (L) await L.close();
}
console.log('finished');
