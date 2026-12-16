/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// UPDATE — a Studio Design tile (studio-designs/_kit/tile.mjs): whether an update is waiting (a glow while one is), the installed and
// the new version. Any update.* entity.   node studio-designs/update/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x59, name: 'Update', title: 'Update', subtitle: 'Home Assistant', icon: 'mdi:package-up', photo: 'assets/img/library/rooms/office.webp', tint: '#3b82f6', category: 'controls',
  description: 'An update: whether one is waiting, with the installed and the new version.',
  sources: [{ label: 'Update', family: 'update', preview: 'update.home_assistant_core_update', props: [{ key: 'state', name: 'Available' },
    { key: 'have', name: 'Installed', read: 'derived', attribute: 'installed_version' }, { key: 'new', name: 'Latest', read: 'derived', attribute: 'latest_version' }] }],
  idle: { text: 'Up to date', icon: 'mdi:check-circle', tone: 'success' },
  modes: [{ key: 'on', name: 'Available', prop: 'state', words: 'on', pill: { text: 'Available', icon: 'mdi:arrow-up-circle', tone: 'info' } }],
  hero: { icon: 'mdi:package-variant-closed-check', color: '#22c55e', size: 104, rules: [['on', { icon: 'mdi:package-up', color: '#3b82f6' }]], glow: { rules: [['on', { run: 'always' }]], opacity: 40 } },
  big: { text: 'Up to date', size: 26, label: 'Version', rules: [['on', { text: 'New version' }]] },
  row: { kind: 'tiles', items: [{ name: 'Installed', icon: 'mdi:package-variant-closed', prop: 'have', label: 'Installed', value: '2026.11.3' },
    { name: 'Latest', icon: 'mdi:new-box', prop: 'new', label: 'Latest', value: '2026.12.0' }] },
}), { key: 'update', modesText: 'Available (on) — otherwise Up to date' });
