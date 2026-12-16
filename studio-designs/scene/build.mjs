/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// SCENE — a Studio Design tile (studio-designs/_kit/tile.mjs): one press activates a scene or runs a script, and when it last did. Any
// scene.* entity (for a script: choose the Script family in Widget Studio).   node studio-designs/scene/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x5a, name: 'Scene', title: 'Movie night', subtitle: 'Living room', icon: 'mdi:palette', photo: 'assets/img/library/rooms/basement-lounge.webp', tint: '#a78bfa', category: 'controls',
  description: 'A scene: one press activates it, with when it was last activated.',
  sources: [{ label: 'Scene', family: 'scene', preview: 'scene.movie_night', props: [{ key: 'state', name: 'Last activated' }] }],
  hero: { icon: 'mdi:movie-open-outline', color: '#a78bfa', size: 104, glow: { src: 'showcase/pulsing-glow', rules: [], opacity: 35 } },
  big: { prop: 'state', date: 'relative', size: 26, label: 'Last activated', value: '' },
  row: { kind: 'buttons', items: [{ label: 'Activate', icon: 'mdi:play', prop: 'state', action: 'trigger', primary: true }] },
}), { key: 'scene' });
