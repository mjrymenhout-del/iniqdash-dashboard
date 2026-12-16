/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// MOTION — a Studio Design tile (studio-designs/_kit/tile.mjs): the motion sensor animates while it sees movement, and since when. Any
// motion, occupancy or presence binary_sensor.   node studio-designs/motion/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x53, name: 'Motion', title: 'Motion', subtitle: 'Hallway', icon: 'mdi:motion-sensor', photo: 'assets/img/library/rooms/hallway.webp', tint: '#f59e0b', category: 'security',
  description: 'A motion or presence sensor: it animates while it sees movement, and since when.',
  sources: [{ label: 'Sensor', family: 'binary_sensor', preview: 'binary_sensor.hallway_motion', props: [{ key: 'state', name: 'Motion' }, { key: 'changed', name: 'Since', read: 'derived', attribute: 'last_changed' }] }],
  idle: { text: 'Clear', icon: 'mdi:motion-sensor-off', tone: 'neutral' },
  modes: [{ key: 'on', name: 'Motion', prop: 'state', words: 'on, detected', pill: { text: 'Motion', icon: 'mdi:motion-sensor', tone: 'warning' } }],
  hero: { src: 'showcase/motion-sensor', size: 104, rules: [['on', { run: 'always' }]], glow: { rules: [['on', { run: 'always' }]], opacity: 40 } },
  big: { text: 'Clear', size: 28, label: 'Hallway', rules: [['on', { text: 'Motion' }]] },
  row: { kind: 'tiles', items: [{ name: 'Since', icon: 'mdi:clock-outline', prop: 'changed', date: 'time', label: 'Since', value: '2026-12-07T08:12:00' },
    { name: 'For', icon: 'mdi:timer-sand', prop: 'changed', date: 'relative', label: 'For', value: '2026-12-07T08:12:00' }] },
}), { key: 'motion', modesText: 'Motion (on)' });
