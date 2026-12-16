/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE TILE TEMPLATE of the Studio designs — the appliance cards' look (studio-designs/_kit/appliance.mjs: the same palette, the photo
// fading into the card, the title, the state pill, an animated hero) on a smaller card, for the everyday widgets: a light, a switch, a
// sensor, a lock… One entity (or a few) drives it; its MODES (the states it reports) set the pill, the hero's motion and the colours.
// Below the hero: a large reading, and a CONTROL row — a toggle, a slider, buttons, information tiles, a progress bar or a sun arc.
// The result is a plain Widget Studio definition (schema 2) — no code, every element and rule editable in Widget Studio.
//   tile(spec) → the definition · write(dir, definition) → design.json (from appliance.mjs)
import { C, A } from './appliance.mjs';
export { write } from './appliance.mjs';

export const W = 360;
/** decimals: a number (0–4), or null — as the entity reports it (a meter in W or kW) */
const DEC = (v, d) => (v === null ? {} : { decimals: v ?? d });
const T = (size, weight, color, extra = {}) => ({ font: 'theme', fontSize: size, fontWeight: weight, color, align: 'left', valign: 'middle', mode: 'static', ...extra });
const TOP = { h: 'left', v: 'top' }, TOPR = { h: 'right', v: 'top' }, BOT = { h: 'left', v: 'bottom' }, BOTR = { h: 'right', v: 'bottom' }, STRETCHB = { h: 'stretch', v: 'bottom' };

/**
 * spec = {
 *   seed, name, icon, description, category, title, subtitle | programme: { prop, fallback, case },
 *   photo: a picture of the image library (faded into the card) · tint: an accent colour for the hero's glow ('#rrggbb' or a token)
 *   sources / modes / idle: as appliance.mjs (one source group per entity; modes = the named states of its main value)
 *   hero: { src (an animation of the gallery) | icon (mdi), size, rules, iconRules, glow: { src, rules } }
 *   big: { prop, suffix, decimals, label, value, date, case, size, rules, labelRules, text (a static big text) }
 *   row: the control row, one of
 *     { kind: 'toggle', prop, action: 'toggle', label }
 *     { kind: 'slider', prop, value, min, max, step, icon, toggle: { prop, action } }
 *     { kind: 'buttons', items: [{ label, icon, prop, action, color, primary }] }
 *     { kind: 'tiles', items: [{ icon, color, prop, label, suffix, decimals, value, date, case }] }   (two or three)
 *     { kind: 'progress', prop, value, min, max, color, label, suffix }
 *     { kind: 'sun', prop, rise, set }
 *     { kind: 'chart', prop, range, color }
 *     { kind: 'forecast', days: [{ time, cond, high }], conditions: [[words, set]] }   (a weather entity's daily forecast)
 *   big.clock / big.labelClock: the current time / date (a date format) instead of a value
 *   height: the card's height (default 260)
 * }
 */
export function tile(spec) {
  const H = spec.height || 260;
  const hex = (n) => n.toString(16).padStart(8, '0');
  const base = spec.seed * 0x1000000;
  const slots = [], properties = [], settings = [], components = [], modes = [], count = {};
  let sN = 0, pN = 0, kN = 0, mN = 0;
  const P = {}, M = {}, OPT = new Set();      // OPT: the properties of optional sources (their elements are left out when the source is empty)
  spec.sources.forEach((s) => {
    const id = `s${hex(base + ++sN)}`;
    slots.push({ id, label: s.label, family: s.family, ...(s.preview ? { preview: s.preview } : {}), ...(s.optional ? { optional: true } : {}) });
    (s.props || [{ key: s.key, name: s.label }]).forEach((p) => {
      const pid = `p${hex(base + 0x100000 + ++pN)}`; P[p.key] = pid; if (s.optional) OPT.add(p.key);
      properties.push({ id: pid, name: p.name, group: id, read: p.read || 'state', ...(p.attribute ? { attribute: p.attribute } : {}) });
    });
  });
  // the MAIN source's own name and area (Home Assistant's friendly name · its area): the title and the line under it follow the entity
  // a copy chooses — typed in the copy's settings, they replace it
  if (slots.length) [['__name', 'Name', 'entity_name'], ['__area', 'Area', 'area_name']].forEach(([key, name, attribute]) => {
    const pid = `p${hex(base + 0x100000 + ++pN)}`; P[key] = pid;
    properties.push({ id: pid, name, group: slots[0].id, read: 'derived', attribute });
  });
  (spec.modes || []).forEach((m) => { const id = `m${hex(base + 0x300000 + ++mN)}`; M[m.key] = id; modes.push({ id, name: m.name, property: P[m.prop], words: m.words }); });
  const rule = (r) => (Array.isArray(r) ? { mode: M[r[0]], set: r[1] } : { property: P[r.prop], test: r.test, value: r.value, set: r.set });
  const rules = (list) => (list && list.length ? { when: list.map(rule) } : {});
  let photoId = null;     // the photo's setting comes LAST: the settings a card already saved keep their ids
  const setting = (component, key, label) => settings.push({ id: `k${hex(base + 0x200000 + ++kN)}`, label, component, key });
  const c = (type, name, x, y, w, h, config, o = {}) => {
    count[type] = (count[type] || 0) + 1;
    const x0 = { id: `${type}-${count[type]}`, name, type, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), config, data: o.data || {} };
    if (o.bind) x0.binding = { source: 'ha', property: P[o.bind], ...(o.unit ? { unit: o.unit } : {}), ...(o.action ? { action: { action: o.action } } : {}) };
    if (o.when) x0.when = o.when;
    if (o.pin) x0.pin = o.pin;
    const sw = o.showWhen || (o.bind && OPT.has(o.bind) ? o.bind : null);
    if (sw) x0.showWhen = { property: P[sw] };
    components.push(x0);
    return x0.id;
  };
  const tint = spec.tint || 'accent';
  /** a power reading: whole numbers from 100 (W), as reported below (a kW reading keeps its decimals) */
  const WATTS = (prop) => [{ prop, test: 'above', value: 99.99, set: { decimals: 0 } }, { prop, test: 'below', value: -99.99, set: { decimals: 0 } }];
  if (spec.layout === 'room') return roomLayout();

  /** THE ROOM CARD: the room's photo fills the card (no animation); its name, presence, temperature and humidity over it, and up to
      three switches below (each lights up while its entity is on) */
  function roomLayout() {
    const all = { h: 'stretch', v: 'stretch' };
    c('shape', 'Card', 0, 0, W, H, { shape: 'rounded', radius: 24, fillMode: 'solid', fill: C.card, borderWidth: 1, borderColor: C.line, shadow: 'card' });
    const photo = c('image', 'Photo', 0, 0, W, H, { image: spec.photo, fit: 'cover', radius: 24, opacity: 80, focusY: 50 }, { pin: all });
    photoId = photo;
    c('shape', 'TopShade', 0, 0, W, 110, { shape: 'rectangle', fillMode: 'linear', fill: C.card, fillOpacity: 70, fill2: C.card, fill2Opacity: 0, angle: 180 }, { pin: { h: 'stretch', v: 'top' } });
    c('shape', 'BottomShade', 0, H - 190, W, 190, { shape: 'rectangle', fillMode: 'linear', fill: C.card, fillOpacity: 0, fill2: C.card, fill2Opacity: 96, angle: 180 }, { pin: STRETCHB });
    // the room's name: the AREA of its first source (Home Assistant's area) — or the name typed in the copy's settings
    const title = c('text', 'Title', 20, 16, 230, 32, T(22, 700, C.text, { mode: 'value', fallback: spec.title, shadow: true }), { bind: '__area', unit: 'hide', data: { value: spec.title }, pin: TOP });
    setting(title, 'override', 'Room');
    c('icon', 'SubIcon', 20, 52, 18, 18, { icon: spec.icon, iconSize: 16, color: tint }, { pin: TOP });
    const sub = c('text', 'Subtitle', 42, 48, 200, 26, T(13.5, 500, C.sub, { text: spec.subtitle || '', shadow: true }), { pin: TOP });
    setting(sub, 'text', 'Subtitle');
    if (spec.idle) c('badge', 'Presence', 236, 18, 106, 30, { ...spec.idle, style: 'filled', textSize: 13 }, { pin: TOPR, ...(spec.presence ? { showWhen: spec.presence } : {}), when: (spec.modes || []).filter((m) => m.pill).map((m) => ({ mode: M[m.key], set: m.pill })) });
    // the climate: the temperature, large; the humidity beside it
    const ky = H - 150;
    c('text', 'Temperature', 20, ky - 8, 150, 52, T(40, 650, C.text, { mode: 'value', decimals: 1, suffix: '°', fallback: '—', shadow: true }), { bind: spec.temp.prop, unit: 'hide', data: { value: spec.temp.value }, pin: BOT });
    c('icon', 'HumidityIcon', 168, ky + 12, 18, 18, { icon: 'mdi:water-percent', iconSize: 17, color: '#38bdf8' }, { pin: BOT, showWhen: spec.hum.prop });
    c('text', 'Humidity', 188, ky + 4, 90, 32, T(17, 600, C.text, { mode: 'value', decimals: 0, suffix: '%', fallback: '—', shadow: true }), { bind: spec.hum.prop, unit: 'hide', data: { value: spec.hum.value }, pin: BOT });
    // the switches
    const n = spec.keys.length, gap = 10, w = (W - 40 - gap * (n - 1)) / n, y = H - 92;
    spec.keys.forEach((k, i) => {
      const x = 20 + i * (w + gap), on = [[k.mode, { fill: k.color || tint, fillOpacity: 26, borderColor: k.color || tint }]];
      const sw = OPT.has(k.prop) ? { showWhen: k.prop } : {};
      c('shape', `${k.label}Key`, x, y, w, 74, { shape: 'rounded', radius: 18, fillMode: 'solid', fill: C.tile, fillOpacity: 88, borderWidth: 1, borderColor: C.line, shadow: 'none' }, { pin: BOT, ...sw, ...rules(on) });
      c('button', k.label, x + 10, y + 10, 30, 30, { label: k.label, icon: k.icon, style: 'bare', shape: 'circle', size: 30, iconSize: 20, color: k.color || tint, iconColor: C.sub, stateLook: 'fixed' },
        { bind: k.prop, action: 'toggle', pin: BOT, ...rules([[k.mode, { iconColor: k.color || tint }]]) });
      c('text', `${k.label}Name`, x + 12, y + 48, w - 16, 20, T(13, 600, C.text, { text: k.label }), { pin: BOT, ...sw });
      c('text', `${k.label}State`, x + w - 50, y + 12, 40, 20, T(11.5, 600, C.sub, { text: 'Off', align: 'right' }), { pin: BOT, ...sw, ...rules([[k.mode, { text: 'On', color: k.color || tint }]]) });
    });
    if (photoId) setting(photoId, 'image', 'Background picture');
    return { schema: 2, meta: { name: spec.name, collection: 'studio-design', category: spec.category || 'controls', icon: spec.icon, description: spec.description },
      canvas: { w: W, h: H, minScale: 60 }, slots, properties, modes, settings, components };
  }

  // ---- the card, its photo (darkened into the card) — the appliance cards' look
  c('shape', 'Card', 0, 0, W, H, { shape: 'rounded', radius: 24, fillMode: 'linear', fill: C.card2, fill2: C.card, angle: 180, borderWidth: 1, borderColor: C.line, shadow: 'card' });
  if (spec.photo) {
    const photo = c('image', 'Photo', 0, 0, W, 150, { image: spec.photo, fit: 'cover', radius: 24, opacity: 45, focusY: 55 }, { pin: { h: 'stretch', v: 'top' } });
    photoId = photo;
    c('shape', 'PhotoFade', 0, 40, W, 112, { shape: 'rectangle', fillMode: 'linear', fill: C.card2, fillOpacity: 0, fill2: C.card2, fill2Opacity: 100, angle: 180 }, { pin: { h: 'stretch', v: 'top' } });
  }
  // ---- the title (a copy setting), the line under it, the state pill
  // the title: the entity's own name (Home Assistant's friendly name) — or the title typed in the copy's settings
  const named = !!P.__name;      // no source (a clock): a plain title
  const title = named ? c('text', 'Title', 20, 16, 210, 28, T(19, 650, C.text, { mode: 'value', fallback: spec.title, shadow: true }), { bind: '__name', unit: 'hide', data: { value: spec.title }, pin: TOP })
    : c('text', 'Title', 20, 16, 210, 28, T(19, 650, C.text, { text: spec.title, shadow: true }), { pin: TOP });
  setting(title, named ? 'override' : 'text', 'Title');
  const pr = spec.programme;
  c('icon', 'SubIcon', 20, 48, 20, 20, { icon: spec.icon, iconSize: 16, color: tint }, { pin: TOP });
  const sub = c('text', 'Subtitle', 44, 45, 190, 26, T(13.5, 500, C.sub, pr ? { mode: 'value', fallback: pr.fallback || '', case: pr.case || 'capitalize', shadow: true, ...(pr.date ? { date: pr.date } : {}), ...(pr.prefix ? { prefix: pr.prefix } : {}) } : named ? { mode: 'value', fallback: '', shadow: true } : { text: spec.subtitle || '', shadow: true }),
    pr ? { bind: pr.prop, unit: pr.unit || 'hide', data: { value: pr.value || '' }, pin: TOP } : named ? { bind: '__area', unit: 'hide', data: { value: spec.subtitle || '' }, pin: TOP } : { pin: TOP });
  // the line under it: the entity's AREA — or the text typed in the copy's settings
  if (!pr) setting(sub, named ? 'override' : 'text', 'Subtitle');
  if (spec.idle) c('badge', 'StatePill', 236, 18, 106, 30, { ...spec.idle, style: 'filled', textSize: 13 }, { pin: TOPR, when: (spec.modes || []).filter((m) => m.pill).map((m) => ({ mode: M[m.key], set: m.pill })) });

  // ---- the HERO: an animation of the gallery (its glow behind it), or an icon in a glowing ring
  const hs = spec.hero.size || 104, hx = 28, hy = 82;
  if (spec.hero.glow) c('animation', 'Glow', hx - 22, hy - 22, hs + 44, hs + 44, { src: A(spec.hero.glow.src || 'showcase/pulsing-glow'), fit: 'contain', run: 'never', stopped: 'hide', speed: spec.hero.glow.speed || 60, opacity: spec.hero.glow.opacity ?? 55 },
    { pin: TOP, ...rules(spec.hero.glow.rules) });
  if (spec.hero.src) {
    c('animation', 'Hero', hx, hy, hs, hs, { src: A(spec.hero.src), fit: 'contain', run: spec.hero.run || 'never', stopped: 'pause', speed: spec.hero.speed || 100, ...(spec.hero.opacity ? { opacity: spec.hero.opacity } : {}) }, { pin: TOP, ...rules(spec.hero.rules) });
  } else {
    c('shape', 'HeroRing', hx + 6, hy + 6, hs - 12, hs - 12, { shape: 'circle', fillMode: 'solid', fill: C.tile, borderWidth: 2, borderColor: C.line, shadow: 'none' }, { pin: TOP, ...rules(spec.hero.ringRules) });
    c('icon', 'HeroIcon', hx + hs * 0.25, hy + hs * 0.25, hs * 0.5, hs * 0.5, { icon: spec.hero.icon, iconSize: Math.round(hs * 0.42), color: spec.hero.color || C.sub }, { pin: TOP, ...rules(spec.hero.rules) });
  }

  // ---- the large READING beside the hero
  const b = spec.big;
  if (b) {
    const bx = hx + hs + 18, bw = W - bx - 20;
    c('text', 'BigValue', bx, hy + 6, bw, 52, T(b.size || 38, 650, C.text, b.clock ? { mode: 'clock', date: b.clock } : b.text !== undefined ? { text: b.text } : { mode: 'value', ...DEC(b.decimals, 0), suffix: b.suffix || '', fallback: b.fallback || '—', case: b.case || 'none', ...(b.date ? { date: b.date } : {}) }),
      { ...(b.text !== undefined || b.clock ? {} : { bind: b.prop, unit: b.unit === 'show' ? undefined : b.unit || 'hide', data: { value: b.value ?? '' } }), pin: TOP, ...rules([...(b.watts ? WATTS(b.prop) : []), ...(b.rules || [])]) });
    // the label: a text, or a value of the entity (its unit: "°C · Now")
    const lbl = b.labelClock ? c('text', 'BigLabel', bx, hy + 58, bw, 22, T(12.5, 500, C.sub, { mode: 'clock', date: b.labelClock }), { pin: TOP })
      : b.labelProp ? c('text', 'BigLabel', bx, hy + 58, bw, 22, T(12.5, 500, C.sub, { mode: 'value', suffix: b.labelSuffix || '', fallback: b.label || '', ...(b.labelUnit ? { showUnit: true } : {}) }),
        { bind: b.labelProp, data: { value: b.labelValue || '' }, pin: TOP, ...rules(b.labelRules ?? (b.labelUnit ? WATTS(b.labelProp) : [])) })
      : c('text', 'BigLabel', bx, hy + 58, bw, 22, T(12.5, 500, C.sub, { text: b.label || '' }), { pin: TOP, ...rules(b.labelRules) });
    if (b.labelSetting) setting(lbl, 'text', b.labelSetting);
  }

  // ---- the CONTROL ROW
  const r = spec.row, ry = H - 62;
  if (r && r.kind === 'toggle') {
    c('shape', 'RowWell', 20, ry, W - 40, 44, { shape: 'rounded', radius: 14, fillMode: 'solid', fill: C.tile, borderWidth: 1, borderColor: C.line, shadow: 'none' }, { pin: STRETCHB });
    c('text', 'RowLabel', 34, ry + 9, 200, 26, T(14, 600, C.text, { text: r.label || 'Power' }), { pin: BOT });
    c('toggle', 'Power', W - 92, ry + 6, 60, 32, { label: r.label || 'Power', icon: 'mdi:power', style: 'switch', size: 30, iconSize: 14, color: tint }, { bind: r.prop, action: r.action || 'toggle', data: { on: true }, pin: BOTR });
  } else if (r && r.kind === 'slider') {
    c('shape', 'RowWell', 20, ry, W - 40, 44, { shape: 'rounded', radius: 14, fillMode: 'solid', fill: C.tile, borderWidth: 1, borderColor: C.line, shadow: 'none' }, { pin: STRETCHB });
    c('icon', 'RowIcon', 32, ry + 12, 20, 20, { icon: r.icon || 'mdi:brightness-6', iconSize: 18, color: tint }, { pin: BOT });
    c('slider', 'Level', 60, ry + 6, r.toggle ? W - 160 : W - 96, 32, { label: r.label || 'Level', color: tint, track: 8, handle: 20 },
      { bind: r.prop, unit: 'hide', data: { value: r.value ?? 60, min: r.min ?? 0, max: r.max ?? 100, step: r.step ?? 1 }, pin: STRETCHB });
    if (r.toggle) c('toggle', 'Power', W - 92, ry + 6, 60, 32, { label: 'Power', icon: 'mdi:power', style: 'switch', size: 30, iconSize: 14, color: tint }, { bind: r.toggle.prop, action: r.toggle.action || 'toggle', data: { on: true }, pin: BOTR });
  } else if (r && r.kind === 'buttons') {
    const n = r.items.length, gap = 10, w = (W - 40 - gap * (n - 1)) / n;
    r.items.forEach((it, i) => {
      const x = 20 + i * (w + gap);
      c('shape', `${it.label}Key`, x, ry - 6, w, 52, { shape: 'rounded', radius: 16, fillMode: 'solid', fill: it.primary ? (it.color || tint) : C.tile, fillOpacity: it.primary ? 22 : 100, borderWidth: 1, borderColor: C.line, shadow: 'none' }, { pin: BOT });
      c('button', it.label, x + w / 2 - 20, ry, 40, 40, { label: it.label, icon: it.icon, style: it.primary ? 'filled' : 'bare', shape: 'circle', size: 38, iconSize: 20, color: it.color || tint, iconColor: it.primary ? '#ffffff' : C.text, stateLook: 'fixed' },
        { bind: it.prop, action: it.action, pin: BOT });
    });
  } else if (r && r.kind === 'tiles') {
    const n = r.items.length, gap = 10, w = (W - 40 - gap * (n - 1)) / n, ty = H - 74;
    r.items.forEach((t, i) => {
      const x = 20 + i * (w + gap);
      c('shape', `${t.name || t.label}Tile`, x, ty, w, 56, { shape: 'rounded', radius: 16, fillMode: 'solid', fill: C.tile, borderWidth: 1, borderColor: C.line, shadow: 'none' }, { pin: BOT });
      c('icon', `${t.name || t.label}Icon`, x + 10, ty + 10, 18, 18, { icon: t.icon, iconSize: 16, color: t.color || tint }, { pin: BOT, ...rules(t.iconRules) });
      c('text', `${t.name || t.label}Value`, x + 32, ty + 6, w - 38, 26, T(t.size || 15, 650, C.text, t.text !== undefined ? { text: t.text } : { mode: 'value', ...DEC(t.decimals, 0), suffix: t.suffix || '', case: t.case || 'none', fallback: '—', ...(t.date ? { date: t.date } : {}) }),
        { ...(t.text !== undefined ? {} : { bind: t.prop, unit: 'hide', data: { value: t.value ?? '' } }), pin: BOT, ...rules(t.rules) });
      c('text', `${t.name || t.label}Label`, x + 10, ty + 32, w - 16, 18, T(11.5, 500, C.sub, { text: t.label }), { pin: BOT });
    });
  } else if (r && r.kind === 'progress') {
    c('text', 'RowLabel', 20, ry - 4, 200, 20, T(12.5, 500, C.sub, { text: r.label || '' }), { pin: BOT });
    c('text', 'RowValue', W - 140, ry - 4, 120, 20, T(12.5, 650, C.text, { mode: 'value', ...DEC(r.decimals, 0), suffix: r.suffix || '%', align: 'right', fallback: '—' }), { bind: r.prop, unit: 'hide', data: { value: r.value ?? 60 }, pin: BOTR });
    c('progress-bar', 'Bar', 20, ry + 20, W - 40, 20, { color: r.color || tint, trackColor: C.tile, thickness: 10, radius: 10, unit: '', showValue: false }, { bind: r.prop, unit: 'hide', data: { value: r.value ?? 60, min: r.min ?? 0, max: r.max ?? 100 }, pin: STRETCHB, ...rules(r.rules) });
  } else if (r && r.kind === 'sun') {
    c('sun-arc', 'SunArc', 20, ry - 50, W - 40, 96, { glow: true, showTimes: false, sunColor: 'warning', arcColor: 'neutral' }, { bind: r.prop, data: { state: 'above_horizon', elevation: 32, rising: '07:10', setting: '19:40', noon: '13:25' }, pin: STRETCHB });
  } else if (r && r.kind === 'forecast') {
    // one column per day: the weekday, the condition as an icon (rules on its condition: 'contains any of'), the high
    const n = r.days.length, gap = 8, w = (W - 40 - gap * (n - 1)) / n, ty = H - 92;
    r.days.forEach((d, i) => {
      const x = 20 + i * (w + gap), nm = `Day${i + 1}`;
      c('shape', `${nm}Tile`, x, ty, w, 76, { shape: 'rounded', radius: 16, fillMode: 'solid', fill: C.tile, borderWidth: 1, borderColor: C.line, shadow: 'none' }, { pin: BOT });
      c('text', `${nm}Name`, x, ty + 4, w, 20, T(11.5, 600, C.sub, { mode: 'value', date: 'weekday', align: 'center', fallback: '—' }), { bind: d.time, data: { value: d.timeValue || '' }, pin: BOT });
      c('icon', `${nm}Icon`, x + w / 2 - 12, ty + 26, 24, 24, { icon: 'mdi:weather-partly-cloudy', iconSize: 22, color: '#fbbf24' },
        { pin: BOT, ...rules(r.conditions.map(([words, set]) => ({ prop: d.cond, test: 'has', value: words, set }))) });
      c('text', `${nm}High`, x, ty + 52, w, 20, T(13.5, 650, C.text, { mode: 'value', decimals: 0, suffix: '°', align: 'center', fallback: '—' }), { bind: d.high, unit: 'hide', data: { value: d.highValue ?? '' }, pin: BOT });
    });
  } else if (r && r.kind === 'chart') {
    c('chart', 'History', 20, ry - 30, W - 40, 72, { kind: 'area', source: 'history', range: r.range || '24h', count: 48, lineColor: r.color || tint, lineWidth: 2, smooth: true, areaOpacity: 35, xLabels: false, points: [8, 9, 11, 10, 13, 12, 15, 14, 16].map((value, i) => ({ label: String(i), value })) },
      { bind: r.prop, pin: STRETCHB });
  }

  if (photoId) setting(photoId, 'image', 'Background picture');
  return { schema: 2, meta: { name: spec.name, collection: 'studio-design', category: spec.category || 'devices', icon: spec.icon, description: spec.description },
    canvas: { w: W, h: H, minScale: 60 }, slots, properties, modes, settings, components };
}

/** the design's folder: design.json (write), package.json (packaging/design-zip.sh) and a README — the same as the appliance designs */
import fs from 'node:fs';
import path from 'node:path';
import { write as writeDef } from './appliance.mjs';
export function publish(dir, def, { key, modesText = '' }) {
  writeDef(dir, def);
  const pkg = { id: `iniqdash.${key}`, name: def.meta.name, version: '1.1.0', description: def.meta.description, author: 'IniqDash contributors', license: 'MPL-2.0',
    requires: { studioEngine: 4 }, collection: 'Studio Design', widgets: [{ key, file: 'design.json' }] };
  fs.writeFileSync(path.join(dir, 'package.json'), `${JSON.stringify(pkg, null, 1)}\n`);
  const rows = def.slots.map((s) => `| ${s.label} | \`${s.preview || '—'}\` | ${s.optional ? 'optional' : 'yes'} |`).join('\n');
  fs.writeFileSync(path.join(dir, 'README.md'), `# ${def.meta.name} — a Widget Studio design

${def.meta.description}

It is one of the IniqDash **Studio Design** tiles: the appliance cards' look (the photo fading into the card, the title, the state pill,
an animated hero) on a smaller card. It is built from ordinary Widget Studio elements only, and every element and every rule stays
editable in Widget Studio.
${modesText ? `\n## Its modes\n\n${modesText}\n\nA mode is on while the main source's value **contains** one of its words, in any case. Your device says something else?\nOpen the copy's settings → **Modes** and click the states it reports.\n` : ''}
## Connect it

Place it and, in its settings (or the Home Assistant card editor), choose the entities:

| Source | Entity (example) | Needed? |
|---|---|---|
${rows}
`);
}
