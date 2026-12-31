/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// NO ROOMS FROM HOME ASSISTANT: the generator (and the first-run wizard, which uses the same form) is never a dead end.
//   1  HA refuses the discovery template (HTTP 400): the answer says areas_read false with the reason; the devices are still listed
//   2  the generator explains it (with the code), offers Read again, preselects the Simple design with the page "Other" — it can create
//   3  the IniqDash design says it needs rooms (not "Choose at least one room")
//   4  Read again after HA recovers: the rooms are there, the notice is gone
//   5  HA answers, but has no area with devices: a different explanation (add areas in HA), and Create still makes a dashboard
import { live, liveBrowser, AREAS } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

let L, B;
try {
  L = await live();
  Object.assign(AREAS, { salon: 'Salon' });
  L.setEntity('light.salon_main', 'on', { name: 'Main Light', f: 0, area: 'salon' });
  L.setEntity('light.loose', 'off', { name: 'Loose Lamp', f: 0 });
  L.setEntity('sensor.salon_temp', '21.4', { name: 'Salon Temperature', unit: '°C', dc: 'temperature', area: 'salon' });

  // ---- 1
  L.ha.templateStatus = 400;
  const me = L.client(); await me.login();
  const d = await (await me.send('GET', '/api/ha_entities.php?fresh=1')).json();
  check('1 · HA refuses the area discovery: the answer says so (areas_read false, http_400) and still lists the devices',
    d.ok && d.connected && d.areas_read === false && d.areas_error === 'http_400' && d.areas.length === 0 && d.entities.length >= 3, JSON.stringify({ ...d, entities: d.entities.length }));

  // ---- 2
  B = await liveBrowser(L, { viewport: { width: 1400, height: 1000 } });
  const p = B.page, E = (fn, a) => p.evaluate(fn, a), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(`${L.base}/editor.html`); await p.waitForFunction(() => window.editor, null, { timeout: 20000 }); await wait(600);
  await E(() => window.editor.setEditing(true)); await wait(300);
  await p.click('[data-k=more]'); await p.click('[data-k=dashboards]'); await p.waitForSelector('[data-k=dash-generate]');
  await p.click('[data-k=dash-generate]');
  await p.waitForSelector('[data-k=gen-norooms]', { timeout: 15000 });
  const s2 = await E(() => ({ note: document.querySelector('[data-k=gen-norooms]').innerText, style: document.querySelector('[data-k=gen-style]').value,
    other: document.querySelector('[data-k=gen-other]')?.checked, reread: !!document.querySelector('[data-k=gen-reread]'), areas: document.querySelectorAll('[data-k=gen-area]').length,
    err: document.querySelector('[data-k=gen-preview] .ef-err')?.textContent || '', create: !document.querySelector('[data-k=gen-create]')?.disabled }));
  check('2 · the generator explains it (did not share its rooms, HTTP 400), offers Read again, and preselects Simple with "Other": it can create',
    /did not share its rooms/.test(s2.note) && /HTTP 400/.test(s2.note) && s2.reread && s2.style === 'simple' && s2.other === true && s2.areas === 0 && !s2.err && s2.create, JSON.stringify(s2));
  await p.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/wizard-no-rooms.png` : '/dev/null' }).catch(() => {});

  // ---- 3
  await p.selectOption('[data-k=gen-style]', 'iniq'); await wait(300);
  const s3 = await E(() => document.querySelector('[data-k=gen-preview] .ef-err')?.textContent || '');
  check('3 · the IniqDash design says it needs rooms and how to go on (not "Choose at least one room")', /needs rooms/.test(s3) && /Simple/.test(s3), s3);

  // ---- 4
  L.ha.templateStatus = 0;
  await p.click('[data-k=gen-reread]'); await p.waitForSelector('[data-k=gen-area]', { timeout: 15000 });
  const s4 = await E(() => ({ areas: [...document.querySelectorAll('[data-k=gen-area]')].map((c) => c.value), note: !!document.querySelector('[data-k=gen-norooms]') }));
  check('4 · Read again after Home Assistant answers: the room is there and the notice is gone', s4.areas.join() === 'salon' && !s4.note, JSON.stringify(s4));

  // ---- 5
  for (const k of Object.keys(AREAS)) delete AREAS[k];
  L.setEntity('light.salon_main', 'on', { name: 'Main Light', f: 0 });
  L.setEntity('sensor.salon_temp', '21.4', { name: 'Salon Temperature', unit: '°C', dc: 'temperature' });
  // (no Read again button while rooms are on screen: open the generator afresh)
  await p.keyboard.press('Escape'); await wait(300);
  await p.click('[data-k=more]'); await p.click('[data-k=dashboards]'); await p.waitForSelector('[data-k=dash-generate]');
  await p.click('[data-k=dash-generate]');
  await p.waitForSelector('[data-k=gen-norooms]', { timeout: 15000 });
  const s5 = await E(() => ({ note: document.querySelector('[data-k=gen-norooms]').innerText, style: document.querySelector('[data-k=gen-style]').value, err: document.querySelector('[data-k=gen-preview] .ef-err')?.textContent || '' }));
  check('5 · HA has no area with devices: told to add areas in Home Assistant, and the Simple design still makes a dashboard',
    /no rooms with devices yet/.test(s5.note) && /Areas, labels & zones/.test(s5.note) && s5.style === 'simple' && !s5.err, JSON.stringify(s5));
  await p.click('[data-k=gen-create]');
  await p.waitForURL((u) => /[?&]d=d[0-9a-f]{16}/.test(String(u)), { timeout: 20000 });
  await p.waitForFunction(() => window.editor, null, { timeout: 20000 }); await wait(1200);
  const made = await E(() => window.editor.getModel().pages.map((x) => ({ name: x.name, n: (x.items || []).length })));
  check('…and Create makes it: a dashboard with a page "Other" holding the devices', made.some((x) => x.name === 'Other' && x.n > 0), JSON.stringify(made));
  check('no page errors', B.errors.length === 0, JSON.stringify(B.errors.slice(0, 3)));
} catch (e) {
  check('wizard-no-rooms test ran', false, e.stack || e.message);
} finally {
  if (B) await B.close();
  if (L) await L.close();
}
console.log('finished');
