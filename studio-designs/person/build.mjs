/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// PERSON — a Studio Design tile (studio-designs/_kit/tile.mjs): home or away at a glance (a glow while home), and since when. Any person.*
// or device_tracker.* entity.   node studio-designs/person/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x4a, name: 'Person', title: 'Alex', subtitle: 'Family', icon: 'mdi:account', photo: 'assets/img/library/rooms/entrance.webp', tint: '#22c55e', category: 'people',
  description: 'A person: home or away at a glance, and since when.',
  sources: [{ label: 'Person', family: 'person', preview: 'person.alex', props: [{ key: 'state', name: 'Where' }, { key: 'changed', name: 'Since', read: 'derived', attribute: 'last_changed' }] }],
  idle: { text: 'Away', icon: 'mdi:map-marker-outline', tone: 'neutral' },
  modes: [{ key: 'home', name: 'Home', prop: 'state', words: 'home', pill: { text: 'Home', icon: 'mdi:home', tone: 'success' } },
    { key: 'away', name: 'Away', prop: 'state', words: 'not_home, away', pill: { text: 'Away', icon: 'mdi:map-marker-outline', tone: 'neutral' } }],
  hero: { icon: 'mdi:account-outline', color: '#94a3b8', size: 104, rules: [['home', { icon: 'mdi:home-account', color: '#22c55e' }], ['away', { icon: 'mdi:account-arrow-right', color: '#94a3b8' }]],
    glow: { rules: [['home', { run: 'always' }]], opacity: 35 } },
  big: { prop: 'state', case: 'capitalize', size: 28, label: 'Where', value: 'Home', rules: [['home', { mode: 'static', text: 'Home' }], ['away', { mode: 'static', text: 'Away' }]] },
  row: { kind: 'tiles', items: [{ name: 'Since', icon: 'mdi:clock-outline', prop: 'changed', date: 'time', label: 'Since', value: '2026-12-07T08:12:00' },
    { name: 'For', icon: 'mdi:timer-sand', prop: 'changed', date: 'relative', label: 'For', value: '2026-12-07T08:12:00' }] },
}), { key: 'person', modesText: 'Home · Away (not_home, away) — a zone shows its name' });
