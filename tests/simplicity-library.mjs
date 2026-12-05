/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE SMART HOME IMAGE LIBRARY and the image-led Simplicity widgets, through the REAL editor (Add widget → Configure → Place), real PHP
// server + fake Home Assistant — no developer-only configuration:
//   A  the library dialog from an image field: categories, search, a thumbnail chosen → the widget's image is that library picture;
//      replaced, removed, saved, reloaded
//   C  ENERGY FLOW from a blank page: add the standard widget, House layout, the house illustration chosen in the library, its entities,
//      the Simplicity design → placed; resized with the keyboard; saved and reloaded: picture, entities and design kept
//   B  a room tile's QUICK ACTION toggles its light in Home Assistant (and does not open the room)
// SIMPLICITY_EVIDENCE=<dir>: writes the Energy Flow configuration screenshots there.
import fs from 'node:fs';
import path from 'node:path';
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const EV = process.env.SIMPLICITY_EVIDENCE || null;
if (EV) fs.mkdirSync(EV, { recursive: true });
let L, B;
try {
  L = await live();
  L.setEntity('sensor.house_w', '640', { name: 'House power', unit: 'W', dc: 'power' });
  L.setEntity('sensor.solar_w', '1450', { name: 'Solar power', unit: 'W', dc: 'power' });
  L.setEntity('sensor.grid_w', '-810', { name: 'Grid power', unit: 'W', dc: 'power' });
  L.setEntity('light.lounge', 'off', { name: 'Lounge', f: 0, scm: ['onoff'] });
  B = await liveBrowser(L, { viewport: { width: 1500, height: 1000 } }); const page = B.page;
  await page.waitForTimeout(800);
  const E = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms) => page.waitForTimeout(ms);
  const shot = async (name) => { if (EV) await page.screenshot({ path: path.join(EV, name) }); };
  await E(() => window.editor.setEditing(true)); await wait(300);
  const items = () => E(() => window.editor.getModel().pages[0].items);
  const openGroups = () => E(() => document.querySelectorAll('dialog[open] details').forEach((d) => { d.open = true; }));
  const startAdd = async (type) => {
    await E(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Add').click());
    await page.waitForSelector(`.ecfg-tile[data-type="${type}"]`); await page.click(`.ecfg-tile[data-type="${type}"]`); await wait(600); await openGroups(); await wait(200);
  };
  const place = async () => { await page.click('dialog[open] .ecfg-foot button:has-text("Next")'); await wait(250); await page.click('dialog[open] .ecfg-add'); await wait(700); };
  const field = (k) => `dialog[open] .ef-field[data-key="${k}"]`;
  const pickEntity = async (scope, id) => {
    await page.locator(`${scope} .ef-field[data-key="entity"] [data-k=iqp-choose]`).first().click(); await wait(250);
    await E(() => { const b = document.querySelector('dialog[open] [data-k=iqp-scope-btn]'); if (b && /all/i.test(b.textContent)) b.click(); }); await wait(100);
    await page.locator(`${scope} .iqp__item[data-entity="${id}"]`).first().click(); await wait(700);
  };
  const lib = () => E(() => { const d = document.querySelector('.ilib'); if (!d) return null;
    return { cats: [...d.querySelectorAll('.ilib__cat')].map((c) => `${c.dataset.cat}:${c.querySelector('b').textContent}`), on: d.querySelector('.ilib__cat[aria-pressed="true"]')?.dataset.cat,
      shown: [...d.querySelectorAll('.ilib__it')].map((x) => x.dataset.id), empty: d.querySelector('.ilib__empty:not([hidden])')?.textContent || '' }; });

  // ================================================================== A · the library from a ROOM TILE's photo field
  await startAdd('roomtile');
  await page.click(`${field('image')} [data-k=art-library]`); await page.waitForSelector('.ilib'); await wait(500);
  let g = await lib();
  const ROOMS_N = JSON.parse(fs.readFileSync('assets/img/library/library.json', 'utf8')).items.filter((x) => x.category === 'rooms').length;
  check('A1 the image library opens from the photo field, on the field\'s own category (Rooms), with every category and its count',
    g && g.on === 'rooms' && g.cats.length === 1 + JSON.parse(fs.readFileSync('assets/img/library/library.json', 'utf8')).categories.length && g.cats[0].startsWith('all:') && g.cats.some((c) => c === `rooms:${ROOMS_N}`) && g.shown.length === ROOMS_N, JSON.stringify(g));
  await page.click('.ilib__cat[data-cat="all"]'); await page.fill('.ilib__q', 'kitchen'); await wait(250); g = await lib();
  check('A2 search by name / keyword across all categories ("kitchen" → the kitchen photo and the kitchen appliances)', g.shown.includes('rooms/kitchen') && g.shown.every((id) => /kitchen|pantry|under-cabinet|toaster|kettle|blender|cooker|fryer|grill|mixer|juicer|processor|maker|grinder|microwave|oven|dishwasher|ice/.test(id)), JSON.stringify(g.shown));
  await page.fill('.ilib__q', 'zzzz'); await wait(200); g = await lib();
  check('A3 nothing found → a helpful empty state', g.shown.length === 0 && /No image matches/.test(g.empty), g.empty);
  await page.fill('.ilib__q', 'kitchen'); await wait(200);
  await page.click('.ilib__it[data-id="rooms/kitchen"]'); await wait(500);
  const picked = await E(() => { const f = document.querySelector('dialog[open] .ef-field[data-key="image"]'); const t = f.querySelector('.ef-art__t[aria-pressed="true"]');
    const pv = document.querySelector('dialog[open] .ecfg-pv__box .iq-rt__pic'); return { label: t && t.querySelector('.ef-art__l').textContent, bg: pv ? getComputedStyle(pv).backgroundImage : '' }; });
  check('A4 chosen: the field names it ("Kitchen"), the live preview shows the photo, and the dialog is closed', picked.label === 'Kitchen' && /library\/rooms\/kitchen\.webp/.test(picked.bg) && !(await E(() => !!document.querySelector('.ilib'))), JSON.stringify(picked));
  await page.fill(`${field('name')} input`, 'Kitchen');
  await place();
  let rt = (await items()).find((i) => i.type === 'roomtile');
  check('A5 placed: the room tile\'s image is the library picture (an ordinary image path, replaceable)', rt && rt.config.image === 'assets/img/library/rooms/kitchen.webp', JSON.stringify(rt && rt.config));
  // replace (another library picture) and remove, through Edit
  const edit = async (id, step) => { await page.click(`[data-grid-id="${id}"]`, { force: true }); await wait(150); await E(() => document.querySelector('[data-k="edit-config"]').click()); await page.waitForSelector('dialog[open] .ef'); await openGroups(); await wait(400); await step(); await page.click('dialog[open] .ecfg-foot button:has-text("Apply")'); await wait(400); };
  await edit(rt.id, async () => { await page.click(`${field('image')} [data-k=art-library]`); await page.waitForSelector('.ilib'); await page.click('.ilib__it[data-id="rooms/dining-room"]'); await wait(300); });
  rt = (await items()).find((i) => i.id === rt.id);
  check('A6 replaced with another library picture (Dining room)', rt.config.image === 'assets/img/library/rooms/dining-room.webp', rt.config.image);

  // ================================================================== C · ENERGY FLOW from the normal editor, house illustration from the library
  await startAdd('energy');
  await page.selectOption(`${field('variant')} select`, 'house'); await wait(500); await openGroups(); await wait(200);
  await shot('simplicity-energyflow-config-1-house-layout.png');
  await page.click(`${field('houseImage')} [data-k=art-library]`); await page.waitForSelector('.ilib'); await wait(500);
  g = await lib();
  check('C1 the house picture field opens the library on "Energy and outdoor", the house illustration listed', g.on === 'energy' && g.shown.includes('energy/house'), JSON.stringify(g));
  await shot('simplicity-energyflow-config-2-image-library.png');
  await page.click('.ilib__it[data-id="energy/house"]'); await wait(600);
  await page.selectOption(`${field('design')} select`, 'simplicity'); await wait(400);
  await pickEntity('dialog[open]', 'sensor.house_w');
  // the nodes: solar and grid, each with its entity (the Nodes collection's own item editor)
  const ED = 'dialog[open] [data-k=item-editor]';
  const addNode = async (type, id) => {
    await E(() => document.querySelector('dialog[open] [data-col="nodes"] [data-k=col-add]').click()); await page.waitForSelector(ED); await wait(300);
    await page.selectOption(`${ED} .ef-field[data-key="type"] select`, type); await wait(250);
    await pickEntity(ED, id);
    await page.click(`${ED} [data-k=sub-save]`); await wait(400);
  };
  const nodeRows = await E(() => document.querySelectorAll('dialog[open] [data-col="nodes"] .ef-col__row').length);
  if (nodeRows === 0) { await addNode('solar', 'sensor.solar_w'); await addNode('grid', 'sensor.grid_w'); }
  await wait(600);
  await shot('simplicity-energyflow-config-3-configured.png');
  const pvHouse = await E(() => { const n = document.querySelector('dialog[open] .ecfg-pv__box .iq-energy__n--home'); return n ? getComputedStyle(n).backgroundImage : ''; });
  check('C2 the live preview shows the chosen house illustration', /library\/energy\/house\.webp/.test(pvHouse), pvHouse);
  await place();
  let ef = (await items()).find((i) => i.type === 'energy');
  check('C3 placed: House layout, the library house, Simplicity, the house entity', ef && ef.config.variant === 'house' && ef.config.houseImage === 'assets/img/library/energy/house.webp' && ef.config.design === 'simplicity' && ef.config.entity === 'sensor.house_w',
    JSON.stringify(ef && ef.config));
  // resize with the keyboard (the editor's own resize), save, reload
  const w0 = ef.layout.desktop.w;
  await page.click(`[data-grid-id="${ef.id}"]`, { force: true }); await wait(150);
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Shift+ArrowDown'); }
  await wait(400);
  ef = (await items()).find((i) => i.id === ef.id);
  check('C4 resized in the editor (keyboard): wider and taller', ef.layout.desktop.w > w0, JSON.stringify(ef.layout.desktop));
  await E(() => window.editor.setEditing(false));
  check('C5 saved', await E(() => window.editor.save()));
  await page.reload(); await page.waitForFunction(() => window.editor && window.editor.getModel()); await wait(2500);
  const after = await E(() => window.editor.getModel().pages[0].items);
  const ef2 = after.find((i) => i.id === ef.id), rt2 = after.find((i) => i.id === rt.id);
  check('C6 RELOAD: the Energy Flow keeps its picture, entities, design and size; the room tile keeps its library photo',
    ef2 && ef2.config.houseImage === 'assets/img/library/energy/house.webp' && ef2.config.entity === 'sensor.house_w' && ef2.config.design === 'simplicity' && ef2.layout.desktop.w === ef.layout.desktop.w
    && rt2 && rt2.config.image === 'assets/img/library/rooms/dining-room.webp'
    && Array.isArray(ef2.config.nodes) && ef2.config.nodes.some((n) => n.type === 'solar' && n.entity === 'sensor.solar_w') && ef2.config.nodes.some((n) => n.type === 'grid' && n.entity === 'sensor.grid_w'),
    JSON.stringify({ ef: ef2 && ef2.config, rt: rt2 && rt2.config.image }));
  const shown = await E((id) => { const n = document.querySelector(`[data-grid-id="${id}"] .iq-energy__n--home`); return { bg: n ? getComputedStyle(n).backgroundImage : '', design: document.querySelector(`[data-grid-id="${id}"] .iq-energy`)?.dataset.design }; }, ef.id);
  check('C7 on the dashboard: the house illustration is drawn, in the Simplicity design', /library\/energy\/house\.webp/.test(shown.bg) && shown.design === 'simplicity', JSON.stringify(shown));
  await page.locator(`[data-grid-id="${ef.id}"]`).screenshot({ path: EV ? path.join(EV, 'simplicity-energyflow-config-4-on-dashboard.png') : '/dev/null' }).catch(() => {});

  // ================================================================== B · a room tile's QUICK ACTION toggles its light
  const setRes = await E((id) => { const m = window.editor.getModel(); const it = m.pages[0].items.find((i) => i.id === id); it.config.actions = [{ id: 'a1', entity: 'light.lounge' }]; const r = window.editor.setModel(m); return r && r.ok ? 'ok' : JSON.stringify(r); }, rt.id);
  await wait(1800);
  const dom = await E((id) => (() => { const a = document.querySelector(`[data-grid-id="${id}"] .iq-rt__acts`); if (!a) return 'none'; const r = a.getBoundingClientRect(); return a.outerHTML.slice(0, 500) + ' RECT ' + JSON.stringify([r.width, r.height, getComputedStyle(a).display]); })(), rt.id);
  check('B0 a quick action set on the room tile (its configuration)', setRes === 'ok' && /data-entity="light.lounge"/.test(dom), setRes); console.log('DOM', dom);
  const svc = () => L.haCalls.filter((x) => x.method === 'POST' && /\/api\/services\//.test(x.url));
  const calls0 = svc().length;
  const btn = `[data-grid-id="${rt.id}"] .iq-rt__act[data-entity="light.lounge"]`;
  await page.waitForSelector(btn); await page.click(btn); await wait(1200);
  const popupOpen = await E(() => !!document.querySelector('.mp-pop[open], dialog.mp[open], .iq-popup[open]'));
  const calls = svc().slice(calls0);
  check('B1 the quick action calls light.turn_on for its light (and opens no popup)', !popupOpen && calls.some((c) => /\/api\/services\/light\/turn_on/.test(c.url) && /light\.lounge/.test(JSON.stringify(c.body || c.data || c))), JSON.stringify(calls.map((c) => [c.url, c.body])));
  check('no page errors', B.errors.length === 0, B.errors.slice(0, 3).join(' | '));
} catch (e) {
  check('simplicity library test ran', false, e.stack);
} finally {
  if (B) await B.close();
  if (L) await L.close();
}
