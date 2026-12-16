/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   IniqLook — ONE appearance description for a LAYOUT SURFACE (the sidebar, a sidebar panel; any later area that wants it).
   Built on the shared paint of Widget Studio (IniqPaint: multi-stop gradients, shadows) and the theme's named font stacks
   (MaisonTheme.FONTS); nothing here is specific to the sidebar.

   LOOK (every key optional; absent = the theme's):
     bg          'theme' | 'solid' | 'linear' | 'radial' | 'image' | 'transparent' | 'glass'
     color       solid fill / glass tint (a theme token name or #rrggbb)
     stops       [{ color, at (0–100 %), opacity (%) }] — linear / radial gradient (2–12 stops); angle 0–360; cx, cy 0–100 (radial centre)
     opacity     0–100 — how opaque the painted background is (solid, gradient, glass tint, theme)
     image       an asset reference (built-in assets/…, a widget package asset, an uploaded api/asset.php?id=…)
     fit         'cover' | 'contain' | 'stretch' · pos 'center' | 'top' | 'bottom' | 'left' | 'right'
     imageOpacity 0–100 · imageBlur 0–24 px · overlay colour + overlayAlpha 0–90 · overlayFade 'even' | 'top' | 'bottom' (a gradient overlay)
     blur        0–40 px — backdrop blur (what is BEHIND the surface: glass) · saturate 50–200 % · sheen 0–100 (soft light from the top edge)
     borderWidth 0–8 px · borderColor · borderAlpha 0–100 · borderStyle 'solid' | 'dashed' | 'dotted' | 'double'
     radius      0–48 px · corners { tl, tr, br, bl } 0–48 px (each overrides radius)
     shadows     [{ x, y, blur, spread, color, opacity, inset }] (≤ 6; inset = an inner shadow) · glow 0–100 + glowColor
     font        a MaisonTheme font name · fontScale 80–130 % · fontWeight 300–800
     text, muted, icon, accent   colours of the surface's OWN text (titles, navigation, headings); textWidgets: true also hands them to
                 the widgets inside (their theme tokens) — off by default, so a Studio design keeps its own look unless asked.
   Values are allow-listed and bounded (clean); the CSS is written here (apply), never taken from the configuration.

   IniqLook.clean(look) → a clean copy (or null when empty)          IniqLook.merge(base, over) → over's keys on top of base
   IniqLook.apply(el, look, { theme: 'var(--nav-bg)' }) → paints el (class iq-look + its layers); apply(el, null) removes it
   IniqLook.fields(key, { group, sections }) → MaisonForm fields editing the LOOK at config path `key`
   IniqLook.BG · FITS · POSITIONS · FONTS()
   ========================================================================== */
(function (global) {
  'use strict';
  // an asset path is relative to the page; an edition served from elsewhere (the Home Assistant cards) sets IniqAssetBase. Unset: unchanged
  const asset = (p) => (global.IniqAssetBase && typeof p === 'string' && /^(assets|widgets)\//.test(p) ? global.IniqAssetBase + p : p);
  const HEX = /^#[0-9a-fA-F]{6}$/;
  const IMAGE = /^(?!.*\.\.)((assets|widgets\/(default|custom))\/[A-Za-z0-9._\/-]+\.(svg|png|jpe?g|webp|gif)|api\/asset\.php\?id=[0-9a-f]{32})$/;
  const BG = ['theme', 'solid', 'linear', 'radial', 'image', 'transparent', 'glass'];
  const BG_LABEL = { theme: 'Theme', solid: 'Solid colour', linear: 'Linear gradient', radial: 'Radial gradient', image: 'Image', transparent: 'Transparent', glass: 'Glass' };
  const FITS = ['cover', 'contain', 'stretch'];
  const POSITIONS = { center: 'center', top: 'center top', bottom: 'center bottom', left: 'left center', right: 'right center' };
  const BORDERS = ['solid', 'dashed', 'dotted', 'double'];
  const FADES = ['even', 'top', 'bottom'];
  const COLOURS = () => (global.IniqElements && global.IniqElements.COLOURS) || ['accent', 'text-primary', 'text-secondary', 'surface-primary', 'surface-secondary', 'page-bg'];
  const FONTS = () => (global.MaisonTheme && global.MaisonTheme.FONTS) || { default: { label: 'Theme', stack: null } };
  const Paint = () => global.IniqPaint;
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const isColour = (v) => typeof v === 'string' && (HEX.test(v) || COLOURS().includes(v) || ['nav-bg', 'page-bg', 'surface-primary-top', 'border-subtle', 'surface-interactive', 'nav-active-bg'].includes(v));
  const css = (v, fb) => (typeof v === 'string' ? (HEX.test(v) ? v : isColour(v) ? `var(--${v})` : fb) : fb);
  const mix = (c, pct) => (pct >= 100 ? c : pct <= 0 ? 'transparent' : `color-mix(in srgb, ${c} ${Math.round(pct)}%, transparent)`);
  const RANGES = { opacity: [0, 100], angle: [0, 360], cx: [0, 100], cy: [0, 100], imageOpacity: [0, 100], imageBlur: [0, 24], overlayAlpha: [0, 90], blur: [0, 40], saturate: [50, 200],
    sheen: [0, 100], borderWidth: [0, 8], borderAlpha: [0, 100], radius: [0, 48], glow: [0, 100], fontScale: [80, 130], fontWeight: [300, 800] };
  const COLOUR_KEYS = ['color', 'overlay', 'borderColor', 'glowColor', 'text', 'muted', 'icon', 'accent'];

  /** an allow-listed, bounded copy of a LOOK (null: nothing set) */
  function clean(look) {
    if (!isObj(look)) return null;
    const o = {};
    if (BG.includes(look.bg)) o.bg = look.bg;
    Object.entries(RANGES).forEach(([k, [lo, hi]]) => { if (num(look[k])) o[k] = Math.max(lo, Math.min(hi, Math.round(look[k]))); });
    COLOUR_KEYS.forEach((k) => { if (isColour(look[k])) o[k] = look[k]; });
    if (Array.isArray(look.stops)) {
      const st = look.stops.filter(isObj).slice(0, 12).map((s) => ({ ...(isColour(s.color) ? { color: s.color } : {}), ...(num(s.at) ? { at: Math.max(0, Math.min(100, Math.round(s.at))) } : {}),
        ...(num(s.opacity) ? { opacity: Math.max(0, Math.min(100, Math.round(s.opacity))) } : {}) })).filter((s) => s.color);
      if (st.length) o.stops = st;
    }
    if (typeof look.image === 'string' && IMAGE.test(look.image)) o.image = look.image;
    if (FITS.includes(look.fit)) o.fit = look.fit;
    if (POSITIONS[look.pos]) o.pos = look.pos;
    if (FADES.includes(look.overlayFade)) o.overlayFade = look.overlayFade;
    if (BORDERS.includes(look.borderStyle)) o.borderStyle = look.borderStyle;
    if (isObj(look.corners)) {
      const c = {};
      ['tl', 'tr', 'br', 'bl'].forEach((k) => { if (num(look.corners[k])) c[k] = Math.max(0, Math.min(48, Math.round(look.corners[k]))); });
      if (Object.keys(c).length) o.corners = c;
    }
    if (Array.isArray(look.shadows)) {
      const sh = look.shadows.filter(isObj).slice(0, 6).map((s) => {
        const x = {};
        [['x', -100, 100], ['y', -100, 100], ['blur', 0, 200], ['spread', -60, 60], ['opacity', 0, 100]].forEach(([k, lo, hi]) => { if (num(s[k])) x[k] = Math.max(lo, Math.min(hi, s[k])); });
        if (isColour(s.color)) x.color = s.color;
        if (s.inset === true) x.inset = true;
        return x;
      });
      if (sh.length) o.shadows = sh;
    }
    if (typeof look.font === 'string' && FONTS()[look.font]) o.font = look.font;
    if (look.textWidgets === true) o.textWidgets = true;
    if (look.glassEdge === true) o.glassEdge = true;
    return Object.keys(o).length ? o : null;
  }
  /** `over` on top of `base` (both LOOKs; the result cleaned) — a panel that overrides some properties of the sidebar */
  const merge = (base, over) => clean({ ...(base || {}), ...(over || {}) });

  /** the painted background of a look (CSS) — '' for none */
  function paint(L, theme) {
    const P = Paint();
    if (L.bg === 'transparent' || L.bg === 'image') return '';
    if (L.bg === 'solid') return css(L.color, 'var(--surface-primary)');
    if (L.bg === 'glass') return css(L.color, 'var(--surface-primary)');
    if ((L.bg === 'linear' || L.bg === 'radial') && P) {
      const stops = L.stops && L.stops.length >= 2 ? L.stops : [{ color: 'surface-primary' }, { color: 'page-bg' }];
      return P.fill({ type: L.bg, angle: num(L.angle) ? L.angle : 180, cx: L.cx, cy: L.cy, stops });
    }
    return theme || 'var(--nav-bg)';
  }
  const layer = (el, cls) => { let n = el.querySelector(`:scope > .${cls}`); if (!n) { n = document.createElement('span'); n.className = `iq-look__l ${cls}`; n.setAttribute('aria-hidden', 'true'); el.prepend(n); } return n; };
  const VARS = ['--lk-radius', '--lk-shadow', '--lk-border', '--lk-text', '--lk-muted', '--lk-icon', '--lk-accent', '--lk-font', '--lk-fscale', '--lk-fweight', '--lk-fallback-a'];

  /** paint `el` with a LOOK. opts.theme: what "Theme" means for this surface (CSS, e.g. 'var(--nav-bg)'); opts.none: the look is only
      a partial override with no background of its own (bg absent → no background layers). apply(el, null) removes everything. */
  function apply(el, look, opts = {}) {
    if (!el) return;
    const L = clean(look);
    const drop = () => { el.classList.remove('iq-look', 'iq-look--glass', 'iq-look--edge', 'iq-look--text'); el.querySelectorAll(':scope > .iq-look__l').forEach((n) => n.remove()); VARS.forEach((v) => el.style.removeProperty(v)); };
    if (!L && opts.none) { drop(); return; }
    const C = L || {};
    el.classList.add('iq-look');
    const bgType = C.bg || (opts.none ? null : 'theme');
    // layers, back to front: glass (backdrop blur) · paint (colour / gradient, opacity) · image · overlay · sheen
    ['iq-look__sheen', 'iq-look__ov', 'iq-look__img', 'iq-look__paint', 'iq-look__glass'].forEach((c) => layer(el, c));
    const g = el.querySelector(':scope > .iq-look__glass'), p = el.querySelector(':scope > .iq-look__paint'), im = el.querySelector(':scope > .iq-look__img'),
      ov = el.querySelector(':scope > .iq-look__ov'), sh = el.querySelector(':scope > .iq-look__sheen');
    const blur = num(C.blur) ? C.blur : bgType === 'glass' ? 18 : 0, sat = num(C.saturate) ? C.saturate : bgType === 'glass' ? 140 : 100;
    const bf = blur || sat !== 100 ? `blur(${blur}px) saturate(${sat}%)` : '';
    g.style.backdropFilter = bf; g.style.webkitBackdropFilter = bf;
    el.classList.toggle('iq-look--glass', !!bf);
    const paintCss = bgType ? paint({ ...C, bg: bgType }, opts.theme) : '';
    const a = num(C.opacity) ? C.opacity : bgType === 'glass' ? 38 : 100;
    p.style.background = paintCss || 'none';
    p.style.opacity = paintCss ? String(a / 100) : '0';
    // without backdrop blur support a glass surface stays readable: its tint is made (almost) opaque instead (look.css @supports)
    el.style.setProperty('--lk-fallback-a', String(paintCss ? Math.max(a, 88) / 100 : 0));
    if (bgType === 'image' && C.image) {
      const url = new URL(asset(C.image), document.baseURI).href;
      im.style.backgroundImage = `url("${url}")`;
      im.style.backgroundSize = C.fit === 'contain' ? 'contain' : C.fit === 'stretch' ? '100% 100%' : 'cover';
      im.style.backgroundPosition = POSITIONS[C.pos] || 'center';
      im.style.opacity = String((num(C.imageOpacity) ? C.imageOpacity : 100) / 100);
      im.style.filter = C.imageBlur ? `blur(${C.imageBlur}px)` : '';
      im.style.inset = C.imageBlur ? `-${C.imageBlur * 2}px` : '';
      im.hidden = false;
    } else { im.hidden = true; im.style.backgroundImage = ''; }
    const oa = num(C.overlayAlpha) ? C.overlayAlpha : bgType === 'image' ? 30 : 0;
    if (oa > 0 && (bgType === 'image' || C.overlay)) {
      const c = css(C.overlay, '#05080e'), full = mix(c, oa), soft = mix(c, oa * 0.15);
      ov.style.background = C.overlayFade === 'bottom' ? `linear-gradient(180deg, ${soft}, ${full})` : C.overlayFade === 'top' ? `linear-gradient(0deg, ${soft}, ${full})` : full;
      ov.hidden = false;
    } else { ov.hidden = true; ov.style.background = ''; }
    const sheen = num(C.sheen) ? C.sheen : bgType === 'glass' ? 30 : 0;
    sh.hidden = !sheen;
    sh.style.opacity = String(sheen / 100);
    el.classList.toggle('iq-look--edge', C.glassEdge === true || (bgType === 'glass' && C.glassEdge !== false && !num(C.borderWidth)));
    // shape and edges (on the element itself)
    const r = num(C.radius) ? C.radius : null, k = C.corners || {};
    const corner = (x) => (num(k[x]) ? `${k[x]}px` : r !== null ? `${r}px` : 'var(--lk-r0, 0px)');
    if (r !== null || Object.keys(k).length) el.style.setProperty('--lk-radius', ['tl', 'tr', 'br', 'bl'].map(corner).join(' ')); else el.style.removeProperty('--lk-radius');
    const bw = num(C.borderWidth) ? C.borderWidth : 0;
    if (bw) el.style.setProperty('--lk-border', `${bw}px ${C.borderStyle || 'solid'} ${mix(css(C.borderColor, 'var(--border-primary)'), num(C.borderAlpha) ? C.borderAlpha : 100)}`);
    else el.style.removeProperty('--lk-border');
    const parts = [];
    if (C.shadows && Paint()) parts.push(Paint().shadows(C.shadows));
    if (C.glow) { const gc = css(C.glowColor, 'var(--accent)'); parts.push(`0 0 ${Math.round(8 + C.glow * 0.4)}px ${Math.round(C.glow * 0.08)}px ${mix(gc, 18 + C.glow * 0.5)}`); }
    if (parts.length) el.style.setProperty('--lk-shadow', parts.filter(Boolean).join(', ')); else el.style.removeProperty('--lk-shadow');
    // typography and the surface's own text colours
    const set = (v, val) => { if (val) el.style.setProperty(v, val); else el.style.removeProperty(v); };
    set('--lk-text', C.text ? css(C.text) : '');
    set('--lk-muted', C.muted ? css(C.muted) : '');
    set('--lk-icon', C.icon ? css(C.icon) : '');
    set('--lk-accent', C.accent ? css(C.accent) : '');
    set('--lk-font', C.font && FONTS()[C.font] && FONTS()[C.font].stack ? FONTS()[C.font].stack : '');
    set('--lk-fscale', num(C.fontScale) && C.fontScale !== 100 ? String(C.fontScale / 100) : '');
    set('--lk-fweight', num(C.fontWeight) ? String(C.fontWeight) : '');
    el.classList.toggle('iq-look--text', C.textWidgets === true);
  }

  /* ---------------------------------------------------------------- the editor: MaisonForm fields for a LOOK at path `key` */
  const get = (c, key) => key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), c) || {};
  function fields(key, { group = 'appearance', sections = true, inherit = false } = {}) {
    const L = (c) => get(c, key), bg = (c) => L(c).bg || (inherit ? '' : 'theme');
    const is = (...t) => (c) => t.includes(bg(c));
    const painted = (c) => ['solid', 'linear', 'radial', 'glass', 'theme'].includes(bg(c));
    const P = Paint();
    const sec = (s) => (sections ? s : undefined);
    const col = (k, label, extra = {}) => ({ key: `${key}.${k}`, type: 'color', label, group, options: COLOURS(), custom: true, ...extra });
    const rng = (k, label, min, max, unit, d, extra = {}) => ({ key: `${key}.${k}`, type: 'range', label, group, min, max, step: 1, unit, get: (c) => (num(L(c)[k]) ? L(c)[k] : d), ...extra });
    const out = [
      { key: `${key}.bg`, type: 'select', label: 'Background', group, section: sec('Background'), 'data-k': 'look-bg',
        options: [...(inherit ? [{ value: '', label: 'Same as the sidebar' }] : []), ...BG.map((b) => ({ value: b, label: BG_LABEL[b] }))],
        get: (c) => L(c).bg || (inherit ? '' : 'theme'), set: (c, v) => setKey(c, key, 'bg', v || undefined) },
      col('color', 'Colour', { section: sec('Background'), when: is('solid', 'glass'), help: 'Glass: the tint of the glass.' }),
      { ...(P ? P.listField(`${key}.stops`, 'Colour stops', group, 'stops') : { key: `${key}.stops`, type: 'list', label: 'Colour stops', group }), section: sec('Background'), when: is('linear', 'radial') },
      rng('angle', 'Direction (angle)', 0, 360, '°', 180, { section: sec('Background'), when: is('linear') }),
      rng('cx', 'Centre — across', 0, 100, '%', 50, { section: sec('Background'), when: is('radial'), half: true }),
      rng('cy', 'Centre — down', 0, 100, '%', 50, { section: sec('Background'), when: is('radial'), half: true }),
      rng('opacity', 'Background opacity', 0, 100, '%', 100, { section: sec('Background'), when: painted, help: 'Lower = more of the dashboard shows through.' }),
      { key: `${key}.image`, type: 'image', label: 'Image', group, upload: true, picks: ['assets/img/photos/house-night.jpg', 'assets/img/scenes/living.jpg', 'assets/img/scenes/garden.jpg', 'assets/img/photos/fire.jpg'], section: sec('Background'), when: is('image') },
      { key: `${key}.fit`, type: 'select', label: 'Image size', group, half: true, section: sec('Background'), when: is('image'), options: [{ value: 'cover', label: 'Cover' }, { value: 'contain', label: 'Contain' }, { value: 'stretch', label: 'Stretch' }], get: (c) => L(c).fit || 'cover' },
      { key: `${key}.pos`, type: 'select', label: 'Image position', group, half: true, section: sec('Background'), when: is('image'), options: Object.keys(POSITIONS).map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })), get: (c) => L(c).pos || 'center' },
      rng('imageOpacity', 'Image opacity', 0, 100, '%', 100, { section: sec('Background'), when: is('image') }),
      rng('imageBlur', 'Image blur', 0, 24, 'px', 0, { section: sec('Background'), when: is('image') }),
      col('overlay', 'Overlay colour', { section: sec('Background'), when: is('image'), help: 'Keeps text readable on a photo.' }),
      rng('overlayAlpha', 'Overlay strength', 0, 90, '%', 30, { section: sec('Background'), when: is('image') }),
      { key: `${key}.overlayFade`, type: 'select', label: 'Overlay', group, section: sec('Background'), when: is('image'), options: [{ value: 'even', label: 'Even' }, { value: 'bottom', label: 'Gradient — darker at the bottom' }, { value: 'top', label: 'Gradient — darker at the top' }], get: (c) => L(c).overlayFade || 'even' },
      rng('blur', 'Backdrop blur', 0, 40, 'px', 0, { section: sec('Glass and transparency'), get: (c) => (num(L(c).blur) ? L(c).blur : bg(c) === 'glass' ? 18 : 0), help: 'Blurs the dashboard behind a translucent surface (glass).' }),
      rng('saturate', 'Backdrop saturation', 50, 200, '%', 100, { section: sec('Glass and transparency'), get: (c) => (num(L(c).saturate) ? L(c).saturate : bg(c) === 'glass' ? 140 : 100) }),
      rng('sheen', 'Light from above', 0, 100, '%', 0, { section: sec('Glass and transparency'), get: (c) => (num(L(c).sheen) ? L(c).sheen : bg(c) === 'glass' ? 30 : 0) }),
      { key: `${key}.glassEdge`, type: 'boolean', label: 'Light glass edge', group, section: sec('Glass and transparency'), get: (c) => L(c).glassEdge === true || (bg(c) === 'glass' && L(c).glassEdge !== false && !L(c).borderWidth), set: (c, v) => setKey(c, key, 'glassEdge', v ? true : bg(c) === 'glass' ? false : undefined) },
      rng('borderWidth', 'Border thickness', 0, 8, 'px', 0, { section: sec('Border and corners') }),
      col('borderColor', 'Border colour', { section: sec('Border and corners'), when: (c) => L(c).borderWidth > 0 }),
      rng('borderAlpha', 'Border opacity', 0, 100, '%', 100, { section: sec('Border and corners'), when: (c) => L(c).borderWidth > 0 }),
      { key: `${key}.borderStyle`, type: 'select', label: 'Border style', group, section: sec('Border and corners'), when: (c) => L(c).borderWidth > 0, options: BORDERS.map((b) => ({ value: b, label: b[0].toUpperCase() + b.slice(1) })), get: (c) => L(c).borderStyle || 'solid' },
      rng('radius', 'Corner radius', 0, 48, 'px', 0, { section: sec('Border and corners'), optional: true, auto: 'Theme' }),
      ...['tl', 'tr', 'bl', 'br'].map((x) => ({ key: `${key}.corners.${x}`, type: 'range', label: { tl: 'Top left', tr: 'Top right', bl: 'Bottom left', br: 'Bottom right' }[x], group, half: true, min: 0, max: 48, step: 1, unit: 'px', optional: true, auto: 'Same', section: sec('Border and corners') })),
      { ...(P ? P.listField(`${key}.shadows`, 'Shadows (outer and inner)', group, 'shadows', { inset: true }) : { key: `${key}.shadows`, type: 'list', label: 'Shadows', group }), section: sec('Shadow and glow') },
      rng('glow', 'Soft glow', 0, 100, '%', 0, { section: sec('Shadow and glow') }),
      col('glowColor', 'Glow colour', { section: sec('Shadow and glow'), when: (c) => L(c).glow > 0 }),
      { key: `${key}.font`, type: 'select', label: 'Font', group, section: sec('Typography'), options: [{ value: '', label: 'Theme' }, ...Object.entries(FONTS()).filter(([k]) => k !== 'default').map(([k, f]) => ({ value: k, label: f.label }))], get: (c) => L(c).font || '', set: (c, v) => setKey(c, key, 'font', v || undefined) },
      rng('fontScale', 'Font size', 80, 130, '%', 100, { section: sec('Typography'), half: true }),
      rng('fontWeight', 'Font weight', 300, 800, '', 600, { section: sec('Typography'), half: true, optional: true, auto: 'Theme' }),
      col('text', 'Text colour', { section: sec('Typography') }),
      col('muted', 'Secondary text colour', { section: sec('Typography') }),
      col('icon', 'Icon colour', { section: sec('Typography') }),
      { key: `${key}.textWidgets`, type: 'boolean', label: 'Also use these text colours inside widgets', group, section: sec('Typography'), help: 'Off: widgets and Studio designs keep their own colours.', get: (c) => L(c).textWidgets === true, set: (c, v) => setKey(c, key, 'textWidgets', v ? true : undefined) },
    ];
    return out;
  }
  function setKey(c, key, k, v) {
    const ks = key.split('.'); let o = c;
    ks.forEach((x) => { if (!o[x] || typeof o[x] !== 'object') o[x] = {}; o = o[x]; });      // arrays (panels.2.look) are walked, never replaced
    if (v === undefined) delete o[k]; else o[k] = v;
  }

  global.IniqLook = Object.freeze({ BG, BG_LABEL, FITS, POSITIONS, BORDERS, clean, merge, apply, paint, fields, isColour, cssColour: css, FONTS });
})(window);
