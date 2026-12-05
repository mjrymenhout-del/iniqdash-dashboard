/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   IniqStudioConvert — EDIT IN WIDGET STUDIO: a standard widget, as it is drawn on the dashboard, becomes a Widget Studio definition
   whose every visible part is its own editable element, on the SAME Home Assistant entities.

   It reads the widget's RENDERED box (never its code), so every standard widget — today's and future ones — converts the same way:
     surfaces (background colour / gradient / border / corners / shadow, overlays)  → Shape
     text                                                                          → Text (font size, weight, colour, alignment, case)
                                                                                      a text that shows an entity's value → bound to it
     icons (mdi)                                                                   → Icon
     pictures (img / background image)                                             → Image
     buttons acting on an entity                                                   → Button (on / off state + its press action)
     range inputs                                                                  → Slider (bound to the entity's number value)
     the dial                                                                      → Dial (bound to the value it sets)
     any other drawing (svg / canvas: charts, flows, drawn appliances)             → Image (a PNG of the drawing, uploaded as a User
                                                                                      Asset — editable position, size and corners)
   Colours that are the theme's tokens stay tokens (the copy follows Dark / Light); others become #rrggbb.
   Entity SOURCE GROUPS: one per entity the widget's configuration names (its family from the entity's domain), previewing that entity.
   Studio allows 40 elements: beyond that the least important parts (small surfaces, then drawings) are dropped and reported.

   IniqStudioConvert.fromWidget({ root (the [data-widget] element), config, name, category }) → Promise<{ definition, report }>
     report: { parts, bound: [names], drawings, dropped, failedDrawings }
   ========================================================================== */
(function (global) {
  'use strict';

  const BIND = () => global.IniqBinding, HA = () => global.IniqHA;
  const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;
  const MAX = 40;
  const hex8 = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const round = (v) => Math.round(v);
  const TOKENS = ['accent', 'accent-hot', 'accent-soft', 'text-primary', 'text-secondary', 'text-muted', 'surface-primary', 'surface-secondary', 'surface-tertiary',
    'control-well', 'page-bg', 'border-primary', 'success', 'warning', 'danger', 'info', 'neutral', 'cool', 'purple', 'light-warm'];

  /* ---------------------------------------------------------------- colours */
  function parseRgb(s) {
    const c4 = /color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)(?:\s*\/\s*([\d.e-]+%?))?\s*\)/.exec(String(s || ''));
    if (c4) { const a = c4[4] === undefined ? 1 : c4[4].endsWith('%') ? parseFloat(c4[4]) / 100 : parseFloat(c4[4]); return { r: round(+c4[1] * 255), g: round(+c4[2] * 255), b: round(+c4[3] * 255), a: Number.isFinite(a) ? a : 1 }; }
    const m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/.exec(String(s || ''));
    if (!m) return null;
    let a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    if (!Number.isFinite(a)) a = 1;
    return { r: round(+m[1]), g: round(+m[2]), b: round(+m[3]), a };
  }
  const hexOf = (c) => `#${[c.r, c.g, c.b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
  /** the theme's token colours as the widget sees them (its own scope: a design collection may redefine them) */
  function tokenMap(root) {
    const probe = document.createElement('span'); probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
    root.append(probe);
    const map = new Map();
    TOKENS.forEach((t) => { probe.style.color = ''; probe.style.color = `var(--${t})`; const c = parseRgb(getComputedStyle(probe).color); if (c && c.a > 0.98) { const k = hexOf(c); if (!map.has(k)) map.set(k, t); } });
    probe.remove();
    return map;
  }
  /** { colour: token | '#rrggbb', alpha } or null (transparent) */
  function colourOf(s, tokens) {
    const c = parseRgb(s); if (!c || c.a < 0.02) return null;
    const hx = hexOf(c);
    return { colour: (c.a > 0.98 && tokens.get(hx)) || hx, alpha: c.a };
  }

  /* ---------------------------------------------------------------- entities → source groups */
  function entitiesOf(config) {
    const out = [], seen = new Set();
    const walk = (v, depth) => {
      if (depth > 6 || v === null || v === undefined) return;
      if (typeof v === 'string') { if (ENTITY.test(v) && !seen.has(v)) { seen.add(v); out.push(v); } return; }
      if (Array.isArray(v)) { v.forEach((x) => walk(x, depth + 1)); return; }
      if (typeof v === 'object') Object.keys(v).forEach((k) => walk(v[k], depth + 1));
    };
    if (config && typeof config.entity === 'string') walk(config.entity, 0);
    walk(config, 0);
    return out;
  }
  function familyFor(entity) {
    const dom = entity.split('.')[0];
    const f = (BIND() ? BIND().FAMILIES : []).find((x) => x.domains.includes(dom));
    return f || null;
  }
  const clip = (s, n) => { const t = String(s || '').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
  function friendly(entity) { const e = HA() && HA().get ? HA().get(entity) : null; return clip((e && (e.name || (e.attrs && e.attrs.friendly_name))) || entity.split('.')[1].replace(/_/g, ' '), 40); }

  /* ---------------------------------------------------------------- text ↔ value matching */
  const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, '').replace(/,/g, '.');
  const firstNum = (s) => { const m = /-?\d+(?:[.,]\d+)?/.exec(String(s || '')); return m ? { n: parseFloat(m[0].replace(',', '.')), raw: m[0], dec: (m[0].split(/[.,]/)[1] || '').length } : null; };
  /** the value a text shows: { slot, value (family value), unitShown, decimals } or null */
  function matchText(text, slots) {
    const t = norm(text); if (!t || t.length > 24) return null;
    const num = firstNum(text);
    for (const s of slots) {
      for (const v of s.family.values) {
        if (v.kind === 'series' || v.id === 'changed') continue;
        const pv = BIND().previewValue(s.family.id, { read: v.read.read, attribute: v.read.attribute }, s.entity);
        if (pv.status !== 'ready') continue;
        // the formatted state (e.g. "Heat", "On", "Playing") or the full value text
        const st = v.read.read === 'state' && HA().format && HA().format.state ? HA().format.state(HA().get(s.entity)) : null;
        if ((st && st.text && norm(st.text) === t) || norm(pv.text) === t) return { slot: s, value: v, unitShown: !!pv.unit && t.includes(norm(pv.unit)), decimals: num ? num.dec : 0 };
        // a number with at most its unit around it (never a lone 0 / 1, which every widget shows somewhere)
        const pvn = typeof pv.value === 'number' ? pv.value : typeof pv.value === 'string' && pv.value.trim() !== '' && Number.isFinite(Number(pv.value)) ? Number(pv.value) : null;
        if (num && pvn !== null) {
          const rest = t.replace(norm(num.raw), '').replace(norm(pv.unit || ''), '').replace(/[°%]/g, '');
          const close = Math.abs(Number(pvn.toFixed(num.dec)) - num.n) < 1e-6 || (num.dec === 0 && Math.abs(num.n) >= 10 && Math.abs(pvn - num.n) <= 1);
          if (close && rest.length <= 1 && !(Math.abs(num.n) <= 1 && !pv.unit)) return { slot: s, value: v, unitShown: !!pv.unit && t.includes(norm(pv.unit)), decimals: num.dec };
        }
      }
    }
    return null;
  }

  /* ---------------------------------------------------------------- CSS gradients → an SVG of the same gradient (stops, transparency,
     direction, ellipse) — rasterized like a drawing. Several layers (comma-separated) are drawn bottom-up. */
  function splitTop(str) { const out = []; let d = 0, cur = ''; for (const ch of str) { if (ch === '(') d += 1; if (ch === ')') d -= 1; if (ch === ',' && d === 0) { out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; }
  function gradientSvg(bgi, w, h) {
    const layers = splitTop(String(bgi || '')).filter((l) => /^(repeating-)?(linear|radial)-gradient\(/.test(l));
    if (!layers.length) return null;
    let defs = '', rects = '';
    layers.reverse().forEach((l, i) => {
      const m = /^(?:repeating-)?(linear|radial)-gradient\((.*)\)$/.exec(l); if (!m) return;
      const args = splitTop(m[2]); let head = args[0];
      const isColour = (a) => /^(rgba?|color|#|transparent)/.test(a.trim());
      const stopsRaw = isColour(head) ? args : args.slice(1); if (isColour(head)) head = '';
      const stops = stopsRaw.map((a, k) => { const c = parseRgb(a) || { r: 0, g: 0, b: 0, a: 0 }; const pm = /\)\s*([\d.]+)%\s*$/.exec(a) || /\s([\d.]+)%\s*$/.exec(a); return { c, at: pm ? parseFloat(pm[1]) / 100 : null, k }; });
      stops.forEach((st, k) => { if (st.at === null) st.at = stops.length === 1 ? 0 : k / (stops.length - 1); });
      const stopXml = stops.map((st) => `<stop offset="${Math.max(0, Math.min(1, st.at)).toFixed(4)}" stop-color="rgb(${st.c.r},${st.c.g},${st.c.b})" stop-opacity="${st.c.a.toFixed(3)}"/>`).join('');
      const id = `g${i}`;
      if (m[1] === 'linear') {
        let ang = 180; const dm = /(-?[\d.]+)deg/.exec(head);
        if (dm) ang = parseFloat(dm[1]); else if (/to\s/.test(head)) ang = { 'to top': 0, 'to right': 90, 'to bottom': 180, 'to left': 270, 'to top right': 45, 'to right top': 45, 'to bottom right': 135, 'to right bottom': 135, 'to bottom left': 225, 'to left bottom': 225, 'to top left': 315, 'to left top': 315 }[head.trim()] ?? 180;
        const rad = (ang * Math.PI) / 180, dx = Math.sin(rad) * w, dy = -Math.cos(rad) * h;
        const len = Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad)), n = Math.hypot(dx, dy) || 1, ux = (dx / n) * len / 2, uy = (dy / n) * len / 2;
        defs += `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${(w / 2 - ux).toFixed(2)}" y1="${(h / 2 - uy).toFixed(2)}" x2="${(w / 2 + ux).toFixed(2)}" y2="${(h / 2 + uy).toFixed(2)}">${stopXml}</linearGradient>`;
      } else {
        const at = /at\s+(-?[\d.]+)%\s+(-?[\d.]+)%/.exec(head), cx = at ? parseFloat(at[1]) / 100 : 0.5, cy = at ? parseFloat(at[2]) / 100 : 0.5;
        const sz = /^\s*([\d.]+)%\s+([\d.]+)%/.exec(head), px = /^\s*([\d.]+)px(?:\s+([\d.]+)px)?/.exec(head);
        let rx, ry;
        if (sz) { rx = (parseFloat(sz[1]) / 100) * w; ry = (parseFloat(sz[2]) / 100) * h; }
        else if (px) { rx = parseFloat(px[1]); ry = px[2] ? parseFloat(px[2]) : rx; }
        else if (/closest-side/.test(head)) { rx = Math.min(cx, 1 - cx) * w; ry = Math.min(cy, 1 - cy) * h; if (/circle/.test(head)) rx = ry = Math.min(rx, ry); }
        else { rx = Math.max(cx, 1 - cx) * w * Math.SQRT2; ry = Math.max(cy, 1 - cy) * h * Math.SQRT2; if (/circle/.test(head)) rx = ry = Math.hypot(Math.max(cx, 1 - cx) * w, Math.max(cy, 1 - cy) * h); }
        const X = cx * w, Y = cy * h;
        defs += `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${X.toFixed(2)}" cy="${Y.toFixed(2)}" r="${Math.max(1, rx).toFixed(2)}" gradientTransform="translate(${X.toFixed(2)} ${Y.toFixed(2)}) scale(1 ${(Math.max(1, ry) / Math.max(1, rx)).toFixed(4)}) translate(${(-X).toFixed(2)} ${(-Y).toFixed(2)})">${stopXml}</radialGradient>`;
      }
      rects += `<rect width="${w}" height="${h}" fill="url(#${id})"/>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${rects}</svg>`;
  }

  /* ---------------------------------------------------------------- drawings → PNG User Assets */
  const STYLE_PROPS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'opacity', 'stop-color', 'stop-opacity',
    'font-size', 'font-weight', 'font-family', 'text-anchor', 'dominant-baseline', 'visibility', 'display', 'filter'];
  async function rasterize(el, w, h) {
    let blob = null;
    const scale = 2, cv = document.createElement('canvas'); cv.width = Math.max(1, round(w * scale)); cv.height = Math.max(1, round(h * scale));
    const ctx = cv.getContext('2d');
    if (typeof el === 'string' || el.tagName.toLowerCase() !== 'canvas') {
      const xml = typeof el === 'string' ? el : null;
      let text = xml;
      if (!text) {
        const clone = el.cloneNode(true), src = [el, ...el.querySelectorAll('*')], dst = [clone, ...clone.querySelectorAll('*')];
        src.forEach((s, i) => { const cs = getComputedStyle(s), d = dst[i]; if (!d || !d.style) return; STYLE_PROPS.forEach((p) => { const v = cs.getPropertyValue(p); if (v) d.style.setProperty(p, v); }); });
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); clone.setAttribute('width', String(w)); clone.setAttribute('height', String(h));
        clone.style.color = getComputedStyle(el).color;
        text = new XMLSerializer().serializeToString(clone);
      }
      const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
      try {
        const img = new Image(); img.decoding = 'async';
        await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
      } finally { URL.revokeObjectURL(url); }
    } else ctx.drawImage(el, 0, 0, cv.width, cv.height);
    blob = await new Promise((ok) => cv.toBlob(ok, 'image/png'));
    if (!blob || !global.MaisonForm || !global.MaisonForm.uploadImage) return null;
    const r = await global.MaisonForm.uploadImage(new File([blob], 'drawing.png', { type: 'image/png' }), 'studio');
    return r && r.ok ? r.ref : null;
  }

  /* ---------------------------------------------------------------- the walk */
  const SAFE = () => (global.IniqArtwork && global.IniqArtwork.SAFE) || /^assets\//;
  function relSrc(u) {
    if (!u) return null;
    let s = String(u);
    try { const a = new URL(s, location.href); if (a.origin === location.origin) { s = a.pathname.replace(/^\/+/, '') + a.search; const base = location.pathname.replace(/[^/]*$/, '').replace(/^\/+/, ''); if (base && s.startsWith(base)) s = s.slice(base.length); } } catch (e) { return null; }
    return SAFE().test(s) ? s : null;
  }
  function radiusOf(cs, w, h) {
    const r = cs.borderTopLeftRadius || '0px';
    const px = r.endsWith('%') ? (parseFloat(r) / 100) * Math.min(w, h) : parseFloat(r) || 0;
    return Math.min(round(px), round(Math.min(w, h) / 2));
  }
  function gradientOf(bgi, tokens) {
    const m = /^(linear|radial)-gradient\((.*)\)$/.exec(String(bgi || '').trim());
    if (!m) return null;
    const cols = [...m[2].matchAll(/rgba?\([^)]*\)/g)].map((x) => colourOf(x[0], tokens) || { colour: '#000000', alpha: 0 });
    if (cols.length < 2) return null;
    const ang = /(-?[\d.]+)deg/.exec(m[2]);
    return { mode: m[1], a: cols[0], b: cols[cols.length - 1], angle: ang ? round(parseFloat(ang[1])) : 180 };
  }
  const isIcon = (el) => el.dataset && el.dataset.mdi && el.querySelector('svg');
  const isDial = (el) => el.querySelector(':scope > svg.iqdl__svg') !== null;
  const BLOCKY = /^(block|flex|grid|inline-flex|inline-grid|table|list-item|inline-block)$/;
  /** a text LEAF: its whole text is one run (no surfaces, icons, images or blocks inside) */
  function textLeaf(el) {
    if (!el.textContent.trim()) return false;
    for (const d of el.querySelectorAll('*')) {
      const cs = getComputedStyle(d);
      if (d.tagName.toLowerCase() === 'svg' || d.tagName.toLowerCase() === 'img' || (d.dataset && d.dataset.mdi) || BLOCKY.test(cs.display) && d.textContent.trim() !== el.textContent.trim()) return false;
    }
    return true;
  }

  async function fromWidget({ root, config = {}, name = 'Widget', category = 'controls' } = {}) {
    const R = root.getBoundingClientRect(), W = Math.max(40, Math.min(2000, round(R.width))), H = Math.max(40, Math.min(2000, round(R.height)));
    const tokens = tokenMap(root);
    const report = { parts: 0, bound: [], drawings: 0, dropped: 0, failedDrawings: 0, effects: 0 };

    // SOURCE GROUPS: the entities the configuration names
    const slots = [];
    entitiesOf(config).forEach((e) => { const f = familyFor(e); if (f && slots.length < 24) slots.push({ id: `s${hex8()}`, entity: e, family: f, label: friendly(e) }); });
    const labels = new Set(); slots.forEach((s) => { let l = s.label, i = 2; while (labels.has(l.toLowerCase())) l = clip(`${s.label} ${i++}`, 40); s.label = l; labels.add(l.toLowerCase()); });
    const properties = [], propKey = new Map();
    const propFor = (slot, v) => {
      const k = `${slot.id}|${v.id}`; if (propKey.has(k)) return propKey.get(k);
      let nm = clip(`${slot.label} ${v.label.replace(/\s*\(.*\)$/, '')}`, 40), i = 2; const names = new Set(properties.map((p) => p.name.toLowerCase()));
      while (names.has(nm.toLowerCase())) nm = clip(`${slot.label} ${v.label} ${i++}`, 40);
      const p = { id: `p${hex8()}`, name: nm, group: slot.id, read: v.read.read, ...(v.read.read !== 'state' ? { attribute: v.read.attribute } : {}) };
      properties.push(p); propKey.set(k, p.id); return p.id;
    };
    const slotOf = (entity) => slots.find((s) => s.entity === entity) || null;

    const parts = [];               // { type, x, y, w, h, config, data, binding?, prio, el? (drawing) }
    const box = (r) => {
      const x0 = Math.max(0, r.left - R.left), y0 = Math.max(0, r.top - R.top), x1 = Math.min(W, r.right - R.left), y1 = Math.min(H, r.bottom - R.top);
      return x1 - x0 < 1 || y1 - y0 < 1 ? null : { x: round(x0), y: round(y0), w: Math.max(1, round(x1 - x0)), h: Math.max(1, round(y1 - y0)) };
    };
    const plain = (cs) => ({ backgroundColor: cs.backgroundColor, backgroundImage: cs.backgroundImage, borderTopWidth: cs.borderTopWidth, borderTopStyle: cs.borderTopStyle, borderTopColor: cs.borderTopColor,
      borderTopLeftRadius: cs.borderTopLeftRadius, boxShadow: cs.boxShadow, backdropFilter: cs.backdropFilter, webkitBackdropFilter: cs.webkitBackdropFilter, maskImage: 'none', webkitMaskImage: 'none', clipPath: 'none', mixBlendMode: 'normal' });
    const surface = (el, cs, b, op, pseudo) => {
      // a MASKED or CLIPPED layer (a light beam, a shaped glow) is an effect a plain shape cannot draw: left out, reported
      const maskedBy = (n) => { for (let e = n; e && e !== root.parentElement; e = e.parentElement) { const c = e === n ? cs : getComputedStyle(e), m = c.maskImage || c.webkitMaskImage || 'none';
        if ((m && m !== 'none') || (c.clipPath && c.clipPath !== 'none') || (c.mixBlendMode && c.mixBlendMode !== 'normal')) return true; } return false; };
      if (maskedBy(el)) { if (colourOf(cs.backgroundColor, tokens) || cs.backgroundImage !== 'none') report.effects += 1; return; }
      const bg = colourOf(cs.backgroundColor, tokens), gr = gradientOf(cs.backgroundImage, tokens);
      const bw = parseFloat(cs.borderTopWidth) || 0, bc = bw > 0 && cs.borderTopStyle !== 'none' ? colourOf(cs.borderTopColor, tokens) : null;
      const nLayers = splitTop(String(cs.backgroundImage || '')).filter((l) => /gradient\(/.test(l)).length, nStops = gr ? (String(cs.backgroundImage).match(/rgba?\(|color\(/g) || []).length : 0;
      const exact = nLayers > 1 || (gr && (Math.min(gr.a.alpha, gr.b.alpha) < 0.98 || nStops > 2 || gr.mode === 'radial'));
      if (exact) {
        const svg = gradientSvg(cs.backgroundImage, b.w, b.h);
        if (bg || bc) surface(el, { ...plain(cs), backgroundImage: 'none' }, b, op, pseudo);
        if (svg) parts.push({ type: 'image', ...b, config: { fit: 'cover', radius: radiusOf(cs, b.w, b.h), ...(op < 0.99 ? { opacity: round(op * 100) } : {}) }, data: {}, prio: 34, svg });
        return;
      }
      if (!bg && !gr && !bc) return;
      const rad = radiusOf(cs, b.w, b.h), round_ = rad >= Math.min(b.w, b.h) / 2 - 1;
      const c = { shape: round_ ? (Math.abs(b.w - b.h) <= 2 ? 'circle' : 'pill') : rad > 0 ? 'rounded' : 'rectangle', radius: rad };
      if (gr && Math.min(gr.a.alpha, gr.b.alpha) < 0.05) { const solid = gr.a.alpha >= gr.b.alpha ? gr.a : gr.b; Object.assign(c, { fillMode: 'solid', fill: solid.colour, fillOpacity: round(((gr.a.alpha + gr.b.alpha) / 2) * 100) }); }
      else if (gr) Object.assign(c, { fillMode: gr.mode, fill: gr.a.colour, fill2: gr.b.colour, angle: gr.angle, fillOpacity: round(Math.max(gr.a.alpha, gr.b.alpha) * 100) });
      else if (bg) Object.assign(c, { fillMode: 'solid', fill: bg.colour, fillOpacity: round(bg.alpha * 100) });
      else Object.assign(c, { fillMode: 'solid', fill: '#000000', fillOpacity: 0 });
      if (bc) Object.assign(c, { borderWidth: Math.min(20, round(bw)), borderColor: bc.colour });
      if (cs.boxShadow && cs.boxShadow !== 'none' && !pseudo) c.shadow = 'card'; else c.shadow = 'none';
      const bl = /blur\(([\d.]+)px\)/.exec(cs.backdropFilter || cs.webkitBackdropFilter || ''); if (bl) c.blur = Math.min(40, round(parseFloat(bl[1])));
      if (op < 0.99) c.opacity = round(op * 100);
      const area = (b.w * b.h) / (W * H);
      parts.push({ type: 'shape', ...b, config: c, data: {}, prio: el === root && !pseudo ? 1000 : 30 + area * 40, kind: 'surface' });
    };
    const picture = (src, b, cs, fit, op) => {
      const s = relSrc(src); if (!s) return false;
      parts.push({ type: 'image', ...b, config: { image: s, fit: fit === 'contain' ? 'contain' : 'cover', radius: radiusOf(cs, b.w, b.h), ...(op < 0.99 ? { opacity: round(op * 100) } : {}) }, data: {}, prio: 80 });
      return true;
    };
    const textPart = (el, cs, r, op, text) => {
      const fs = parseFloat(cs.fontSize) || 14, lh = parseFloat(cs.lineHeight);
      const ta = cs.textAlign === 'center' ? 'center' : cs.textAlign === 'right' || cs.textAlign === 'end' ? 'right' : 'left';
      // room to breathe: a text element has its own padding, and a live value may grow ("21.5°" → "21.75°")
      const grow = Math.max(10, r.width * 0.3), vpad = Math.max(2, ((Number.isFinite(lh) ? lh : fs * 1.3) - r.height) / 2 + 2);
      const L0 = ta === 'right' ? r.left - grow : ta === 'center' ? r.left - grow / 2 : r.left - 2, R0 = ta === 'right' ? r.right + 2 : ta === 'center' ? r.right + grow / 2 : r.right + grow;
      const b = box({ left: L0, top: r.top - vpad, right: R0, bottom: r.bottom + vpad }); if (!b) return;
      const col = colourOf(cs.color, tokens) || { colour: 'text-primary', alpha: 1 };
      const c = { font: 'theme', fontSize: round(fs), fontWeight: Math.max(300, Math.min(800, Math.round((parseFloat(cs.fontWeight) || 400) / 50) * 50)), color: col.colour, align: ta, valign: 'middle',
        wrap: Number.isFinite(lh) ? b.h > lh * 1.6 : b.h > fs * 2, case: { uppercase: 'upper', lowercase: 'lower', capitalize: 'capitalize' }[cs.textTransform] || 'none', mode: 'static', text: clip(text, 400) };
      const ls = parseFloat(cs.letterSpacing); if (Number.isFinite(ls) && ls) c.letterSpacing = Math.round(ls * 10) / 10;
      if (cs.fontStyle === 'italic') c.italic = true;
      if (Number.isFinite(lh) && lh > 0) c.lineHeight = Math.round((lh / fs) * 100) / 100;
      const o = op * col.alpha; if (o < 0.99) c.opacity = round(o * 100);
      const m = slots.length && BIND() ? matchText(text, slots) : null;
      const part = { type: 'text', ...b, config: c, data: { value: text }, prio: 50 };
      if (m) {
        part.config.mode = 'value'; part.config.decimals = Math.min(4, m.decimals);
        // the unit exactly as the widget showed it ("21.5°" keeps its "°", "21.5 °C" the entity's own unit)
        const n0 = firstNum(text), shownUnit = n0 ? text.replace(n0.raw, '').trim() : '';
        if (!m.unitShown && shownUnit && shownUnit.length <= 12 && !/[<>]/.test(shownUnit)) part.config.suffix = (/\d\s+\S/.test(text) ? ' ' : '') + shownUnit;
        part.binding = { source: 'ha', property: propFor(m.slot, m.value), ...(m.unitShown ? {} : { unit: 'hide' }) };
        part.prio = 100; part.label = `${m.slot.label} · ${m.value.label}`;
      }
      parts.push(part);
    };

    const walk = (el, op) => {
      if (!(el instanceof Element)) return;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const o = op * (parseFloat(cs.opacity) || 0); if (o < 0.03) return;
      const r = el.getBoundingClientRect(), b = box(r);
      if (!b && el !== root) return;
      const tag = el.tagName.toLowerCase();
      if (el.dataset && el.dataset.edChrome !== undefined) return;
      // controls first: they own their look and their contents
      const isSwitch = el.getAttribute('role') === 'switch';
      const ent = (el.dataset && el.dataset.entity && slotOf(el.dataset.entity)) || (isSwitch && slots[0] && (slots[0].family.press || []).some(([a]) => a === 'toggle') ? slots[0] : null);
      if (isSwitch && ent && b) {
        const v = ent.family.values.find((x) => x.id === 'state'), on = colourOf(cs.backgroundColor, tokens);
        parts.push({ type: 'toggle', ...b, config: { icon: (el.querySelector('[data-mdi]') || {}).dataset?.mdi || 'mdi:power', style: 'switch', size: round(b.h), iconSize: round(b.h * 0.5), ...(on ? { color: on.colour } : {}) },
          data: { on: el.getAttribute('aria-checked') === 'true' }, ...(v ? { binding: { source: 'ha', property: propFor(ent, v), action: { action: 'toggle' } } } : {}), prio: 90, label: `${ent.label} · switch` });
        return;
      }
      if ((tag === 'button' || el.getAttribute('role') === 'button') && ent && b) {
        const press = (ent.family.press || []).map(([a]) => a), v = ent.family.values.find((x) => x.id === 'state');
        const ico = el.querySelector('[data-mdi]'), bg = colourOf(cs.backgroundColor, tokens), fg = colourOf(cs.color, tokens);
        const rad = radiusOf(cs, b.w, b.h);
        parts.push({ type: 'button', ...b, config: { icon: ico ? ico.dataset.mdi : 'mdi:power', size: round(Math.min(b.w, b.h)), iconSize: ico ? round(ico.getBoundingClientRect().width) || 20 : 20,
          style: bg && bg.alpha > 0.5 ? 'filled' : bg ? 'soft' : 'bare', shape: rad >= Math.min(b.w, b.h) / 2 - 1 ? 'circle' : rad > 0 ? 'rounded' : 'rounded', ...(bg ? { color: bg.colour } : {}), ...(fg ? { iconColor: fg.colour } : {}) },
          data: { on: el.getAttribute('aria-pressed') === 'true' || el.dataset.on === 'true' },
          ...(v ? { binding: { source: 'ha', property: propFor(ent, v), ...(press.includes('toggle') ? { action: { action: 'toggle' } } : press[0] ? { action: { action: press[0] } } : {}) } } : {}), prio: 90, label: `${ent.label} · button` });
        return;
      }
      if (tag === 'input' && el.type === 'range' && b) {
        const target = slots.find((s) => s.family.values.some((v) => v.control && ['brightness', 'position', 'volume', 'percentage', 'set_value'].includes(v.control)));
        const v = target && target.family.values.find((x) => x.control && ['brightness', 'position', 'volume', 'percentage', 'set_value'].includes(x.control));
        parts.push({ type: 'slider', ...b, config: { color: 'accent' }, data: { value: Number(el.value) || 0, min: Number(el.min) || 0, max: Number(el.max) || 100, step: Number(el.step) || 1 },
          ...(v ? { binding: { source: 'ha', property: propFor(target, v) } } : {}), prio: 90, label: v ? `${target.label} · slider` : 'slider' });
        return;
      }
      if (b && isDial(el)) {
        const cl = slots.find((s) => s.family.id === 'climate'), v = cl && cl.family.values.find((x) => x.id === 'target_temperature');
        const e = cl && HA() ? HA().get(cl.entity) : null, a = (e && e.attrs) || {};
        const D0 = global.IniqComponents && global.IniqComponents.get('dial'), init = D0 && D0.compose && D0.compose.initial ? D0.compose.initial() : {};
        parts.push({ type: 'dial', ...b, config: { ...init, preset: 'custom', min: Number.isFinite(+a.min_temp) ? +a.min_temp : 7, max: Number.isFinite(+a.max_temp) ? +a.max_temp : 35,
          arcColor: 'accent', arcGradient: false, arcGlow: 20, markerOutline: 'accent', faceColor: '#16171c', thickness: Math.max(6, round(b.w / 22)) },
          data: { value: Number(a.target_temperature ?? a.temperature) || 21 }, ...(v ? { binding: { source: 'ha', property: propFor(cl, v) } } : {}), prio: 95, label: v ? `${cl.label} · dial` : 'dial' });
        // the dial's own texts (value, label) stay texts on top of it
        el.querySelectorAll(':scope > :not(svg)').forEach((k) => walk(k, o));
        return;
      }
      if (b && isIcon(el)) {
        // the element may be a chip around the glyph: its surface stays a shape, the icon is the glyph's own box
        surface(el, cs, b, o, false);
        const col = colourOf(cs.color, tokens), g = box(el.querySelector('svg').getBoundingClientRect()) || b;
        parts.push({ type: 'icon', ...g, config: { icon: el.dataset.mdi, ...(col ? { color: col.colour } : {}), iconSize: Math.max(8, round(Math.min(g.w, g.h))) }, data: { active: true }, prio: 60 });
        return;
      }
      if (b && tag === 'img') { picture(el.currentSrc || el.src, b, cs, cs.objectFit, o); return; }
      if (b && (tag === 'svg' || tag === 'canvas')) { if (b.w >= 8 && b.h >= 8) parts.push({ type: 'image', ...b, config: { fit: 'contain', radius: 0 }, data: {}, prio: 40, drawing: el }); return; }
      if (b) {
        surface(el, cs, b, o, false);
        const url = /url\(["']?([^"')]+)["']?\)/.exec(cs.backgroundImage || ''); if (url) picture(url[1], b, cs, cs.backgroundSize === 'contain' ? 'contain' : 'cover', o);
        // overlays drawn by ::before / ::after (a photo's darkening, a glow): their own surface over the element's box
        ['::before', '::after'].forEach((p) => {
          const ps = getComputedStyle(el, p); if (!ps.content || ps.content === 'none' || ps.display === 'none') return;
          // only an OVERLAY (it covers its element): a small decoration placed elsewhere (a cord, a dot) has no box to read
          const pw = parseFloat(ps.width), ph = parseFloat(ps.height);
          if (!(Number.isFinite(pw) && Number.isFinite(ph) && pw >= r.width * 0.9 && ph >= r.height * 0.9)) return;
          surface(el, ps, b, o * (parseFloat(ps.opacity) || 1), true);
        });
      }
      if (b && el !== root && textLeaf(el) && !el.querySelector('[data-entity],input')) {
        const rg = document.createRange(); rg.selectNodeContents(el);
        textPart(el, cs, rg.getBoundingClientRect(), o, el.textContent.replace(/\s+/g, ' ').trim());
        return;
      }
      for (const k of el.childNodes) {
        if (k.nodeType === 3) {
          const t = k.textContent.replace(/\s+/g, ' ').trim(); if (!t) continue;
          const rg = document.createRange(); rg.selectNodeContents(k); textPart(el, cs, rg.getBoundingClientRect(), o, t);
        } else walk(k, o);
      }
    };
    walk(root, 1);

    // at most 40: keep the most important, in their paint order
    if (parts.length > MAX) {
      const keep = new Set([...parts].sort((a, b) => b.prio - a.prio).slice(0, MAX));
      report.dropped = parts.length - MAX;
      for (let i = parts.length - 1; i >= 0; i -= 1) if (!keep.has(parts[i])) parts.splice(i, 1);
    }
    // drawings → PNG assets (in parallel); a drawing that cannot be uploaded is left out (reported)
    await Promise.all(parts.filter((p) => p.drawing || p.svg).map(async (p) => {
      let ref = null; try { ref = await rasterize(p.svg || p.drawing, p.w, p.h); } catch (e) { ref = null; }
      if (ref) { p.config.image = ref; report.drawings += 1; } else { p.failed = true; report.failedDrawings += 1; }
    }));
    const final = parts.filter((p) => !p.failed);

    // ids, VB-style names, pins
    const count = {}, PREFIX = { shape: 'shp', text: 'txt', icon: 'ico', image: 'img', button: 'btn', toggle: 'tgl', slider: 'sld', dial: 'dial' };
    const components = final.map((p) => {
      count[p.type] = (count[p.type] || 0) + 1;
      const n = count[p.type], pin = {
        h: p.w >= W * 0.9 ? 'stretch' : p.x + p.w / 2 > W * 0.62 ? 'right' : p.x + p.w / 2 < W * 0.38 ? 'left' : 'center',
        v: p.h >= H * 0.9 ? 'stretch' : p.y + p.h / 2 > H * 0.62 ? 'bottom' : p.y + p.h / 2 < H * 0.38 ? 'top' : 'center' };
      const x = { id: `${p.type}-${n}`, name: `${PREFIX[p.type] || 'el'}${p.label ? p.label.replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('').slice(0, 24) : ''}${n}`.slice(0, 40),
        type: p.type, x: p.x, y: p.y, w: p.w, h: p.h, config: p.config, data: p.data, pin };
      if (p.binding) { x.binding = p.binding; report.bound.push(p.label); }
      return x;
    });
    const usedNames = new Set(); components.forEach((c) => { let nm = c.name, i = 2; while (usedNames.has(nm.toLowerCase())) nm = `${c.name.slice(0, 36)}_${i++}`; c.name = nm; usedNames.add(nm.toLowerCase()); });
    // only the source groups something uses (plus the main entity's)
    const usedSlots = new Set(properties.map((p) => p.group)); if (slots[0]) usedSlots.add(slots[0].id);
    report.parts = components.length;
    const definition = {
      schema: 2,
      meta: { name: clip(name, 60), collection: '', category, description: clip(`Made from a standard widget with Edit in Widget Studio — every part editable.`, 200), icon: 'mdi:widgets' },
      canvas: { w: W, h: H, minScale: 60 },
      slots: slots.filter((s) => usedSlots.has(s.id)).map((s) => ({ id: s.id, label: s.label, family: s.family.id, preview: s.entity })),
      properties, settings: [], components,
    };
    return { definition, report, entities: Object.fromEntries(slots.filter((s) => usedSlots.has(s.id)).map((s) => [s.id, s.entity])) };
  }

  global.IniqStudioConvert = Object.freeze({ fromWidget, entitiesOf, matchText });
})(window);
