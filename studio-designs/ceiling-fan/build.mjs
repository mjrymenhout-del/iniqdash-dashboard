/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// CEILING FAN — a Studio Design on the appliance template (studio-designs/_kit: the Washing Machine card). The blades turn at the fan's
// own speed (its percentage: four steps), the air flows around it — stronger as it speeds up, a breeze on both sides at the higher speeds.
// Any fan.* entity; the room's temperature and humidity as optional sensors.   node studio-designs/ceiling-fan/build.mjs
import { appliance, write } from '../_kit/appliance.mjs';
const hs = 204, fast = (v, set) => ({ prop: 'speed', test: 'above', value: v, set });
write(new URL('.', import.meta.url).pathname, appliance({
  seed: 0x3c, name: 'Ceiling Fan', title: 'Ceiling fan', subtitle: 'Living room', icon: 'mdi:ceiling-fan', photo: 'assets/img/library/rooms/parents-bedroom.webp',
  description: 'A ceiling fan: its blades turn at the fan’s own speed in four steps, the air flows around it, stronger as it speeds up, with a breeze on both sides at the higher speeds.',
  sources: [
    { label: 'Fan', family: 'fan', preview: 'fan.showcase_ceiling_fan', props: [{ key: 'state', name: 'State' }, { key: 'speed', name: 'Speed', read: 'attribute', attribute: 'percentage' }] },
    { label: 'Room temperature', family: 'sensor', preview: 'sensor.showcase_ceiling_fan_temperature', optional: true, props: [{ key: 'temp', name: 'Temperature' }] },
    { label: 'Room humidity', family: 'sensor', preview: 'sensor.showcase_ceiling_fan_humidity', optional: true, props: [{ key: 'hum', name: 'Humidity' }] }],
  idle: { text: 'Off', icon: 'mdi:fan-off', tone: 'neutral' },
  modes: [
    { key: 'on', name: 'On', prop: 'state', words: 'on', pill: { text: 'On', icon: 'mdi:fan', tone: 'info' } },
    { key: 'off', name: 'Off', prop: 'state', words: 'off', pill: { text: 'Off', icon: 'mdi:fan-off', tone: 'neutral' } }],
  hero: { src: 'showcase/ceiling-fan', size: hs, rules: [['on', { run: 'always', speed: 60 }], fast(30, { speed: 120 }), fast(60, { speed: 190 }), fast(85, { speed: 300 }), ['off', { run: 'never' }]] },
  effects: [
    { name: 'Airflow', src: 'showcase/airflow', behind: true, box: [-30, -14, hs + 60, hs + 30], speed: 70, opacity: 40, rules: [['on', { run: 'always' }], fast(30, { speed: 110, opacity: 50 }),
      fast(60, { speed: 160, opacity: 60 }), fast(85, { speed: 240, opacity: 75 }), ['off', { run: 'never' }]] },
    { name: 'BreezeLeft', src: 'simple/airflow', box: [-60, 64, 74, 96], speed: 140, opacity: 70, rules: [fast(60, { run: 'always' }), fast(85, { speed: 220 }), ['off', { run: 'never' }]] },
    { name: 'BreezeRight', src: 'simple/airflow', box: [hs - 14, 64, 74, 96], speed: 140, opacity: 70, rules: [fast(60, { run: 'always' }), fast(85, { speed: 220 }), ['off', { run: 'never' }]] }],
  big: { prop: 'speed', suffix: '%', label: 'Speed', value: 50, labelRules: [['off', { text: 'Fan off' }]] },
  sideAnim: { src: 'simple/fan', rules: [['on', { run: 'always', speed: 80 }], fast(60, { speed: 200 }), fast(85, { speed: 300 }), ['off', { run: 'never' }]] },
  tiles: [
    { name: 'Temp', icon: 'mdi:thermometer', color: 'warning', prop: 'temp', suffix: '°', decimals: 1, label: 'Room', value: 25.2 },
    { name: 'Humidity', icon: 'mdi:water-percent', color: 'info', prop: 'hum', suffix: '%', label: 'Humidity', value: 54 },
    { name: 'Status', icon: 'mdi:power', color: 'neutral', prop: 'state', case: 'capitalize', size: 15, label: 'Fan', value: 'On' }],
}));
