/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE APPLIANCE DESIGNS (studio-designs/robot-vacuum, ceiling-fan, tumble-dryer, air-fryer, dishwasher, coffee-machine — the Washing Machine
// card on the appliance template studio-designs/_kit), end to end with a FAKE Home Assistant:
//   A1  each package builds, installs (Widget Studio engine 4) as one ordinary Studio widget, and is placed with its appliance's entities
//   A2  each MODE of each appliance: its state → the phase pill's words and the hero's motion (still, or turning at the mode's own speed),
//       exactly as the design's rules say
//   A3  the ceiling fan follows the fan's speed (its percentage: 25 → 50 → 75 → 100 %), the robot's suction its power (max: stronger)
//   A4  a tile that names the phase says it in the pill's words (anti_crease → "Anti-crease")
//   E   no page errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { live, liveBrowser, ENTITIES, RAW } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'iq-appliances-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// each appliance: the state its main entity reports for each mode (a real-world wording)
const SAMPLES = {
  'robot-vacuum': { clean: 'cleaning', ret: 'returning', dock: 'docked', pause: 'paused', fault: 'error' },
  'ceiling-fan': { on: 'on', off: 'off' },
  'tumble-dryer': { ready: 'ready', dry: 'drying', cool: 'cooling', crease: 'anti_crease', steam: 'steam' },
  'air-fryer': { off: 'off', cook: 'cooking', pre: 'preheating', shake: 'shake', warm: 'keep_warm', done: 'done', pause: 'paused' },
  'dishwasher': { ready: 'ready', wash: 'washing', pre: 'prewash', rinse: 'rinsing', dry: 'drying' },
  'coffee-machine': { off: 'standby', ready: 'ready', heat: 'heating', grind: 'grinding', brew: 'brewing', steam: 'steaming', clean: 'descaling', fault: 'error' },
};
const KEYS = Object.keys(SAMPLES);
// the modes of a design in build order (their keys: the order of the build's spec), read from the definition and the build file
const modeKeys = (k) => [...fs.readFileSync(path.join(ROOT, 'studio-designs', k, 'build.mjs'), 'utf8').matchAll(/\{ key: '([a-z]+)', name: '[^']+', prop:/g)].map((m) => m[1]);
const raw = (id, state, attributes) => ({ entity_id: id, state, attributes, last_changed: '2026-10-23T10:00:00+00:00', last_updated: '2026-10-23T10:00:00+00:00' });

let L, B;
try {
  L = await live();
  const c = L.client(); await c.login();
  const defs = {}, ids = {};
  for (const k of KEYS) {
    execFileSync('node', [path.join(ROOT, 'studio-designs', k, 'build.mjs')], { stdio: 'pipe' });
    execFileSync(path.join(ROOT, 'packaging/design-zip.sh'), [path.join(ROOT, 'studio-designs', k), TMP], { stdio: 'pipe' });
    defs[k] = JSON.parse(fs.readFileSync(path.join(ROOT, 'studio-designs', k, 'design.json'), 'utf8'));
    // the fake Home Assistant: every source's preview entity (its state set by the steps below)
    defs[k].slots.forEach((s) => { ENTITIES[s.preview] = [s.family === 'binary_sensor' ? 'off' : '1', { name: s.label, ...(s.family === 'binary_sensor' ? { dc: 'door' } : {}) }]; });
  }
  ENTITIES['vacuum.showcase_robot'] = ['docked', { name: 'Robot vacuum' }];
  RAW['vacuum.showcase_robot'] = raw('vacuum.showcase_robot', 'docked', { friendly_name: 'Robot vacuum', fan_speed: 'standard', battery_level: 80 });
  ENTITIES['fan.showcase_ceiling_fan'] = ['on', { name: 'Ceiling fan' }];
  RAW['fan.showcase_ceiling_fan'] = raw('fan.showcase_ceiling_fan', 'on', { friendly_name: 'Ceiling fan', percentage: 25 });
  const installed = [];
  for (const k of KEYS) {
    const zip = path.join(TMP, fs.readdirSync(TMP).find((f) => f.startsWith(`iniqdash.${k}-`)));
    const fd = new FormData(); fd.append('action', 'install_package'); fd.append('package', new Blob([fs.readFileSync(zip)], { type: 'application/zip' }), path.basename(zip));
    const r = await (await c.send('POST', '/api/studio_widgets.php', { headers: { Origin: L.base, 'X-CSRF-Token': c.csrf }, body: fd })).json();
    if (r.ok && r.package.id === `iniqdash.${k}` && r.widgets.length === 1) { ids[k] = r.widgets[0].id; installed.push(k); }
  }
  const items = KEYS.filter((k) => ids[k]).map((k, i) => ({ id: k, type: 'studio', parent: null, config: { definition: ids[k], entities: Object.fromEntries(defs[k].slots.map((s) => [s.id, s.preview])) },
    layout: { desktop: { x: 1 + (i % 3) * 4, y: 1 + Math.floor(i / 3) * 12, w: 4, h: 12 } } }));
  const dash = { version: 3, app: { id: 'appliances', startPage: 'p', navigation: {} }, pages: [{ id: 'p', name: 'Appliances', nav: true, items }] };
  const cr = await (await c.post('/api/dashboards.php', { action: 'create', name: 'Appliances', dashboard: dash })).json();
  check('A1 the six appliance designs build, install (Widget Studio engine 4) as ordinary Studio widgets and are placed with their entities',
    installed.length === 6 && cr.ok, JSON.stringify({ installed, cr: cr.ok || cr.error }));

  B = await liveBrowser(L, { viewport: { width: 1400, height: 1100 } }); const page = B.page;
  await page.goto(`${L.base}/?d=${cr.entry.id}`); await page.waitForFunction(() => window.editor && window.editor.viewing(), null, { timeout: 25000 }); await wait(2500);
  const read = (k) => page.evaluate(({ k, cids }) => {
    const root = document.querySelector(`[data-grid-id="${k}"]`); if (!root) return null;
    const el = (cid) => root.querySelector(`.stw__c[data-cid="${cid}"]`);
    const anim = (cid) => { const n = el(cid), h = n && n.querySelector('.iqan-host'); if (!h) return null; const svg = h.shadowRoot && h.shadowRoot.querySelector('svg'), a = svg ? svg.getAnimations({ subtree: true }) : [];
      return { playing: h.dataset.playing === 'true', rate: a[0] ? Math.round(a[0].playbackRate * 100) / 100 : null }; };
    const txt = (cid) => { const n = el(cid); return n ? n.textContent.replace(/\s+/g, ' ').trim() : null; };
    return { pill: txt(cids.PhasePill), hero: anim(cids.Hero), suction: cids.Suction ? anim(cids.Suction) : null, tiles: Object.fromEntries(['Phase', 'Stage', 'Status'].filter((n) => cids[n]).map((n) => [n, txt(cids[n])])) };
  }, { k, cids: Object.fromEntries(defs[k].components.map((x) => [x.name, x.id])) });
  const until = async (k, fn, ms = 15000) => { const t0 = Date.now(); let s; while (Date.now() - t0 < ms) { s = await read(k); if (s && fn(s)) return s; await wait(400); } return s; };
  const setState = (id, v) => { ENTITIES[id][0] = v; if (RAW[id]) RAW[id] = { ...RAW[id], state: v }; };

  // ---- A2 every mode of every appliance
  const wrong = [];
  for (const k of KEYS) {
    const def = defs[k], main = def.slots[0].preview, keys = modeKeys(k);
    const hero = def.components.find((x) => x.name === 'Hero');
    for (const [mk, value] of Object.entries(SAMPLES[k])) {
      const mode = def.modes[keys.indexOf(mk)];
      if (!mode) { wrong.push(`${k}:${mk} (no such mode)`); continue; }
      // what the design says: the hero still, unless a rule for this mode sets it running (later rules win)
      let run = 'never', speed = 100;
      (hero.when || []).forEach((r) => { if (r.mode === mode.id) { if (r.set.run) run = r.set.run; if (r.set.speed) speed = r.set.speed; } });
      const pillText = ((def.components.find((x) => x.name === 'PhasePill').when || []).find((r) => r.mode === mode.id) || { set: {} }).set.text;
      setState(main, value);
      const s = await until(k, (x) => x.pill === pillText && !!x.hero && x.hero.playing === (run === 'always') && (run !== 'always' || x.hero.rate === speed / 100));
      if (!(s && s.pill === pillText && s.hero && s.hero.playing === (run === 'always') && (run !== 'always' || s.hero.rate === speed / 100))) wrong.push(`${k}:${value} → ${JSON.stringify(s && { pill: s.pill, hero: s.hero })} (want ${pillText}, ${run} ${speed} %)`);
    }
  }
  check('A2 every mode of every appliance: its state gives the pill\'s words and the hero\'s motion and speed the design sets (40 states)', wrong.length === 0, wrong.slice(0, 4).join(' | '));

  // ---- A3 the fan's speed steps; the robot's suction power
  setState('fan.showcase_ceiling_fan', 'on');
  const rates = [];
  for (const pct of [25, 50, 75, 100]) {
    RAW['fan.showcase_ceiling_fan'] = raw('fan.showcase_ceiling_fan', 'on', { friendly_name: 'Ceiling fan', percentage: pct });
    ENTITIES['fan.showcase_ceiling_fan'][1] = { ...ENTITIES['fan.showcase_ceiling_fan'][1], pct };   // the poll reports the new speed (as Home Assistant does)
    const want = pct > 85 ? 3 : pct > 60 ? 1.9 : pct > 30 ? 1.2 : 0.6;
    const s = await until('ceiling-fan', (x) => x.hero && x.hero.rate === want);
    rates.push([pct, s && s.hero && s.hero.rate]);
  }
  setState('vacuum.showcase_robot', 'cleaning');
  RAW['vacuum.showcase_robot'] = raw('vacuum.showcase_robot', 'cleaning', { friendly_name: 'Robot vacuum', fan_speed: 'max', battery_level: 70 });
  const suck = await until('robot-vacuum', (x) => x.suction && x.suction.playing && x.suction.rate === 1.7);
  check('A3 the ceiling fan turns at its own speed step (25 → 60 %, 50 → 120 %, 75 → 190 %, 100 → 300 %); the robot\'s suction is stronger at max power',
    JSON.stringify(rates) === JSON.stringify([[25, 0.6], [50, 1.2], [75, 1.9], [100, 3]]) && !!suck && suck.suction.rate === 1.7, JSON.stringify({ rates, suck: suck && suck.suction }));

  // ---- A4 a phase tile in the pill's words
  setState('sensor.showcase_dryer_program_phase', 'anti_crease');
  const dry = await until('tumble-dryer', (x) => x.tiles.Phase === 'Anti-crease');
  setState('sensor.showcase_air_fryer_status', 'keep_warm');
  const fry = await until('air-fryer', (x) => x.tiles.Stage === 'Keep warm');
  check('A4 a tile that names the phase says it in the pill\'s words (anti_crease → "Anti-crease", keep_warm → "Keep warm")', dry && dry.tiles.Phase === 'Anti-crease' && fry && fry.tiles.Stage === 'Keep warm',
    JSON.stringify({ dry: dry && dry.tiles, fry: fry && fry.tiles }));
  check('E no page errors', B.errors.length === 0, JSON.stringify(B.errors.slice(0, 3)));
} catch (e) {
  check(`appliances test ran ${e.message}`, false);
} finally {
  if (B) await B.close();
  if (L) await L.close();
  fs.rmSync(TMP, { recursive: true, force: true });
}
