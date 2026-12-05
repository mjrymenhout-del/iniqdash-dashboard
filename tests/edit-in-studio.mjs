/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// EDIT IN WIDGET STUDIO, through the REAL editor and server (fake Home Assistant):
//   A  a room tile → "Edit in Widget Studio": Studio opens on an unsaved copy whose every visible part is its own element (photo, shade,
//      name, subtitle, temperature, light button, open arrow), the temperature and the light button on the SAME entities; the original
//      is untouched while the copy is not saved
//   B  Save → "Use the Studio copy?" → Replace: the dashboard item is now that Studio widget, same place, its entities assigned; it
//      shows the live temperature, and its light button calls light.toggle on the room's light
//   C  a light (switch + brightness slider + lamp picture) → copy → Save → Not now: the dashboard is unchanged, the copy is in My Widgets
//   D  no page errors
// EDIT_STUDIO_EVIDENCE=<dir>: before / Studio / after screenshots.
import fs from 'node:fs';
import path from 'node:path';
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const EV = process.env.EDIT_STUDIO_EVIDENCE || null;
if (EV) fs.mkdirSync(EV, { recursive: true });
let L, B;
try {
  L = await live();
  L.setEntity('light.lounge', 'on', { name: 'Lounge', f: 0, scm: ['brightness'], brightness: 180 });
  L.setEntity('sensor.lounge_temp', '21.5', { name: 'Lounge temperature', unit: '°C', dc: 'temperature' });
  B = await liveBrowser(L, { viewport: { width: 1500, height: 1000 } }); const page = B.page;
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const E = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms) => page.waitForTimeout(ms);
  const clip = () => E(() => { const r = document.querySelector('.mg__item[data-grid-id="w1"]').getBoundingClientRect(); return { x: r.x - 4, y: r.y - 4, width: r.width + 8, height: r.height + 8 }; });
  const shot = async (name, full) => { if (EV) await page.screenshot({ path: path.join(EV, name), ...(full ? {} : { clip: await clip() }) }); };
  const place = async (type, config) => {
    await E(({ type, config }) => { const m = window.editor.getModel(); m.pages[0].items = [{ id: 'w1', type, config, layout: { desktop: { x: 1, y: 1, w: 4, h: 6 } } }]; const r = window.editor.setModel(m); if (!r.ok) throw new Error(JSON.stringify(r)); }, { type, config });
    await wait(3500);
    await E(() => window.editor.setEditing(true)); await wait(300);
    await E(() => window.editor.select('w1')); await wait(400);
  };
  const studio = () => E(() => { const d = [...document.querySelectorAll('dialog')].find((x) => x.studio); if (!d) return null; const s = d.studio.state();
    return { open: d.open, status: d.querySelector('.wst__status')?.textContent || '', name: s.def.name, comps: s.def.components.map((c) => ({ type: c.type, bound: !!c.binding, cfg: c.config })),
      slots: s.def.slots.map((x) => `${x.family}:${x.preview}`), props: s.def.properties.length, dirty: s.dirty, defId: s.defId }; });
  const item = () => E(() => { const it = window.editor.getModel().pages[0].items[0]; return { type: it.type, config: it.config }; });

  // ================================================================== A · room tile → Studio copy
  await place('roomtile', { name: 'Lounge', temperature: 'sensor.lounge_temp', image: 'assets/img/library/rooms/living-room.webp', actions: [{ id: 'a1', entity: 'light.lounge' }], design: 'simplicity' });
  await shot('1-roomtile-original.png');
  check('A1 a selected standard widget offers "Edit in Widget Studio"', !!(await page.$('[data-k=edit-in-studio]')));
  await page.click('[data-k=edit-in-studio]'); await page.waitForFunction(() => [...document.querySelectorAll('dialog')].some((x) => x.studio && x.open), null, { timeout: 15000 }); await wait(800);
  let s = await studio();
  await shot('2-roomtile-in-studio.png', true);
  const types = s.comps.map((c) => c.type);
  check('A2 Studio opens on an UNSAVED copy named after the widget', s.open && s.dirty && !s.defId && /Lounge \(Studio\)/.test(s.name), JSON.stringify({ name: s.name, dirty: s.dirty, defId: s.defId }));
  check('A3 every visible part is its own element: the photo, a surface, the name and subtitle texts, the room icon, the light button',
    types.includes('image') && types.includes('shape') && types.filter((t) => t === 'text').length >= 3 && types.includes('icon') && types.includes('button')
    && s.comps.some((c) => c.type === 'image' && c.cfg.image === 'assets/img/library/rooms/living-room.webp')
    && s.comps.some((c) => c.type === 'text' && c.cfg.text === 'Lounge') && s.comps.some((c) => c.type === 'text' && /Lights/.test(c.cfg.text || '')), JSON.stringify(types));
  check('A4 on the SAME entities: the temperature text is bound (to the temperature sensor), the light button to the light',
    s.comps.some((c) => c.type === 'text' && c.bound && c.cfg.mode === 'value') && s.comps.some((c) => c.type === 'button' && c.bound)
    && s.slots.includes('sensor:sensor.lounge_temp') && s.slots.includes('light:light.lounge'), JSON.stringify(s.slots));
  check('A5 the status says what was made', /Studio copy of Lounge: \d+ parts, 2 on its entities/.test(s.status), s.status);
  check('A6 the original is untouched while the copy is not saved', (await item()).type === 'roomtile');

  // ================================================================== B · Save → Replace
  await page.click('[data-k=wst-save]'); await page.waitForSelector('[data-k=studio-copy-replace]', { timeout: 10000 }); await wait(300);
  await shot('3-use-the-copy.png', true);
  await page.click('[data-k=studio-copy-replace]'); await wait(800);
  await page.click('[data-k=wst-close]'); await wait(600);
  const it = await item();
  check('B1 Replace: the dashboard item is now the saved Studio widget, its entities assigned (temperature sensor + light)',
    it.type === 'studio' && /^w[0-9a-f]{16}$/.test(it.config.definition || '') && Object.values(it.config.entities || {}).sort().join() === 'light.lounge,sensor.lounge_temp', JSON.stringify(it));
  await E(() => window.editor.setEditing(false)); await wait(2500);
  await shot('4-roomtile-replaced.png');
  const shown = await E(() => document.querySelector('.mg__item[data-grid-id="w1"]').textContent.replace(/\s+/g, ' '));
  check('B2 the copy shows the live temperature (with its "°") and the room name', /21\.5\s?°/.test(shown) && /Lounge/.test(shown), shown);
  const svc = () => L.haCalls.filter((x) => x.method === 'POST' && /\/api\/services\//.test(x.url));
  const before = svc().length;
  await page.locator('.mg__item[data-grid-id="w1"] .stw__c button').first().click(); await wait(1500);
  const calls = svc().slice(before);
  check('B3 its light button acts on the room light in Home Assistant', calls.some((c) => /light\/(toggle|turn_off|turn_on)/.test(c.url) && /light\.lounge/.test(c.body)), JSON.stringify(calls.map((c) => [c.url, c.body])));

  // ================================================================== C · light → copy → Not now
  await place('light', { entity: 'light.lounge', design: 'simplicity' });
  await page.click('[data-k=edit-in-studio]'); await page.waitForFunction(() => [...document.querySelectorAll('dialog')].some((x) => x.studio && x.open), null, { timeout: 15000 }); await wait(800);
  s = await studio();
  await shot('5-light-in-studio.png', true);
  const lt = s.comps.map((c) => c.type);
  check('C1 a light: its switch, its brightness slider and its lamp picture become elements on the light',
    s.comps.some((c) => c.type === 'toggle' && c.bound) && s.comps.some((c) => c.type === 'slider' && c.bound) && s.comps.some((c) => c.type === 'image' && /pendant/.test(c.cfg.image || '')), JSON.stringify(lt));
  await page.click('[data-k=wst-save]'); await page.waitForSelector('[data-k=studio-copy-later]', { timeout: 10000 }); await page.click('[data-k=studio-copy-later]'); await wait(500);
  const saved = await E(() => window.IniqStudioLibrary.list().map((w) => w.definition.meta.name));
  await page.click('[data-k=wst-close]'); await wait(400);
  check('C2 Not now: the dashboard keeps the original; the copy is in My Widgets', (await item()).type === 'light' && saved.some((n) => /Living Room \(Studio\)|Lounge \(Studio\)/.test(n)) && saved.length >= 2, JSON.stringify(saved));

  check('D no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  console.error(e); check('the test ran to the end', false, String(e));
} finally {
  if (B) await B.close(); if (L) await L.close();
}
