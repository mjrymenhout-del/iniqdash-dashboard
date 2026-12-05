/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// ROOM OVERVIEW (Room tile variant 'scene') on the Simplicity showcase with the simulated home, through the real dashboard:
//   V1  the Home hero is the Overview: big temperature, humidity and lights chips, device bubbles, the thermostat gauge
//   V2  each bubble has its library ANIMATION; a device that is on runs it (its bubble lit), one that is off does not
//   V3  a bubble press switches the device (a light) in the simulated home — and back
//   V4  the thermostat: + twice raises the target by two steps in Home Assistant (one request after the pause); the gauge follows
//   V5  the room popup : a photo header with humidity · the temperature · lights on; its first tab ACTIVE NOW (live
//       cards, each device's animation in its tile, a switch / the thermostat's target); its Heating tab the clean full-panel gauge
//   E   no page errors
import fs from 'node:fs';
import path from 'node:path';
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
let L, B;
try {
  L = await live({ configureHa: false }); const c = L.client(); await c.login();
  B = await liveBrowser(L, { viewport: { width: 1440, height: 1000 } }); const p = B.page;
  const errors = []; p.on('pageerror', (e) => errors.push(String(e)));
  const model = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/demo/simplicity-showcase.json'), 'utf8'));
  const r = await (await c.post('/api/dashboards.php', { action: 'create', name: 'Overview test', dashboard: model })).json();
  await p.goto(`${L.base}/?d=${r.entry.id}`);
  await p.waitForFunction(() => window.editor && window.editor.viewing() && window.IniqHA.simulated(), null, { timeout: 25000 });
  await p.evaluate(() => window.editor.go('home')); await p.waitForTimeout(3000);
  const E = (fn, a) => p.evaluate(fn, a), wait = (ms) => p.waitForTimeout(ms);
  const HERO = '.iq-rt[data-variant="scene"]';
  const v1 = await E((H) => { const h = document.querySelector(H); if (!h) return null; return { temp: h.querySelector('.iq-rt__hv').textContent, hum: !h.querySelector('.iq-rt__chip[data-k="humidity"]').hidden,
    lights: !h.querySelector('.iq-rt__chip[data-k="lights"]').hidden, bubbles: h.querySelectorAll('.iq-rt__dev').length, th: !h.querySelector('.iq-rt__th').hidden, target: h.querySelector('.iq-rt__tx2').textContent }; }, HERO);
  check('V1 the Home hero is the Overview: big temperature, humidity and lights chips, 5 device bubbles, the thermostat gauge', !!v1 && /\d°$/.test(v1.temp) && v1.hum && v1.lights && v1.bubbles === 5 && v1.th && /\d°$/.test(v1.target), JSON.stringify(v1));
  const v2 = await E((H) => [...document.querySelectorAll(`${H} .iq-rt__dev`)].map((b) => ({ on: b.dataset.on, anim: !!b.querySelector('.iqan-host'), run: b.querySelector('.iqan-host')?.dataset.anim || '' })), HERO);
  check('V2 every bubble has a library animation; those of devices that are on run (active)', v2.every((b) => b.anim) && v2.filter((b) => b.on === 'true').every((b) => /"active":true/.test(b.run)), JSON.stringify(v2.map((b) => [b.on, /"active":true/.test(b.run)])));
  // V3 a bubble press: the ceiling light
  const l0 = await E(() => window.IniqHA.get('light.demo_living_ceiling')?.state);
  await p.click(`${HERO} .iq-rt__dev:nth-child(2)`);
  await p.waitForFunction((was) => window.IniqHA.get('light.demo_living_ceiling')?.state !== was, l0, { timeout: 10000 }).catch(() => {});
  const l1 = await E(() => window.IniqHA.get('light.demo_living_ceiling')?.state);
  await wait(600); const lit = await E((H) => document.querySelector(`${H} .iq-rt__dev:nth-child(2)`).dataset.on, HERO);
  await p.click(`${HERO} .iq-rt__dev:nth-child(2)`);
  await p.waitForFunction((was) => window.IniqHA.get('light.demo_living_ceiling')?.state !== was, l1, { timeout: 10000 }).catch(() => {});
  const l2 = await E(() => window.IniqHA.get('light.demo_living_ceiling')?.state);
  check('V3 a bubble press switches the light in the simulated home, the bubble follows, and back', l0 !== l1 && l2 === l0 && lit === String(l1 === 'on'), JSON.stringify({ l0, l1, l2, lit }));
  // V4 the thermostat
  const t0 = await E(() => Number(window.IniqHA.get('climate.demo_living')?.attrs?.target_temperature));
  await p.click(`${HERO} .iq-rt__tbtn[data-d="1"]`); await wait(150); await p.click(`${HERO} .iq-rt__tbtn[data-d="1"]`);
  const shown = await E((H) => document.querySelector(`${H} .iq-rt__tx2`).textContent, HERO);
  await p.waitForFunction((was) => Number(window.IniqHA.get('climate.demo_living')?.attrs?.target_temperature) !== was, t0, { timeout: 10000 }).catch(() => {});
  const t1 = await E(() => Number(window.IniqHA.get('climate.demo_living')?.attrs?.target_temperature));
  check('V4 + twice: the gauge shows the new target at once, then Home Assistant takes it (two steps up, one request)', Math.abs(t1 - (t0 + 1)) < 0.01 && shown === `${(t0 + 1).toFixed(1)}°`, JSON.stringify({ t0, t1, shown }));
  // V5 the popup
  await p.evaluate(() => window.editor.openPopup('p-room-living')); await wait(2500);
  const pop = await E(() => { const tabs = [...document.querySelectorAll('.mpop [role=tab]')].map((t) => t.textContent.trim()); const sel = document.querySelector('.mpop [role=tab][aria-selected="true"]')?.textContent.trim();
    const cards = [...document.querySelectorAll('.mpop .iq-rt[data-variant="active"] .iq-rt__nc')];
    return { tabs, sel, cards: cards.length, anim: cards.every((c) => c.querySelector('.iqan-host')), sw: cards.filter((c) => c.querySelector('.iq-rt__sw')).length, th: cards.some((c) => c.querySelector('.iq-rt__np')),
      facts: document.querySelectorAll('.mpop .mpop__fact').length }; });
  await E(() => [...document.querySelectorAll('.mpop [role=tab]')].find((t) => t.textContent.trim() === 'Heating').click()); await wait(1500);
  const heat = await E(() => { const cw = [...document.querySelectorAll('.mpop .cw, .mpop [data-widget="climate"], .mpop .iq-cl')].find((x) => x.offsetParent); const st = document.querySelector('.mpop [data-variant="dial"]');
    return { dial: !!st && !!st.offsetParent, img: !!document.querySelector('.mpop [data-variant="dial"] img[src*="library"]') && [...document.querySelectorAll('.mpop [data-variant="dial"] img')].some((i) => i.offsetParent && i.naturalWidth) }; });
  check('V5 the room popup: header facts (humidity · temperature · lights on), opens on Active now — live cards with animations, switches and the thermostat target; Heating = the clean gauge', pop.sel === 'Active' && pop.facts >= 3 && pop.cards >= 4 && pop.anim && pop.sw >= 3 && pop.th && heat.dial && !heat.img, JSON.stringify({ pop, heat }));
  check('E no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  console.error(e); check('the test ran to the end', false, String(e));
} finally {
  if (B) await B.close(); if (L) await L.close();
}
