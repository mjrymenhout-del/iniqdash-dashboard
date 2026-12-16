/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// ENERGY — a Studio Design tile (studio-designs/_kit/tile.mjs): the power drawn now, large (the current flows while it is above zero),
// with the last 12 hours below. Any power sensor (W or kW).   node studio-designs/energy/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x4e, name: 'Energy', title: 'Power', subtitle: 'Whole house', icon: 'mdi:flash', photo: 'assets/img/library/rooms/garage.webp', tint: '#facc15', category: 'energy', height: 280,
  description: 'The power drawn now, large, with the last 12 hours below; the current flows while it is above zero.',
  sources: [{ label: 'Power', family: 'sensor', preview: 'sensor.house_power', props: [{ key: 'value', name: 'Power' }, { key: 'unit', name: 'Unit', read: 'attribute', attribute: 'unit_of_measurement' }] }],
  hero: { src: 'showcase/electrical-energy', size: 104, rules: [{ prop: 'value', test: 'above', value: 0, set: { run: 'always' } }], glow: { rules: [{ prop: 'value', test: 'above', value: 0, set: { run: 'always' } }], opacity: 30 } },
  big: { prop: 'value', decimals: null, watts: true, label: 'Now', labelProp: 'unit', labelSuffix: ' · Now', labelValue: 'W', value: 1240, size: 36 },
  row: { kind: 'chart', prop: 'value', range: '24h' },
}), { key: 'energy' });
