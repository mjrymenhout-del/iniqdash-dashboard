/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// HOME BATTERY — a Studio Design tile (studio-designs/_kit/tile.mjs): the battery animates while power flows, its charge, large, and as
// a bar. A battery level sensor (%) and its power sensor (optional).   node studio-designs/home-battery/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
const FLOW = [{ prop: 'power', test: 'above', value: 0, set: { run: 'always' } }, { prop: 'power', test: 'below', value: 0, set: { run: 'always' } }];
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x56, name: 'Home Battery', title: 'Home battery', subtitle: 'Garage', icon: 'mdi:home-battery-outline', photo: 'assets/img/library/rooms/garage.webp', tint: '#22c55e', category: 'energy',
  description: 'A home battery: it animates while power flows, with its charge and the power in or out.',
  sources: [{ label: 'Battery level', family: 'sensor', preview: 'sensor.home_battery_level', props: [{ key: 'level', name: 'Charge' }] },
    { label: 'Battery power', family: 'sensor', preview: 'sensor.home_battery_power', optional: true, props: [{ key: 'power', name: 'Power' }] }],
  hero: { src: 'showcase/home-battery', size: 104, rules: FLOW, glow: { rules: FLOW, opacity: 35 } },
  big: { prop: 'level', suffix: '%', label: 'Power', labelProp: 'power', labelUnit: true, labelValue: 1200, value: 76 },
  row: { kind: 'progress', prop: 'level', label: 'Charge', value: 76, color: '#22c55e' },
}), { key: 'home-battery' });
