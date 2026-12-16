/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// SWITCH — a Studio Design tile (studio-designs/_kit/tile.mjs): energy flows while the switch is on, a power switch below. Any switch.*
// or input_boolean.* entity, its power as an optional sensor.   node studio-designs/switch/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x42, name: 'Switch', title: 'Switch', subtitle: 'Kitchen', icon: 'mdi:power-socket-eu', photo: 'assets/img/library/rooms/kitchen.webp', tint: '#22c55e', category: 'controls',
  description: 'A switch or smart plug: energy flows while it is on, its power draw beside it, a power switch below.',
  sources: [{ label: 'Switch', family: 'switch', preview: 'switch.kitchen_plug', props: [{ key: 'state', name: 'On / off' }] },
    { label: 'Power', family: 'sensor', preview: 'sensor.kitchen_plug_power', optional: true, props: [{ key: 'power', name: 'Power' }] }],
  idle: { text: 'Off', icon: 'mdi:power-off', tone: 'neutral' },
  modes: [{ key: 'on', name: 'On', prop: 'state', words: 'on', pill: { text: 'On', icon: 'mdi:power', tone: 'success' } }],
  hero: { src: 'showcase/electrical-energy', size: 104, rules: [['on', { run: 'always' }]], glow: { rules: [['on', { run: 'always' }]], opacity: 40 } },
  big: { prop: 'power', suffix: ' W', label: 'Power', value: 145 },
  row: { kind: 'toggle', prop: 'state', action: 'toggle', label: 'Power' },
}), { key: 'switch', modesText: 'On (on)' });
