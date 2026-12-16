/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// CLOCK — a Studio Design tile (studio-designs/_kit/tile.mjs): the time, large, and today's date. No entity needed.
//   node studio-designs/clock/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x52, name: 'Clock', title: 'Today', subtitle: 'Home', icon: 'mdi:clock-outline', photo: 'assets/img/library/rooms/study.webp', tint: '#818cf8', category: 'time', height: 210,
  description: 'The time, large, and today\'s date. No entity needed.',
  sources: [],
  hero: { icon: 'mdi:clock-outline', color: '#818cf8', size: 104, glow: { src: 'showcase/pulsing-glow', rules: [], opacity: 25 } },
  big: { clock: 'time', size: 40, labelClock: 'longDate' },
}), { key: 'clock' });
