/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// TIMER — a Studio Design tile (studio-designs/_kit/tile.mjs): running, paused or idle (a glow while it runs), when it ends, Start ·
// Pause · Cancel. Any timer.* entity.   node studio-designs/timer/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x4d, name: 'Timer', title: 'Timer', subtitle: 'Kitchen', icon: 'mdi:timer-outline', photo: 'assets/img/library/rooms/kitchen.webp', tint: '#f59e0b', category: 'time',
  description: 'A timer: running, paused or idle, when it ends, and Start, Pause and Cancel.',
  sources: [{ label: 'Timer', family: 'timer', preview: 'timer.kitchen', props: [{ key: 'state', name: 'State' }, { key: 'ends', name: 'Finishes at', read: 'derived', attribute: 'finishes_at' },
    { key: 'dur', name: 'Duration', read: 'derived', attribute: 'duration' }] }],
  idle: { text: 'Idle', icon: 'mdi:timer-off-outline', tone: 'neutral' },
  modes: [{ key: 'active', name: 'Running', prop: 'state', words: 'active', pill: { text: 'Running', icon: 'mdi:timer-sand', tone: 'warning' } },
    { key: 'paused', name: 'Paused', prop: 'state', words: 'paused', pill: { text: 'Paused', icon: 'mdi:pause', tone: 'info' } }],
  hero: { icon: 'mdi:timer-outline', color: '#94a3b8', size: 104, rules: [['active', { icon: 'mdi:timer-sand', color: '#f59e0b' }], ['paused', { icon: 'mdi:timer-pause-outline', color: '#38bdf8' }]],
    glow: { rules: [['active', { run: 'always' }]], opacity: 45 } },
  big: { prop: 'ends', date: 'time', size: 32, label: 'Ends at', value: '2026-12-07T18:30:00', fallback: '—', labelRules: [['paused', { text: 'Paused' }]] },
  row: { kind: 'buttons', items: [{ label: 'Start', icon: 'mdi:play', prop: 'state', action: 'start', primary: true }, { label: 'Pause', icon: 'mdi:pause', prop: 'state', action: 'pause' },
    { label: 'Cancel', icon: 'mdi:stop', prop: 'state', action: 'cancel' }] },
}), { key: 'timer', modesText: 'Running (active) · Paused — otherwise Idle' });
