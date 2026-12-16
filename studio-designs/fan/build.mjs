/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// FAN — a Studio Design tile (studio-designs/_kit/tile.mjs): the blades turn while the fan runs, faster at a higher speed; speed on a
// slider beside the power switch. Any fan.* entity.   node studio-designs/fan/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x48, name: 'Fan', title: 'Fan', subtitle: 'Office', icon: 'mdi:fan', photo: 'assets/img/library/rooms/office.webp', tint: '#2dd4bf', category: 'climate',
  description: 'A fan: the blades turn while it runs, faster at a higher speed, with its speed on a slider beside the power switch.',
  sources: [{ label: 'Fan', family: 'fan', preview: 'fan.office', props: [{ key: 'state', name: 'On / off' }, { key: 'speed', name: 'Speed', read: 'derived', attribute: 'percentage' }] }],
  idle: { text: 'Off', icon: 'mdi:fan-off', tone: 'neutral' },
  modes: [{ key: 'on', name: 'On', prop: 'state', words: 'on', pill: { text: 'On', icon: 'mdi:fan', tone: 'accent' } }],
  hero: { src: 'showcase/ceiling-fan', size: 104, rules: [['on', { run: 'always', speed: 100 }], { prop: 'speed', test: 'above', value: 66, set: { speed: 200 } }, { prop: 'speed', test: 'below', value: 34, set: { speed: 55 } }],
    glow: { src: 'showcase/airflow', rules: [['on', { run: 'always' }]], opacity: 35 } },
  big: { prop: 'speed', suffix: '%', label: 'Speed', value: 50 },
  row: { kind: 'slider', prop: 'speed', icon: 'mdi:speedometer', label: 'Speed', value: 50, min: 0, max: 100, step: 1, toggle: { prop: 'state', action: 'toggle' } },
}), { key: 'fan', modesText: 'On (on)' });
