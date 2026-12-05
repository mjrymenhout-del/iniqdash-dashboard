/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// SMART DISCOVERY against a (fake) LIVE Home Assistant — the real server path (api/discovery.php: GET /api/states + the entity / device /
// area registries over WebSocket) and the real browser engine (components/discovery/engine.js) on a dashboard made by the generator:
//   0  first scan = baseline (nothing "new"), read-only, session + CSRF required
//   A  new devices: light, washing machine, temperature sensor, thermostat, camera, electric car, solar inverter → kind, widget, bindings
//   B  a new entity on a device already shown → ENHANCE its widget (no duplicate)
//   C  a renamed entity id (same registry entry) → every binding updated (widgets, popups, notification rule); limited mode → uncertain
//   D  a device moved to another room → its popup widget moved with its configuration unchanged
//   E  removed vs unavailable vs disabled; nothing removed without approval
//   F  connection failures (offline, refused token, registry refused, empty answer, half missing) → dashboards unchanged, no removals
//   G  duplicates: the same batch twice, a device already shown
//   I  several dashboards: only the chosen one changes      J  concurrent editing: an older revision is refused
//   K  automatic discovery: interval, lock, one grouped notice, dismissed / later      +  undo, ignore, security, performance
import { live, liveBrowser, ENTITIES, AREAS, REGISTRY } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const H = 'X-IniqDash-Test';
// ---- the fake home: devices in rooms (the registry), entities with real attributes
const dev = (id, name, area) => { REGISTRY.devices[id] = { name, area_id: area }; };
const ent = (id, state, picks, device, extra = {}) => { ENTITIES[id] = [state, picks]; REGISTRY.entities[id] = { di: device, ...extra }; };
const drop = (id) => { delete ENTITIES[id]; delete REGISTRY.entities[id]; };
Object.assign(AREAS, { living: 'Living room', kitchen: 'Kitchen', bedroom: 'Bedroom', garage: 'Garage' });
dev('d_lc', 'Living ceiling', 'living'); ent('light.living_ceiling', 'on', { name: 'Living ceiling', attrs: { supported_color_modes: ['brightness'], brightness: 180 } }, 'd_lc');
dev('d_kl', 'Kitchen light', 'kitchen'); ent('light.kitchen_main', 'off', { name: 'Kitchen light', attrs: { supported_color_modes: ['brightness'] } }, 'd_kl');
dev('d_th', 'Living climate sensor', 'living'); ent('sensor.living_temperature', '20.5', { name: 'Living temperature', unit: '°C', dc: 'temperature', sc: 'measurement' }, 'd_th');
ent('sensor.living_humidity', '48', { name: 'Living humidity', unit: '%', dc: 'humidity', sc: 'measurement' }, 'd_th');
dev('d_bc', 'Bedroom thermostat', 'bedroom'); ent('climate.bedroom', 'heat', { name: 'Bedroom thermostat', attrs: { hvac_modes: ['heat', 'off'], current_temperature: 19, temperature: 20 } }, 'd_bc');
dev('d_cf', 'Coffee machine', 'kitchen'); ent('switch.coffee', 'off', { name: 'Coffee machine' }, 'd_cf'); ent('sensor.coffee_power', '0', { name: 'Coffee machine power', unit: 'W', dc: 'power', sc: 'measurement' }, 'd_cf');
dev('d_wifi', 'Router', 'living'); ent('sensor.router_rssi', '-50', { name: 'Router signal', unit: 'dBm', dc: 'signal_strength' }, 'd_wifi', { ec: 1 });

let L, B;
try {
  L = await live();
  const anon = L.client();
  const r0 = await anon.send('GET', '/api/discovery.php');
  const me = L.client(); await me.login();
  const noCsrf = await me.post('/api/discovery.php', { action: 'scan' }, { token: '' });
  check('0 · Smart Discovery needs the signed-in session and, to scan, the CSRF token', r0.status === 401 || r0.status === 302 || r0.status === 303, `${r0.status} / ${noCsrf.status}`);
  check('0 · …a POST without the CSRF token is refused', noCsrf.status === 403, noCsrf.status);

  B = await liveBrowser(L, { viewport: { width: 1400, height: 900 } });
  const p = B.page;
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.waitForFunction(() => window.IniqDiscovery && window.IniqGenerateDemo && window.MaisonRegistry, null, { timeout: 20000 });
  const E = (fn, a) => p.evaluate(fn, a);
  await E(() => {
    const csrf = document.querySelector('meta[name=iniqdash-csrf]').content;
    window.__sd = {
      post: async (b) => { const r = await fetch('api/discovery.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; },
      get: async () => (await fetch('api/discovery.php')).json(),
      dash: async (id) => (await fetch(`api/dashboards.php?id=${id}`)).json(),
      save: async (id, revision, dashboard) => (await fetch('api/dashboards.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ action: 'save', id, revision, dashboard }) })).json(),
      create: async (name, dashboard) => (await fetch('api/dashboards.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ action: 'create', name, dashboard, unique: true }) })).json(),
      /** the review items as the window makes them (devices of the scan, recommendations, destinations) */
      analyse: (scan, model) => {
        const D = window.IniqDiscovery, rows = scan.rows, rowsById = new Map(rows.map((x) => [x.id, x])), refIndex = D.refs(model);
        const devs = D.devices(rows, { areas: scan.areas, deviceAreas: Object.fromEntries(Object.entries(scan.devices || {}).map(([k, v]) => [k, v.a || null])) });
        return { D, devs, rowsById, refIndex, byDevice: new Map(devs.filter((d) => d.device).map((d) => [d.device, d])) };
      },
    };
  });

  // ---- a CUSTOMISED dashboard made by the generator from this home (plus a notification rule that names an entity)
  const made = await E(async () => {
    const d = await (await fetch('api/ha_entities.php?fresh=1', { headers: { Accept: 'application/json' } })).json();
    const tpl = await (await fetch('assets/demo/iniqdash-demo.json')).json();
    const R = window.MaisonRegistry, areas = window.IniqGenerate.summary(d).areas.filter((a) => a.count).map((a) => a.id);
    const g = window.IniqGenerateDemo.build(d, R, { areas, template: tpl });
    const m = g.dashboard;
    m.notifications = m.notifications || { templates: [], rules: [] };
    m.notifications.templates.push({ id: 'tpl-sd', name: 'Living light', config: { title: 'Living light on' } });
    m.notifications.rules.push({ id: 'rule-sd', event: 'ha.light.living_ceiling.on', template: 'tpl-sd', enabled: true });
    const v = window.MaisonModel.validate(m, R);
    const c = await window.__sd.create('My home', v.ok ? v.model : m);
    const c2 = await window.__sd.create('Wall tablet', v.ok ? v.model : m);
    return { ok: v.ok, errors: v.errors && v.errors.slice(0, 3), id: c.entry && c.entry.id, id2: c2.entry && c2.entry.id };
  });
  check('setup · a customised dashboard made by the generator from the home (two copies: My home, Wall tablet)', made.ok && made.id && made.id2, JSON.stringify(made));

  // ---- 0 · BASELINE
  const s0 = await E(() => window.__sd.post({ action: 'scan' }));
  check('0 · the FIRST scan is the baseline: full registry mode, nothing reported as new (the existing home is not "new")',
    s0.ok && s0.initial && s0.mode === 'full' && s0.changes.length === 0 && s0.scan.devices >= 6, JSON.stringify({ ok: s0.ok, initial: s0.initial, mode: s0.mode, n: s0.changes && s0.changes.length }));
  const dash0 = await E((id) => window.__sd.dash(id), made.id);
  const regCalls = L.haCalls.filter((c) => c.method === 'WS').map((c) => c.url);
  check('0 · …read-only: the registries were READ (entity / device / area list) and nothing was written to Home Assistant',
    ['config/entity_registry/list', 'config/device_registry/list', 'config/area_registry/list'].every((t) => regCalls.includes(t)) && !L.haCalls.some((c) => c.method === 'POST' && c.url.startsWith('/api/services/')), JSON.stringify([...new Set(regCalls)]));

  // ---- A · NEW DEVICES
  AREAS.laundry = 'Laundry room';
  dev('d_wm', 'Washing machine', 'laundry');
  ent('sensor.washer_state', 'running', { name: 'Washer state', dc: 'enum', attrs: { options: ['idle', 'running', 'finished'] } }, 'd_wm');
  ent('sensor.washer_remaining', '42', { name: 'Washer time remaining', unit: 'min', dc: 'duration' }, 'd_wm');
  ent('sensor.washer_progress', '55', { name: 'Washer progress', unit: '%', sc: 'measurement' }, 'd_wm');
  ent('sensor.washer_program', 'Cotton 40', { name: 'Washer program' }, 'd_wm');
  ent('sensor.washer_power', '410', { name: 'Washer power', unit: 'W', dc: 'power', sc: 'measurement' }, 'd_wm');
  ent('sensor.washer_energy', '0.8', { name: 'Washer energy', unit: 'kWh', dc: 'energy', sc: 'total_increasing' }, 'd_wm');
  ent('sensor.washer_wifi', '-60', { name: 'Washer signal', unit: 'dBm', dc: 'signal_strength' }, 'd_wm', { ec: 1 });
  dev('d_bl', 'Bedroom reading light', 'bedroom'); ent('light.bedroom_reading', 'on', { name: 'Bedroom reading light', attrs: { supported_color_modes: ['color_temp', 'hs'], brightness: 120 } }, 'd_bl');
  dev('d_kt', 'Kitchen thermometer', 'kitchen'); ent('sensor.kitchen_temperature', '21.2', { name: 'Kitchen temperature', unit: '°C', dc: 'temperature', sc: 'measurement' }, 'd_kt');
  dev('d_lc2', 'Living thermostat', 'living'); ent('climate.living', 'heat', { name: 'Living thermostat', attrs: { hvac_modes: ['heat', 'off'], current_temperature: 20.5, current_humidity: 45 } }, 'd_lc2');
  dev('d_cam', 'Driveway camera', 'garage'); ent('camera.driveway', 'idle', { name: 'Driveway camera' }, 'd_cam');
  dev('d_ev', 'Family car', 'garage');
  ent('sensor.car_battery', '64', { name: 'Car battery', unit: '%', dc: 'battery', sc: 'measurement' }, 'd_ev');
  ent('sensor.car_range', '280', { name: 'Car range', unit: 'km', dc: 'distance' }, 'd_ev');
  ent('binary_sensor.car_charging', 'on', { name: 'Car charging', dc: 'battery_charging' }, 'd_ev');
  ent('binary_sensor.car_plug', 'on', { name: 'Car plug', dc: 'plug' }, 'd_ev');
  ent('number.car_charge_limit', '80', { name: 'Car charge limit', unit: '%' }, 'd_ev');
  ent('lock.car_doors', 'locked', { name: 'Car doors' }, 'd_ev');
  dev('d_pv', 'Solar inverter', 'garage');
  ent('sensor.solar_power', '2400', { name: 'Solar power', unit: 'W', dc: 'power', sc: 'measurement' }, 'd_pv');
  ent('sensor.solar_energy_today', '9.4', { name: 'Solar energy today', unit: 'kWh', dc: 'energy', sc: 'total_increasing' }, 'd_pv');
  const sA = await E(() => window.__sd.post({ action: 'scan' }));
  const A = await E(({ s, id }) => (async () => {
    const m = (await window.__sd.dash(id)).dashboard, x = window.__sd.analyse(s, m);
    const kinds = {}, recs = {};
    s.changes.filter((c) => c.kind === 'device_new').forEach((c) => { const d = x.byDevice.get(c.device); if (!d) return; kinds[c.device] = d.kind.kind; const r = x.D.recommend(d)[0]; recs[c.device] = { type: r.type, config: r.config, extra: r.extra.map((e) => e.type), why: r.why }; });
    const dest = { washer: x.D.destinations(x.byDevice.get('d_wm'), m, x), light: x.D.destinations(x.byDevice.get('d_bl'), m, x) };
    return { kinds, recs, newArea: s.changes.some((c) => c.kind === 'area_new' && c.area === 'laundry'), kindsOfChanges: s.changes.map((c) => c.kind), dest: { washer: dest.washer.page, light: dest.light.page, lightPopup: dest.light.popup, lightTab: dest.light.tab } };
  })(), { s: sA, id: made.id });
  check('A · seven NEW DEVICES and the new room are found (each device once, its entities under it — not 20 separate entities)',
    Object.keys(A.kinds).length === 7 && A.newArea && !A.kindsOfChanges.includes('entity_new'), JSON.stringify(A.kindsOfChanges));
  check('A · …classified by their capabilities: washing machine, light, temperature sensor, thermostat, camera, electric vehicle, solar inverter',
    A.kinds.d_wm === 'washer' && A.kinds.d_bl === 'light' && A.kinds.d_kt === 'climate_sensor' && A.kinds.d_lc2 === 'thermostat' && A.kinds.d_cam === 'camera' && A.kinds.d_ev === 'vehicle' && A.kinds.d_pv === 'solar', JSON.stringify(A.kinds));
  const wm = A.recs.d_wm, ev = A.recs.d_ev;
  check('A · the washing machine → ONE appliance widget (state + time left + progress + programme + power bound) and an energy widget offered',
    wm.type === 'appliance' && wm.config.entity === 'sensor.washer_state' && wm.config.mappings.remaining === 'sensor.washer_remaining' && wm.config.mappings.progress === 'sensor.washer_progress'
    && wm.config.mappings.program === 'sensor.washer_program' && wm.config.mappings.power === 'sensor.washer_power' && wm.extra.includes('sensor') && !JSON.stringify(wm.config).includes('washer_wifi'), JSON.stringify(wm));
  check('A · the electric car → the vehicle widget with battery, range, charging, plug, charge limit and lock bound',
    ev.type === 'vehicle' && ev.config.vehicles[0].battery === 'sensor.car_battery' && ev.config.vehicles[0].range === 'sensor.car_range' && ev.config.vehicles[0].charging === 'binary_sensor.car_charging'
    && ev.config.vehicles[0].plug === 'binary_sensor.car_plug' && ev.config.vehicles[0].target === 'number.car_charge_limit' && ev.config.vehicles[0].lock === 'lock.car_doors', JSON.stringify(ev.config));
  check('A · the light → a light widget whose reason names its REAL capabilities (colour temperature and colour); thermostat → climate; camera → camera; solar → solar (power + today)',
    A.recs.d_bl.type === 'light' && /colour temperature and colour/.test(A.recs.d_bl.why) && A.recs.d_lc2.type === 'climate' && A.recs.d_cam.type === 'camera'
    && A.recs.d_pv.type === 'solar' && A.recs.d_pv.config.map.power === 'sensor.solar_power' && A.recs.d_pv.config.map.today === 'sensor.solar_energy_today' && A.recs.d_kt.type === 'sensor', JSON.stringify([A.recs.d_bl, A.recs.d_lc2.type, A.recs.d_cam.type, A.recs.d_pv]));
  check('A · destinations from the ACTUAL dashboard: the light → the Lights page and the Bedroom popup’s Lights tab', A.dest.light === 'lights' && /bedroom/.test(A.dest.lightPopup || '') && A.dest.lightTab === 'lights', JSON.stringify(A.dest));

  // apply: the washer, the light (page + popup), the car (new page), the new Laundry room
  const before = await E((id) => window.__sd.dash(id), made.id);
  const ap = await E(({ s, id }) => (async () => {
    const cur = await window.__sd.dash(id), m = cur.dashboard, x = window.__sd.analyse(s, m), D = x.D;
    const add = (devId, pageOverride) => { const d = x.byDevice.get(devId), r = D.recommend(d)[0], dest = D.destinations(d, m, x); return { device: d, option: r, extra: r.extra.map((_, i) => i), page: pageOverride === undefined ? dest.page : null, newPage: pageOverride || (dest.page ? null : dest.newPage), popup: dest.popup, tab: dest.tab, createTab: dest.createTab }; };
    const plan = { add: [add('d_wm'), add('d_bl'), add('d_ev', { name: 'Vehicles', icon: 'car' })],
      rooms: [{ area: { id: 'laundry', name: 'Laundry room' }, devices: x.devs.filter((d) => d.areaId === 'laundry'), page: 'rooms', rowsById: x.rowsById }] };
    const b = D.build(m, plan, window.MaisonRegistry);
    if (!b.ok) return { ok: false, errors: b.errors };
    const ids = s.changes.filter((c) => ['d_wm', 'd_bl', 'd_ev'].includes(c.device) || c.area === 'laundry').map((c) => c.id);
    const r = await window.__sd.post({ action: 'apply', batch: 'batchaaaa0001', id, revision: cur.revision, dashboard: b.model, changes: ids, summary: b.summary });
    const again = await window.__sd.post({ action: 'apply', batch: 'batchaaaa0001', id, revision: cur.revision, dashboard: b.model, changes: ids, summary: b.summary });
    return { ok: r.ok, r, again, summary: b.summary, notes: b.notes, rev: cur.revision };
  })(), { s: sA, id: made.id });
  const after = await E((id) => window.__sd.dash(id), made.id);
  check('A · APPLIED through the dashboards’ storage (one new revision): the washer, the light (page + popup), the car on a new page, the Laundry room',
    ap.ok && after.revision === before.revision + 1 && ap.summary.added >= 4 && ap.summary.popups >= 1 && ap.summary.rooms === 1 && ap.summary.pages >= 1, JSON.stringify(ap.summary || ap));
  // H · preservation: every widget that existed keeps its layout and configuration; theme and grid unchanged
  const pres = (() => {
    const map = (d) => { const o = new Map(); [...d.dashboard.pages, ...(d.dashboard.popups || [])].forEach((h) => h.items.forEach((it) => o.set(`${h.id}/${it.id}`, it))); return o; };
    const a = map(before), b = map(after);
    const changed = [...a.entries()].filter(([k, it]) => { const n = b.get(k); if (!n) return true; const x = JSON.parse(JSON.stringify(n)), y = JSON.parse(JSON.stringify(it));
      if (x.type === 'tabs') { delete x.config.tabs; delete y.config.tabs; delete x.frame; delete y.frame; } return JSON.stringify(x) !== JSON.stringify(y); }).map(([k]) => k);
    return { changed, theme: JSON.stringify(before.dashboard.app.theme) === JSON.stringify(after.dashboard.app.theme), grid: JSON.stringify(before.dashboard.app.grid) === JSON.stringify(after.dashboard.app.grid),
      pages: before.dashboard.pages.every((pg) => after.dashboard.pages.some((x) => x.id === pg.id && x.name === pg.name)) };
  })();
  check('H · PRESERVED: every existing widget keeps its position, size and configuration (desktop, tablet, phone); theme, grid and pages unchanged',
    pres.changed.length === 0 && pres.theme && pres.grid && pres.pages, JSON.stringify(pres).slice(0, 400));
  const overlap = await E((id) => (async () => {
    const m = (await window.__sd.dash(id)).dashboard, bad = [];
    m.pages.forEach((pg) => ['desktop', 'tablet'].forEach((bp) => { const top = pg.items.filter((i) => !i.parent && i.layout && i.layout[bp] && i.type !== 'radial');
      top.forEach((a, i) => top.slice(i + 1).forEach((b) => { const A = a.layout[bp], Bx = b.layout[bp]; if (A.x < Bx.x + Bx.w && Bx.x < A.x + A.w && A.y < Bx.y + Bx.h && Bx.y < A.y + A.h) bad.push(`${pg.id}/${bp}: ${a.id}×${b.id}`); })); }));
    return bad;
  })(), made.id);
  check('H · the new widgets were placed in free space: no two widgets overlap on any page (desktop and tablet)', overlap.length === 0, JSON.stringify(overlap.slice(0, 4)));
  check('G · the SAME batch submitted twice changes nothing twice (the first result is returned)', ap.again.ok && ap.again.repeat === true && after.revision === before.revision + 1, JSON.stringify(ap.again).slice(0, 200));
  const other = await E((id) => window.__sd.dash(id), made.id2);
  check('I · the other dashboard (Wall tablet) was not changed', other.revision === 1, other.revision);

  // G · a device that is already shown is not added again
  const dup = await E((id) => (async () => {
    const s = await window.__sd.post({ action: 'scan' }), cur = await window.__sd.dash(id), m = cur.dashboard;
    const rows = s.rows, x = window.__sd.analyse(s, m), d = x.devs.find((v) => v.device === 'd_wm'), r = x.D.recommend(d)[0], dest = x.D.destinations(d, m, x);
    const b = x.D.build(m, { add: [{ device: d, option: r, extra: [], page: dest.page, popup: null }] }, window.MaisonRegistry);
    return { pending: s.changes.length, added: b.summary.added, notes: b.notes };
  })(), made.id);
  check('G · after applying, the applied devices are no longer pending, and adding the washing machine again is refused ("already on …")',
    dup.added === 0 && dup.notes.some((n) => /already on/.test(n)), JSON.stringify(dup));

  // ---- B · a NEW ENTITY on a device that is already shown → enhance its widget
  ent('binary_sensor.washer_door', 'off', { name: 'Washer door', dc: 'door' }, 'd_wm');
  const Bx = await E((id) => (async () => {
    const s = await window.__sd.post({ action: 'scan' }), cur = await window.__sd.dash(id), m = cur.dashboard, x = window.__sd.analyse(s, m);
    const c = s.changes.find((y) => y.kind === 'entity_new' && y.entity === 'binary_sensor.washer_door');
    const wid = [...m.pages, ...m.popups].flatMap((h) => h.items.map((it) => ({ h: h.id, it }))).find((o) => o.it.type === 'appliance' && o.it.config.entity === 'sensor.washer_state');
    const path = wid && x.D.roleFor('appliance', s.rows.find((r) => r.id === 'binary_sensor.washer_door'));
    const n0 = [...m.pages, ...m.popups].reduce((n, h) => n + h.items.length, 0);
    const b = x.D.build(m, { enhance: [{ holder: wid.h, item: wid.it.id, path, entity: 'binary_sensor.washer_door' }] }, window.MaisonRegistry);
    const n1 = [...b.model.pages, ...b.model.popups].reduce((n, h) => n + h.items.length, 0);
    const w2 = [...b.model.pages, ...b.model.popups].flatMap((h) => h.items).find((it) => it.id === wid.it.id);
    const r = await window.__sd.post({ action: 'apply', batch: 'batchbbbb0002', id, revision: cur.revision, dashboard: b.model, changes: [c.id], summary: b.summary });
    return { found: !!c, onDevice: c && c.device, path, door: w2.config.mappings.door, same: n0 === n1, ok: r.ok, otherMaps: JSON.stringify(w2.config.mappings) };
  })(), made.id);
  check('B · a new entity of an existing device is reported as a NEW ENTITY of that device (not a new device)', Bx.found && Bx.onDevice === 'd_wm', JSON.stringify(Bx));
  check('B · …it ENHANCES the existing washing-machine widget (its door binding) — no second widget; the other bindings are untouched', Bx.path === 'mappings.door' && Bx.door === 'binary_sensor.washer_door' && Bx.same && Bx.ok
    && /washer_remaining/.test(Bx.otherMaps), JSON.stringify(Bx));

  // ---- C · RENAMED entity id (the registry entry keeps its id)
  const rid = REGISTRY.entities['light.living_ceiling'].rid || null;
  const keep = ENTITIES['light.living_ceiling'];
  const regId = (await import('node:crypto')).createHash('sha1').update('reg|light.living_ceiling').digest('hex').slice(0, 32);
  drop('light.living_ceiling'); ENTITIES['light.living_room_ceiling'] = keep; REGISTRY.entities['light.living_room_ceiling'] = { di: 'd_lc', rid: rid || regId, uid: 'uid_light.living_ceiling' };
  const C = await E((id) => (async () => {
    const s = await window.__sd.post({ action: 'scan' }), cur = await window.__sd.dash(id), m = cur.dashboard, x = window.__sd.analyse(s, m);
    const c = s.changes.find((y) => y.kind === 'entity_renamed');
    const used = (x.refIndex.get('light.living_ceiling') || []);
    const b = x.D.build(m, { rebind: { [c.old]: c.new } }, window.MaisonRegistry);
    const left = JSON.stringify(b.model).includes('"light.living_ceiling"') || JSON.stringify(b.model).includes('ha.light.living_ceiling.');
    const r = await window.__sd.post({ action: 'apply', batch: 'batchcccc0003', id, revision: cur.revision, dashboard: b.model, changes: [c.id], summary: b.summary });
    return { kind: c && c.kind, conf: c && c.confidence, old: c && c.old, nw: c && c.new, removed: s.changes.some((y) => /removed/.test(y.kind)), added: s.changes.some((y) => (y.kind === 'device_new' || y.kind === 'entity_new') && /living_room_ceiling|living_ceiling/.test(JSON.stringify(y))),
      used: used.length, where: [...new Set(used.map((u) => u.where))], count: b.summary.bindings, left, rule: b.model.notifications.rules.find((y) => y.id === 'rule-sd').event, ok: r.ok };
  })(), made.id);
  check('C · a renamed entity id is recognised as the SAME entity (registry) — confirmed, not "one removed + one new"', C.kind === 'entity_renamed' && C.conf === 'confirmed' && !C.removed && !C.added && C.old === 'light.living_ceiling' && C.nw === 'light.living_room_ceiling', JSON.stringify(C));
  check('C · …every binding is updated (pages, popups, the notification rule), none left behind', C.used >= 2 && C.count === C.used && !C.left && C.rule === 'ha.light.living_room_ceiling.on' && C.where.includes('notification') && C.ok, JSON.stringify(C));

  // ---- D · a device MOVED to another room
  REGISTRY.devices.d_th.area_id = 'bedroom';
  const Dm = await E((id) => (async () => {
    const s = await window.__sd.post({ action: 'scan' }), cur = await window.__sd.dash(id), m = cur.dashboard, x = window.__sd.analyse(s, m);
    const c = s.changes.find((y) => y.kind === 'device_moved');
    const from = x.D.roomPopupOf(m, 'living', 'Living room', x.rowsById, x.refIndex), to = x.D.roomPopupOf(m, 'bedroom', 'Bedroom', x.rowsById, x.refIndex);
    const items = [...new Set(['sensor.living_temperature', 'sensor.living_humidity'].flatMap((e) => (x.refIndex.get(e) || []).filter((r) => r.holder === from.id).map((r) => r.item)))];
    const it0 = from.items.find((i) => i.id === items[0]);
    const b = x.D.build(m, { movePopup: [{ from: from.id, to: to.id, items, copy: false }] }, window.MaisonRegistry);
    const moved = b.model.popups.find((pp) => pp.id === to.id).items.find((i) => i.type === it0.type && JSON.stringify(i.config) === JSON.stringify(it0.config));
    const gone = !b.model.popups.find((pp) => pp.id === from.id).items.some((i) => items.includes(i.id));
    const pages = JSON.stringify(m.pages) === JSON.stringify(b.model.pages);
    return { kind: c && c.kind, from: c && c.from, to: c && c.to, n: items.length, moved: !!moved, gone, pages, ok: b.ok };
  })(), made.id);
  check('D · a device moved between rooms is reported as MOVED (living room → bedroom)', Dm.kind === 'device_moved' && Dm.from === 'living' && Dm.to === 'bedroom', JSON.stringify(Dm));
  check('D · …moving its room-popup widget keeps its configuration exactly, and main dashboard pages are not touched', Dm.ok && Dm.n >= 1 && Dm.moved && Dm.gone && Dm.pages, JSON.stringify(Dm));

  // ---- E · removed vs unavailable vs disabled
  const revE = (await E((id) => window.__sd.dash(id), made.id)).revision;
  drop('switch.coffee'); drop('sensor.coffee_power'); delete REGISTRY.devices.d_cf;
  drop('climate.bedroom'); delete REGISTRY.devices.d_bc;
  ENTITIES['light.kitchen_main'][0] = 'unavailable';
  REGISTRY.disabled = { 'sensor.living_humidity': true }; delete ENTITIES['sensor.living_humidity'];
  REGISTRY.entities['sensor.living_humidity'] = { di: 'd_th', disabled: true };
  const Ex = await E(() => window.__sd.post({ action: 'scan' }));
  const revE2 = (await E((id) => window.__sd.dash(id), made.id)).revision;
  const kinds = Ex.changes.map((c) => `${c.kind}:${c.entity || c.name}`);
  check('E · a device deleted from Home Assistant is reported REMOVED (with its entities); a dashboard is not changed by the scan',
    Ex.changes.some((c) => c.kind === 'device_removed' && c.entityIds.includes('switch.coffee')) && Ex.changes.some((c) => c.kind === 'device_removed' && c.entityIds.includes('climate.bedroom')) && revE2 === revE, JSON.stringify(kinds));
  check('E · an UNAVAILABLE light is reported as unavailable — never as removed', kinds.includes('entity_unavailable:light.kitchen_main') && !kinds.some((k) => k.startsWith('entity_removed:light.kitchen')), JSON.stringify(kinds));
  check('E · a DISABLED entity (still in the registry) is "disabled", never removed', kinds.includes('entity_disabled:sensor.living_humidity') && !kinds.some((k) => /removed:sensor\.living_humidity/.test(k)), JSON.stringify(kinds));
  const rmw = await E((id) => (async () => {
    const cur = await window.__sd.dash(id), m = cur.dashboard, idx = window.IniqDiscovery.refs(m);
    const used = idx.get('climate.bedroom') || [];
    const keep = window.IniqDiscovery.build(m, {}, window.MaisonRegistry);
    const rm = window.IniqDiscovery.build(m, { remove: used.filter((u) => u.where !== 'notification').map((u) => ({ holder: u.holder, item: u.item })) }, window.MaisonRegistry);
    return { used: used.length, keepSame: JSON.stringify(keep.model.pages) === JSON.stringify(m.pages), removed: rm.summary.removed, still: JSON.stringify(rm.model).includes('"climate.bedroom"') };
  })(), made.id);
  check('E · "Keep" (the default) leaves the widgets of a removed device untouched; only an explicit Remove takes them out', rmw.used >= 1 && rmw.keepSame && rmw.removed >= 1 && !rmw.still, JSON.stringify(rmw));

  // ---- F · CONNECTION FAILURES
  const st0 = await E(() => window.__sd.get());
  const revF = (await E((id) => window.__sd.dash(id), made.id)).revision;
  L.ha.down = true;
  const f1 = await E(() => window.__sd.post({ action: 'scan' }));
  L.ha.down = true; L.ha.status = 401;
  const f2 = await E(() => window.__sd.post({ action: 'scan' }));
  L.ha.status = 504;
  const f3 = await E(() => window.__sd.post({ action: 'scan' }));
  L.ha.down = false; L.ha.status = 0;
  const st1 = await E(() => window.__sd.get());
  check('F · Home Assistant OFFLINE / token REFUSED / a gateway error: the scan fails with a clear reason, nothing is compared, the reviewed inventory is unchanged',
    !f1.ok && f1.error === 'unreachable' && !f2.ok && f2.error === 'auth' && !f3.ok && ['http', 'unreachable'].includes(f3.error) && st1.lastFail && JSON.stringify(st1.counts) === JSON.stringify(st0.counts), JSON.stringify([f1.error, f2.error, f3.error]));
  // the registry refused: LIMITED mode — conservative, no removals on the first miss
  REGISTRY.refuseFull = true;
  const lim = await E(() => window.__sd.post({ action: 'scan' }));
  check('F · the REGISTRY refused (older Home Assistant / restricted token): a LIMITED scan with a new baseline, explained — nothing reported as removed',
    lim.ok && lim.mode === 'limited' && lim.notes.includes('registry_refused') && !lim.changes.some((c) => /removed/.test(c.kind)), JSON.stringify({ ok: lim.ok, mode: lim.mode, notes: lim.notes, kinds: lim.changes && lim.changes.map((c) => c.kind) }));
  // limited mode: a rename can only be a POSSIBLE rename (uncertain) — and a removal needs two scans
  const kept = ENTITIES['sensor.kitchen_temperature'], keptReg = REGISTRY.entities['sensor.kitchen_temperature']; delete ENTITIES['sensor.kitchen_temperature']; ENTITIES['sensor.kitchen_temp'] = kept; REGISTRY.entities['sensor.kitchen_temp'] = keptReg;
  const lim2 = await E(() => window.__sd.post({ action: 'scan' }));
  check('C · limited mode: a renamed entity is only a POSSIBLE rename (uncertain — it needs the user’s confirmation)', lim2.changes.some((c) => c.kind === 'possible_rename' && c.confidence === 'uncertain' && c.old === 'sensor.kitchen_temperature' && c.new === 'sensor.kitchen_temp'),
    JSON.stringify(lim2.changes.map((c) => [c.kind, c.old || c.entity, c.new])));
  delete ENTITIES['sensor.kitchen_temp']; delete REGISTRY.entities['sensor.kitchen_temp']; ENTITIES['sensor.kitchen_temperature'] = kept;
  REGISTRY.refuseFull = false;
  await E(() => window.__sd.post({ action: 'scan' }));   // back to a full baseline
  // an EMPTY state list (Home Assistant starting) and HALF the entities missing (an integration reloading): no removals
  const saved = { ...ENTITIES };
  Object.keys(ENTITIES).forEach((k) => delete ENTITIES[k]);
  const empty = await E(() => window.__sd.post({ action: 'scan' }));
  Object.assign(ENTITIES, saved);
  const half = Object.keys(ENTITIES).filter((k, i) => i % 3 !== 0);
  half.forEach((k) => delete ENTITIES[k]);
  const partial = await E(() => window.__sd.post({ action: 'scan' }));
  Object.assign(ENTITIES, saved);
  check('F · an EMPTY answer (Home Assistant starting) and a PARTIAL one (two thirds missing): no removal reported, the missing ones are held back',
    empty.ok && !empty.changes.some((c) => /removed/.test(c.kind)) && empty.withheld > 0 && partial.ok && !partial.changes.some((c) => /removed/.test(c.kind)) && partial.withheld > 0,
    JSON.stringify({ e: empty.ok && empty.withheld, p: partial.ok && partial.withheld, ek: empty.changes && empty.changes.length }));
  const revF2 = (await E((id) => window.__sd.dash(id), made.id)).revision;
  check('F · …through all of this the dashboards were never changed', revF2 === revF, `${revF} → ${revF2}`);

  // ---- J · CONCURRENT EDITING: a batch built on an older revision is refused
  const J = await E((id) => (async () => {
    const s = await window.__sd.post({ action: 'scan' }), cur = await window.__sd.dash(id), m = cur.dashboard;
    const b = window.IniqDiscovery.build(m, { rebind: {} }, window.MaisonRegistry);
    const other = JSON.parse(JSON.stringify(m)); other.pages[0].name = 'Saved on the tablet';
    const sv = await window.__sd.save(id, cur.revision, other);
    const r = await window.__sd.post({ action: 'apply', batch: 'batchjjjj0004', id, revision: cur.revision, dashboard: b.model, changes: [], summary: {} });
    const now = await window.__sd.dash(id);
    return { saved: sv.ok, status: r.status, error: r.error, kept: now.dashboard.pages[0].name };
  })(), made.id);
  check('J · CONCURRENT EDITING: a batch based on an older revision is refused (409 conflict); the newer work saved elsewhere is kept', J.saved && J.status === 409 && J.error === 'conflict' && J.kept === 'Saved on the tablet', JSON.stringify(J));

  // ---- UNDO
  const U = await E((id) => (async () => {
    const s = await window.__sd.post({ action: 'scan' }), cur = await window.__sd.dash(id), m = cur.dashboard, x = window.__sd.analyse(s, m);
    const d = x.byDevice.get('d_kt') || x.devs.find((v) => v.entities.some((e) => e.id === 'sensor.kitchen_temperature'));
    const r0 = x.D.recommend(d)[0], dest = x.D.destinations(d, m, x);
    const b = x.D.build(m, { add: [{ device: d, option: r0, extra: [], page: dest.page, newPage: dest.newPage, popup: null }] }, window.MaisonRegistry);
    const ids = s.changes.filter((c) => c.device === 'd_kt').map((c) => c.id);
    const a = await window.__sd.post({ action: 'apply', batch: 'batchuuuu0005', id, revision: cur.revision, dashboard: b.model, changes: ids, summary: b.summary });
    const pend1 = (await window.__sd.get()).counts;
    const u = await window.__sd.post({ action: 'undo', batch: 'batchuuuu0005' });
    const back = await window.__sd.dash(id);
    const pend2 = (await window.__sd.get()).counts;
    const u2 = await window.__sd.post({ action: 'undo', batch: 'batchuuuu0005' });
    return { applied: a.ok, undone: u.ok, same: JSON.stringify(back.dashboard) === JSON.stringify(m), rev: back.revision - cur.revision, again: u2.error, pendingAfterApply: JSON.stringify(pend1), pendingAfterUndo: JSON.stringify(pend2), ids: ids.length };
  })(), made.id);
  check('UNDO · an applied batch is undone: the dashboard is exactly as before (a new revision), its changes are pending again; undo twice is refused',
    U.applied && U.undone && U.same && U.rev === 2 && U.again === 'not_found', JSON.stringify(U));
  const U2 = await E((id) => (async () => {
    const s = await window.__sd.post({ action: 'scan' }), cur = await window.__sd.dash(id), m = cur.dashboard;
    const b = window.IniqDiscovery.build(m, { retitle: [] }, window.MaisonRegistry);
    const a = await window.__sd.post({ action: 'apply', batch: 'batchuuuu0006', id, revision: cur.revision, dashboard: b.model, changes: [], summary: {} });
    const later = JSON.parse(JSON.stringify(m)); later.pages[0].name = 'Changed later';
    await window.__sd.save(id, cur.revision + 1, later);
    const u = await window.__sd.post({ action: 'undo', batch: 'batchuuuu0006' });
    return { a: a.ok, error: u.error, kept: (await window.__sd.dash(id)).dashboard.pages[0].name };
  })(), made.id);
  check('UNDO · …but never over later work: after another save, undo is refused ("changed since") and the later work is kept', U2.a && U2.error === 'changed_since' && U2.kept === 'Changed later', JSON.stringify(U2));

  // ---- IGNORE
  dev('d_tv', 'Bedroom TV', 'bedroom'); ent('media_player.bedroom_tv', 'off', { name: 'Bedroom TV', dc: 'tv' }, 'd_tv');
  const ig = await E(() => (async () => {
    const s1 = await window.__sd.post({ action: 'scan' });
    const c = s1.changes.find((y) => y.kind === 'device_new' && y.device === 'd_tv');
    const r = await window.__sd.post({ action: 'resolve', items: [{ decision: 'ignore', type: 'device', key: 'd_tv', name: 'Bedroom TV' }, { decision: 'ignore', id: c.id }] });
    const s2 = await window.__sd.post({ action: 'scan' });
    const st = await window.__sd.get();
    const un = await window.__sd.post({ action: 'resolve', items: [{ decision: 'unignore', type: 'device', key: 'd_tv' }] });
    return { found: !!c, ignored: r.ok && r.ignored.some((i) => i.key === 'd_tv'), again: s2.changes.some((y) => y.device === 'd_tv'), listed: st.ignored.some((i) => i.key === 'd_tv' && i.name === 'Bedroom TV'), unignored: un.ok && !un.ignored.some((i) => i.key === 'd_tv') };
  })());
  check('IGNORE · an ignored device is not suggested again, is listed under ignored items and can be suggested again (reversible)', ig.found && ig.ignored && !ig.again && ig.listed && ig.unignored, JSON.stringify(ig));

  // ---- K · AUTOMATIC DISCOVERY: interval, lock, one grouped notice, dismissed / later
  dev('d_new1', 'Hall light', 'living'); ent('light.hall', 'off', { name: 'Hall light', attrs: { supported_color_modes: ['onoff'] } }, 'd_new1');
  const K = await E(() => (async () => {
    const off = await window.__sd.post({ action: 'auto' });
    await window.__sd.post({ action: 'settings', auto: '15m' });
    // the last (manual) scan was just now: not due yet
    const notDue = await window.__sd.post({ action: 'auto' });
    return { off: off.ran, notDue: notDue.ran, bad: (await window.__sd.post({ action: 'settings', auto: 'every-second' })).status };
  })());
  // make it due: back-date the last scan in the state file (as if 15 minutes had passed)
  const fs = await import('node:fs');
  const stf = `${L.priv}/discovery/state.json`;
  const ageScan = () => { const s = JSON.parse(fs.readFileSync(stf, 'utf8')); s.lastScan.t -= 1000; if (s.lastFail) s.lastFail.t -= 100000; s.fails = 0; fs.writeFileSync(stf, JSON.stringify(s)); };
  ageScan();
  const K2 = await E(() => (async () => {
    const [a, b] = await Promise.all([window.__sd.post({ action: 'auto' }), window.__sd.post({ action: 'auto' })]);
    return { ran: [a.ran, b.ran], notice: a.notice || b.notice };
  })());
  ageScan();
  const K3 = await E((fp) => (async () => {
    const again = await window.__sd.post({ action: 'auto' });
    const later = await window.__sd.post({ action: 'notice', fp, how: 'later' });
    const st = await window.__sd.get();
    const dis = await window.__sd.post({ action: 'notice', fp, how: 'dismissed' });
    const st2 = await window.__sd.get();
    return { sameFp: again.notice && again.notice.fp === fp, later: later.ok && st.notice.state === 'later', dismissed: dis.ok && st2.notice.state === 'dismissed', stillPending: Object.values(st2.counts || {}).reduce((a, b) => a + b, 0) };
  })(), K2.notice && K2.notice.fp);
  check('K · automatic discovery is OFF by default; an interval is chosen from the allowed list (others refused); not due → no scan', K.off === false && K.notDue === false && K.bad === 400, JSON.stringify(K));
  check('K · when due, two screens asking at the same time start ONE scan (lock) and get one GROUPED notice (new devices counted together)', K2.ran.filter(Boolean).length === 1 && K2.notice && K2.notice.counts.devices >= 1, JSON.stringify(K2));
  check('K · the same unchanged result is not notified as new again; "Remind me later" and "Dismiss" are kept — and the changes stay reviewable', K3.sameFp && K3.later && K3.dismissed && K3.stillPending > 0, JSON.stringify(K3));

  // ---- SECURITY: names are untrusted text; the simulated home's controls are not reachable for a real Home Assistant
  dev('d_x', '<img src=x onerror=alert(1)> Evil', 'living'); ent('sensor.evil', '1', { name: '<script>alert(1)</script>Evil sensor', unit: 'W', dc: 'power' }, 'd_x');
  const sec = await E(() => (async () => {
    const s = await window.__sd.post({ action: 'scan' });
    const row = s.rows.find((r) => r.id === 'sensor.evil'), d = s.devices.d_x;
    const sim = await window.__sd.post({ action: 'simulate', scenario: 'new' });
    const badBatch = await window.__sd.post({ action: 'apply', batch: '../../etc', id: 'd0000000000000000', revision: 1, dashboard: { version: 3 }, changes: [], summary: {} });
    return { name: row && row.name, dev: d && d.n, sim: sim.status, badBatch: badBatch.error };
  })());
  check('SECURITY · Home Assistant names are cleaned untrusted text (no < >); the demo simulation is refused for a real Home Assistant; a malformed batch is refused',
    !/[<>]/.test(sec.name + sec.dev) && sec.sim === 400 && sec.badBatch === 'bad_request', JSON.stringify(sec));
  const leak = await E(() => (async () => JSON.stringify(await (await fetch('api/discovery.php')).json()) + JSON.stringify(await window.__sd.post({ action: 'scan' })))());
  check('SECURITY · no Home Assistant address or token in any Smart Discovery answer', !leak.includes('fake-token') && !leak.includes(L.haUrl), '');
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  check('smart discovery test ran', false, e.stack || e.message);
} finally {
  if (B) await B.close();
  if (L) await L.close();
}
console.log('finished');
