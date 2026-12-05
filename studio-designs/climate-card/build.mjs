/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// CLIMATE CARD — an example Widget Studio design package: writes studio-designs/climate-card/design.json, a plain Widget Studio
// definition (schema 2). Deliberately simple and neutral: a card, a title, a heat / cool switch, a 270° gauge for the target temperature
// and four small information tiles. Every element is an ordinary Studio component and stays editable in Widget Studio. No code.
//   node studio-designs/climate-card/build.mjs
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), 'design.json');
const W = 320, H = 440;
const components = [], count = {};
function c(type, name, x, y, w, h, config, o = {}) {
  count[type] = (count[type] || 0) + 1;
  const x0 = { id: `${type}-${count[type]}`, name, type, x, y, w, h, config, data: o.data || {} };
  if (o.bind) x0.binding = { source: 'ha', property: o.bind, ...(o.unit ? { unit: o.unit } : {}) };
  if (o.when) x0.when = o.when;
  if (o.pin) x0.pin = o.pin;
  components.push(x0);
  return x0.id;
}
const C = { card: '#1e2128', tile: '#262a33', text: '#f2f3f5', sub: '#9aa0ab', accent: '#f08a24', track: '#30343e', line: '#2f333c' };
const T = (size, weight, color, extra = {}) => ({ font: 'default', fontSize: size, fontWeight: weight, color, align: 'left', valign: 'middle', mode: 'static', ...extra });
const SRC = 's00c1a001', P_TARGET = 'p00c1a101', P_MODE = 'p00c1a102', P_ACTION = 'p00c1a103', P_CURRENT = 'p00c1a104';

c('shape', 'Card', 0, 0, W, H, { shape: 'rounded', radius: 20, fillMode: 'solid', fill: C.card, borderWidth: 1, borderColor: C.line, shadow: 'none' });
c('text', 'Title', 20, 18, 180, 32, T(17, 650, C.text, { text: 'Climate' }), { pin: { h: 'left', v: 'top' } });
c('segmented', 'ModeSwitch', 212, 14, 88, 40, { label: 'Mode', textSize: 13, iconSize: 18, gap: 4, padX: 0, optionRadius: 10, well: true, wellBg: C.tile, activeBg: C.accent,
  activeFg: '#ffffff', optionBg: C.tile, optionFg: C.sub, activeGlow: 0,
  options: [{ id: 'm-heat', label: 'Heat', value: 'heat', icon: 'mdi:fire', showLabel: false }, { id: 'm-cool', label: 'Cool', value: 'cool', icon: 'mdi:snowflake', showLabel: false }] },
  { data: { selected: 'm-heat' }, bind: P_MODE, pin: { h: 'right', v: 'top' } });
c('dial', 'Gauge', 70, 66, 180, 180, { preset: 'custom', min: 10, max: 30, start: 225, sweep: 270, thickness: 12, inset: 0, ends: 'round', trackShow: true, trackColor: C.track,
  trackOpacity: 100, arcShow: true, arcColor: C.accent, marker: false, ticks: 'off', face: 'none' }, { data: { value: 21 }, bind: P_TARGET, pin: { h: 'center', v: 'top' } });
c('text', 'Target', 90, 120, 140, 52, T(42, 600, C.text, { align: 'center', mode: 'value', decimals: 1, suffix: '°' }), { data: { value: 21 }, bind: P_TARGET, unit: 'hide', pin: { h: 'center', v: 'top' } });
c('text', 'TargetLabel', 90, 172, 140, 20, T(12.5, 500, C.sub, { align: 'center', text: 'Target' }), { pin: { h: 'center', v: 'top' },
  when: [{ property: P_ACTION, test: 'is', value: 'heating', set: { text: 'Heating' } }, { property: P_ACTION, test: 'is', value: 'cooling', set: { text: 'Cooling' } }] });
// four information tiles: 2 × 2, each a tile, an icon, a value and a label
const tiles = [['Current', 'mdi:thermometer', '21.5°', P_CURRENT], ['Humidity', 'mdi:water-percent', '48 %'], ['Schedule', 'mdi:clock-outline', '07:00'], ['Eco', 'mdi:leaf', '18°']];
const settings = [{ id: 'k00c1a201', label: 'Title', component: 'text-1', key: 'text' }];
tiles.forEach(([label, icon, value, bind], i) => {
  const x = 20 + (i % 2) * 146, y = 262 + Math.floor(i / 2) * 82;
  c('shape', `Tile${i + 1}`, x, y, 134, 70, { shape: 'rounded', radius: 14, fillMode: 'solid', fill: C.tile, borderWidth: 0, shadow: 'none' }, { pin: { h: i % 2 ? 'right' : 'left', v: 'bottom' } });
  c('icon', `Tile${i + 1}Icon`, x + 12, y + 12, 20, 20, { icon, iconSize: 18, color: C.accent }, { pin: { h: i % 2 ? 'right' : 'left', v: 'bottom' } });
  const v = c('text', `Tile${i + 1}Value`, x + 40, y + 8, 86, 28, T(17, 600, C.text, bind ? { mode: 'value', decimals: 1, suffix: '°' } : { text: value }),
    { pin: { h: i % 2 ? 'right' : 'left', v: 'bottom' }, ...(bind ? { bind, unit: 'hide', data: { value: 21.5 } } : {}) });
  const l = c('text', `Tile${i + 1}Label`, x + 12, y + 40, 114, 20, T(12, 500, C.sub, { text: label }), { pin: { h: i % 2 ? 'right' : 'left', v: 'bottom' } });
  if (!bind) settings.push({ id: `k00c1a2${String(10 + i * 2).padStart(2, '0')}`, label: `${label} value`, component: v, key: 'text' });
  settings.push({ id: `k00c1a2${String(11 + i * 2).padStart(2, '0')}`, label: `${label} label`, component: l, key: 'text' });
});

const def = {
  schema: 2,
  meta: { name: 'Climate Card', collection: 'studio-design', category: 'climate', icon: 'mdi:thermostat',
    description: 'A simple climate card: target temperature on a gauge, a heat / cool switch and four information tiles.' },
  canvas: { w: W, h: H, minScale: 60 },
  slots: [{ id: SRC, label: 'Climate', family: 'climate', preview: 'climate.demo_living' }],
  properties: [{ id: P_TARGET, name: 'Target temperature', group: SRC, read: 'derived', attribute: 'target_temperature' },
    { id: P_MODE, name: 'Mode', group: SRC, read: 'state' },
    { id: P_ACTION, name: 'Action', group: SRC, read: 'derived', attribute: 'hvac_action' },
    { id: P_CURRENT, name: 'Current temperature', group: SRC, read: 'derived', attribute: 'current_temperature' }],
  settings,
  components,
};
fs.writeFileSync(OUT, `${JSON.stringify(def, null, 1)}\n`);
console.log(`climate card: ${components.length} components, ${settings.length} copy settings → ${OUT}`);
