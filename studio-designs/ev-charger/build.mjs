/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// ELECTRIC CAR — a Studio Design tile (studio-designs/_kit/tile.mjs): the charger animates while it charges, the car's battery, large,
// and as a bar. The charger's power sensor and the car's battery level sensor (%).   node studio-designs/ev-charger/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
const ON = [{ prop: 'power', test: 'above', value: 0, set: { run: 'always' } }];
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x57, name: 'Electric Car', title: 'Car', subtitle: 'Driveway', icon: 'mdi:car-electric', photo: 'assets/img/library/rooms/garage.webp', tint: '#22c55e', category: 'energy',
  description: 'An electric car: the charger animates while it charges, with the car\'s battery and the charging power.',
  sources: [{ label: 'Car battery', family: 'sensor', preview: 'sensor.car_battery', props: [{ key: 'level', name: 'Battery' }] },
    { label: 'Charging power', family: 'sensor', preview: 'sensor.car_charger_power', props: [{ key: 'power', name: 'Power' }] }],
  hero: { src: 'showcase/ev-charger', size: 104, rules: ON, glow: { rules: ON, opacity: 35 } },
  big: { prop: 'level', suffix: '%', label: 'Charging', labelProp: 'power', labelUnit: true, labelValue: 7400, value: 64 },
  row: { kind: 'progress', prop: 'level', label: 'Battery', value: 64, color: '#22c55e' },
}), { key: 'ev-charger' });
