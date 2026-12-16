/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// SENSOR — a Studio Design tile (studio-designs/_kit/tile.mjs): a reading, large, with its last 12 hours as a soft line below. Any
// sensor.* entity with a number (temperature, humidity, power…).   node studio-designs/sensor/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x45, name: 'Sensor', title: 'Temperature', subtitle: 'Living room', icon: 'mdi:thermometer', photo: 'assets/img/library/rooms/living-room.webp', tint: '#38bdf8', category: 'sensors', height: 280,
  description: 'A sensor: its reading, large, with the last 12 hours as a soft line below.',
  sources: [{ label: 'Sensor', family: 'sensor', preview: 'sensor.outside_temperature', props: [{ key: 'value', name: 'Value' }, { key: 'unit', name: 'Unit', read: 'attribute', attribute: 'unit_of_measurement' }] }],
  hero: { icon: 'mdi:thermometer', color: '#38bdf8', size: 104, glow: { src: 'showcase/pulsing-glow', rules: [], opacity: 30 } },
  big: { prop: 'value', decimals: 1, label: 'Now', labelProp: 'unit', labelSuffix: ' · Now', labelValue: '°C', value: 21.5, size: 36 },
  row: { kind: 'chart', prop: 'value', range: '24h' },
}), { key: 'sensor' });
