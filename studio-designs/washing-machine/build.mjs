/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// WASHING MACHINE — a Studio Design for a washing machine as Haier's hOn integration reports it (and any washer whose integration
// gives a programme PHASE as text). Writes studio-designs/washing-machine/design.json: a plain Widget Studio definition (schema 2) —
// no code. It shows what the widget system can do with ordinary elements:
//   · the image library (a laundry-room photo) and the animation gallery (the washing machine, soap bubbles, water swirl and spray,
//     steam, a tumble dryer)
//   · WHEN rules on the programme phase: the drum turns at a different SPEED for each phase (wash slow, rinse faster, spin 300 %),
//     becomes a tumble dryer while drying, stops while paused; bubbles while washing, water while rinsing, spray while spinning,
//     steam during the steam / refresh phases; the phase pill changes its words, icon and colour; the programme icon follows the
//     programme (cottons, wool, quick, eco, baby, sport…)
//   · optional source groups: every reading (time left, temperature, spin speed, door, progress) is optional — a copy without that
//     entity simply leaves it out
// Every element stays editable in Widget Studio (its rules under "When…").
//   node studio-designs/washing-machine/build.mjs
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), 'design.json');
const W = 360, H = 500;
const slots = [], properties = [], settings = [], components = [];
const count = {};
let sN = 0, pN = 0, kN = 0;
const hex = (n, len = 8) => n.toString(16).padStart(len, '0');
const slot = (label, family, preview, optional = false) => { const id = `s${hex(0x3a000000 + ++sN)}`; slots.push({ id, label, family, ...(preview ? { preview } : {}), ...(optional ? { optional: true } : {}) }); return id; };
const prop = (name, group) => { const id = `p${hex(0x3a100000 + ++pN)}`; properties.push({ id, name, group, read: 'state' }); return id; };
const setting = (label, component, key) => settings.push({ id: `k${hex(0x3a200000 + ++kN)}`, label, component, key });
/** a component; o: { name, bind, unit, when, pin, data, showWhen } */
function c(type, name, x, y, w, h, config, o = {}) {
  count[type] = (count[type] || 0) + 1;
  const id = `${type}-${count[type]}`;
  const x0 = { id, name, type, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), config, data: o.data || {} };
  if (o.bind) x0.binding = { source: 'ha', property: o.bind, ...(o.unit ? { unit: o.unit } : {}) };
  if (o.when) x0.when = o.when;
  if (o.pin) x0.pin = o.pin;
  if (o.showWhen) x0.showWhen = { property: o.showWhen };
  components.push(x0);
  return id;
}

// ---- the DATA: one source group per hOn sensor (the phase is the one that matters; the others are optional)
const S_PHASE = slot('Programme phase', 'sensor', 'sensor.hon_washer_program_phase');
const S_STATUS = slot('Machine status', 'sensor', 'sensor.hon_washer_machine_status', true);
const S_PROG = slot('Programme', 'sensor', 'sensor.hon_washer_program', true);
const S_LEFT = slot('Time remaining', 'sensor', 'sensor.hon_washer_remaining_time', true);
const S_TEMP = slot('Temperature', 'sensor', 'sensor.hon_washer_temperature', true);
const S_SPIN = slot('Spin speed', 'sensor', 'sensor.hon_washer_spin_speed', true);
const S_DOOR = slot('Door lock', 'binary_sensor', 'binary_sensor.hon_washer_door_lock', true);
const P_PHASE = prop('Phase', S_PHASE), P_STATUS = prop('Status', S_STATUS), P_PROG = prop('Programme', S_PROG), P_LEFT = prop('Time left', S_LEFT),
  P_TEMP = prop('Temperature', S_TEMP), P_SPIN = prop('Spin speed', S_SPIN), P_DOOR = prop('Door unlocked', S_DOOR);

// ---- the PHASES, as words the phase may CONTAIN (hOn's values, and the usual wording of other integrations; any case)
// hOn may also report the phase as its RAW CODE (a number: Haier's prPhase) — each code is listed with its phase; a number matches only
// that exact value (Widget Studio's "contains any of": a whole-number word is a code)
const PH = {
  ready: 'ready, end, finish, complet, idle, standby, off, 0, 10',
  wash: 'wash, heat, weigh, soak, 1, 2, 12, 13, 14, 15, 16, 25, 26, 27',
  rinse: 'rins, 4, 5, 6, 17, 18',
  spin: 'spin, drain, 3, 11',
  dry: 'dry, tumbl, cool, 7, 20',
  steam: 'steam, refresh, crease, 9, 24',
};
const PAUSE = 'pause, paused, suspend', FAULT = 'error, fault, alarm';
const on = (property, words, set) => ({ property, test: 'has', value: words, set });
// MODES: the named states every placed copy maps to ITS machine's states (two washers of different makes: two copies, each its own states)
const modes = [];
let mN = 0;
const mode = (name, property, words) => { const id = `m${hex(0x3a300000 + ++mN)}`; modes.push({ id, name, property, words }); return id; };
const M = { ready: mode('Ready', P_PHASE, PH.ready), wash: mode('Washing', P_PHASE, PH.wash), rinse: mode('Rinsing', P_PHASE, PH.rinse), spin: mode('Spinning', P_PHASE, PH.spin),
  dry: mode('Drying', P_PHASE, PH.dry), steam: mode('Steam', P_PHASE, PH.steam), pause: mode('Paused', P_STATUS, PAUSE), fault: mode('Error', P_STATUS, FAULT) };
const md = (mid, set) => ({ mode: mid, set });

const C = { card: '#121925', card2: '#18212f', text: '#f3f5f9', sub: '#9aa4b5', line: '#263042', water: '#3fb6ff', spin: '#ff9233' };
const T = (size, weight, color, extra = {}) => ({ font: 'theme', fontSize: size, fontWeight: weight, color, align: 'left', valign: 'middle', mode: 'static', ...extra });
const TOP = { h: 'left', v: 'top' }, TOPR = { h: 'right', v: 'top' }, MID = { h: 'center', v: 'top' }, BOT = { h: 'left', v: 'bottom' };
const A = (id) => `assets/animations/${id}.svg`;

// the card and its photo header (the image library's laundry room, darkened into the card)
c('shape', 'Card', 0, 0, W, H, { shape: 'rounded', radius: 24, fillMode: 'linear', fill: C.card2, fill2: C.card, angle: 180, borderWidth: 1, borderColor: C.line, shadow: 'card' });
c('image', 'Photo', 0, 0, W, 168, { image: 'assets/img/library/rooms/laundry.webp', fit: 'cover', radius: 24, opacity: 55, focusY: 60 }, { pin: { h: 'stretch', v: 'top' } });
c('shape', 'PhotoFade', 0, 60, W, 110, { shape: 'rectangle', fillMode: 'linear', fill: C.card2, fillOpacity: 0, fill2: C.card2, fill2Opacity: 100, angle: 180 }, { pin: { h: 'stretch', v: 'top' } });

// title (a copy setting), the programme with its icon, the phase pill
const title = c('text', 'Title', 20, 16, 220, 28, T(19, 650, C.text, { text: 'Washing machine', shadow: true }), { pin: TOP });
setting('Title', title, 'text');
c('icon', 'ProgrammeIcon', 20, 48, 22, 22, { icon: 'mdi:washing-machine', iconSize: 18, color: 'accent' }, { pin: TOP, when: [
  on(P_PROG, 'cotton', { icon: 'mdi:tshirt-crew' }), on(P_PROG, 'wool, hand', { icon: 'mdi:sheep' }), on(P_PROG, 'quick, rapid, express, 14, 15, 20', { icon: 'mdi:timer-fast-outline' }),
  on(P_PROG, 'eco', { icon: 'mdi:leaf' }), on(P_PROG, 'baby, allerg, hygien', { icon: 'mdi:baby-face-outline' }), on(P_PROG, 'sport, outdoor', { icon: 'mdi:run' }),
  on(P_PROG, 'synthet, mix, colour, color, delicate', { icon: 'mdi:hanger' }), on(P_PROG, 'drum, clean, tub', { icon: 'mdi:spray-bottle' })] });
c('text', 'Programme', 46, 46, 200, 26, T(14, 500, C.sub, { mode: 'value', fallback: 'No programme', case: 'capitalize', shadow: true }), { bind: P_PROG, data: { value: 'Cottons' }, pin: TOP });
c('badge', 'PhasePill', 238, 18, 104, 30, { text: 'Idle', icon: 'mdi:power-sleep', tone: 'neutral', style: 'filled', textSize: 13 }, { pin: TOPR, when: [
  md(M.ready, { text: 'Ready', icon: 'mdi:check-circle-outline', tone: 'success' }),
  md(M.wash, { text: 'Washing', icon: 'mdi:water', tone: 'info' }),
  md(M.rinse, { text: 'Rinsing', icon: 'mdi:water-sync', tone: 'cool' }),
  md(M.spin, { text: 'Spinning', icon: 'mdi:rotate-right', tone: 'accent' }),
  md(M.dry, { text: 'Drying', icon: 'mdi:tumble-dryer', tone: 'warning' }),
  md(M.steam, { text: 'Steam', icon: 'mdi:weather-fog', tone: 'purple' }),
  md(M.pause, { text: 'Paused', icon: 'mdi:pause-circle-outline', tone: 'neutral' }),
  md(M.fault, { text: 'Error', icon: 'mdi:alert-circle-outline', tone: 'danger' })] });

// ---- the HERO: the drum, and the effect layers around it — each phase its own motion and speed
const hero = { x: 78, y: 78, s: 204 };
// soap bubbles behind the machine while washing
c('animation', 'Bubbles', hero.x - 40, hero.y - 26, hero.s + 80, hero.s + 40, { src: A('showcase/soap-bubbles'), fit: 'contain', run: 'never', stopped: 'hide', speed: 80, opacity: 85 }, { pin: MID, when: [
  md(M.wash, { run: 'always' }), md(M.pause, { run: 'never' })] });
// the machine: still when idle, its own speed per phase, a tumble dryer while drying, paused while paused
c('animation', 'Drum', hero.x, hero.y, hero.s, hero.s, { src: A('showcase/washing-machine'), fit: 'contain', run: 'never', stopped: 'pause', speed: 100 }, { pin: MID, when: [
  md(M.wash, { run: 'always', speed: 60 }),
  md(M.rinse, { run: 'always', speed: 120 }),
  md(M.spin, { run: 'always', speed: 300 }),
  md(M.dry, { run: 'always', speed: 90, src: A('showcase/tumble-dryer') }),
  md(M.steam, { run: 'always', speed: 45 }),
  md(M.pause, { run: 'never' })] });
// fresh water swirling in front of the door while rinsing
c('animation', 'RinseWater', hero.x + 45, hero.y + 62, 80, 80, { src: A('simple/water-swirl'), fit: 'contain', run: 'never', stopped: 'hide', speed: 110, opacity: 80 }, { pin: MID, when: [
  md(M.rinse, { run: 'always' }), md(M.pause, { run: 'never' })] });
// water thrown out on both sides while spinning (fast)
c('animation', 'SpinSprayLeft', hero.x - 48, hero.y + 56, 64, 64, { src: A('simple/water-spray'), fit: 'contain', run: 'never', stopped: 'hide', speed: 220, opacity: 75 }, { pin: MID, when: [
  md(M.spin, { run: 'always' }), md(M.pause, { run: 'never' })] });
c('animation', 'SpinSprayRight', hero.x + hero.s - 16, hero.y + 56, 64, 64, { src: A('simple/water-spray'), fit: 'contain', run: 'never', stopped: 'hide', speed: 220, opacity: 75 }, { pin: MID, when: [
  md(M.spin, { run: 'always' }), md(M.pause, { run: 'never' })] });
// steam rising above the machine during the steam / refresh phases and while drying
c('animation', 'Steam', hero.x + 35, hero.y - 44, 100, 70, { src: A('showcase/steam'), fit: 'contain', run: 'never', stopped: 'hide', speed: 70, opacity: 80 }, { pin: MID, when: [
  md(M.steam, { run: 'always' }), md(M.dry, { run: 'always', speed: 50, opacity: 55 }), md(M.pause, { run: 'never' })] });
// a small spin-speed animation that also follows the phase: a calm fan while rinsing, full speed while spinning
c('animation', 'SpinIndicator', 296, 300, 44, 44, { src: A('simple/fan'), fit: 'contain', run: 'never', stopped: 'pause', speed: 50, opacity: 90 }, { pin: TOPR, showWhen: P_SPIN, when: [
  md(M.wash, { run: 'always', speed: 40 }), md(M.rinse, { run: 'always', speed: 90 }), md(M.spin, { run: 'always', speed: 300 }), md(M.pause, { run: 'never' })] });

// ---- the READINGS
c('text', 'TimeLeft', 20, 286, 170, 50, T(40, 650, C.text, { mode: 'value', decimals: '0', suffix: ' min', fallback: '—' }), { bind: P_LEFT, unit: 'hide', data: { value: 48 }, pin: BOT, showWhen: P_LEFT,
  when: [md(M.ready, { mode: 'static', text: 'Done' })] });
c('text', 'TimeLeftLabel', 20, 334, 170, 20, T(12.5, 500, C.sub, { text: 'Time left' }), { pin: BOT, showWhen: P_LEFT, when: [md(M.ready, { text: 'Ready to unload' })] });
c('label-value', 'SpinSpeed', 190, 296, 104, 44, { label: 'Spin', icon: 'mdi:rotate-right', unit: 'rpm', layout: 'stack', labelColor: 'neutral', valueSize: 17, labelSize: 12 }, { bind: P_SPIN, unit: 'hide', data: { value: 1400 }, pin: BOT, showWhen: P_SPIN });
// the tiles
const tile = (name, x, w) => c('shape', name, x, 372, w, 108, { shape: 'rounded', radius: 18, fillMode: 'solid', fill: '#1d2635', borderWidth: 1, borderColor: C.line, shadow: 'none' }, { pin: BOT });
tile('TempTile', 20, 100); tile('DoorTile', 130, 100); tile('ProgTile', 240, 100);
c('icon', 'TempIcon', 32, 384, 24, 24, { icon: 'mdi:thermometer-water', iconSize: 20, color: 'warning' }, { pin: BOT });
c('text', 'Temp', 32, 412, 80, 30, T(20, 650, C.text, { mode: 'value', decimals: '0', suffix: '°', fallback: '—' }), { bind: P_TEMP, unit: 'hide', data: { value: 40 }, pin: BOT });
c('text', 'TempLabel', 32, 444, 80, 20, T(12, 500, C.sub, { text: 'Water' }), { pin: BOT });
c('icon', 'DoorIcon', 142, 384, 24, 24, { icon: 'mdi:lock-outline', iconSize: 20, color: 'info' }, { pin: BOT, when: [{ property: P_DOOR, test: 'is', value: 'on', set: { icon: 'mdi:lock-open-variant-outline', color: 'success' } }] });
c('status', 'Door', 142, 412, 84, 30, { label: '', onText: 'Open', offText: 'Locked', onColor: 'success', offColor: 'info', showText: true, pulse: false, textSize: 15 }, { bind: P_DOOR, data: { on: false }, pin: BOT });
c('text', 'DoorLabel', 142, 444, 80, 20, T(12, 500, C.sub, { text: 'Door' }), { pin: BOT });
c('icon', 'StatusIcon', 252, 384, 24, 24, { icon: 'mdi:information-outline', iconSize: 20, color: 'neutral' }, { pin: BOT });
c('text', 'Status', 252, 412, 84, 30, T(15, 650, C.text, { mode: 'value', case: 'capitalize', fallback: '—' }), { bind: P_STATUS, data: { value: 'Running' }, pin: BOT });
c('text', 'StatusLabel', 252, 444, 80, 20, T(12, 500, C.sub, { text: 'Machine' }), { pin: BOT });

const def = {
  schema: 2,
  meta: { name: 'Washing Machine', collection: 'studio-design', category: 'appliances', icon: 'mdi:washing-machine',
    description: 'A washing machine (Haier hOn or any washer with a programme phase): the drum turns at its own speed per phase — wash, rinse, spin, dry, steam — with bubbles, water, spray and steam.' },
  canvas: { w: W, h: H, minScale: 60 },
  slots, properties, modes, settings, components,
};
fs.writeFileSync(OUT, `${JSON.stringify(def, null, 1)}\n`);
console.log(`washing machine: ${components.length} components, ${components.filter((x) => x.when).length} with rules (${components.reduce((n, x) => n + (x.when ? x.when.length : 0), 0)} rules), ${slots.length} source groups → ${OUT}`);
