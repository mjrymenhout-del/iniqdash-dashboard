/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// DISHWASHER — a Studio Design on the appliance template (studio-designs/_kit: the Washing Machine card). The spray arms turn at their own
// speed for every phase — pre-wash, washing, rinsing — with suds while it washes, water sprayed on both sides, drops while it rinses and steam
// while it dries. Any dishwasher whose integration reports a programme phase.   node studio-designs/dishwasher/build.mjs
import { appliance, write } from '../_kit/appliance.mjs';
const hs = 204;
write(new URL('.', import.meta.url).pathname, appliance({
  seed: 0x3f, name: 'Dishwasher', title: 'Dishwasher', icon: 'mdi:dishwasher', photo: 'assets/img/library/rooms/kitchen.webp',
  description: 'A dishwasher: the spray arms turn at their own speed for every phase, with suds while washing, water sprayed on both sides, drops while rinsing and steam while drying.',
  sources: [
    { label: 'Programme phase', family: 'sensor', preview: 'sensor.showcase_dishwasher_program_phase', props: [{ key: 'phase', name: 'Phase' }] },
    { label: 'Machine status', family: 'sensor', preview: 'sensor.showcase_dishwasher_machine_status', optional: true, props: [{ key: 'status', name: 'Status' }] },
    { label: 'Programme', family: 'sensor', preview: 'sensor.showcase_dishwasher_program', optional: true, props: [{ key: 'prog', name: 'Programme' }] },
    { label: 'Time remaining', family: 'sensor', preview: 'sensor.showcase_dishwasher_remaining_time', optional: true, props: [{ key: 'left', name: 'Time left' }] },
    { label: 'Temperature', family: 'sensor', preview: 'sensor.showcase_dishwasher_temperature', optional: true, props: [{ key: 'temp', name: 'Temperature' }] },
    { label: 'Door', family: 'binary_sensor', preview: 'binary_sensor.showcase_dishwasher_door', optional: true, props: [{ key: 'door', name: 'Door open' }] }],
  idle: { text: 'Idle', icon: 'mdi:power-sleep', tone: 'neutral' },
  modes: [
    { key: 'ready', name: 'Ready', prop: 'phase', words: 'ready, end, finish, complet, idle, standby, off', pill: { text: 'Ready', icon: 'mdi:check-circle-outline', tone: 'success' } },
    { key: 'wash', name: 'Washing', prop: 'phase', words: 'wash, main, heat, clean', pill: { text: 'Washing', icon: 'mdi:water', tone: 'info' } },
    { key: 'pre', name: 'Pre-wash', prop: 'phase', words: 'pre, soak', pill: { text: 'Pre-wash', icon: 'mdi:water-outline', tone: 'cool' } },
    { key: 'rinse', name: 'Rinsing', prop: 'phase', words: 'rins', pill: { text: 'Rinsing', icon: 'mdi:water-sync', tone: 'cool' } },
    { key: 'dry', name: 'Drying', prop: 'phase', words: 'dry, cool', pill: { text: 'Drying', icon: 'mdi:weather-fog', tone: 'warning' } },
    { key: 'pause', name: 'Paused', prop: 'status', words: 'pause, paused, suspend', pill: { text: 'Paused', icon: 'mdi:pause-circle-outline', tone: 'neutral' } },
    { key: 'fault', name: 'Error', prop: 'status', words: 'error, fault, alarm', pill: { text: 'Error', icon: 'mdi:alert-circle-outline', tone: 'danger' } }],
  programme: { prop: 'prog', fallback: 'No programme', value: 'Eco', icons: [['eco', 'mdi:leaf'], ['intens, pots, heavy', 'mdi:pot-steam'], ['quick, express, rapid', 'mdi:timer-fast-outline'],
    ['glass, delicate', 'mdi:glass-wine'], ['auto', 'mdi:auto-fix']] },
  hero: { src: 'showcase/dishwasher', size: hs, rules: [['wash', { run: 'always', speed: 100 }], ['pre', { run: 'always', speed: 70 }], ['rinse', { run: 'always', speed: 140 }], ['pause', { run: 'never' }]] },
  effects: [
    { name: 'Suds', src: 'showcase/soap-bubbles', behind: true, box: [-40, -26, hs + 80, hs + 40], speed: 80, opacity: 80, rules: [['wash', { run: 'always' }], ['pre', { run: 'always', speed: 60, opacity: 55 }], ['pause', { run: 'never' }]] },
    { name: 'SprayLeft', src: 'simple/water-spray', box: [-48, 56, 64, 64], speed: 160, opacity: 75, rules: [['wash', { run: 'always' }], ['rinse', { run: 'always', speed: 230 }], ['pause', { run: 'never' }]] },
    { name: 'SprayRight', src: 'simple/water-spray', box: [hs - 16, 56, 64, 64], speed: 160, opacity: 75, rules: [['wash', { run: 'always' }], ['rinse', { run: 'always', speed: 230 }], ['pause', { run: 'never' }]] },
    { name: 'Drops', src: 'simple/water-drops', box: [62, -50, 80, 70], speed: 140, opacity: 85, rules: [['rinse', { run: 'always' }], ['pause', { run: 'never' }]] },
    { name: 'Steam', src: 'showcase/steam', box: [35, -44, 100, 70], speed: 60, opacity: 80, rules: [['dry', { run: 'always' }], ['pause', { run: 'never' }]] }],
  big: { prop: 'left', suffix: ' min', label: 'Time left', value: 96, rules: [['ready', { mode: 'static', text: 'Done' }]], labelRules: [['ready', { text: 'Clean dishes' }]] },
  side: { prop: 'temp', label: 'Water', icon: 'mdi:thermometer-water', unit: '°', value: 55 },
  sideAnim: { src: 'simple/water-swirl', rules: [['wash', { run: 'always', speed: 100 }], ['pre', { run: 'always', speed: 70 }], ['rinse', { run: 'always', speed: 170 }], ['pause', { run: 'never' }]] },
  tiles: [
    { name: 'Phase', icon: 'mdi:sync', color: 'accent', prop: 'phase', case: 'capitalize', size: 15, label: 'Phase', value: 'Washing' , modeText: true },
    { name: 'Door', kind: 'status', icon: 'mdi:door', color: 'info', prop: 'door', onText: 'Open', offText: 'Closed', label: 'Door' },
    { name: 'Status', icon: 'mdi:information-outline', color: 'neutral', prop: 'status', case: 'capitalize', size: 15, label: 'Machine', value: 'Running' }],
}));
