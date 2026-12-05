/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// TUMBLE DRYER — a Studio Design on the appliance template (studio-designs/_kit: the Washing Machine card). The drum turns at its own speed
// for every phase — drying, cooling, anti-crease, steam — with heat rising while it dries, cool air while it cools and steam during the steam
// and anti-crease phases. Any dryer whose integration reports a programme phase (Haier hOn and others).   node studio-designs/tumble-dryer/build.mjs
import { appliance, write } from '../_kit/appliance.mjs';
const hs = 204;
write(new URL('.', import.meta.url).pathname, appliance({
  seed: 0x3d, name: 'Tumble Dryer', title: 'Tumble dryer', icon: 'mdi:tumble-dryer', photo: 'assets/img/library/rooms/laundry.webp',
  description: 'A tumble dryer: the drum turns at its own speed for every phase, heat rises while it dries, cool air while it cools, steam during the steam and anti-crease phases.',
  sources: [
    { label: 'Programme phase', family: 'sensor', preview: 'sensor.showcase_dryer_program_phase', props: [{ key: 'phase', name: 'Phase' }] },
    { label: 'Machine status', family: 'sensor', preview: 'sensor.showcase_dryer_machine_status', optional: true, props: [{ key: 'status', name: 'Status' }] },
    { label: 'Programme', family: 'sensor', preview: 'sensor.showcase_dryer_program', optional: true, props: [{ key: 'prog', name: 'Programme' }] },
    { label: 'Time remaining', family: 'sensor', preview: 'sensor.showcase_dryer_remaining_time', optional: true, props: [{ key: 'left', name: 'Time left' }] },
    { label: 'Temperature', family: 'sensor', preview: 'sensor.showcase_dryer_temperature', optional: true, props: [{ key: 'temp', name: 'Temperature' }] },
    { label: 'Door', family: 'binary_sensor', preview: 'binary_sensor.showcase_dryer_door', optional: true, props: [{ key: 'door', name: 'Door open' }] }],
  idle: { text: 'Idle', icon: 'mdi:power-sleep', tone: 'neutral' },
  modes: [
    { key: 'ready', name: 'Ready', prop: 'phase', words: 'ready, end, finish, complet, idle, standby, off', pill: { text: 'Ready', icon: 'mdi:check-circle-outline', tone: 'success' } },
    { key: 'dry', name: 'Drying', prop: 'phase', words: 'dry, tumbl, heat', pill: { text: 'Drying', icon: 'mdi:tumble-dryer', tone: 'warning' } },
    { key: 'cool', name: 'Cooling', prop: 'phase', words: 'cool', pill: { text: 'Cooling', icon: 'mdi:snowflake', tone: 'cool' } },
    { key: 'crease', name: 'Anti-crease', prop: 'phase', words: 'crease, anti, wrinkl, refresh', pill: { text: 'Anti-crease', icon: 'mdi:hanger', tone: 'info' } },
    { key: 'steam', name: 'Steam', prop: 'phase', words: 'steam', pill: { text: 'Steam', icon: 'mdi:weather-fog', tone: 'purple' } },
    { key: 'pause', name: 'Paused', prop: 'status', words: 'pause, paused, suspend', pill: { text: 'Paused', icon: 'mdi:pause-circle-outline', tone: 'neutral' } },
    { key: 'fault', name: 'Error', prop: 'status', words: 'error, fault, alarm', pill: { text: 'Error', icon: 'mdi:alert-circle-outline', tone: 'danger' } }],
  programme: { prop: 'prog', fallback: 'No programme', value: 'Cottons', icons: [['cotton', 'mdi:tshirt-crew'], ['wool, delicate', 'mdi:sheep'], ['synthet, mix', 'mdi:hanger'], ['sport', 'mdi:run'], ['quick, express', 'mdi:timer-fast-outline']] },
  hero: { src: 'showcase/tumble-dryer', size: hs, rules: [['dry', { run: 'always', speed: 100 }], ['cool', { run: 'always', speed: 55 }], ['crease', { run: 'always', speed: 25 }], ['steam', { run: 'always', speed: 45 }], ['pause', { run: 'never' }]] },
  effects: [
    { name: 'Heat', src: 'simple/heat-waves', box: [42, -58, 120, 84], speed: 90, opacity: 85, rules: [['dry', { run: 'always' }], ['pause', { run: 'never' }]] },
    { name: 'CoolLeft', src: 'simple/airflow', box: [-60, 60, 74, 100], speed: 110, opacity: 70, rules: [['cool', { run: 'always' }], ['pause', { run: 'never' }]] },
    { name: 'CoolRight', src: 'simple/airflow', box: [hs - 14, 60, 74, 100], speed: 110, opacity: 70, rules: [['cool', { run: 'always' }], ['pause', { run: 'never' }]] },
    { name: 'Steam', src: 'showcase/steam', box: [35, -44, 100, 70], speed: 70, opacity: 80, rules: [['steam', { run: 'always' }], ['crease', { run: 'always', speed: 40, opacity: 50 }], ['pause', { run: 'never' }]] }],
  big: { prop: 'left', suffix: ' min', label: 'Time left', value: 52, rules: [['ready', { mode: 'static', text: 'Done' }]], labelRules: [['ready', { text: 'Ready to unload' }]] },
  side: { prop: 'temp', label: 'Air', icon: 'mdi:thermometer', unit: '°', value: 65 },
  sideAnim: { src: 'simple/fan', rules: [['dry', { run: 'always', speed: 120 }], ['cool', { run: 'always', speed: 200 }], ['crease', { run: 'always', speed: 40 }], ['pause', { run: 'never' }]] },
  tiles: [
    { name: 'Phase', icon: 'mdi:sync', color: 'accent', prop: 'phase', case: 'capitalize', size: 15, label: 'Phase', value: 'Drying' , modeText: true },
    { name: 'Door', kind: 'status', icon: 'mdi:door', color: 'info', prop: 'door', onText: 'Open', offText: 'Closed', label: 'Door' },
    { name: 'Status', icon: 'mdi:information-outline', color: 'neutral', prop: 'status', case: 'capitalize', size: 15, label: 'Machine', value: 'Running' }],
}));
