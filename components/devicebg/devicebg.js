/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   IniqDeviceBg — a DEVICE BACKGROUND: the picture of a device behind a card's content (a pendant lamp, a pellet stove, a radiator
   valve…), placed like a CSS background (position · size), faded softly at its edges, dimmed to an opacity and a brightness, with an
   optional GLOW in the device's own colour (an ellipse in the picture's own pixels) — and a treatment for each state: on (full, the
   glow at its level), off (paler, desaturated, no glow), unavailable (grey). Pure presentation: the owner passes the state.

   IniqDeviceBg.render(spec, { state: 'on' | 'off' | 'na', color, level: 0–1, compact }) → el (.idb) · IniqDeviceBg.update(el, opts)
   spec = a preset name (PRESETS) or { image, px: 'w h', opacity, brightness, position, size, fade: 'soft' | 'none',
          glow: { cx, cy, rx, ry, color } (picture px), compact: { opacity?, position?, size? }, animate?: 'glow' | 'breath' }
   ========================================================================== */
(function (global) {
  'use strict';

  const IMG = /^(?!.*\.\.)((assets|widgets\/(default|custom))\/[A-Za-z0-9._\/-]+|api\/asset\.php\?id=[0-9a-f]{32})$/;
  const D = (f) => `assets/img/library/${f}`;
  /* the presets: the image library's device pictures (assets/img/library), their glow in each picture's own pixels */
  const PRESETS = {
    light: { image: D('lighting/pendant-light.webp'), px: '512 512', opacity: 0.7, brightness: 0.95, position: 'right top', size: 'auto 130%', fade: 'soft',
      glow: { cx: 256, cy: 420, rx: 240, ry: 150, color: '#ffc36b' }, compact: { opacity: 0.5, position: 'right -12% bottom -10%', size: 'auto 62%' } },
    stove: { image: D('appliances/pellet-stove.webp'), px: '275 453', opacity: 0.66, brightness: 0.9, position: 'right bottom', size: 'auto 44%', fade: 'soft',
      glow: { cx: 150, cy: 250, rx: 150, ry: 140, color: '#ff7a1a' }, animate: 'glow' },
    thermostat: { image: D('controls/radiator-valve.webp'), px: '458 330', opacity: 0.4, brightness: 0.85, position: 'right 4% center', size: 'auto 62%', fade: 'soft',
      compact: { opacity: 0.5, position: 'right -10% bottom -8%', size: 'auto 52%' } },
    fan: { image: D('climate/extractor-fan.webp'), px: '512 512', opacity: 0.55, brightness: 0.9, position: 'right center', size: 'auto 100%', fade: 'soft',
      glow: { cx: 256, cy: 256, rx: 240, ry: 240, color: '#5fd0ff' }, compact: { opacity: 0.5, position: 'right -14% bottom -6%', size: 'auto 48%' }, animate: 'breath' },
    speaker: { image: D('smart-home/smart-speaker.webp'), px: '287 358', opacity: 0.55, brightness: 0.9, position: 'right center', size: 'auto 100%', fade: 'soft',
      glow: { cx: 143, cy: 245, rx: 150, ry: 55, color: '#5ec8ff' }, compact: { opacity: 0.5, position: 'right -14% bottom -6%', size: 'auto 50%' } },
    tv: { image: D('smart-home/television.webp'), px: '445 350', opacity: 0.5, brightness: 0.9, position: 'right center', size: 'auto 100%', fade: 'soft',
      glow: { cx: 222, cy: 160, rx: 220, ry: 150, color: '#7c8cff' } },
  };
  /** an optional design's own device pictures (the Maison design; null without it) */
  let MAISON_PRESETS = null;
  const COLOR = /^(#[0-9a-f]{3,8}|hsla?\([0-9.,% ]+\)|rgba?\([0-9.,% ]+\))$/i;
  const POS = /^[a-z0-9 .%-]{1,40}$/i;
  const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
  const sizeOf = (px) => { const [w, h] = String(px || '').split(/\s+/).map(Number); return w > 0 && h > 0 ? [w, h] : null; };
  const svgUrl = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  /** the soft edge: an ellipse the picture's own size (it follows the picture's position and size) */
  const soft = ([w, h]) => svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><radialGradient id="g"><stop offset="0" stop-opacity="1"/><stop offset=".58" stop-opacity="1"/><stop offset="1" stop-opacity="0"/></radialGradient></defs><ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="url(#g)"/></svg>`);
  /** the glow: an ellipse in the picture's own pixels (it lines up with the lamp, the flame…) */
  const glowMask = ([w, h], g) => svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><radialGradient id="g"><stop offset="0" stop-opacity="1"/><stop offset=".14" stop-opacity=".9"/><stop offset=".42" stop-opacity=".32"/><stop offset="1" stop-opacity="0"/></radialGradient></defs><ellipse cx="${num(g.cx, 0, 4000, w / 2)}" cy="${num(g.cy, 0, 4000, h / 2)}" rx="${num(g.rx, 1, 4000, w / 2)}" ry="${num(g.ry, 1, 4000, h / 2)}" fill="url(#g)"/></svg>`);

  function specOf(spec, design) {
    const P = design === 'maison' && MAISON_PRESETS ? MAISON_PRESETS : PRESETS;
    const base = typeof spec === 'string' ? P[spec] : spec && typeof spec === 'object' ? (spec.preset && P[spec.preset] ? { ...P[spec.preset], ...spec } : spec) : null;
    if (!base || typeof base.image !== 'string' || !IMG.test(base.image)) return null;
    return base;
  }
  function vars(b, o) {
    const p = o.compact && b.compact ? { ...b, ...b.compact } : b;
    return { '--idb-op': num(p.opacity, 0, 1, 0.6), '--idb-br': num(p.brightness, 0, 2, 0.9), '--idb-pos': POS.test(p.position || '') ? p.position : 'right center',
      '--idb-size': POS.test(p.size || '') ? p.size : 'auto 100%', '--idb-gc': COLOR.test(String(o.color || '').trim()) ? String(o.color).trim() : b.glow && COLOR.test(b.glow.color || '') ? b.glow.color : '#ffc36b',
      '--idb-gl': num(o.level, 0.15, 1, 1).toFixed(2) };
  }
  function render(spec, opts = {}) {
    const b = specOf(spec, opts.design);
    if (!b) return null;
    const el = document.createElement('div');
    el.className = 'idb';
    el.setAttribute('aria-hidden', 'true');
    el.dataset.fade = b.fade === 'none' ? 'none' : 'soft';
    if (b.animate === 'glow' || b.animate === 'breath') el.dataset.animate = b.animate;
    if (opts.compact) el.dataset.compact = '';
    const px = sizeOf(b.px);
    const img = document.createElement('i'); img.className = 'idb__img';
    img.style.backgroundImage = `url("${b.image}")`;
    if (px && (el.dataset.fade === 'soft' || opts.compact)) { const m = soft(px); img.style.webkitMaskImage = m; img.style.maskImage = m; }
    el.append(img);
    if (b.glow && px) { const g = document.createElement('i'); g.className = 'idb__glow'; const m = glowMask(px, b.glow); g.style.webkitMaskImage = m; g.style.maskImage = m; el.append(g); }
    el.__spec = b;
    update(el, opts);
    return el;
  }
  function update(el, opts = {}) {
    if (!el || !el.__spec) return;
    Object.entries(vars(el.__spec, { ...opts, compact: opts.compact ?? el.hasAttribute('data-compact') })).forEach(([k, v]) => el.style.setProperty(k, String(v)));
    el.dataset.state = ['on', 'off', 'na'].includes(opts.state) ? opts.state : 'neutral';
  }
  global.IniqDeviceBg = Object.freeze({ render, update, PRESETS });
})(window);
