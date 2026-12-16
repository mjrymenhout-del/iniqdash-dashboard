/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE APPLIANCE TEMPLATE of the Studio designs — the Washing Machine design's card (studio-designs/washing-machine) for any appliance:
// the same canvas, card, photo header, title, programme line and phase pill, the large animated HERO with its effect layers around it,
// a large reading with its label, a small reading (and an optional small animation) beside it, and three tiles. An appliance gives its
// own sources (one entity each), its MODES (the named states its main sensor reports: words it contains, or codes), what each mode does to
// the hero and to each effect, and its readings. The result is a plain Widget Studio definition (schema 2) — no code, every element and rule
// editable in Widget Studio.
//   appliance(spec) → the definition · write(dir, definition) → design.json
import fs from 'node:fs';
import path from 'node:path';

export const W = 360, H = 500;
/** the washing machine's palette (the IniqDash Studio Design look) */
export const C = { card: '#121925', card2: '#18212f', text: '#f3f5f9', sub: '#9aa4b5', line: '#263042', tile: '#1d2635' };
/** decimals: a number (0–4), or null — as the entity reports it (a meter in W or kW) */
const DEC = (v, d) => (v === null ? {} : { decimals: v ?? d });
const T = (size, weight, color, extra = {}) => ({ font: 'theme', fontSize: size, fontWeight: weight, color, align: 'left', valign: 'middle', mode: 'static', ...extra });
const TOP = { h: 'left', v: 'top' }, TOPR = { h: 'right', v: 'top' }, MID = { h: 'center', v: 'top' }, BOT = { h: 'left', v: 'bottom' };
export const A = (id) => `assets/animations/${id}.svg`;

/**
 * spec = {
 *   seed: a byte (0x3b…) — the ids of this design's sources, properties, settings and modes
 *   name, icon, description, title (the default title), photo (a picture of the image library)
 *   sources: [{ key, label, family, preview, optional, props: [{ key, name, read?: 'state' | 'attribute', attribute? }] }]
 *   modes:   [{ key, name, prop, words, pill: { text, icon, tone } }]   ·  idle: the pill when no mode is on
 *   programme: { prop, fallback, icons: [[words, mdi icon]] } (the line under the title)
 *   hero:    { src, size?, rules: [rule] }   effects: [{ name, src, box: [dx, dy, w, h] (from the hero's corner), speed, opacity, stopped, rules }]
 *   big:     { prop, suffix, decimals, label, fallback, value, rules, labelRules }   side: { prop, label, icon, unit, value } · sideAnim: { src, rules, showWhen }
 *   tiles:   [{ name, icon, color, prop, kind: 'text' | 'status', suffix, decimals, label, value, onText, offText, iconRules, modeText }] (three)
 * }  a rule: ['modeKey', { set }] (while that mode is on) or { prop, test, value, set } (an ordinary When… rule). Later rules win.
 */
export function appliance(spec) {
  const hex = (n) => n.toString(16).padStart(8, '0');
  const base = spec.seed * 0x1000000;
  const slots = [], properties = [], settings = [], components = [], modes = [], count = {};
  let sN = 0, pN = 0, kN = 0, mN = 0;
  const P = {}, M = {};
  // ---- the DATA: one source group per entity, each with the properties it gives
  spec.sources.forEach((s) => {
    const id = `s${hex(base + ++sN)}`;
    slots.push({ id, label: s.label, family: s.family, ...(s.preview ? { preview: s.preview } : {}), ...(s.optional ? { optional: true } : {}) });
    (s.props || [{ key: s.key, name: s.label }]).forEach((p) => {
      const pid = `p${hex(base + 0x100000 + ++pN)}`; P[p.key] = pid;
      properties.push({ id: pid, name: p.name, group: id, read: p.read || 'state', ...(p.attribute ? { attribute: p.attribute } : {}) });
    });
  });
  // the MAIN source's own name (Home Assistant's friendly name): the title follows it unless the copy types its own
  { const pid = `p${hex(base + 0x100000 + ++pN)}`; P.__name = pid; properties.push({ id: pid, name: 'Name', group: slots[0].id, read: 'derived', attribute: 'entity_name' }); }
  // ---- the MODES: the named states each placed copy maps to its own device's states
  spec.modes.forEach((m) => { const id = `m${hex(base + 0x300000 + ++mN)}`; M[m.key] = id; modes.push({ id, name: m.name, property: P[m.prop], words: m.words }); });
  const rule = (r) => (Array.isArray(r) ? { mode: M[r[0]], set: r[1] } : { property: P[r.prop], test: r.test, value: r.value, set: r.set });
  const rules = (list) => (list && list.length ? { when: list.map(rule) } : {});
  const c = (type, name, x, y, w, h, config, o = {}) => {
    count[type] = (count[type] || 0) + 1;
    const x0 = { id: `${type}-${count[type]}`, name, type, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), config, data: o.data || {} };
    if (o.bind) x0.binding = { source: 'ha', property: P[o.bind], ...(o.unit ? { unit: o.unit } : {}) };
    if (o.when) x0.when = o.when;
    if (o.pin) x0.pin = o.pin;
    if (o.showWhen) x0.showWhen = { property: P[o.showWhen] };
    components.push(x0);
    return x0.id;
  };

  // the card and its photo header (the image library, darkened into the card)
  c('shape', 'Card', 0, 0, W, H, { shape: 'rounded', radius: 24, fillMode: 'linear', fill: C.card2, fill2: C.card, angle: 180, borderWidth: 1, borderColor: C.line, shadow: 'card' });
  const photo = c('image', 'Photo', 0, 0, W, 168, { image: spec.photo, fit: 'cover', radius: 24, opacity: 55, focusY: 60 }, { pin: { h: 'stretch', v: 'top' } });
  c('shape', 'PhotoFade', 0, 60, W, 110, { shape: 'rectangle', fillMode: 'linear', fill: C.card2, fillOpacity: 0, fill2: C.card2, fill2Opacity: 100, angle: 180 }, { pin: { h: 'stretch', v: 'top' } });
  // the title (a copy setting), the programme with its icon, the phase pill
  const title = c('text', 'Title', 20, 16, 220, 28, T(19, 650, C.text, { mode: 'value', fallback: spec.title, shadow: true }), { bind: '__name', unit: 'hide', data: { value: spec.title }, pin: TOP });
  settings.push({ id: `k${hex(base + 0x200000 + ++kN)}`, label: 'Title', component: title, key: 'override' });
  settings.push({ id: `k${hex(base + 0x200000 + ++kN)}`, label: 'Background picture', component: photo, key: 'image' });
  const pr = spec.programme;
  c('icon', 'ProgrammeIcon', 20, 48, 22, 22, { icon: spec.icon, iconSize: 18, color: 'accent' },
    { pin: TOP, ...(pr && pr.icons ? { when: pr.icons.map(([words, icon]) => ({ property: P[pr.prop], test: 'has', value: words, set: { icon } })) } : {}) });
  c('text', 'Programme', 46, 46, 200, 26, T(14, 500, C.sub, pr ? { mode: 'value', fallback: pr.fallback, case: 'capitalize', shadow: true } : { text: spec.subtitle || '', shadow: true }),
    pr ? { bind: pr.prop, data: { value: pr.value || '' }, pin: TOP } : { pin: TOP });
  c('badge', 'PhasePill', 238, 18, 104, 30, { ...spec.idle, style: 'filled', textSize: 13 }, { pin: TOPR, when: spec.modes.filter((m) => m.pill).map((m) => ({ mode: M[m.key], set: m.pill })) });

  // ---- the HERO and the effect layers around it — each mode its own motion and speed
  const hs = spec.hero.size || 204, hero = { x: (W - hs) / 2, y: 78, s: hs };
  (spec.effects || []).filter((e) => e.behind).forEach((e) => effect(e));
  c('animation', 'Hero', hero.x, hero.y, hero.s, hero.s, { src: A(spec.hero.src), fit: 'contain', run: 'never', stopped: 'pause', speed: 100 }, { pin: MID, ...rules(spec.hero.rules) });
  (spec.effects || []).filter((e) => !e.behind).forEach((e) => effect(e));
  function effect(e) {
    const [dx, dy, w, h] = e.box;
    c('animation', e.name, hero.x + dx, hero.y + dy, w, h, { src: A(e.src), fit: 'contain', run: 'never', stopped: e.stopped || 'hide', speed: e.speed || 100, opacity: e.opacity ?? 85 },
      { pin: MID, ...rules(e.rules) });
  }
  if (spec.sideAnim) c('animation', 'Indicator', 296, 300, 44, 44, { src: A(spec.sideAnim.src), fit: 'contain', run: 'never', stopped: 'pause', speed: 60, opacity: 90 },
    { pin: TOPR, ...(spec.sideAnim.showWhen ? { showWhen: spec.sideAnim.showWhen } : {}), ...rules(spec.sideAnim.rules) });

  // ---- the READINGS: a large one, a small one beside it
  const b = spec.big;
  c('text', 'BigValue', 20, 286, 170, 50, T(40, 650, C.text, { mode: 'value', ...DEC(b.decimals, 0), suffix: b.suffix || '', fallback: b.fallback || '—' }),
    { bind: b.prop, unit: 'hide', data: { value: b.value ?? 0 }, pin: BOT, showWhen: b.prop, ...rules(b.rules) });
  c('text', 'BigLabel', 20, 334, 170, 20, T(12.5, 500, C.sub, { text: b.label }), { pin: BOT, showWhen: b.prop, ...rules(b.labelRules) });
  if (spec.side) c('label-value', 'SideValue', 190, 296, 104, 44, { label: spec.side.label, icon: spec.side.icon, unit: spec.side.unit || '', layout: 'stack', labelColor: 'neutral', valueSize: 17, labelSize: 12 },
    { bind: spec.side.prop, unit: 'hide', data: { value: spec.side.value ?? '' }, pin: BOT, showWhen: spec.side.prop });
  // ---- three TILES
  spec.tiles.forEach((t, i) => {
    const x = 20 + i * 110;
    c('shape', `${t.name}Tile`, x, 372, 100, 108, { shape: 'rounded', radius: 18, fillMode: 'solid', fill: C.tile, borderWidth: 1, borderColor: C.line, shadow: 'none' }, { pin: BOT });
    c('icon', `${t.name}Icon`, x + 12, 384, 24, 24, { icon: t.icon, iconSize: 20, color: t.color }, { pin: BOT, ...(t.iconRules ? rules(t.iconRules) : {}) });
    if (t.kind === 'status') c('status', t.name, x + 12, 412, 84, 30, { label: '', onText: t.onText, offText: t.offText, onColor: t.onColor || 'success', offColor: t.offColor || 'info', showText: true, pulse: false, textSize: 15 },
      { bind: t.prop, data: { on: false }, pin: BOT });
    else c('text', t.name, x + 12, 412, 84, 30, T(t.size || 20, 650, C.text, { mode: 'value', ...DEC(t.decimals, 0), suffix: t.suffix || '', case: t.case || 'none', fallback: '—' }),
      // modeText: the tile says the MODE in the pill's words ("Anti-crease"), not the raw state ("anti_crease")
      { bind: t.prop, unit: 'hide', data: { value: t.value ?? '' }, pin: BOT, ...(t.modeText ? { when: spec.modes.filter((m) => m.pill && m.prop === t.prop).slice(0, 8).map((m) => ({ mode: M[m.key], set: { mode: 'static', text: m.pill.text } })) } : {}) });
    c('text', `${t.name}Label`, x + 12, 444, 84, 20, T(12, 500, C.sub, { text: t.label }), { pin: BOT });
  });

  return { schema: 2, meta: { name: spec.name, collection: 'studio-design', category: 'appliances', icon: spec.icon, description: spec.description },
    canvas: { w: W, h: H, minScale: 60 }, slots, properties, modes, settings, components };
}

/** writes the definition to <dir>/design.json and says what it holds */
export function write(dir, def) {
  const out = path.join(dir, 'design.json');
  fs.writeFileSync(out, `${JSON.stringify(def, null, 1)}\n`);
  const n = def.components.filter((x) => x.when).length, r = def.components.reduce((k, x) => k + (x.when ? x.when.length : 0), 0);
  console.log(`${def.meta.name}: ${def.components.length} components, ${n} with rules (${r} rules), ${def.slots.length} source groups, ${def.modes.length} modes → ${out}`);
}
