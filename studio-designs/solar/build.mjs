/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// SOLAR — a Studio Design tile (studio-designs/_kit/tile.mjs): the solar panels shine while they produce, the power now, large, and the
// last 12 hours below. A solar power sensor (W or kW).   node studio-designs/solar/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
const UP = [{ prop: 'value', test: 'above', value: 0, set: { run: 'always' } }];
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x55, name: 'Solar', title: 'Solar', subtitle: 'Roof', icon: 'mdi:solar-power-variant', photo: 'assets/img/library/rooms/attic.webp', tint: '#facc15', category: 'energy', height: 280,
  description: 'Solar panels: they shine while they produce, with the power now and the last 12 hours.',
  sources: [{ label: 'Solar power', family: 'sensor', preview: 'sensor.solar_power', props: [{ key: 'value', name: 'Power' }, { key: 'unit', name: 'Unit', read: 'attribute', attribute: 'unit_of_measurement' }] }],
  hero: { src: 'showcase/solar-panels', size: 104, rules: UP, glow: { rules: UP, opacity: 40 } },
  big: { prop: 'value', decimals: null, watts: true, label: 'Now', labelProp: 'unit', labelSuffix: ' · Producing', labelValue: 'W', value: 2350, size: 36 },
  row: { kind: 'chart', prop: 'value', range: '24h', color: '#facc15' },
}), { key: 'solar' });
