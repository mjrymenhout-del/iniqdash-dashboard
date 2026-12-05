/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE GENERATOR IN THE INIQDASH DESIGN (components/editor/generate-iniq.js) and the IniqDash demo it makes (assets/demo/iniq.json):
//   1  the simulated home, every area: a valid dashboard — Home · Lights · Climate · Rooms · Meters · Security, a popup per room, design 'iniq'
//   2  a messy home (long, accented, duplicate names, '<' '>', unavailable entities, no weather, no people, no meters): valid; the pages it
//      has nothing for are left out; no link to a page that was not made
//   3  the Generate dialog: IniqDash is the preselected design; Create → a NEW dashboard in the IniqDash design, opened; a room card opens
//      its popup; the existing dashboard untouched
//   4  the shipped demo: valid, simulated, in the IniqDash design, every entity it uses exists in the simulated home
// Real PHP server, the simulated home (no Home Assistant is contacted).
import fs from 'node:fs';
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// ---- a messy home (fictional)
const AREAS = ['Salon', 'Cuisine', 'Chambre d’amis', 'Salle de bain — étage', 'Cave <privée> & cellier', 'Bureau', 'Bureau', 'Jardin', 'Garage', 'A room with a very long name that goes on and on and on']
  .map((name, i) => ({ id: `a${i}`, name }));
const E = (id, domain, name, areaId, dc = null, state = 'on', unit = null) => ({ id, domain, name, state, unit, dc, area: null, areaId });
const ents = [];
AREAS.forEach((a, i) => {
  for (let k = 0; k < 3; k++) ents.push(E(`light.a${i}_l${k}`, 'light', `${a.name} lampe ${k} — un nom vraiment très long pour un plafonnier`, a.id, null, k ? 'off' : 'on'));
  ents.push(E(`sensor.a${i}_temp`, 'sensor', `${a.name} température`, a.id, 'temperature', String(19 + i / 10), '°C'), E(`sensor.a${i}_hum`, 'sensor', `${a.name} humidité`, a.id, 'humidity', '50', '%'));
  if (i % 3 === 0) ents.push(E(`climate.a${i}`, 'climate', `${a.name} thermostat`, a.id, null, 'heat'), E(`humidifier.a${i}`, 'humidifier', `${a.name} humidifier`, a.id, null, 'on'));
  if (i % 4 === 0) ents.push(E(`media_player.a${i}`, 'media_player', `${a.name} enceinte`, a.id, null, 'idle'), E(`switch.a${i}_plug`, 'switch', `${a.name} prise`, a.id));
  if (i % 5 === 0) ents.push(E(`binary_sensor.a${i}_door`, 'binary_sensor', `${a.name} porte`, a.id, 'door', 'off'), E(`binary_sensor.a${i}_motion`, 'binary_sensor', `${a.name} mouvement`, a.id, 'motion', 'unavailable'));
  if (i === 7) ents.push(E('fan.garden', 'fan', 'Ventilateur', a.id, null, 'off'), E('camera.garden', 'camera', 'Caméra jardin', a.id, null, 'idle'));
});
const messy = { ok: true, configured: true, connected: true, entities: ents, areas: AREAS };

let L, B;
try {
  L = await live({ configureHa: false });                 // no Home Assistant: the dialog offers the simulated home
  B = await liveBrowser(L, { viewport: { width: 1440, height: 900 } }); const p = B.page;
  const me = L.client(); await me.login();
  const api = async (method, url, body) => (method === 'GET' ? await me.send('GET', url) : await me.post(url, body)).json();
  const mine = { version: 3, app: { id: 'mine', startPage: 'p', navigation: {} }, pages: [{ id: 'p', name: 'Mine', nav: true, items: [] }] };
  const myId = (await api('POST', '/api/dashboards.php', { action: 'create', name: 'My home', dashboard: mine })).entry.id;
  const myRev = (await api('GET', `/api/dashboards.php?id=${myId}`)).revision;
  await p.goto(`${L.base}/?d=${myId}`); await p.waitForFunction(() => window.editor && window.IniqGenerateIniq, null, { timeout: 25000 });
  const ev = (f, a) => p.evaluate(f, a);
  const gen = (d) => ev((d) => {
    const R = window.MaisonRegistry;
    try {
      const g = window.IniqGenerateIniq.build(d, R, { areas: d.areas.map((a) => a.id) }); g.dashboard.app.simulated = true;
      const v = window.MaisonModel.validate(g.dashboard, R), m = g.dashboard;
      const pageIds = new Set(m.pages.map((x) => x.id)), popIds = new Set(m.popups.map((x) => x.id));
      const links = [];
      JSON.stringify(m, (k, x) => { if ((k === 'page' || k === 'actionPage' || k === 'menuPage') && typeof x === 'string') links.push(['page', x]); if (k === 'popup' && typeof x === 'string') links.push(['popup', x]); return x; });
      const broken = links.filter(([t, x]) => (t === 'page' ? !pageIds.has(x) : !popIds.has(x)));
      const designs = [...m.pages, ...m.popups].flatMap((x) => x.items).filter((i) => i.config && i.config.design !== undefined).every((i) => i.config.design === 'iniq');
      return { ok: v.ok, errors: (v.errors || []).slice(0, 4), pages: m.pages.filter((x) => x.nav).map((x) => x.id), popups: m.popups.length, rooms: g.summary.rooms.length, design: m.app.design, designs, broken: broken.slice(0, 5) };
    } catch (e) { return { thrown: e.message, problems: (e.problems || []).slice(0, 4) }; }
  }, d);

  // ---- 1 · the simulated home
  const sim = await ev(async () => (await fetch('api/ha_entities.php?fresh=1', { headers: { 'X-IniqDash-Simulated': '1' } })).json());
  const r1 = await gen(sim);
  check('1 · the simulated home: a valid dashboard — Home · Lights · Climate · Rooms · Meters · Security, a popup per room, the IniqDash design everywhere, no broken link',
    r1.ok && r1.pages.join() === 'home,lights,climate,rooms,meters,security' && r1.popups === r1.rooms && r1.rooms >= 10 && r1.design === 'iniq' && r1.designs && !r1.broken.length, JSON.stringify(r1));

  // ---- 2 · a messy home
  const r2 = await gen(messy);
  check('2 · a messy home (long, accented, duplicate, "<…>" names; unavailable sensors; a humidifier): valid, one popup per room, no link to a missing page',
    r2.ok && r2.popups === AREAS.length && !r2.broken.length && r2.design === 'iniq', JSON.stringify(r2));
  check('…pages only for what the home has: no Meters (no meter), Security (doors, a camera) and Climate are made', !r2.pages.includes('meters') && r2.pages.includes('security') && r2.pages.includes('climate'), JSON.stringify(r2.pages));
  const r3 = await gen({ ...messy, entities: messy.entities.filter((e) => e.domain === 'sensor') });
  check('…a home of sensors only: Home and Rooms, still valid', r3.ok && r3.pages.join() === 'home,rooms', JSON.stringify(r3));
  const r4 = await gen({ ...messy, entities: [] });
  check('…nothing at all: a clear message, nothing made', !!r4.thrown && /room/i.test(r4.thrown), JSON.stringify(r4));

  // ---- 3 · the Generate dialog
  await ev(() => window.editor.setEditing(true)); await wait(400);
  await p.click('[data-k=more]'); await p.click('[data-k=dashboards]'); await p.waitForSelector('[data-k=dash-generate]'); await p.click('[data-k=dash-generate]');
  await p.waitForSelector('[data-k=gen-sim]', { timeout: 15000 }); await p.click('[data-k=gen-sim]'); await p.waitForSelector('[data-k=gen-area]', { timeout: 15000 }); await wait(800);
  const form = await ev(() => ({ style: document.querySelector('[data-k=gen-style]').value, designHidden: document.querySelector('[data-k=gen-design-row]').hidden,
    preview: document.querySelector('[data-k=gen-preview]').textContent, can: !document.querySelector('[data-k=gen-create]').disabled }));
  check('3 · the Generate dialog preselects IniqDash (the widget design choice is not shown for it) and previews the pages and rooms',
    form.style === 'iniq' && form.designHidden && /Rooms/.test(form.preview) && /Security/.test(form.preview) && form.can, JSON.stringify(form));
  await p.fill('[data-k=gen-name]', 'Generated IniqDash');
  await Promise.all([p.waitForURL((u) => /[?&]d=d[0-9a-f]{16}/.test(String(u)) && !String(u).includes(myId), { timeout: 25000 }), p.click('[data-k=gen-create]')]);
  await p.waitForFunction(() => window.editor && window.editor.getModel().app.design === 'iniq', null, { timeout: 25000 }); await wait(2500);
  const made = await ev(() => ({ id: window.editor.getModel().app.id, design: document.querySelector('[data-dash-skin="iniq"]') !== null, pages: window.editor.getModel().pages.filter((x) => x.nav).length }));
  check('…Create makes a NEW dashboard in the IniqDash design and opens it', made.id === 'iniqdash' && made.design && made.pages >= 5, JSON.stringify(made));
  await ev(() => { window.editor.setEditing(false); window.editor.go('rooms'); }); await wait(2000);
  await p.click('[data-grid-id^="rooms-"]:not([data-grid-id="rooms-head"]) .iq-rt'); await wait(1500);
  const pop = await ev(() => { const el = document.querySelector('.mpop__panel'); return el ? { open: true, tabs: el.querySelectorAll('.mtabs__tab, [role=tab]').length } : { open: false }; });
  check('…a room card opens its popup, with its tabs', pop.open && pop.tabs >= 2, JSON.stringify(pop));
  const after = await api('GET', `/api/dashboards.php?id=${myId}`);
  check('…the existing dashboard is untouched', after.revision === myRev && after.dashboard.pages[0].name === 'Mine');

  // ---- 4 · the shipped IniqDash demo
  const demo = JSON.parse(fs.readFileSync(new URL('../assets/demo/iniq.json', import.meta.url), 'utf8'));
  const d4 = await ev((d) => { const v = window.MaisonModel.validate(structuredClone(d), window.MaisonRegistry);
    const ents = new Set(); JSON.stringify(d, (k, x) => { if (typeof x === 'string' && /^(light|switch|fan|sensor|binary_sensor|climate|select|alarm_control_panel|weather|calendar|person|media_player|sun|scene)\.[a-z0-9_]+$/.test(x)) ents.add(x); return x; });
    return { ok: v.ok, errors: (v.errors || []).slice(0, 4), simulated: d.app.simulated, design: d.app.design, ents: [...ents] }; }, demo);
  const known = new Set(sim.entities.map((e) => e.id));
  const missing = d4.ents.filter((x) => !known.has(x));
  check('4 · the shipped IniqDash demo: valid, simulated, the IniqDash design, every entity it uses exists in the simulated home',
    d4.ok && d4.simulated === true && d4.design === 'iniq' && !missing.length, JSON.stringify({ ...d4, ents: d4.ents.length, missing }));
  check('no page errors', B.errors.length === 0, JSON.stringify(B.errors.slice(0, 3)));
} catch (e) {
  check(`generate-iniq test ran ${e.message}`, false);
} finally {
  if (B) await B.close();
  if (L) await L.close();
}
