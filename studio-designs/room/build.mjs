/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// ROOM — a Studio Design card (studio-designs/_kit/tile.mjs, the room layout): the room's photo fills the card; its name, whether
// someone is there, the temperature and humidity over it, and three switches (lights, fan, plug) that light up while on.
// A temperature and a humidity sensor, a presence sensor (optional), a light, a fan and a switch (both optional).   node studio-designs/room/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  layout: 'room', seed: 0x50, name: 'Room', title: 'Living room', subtitle: 'Ground floor', icon: 'mdi:sofa-outline', photo: 'assets/img/library/rooms/living-room.webp', tint: '#ffb547',
  category: 'controls', height: 300,
  description: 'A room at a glance: its photo, whether someone is there, the temperature and humidity, and its lights, fan and plug.',
  sources: [{ label: 'Temperature', family: 'sensor', preview: 'sensor.living_room_temperature', props: [{ key: 't', name: 'Temperature' }] },
    { label: 'Humidity', family: 'sensor', preview: 'sensor.living_room_humidity', optional: true, props: [{ key: 'hum', name: 'Humidity' }] },
    { label: 'Presence', family: 'binary_sensor', preview: 'binary_sensor.living_room_motion', optional: true, props: [{ key: 'here', name: 'Someone there' }] },
    { label: 'Lights', family: 'light', preview: 'light.living_room', props: [{ key: 'light', name: 'Lights on / off' }] },
    { label: 'Fan', family: 'fan', preview: 'fan.living_room', optional: true, props: [{ key: 'fan', name: 'Fan on / off' }] },
    { label: 'Plug', family: 'switch', preview: 'switch.living_room_plug', optional: true, props: [{ key: 'plug', name: 'Plug on / off' }] }],
  idle: { text: 'Empty', icon: 'mdi:account-off-outline', tone: 'neutral' },
  modes: [{ key: 'here', name: 'Occupied', prop: 'here', words: 'on, detected', pill: { text: 'Occupied', icon: 'mdi:account', tone: 'success' } },
    { key: 'light', name: 'Lights on', prop: 'light', words: 'on' }, { key: 'fan', name: 'Fan on', prop: 'fan', words: 'on' }, { key: 'plug', name: 'Plug on', prop: 'plug', words: 'on' }],
  presence: 'here', temp: { prop: 't', value: 21.5 }, hum: { prop: 'hum', value: 48 },
  keys: [{ label: 'Lights', icon: 'mdi:lightbulb-group', prop: 'light', mode: 'light', color: '#ffb547' }, { label: 'Fan', icon: 'mdi:fan', prop: 'fan', mode: 'fan', color: '#38bdf8' },
    { label: 'Plug', icon: 'mdi:power-socket-eu', prop: 'plug', mode: 'plug', color: '#22c55e' }],
}), { key: 'room', modesText: 'Occupied (the presence sensor is on) · Lights on · Fan on · Plug on' });
