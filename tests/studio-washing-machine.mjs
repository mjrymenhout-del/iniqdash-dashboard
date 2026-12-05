/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE WASHING MACHINE DESIGN (studio-designs/washing-machine), end to end with a FAKE Home Assistant that reports the washer like
// Haier's hOn integration (program phase, machine status, programme, remaining time, temperature, spin speed, door lock):
//   W1  the package installs (engine 4) as an ordinary Studio widget; placed on a dashboard with the washer's entities
//   W2  each PHASE drives the animations: washing → drum 60 % + soap bubbles · rinse → 120 % + water swirl · spin → 300 % + spray on
//       both sides · drying → the drum becomes a tumble dryer + steam · steam → 45 % + steam; the phase pill follows (words, icon)
//   W3  paused (machine status) → the drum stops where it is, the effects stop · ready → still, pill Ready, time left "Done"
//   W4  the programme icon follows the programme (cottons → t-shirt, wool → sheep)
//   W5  an optional source left empty (no spin-speed entity): its reading and indicator are left out of that copy
//   W6  the design opens in Widget Studio: its MODES (Widget settings) and the Drum's rules naming those modes, editable
//   M1  a COPY's Edit dialog: the entity first (General), picking the phase sensor fills the device's other sources; a Modes section
//       lists the device's own states (Home Assistant's options) as chips, preselected by the design's words
//   M2  a second machine of another make (its phase says "centrifuge"): its copy maps Spinning to that state and chooses its own drum
//       speed for it — the other copy is unchanged
//   E   no page errors
//   SHOTS=<dir> node tests/studio-washing-machine.mjs → a screenshot of each phase
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { live, liveBrowser, ENTITIES, RAW, REGISTRY } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'iq-washer-'));
execFileSync('node', [path.join(ROOT, 'studio-designs/washing-machine/build.mjs')], { stdio: 'pipe' });
execFileSync(path.join(ROOT, 'packaging/design-zip.sh'), [path.join(ROOT, 'studio-designs/washing-machine'), TMP], { stdio: 'pipe' });
const ZIP = path.join(TMP, fs.readdirSync(TMP).find((f) => f.endsWith('.zip')));
const SHOTS = process.env.SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const W = 'sensor.hon_washer_';
Object.assign(ENTITIES, {
  [`${W}program_phase`]: ['washing', { name: 'Washing machine Program phase' }],
  [`${W}machine_status`]: ['running', { name: 'Washing machine Machine status' }],
  [`${W}program`]: ['cottons', { name: 'Washing machine Program' }],
  [`${W}remaining_time`]: ['48', { name: 'Washing machine Remaining time', unit: 'min' }],
  [`${W}temperature`]: ['40', { name: 'Washing machine Temperature', unit: '°C' }],
  [`${W}spin_speed`]: ['1400', { name: 'Washing machine Spin speed', unit: 'rpm' }],
  'binary_sensor.hon_washer_door_lock': ['off', { name: 'Washing machine Door lock', dc: 'lock' }],
});
const set = (id, v) => { ENTITIES[id][0] = v; };
// Home Assistant's DEVICE REGISTRY: the seven hOn entities belong to one device, "Haier washing machine"
REGISTRY.devices.dev_haier = { name: 'Haier washing machine', model: 'HW100' };
Object.keys(ENTITIES).filter((id) => id.includes('hon_washer_')).forEach((id) => { REGISTRY.entities[id] = { di: 'dev_haier', pl: 'hon' }; });

let L, B;
try {
  L = await live();
  const c = L.client(); await c.login();
  const fd = new FormData(); fd.append('action', 'install_package'); fd.append('package', new Blob([fs.readFileSync(ZIP)], { type: 'application/zip' }), path.basename(ZIP));
  const ir = await (await c.send('POST', '/api/studio_widgets.php', { headers: { Origin: L.base, 'X-CSRF-Token': c.csrf }, body: fd })).json();
  const def = JSON.parse(fs.readFileSync(path.join(ROOT, 'studio-designs/washing-machine/design.json'), 'utf8'));
  check('W1 the Washing Machine package installs (Widget Studio engine 4) as one ordinary Studio widget', ir.ok && ir.package.id === 'iniqdash.washing-machine' && ir.widgets.length === 1 && JSON.parse(fs.readFileSync(path.join(ROOT, 'studio-designs/washing-machine/package.json'), 'utf8')).requires.studioEngine === 4, JSON.stringify(ir).slice(0, 300));
  const wid = ir.widgets[0].id;
  const slot = (label) => def.slots.find((s) => s.label === label).id;
  const ents = { [slot('Programme phase')]: `${W}program_phase`, [slot('Machine status')]: `${W}machine_status`, [slot('Programme')]: `${W}program`, [slot('Time remaining')]: `${W}remaining_time`,
    [slot('Temperature')]: `${W}temperature`, [slot('Spin speed')]: `${W}spin_speed`, [slot('Door lock')]: 'binary_sensor.hon_washer_door_lock' };
  const noSpin = { ...ents }; delete noSpin[slot('Spin speed')];

  B = await liveBrowser(L, { viewport: { width: 1200, height: 900 } }); const page = B.page;
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const E = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms = 300) => page.waitForTimeout(ms);
  await wait(900);
  await E(async () => { await window.IniqStudioLibrary.refresh?.(); });
  const r = await E(({ wid, ents, noSpin }) => {
    const m = window.editor.getModel();
    m.pages[0].items = [{ id: 'washer', type: 'studio', parent: null, config: { definition: wid, entities: ents }, layout: { desktop: { x: 1, y: 1, w: 5, h: 11 }, tablet: { x: 1, y: 1, w: 5, h: 11 }, mobile: { w: 4, h: 11 } } },
      { id: 'washer2', type: 'studio', parent: null, config: { definition: wid, entities: noSpin }, layout: { desktop: { x: 6, y: 1, w: 5, h: 11 }, tablet: { x: 6, y: 1, w: 3, h: 11 }, mobile: { w: 4, h: 11 } } }];
    return window.editor.setModel(m);
  }, { wid, ents, noSpin });
  check('…placed on a dashboard with the washer\'s seven entities (and a second copy without a spin-speed entity)', r && r.ok !== false, JSON.stringify(r));

  // the state of one copy: its named elements (each animation's picture, running, rate), the pill, the time left
  const IDS = Object.fromEntries(def.components.map((x) => [x.name, x.id]));
  const read = (id = 'washer') => E(({ id, IDS }) => {
    const root = document.querySelector(`[data-grid-id="${id}"]`); if (!root) return null;
    const el = (name) => root.querySelector(`.stw__c[data-cid="${IDS[name]}"]`);
    const anim = (name) => { const n = el(name), h = n && n.querySelector('.iqan-host'); if (!h) return null; const svg = h.shadowRoot && h.shadowRoot.querySelector('svg'), a = svg ? svg.getAnimations({ subtree: true }) : [];
      return { src: (h.__c || {}).src || '', playing: h.dataset.playing, hidden: h.dataset.stopped === 'hide' && h.dataset.playing === 'false', rate: a[0] ? a[0].playbackRate : null, absent: n.hasAttribute('data-absent') }; };
    const txt = (name) => { const n = el(name); return n ? n.textContent.replace(/\s+/g, ' ').trim() : null; };
    const icon = (name) => { const n = el(name); const i = n && n.querySelector('[data-icon]'); return i ? i.dataset.icon : (n && n.innerHTML.match(/mdi:[a-z0-9-]+/) || [null])[0]; };
    return { drum: anim('Drum'), bubbles: anim('Bubbles'), rinse: anim('RinseWater'), sprayL: anim('SpinSprayLeft'), sprayR: anim('SpinSprayRight'), steam: anim('Steam'), spinInd: anim('SpinIndicator'),
      pill: txt('PhasePill'), time: txt('TimeLeft'), prog: txt('Programme'), progIcon: icon('ProgrammeIcon'), spinAbsent: !!(el('SpinSpeed') && el('SpinSpeed').hasAttribute('data-absent')),
      spinShown: !!(el('SpinSpeed') && el('SpinSpeed').offsetParent && !el('SpinSpeed').hasAttribute('data-absent')) };
  }, { id, IDS });
  const until = async (fn, ms = 25000) => { const t0 = Date.now(); let s; while (Date.now() - t0 < ms) { s = await read(); if (s && fn(s)) return s; await wait(500); } return s; };
  const shot = async (name) => { if (SHOTS) { const el = await page.$('[data-grid-id="washer"]'); if (el) await el.screenshot({ path: path.join(SHOTS, `washer-${name}.png`) }); } };

  // ---- W2 phases
  let s = await until((x) => x.pill === 'Washing' && x.drum && x.drum.playing === 'true');
  check('W2a WASHING: drum turning at 60 %, soap bubbles, pill "Washing" — the other effects hidden',
    s.drum.rate === 0.6 && s.bubbles.playing === 'true' && s.rinse.hidden && s.sprayL.hidden && s.steam.hidden && /washing-machine/.test(s.drum.src), JSON.stringify(s));
  await shot('1-washing');
  set(`${W}program_phase`, 'rinse');
  s = await until((x) => x.pill === 'Rinsing');
  check('W2b RINSE: the drum faster (120 %), the water swirl in front, bubbles gone', s.drum.rate === 1.2 && s.rinse.playing === 'true' && s.bubbles.hidden, JSON.stringify(s));
  await shot('2-rinse');
  set(`${W}program_phase`, 'spin');
  s = await until((x) => x.pill === 'Spinning');
  check('W2c SPIN: full speed (300 %), water sprayed on both sides, the spin indicator racing', s.drum.rate === 3 && s.sprayL.playing === 'true' && s.sprayR.playing === 'true' && s.spinInd.rate === 3, JSON.stringify(s));
  await shot('3-spin');
  // hOn's RAW phase CODES (a number instead of a word): 2 washing, 3 / 11 spin, 4 rinse, 24 steam — a code matches only exactly (13 is washing, never spin)
  const codes = [];
  for (const [code, pill, rate] of [['2', 'Washing', 0.6], ['13', 'Washing', 0.6], ['3', 'Spinning', 3], ['4', 'Rinsing', 1.2], ['11', 'Spinning', 3], ['24', 'Steam', 0.45]]) {
    set(`${W}program_phase`, code); s = await until((x) => x.pill === pill && x.drum && x.drum.rate === rate, 12000); codes.push([code, s.pill, s.drum && s.drum.rate]);
  }
  check('W2f hOn phase CODES: 2 and 13 wash (60 %), 3 and 11 spin (300 %), 4 rinses, 24 steams — a number matches only exactly',
    codes.every(([c, p, r], i) => p === ['Washing', 'Washing', 'Spinning', 'Rinsing', 'Spinning', 'Steam'][i] && r === [0.6, 0.6, 3, 1.2, 3, 0.45][i]), JSON.stringify(codes));
  set(`${W}program_phase`, 'spin'); await until((x) => x.pill === 'Spinning');
  set(`${W}program_phase`, 'drying');
  s = await until((x) => x.pill === 'Drying');
  check('W2d DRYING: the drum becomes a tumble dryer (90 %), light steam', /tumble-dryer/.test(s.drum.src) && s.drum.playing === 'true' && s.steam.playing === 'true', JSON.stringify(s));
  await shot('4-drying');
  set(`${W}program_phase`, 'steam');
  s = await until((x) => x.pill === 'Steam');
  check('W2e STEAM: back to the washing machine, slow (45 %), steam rising', /washing-machine/.test(s.drum.src) && s.drum.rate === 0.45 && s.steam.playing === 'true', JSON.stringify(s));
  // ---- W3 pause · ready
  set(`${W}program_phase`, 'washing'); set(`${W}machine_status`, 'pause');
  s = await until((x) => x.pill === 'Paused');
  check('W3a PAUSED: the drum stops where it is (still frame), the bubbles stop, pill "Paused"', s.drum.playing === 'false' && !s.drum.hidden && s.bubbles.playing === 'false', JSON.stringify(s));
  await shot('5-paused');
  set(`${W}machine_status`, 'ready'); set(`${W}program_phase`, 'ready'); set(`${W}remaining_time`, '0');
  s = await until((x) => x.pill === 'Ready');
  check('W3b READY: everything still, pill "Ready", time left says "Done"', s.drum.playing === 'false' && s.bubbles.hidden && s.time === 'Done', JSON.stringify(s));
  await shot('6-ready');
  // ---- W4 the programme
  const ic1 = s.progIcon;
  set(`${W}program`, 'wool'); set(`${W}program_phase`, 'washing'); set(`${W}machine_status`, 'running');
  s = await until((x) => /sheep/.test(x.progIcon || '') && x.pill === 'Washing');
  check('W4 the programme icon follows the programme (cottons → t-shirt, wool → sheep); the programme name shown', /tshirt/.test(ic1 || '') && /sheep/.test(s.progIcon || '') && /wool/i.test(s.prog || ''), JSON.stringify({ ic1, ic2: s.progIcon, prog: s.prog }));
  // ---- W5 the copy without a spin-speed entity
  const s2 = await read('washer2');
  check('W5 an optional source left empty: that copy leaves out its spin speed (the copy with the entity shows it)', s2 && s2.spinAbsent && !s.spinAbsent, JSON.stringify({ with: s.spinAbsent, without: s2 && s2.spinAbsent }));
  // ---- W6 Widget Studio
  await E(() => window.editor.setEditing(true)); await wait(300);
  await page.click('[data-k=studio]'); await page.waitForSelector('dialog.wst[open]'); await wait(500);
  const S = 'dialog.wst[open]';
  await page.click(`${S} [data-k=wst-widget-open]`).then(() => page.click(`${S} [data-k=wst-wcard][data-key="def:${wid}"]`)); await wait(900);
  const drumId = def.components.find((x) => x.name === 'Drum').id;
  await E(({ S, drumId }) => document.querySelector(S).studio.select(drumId), { S, drumId }); await wait(500);
  const rules = await E((S) => [...document.querySelectorAll(`${S} [data-k=wst-when-rule]`)].map((r) => ({ prop: r.querySelector('[data-k=wst-when-prop]').value, key: r.querySelector('[data-k=wst-when-key]').value })), S);
  const modeNames = def.modes.map((m) => m.name);
  check('W6 in Widget Studio the Drum shows its six rules under When…, each naming a MODE (Washing, Spinning…) — editable', rules.length === 6 && rules.every((x) => x.prop.startsWith('mode:')) && modeNames.includes('Spinning') && modeNames.length === 8, JSON.stringify({ rules, modeNames }));
  await page.click(`${S} [data-k=wst-close]`).catch(() => {}); await wait(400);
  // ---- M0 a copy's Edit dialog: choosing the DEVICE (Home Assistant's device registry) fills every source from it
  {
    await E(() => { const m = window.editor.getModel(); m.pages[0].items.find((x) => x.id === 'washer2').config.entities = {}; window.editor.setModel(m); }); await wait(800);
    await page.click('.ed-canvas [data-grid-id="washer2"]', { position: { x: 20, y: 20 }, force: true }); await wait(300);
    await E(() => document.querySelector('[data-k="edit-config"]').click()); await page.waitForSelector('dialog.ed-dlg--cfg[open] .ef', { timeout: 10000 }); await wait(800);
    const D0 = 'dialog.ed-dlg--cfg[open]';
    await page.waitForSelector(`${D0} [data-k=slot-device-row]:not([hidden])`, { timeout: 10000 });
    const offered = await E((D) => [...document.querySelectorAll(`${D} [data-k=slot-device] option`)].map((o) => o.textContent), D0);
    const auto = await E((D) => document.querySelector(`${D} [data-k=slot-device]`).value, D0);   // the only washer: chosen and filled at once
    if (auto !== 'dev_haier') { await page.selectOption(`${D0} [data-k=slot-device]`, 'dev_haier'); } await wait(800);
    const note = await E((D) => document.querySelector(`${D} [data-k=slots-filled]`)?.textContent || '', D0);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'washer-device.png') });
    await page.click(`${D0} .ecfg-foot button:has-text("Apply")`); await wait(800);
    const got = await E(() => window.editor.getModel().pages[0].items.find((x) => x.id === 'washer2').config.entities || {});
    const same = Object.keys(ents).every((k) => got[k] === ents[k]) && Object.keys(got).length === Object.keys(ents).length;
    check('M0 a copy\'s Edit dialog offers the DEVICE ("Haier washing machine"); the only washer is chosen at once and fills all seven sources with that device\'s entities, each the right one',
      auto === 'dev_haier' && offered.includes('Haier washing machine') && /7 of 7 sources filled from Haier washing machine/.test(note) && same, JSON.stringify({ auto, offered, note, got }));
  }
  // ---- M1 a copy's Edit dialog: the entity first, the device's other sources filled, the Modes with the device's own states
  RAW[`${W}program_phase`] = { entity_id: `${W}program_phase`, state: 'washing', attributes: { friendly_name: 'Washing machine Program phase', device_class: 'enum', options: ['ready', 'weighting', 'washing', 'rinse', 'spin', 'drying', 'steam'] }, last_changed: '2026-10-23T10:00:00+00:00', last_updated: '2026-10-23T10:00:00+00:00' };
  await E(() => { const m = window.editor.getModel(); m.pages[0].items.find((x) => x.id === 'washer2').config.entities = {}; window.editor.setModel(m); }); await wait(800);
  await page.click('.ed-canvas [data-grid-id="washer2"]', { position: { x: 20, y: 20 }, force: true }); await wait(300);
  await E(() => document.querySelector('[data-k="edit-config"]').click()); await page.waitForSelector('dialog.ed-dlg--cfg[open] .ef', { timeout: 10000 }); await wait(800);
  const D = 'dialog.ed-dlg--cfg[open]';
  const firstSec = await E((D) => { const g = document.querySelector(`${D} .ef > .ef-sec`); return g ? [...g.querySelectorAll('[data-group]')].map((x) => x.dataset.group) : []; }, D);
  // pick the phase entity in its slot

  await page.click(`${D} .ef-slot[data-slot="Programme phase"] [data-k=iqp-choose]`); await wait(400);
  await page.fill(`${D} .ef-slot[data-slot="Programme phase"] input[type=search], ${D} .ef-slot[data-slot="Programme phase"] .iqp__search`, 'program phase').catch(() => {}); await wait(600);
  await page.click(`${D} .ef-slot[data-slot="Programme phase"] [data-entity="${W}program_phase"], ${D} .ef-slot[data-slot="Programme phase"] [data-id="${W}program_phase"]`).catch(async () => {
    await E(({ D, id }) => { const o = [...document.querySelectorAll(`${D} .ef-slot[data-slot="Programme phase"] [role=option], ${D} .ef-slot[data-slot="Programme phase"] button`)].find((b) => (b.dataset.entity || b.dataset.id || b.textContent).includes(id) || /Program phase/i.test(b.textContent)); if (o) o.click(); }, { D, id: `${W}program_phase` }); });
  await wait(1500);
  const filled = await E((D) => ({ note: document.querySelector(`${D} [data-k=slots-filled]`)?.textContent || '', chips: [...document.querySelectorAll(`${D} [data-k=mode][data-mode] [data-k=mode-state]`)].length,
    spin: [...document.querySelectorAll(`${D} [data-k=mode]`)].map((m) => [m.querySelector('b').textContent, [...m.querySelectorAll('[data-k=mode-state][aria-pressed=true]')].map((c) => c.dataset.state).join('|')]) }), D);
  check('M1 a copy\'s Edit dialog: the entity comes first; picking the phase sensor fills the device\'s other sources; each mode lists the device\'s states, the matching ones preselected (Spinning → spin)',
    firstSec[0] === 'ha' && /filled from (the same device|Haier washing machine)/.test(filled.note) && filled.chips >= 7 && filled.spin.some(([n, on]) => n === 'Spinning' && on === 'spin'), JSON.stringify({ firstSec, filled }));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'washer-edit-modes.png') });
  await page.click(`${D} .ecfg-foot button:has-text("Cancel")`).catch(() => page.keyboard.press('Escape')); await wait(500);
  // ---- M2 another make: its phase reports "centrifuge"; that copy maps Spinning to it and chooses its own drum speed (150 %)
  ENTITIES['sensor.samsung_washer_job_state'] = ['centrifuge', { name: 'Samsung washer job state' }];
  const spinId = def.modes.find((m) => m.name === 'Spinning').id;
  await E(({ wid, ents, spinId, drumId }) => { const m = window.editor.getModel(); const it = m.pages[0].items.find((x) => x.id === 'washer2');
    it.config = { definition: wid, entities: { ...ents, [Object.keys(ents)[0]]: 'sensor.samsung_washer_job_state' }, modes: { [spinId]: { states: ['centrifuge'], set: { [drumId]: { speed: 150 } } } } };
    window.editor.setModel(m); }, { wid, ents: noSpin, spinId, drumId });
  set(`${W}program_phase`, 'spin'); set(`${W}machine_status`, 'running');
  const sa = await until(() => true, 3000) && await (async () => { const t0 = Date.now(); let x; while (Date.now() - t0 < 25000) { x = await read('washer2'); if (x && x.pill === 'Spinning') break; await wait(500); } return x; })();
  const sh = await until((x) => x.pill === 'Spinning');
  check('M2 another make: the copy whose machine says "centrifuge" shows Spinning, with ITS drum speed (150 %); the hOn copy keeps the design\'s (300 %)',
    sa && sa.pill === 'Spinning' && sa.drum.rate === 1.5 && sh.drum.rate === 3, JSON.stringify({ other: sa && [sa.pill, sa.drum.rate], hon: [sh.pill, sh.drum.rate] }));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'washer-studio.png') });
  check('E no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  console.error(e); check('the test ran to the end', false, String(e));
} finally {
  if (B) await B.close(); if (L) await L.close();
  fs.rmSync(TMP, { recursive: true, force: true });
}
