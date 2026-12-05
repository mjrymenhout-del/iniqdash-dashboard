/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// AIR FRYER — a Studio Design on the appliance template (studio-designs/_kit: the Washing Machine card). The basket's hot air turns while it
// preheats and cooks, faster when it is time to shake, slowly to keep warm; heat shimmers above it while cooking, a warm glow while it
// preheats, a little steam to keep warm, a cue to shake. Any air fryer whose integration reports its status.   node studio-designs/air-fryer/build.mjs
import { appliance, write } from '../_kit/appliance.mjs';
const hs = 204;
write(new URL('.', import.meta.url).pathname, appliance({
  seed: 0x3e, name: 'Air Fryer', title: 'Air fryer', icon: 'mdi:pot-steam-outline', photo: 'assets/img/library/rooms/kitchen.webp',
  description: 'An air fryer: the hot air turns while it preheats and cooks, faster when it is time to shake, heat shimmers above it while cooking, a warm glow while preheating, steam to keep warm.',
  sources: [
    { label: 'Status', family: 'sensor', preview: 'sensor.showcase_air_fryer_status', props: [{ key: 'state', name: 'Status' }] },
    { label: 'Temperature', family: 'sensor', preview: 'sensor.showcase_air_fryer_temperature', optional: true, props: [{ key: 'temp', name: 'Temperature' }] },
    { label: 'Time remaining', family: 'sensor', preview: 'sensor.showcase_air_fryer_remaining_time', optional: true, props: [{ key: 'left', name: 'Time left' }] },
    { label: 'Programme', family: 'sensor', preview: 'sensor.showcase_air_fryer_program', optional: true, props: [{ key: 'prog', name: 'Programme' }] }],
  idle: { text: 'Off', icon: 'mdi:power-sleep', tone: 'neutral' },
  modes: [
    { key: 'off', name: 'Off', prop: 'state', words: 'off, standby, idle', pill: { text: 'Off', icon: 'mdi:power-sleep', tone: 'neutral' } },
    { key: 'cook', name: 'Cooking', prop: 'state', words: 'cook, fry, roast, bake, grill, running', pill: { text: 'Cooking', icon: 'mdi:fire', tone: 'accent' } },
    { key: 'pre', name: 'Preheating', prop: 'state', words: 'preheat, heating', pill: { text: 'Preheating', icon: 'mdi:thermometer-chevron-up', tone: 'warning' } },
    { key: 'shake', name: 'Shake', prop: 'state', words: 'shake, turn, flip', pill: { text: 'Shake!', icon: 'mdi:vibrate', tone: 'purple' } },
    { key: 'warm', name: 'Keep warm', prop: 'state', words: 'warm, keep', pill: { text: 'Keep warm', icon: 'mdi:heat-wave', tone: 'info' } },
    { key: 'done', name: 'Done', prop: 'state', words: 'done, ready, finish, end, complete', pill: { text: 'Done', icon: 'mdi:check-circle-outline', tone: 'success' } },
    { key: 'pause', name: 'Paused', prop: 'state', words: 'pause', pill: { text: 'Paused', icon: 'mdi:pause-circle-outline', tone: 'neutral' } }],
  programme: { prop: 'prog', fallback: 'No programme', value: 'Fries', icons: [['fries, chips, potato', 'mdi:french-fries'], ['chicken, wing, drumstick', 'mdi:food-drumstick'], ['fish, shrimp', 'mdi:fish'],
    ['veg, carrot', 'mdi:carrot'], ['bake, cake, muffin', 'mdi:cupcake'], ['steak, meat, beef', 'mdi:food-steak']] },
  hero: { src: 'showcase/air-fryer', size: hs, rules: [['pre', { run: 'always', speed: 50 }], ['cook', { run: 'always', speed: 100 }], ['shake', { run: 'always', speed: 220 }],
    ['warm', { run: 'always', speed: 30 }], ['pause', { run: 'never' }]] },
  effects: [
    { name: 'Glow', src: 'showcase/pulsing-glow', behind: true, box: [-24, -24, hs + 48, hs + 48], speed: 80, opacity: 55, rules: [['pre', { run: 'always' }], ['warm', { run: 'always', speed: 40, opacity: 35 }]] },
    { name: 'Shimmer', src: 'showcase/heat-shimmer', box: [12, -62, hs - 24, 100], speed: 90, opacity: 85, rules: [['cook', { run: 'always' }], ['shake', { run: 'always' }], ['pause', { run: 'never' }]] },
    { name: 'Steam', src: 'showcase/steam', box: [52, -48, 100, 70], speed: 45, opacity: 55, rules: [['warm', { run: 'always' }]] },
    { name: 'ShakeCue', src: 'simple/amber-pulse', box: [hs - 36, -8, 52, 52], speed: 160, opacity: 95, rules: [['shake', { run: 'always' }]] }],
  big: { prop: 'left', suffix: ' min', label: 'Time left', value: 14, rules: [['done', { mode: 'static', text: 'Done' }]], labelRules: [['done', { text: 'Enjoy your meal' }], ['shake', { text: 'Shake the basket' }]] },
  sideAnim: { src: 'simple/heat-waves', rules: [['pre', { run: 'always', speed: 60 }], ['cook', { run: 'always', speed: 120 }], ['shake', { run: 'always', speed: 120 }], ['warm', { run: 'always', speed: 30 }], ['pause', { run: 'never' }]] },
  tiles: [
    { name: 'Temp', icon: 'mdi:thermometer', color: 'warning', prop: 'temp', suffix: '°', label: 'Basket', value: 200 },
    { name: 'Stage', icon: 'mdi:chef-hat', color: 'accent', prop: 'state', case: 'capitalize', size: 15, label: 'Stage', value: 'Cooking' , modeText: true },
    { name: 'Dish', icon: 'mdi:food', color: 'info', prop: 'prog', case: 'capitalize', size: 15, label: 'Programme', value: 'Fries' }],
}));
