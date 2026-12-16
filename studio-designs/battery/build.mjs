/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// BATTERY — a Studio Design tile (studio-designs/_kit/tile.mjs): a device's battery, large and as a bar — red when it runs low. Any
// battery level sensor (%).   node studio-designs/battery/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
const LOW = (set) => [{ prop: 'level', test: 'below', value: 50, set: set[0] }, { prop: 'level', test: 'below', value: 20, set: set[1] }];
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x58, name: 'Battery', title: 'Battery', subtitle: 'Door sensor', icon: 'mdi:battery-high', photo: 'assets/img/library/rooms/hallway.webp', tint: '#22c55e', category: 'sensors',
  description: 'A device\'s battery, large and as a bar — red when it runs low.',
  sources: [{ label: 'Battery', family: 'sensor', preview: 'sensor.door_sensor_battery', props: [{ key: 'level', name: 'Level' }] }],
  hero: { icon: 'mdi:battery-high', color: '#22c55e', size: 104, rules: LOW([{ icon: 'mdi:battery-medium', color: '#f59e0b' }, { icon: 'mdi:battery-alert-variant-outline', color: '#ef4444' }]),
    glow: { rules: [{ prop: 'level', test: 'below', value: 20, set: { run: 'always' } }], opacity: 40 } },
  big: { prop: 'level', suffix: '%', label: 'Charge', value: 84 },
  row: { kind: 'progress', prop: 'level', label: 'Level', value: 84, color: '#22c55e', rules: LOW([{ color: '#f59e0b' }, { color: '#ef4444' }]) },
}), { key: 'battery' });
