/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// DOOR & WINDOW — a Studio Design tile (studio-designs/_kit/tile.mjs): open or closed at a glance (amber while open), and since when. Any
// door, window or opening binary_sensor.   node studio-designs/contact/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x54, name: 'Door & Window', title: 'Back door', subtitle: 'Kitchen', icon: 'mdi:door', photo: 'assets/img/library/rooms/kitchen.webp', tint: '#f59e0b', category: 'security',
  description: 'A door or window sensor: open or closed at a glance, and since when.',
  sources: [{ label: 'Sensor', family: 'binary_sensor', preview: 'binary_sensor.back_door', props: [{ key: 'state', name: 'Open' }, { key: 'changed', name: 'Since', read: 'derived', attribute: 'last_changed' }] }],
  idle: { text: 'Closed', icon: 'mdi:door-closed', tone: 'success' },
  modes: [{ key: 'open', name: 'Open', prop: 'state', words: 'on, open', pill: { text: 'Open', icon: 'mdi:door-open', tone: 'warning' } }],
  hero: { icon: 'mdi:door-closed', color: '#22c55e', size: 104, rules: [['open', { icon: 'mdi:door-open', color: '#f59e0b' }]], glow: { rules: [['open', { run: 'always' }]], opacity: 40 } },
  big: { text: 'Closed', size: 28, label: 'Door', rules: [['open', { text: 'Open' }]] },
  row: { kind: 'tiles', items: [{ name: 'Since', icon: 'mdi:clock-outline', prop: 'changed', date: 'time', label: 'Since', value: '2026-12-07T08:12:00' },
    { name: 'For', icon: 'mdi:timer-sand', prop: 'changed', date: 'relative', label: 'For', value: '2026-12-07T08:12:00' }] },
}), { key: 'contact', modesText: 'Open (on, open) — otherwise Closed' });
