/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// LOCK — a Studio Design tile (studio-designs/_kit/tile.mjs): locked or not, at a glance (green or amber), Lock · Unlock. Any lock.*
// entity.   node studio-designs/lock/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x47, name: 'Lock', title: 'Front door', subtitle: 'Entrance', icon: 'mdi:door-closed-lock', photo: 'assets/img/library/rooms/entrance.webp', tint: '#22c55e', category: 'security',
  description: 'A lock: locked or not at a glance, with Lock and Unlock.',
  sources: [{ label: 'Lock', family: 'lock', preview: 'lock.front_door', props: [{ key: 'state', name: 'State' }] }],
  idle: { text: 'Unknown', icon: 'mdi:help-circle-outline', tone: 'neutral' },
  modes: [{ key: 'locked', name: 'Locked', prop: 'state', words: 'locked', pill: { text: 'Locked', icon: 'mdi:lock', tone: 'success' } },
    { key: 'unlocked', name: 'Unlocked', prop: 'state', words: 'unlocked, open', pill: { text: 'Unlocked', icon: 'mdi:lock-open-variant', tone: 'warning' } },
    { key: 'moving', name: 'Moving', prop: 'state', words: 'locking, unlocking', pill: { text: 'Moving', icon: 'mdi:lock-clock', tone: 'info' } },
    { key: 'jammed', name: 'Jammed', prop: 'state', words: 'jam', pill: { text: 'Jammed', icon: 'mdi:lock-alert', tone: 'danger' } }],
  hero: { icon: 'mdi:lock', color: '#22c55e', size: 104, rules: [['locked', { icon: 'mdi:lock', color: '#22c55e' }], ['unlocked', { icon: 'mdi:lock-open-variant', color: '#f59e0b' }], ['moving', { icon: 'mdi:lock-clock', color: '#38bdf8' }],
    ['jammed', { icon: 'mdi:lock-alert', color: '#ef4444' }]], glow: { rules: [['unlocked', { run: 'always' }], ['jammed', { run: 'always' }]], opacity: 40 } },
  big: { prop: 'state', case: 'capitalize', size: 28, label: 'Door', value: 'Locked' },
  row: { kind: 'buttons', items: [{ label: 'Lock', icon: 'mdi:lock', prop: 'state', action: 'lock', primary: true, color: '#22c55e' }, { label: 'Unlock', icon: 'mdi:lock-open-variant', prop: 'state', action: 'unlock' }] },
}), { key: 'lock', modesText: 'Locked · Unlocked (unlocked, open) · Moving (locking, unlocking) · Jammed' });
