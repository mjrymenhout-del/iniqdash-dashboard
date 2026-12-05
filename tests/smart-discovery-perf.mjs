/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// SMART DISCOVERY — PERFORMANCE on large homes: synthetic Home Assistant installations of 100 · 500 · 1 000 · 3 000 entities (devices of
// 3–12 entities, a third of them diagnostic, duplicate names, 24 areas), through the real path (fake Home Assistant → api/discovery.php →
// browser engine). Measured: the server's scan (inventory + comparison), its peak memory, the whole request, and the browser's work
// (devices, binding index of three dashboards, recommendations and destinations for every new device, building the update).
// Local measurements on this test machine — a guide, not a promise for every hosting.
import { live, liveBrowser, ENTITIES, AREAS, REGISTRY } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const KINDS = [
  (d, a) => [[`light.${d}`, 'on', { name: `Light ${a}`, attrs: { supported_color_modes: ['brightness'] } }]],
  (d, a) => [[`sensor.${d}_temperature`, '21', { name: `Temperature ${a}`, unit: '°C', dc: 'temperature', sc: 'measurement' }], [`sensor.${d}_humidity`, '45', { name: `Humidity ${a}`, unit: '%', dc: 'humidity', sc: 'measurement' }], [`sensor.${d}_battery`, '90', { name: `Battery ${a}`, unit: '%', dc: 'battery' }, 1]],
  (d, a) => [[`switch.${d}`, 'off', { name: `Plug ${a}` }], [`sensor.${d}_power`, '12', { name: `Plug power ${a}`, unit: 'W', dc: 'power', sc: 'measurement' }], [`sensor.${d}_energy`, '3', { name: `Plug energy ${a}`, unit: 'kWh', dc: 'energy', sc: 'total_increasing' }], [`sensor.${d}_rssi`, '-50', { name: `Plug signal ${a}`, unit: 'dBm', dc: 'signal_strength' }, 1], [`sensor.${d}_voltage`, '230', { name: `Plug voltage ${a}`, unit: 'V', dc: 'voltage' }, 1]],
  (d, a) => [[`sensor.${d}_state`, 'running', { name: `Washer ${a}`, dc: 'enum' }], [`sensor.${d}_remaining`, '30', { name: `Washer remaining ${a}`, unit: 'min', dc: 'duration' }], [`sensor.${d}_progress`, '40', { name: `Washer progress ${a}`, unit: '%' }],
    ...Array.from({ length: 9 }, (_, i) => [`sensor.${d}_diag_${i}`, '1', { name: `Washer diagnostic ${i}` }, 1])],
  (d, a) => [[`binary_sensor.${d}`, 'off', { name: `Window ${a}`, dc: 'window' }], [`sensor.${d}_battery`, '80', { name: `Window battery ${a}`, unit: '%', dc: 'battery' }, 1]],
];
function home(n) {
  Object.keys(ENTITIES).forEach((k) => delete ENTITIES[k]); Object.keys(REGISTRY.entities).forEach((k) => delete REGISTRY.entities[k]); Object.keys(REGISTRY.devices).forEach((k) => delete REGISTRY.devices[k]);
  Object.keys(AREAS).forEach((k) => delete AREAS[k]);
  for (let i = 0; i < 24; i++) AREAS[`area_${i}`] = `Room ${i % 12}`;                 // duplicate room names on purpose
  let i = 0;
  while (Object.keys(ENTITIES).length < n) addDevice(i++);
  return i;
}
function addDevice(i) {
  const d = `dev${i}`, area = `area_${i % 24}`;
  REGISTRY.devices[d] = { name: `Device ${i % 50}`, area_id: area };              // duplicate device names on purpose
  KINDS[i % KINDS.length](`d${i}`, `${i % 40}`).forEach(([id, st, picks, diag]) => { ENTITIES[id] = [st, picks]; REGISTRY.entities[id] = { di: d, ...(diag ? { ec: 1 } : {}) }; });
}

let L, B;
const rows = [];
try {
  L = await live();
  const me = L.client(); await me.login();
  B = await liveBrowser(L, { viewport: { width: 1400, height: 900 } });
  const p = B.page;
  await p.waitForFunction(() => window.IniqDiscovery && window.MaisonRegistry, null, { timeout: 20000 });
  const tpl = JSON.parse((await import('node:fs')).readFileSync(new URL('../assets/demo/iniqdash-demo.json', import.meta.url), 'utf8'));
  for (const n of [100, 500, 1000, 3000]) {
    const devs = home(n);
    (await import('node:fs')).rmSync(`${L.priv}/discovery`, { recursive: true, force: true });   // each home starts from its own first scan
    // dashboards: three copies of the flagship dashboard (the binding index walks every widget of every dashboard)
    const r = await p.evaluate(async ({ tpl, n }) => {
      const csrf = document.querySelector('meta[name=iniqdash-csrf]').content, H = { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf };
      const post = async (b) => { const t = performance.now(); const x = await (await fetch('api/discovery.php', { method: 'POST', headers: H, body: JSON.stringify(b) })).json(); x._ms = performance.now() - t; return x; };
      if (n === 100) for (let k = 0; k < 3; k++) await fetch('api/dashboards.php', { method: 'POST', headers: H, body: JSON.stringify({ action: 'create', name: `Big ${k}`, dashboard: tpl, unique: true }) });
      await post({ action: 'resolve', items: [] });
      const base = await post({ action: 'scan' });
      return { base: base._ms, ok: base.ok, initial: base.initial };
    }, { tpl, n });
    for (let k = 0; k < Math.max(2, Math.round(devs * 0.05)); k++) addDevice(devs + k);         // 5 % new devices
    const s = await p.evaluate(async ({ tpl }) => {
      const csrf = document.querySelector('meta[name=iniqdash-csrf]').content, H = { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf };
      const t0 = performance.now();
      const s = await (await fetch('api/discovery.php', { method: 'POST', headers: H, body: '{"action":"scan"}' })).json();
      const t1 = performance.now();
      const D = window.IniqDiscovery, R = window.MaisonRegistry;
      const heap0 = performance.memory ? performance.memory.usedJSHeapSize : 0;
      const devs = D.devices(s.rows, { areas: s.areas, deviceAreas: Object.fromEntries(Object.entries(s.devices).map(([k, v]) => [k, v.a || null])) });
      const t2 = performance.now();
      const refIndex = D.refs(tpl), rowsById = new Map(s.rows.map((x) => [x.id, x]));
      const t3 = performance.now();
      const byDev = new Map(devs.filter((d) => d.device).map((d) => [d.device, d]));
      const plan = { add: [] };
      s.changes.filter((c) => c.kind === 'device_new').forEach((c) => { const d = byDev.get(c.device); if (!d) return; const r = D.recommend(d)[0]; const dest = D.destinations(d, tpl, { rowsById, refIndex }); if (r) plan.add.push({ device: d, option: r, extra: [], page: dest.page, newPage: dest.newPage, popup: dest.popup, tab: dest.tab, createTab: dest.createTab }); });
      const t4 = performance.now();
      const b = D.build(tpl, { add: plan.add.slice(0, 40) }, R);
      const t5 = performance.now();
      return { request: t1 - t0, server: s.scan.ms, mem: s.scan.mem, entities: s.scan.entities, devices: s.scan.devices, changes: s.changes.length, newDevices: s.changes.filter((c) => c.kind === 'device_new').length,
        engineDevices: t2 - t1, refs: t3 - t2, recommend: t4 - t3, build: t5 - t4, built: b.ok, added: b.summary.added, heapMB: performance.memory ? Math.round((performance.memory.usedJSHeapSize - heap0) / 1048576) : null, kb: Math.round(JSON.stringify(s).length / 1024) };
    }, { tpl });
    rows.push({ n, ...s, baseline: r.base });
    console.log(`  ${String(n).padStart(5)} entities: ${s.entities} ent / ${s.devices} dev · scan ${Math.round(s.server)} ms server (peak ${s.mem} MB) · request ${Math.round(s.request)} ms · ${s.kb} KB · browser: devices ${Math.round(s.engineDevices)} ms, bindings ${Math.round(s.refs)} ms, recommendations ${Math.round(s.recommend)} ms (${s.newDevices} new), build ${Math.round(s.build)} ms (${s.added} added)`);
    check(`PERF ${n}: the scan finds every entity and exactly the new devices; the update builds`, s.entities >= n && s.newDevices === Math.max(2, Math.round(devs * 0.05)) && r.initial && s.built, JSON.stringify(s));
  }
  const big = rows[rows.length - 1];
  check('PERF 3 000 entities: server scan under 5 s and browser analysis under 3 s on this machine', big.server < 5000 && big.engineDevices + big.refs + big.recommend + big.build < 3000, JSON.stringify(big));
} catch (e) {
  check('smart discovery performance test ran', false, e.stack || e.message);
} finally {
  if (B) await B.close();
  if (L) await L.close();
}
console.log(`PERF_JSON ${JSON.stringify(rows)}`);
console.log('finished');
