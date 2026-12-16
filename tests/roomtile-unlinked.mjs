/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// ROOM TILE without entities on the live server (Home Assistant connected): no sample humidity, temperature or lights
//   1  live server, nothing linked: the chips and the temperature are empty (a room without sensors showed 50 % · 20.0° · 1/2)
//   2  live server, a sensor linked: its own value shows, nothing sampled for the rest
//   3  outside the live server (showroom / design preview): the sample values stay
import { start, check } from './lib/harness.mjs';
const T = await start([['sensor.lounge_temp', '21.4', { name: 'Lounge temperature', unit: '°C', dc: 'temperature' }]]);
const page = await T.page();
await page.evaluate(() => window.MaisonRegistry.demoMarker(false));   // a showroom / design preview first
const shown = () => page.$eval('#w', (w) => ({ hum: w.querySelector('[data-k=humidity] b')?.textContent.trim() || '', lights: w.querySelector('[data-k=lights] b')?.textContent.trim() || '',
  all: w.textContent.replace(/\s+/g, ' ').trim() }));
await T.mount(page, 'roomtile', { name: 'Attic', design: 'iniq', subtitle: ' ' }, 300, 300);
const demo = await shown();
await page.evaluate(() => window.MaisonRegistry.demoMarker(true));
await T.mount(page, 'roomtile', { name: 'Attic', design: 'iniq', subtitle: ' ' }, 300, 300);
const empty = await shown();
check('1 · live server, nothing linked: no sample humidity, temperature or lights', !empty.hum && !empty.lights && !/20[.,]0|50\s*%|1\/2/.test(empty.all) && /Attic/.test(empty.all), JSON.stringify(empty));
await T.mount(page, 'roomtile', { name: 'Lounge', temperature: 'sensor.lounge_temp' }, 300, 300); await page.waitForTimeout(800);
const one = await shown();
check('2 · a linked sensor shows its own value, nothing sampled for the rest', /21[.,]4/.test(one.all) && !one.hum && !one.lights, JSON.stringify(one));
check('3 · outside the live server the sample values stay', /50/.test(demo.hum) && /1\/2/.test(demo.lights), JSON.stringify(demo));
check('no page errors', !(page.errors || []).length, (page.errors || []).join(' | '));
await T.close(); process.exit();
