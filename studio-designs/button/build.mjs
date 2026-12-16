/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// BUTTON — a Studio Design tile (studio-designs/_kit/tile.mjs): one press of a button entity (a doorbell chime, a restart, an input
// button), when it was last pressed. Any button.* or input_button.* entity.   node studio-designs/button/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x43, name: 'Button', title: 'Button', subtitle: 'Hallway', icon: 'mdi:gesture-tap-button', photo: 'assets/img/library/rooms/hallway.webp', tint: '#3b82f6', category: 'controls',
  description: 'A button: one press of a button entity, and when it was last pressed.',
  sources: [{ label: 'Button', family: 'button', preview: 'button.hallway_chime', props: [{ key: 'state', name: 'Last pressed' }] }],
  hero: { icon: 'mdi:gesture-tap-button', color: '#3b82f6', size: 104, glow: { src: 'showcase/pulsing-glow', rules: [], opacity: 35 } },
  big: { prop: 'state', date: 'relative', size: 26, label: 'Last pressed', value: '' },
  row: { kind: 'buttons', items: [{ label: 'Press', icon: 'mdi:gesture-tap', prop: 'state', action: 'trigger', primary: true }] },
}), { key: 'button' });
