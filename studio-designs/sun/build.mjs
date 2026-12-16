/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// SUN — a Studio Design tile (studio-designs/_kit/tile.mjs): the sun over its arc between sunrise and sunset, the next sunrise and
// sunset, a glow while the sun is up. The sun.sun entity.   node studio-designs/sun/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x44, name: 'Sunrise & Sunset', title: 'Sun', subtitle: 'Today', icon: 'mdi:weather-sunset', photo: 'assets/img/library/rooms/covered-patio.webp', tint: '#f59e0b', category: 'time', height: 320,
  description: 'The sun: its place on the arc between sunrise and sunset, the next sunrise and sunset, and a glow while it is up.',
  sources: [{ label: 'Sun', family: 'sun', preview: 'sun.sun', props: [{ key: 'state', name: 'Sun' }, { key: 'rise', name: 'Next sunrise', read: 'derived', attribute: 'next_rising' },
    { key: 'set', name: 'Next sunset', read: 'derived', attribute: 'next_setting' }] }],
  idle: { text: 'Night', icon: 'mdi:weather-night', tone: 'info' },
  modes: [{ key: 'up', name: 'Day', prop: 'state', words: 'above', pill: { text: 'Day', icon: 'mdi:white-balance-sunny', tone: 'warning' } }],
  hero: { icon: 'mdi:weather-night', color: '#93c5fd', size: 104, rules: [['up', { icon: 'mdi:white-balance-sunny', color: '#f59e0b' }]], glow: { rules: [['up', { run: 'always' }]], opacity: 55 } },
  big: { prop: 'set', date: 'time', size: 32, label: 'Sunset', value: '19:40', rules: [], labelRules: [] },
  row: { kind: 'sun', prop: 'state' },
}), { key: 'sun', modesText: 'Day (above the horizon)' });
