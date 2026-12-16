/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// WEATHER — a Studio Design tile (studio-designs/_kit/tile.mjs): the condition as an icon (a glow while sunny), the temperature, humidity,
// wind and "feels like". Any weather.* entity.   node studio-designs/weather/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
const COND = [['cloudy', 'Cloudy', 'cloudy', 'mdi:weather-cloudy', '#94a3b8'], ['partly', 'Partly cloudy', 'partlycloudy', 'mdi:weather-partly-cloudy', '#fbbf24'],
  ['sunny', 'Sunny', 'sunny', 'mdi:weather-sunny', '#f59e0b'], ['night', 'Clear night', 'clear-night', 'mdi:weather-night', '#93c5fd'], ['fog', 'Fog', 'fog', 'mdi:weather-fog', '#94a3b8'],
  ['rain', 'Rain', 'rain, pouring', 'mdi:weather-pouring', '#38bdf8'], ['snow', 'Snow', 'snow, hail', 'mdi:weather-snowy', '#e0f2fe'], ['storm', 'Storm', 'lightning, exceptional', 'mdi:weather-lightning', '#facc15']];
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x48, name: 'Weather', title: 'Weather', subtitle: 'Home', icon: 'mdi:weather-partly-cloudy', photo: 'assets/img/library/rooms/covered-patio.webp', tint: '#38bdf8', category: 'sensors',
  description: 'The weather: the condition as an icon, the temperature, humidity, wind and how warm it feels.',
  sources: [{ label: 'Weather', family: 'weather', preview: 'weather.home', props: [{ key: 'state', name: 'Condition' }, { key: 't', name: 'Temperature', read: 'derived', attribute: 'temperature' },
    { key: 'feel', name: 'Feels like', read: 'derived', attribute: 'apparent_temperature' }, { key: 'hum', name: 'Humidity', read: 'derived', attribute: 'humidity' }, { key: 'wind', name: 'Wind speed', read: 'derived', attribute: 'wind_speed' }] }],
  modes: COND.map(([key, name, words]) => ({ key, name, prop: 'state', words })),
  hero: { icon: 'mdi:weather-partly-cloudy', color: '#fbbf24', size: 104, rules: COND.map(([k, , , icon, color]) => [k, { icon, color }]), glow: { rules: [['sunny', { run: 'always' }]], opacity: 50 } },
  big: { prop: 't', decimals: 1, suffix: '°', label: 'Weather', value: 18.5, labelRules: COND.map(([k, name]) => [k, { text: name }]) },
  row: { kind: 'tiles', items: [{ name: 'Humidity', icon: 'mdi:water-percent', prop: 'hum', suffix: '%', label: 'Humidity', value: 64 }, { name: 'Wind', icon: 'mdi:weather-windy', prop: 'wind', decimals: 0, label: 'Wind', value: 12 },
    { name: 'Feels', icon: 'mdi:thermometer', prop: 'feel', decimals: 0, suffix: '°', label: 'Feels like', value: 17 }] },
}), { key: 'weather', modesText: COND.map(([, n, w]) => `${n} (${w})`).join(' · ') });
