#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE ONLINE GALLERY (server/StudioCatalog.php · ha/custom_components/iniqdash/catalog.py): every design in studio-designs/ → one
// catalog folder, served as plain files (the default address is the public repository's catalog/ folder):
//
//   index.json             { format: "iniqdash-catalog", version: 1, packages: [{ id, name, version, description, category, widgets, zip,
//                             sha256, size, preview }] }
//   packages/<id>-<v>.zip  the design package (packaging/design-zip.sh — reproducible)
//   previews/<id>.jpg      its picture: the design rendered by the real widget runtime with sample states (a local test server, no
//                          Home Assistant)
//
// usage: node packaging/catalog.mjs [output folder = catalog] [--no-previews] [--only light,clock]
// An update: raise the design's version in its package.json, run this again, publish the folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const args = process.argv.slice(2);
const OUT = path.resolve(args.find((a, i) => !a.startsWith('--') && !(args[i - 1] || '').startsWith('--only')) || path.join(ROOT, 'catalog'));
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const PREVIEWS = !args.includes('--no-previews');

const CATEGORY = {
  appliances: ['air-fryer', 'coffee-machine', 'dishwasher', 'robot-vacuum', 'tumble-dryer', 'washing-machine', 'ceiling-fan'],
  climate: ['climate-card', 'thermostat', 'fan', 'humidifier'],
  energy: ['energy', 'solar', 'home-battery', 'ev-charger', 'battery'],
  security: ['alarm', 'lock', 'contact', 'motion', 'person'],
  controls: ['light', 'switch', 'scene', 'button', 'cover', 'number', 'timer', 'media'],
  weather: ['weather', 'forecast', 'sun', 'clock'],
  overview: ['room', 'sensor', 'update'],
};
const categoryOf = (n) => Object.keys(CATEGORY).find((c) => CATEGORY[c].includes(n)) || 'other';

// sample states for the pictures (the short keys of HaService::pick) — what a lived-in home shows
const T = (v, unit, dc) => [v, { unit, ...(dc ? { dc, sc: 'measurement' } : {}) }];
// the names Home Assistant would show (an entity without one shows its id)
const NAMES = {
  'sensor.car_battery': 'Car battery', 'sensor.car_charger_power': 'Charger', 'sensor.door_sensor_battery': 'Door sensor', 'sensor.home_battery_level': 'Home battery',
  'sensor.home_battery_power': 'Battery power', 'sensor.house_power': 'House power', 'sensor.kitchen_plug_power': 'Kitchen plug', 'sensor.outside_temperature': 'Outside',
  'sensor.solar_power': 'Solar', 'sensor.living_room_temperature': 'Living room', 'sensor.living_room_humidity': 'Living room humidity',
  'sensor.showcase_air_fryer_status': 'Air fryer', 'sensor.showcase_coffee_machine_status': 'Coffee machine', 'sensor.showcase_dishwasher_program_phase': 'Dishwasher',
  'sensor.showcase_dryer_program_phase': 'Tumble dryer', 'sensor.hon_washer_program_phase': 'Washing machine',
};
// a day of history for the designs that draw a line (sensor, energy, solar): a smooth, believable curve
const curve = (id, at) => Array.from({ length: 49 }, (_, i) => [new Date(Date.UTC(2026, 11, 7, 20) + i * 1800e3).toISOString(), String(Math.round(at(i / 48) * 10) / 10)]);
const HISTORIES = {
  'sensor.outside_temperature': (t) => 5.5 + 3.2 * Math.sin((t - 0.35) * Math.PI * 2) + 0.4 * Math.sin(t * 19),
  'sensor.house_power': (t) => 380 + 260 * Math.max(0, Math.sin((t - 0.4) * Math.PI * 4)) + 60 * Math.sin(t * 23),
  'sensor.solar_power': (t) => Math.max(0, 2600 * Math.sin((t - 0.45) * Math.PI * 2.4)),
};
const SAMPLES = {
  'alarm_control_panel.house': ['armed_home', { name: 'House alarm', f: 63 }],
  'binary_sensor.back_door': ['off', { name: 'Back door', dc: 'door' }],
  'binary_sensor.hallway_motion': ['on', { name: 'Hallway motion', dc: 'motion' }],
  'binary_sensor.living_room_motion': ['on', { name: 'Living room presence', dc: 'occupancy' }],
  'binary_sensor.hon_washer_door_lock': ['on', { name: 'Door lock', dc: 'lock' }],
  'binary_sensor.showcase_dishwasher_door': ['off', { name: 'Door', dc: 'door' }],
  'binary_sensor.showcase_dryer_door': ['off', { name: 'Door', dc: 'door' }],
  'button.hallway_chime': ['2026-12-08T09:12:00+00:00', { name: 'Hallway chime' }],
  'climate.demo_living': ['heat', { name: 'Living room', cur: 20.4, target: 21.5, min: 7, max: 30, step: 0.5, modes: ['heat', 'off'], action: 'heating', f: 1 }],
  'cover.bedroom_blinds': ['open', { name: 'Bedroom blinds', pos: 70, f: 15 }],
  'fan.living_room': ['on', { name: 'Living room fan', pct: 50, f: 1 }],
  'fan.office': ['on', { name: 'Office fan', pct: 66, f: 1 }],
  'fan.showcase_ceiling_fan': ['on', { name: 'Ceiling fan', pct: 50, f: 1 }],
  'humidifier.bedroom': ['on', { name: 'Bedroom humidifier', hum: 44, thum: 50, hmin: 30, hmax: 70 }],
  'input_number.setting': ['40', { name: 'Volume', nmin: 0, nmax: 100, nstep: 5 }],
  'light.living_room': ['on', { name: 'Living room', f: 32, scm: ['color_temp', 'brightness'], cm: 'color_temp', br: 180, ctk: 2900, ckmin: 2200, ckmax: 6500 }],
  'lock.front_door': ['locked', { name: 'Front door' }],
  'media_player.living_room': ['playing', { name: 'Living room speaker', f: 152463, title: 'Morning Jazz', artist: 'Studio Ensemble', vol: 0.35 }],
  'person.alex': ['home', { name: 'Alex' }],
  'scene.movie_night': ['2026-12-08T20:00:00+00:00', { name: 'Movie night' }],
  'sensor.car_battery': T('64', '%', 'battery'),
  'sensor.car_charger_power': T('7.2', 'kW', 'power'),
  'sensor.door_sensor_battery': T('82', '%', 'battery'),
  'sensor.home_battery_level': T('76', '%', 'battery'),
  'sensor.home_battery_power': T('1250', 'W', 'power'),
  'sensor.house_power': T('480', 'W', 'power'),
  'sensor.kitchen_plug_power': T('86', 'W', 'power'),
  'sensor.living_room_humidity': T('48', '%', 'humidity'),
  'sensor.living_room_temperature': T('21.3', '°C', 'temperature'),
  'sensor.outside_temperature': T('7.8', '°C', 'temperature'),
  'sensor.solar_power': T('2380', 'W', 'power'),
  'sensor.hon_washer_machine_status': ['running', {}], 'sensor.hon_washer_program': ['cotton', {}], 'sensor.hon_washer_program_phase': ['washing', {}],
  'sensor.hon_washer_remaining_time': T('42', 'min', 'duration'), 'sensor.hon_washer_spin_speed': T('1200', 'rpm'), 'sensor.hon_washer_temperature': T('40', '°C', 'temperature'),
  'sensor.showcase_air_fryer_program': ['fries', {}], 'sensor.showcase_air_fryer_remaining_time': T('12', 'min', 'duration'),
  'sensor.showcase_air_fryer_status': ['cooking', {}], 'sensor.showcase_air_fryer_temperature': T('200', '°C', 'temperature'),
  'sensor.showcase_ceiling_fan_humidity': T('52', '%', 'humidity'), 'sensor.showcase_ceiling_fan_temperature': T('23.5', '°C', 'temperature'),
  'sensor.showcase_coffee_machine_cups_today': T('3', 'cups'), 'sensor.showcase_coffee_machine_drink': ['cappuccino', {}],
  'sensor.showcase_coffee_machine_status': ['brewing', {}], 'sensor.showcase_coffee_machine_temperature': T('92', '°C', 'temperature'),
  'sensor.showcase_coffee_machine_water_level': T('68', '%'),
  'sensor.showcase_dishwasher_machine_status': ['running', {}], 'sensor.showcase_dishwasher_program': ['eco', {}], 'sensor.showcase_dishwasher_program_phase': ['washing', {}],
  'sensor.showcase_dishwasher_remaining_time': T('74', 'min', 'duration'), 'sensor.showcase_dishwasher_temperature': T('55', '°C', 'temperature'),
  'sensor.showcase_dryer_machine_status': ['running', {}], 'sensor.showcase_dryer_program': ['cotton', {}], 'sensor.showcase_dryer_program_phase': ['drying', {}],
  'sensor.showcase_dryer_remaining_time': T('35', 'min', 'duration'), 'sensor.showcase_dryer_temperature': T('60', '°C', 'temperature'),
  'sensor.showcase_robot_battery': T('88', '%', 'battery'), 'sensor.showcase_robot_cleaned_area': T('34', 'm²'), 'sensor.showcase_robot_cleaning_time': T('27', 'min', 'duration'),
  'sun.sun': ['above_horizon', { name: 'Sun', nr: '2026-12-09T07:58:00+00:00', ns: '2026-12-08T16:32:00+00:00', el: 18.4, ri: false }],
  'switch.kitchen_plug': ['on', { name: 'Kitchen plug' }],
  'switch.living_room_plug': ['on', { name: 'Living room plug' }],
  'timer.kitchen': ['active', { name: 'Kitchen timer', dur: '0:15:00', rem: '0:09:24' }],
  'update.home_assistant_core_update': ['on', { name: 'Home Assistant Core', iv: '2026.11.3', lv: '2026.12.0', ttl: 'Home Assistant' }],
  'vacuum.showcase_robot': ['cleaning', { name: 'Robot vacuum' }],
  'weather.home': ['partlycloudy', { name: 'Home', wt: 7.8, wtu: '°C', wh: 82, ws: 9, wsu: 'km/h' }],
};

// a design kept out of the public snapshots (docs/maintainers/snapshot-excludes.txt) is never published in the gallery either
const EXCL = path.join(ROOT, 'docs/maintainers/snapshot-excludes.txt');
const PRIVATE = new Set(fs.existsSync(EXCL) ? fs.readFileSync(EXCL, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l.startsWith('studio-designs/')).map((l) => l.slice(15).replace(/\/$/, '')) : []);
const designs = fs.readdirSync(path.join(ROOT, 'studio-designs')).filter((d) => !d.startsWith('_') && !PRIVATE.has(d) && fs.existsSync(path.join(ROOT, 'studio-designs', d, 'package.json')))
  .filter((d) => !ONLY || ONLY.includes(d)).sort();
fs.mkdirSync(path.join(OUT, 'packages'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'previews'), { recursive: true });
const entries = [];
for (const d of designs) {
  const dir = path.join(ROOT, 'studio-designs', d), p = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  const file = `${p.id}-${p.version}.iniqdash-design.zip`;
  // an older version's ZIP of the same design is replaced (the index names one version per design)
  for (const f of fs.readdirSync(path.join(OUT, 'packages'))) if (f.startsWith(`${p.id}-`) && f !== file) fs.rmSync(path.join(OUT, 'packages', f));
  execFileSync(path.join(ROOT, 'packaging/design-zip.sh'), [dir, path.join(OUT, 'packages')], { stdio: 'pipe' });
  const bytes = fs.readFileSync(path.join(OUT, 'packages', file));
  entries.push({ dir: d, id: p.id, name: p.name, version: p.version, description: p.description || undefined, category: categoryOf(d), widgets: p.widgets.length,
    zip: `packages/${file}`, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), size: bytes.length, preview: `previews/${p.id}.jpg` });
}

if (PREVIEWS) {
  const { live, liveBrowser, ENTITIES, HISTORY } = await import(path.join(ROOT, 'tests/lib/live.mjs'));
  for (const [id, [st, picks]] of Object.entries(SAMPLES)) ENTITIES[id] = [st, { ...(NAMES[id] ? { name: NAMES[id] } : {}), ...picks }];
  for (const [id, f] of Object.entries(HISTORIES)) HISTORY[id] = curve(id, f);
  const L = await live(), c = L.client();
  let B;
  try {
    await c.login();
    const ids = {};
    for (const e of entries) {
      const fd = new FormData(); fd.append('action', 'install_package');
      fd.append('package', new Blob([fs.readFileSync(path.join(OUT, e.zip))], { type: 'application/zip' }), path.basename(e.zip));
      const r = await (await c.send('POST', '/api/studio_widgets.php', { headers: { Origin: L.base, 'X-CSRF-Token': c.csrf }, body: fd })).json();
      if (!r.ok) throw new Error(`${e.id}: ${r.error} ${r.detail || ''}`);
      ids[e.id] = r.widgets[0].id;
    }
    // one page per design, the design at its own size (grid cells of 30 px)
    B = await liveBrowser(L, { viewport: { width: 900, height: 1500 } });
    for (const e of entries) {
      const def = JSON.parse(fs.readFileSync(path.join(ROOT, 'studio-designs', e.dir, 'design.json'), 'utf8'));
      const w = Math.ceil((def.size || def.canvas).w / 30), h = Math.ceil((def.size || def.canvas).h / 30);
      const item = { id: 'x', type: 'studio', parent: null, config: { definition: ids[e.id], entities: Object.fromEntries(def.slots.map((s) => [s.id, s.preview])) },
        layout: { desktop: { x: 1, y: 1, w, h } } };
      const dash = { version: 3, app: { id: 'catalog', startPage: 'p', navigation: {} }, pages: [{ id: 'p', name: e.name, nav: true, items: [item] }] };
      const cr = await (await c.post('/api/dashboards.php', { action: 'create', name: `Gallery ${e.name}`, dashboard: dash })).json();
      if (!cr.ok) throw new Error(`${e.id}: dashboard ${cr.error}`);
      await B.page.goto(`${L.base}/?d=${cr.entry.id}`);
      await B.page.waitForFunction(() => window.editor && window.editor.viewing(), null, { timeout: 25000 });
      await B.page.waitForTimeout(2200);
      const el = await B.page.$('[data-grid-id="x"]');
      if (!el) throw new Error(`${e.id}: not rendered`);
      fs.writeFileSync(path.join(OUT, e.preview), plainJpeg(await el.screenshot({ type: 'jpeg', quality: 86 })));
      process.stdout.write('.');
    }
    process.stdout.write('\n');
  } finally {
    if (B) await B.close();
    await L.close();
  }
}
for (const e of entries) if (!fs.existsSync(path.join(OUT, e.preview))) delete e.preview;
// the index keeps every design already in it that this run did not touch (--only)
const prev = fs.existsSync(path.join(OUT, 'index.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'index.json'), 'utf8')).packages || [] : [];
const byId = new Map(prev.map((e) => [e.id, e]));
for (const { dir, ...e } of entries) byId.set(e.id, e);
const packages = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ format: 'iniqdash-catalog', version: 1, packages }, null, 1) + '\n');
console.log(`${packages.length} designs → ${path.relative(process.cwd(), OUT) || '.'}/index.json`);

// the browser embeds a colour profile (APP2); a public image carries no metadata, so keep only the picture's own segments
function plainJpeg(b) {
  const out = [b.subarray(0, 2)]; let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m === 0xda) { out.push(b.subarray(i)); break; }                      // start of scan: the rest is image data
    if (!((m >= 0xe1 && m <= 0xef) || m === 0xfe)) out.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  return Buffer.concat(out);
}
