/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// COFFEE MACHINE — a Studio Design on the appliance template (studio-designs/_kit: the Washing Machine card). The machine comes alive while it
// heats (a warm glow), grinds (fast), brews (the cup fills, steam rises) and steams milk (more steam); a little steam while ready, drops while
// it descales. Any coffee machine whose integration reports its status.   node studio-designs/coffee-machine/build.mjs
import { appliance, write } from '../_kit/appliance.mjs';
const hs = 204;
write(new URL('.', import.meta.url).pathname, appliance({
  seed: 0x40, name: 'Coffee Machine', title: 'Coffee machine', icon: 'mdi:coffee-maker-outline', photo: 'assets/img/library/rooms/kitchen.webp',
  description: 'A coffee machine: a warm glow while it heats, fast while it grinds, the cup fills and steam rises while it brews, more steam for the milk, drops while it descales.',
  sources: [
    { label: 'Status', family: 'sensor', preview: 'sensor.showcase_coffee_machine_status', props: [{ key: 'state', name: 'Status' }] },
    { label: 'Drink', family: 'sensor', preview: 'sensor.showcase_coffee_machine_drink', optional: true, props: [{ key: 'drink', name: 'Drink' }] },
    { label: 'Cups today', family: 'sensor', preview: 'sensor.showcase_coffee_machine_cups_today', optional: true, props: [{ key: 'cups', name: 'Cups today' }] },
    { label: 'Water tank', family: 'sensor', preview: 'sensor.showcase_coffee_machine_water_level', optional: true, props: [{ key: 'water', name: 'Water tank' }] },
    { label: 'Temperature', family: 'sensor', preview: 'sensor.showcase_coffee_machine_temperature', optional: true, props: [{ key: 'temp', name: 'Temperature' }] }],
  idle: { text: 'Standby', icon: 'mdi:power-sleep', tone: 'neutral' },
  modes: [
    { key: 'off', name: 'Standby', prop: 'state', words: 'standby, off, sleep', pill: { text: 'Standby', icon: 'mdi:power-sleep', tone: 'neutral' } },
    { key: 'ready', name: 'Ready', prop: 'state', words: 'ready, idle', pill: { text: 'Ready', icon: 'mdi:check-circle-outline', tone: 'success' } },
    { key: 'heat', name: 'Heating', prop: 'state', words: 'heat, warm', pill: { text: 'Heating', icon: 'mdi:thermometer-chevron-up', tone: 'warning' } },
    { key: 'grind', name: 'Grinding', prop: 'state', words: 'grind', pill: { text: 'Grinding', icon: 'mdi:grain', tone: 'purple' } },
    { key: 'brew', name: 'Brewing', prop: 'state', words: 'brew, extract, making, dispens', pill: { text: 'Brewing', icon: 'mdi:coffee', tone: 'accent' } },
    { key: 'steam', name: 'Milk', prop: 'state', words: 'steam, milk, froth', pill: { text: 'Milk', icon: 'mdi:cup', tone: 'info' } },
    { key: 'clean', name: 'Descaling', prop: 'state', words: 'descal, clean, rinse', pill: { text: 'Descaling', icon: 'mdi:water-sync', tone: 'cool' } },
    { key: 'fault', name: 'Error', prop: 'state', words: 'error, empty, fault', pill: { text: 'Check', icon: 'mdi:alert-circle-outline', tone: 'danger' } }],
  programme: { prop: 'drink', fallback: 'No drink', value: 'Cappuccino', icons: [['espresso, ristretto', 'mdi:coffee'], ['cappuccino, latte, flat, milk', 'mdi:coffee-outline'],
    ['americano, lungo, long', 'mdi:cup'], ['tea, water', 'mdi:tea']] },
  hero: { src: 'showcase/coffee-machine', size: hs, rules: [['heat', { run: 'always', speed: 50 }], ['grind', { run: 'always', speed: 220 }], ['brew', { run: 'always', speed: 100 }],
    ['steam', { run: 'always', speed: 140 }], ['clean', { run: 'always', speed: 70 }]] },
  effects: [
    { name: 'Glow', src: 'showcase/pulsing-glow', behind: true, box: [-24, -24, hs + 48, hs + 48], speed: 90, opacity: 50, rules: [['heat', { run: 'always' }]] },
    { name: 'Steam', src: 'showcase/steam', box: [30, -52, 120, 80], speed: 90, opacity: 80, rules: [['brew', { run: 'always' }], ['steam', { run: 'always', speed: 160, opacity: 95 }], ['ready', { run: 'always', speed: 40, opacity: 45 }]] },
    { name: 'Drops', src: 'simple/water-drops', box: [hs - 44, 8, 64, 64], speed: 120, opacity: 85, rules: [['clean', { run: 'always' }]] },
    { name: 'Grind', src: 'simple/amber-swirl', box: [-20, 8, 64, 64], speed: 220, opacity: 85, rules: [['grind', { run: 'always' }]] }],
  big: { prop: 'cups', suffix: '', label: 'Cups today', value: 4, labelRules: [['brew', { text: 'Your coffee is coming' }]] },
  side: { prop: 'water', label: 'Water', icon: 'mdi:cup-water', unit: '%', value: 72 },
  sideAnim: { src: 'simple/coffee-brewing', rules: [['brew', { run: 'always', speed: 100 }], ['steam', { run: 'always', speed: 140 }]] },
  tiles: [
    { name: 'Temp', icon: 'mdi:thermometer', color: 'warning', prop: 'temp', suffix: '°', label: 'Boiler', value: 92 },
    { name: 'Water', icon: 'mdi:cup-water', color: 'info', prop: 'water', suffix: '%', label: 'Tank', value: 72 },
    { name: 'Status', icon: 'mdi:information-outline', color: 'neutral', prop: 'state', case: 'capitalize', size: 15, label: 'Machine', value: 'Ready' , modeText: true }],
}));
