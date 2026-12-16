/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// ALARM — a Studio Design tile (studio-designs/_kit/tile.mjs): armed, disarmed or triggered at a glance, with Home, Away and Off. Any
// alarm_control_panel.* entity (one that asks for a code to arm or disarm: use the alarm widget's keypad).   node studio-designs/alarm/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x4b, name: 'Alarm', title: 'Alarm', subtitle: 'House', icon: 'mdi:shield-home', photo: 'assets/img/library/rooms/hallway.webp', tint: '#ef4444', category: 'security',
  description: 'An alarm: armed, disarmed or triggered at a glance, with Home, Away and Off.',
  sources: [{ label: 'Alarm', family: 'alarm_control_panel', preview: 'alarm_control_panel.house', props: [{ key: 'state', name: 'State' }] }],
  idle: { text: 'Unknown', icon: 'mdi:shield-outline', tone: 'neutral' },
  modes: [{ key: 'armed', name: 'Armed', prop: 'state', words: 'armed_home, armed_away, armed_night, armed_vacation, armed_custom', pill: { text: 'Armed', icon: 'mdi:shield-lock', tone: 'success' } },
    { key: 'disarmed', name: 'Disarmed', prop: 'state', words: 'disarmed', pill: { text: 'Off', icon: 'mdi:shield-off-outline', tone: 'neutral' } },
    { key: 'arming', name: 'Arming', prop: 'state', words: 'arming, pending', pill: { text: 'Arming', icon: 'mdi:shield-sync', tone: 'warning' } },
    { key: 'triggered', name: 'Triggered', prop: 'state', words: 'triggered', pill: { text: 'Alarm!', icon: 'mdi:bell-ring', tone: 'danger' } }],
  hero: { icon: 'mdi:shield-outline', color: '#94a3b8', size: 104, rules: [['armed', { icon: 'mdi:shield-lock', color: '#22c55e' }], ['disarmed', { icon: 'mdi:shield-off-outline', color: '#94a3b8' }],
    ['arming', { icon: 'mdi:shield-sync', color: '#f59e0b' }], ['triggered', { icon: 'mdi:shield-alert', color: '#ef4444' }]], glow: { rules: [['arming', { run: 'always' }], ['triggered', { run: 'always' }]], opacity: 50 } },
  big: { prop: 'state', case: 'capitalize', size: 28, label: 'House', value: 'Disarmed', rules: [['armed', { mode: 'static', text: 'Armed' }], ['disarmed', { mode: 'static', text: 'Disarmed' }],
    ['arming', { mode: 'static', text: 'Arming' }], ['triggered', { mode: 'static', text: 'Triggered' }]] },
  row: { kind: 'buttons', items: [{ label: 'Home', icon: 'mdi:shield-home', prop: 'state', action: 'arm_home' }, { label: 'Away', icon: 'mdi:shield-lock', prop: 'state', action: 'arm_away', primary: true, color: '#22c55e' },
    { label: 'Off', icon: 'mdi:shield-off-outline', prop: 'state', action: 'disarm' }] },
}), { key: 'alarm', modesText: 'Armed (armed_home, armed_away, armed_night, armed_vacation, armed_custom) · Disarmed · Arming (arming, pending) · Triggered' });
