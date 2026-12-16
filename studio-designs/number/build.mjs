/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// NUMBER — a Studio Design tile (studio-designs/_kit/tile.mjs): a number you can set (a volume, a threshold, a delay), large, with its
// slider. Any number.* or input_number.* entity — the slider takes its range from the entity.   node studio-designs/number/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x4f, name: 'Number', title: 'Setting', subtitle: 'Home', icon: 'mdi:tune-variant', photo: 'assets/img/library/rooms/office.webp', tint: '#818cf8', category: 'controls',
  description: 'A number you can set — a volume, a threshold, a delay — large, with its slider.',
  sources: [{ label: 'Number', family: 'number', preview: 'input_number.setting', props: [{ key: 'value', name: 'Value' }, { key: 'unit', name: 'Unit', read: 'attribute', attribute: 'unit_of_measurement' }] }],
  hero: { icon: 'mdi:tune-variant', color: '#818cf8', size: 104, glow: { src: 'showcase/pulsing-glow', rules: [], opacity: 25 } },
  big: { prop: 'value', decimals: 0, label: 'Value', labelProp: 'unit', labelValue: '', value: 40, size: 36 },
  row: { kind: 'slider', prop: 'value', icon: 'mdi:tune-variant', label: 'Value', value: 40, min: 0, max: 100 },
}), { key: 'number' });
