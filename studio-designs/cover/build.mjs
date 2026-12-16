/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// COVER — a Studio Design tile (studio-designs/_kit/tile.mjs): a blind, shutter, curtain or garage door — its position and state,
// Open · Stop · Close. Any cover.* entity.   node studio-designs/cover/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x46, name: 'Cover', title: 'Blinds', subtitle: 'Bedroom', icon: 'mdi:roller-shade', photo: 'assets/img/library/rooms/parents-bedroom.webp', tint: '#a78bfa', category: 'controls',
  description: 'A blind, shutter, curtain or garage door: its position and state, with Open, Stop and Close.',
  sources: [{ label: 'Cover', family: 'cover', preview: 'cover.bedroom_blinds', props: [{ key: 'state', name: 'State' }, { key: 'pos', name: 'Position', read: 'derived', attribute: 'position' }] }],
  idle: { text: 'Closed', icon: 'mdi:roller-shade-closed', tone: 'neutral' },
  modes: [{ key: 'open', name: 'Open', prop: 'state', words: 'open', pill: { text: 'Open', icon: 'mdi:roller-shade', tone: 'accent' } },
    { key: 'opening', name: 'Opening', prop: 'state', words: 'opening', pill: { text: 'Opening', icon: 'mdi:arrow-up', tone: 'info' } },
    { key: 'closing', name: 'Closing', prop: 'state', words: 'closing', pill: { text: 'Closing', icon: 'mdi:arrow-down', tone: 'info' } }],
  hero: { icon: 'mdi:roller-shade-closed', color: '#a78bfa', size: 104, rules: [['open', { icon: 'mdi:roller-shade' }], ['opening', { icon: 'mdi:arrow-up-bold-box-outline' }], ['closing', { icon: 'mdi:arrow-down-bold-box-outline' }]],
    glow: { rules: [['opening', { run: 'always' }], ['closing', { run: 'always' }]], opacity: 45 } },
  big: { prop: 'pos', suffix: '%', label: 'Open', value: 60 },
  row: { kind: 'buttons', items: [{ label: 'Open', icon: 'mdi:arrow-up', prop: 'state', action: 'open' }, { label: 'Stop', icon: 'mdi:stop', prop: 'state', action: 'stop' },
    { label: 'Close', icon: 'mdi:arrow-down', prop: 'state', action: 'close' }] },
}), { key: 'cover', modesText: 'Open · Opening · Closing (the state words) — otherwise Closed' });
