/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// FORECAST — a Studio Design tile (studio-designs/_kit/tile.mjs): the weather now (its condition as an icon, the temperature) and the next
// four days. Any weather.* entity with a daily forecast.   node studio-designs/forecast/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
const COND = [['cloudy', 'Cloudy', 'cloudy', 'mdi:weather-cloudy', '#94a3b8'], ['partly', 'Partly cloudy', 'partlycloudy', 'mdi:weather-partly-cloudy', '#fbbf24'],
  ['sunny', 'Sunny', 'sunny', 'mdi:weather-sunny', '#f59e0b'], ['night', 'Clear night', 'clear-night', 'mdi:weather-night', '#93c5fd'], ['fog', 'Fog', 'fog', 'mdi:weather-fog', '#94a3b8'],
  ['rain', 'Rain', 'rain, pouring', 'mdi:weather-pouring', '#38bdf8'], ['snow', 'Snow', 'snow, hail', 'mdi:weather-snowy', '#e0f2fe'], ['storm', 'Storm', 'lightning, exceptional', 'mdi:weather-lightning', '#facc15']];
const DAYS = [0, 1, 2, 3];
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x51, name: 'Weather Forecast', title: 'Forecast', subtitle: 'Home', icon: 'mdi:calendar-weather', photo: 'assets/img/library/rooms/covered-patio.webp', tint: '#38bdf8', category: 'sensors', height: 320,
  description: 'The weather now — its condition as an icon and the temperature — and the next four days.',
  sources: [{ label: 'Weather', family: 'weather', preview: 'weather.home', props: [{ key: 'state', name: 'Condition' }, { key: 't', name: 'Temperature', read: 'derived', attribute: 'temperature' },
    ...DAYS.flatMap((d) => [{ key: `d${d}t`, name: `Day ${d + 1}: date`, read: 'derived', attribute: `forecast_${d}_time` }, { key: `d${d}c`, name: `Day ${d + 1}: condition`, read: 'derived', attribute: `forecast_${d}_condition` },
      { key: `d${d}h`, name: `Day ${d + 1}: high`, read: 'derived', attribute: `forecast_${d}_temperature` }])] }],
  modes: COND.map(([key, name, words]) => ({ key, name, prop: 'state', words })),
  hero: { icon: 'mdi:weather-partly-cloudy', color: '#fbbf24', size: 104, rules: COND.map(([k, , , icon, color]) => [k, { icon, color }]), glow: { rules: [['sunny', { run: 'always' }]], opacity: 50 } },
  big: { prop: 't', decimals: 1, suffix: '°', label: 'Weather', value: 18.5, labelRules: COND.map(([k, name]) => [k, { text: name }]) },
  row: { kind: 'forecast', days: DAYS.map((d) => ({ time: `d${d}t`, cond: `d${d}c`, high: `d${d}h`, timeValue: `2026-12-${String(7 + d).padStart(2, '0')}`, highValue: [9, 7, 11, 6][d] })),
    conditions: COND.map(([, , words, icon, color]) => [words, { icon, color }]) },
}), { key: 'forecast', modesText: COND.map(([, n, w]) => `${n} (${w})`).join(' · ') });
