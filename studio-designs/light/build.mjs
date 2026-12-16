/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// LIGHT — a Studio Design tile (studio-designs/_kit/tile.mjs): the bulb glows while the light is on, brightness on a slider beside the
// power switch. Any light.* entity.   node studio-designs/light/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x41, name: 'Light', title: 'Light', subtitle: 'Living room', icon: 'mdi:lightbulb-outline', photo: 'assets/img/library/rooms/living-room.webp', tint: '#ffb547', category: 'controls',
  description: 'A light: the bulb glows while it is on, its brightness on a slider beside the power switch.',
  sources: [{ label: 'Light', family: 'light', preview: 'light.living_room', props: [{ key: 'state', name: 'On / off' }, { key: 'bri', name: 'Brightness', read: 'derived', attribute: 'brightness_pct' }] }],
  idle: { text: 'Off', icon: 'mdi:lightbulb-off-outline', tone: 'neutral' },
  modes: [{ key: 'on', name: 'On', prop: 'state', words: 'on', pill: { text: 'On', icon: 'mdi:lightbulb-on', tone: 'warning' } }],
  hero: { src: 'showcase/smart-bulb', size: 104, rules: [['on', { run: 'always' }]], glow: { rules: [['on', { run: 'always' }]], opacity: 60 } },
  big: { prop: 'bri', suffix: '%', label: 'Brightness', value: 72, labelRules: [] },
  row: { kind: 'slider', prop: 'bri', icon: 'mdi:brightness-6', label: 'Brightness', value: 72, min: 1, max: 100, toggle: { prop: 'state', action: 'toggle' } },
}), { key: 'light', modesText: 'On (on)' });
