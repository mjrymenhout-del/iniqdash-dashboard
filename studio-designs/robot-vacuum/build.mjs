/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// ROBOT VACUUM — a Studio Design on the appliance template (studio-designs/_kit: the Washing Machine card). The robot turns while it
// cleans (faster on its way home), its side brushes spin and the suction flows while cleaning (faster at maximum power), a charging glow
// while docked. Any vacuum.* entity; battery, cleaned area and cleaning time as optional sensors.   node studio-designs/robot-vacuum/build.mjs
import { appliance, write } from '../_kit/appliance.mjs';
const hs = 204;
write(new URL('.', import.meta.url).pathname, appliance({
  seed: 0x3b, name: 'Robot Vacuum', title: 'Robot vacuum', subtitle: 'Whole home', icon: 'mdi:robot-vacuum', photo: 'assets/img/library/rooms/living-room.webp',
  description: 'A robot vacuum: it turns while cleaning and faster on its way home, its side brushes spin and the suction flows (stronger at maximum power), a charging glow while docked.',
  sources: [
    { label: 'Robot vacuum', family: 'vacuum', preview: 'vacuum.showcase_robot', props: [{ key: 'state', name: 'State' }, { key: 'power', name: 'Suction', read: 'attribute', attribute: 'fan_speed' }] },
    { label: 'Battery', family: 'sensor', preview: 'sensor.showcase_robot_battery', optional: true, props: [{ key: 'battery', name: 'Battery' }] },
    { label: 'Cleaned area', family: 'sensor', preview: 'sensor.showcase_robot_cleaned_area', optional: true, props: [{ key: 'area', name: 'Cleaned area' }] },
    { label: 'Cleaning time', family: 'sensor', preview: 'sensor.showcase_robot_cleaning_time', optional: true, props: [{ key: 'time', name: 'Cleaning time' }] }],
  idle: { text: 'Idle', icon: 'mdi:robot-vacuum-variant', tone: 'neutral' },
  modes: [
    { key: 'clean', name: 'Cleaning', prop: 'state', words: 'clean, vacuum, mop, sweep, segment, zone, spot', pill: { text: 'Cleaning', icon: 'mdi:robot-vacuum', tone: 'accent' } },
    { key: 'ret', name: 'Returning', prop: 'state', words: 'return, home, back', pill: { text: 'Returning', icon: 'mdi:home-import-outline', tone: 'info' } },
    { key: 'dock', name: 'Docked', prop: 'state', words: 'dock, charg', pill: { text: 'Docked', icon: 'mdi:battery-charging', tone: 'success' } },
    { key: 'pause', name: 'Paused', prop: 'state', words: 'pause, stop', pill: { text: 'Paused', icon: 'mdi:pause-circle-outline', tone: 'neutral' } },
    { key: 'fault', name: 'Error', prop: 'state', words: 'error, stuck, fault', pill: { text: 'Error', icon: 'mdi:alert-circle-outline', tone: 'danger' } }],
  hero: { src: 'showcase/robot-vacuum', size: hs, rules: [['clean', { run: 'always', speed: 100 }], ['ret', { run: 'always', speed: 160 }], ['pause', { run: 'never' }], ['fault', { run: 'never' }]] },
  effects: [
    { name: 'ChargeGlow', src: 'showcase/pulsing-glow', behind: true, box: [-24, -24, hs + 48, hs + 48], speed: 60, opacity: 55, rules: [['dock', { run: 'always' }]] },
    { name: 'Suction', src: 'showcase/airflow', behind: true, box: [-40, -30, hs + 80, hs + 40], speed: 80, opacity: 45, rules: [['clean', { run: 'always' }],
      { prop: 'power', test: 'has', value: 'max, turbo, strong, boost', set: { speed: 170, opacity: 65 } }, ['pause', { run: 'never' }]] },
    { name: 'BrushLeft', src: 'simple/robot-vacuum-side-brush', box: [-22, 128, 72, 72], speed: 220, opacity: 90, rules: [['clean', { run: 'always' }], ['pause', { run: 'never' }]] },
    { name: 'BrushRight', src: 'simple/robot-vacuum-side-brush', box: [hs - 50, 128, 72, 72], speed: 220, opacity: 90, rules: [['clean', { run: 'always' }], ['pause', { run: 'never' }]] },
    { name: 'Homing', src: 'simple/amber-pulse', box: [hs - 34, -8, 52, 52], speed: 140, opacity: 90, rules: [['ret', { run: 'always' }]] }],
  big: { prop: 'battery', suffix: '%', label: 'Battery', value: 64, labelRules: [['dock', { text: 'Charging' }]] },
  side: { prop: 'power', label: 'Suction', icon: 'mdi:fan', value: 'standard' },
  sideAnim: { src: 'simple/fan', rules: [['clean', { run: 'always', speed: 120 }], { prop: 'power', test: 'has', value: 'max, turbo, strong, boost', set: { speed: 260 } }, ['pause', { run: 'never' }], ['dock', { run: 'never' }]] },
  tiles: [
    { name: 'Area', icon: 'mdi:texture-box', color: 'info', prop: 'area', suffix: ' m²', decimals: 0, label: 'Cleaned', value: 28 },
    { name: 'Time', icon: 'mdi:timer-outline', color: 'warning', prop: 'time', suffix: ' min', label: 'Time', value: 31 },
    { name: 'Status', icon: 'mdi:information-outline', color: 'neutral', prop: 'state', case: 'capitalize', size: 15, label: 'Robot', value: 'Cleaning' , modeText: true }],
}));
