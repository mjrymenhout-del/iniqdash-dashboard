/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// HUMIDIFIER — a Studio Design tile (studio-designs/_kit/tile.mjs): the humidifier animates while it runs, the humidity now and its
// target, the power switch. Any humidifier.* entity.   node studio-designs/humidifier/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x4c, name: 'Humidifier', title: 'Humidifier', subtitle: 'Bedroom', icon: 'mdi:air-humidifier', photo: 'assets/img/library/rooms/parents-bedroom.webp', tint: '#38bdf8', category: 'climate',
  description: 'A humidifier: it animates while it runs, with the humidity now, its target and the power switch.',
  sources: [{ label: 'Humidifier', family: 'humidifier', preview: 'humidifier.bedroom', props: [{ key: 'state', name: 'On / off' }, { key: 'hum', name: 'Humidity', read: 'derived', attribute: 'current_humidity' },
    { key: 'target', name: 'Target', read: 'derived', attribute: 'target_humidity' }] }],
  idle: { text: 'Off', icon: 'mdi:power', tone: 'neutral' },
  modes: [{ key: 'on', name: 'On', prop: 'state', words: 'on', pill: { text: 'On', icon: 'mdi:water', tone: 'info' } }],
  hero: { src: 'showcase/humidifier', size: 104, rules: [['on', { run: 'always' }]], glow: { rules: [['on', { run: 'always' }]], opacity: 40 } },
  big: { prop: 'hum', suffix: '%', label: 'Target', labelProp: 'target', labelSuffix: '% target', labelValue: 45, value: 41 },
  row: { kind: 'toggle', prop: 'state', label: 'Power' },
}), { key: 'humidifier', modesText: 'On (on)' });
