/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   IniqAnimationEditor — create and edit your own animated SVGs (Widget Studio → Add element → Animations → "Create a new animation",
   or the Animation element's properties → "Edit this animation").

   IniqAnimationEditor.open({ src? }) → Promise<{ src } | null>   (src: the animation to use — null when closed without choosing)

   TWO MODES on ONE source text (the SVG as it will be saved):
   · VISUAL   — live preview (play / pause · preview as running / stopped · checkerboard / light / dark), speed + duration, reverse,
                rotation + mirror, opacity, colours, layers (show / hide), width / height / viewBox.
                Visual edits are NON-DESTRUCTIVE and kept in the SVG itself: every changed attribute / style keeps its original in a
                data-iq-o-* attribute, rotation / opacity are one wrapper group (data-iq-wrap), reverse is one managed style, and the choices
                are recorded on the root (data-iq-edit). Reopening restores exactly the same controls; nothing is applied twice.
   · ADVANCED — the full source with syntax highlighting, the animation CSS on its own, live validation (parse errors, what the cleaning
                will remove, the size / complexity limits), undo / redo (also Ctrl / ⌘ + Z, Ctrl / ⌘ + Shift + Z).

   SAFETY: the preview shows the source only after IniqAnimation.clean (the same rules as the server); saving goes through
   api/animations.php, which cleans and limits it again on the server — nothing the editor sends is stored as it is.
   BUNDLED animations and SVGs uploaded before the editor are read-only here: saving creates your own copy.
   ========================================================================== */
(function (global) {
  'use strict';
  const A = () => global.IniqAnimation;
  const MINE = /^api\/animations\.php\?id=([0-9a-f]{32})&svg=1$/;
  const LIMITS = { bytes: 2 * 1024 * 1024, elements: 6000, depth: 48 };
  const SKIP = new Set(['style', 'defs', 'title', 'desc', 'metadata']);
  const COLOR_ATTRS = ['fill', 'stroke', 'stop-color', 'flood-color', 'lighting-color', 'color'];
  const TIME_ATTRS = ['dur', 'begin', 'repeatDur'];
  const DEFAULTS = { speed: 100, reverse: false, rotate: 0, mirror: false, opacity: 100, colors: {}, hidden: [] };
  const BLANK = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">\n'
    + '  <style>\n    .spin { transform-origin: 50px 50px; animation: spin 2s linear infinite; }\n    .pulse { transform-origin: 50px 50px; animation: pulse 1.2s ease-in-out infinite alternate; }\n'
    + '    @keyframes spin { to { transform: rotate(360deg); } }\n    @keyframes pulse { from { transform: scale(.8); } to { transform: scale(1); } }\n  </style>\n'
    + '  <g id="ring" class="spin"><circle cx="50" cy="50" r="34" fill="none" stroke="#4f8cff" stroke-width="5" stroke-dasharray="22 12" stroke-linecap="round"/></g>\n'
    + '  <g id="core" class="pulse"><circle cx="50" cy="50" r="14" fill="#ffb020"/></g>\n</svg>\n';

  function h(tag, attrs, kids) {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || v === false) return;
      if (k === 'text') el.textContent = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach((c) => c && el.append(c));
    return el;
  }
  const clamp = (v, a, b, d) => (Number.isFinite(Number(v)) ? Math.max(a, Math.min(b, Number(v))) : d);
  const hex6 = (c) => { const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(c).trim()); if (!m) return null; const x = m[1].toLowerCase(); return `#${x.length === 3 ? x.split('').map((y) => y + y).join('') : x}`; };
  const HEX = /#(?:[0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-z])/gi;

  /* ------------------------------------------------------------------ the SOURCE model: parse · base (unmanaged) + params · apply */
  function parse(text) {
    if (typeof text !== 'string' || !text.trim()) return { error: 'The source is empty' };
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) return { error: 'A DOCTYPE or ENTITY is not allowed' };
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml'), pe = doc.getElementsByTagName('parsererror')[0];
    if (pe) return { error: `Not valid SVG: ${(pe.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 220)}` };
    if (!doc.documentElement || doc.documentElement.localName !== 'svg') return { error: 'The outermost element must be <svg>' };
    return { doc };
  }
  const ser = (doc) => new XMLSerializer().serializeToString(doc);
  /** the SVG without the editor's own (visual) changes → { doc, params } */
  function unmanage(doc) {
    const root = doc.documentElement;
    let params = {};
    try { params = JSON.parse(root.getAttribute('data-iq-edit') || '{}') || {}; } catch (e) { params = {}; }
    root.removeAttribute('data-iq-edit');
    root.querySelectorAll('style[data-iq-managed]').forEach((s) => s.remove());
    root.querySelectorAll('g[data-iq-wrap]').forEach((g) => { while (g.firstChild) g.parentNode.insertBefore(g.firstChild, g); g.remove(); });
    [root, ...root.querySelectorAll('*')].forEach((el) => {
      [...el.attributes].forEach((a) => {
        const o = a.name.startsWith('data-iq-o-'), x = a.name.startsWith('data-iq-x-');   // o: the original value · x: there was none
        if (!o && !x) return;
        const what = a.name.slice(10);
        if (what === 'css') el.textContent = a.value;
        else if (x) el.removeAttribute(what);
        else el.setAttribute(what, a.value);
        el.removeAttribute(a.name);
      });
      el.removeAttribute('data-iq-hidden');
    });
    return { doc, params: normParams(params) };
  }
  function normParams(p) {
    return { speed: clamp(p.speed, 10, 1000, 100), reverse: p.reverse === true, rotate: clamp(p.rotate, -360, 360, 0), mirror: p.mirror === true, opacity: clamp(p.opacity, 0, 100, 100),
      colors: p.colors && typeof p.colors === 'object' ? Object.fromEntries(Object.entries(p.colors).map(([k, v]) => [hex6(k), hex6(v)]).filter(([k, v]) => k && v && k !== v)) : {},
      hidden: Array.isArray(p.hidden) ? p.hidden.filter((x) => typeof x === 'string' && /^\d+(\/\d+)?$/.test(x)).slice(0, 400) : [] };
  }
  const scaleTimes = (s, f) => s.replace(/(-?\d*\.?\d+)(ms|s)(?![a-z])/gi, (m, n, u) => `${+(Number(n) * f).toFixed(u.toLowerCase() === 'ms' ? 0 : 3)}${u}`);
  const scaleCss = (css, f) => css.replace(/(animation(?:-duration|-delay)?\s*:\s*)([^;}]*)/gi, (m, k, v) => k + scaleTimes(v, f));
  const recolor = (s, map) => s.replace(HEX, (m) => { const n = map[hex6(m)]; return n || m; });
  function layers(root) {   // the layer list: top-level shapes / groups, and one level inside each group (paths "i" and "i/j")
    const out = [], kids = (el) => [...el.children].map((c, i) => [c, i]).filter(([c]) => !SKIP.has(c.localName));
    kids(root).forEach(([c, i]) => {
      out.push({ path: String(i), el: c, depth: 0 });
      if (c.localName === 'g' || c.localName === 'a' || c.localName === 'svg') kids(c).forEach(([d, j]) => out.push({ path: `${i}/${j}`, el: d, depth: 1 }));
    });
    return out.slice(0, 400);
  }
  const layerName = (el) => el.getAttribute('id') || el.getAttribute('inkscape:label') || (el.getAttribute('class') || '').split(/\s+/)[0] || `<${el.localName}>`;
  /** base + params → the SVG text that is saved (the editor's changes marked so that they can be undone exactly) */
  function applyParams(baseDoc, p) {
    const doc = baseDoc.cloneNode(true), root = doc.documentElement, NS = root.namespaceURI || 'http://www.w3.org/2000/svg';
    const f = 100 / p.speed, map = p.colors, recol = Object.keys(map).length > 0, timed = p.speed !== 100;
    const keep = (el, attr, was) => { if (el.hasAttribute(`data-iq-o-${attr}`) || el.hasAttribute(`data-iq-x-${attr}`)) return; if (was === null) el.setAttribute(`data-iq-x-${attr}`, ''); else el.setAttribute(`data-iq-o-${attr}`, was); };
    // hidden layers first (their paths are counted on the base)
    const L = layers(root);
    p.hidden.forEach((path) => { const l = L.find((x) => x.path === path); if (!l) return; keep(l.el, 'display', l.el.getAttribute('display')); l.el.setAttribute('display', 'none'); l.el.setAttribute('data-iq-hidden', ''); });
    [root, ...root.querySelectorAll('*')].forEach((el) => {
      if (el.localName === 'style') {
        let css = el.textContent; const was = css;
        if (timed) css = scaleCss(css, f);
        if (recol) css = recolor(css, map);
        if (css !== was) { el.setAttribute('data-iq-o-css', was); el.textContent = css; }
        return;
      }
      if (recol) COLOR_ATTRS.forEach((a) => { const v = el.getAttribute(a); if (v && HEX.test(v)) { HEX.lastIndex = 0; const n = recolor(v, map); if (n !== v) { keep(el, a, v); el.setAttribute(a, n); } } HEX.lastIndex = 0; });
      if (timed) TIME_ATTRS.forEach((a) => { const v = el.getAttribute(a); if (v && /^[\s\d.;msh+-]+$/i.test(v) && /\d(ms|s|h)?/.test(v)) { const n = scaleTimes(v, f); if (n !== v) { keep(el, a, v); el.setAttribute(a, n); } } });
      const st = el.getAttribute('style');
      if (st) { let n = st; if (timed) n = scaleCss(n, f); if (recol) n = recolor(n, map); if (n !== st) { keep(el, 'style', st); el.setAttribute('style', n); } }
    });
    if (p.reverse) { const s = doc.createElementNS(NS, 'style'); s.setAttribute('data-iq-managed', ''); s.textContent = '*{animation-direction:reverse!important}'; root.insertBefore(s, root.firstChild); }
    if (p.rotate || p.mirror || p.opacity < 100) {
      const g = doc.createElementNS(NS, 'g'); g.setAttribute('data-iq-wrap', '');
      const vb = String(root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
      const [x, y, w, hh] = vb.length === 4 && vb.every(Number.isFinite) ? vb : [0, 0, Number(root.getAttribute('width')) || 100, Number(root.getAttribute('height')) || 100];
      const cx = +(x + w / 2).toFixed(3), cy = +(y + hh / 2).toFixed(3), t = [];
      if (p.rotate) t.push(`rotate(${p.rotate} ${cx} ${cy})`);
      if (p.mirror) t.push(`translate(${cx} ${cy}) scale(-1 1) translate(${-cx} ${-cy})`);
      if (t.length) g.setAttribute('transform', t.join(' '));
      if (p.opacity < 100) g.setAttribute('opacity', String(p.opacity / 100));
      // the nodes from the first drawn element to the end move into the wrapper as they are (taking it off puts them back exactly)
      const nodes = [...root.childNodes], first = nodes.findIndex((n) => n.nodeType === 1 && !SKIP.has(n.localName) && !n.hasAttribute('data-iq-managed'));
      if (first >= 0) { nodes.slice(first).forEach((n) => g.append(n)); root.append(g); }
    }
    const rec = {}; Object.keys(DEFAULTS).forEach((k) => { if (JSON.stringify(p[k]) !== JSON.stringify(DEFAULTS[k])) rec[k] = p[k]; });
    if (Object.keys(rec).length) root.setAttribute('data-iq-edit', JSON.stringify(rec));
    return ser(doc);
  }
  /** the longest animation duration found (seconds) — shown as the Duration control */
  function longest(doc) {
    let max = 0; const take = (s) => { (String(s).match(/(\d*\.?\d+)(ms|s)(?![a-z])/gi) || []).forEach((t) => { const v = parseFloat(t) / (/ms$/i.test(t) ? 1000 : 1); if (v > max) max = v; }); };
    doc.querySelectorAll('style').forEach((s) => (s.textContent.match(/animation(?:-duration)?\s*:[^;}]*/gi) || []).forEach(take));
    doc.querySelectorAll('[dur]').forEach((e) => take(e.getAttribute('dur')));
    doc.querySelectorAll('[style]').forEach((e) => (e.getAttribute('style').match(/animation(?:-duration)?\s*:[^;]*/gi) || []).forEach(take));
    return max;
  }
  function colorsOf(doc) {
    const seen = new Map(), add = (s) => (String(s).match(HEX) || []).forEach((c) => { const k = hex6(c); seen.set(k, (seen.get(k) || 0) + 1); });
    doc.querySelectorAll('style').forEach((s) => add(s.textContent));
    doc.querySelectorAll('*').forEach((el) => { COLOR_ATTRS.forEach((a) => el.hasAttribute(a) && add(el.getAttribute(a))); if (el.hasAttribute('style')) add(el.getAttribute('style')); });
    return [...seen.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 24);
  }
  /** VALIDATION — what the server would say: parse errors, what the cleaning removes, the limits */
  function validate(text) {
    const out = { ok: true, errors: [], warnings: [], root: null };
    const bytes = new Blob([text]).size;
    if (bytes > LIMITS.bytes) out.errors.push(`Too large: ${(bytes / 1048576).toFixed(2)} MB (at most 2 MB)`);
    const p = parse(text);
    if (p.error) { out.errors.push(p.error); out.ok = false; return out; }
    const all = p.doc.getElementsByTagName('*').length;
    let depth = 0; const walk = (el, d) => { if (d > depth) depth = d; [...el.children].forEach((c) => walk(c, d + 1)); }; walk(p.doc.documentElement, 1);
    if (all > LIMITS.elements) out.errors.push(`Too complex: ${all} elements (at most ${LIMITS.elements})`);
    if (depth > LIMITS.depth) out.errors.push(`Nested too deeply: ${depth} levels (at most ${LIMITS.depth})`);
    const root = A().clean(text);
    if (!root) { out.errors.push('Refused by the safety rules'); out.ok = false; return out; }
    const after = root.getElementsByTagName('*').length + 1, removed = [];
    if (after < all) removed.push(`${all - after} unsafe element${all - after > 1 ? 's' : ''} (script, foreignObject, embedded content…)`);
    const ev = [...p.doc.getElementsByTagName('*')].reduce((n, el) => n + [...el.attributes].filter((a) => /^on/i.test(a.name)).length, 0);
    if (ev) removed.push(`${ev} event handler${ev > 1 ? 's' : ''} (on…)`);
    if (/(?:href|src)\s*=\s*["']\s*(?!#|data:image\/(?:png|jpeg|gif|webp);base64,)[^"']+["']/i.test(text)) removed.push('links to outside files');
    if (/@import|url\(\s*['"]?\s*(?!#|data:image)/i.test(text)) removed.push('outside url() / @import');
    if (removed.length) out.warnings.push(`Removed when saved: ${removed.join(', ')}`);
    out.ok = !out.errors.length; out.root = root;
    return out;
  }
  /** syntax colouring for the source view (escaped first; tags · attribute names · strings · comments) */
  function highlight(text) {
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    if (text.length > 300000) return esc(text);
    return text.split(/(<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>)/g).map((part, i) => {
      if (i % 2 === 0) return `<span class="iqae-hl-t">${esc(part)}</span>`;
      if (part.startsWith('<!--')) return `<span class="iqae-hl-c">${esc(part)}</span>`;
      return esc(part).replace(/([\w:-]+)(=)"([^"]*)"/g, '<span class="iqae-hl-a">$1</span>$2<span class="iqae-hl-s">"$3"</span>')   // attributes first,
        .replace(/^(&lt;\/?)([\w:-]+)/, '$1<span class="iqae-hl-tag">$2</span>');                                                       // then the tag name
    }).join('') + '\n';
  }

  /* ------------------------------------------------------------------ the DIALOG */
  let current = null;
  function open(opts = {}) {
    if (current) current.close(null);
    return new Promise((resolve) => { current = editor(opts, resolve); });
  }

  function editor(opts, resolve) {
    const server = document.querySelector('meta[name="iniqdash-server"]')?.content === '1';
    const S = { id: null, readonly: false, name: 'My animation', text: BLANK, saved: null, savedName: null, base: null, params: { ...DEFAULTS }, mode: 'visual', bg: 'checker', playing: true, as: 'running', history: [], at: -1, hasPrev: false, ref: null, lastGood: null };
    const dlg = h('dialog', { class: 'ed-dlg iqae', 'data-k': 'ae-dialog', 'aria-label': 'Animation editor' });
    const status = h('p', { class: 'iqae-status', 'data-k': 'ae-status', role: 'status', 'aria-live': 'polite' });
    const say = (t, kind = '') => { status.textContent = t || ''; status.dataset.kind = kind; };

    /* ---- head: open… · name · mode */
    const picker = h('select', { class: 'ef-select iqae-pick', 'data-k': 'ae-open', 'aria-label': 'Open an animation', onchange: () => { const v = picker.value; picker.value = ''; if (v) switchTo(v); } });
    const nameIn = h('input', { type: 'text', class: 'iqae-name', 'data-k': 'ae-name', maxlength: '60', 'aria-label': 'Name', spellcheck: 'false', oninput: () => { S.name = nameIn.value; paintActions(); } });
    const modeBtn = (m, t) => h('button', { type: 'button', class: 'ed-seg__b', 'data-k': `ae-mode-${m}`, 'aria-pressed': 'false', text: t, onclick: () => setMode(m) });
    const modes = h('div', { class: 'ed-seg iqae-modes', role: 'group', 'aria-label': 'Editor mode' }, [modeBtn('visual', 'Visual'), modeBtn('advanced', 'Advanced')]);
    const closeBtn = h('button', { type: 'button', class: 'ed-btn', 'data-k': 'ae-close', 'aria-label': 'Close', text: 'Close', onclick: () => tryClose() });
    const head = h('div', { class: 'ed-dlg__head iqae-head' }, [h('h3', { text: 'Animation editor' }), picker, nameIn, modes, closeBtn]);
    const ro = h('p', { class: 'iqae-ro', 'data-k': 'ae-readonly', hidden: true });

    /* ---- the PREVIEW stage */
    const stage = h('div', { class: 'iqae-stage', 'data-k': 'ae-stage', 'data-bg': 'checker' });
    const shadow = stage.attachShadow({ mode: 'open' });
    const tool = (k, t, fn, o = {}) => h('button', { type: 'button', class: 'ed-btn iqae-tb', 'data-k': k, text: t, title: o.title || t, onclick: fn });
    const playBtn = tool('ae-play', 'Pause', () => { S.playing = !S.playing; paintStage(); });
    const bgSel = h('div', { class: 'ed-seg', role: 'group', 'aria-label': 'Preview background' }, ['checker', 'light', 'dark'].map((b) => h('button', { type: 'button', class: 'ed-seg__b', 'data-k': `ae-bg-${b}`, 'data-bg': b, text: b === 'checker' ? 'Checkerboard' : b === 'light' ? 'Light' : 'Dark', onclick: () => { S.bg = b; paintStage(); } })));
    const asSel = h('select', { class: 'ef-select', 'data-k': 'ae-as', 'aria-label': 'Preview as', onchange: () => { S.as = asSel.value; paintStage(); } },
      [['running', 'Running'], ['still', 'Stopped — still frame'], ['hidden', 'Stopped — hidden']].map(([v, t]) => h('option', { value: v, text: t })));
    const stageBar = h('div', { class: 'iqae-stagebar' }, [playBtn, h('label', { class: 'iqae-inline' }, [h('span', { text: 'Preview as' }), asSel]), bgSel]);
    const left = h('div', { class: 'iqae-left' }, [stage, stageBar]);

    /* ---- VISUAL controls */
    const vis = h('div', { class: 'iqae-panel', 'data-k': 'ae-visual' });
    /* ---- ADVANCED: the source (highlighted) · the animation CSS · validation */
    const hl = h('pre', { class: 'iqae-hl', 'aria-hidden': 'true' });
    const src = h('textarea', { class: 'iqae-src', 'data-k': 'ae-source', spellcheck: 'false', 'aria-label': 'SVG source', wrap: 'off',
      oninput: () => { hl.innerHTML = highlight(src.value); syncScroll(); setText(src.value, { from: 'source' }); }, onscroll: () => syncScroll() });
    const syncScroll = () => { hl.scrollTop = src.scrollTop; hl.scrollLeft = src.scrollLeft; };
    const css = h('textarea', { class: 'iqae-css', 'data-k': 'ae-css', spellcheck: 'false', 'aria-label': 'Animation CSS', wrap: 'off', placeholder: '@keyframes spin { to { transform: rotate(360deg) } }',
      oninput: () => editCss(css.value) });
    const valid = h('div', { class: 'iqae-valid', 'data-k': 'ae-validation', 'aria-live': 'polite' });
    const undoB = tool('ae-undo', 'Undo', () => undo(), { title: 'Undo (Ctrl / ⌘ + Z)' }), redoB = tool('ae-redo', 'Redo', () => redo(), { title: 'Redo (Ctrl / ⌘ + Shift + Z)' });
    const adv = h('div', { class: 'iqae-panel iqae-adv', 'data-k': 'ae-advanced', hidden: true }, [
      h('div', { class: 'iqae-row' }, [undoB, redoB, h('span', { class: 'iqae-grow' }), h('small', { class: 'iqae-muted', text: 'The preview follows every valid change.' })]),
      h('label', { class: 'iqae-lab', text: 'SVG source' }), h('div', { class: 'iqae-code' }, [hl, src]),
      h('label', { class: 'iqae-lab', text: 'Animation CSS (the first <style> of the SVG)' }), css]);
    const right = h('div', { class: 'iqae-right' }, [vis, adv, valid]);

    /* ---- the asset ACTIONS */
    const act = (k, t, fn, o = {}) => h('button', { type: 'button', class: `ed-btn${o.primary ? ' ed-btn--primary' : ''}${o.danger ? ' iqae-danger' : ''}`, 'data-k': k, text: t, title: o.title || t, onclick: fn });
    const B = {
      save: act('ae-save', 'Save', () => save(false)), copy: act('ae-save-copy', 'Save as copy', () => save(true)),
      rename: act('ae-rename', 'Rename', () => rename()), dup: act('ae-duplicate', 'Duplicate', () => duplicate()),
      revert: act('ae-revert', 'Revert to saved', () => revert(), { title: 'Discard the changes since the last save' }),
      prev: act('ae-previous', 'Previous version', () => previous(), { title: 'Go back to the version saved before the last save' }),
      del: act('ae-delete', 'Delete', () => askDelete(), { danger: true }),
      use: act('ae-use', 'Use this animation', () => useIt(), { primary: true }) };
    const confirmBar = h('div', { class: 'iqae-confirm', 'data-k': 'ae-confirm', hidden: true });
    const foot = h('div', { class: 'ed-dlg__foot iqae-foot' }, [B.save, B.copy, B.rename, B.dup, B.revert, B.prev, B.del, h('span', { class: 'iqae-grow' }), B.use]);
    dlg.append(head, ro, h('div', { class: 'iqae-body' }, [left, right]), confirmBar, status, foot);
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); tryClose(); });
    dlg.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase(); if (!(e.ctrlKey || e.metaKey)) return;
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); } else if (k === 's') { e.preventDefault(); save(false); }
    });
    document.body.append(dlg); dlg.showModal();

    /* ---- state changes */
    const dirty = () => S.saved === null ? true : (S.text !== S.saved || (S.name || '').trim() !== (S.savedName || ''));
    let histT = null;
    function remember(immediate) {
      clearTimeout(histT);
      const push = () => { if (S.history[S.at] === S.text) return; S.history.splice(S.at + 1); S.history.push(S.text); if (S.history.length > 200) S.history.shift(); S.at = S.history.length - 1; paintActions(); };
      if (immediate) push(); else histT = setTimeout(push, 350);
    }
    function derive() {   // text → base + params (for the Visual controls)
      const p = parse(S.text); if (p.error) return false;
      const u = unmanage(p.doc); S.base = u.doc; S.params = u.params; return true;
    }
    function setText(text, o = {}) {
      S.text = text;
      if (o.from !== 'visual' && o.from !== 'visual-now') derive();   // a visual change keeps the base and its controls
      if (o.from !== 'source') { src.value = text; hl.innerHTML = highlight(text); }
      if (o.from !== 'css') paintCss();
      if (o.from === 'load') { S.history = []; S.at = -1; remember(true); } else remember(o.from === 'visual-now');
      paintStage(); paintValid(); paintActions();
      if (o.from !== 'visual' && o.from !== 'visual-now' && S.mode === 'visual') paintVisual();
    }
    const fromVisual = (now) => { if (!S.base) return; setText(applyParams(S.base, S.params), { from: now ? 'visual-now' : 'visual' }); };
    function undo() { if (S.at <= 0) return; S.at -= 1; applyHistory(); }
    function redo() { if (S.at >= S.history.length - 1) return; S.at += 1; applyHistory(); }
    function applyHistory() { S.text = S.history[S.at]; derive(); src.value = S.text; hl.innerHTML = highlight(S.text); paintCss(); paintStage(); paintValid(); paintActions(); if (S.mode === 'visual') paintVisual(); }

    /* ---- the stage */
    function paintStage() {
      stage.dataset.bg = S.bg;
      bgSel.querySelectorAll('[data-bg]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.bg === S.bg)));
      const v = validate(S.text); if (v.ok) S.lastGood = v.root;
      const root = v.ok ? v.root : S.lastGood;
      const on = S.playing && S.as === 'running';
      playBtn.textContent = S.playing ? 'Pause' : 'Play'; playBtn.setAttribute('aria-pressed', String(!S.playing));
      if (!stage.__root || stage.__root !== root) {
        const st = h('style', { text: ':host{display:block}.w{position:absolute;inset:12px;display:flex;align-items:center;justify-content:center}.w>svg{width:100%;height:100%;display:block;overflow:visible}'
          + ':host([data-on="false"]) .w *{animation-play-state:paused!important}:host([data-as="hidden"]) .w{visibility:hidden}' });
        const w = h('div', { class: 'w' });
        if (root) { const r = document.importNode(root, true); r.removeAttribute('width'); r.removeAttribute('height'); r.setAttribute('preserveAspectRatio', 'xMidYMid meet'); w.append(r); }
        shadow.replaceChildren(st, w); stage.__root = root;
      }
      stage.dataset.on = String(on); stage.dataset.as = S.as;
      const svg = shadow.querySelector('.w > svg');
      try { if (svg) { if (on) svg.unpauseAnimations(); else svg.pauseAnimations(); } } catch (e) { /* no SMIL */ }
      stage.toggleAttribute('data-stale', !v.ok);
    }
    function paintValid() {
      const v = validate(S.text);
      valid.replaceChildren(...(v.errors.length ? v.errors.map((e) => h('p', { class: 'iqae-err', 'data-k': 'ae-error', text: e })) : [h('p', { class: 'iqae-ok', 'data-k': 'ae-valid', text: 'Valid SVG — safe to save.' })]),
        ...v.warnings.map((w) => h('p', { class: 'iqae-warn', 'data-k': 'ae-warning', text: w })));
      valid.dataset.ok = String(v.ok);
    }
    /* ---- the CSS pane edits the base's first <style> (the editor's own changes stay applied on top) */
    function paintCss() { if (document.activeElement === css) return; const s = S.base && [...S.base.documentElement.querySelectorAll('style')].find((x) => !x.hasAttribute('data-iq-managed')); css.value = s ? s.textContent.replace(/^\n+|\s+$/g, '') : ''; }
    function editCss(v) {
      if (!S.base) { say('Fix the source first — it is not valid SVG.', 'error'); return; }
      const root = S.base.documentElement; let s = [...root.querySelectorAll('style')].find((x) => !x.hasAttribute('data-iq-managed'));
      if (!s) { s = S.base.createElementNS(root.namespaceURI, 'style'); root.insertBefore(s, root.firstChild); }
      s.textContent = `\n${v}\n`;
      setText(applyParams(S.base, S.params), { from: 'css' });
    }

    /* ---- the VISUAL controls (rebuilt from the base + params) */
    function paintVisual() {
      if (!S.base) { vis.replaceChildren(h('p', { class: 'iqae-err', text: 'The source is not valid SVG — fix it in Advanced (or Undo).' })); return; }
      const P = S.params, root = S.base.documentElement, dur = longest(S.base);
      const range = (k, label, min, max, step, val, unit, onv) => {
        const out = h('output', { text: `${val}${unit}` });
        const r = h('input', { type: 'range', min, max, step, value: val, 'data-k': `ae-${k}`, 'aria-label': label, oninput: () => { out.textContent = `${r.value}${unit}`; onv(Number(r.value)); }, onchange: () => remember(true) });
        return h('div', { class: 'iqae-f' }, [h('span', { class: 'iqae-lab', text: label }), h('div', { class: 'iqae-range' }, [r, out])]);
      };
      const check = (k, label, on, onv) => h('label', { class: 'iqae-check' }, [h('input', { type: 'checkbox', 'data-k': `ae-${k}`, checked: on, onchange: (e) => onv(e.target.checked) }), h('span', { text: label })]);
      let durIn = null;
      const timing = h('fieldset', { class: 'iqae-set' }, [h('legend', { text: 'Timing' }),
        range('speed', 'Speed', 10, 400, 5, P.speed, ' %', (v) => { P.speed = v; fromVisual(); durIn.value = dur ? +(dur * 100 / v).toFixed(2) : ''; }),
        h('div', { class: 'iqae-f' }, [h('span', { class: 'iqae-lab', text: 'Duration (longest cycle)' }), h('div', { class: 'iqae-inline' }, [
          (durIn = h('input', { type: 'number', min: '0.05', max: '600', step: '0.05', 'data-k': 'ae-duration', 'aria-label': 'Duration in seconds', value: dur ? +(dur * 100 / P.speed).toFixed(2) : '', disabled: !dur,
            onchange: () => { const d = Number(durIn.value); if (!dur || !(d > 0)) return; P.speed = clamp(Math.round(dur * 100 / d), 10, 1000, 100); fromVisual(true); paintVisual(); } })), h('span', { text: dur ? 's' : 'no timed animation found' })])]),
        check('reverse', 'Play in reverse (CSS animations)', P.reverse, (v) => { P.reverse = v; fromVisual(true); })]);
      const look = h('fieldset', { class: 'iqae-set' }, [h('legend', { text: 'Look' }),
        range('rotate', 'Rotation', -180, 180, 1, P.rotate, '°', (v) => { P.rotate = v; fromVisual(); }),
        check('mirror', 'Mirror horizontally', P.mirror, (v) => { P.mirror = v; fromVisual(true); }),
        range('opacity', 'Opacity', 0, 100, 1, P.opacity, ' %', (v) => { P.opacity = v; fromVisual(); })]);
      const cols = colorsOf(S.base);
      const colours = h('fieldset', { class: 'iqae-set', 'data-k': 'ae-colors' }, [h('legend', { text: 'Colours' }),
        cols.length ? h('div', { class: 'iqae-swatches' }, cols.map((c) => h('label', { class: 'iqae-sw', title: `${c} → ${P.colors[c] || c}` }, [
          h('input', { type: 'color', value: P.colors[c] || c, 'data-k': 'ae-color', 'data-color': c, 'aria-label': `Replace ${c}`,
            oninput: (e) => { const n = hex6(e.target.value); if (n && n !== c) P.colors[c] = n; else delete P.colors[c]; fromVisual(); }, onchange: () => remember(true) }),
          h('code', { text: c })]))) : h('p', { class: 'iqae-muted', text: 'No #hex colours found (named and rgb() colours can be changed in Advanced).' }),
        Object.keys(P.colors).length ? h('button', { type: 'button', class: 'ed-btn iqae-tb', 'data-k': 'ae-colors-reset', text: 'Original colours', onclick: () => { P.colors = {}; fromVisual(true); paintVisual(); } }) : null]);
      const L = layers(root), hidden = new Set(P.hidden);
      const layerList = h('fieldset', { class: 'iqae-set', 'data-k': 'ae-layers' }, [h('legend', { text: `Layers and groups (${L.length})` }),
        L.length ? h('div', { class: 'iqae-layers' }, L.map((l) => h('label', { class: `iqae-layer${l.depth ? ' iqae-layer--in' : ''}`, 'data-path': l.path }, [
          h('input', { type: 'checkbox', 'data-k': 'ae-layer', 'data-path': l.path, checked: !hidden.has(l.path), 'aria-label': `Show ${layerName(l.el)}`,
            onchange: (e) => { const s = new Set(P.hidden); if (e.target.checked) s.delete(l.path); else s.add(l.path); P.hidden = [...s]; fromVisual(true); } }),
          h('span', { class: 'iqae-layer__n', text: layerName(l.el) }), h('small', { text: l.el.localName })]))) : h('p', { class: 'iqae-muted', text: 'No shapes yet.' })]);
      const attr = (k, label) => h('label', { class: 'iqae-f iqae-f--half' }, [h('span', { class: 'iqae-lab', text: label }),
        h('input', { type: 'text', 'data-k': `ae-${k}`, value: root.getAttribute(k) || '', placeholder: k === 'viewBox' ? '0 0 100 100' : 'auto', spellcheck: 'false',
          onchange: (e) => { const v = e.target.value.trim(); if (k === 'viewBox' && v && !/^-?[\d.]+([\s,]+-?[\d.]+){3}$/.test(v)) { say('A viewBox is four numbers: x y width height', 'error'); return; }
            if (k !== 'viewBox' && v && !/^[\d.]+(px|%|em)?$/.test(v)) { say('A size is a number (px, % or em)', 'error'); return; }
            if (v) root.setAttribute(k, v); else root.removeAttribute(k); say(''); fromVisual(true); paintVisual(); } })]);
      const vb = String(root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
      const size = h('fieldset', { class: 'iqae-set', 'data-k': 'ae-size' }, [h('legend', { text: 'Size' }), h('div', { class: 'iqae-grid2' }, [attr('width', 'Width'), attr('height', 'Height'), attr('viewBox', 'viewBox')]),
        h('p', { class: 'iqae-muted', 'data-k': 'ae-size-info', text: vb.length === 4 && vb.every(Number.isFinite) ? `Drawing area ${vb[2]} × ${vb[3]} (aspect ${(vb[2] / vb[3]).toFixed(2)}) · ${root.getElementsByTagName('*').length + 1} elements · ${(new Blob([S.text]).size / 1024).toFixed(1)} KB` : 'No viewBox — the element cannot scale it well; add one.' })]);
      vis.replaceChildren(timing, look, colours, layerList, size);
    }

    function setMode(m) {
      S.mode = m; modes.querySelectorAll('[data-k^=ae-mode-]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === `ae-mode-${m}`)));
      vis.hidden = m !== 'visual'; adv.hidden = m !== 'advanced';
      if (m === 'visual') { derive(); paintVisual(); } else { src.value = S.text; hl.innerHTML = highlight(S.text); paintCss(); }
    }
    function paintActions() {
      const mine = !!S.id && !S.readonly, d = dirty(), okNow = validate(S.text).ok && !!(S.name || '').trim();
      B.save.disabled = !server || !okNow || (mine && !d); B.save.textContent = mine ? 'Save' : 'Save as my animation';
      B.copy.hidden = !mine; B.copy.disabled = !server || !okNow;
      B.rename.hidden = !mine; B.rename.disabled = !server || (S.name || '').trim() === (S.savedName || '') || !(S.name || '').trim();
      B.dup.hidden = !mine; B.dup.disabled = !server;
      B.revert.disabled = S.saved === null || S.text === S.saved;
      B.prev.hidden = !mine; B.prev.disabled = !server || !S.hasPrev;
      B.del.hidden = !mine; B.del.disabled = !server;
      B.use.disabled = !okNow || (!S.ref && !server);
      undoB.disabled = S.at <= 0; redoB.disabled = S.at >= S.history.length - 1;
      ro.hidden = !S.readonly; ro.textContent = S.readonly ? 'This animation is read-only (a bundled one, or uploaded before the editor). Saving creates your own copy; the original stays as it is.' : '';
      if (!server) { ro.hidden = false; ro.textContent = 'Saving needs the IniqDash server (a static copy can only preview).'; }
      nameIn.value === S.name || (nameIn.value = S.name);
    }
    function fillPicker() {
      const items = A().items(), mine = items.filter((x) => x.mineId), others = items.filter((x) => !x.mineId);
      const og = (label, list) => h('optgroup', { label }, list.map((x) => h('option', { value: x.src, text: x.name })));
      picker.replaceChildren(h('option', { value: '', text: 'Open…' }), h('option', { value: '__new', text: '+ New blank animation' }),
        mine.length ? og('Your animations', mine) : null, ...[...new Set(others.map((x) => x.group))].map((g) => og(`${g} (read-only)`, others.filter((x) => x.group === g))));
      picker.value = '';
    }

    /* ---- loading */
    async function switchTo(v) {
      if (dirty() && S.saved !== null && S.text !== S.saved) { ask('Your changes are not saved.', [['Discard them and open', () => load(v)], ['Keep editing', null]]); return; }
      load(v);
    }
    async function load(v) {
      say('');
      if (!v || v === '__new') { Object.assign(S, { id: null, readonly: false, ref: null, saved: null, savedName: null, hasPrev: false, name: 'My animation' }); setText(BLANK, { from: 'load' }); setMode(S.mode); return; }
      const m = MINE.exec(v);
      if (m) {
        const d = await A().getMine(m[1]);
        if (!d || !d.ok) { say(A().message(d), 'error'); return; }
        Object.assign(S, { id: d.item.id, readonly: false, ref: d.item.ref || v, saved: d.item.svg, savedName: d.item.name, name: d.item.name, hasPrev: !!d.item.hasPrevious });
        setText(d.item.svg, { from: 'load' }); setMode(S.mode); return;
      }
      if (!A().SAFE.test(v)) { say('That animation cannot be opened', 'error'); return; }
      const text = await A().load(v);
      if (typeof text !== 'string') { say('That animation could not be loaded', 'error'); return; }
      const it = A().items().find((x) => x.src === v);
      Object.assign(S, { id: null, readonly: true, ref: v, saved: text, savedName: null, hasPrev: false, name: `${it ? it.name : 'Animation'} (my copy)`.slice(0, 60) });
      setText(text, { from: 'load' }); setMode(S.mode);
    }

    /* ---- the asset actions */
    async function save(asCopy) {
      const nm = (S.name || '').trim(); if (!nm) { say('Give it a name first', 'error'); nameIn.focus(); return; }
      const v = validate(S.text); if (!v.ok) { say(v.errors[0], 'error'); return; }
      const mine = !!S.id && !S.readonly, newOne = asCopy || !mine;
      const name = asCopy && mine && nm === S.savedName ? `${nm} (copy)`.slice(0, 60) : nm;
      say('Saving…');
      const d = await A().api({ action: 'save', ...(newOne ? {} : { id: S.id }), name, svg: S.text });
      if (!d.ok) { say(A().message(d), 'error'); return; }
      await afterSave(d, newOne ? 'Saved as a new animation' : 'Saved');
    }
    async function afterSave(d, msg) {
      const id = d.item && d.item.id; if (!id) { say('Saved — but the reply was incomplete; reopen it', 'error'); return; }
      const g = await A().getMine(id);
      if (!g || !g.ok) { say('Saved — reopen it to continue', 'error'); return; }
      Object.assign(S, { id, readonly: false, ref: g.item.ref, saved: g.item.svg, savedName: g.item.name, name: g.item.name, hasPrev: !!g.item.hasPrevious });
      const keepHist = S.history.slice(0, S.at + 1);
      setText(g.item.svg, { from: 'load' });
      if (keepHist.length && keepHist[keepHist.length - 1] !== g.item.svg) { S.history = [...keepHist, g.item.svg]; S.at = S.history.length - 1; }
      A().refresh(g.item.ref); await A().loadMine(); fillPicker(); paintActions();
      const removed = Array.isArray(d.removed) && d.removed.length ? ` — the server removed: ${d.removed.slice(0, 6).join(', ')}` : '';
      say(msg + removed, removed ? 'warn' : 'ok');
    }
    async function rename() {
      const nm = (S.name || '').trim(); if (!S.id || !nm) return;
      const d = await A().api({ action: 'rename', id: S.id, name: nm });
      if (!d.ok) { say(A().message(d), 'error'); return; }
      S.savedName = d.item.name; S.name = d.item.name; await A().loadMine(); fillPicker(); paintActions(); say('Renamed', 'ok');
    }
    async function duplicate() {
      if (!S.id) return;
      const d = await A().api({ action: 'duplicate', id: S.id });
      if (!d.ok) { say(A().message(d), 'error'); return; }
      await afterSave(d, 'Duplicated — you are editing the copy');
    }
    function revert() { if (S.saved === null) return; S.name = S.savedName || S.name; setText(S.saved, {}); remember(true); paintActions(); say('Back to the saved version', 'ok'); }
    async function previous() {
      if (!S.id) return;
      ask('Go back to the version saved before the last save? (The current saved version becomes the previous one — this can be undone the same way.)', [['Go back', async () => {
        const d = await A().api({ action: 'revert', id: S.id });
        if (!d.ok) { say(d.error === 'no_previous' ? 'There is no previous version' : A().message(d), 'error'); return; }
        await afterSave(d, 'Back to the previous version');
      }], ['Cancel', null]]);
    }
    function askDelete(where) {
      if (!S.id) return;
      const msg = where ? `“${S.savedName}” is used by: ${where.join(' · ')}. Deleting it leaves an empty animation there.` : `Delete “${S.savedName}”? This cannot be undone.`;
      ask(msg, [[where ? 'Delete anyway' : 'Delete', async () => {
        const d = await A().api({ action: 'delete', id: S.id, ...(where ? { force: true } : {}) });
        if (!d.ok && d.error === 'in_use') { askDelete(Array.isArray(d.where) ? d.where : ['a dashboard']); return; }
        if (!d.ok) { say(A().message(d), 'error'); return; }
        const ref = S.ref; await A().loadMine(); if (ref) A().refresh(ref); fillPicker();
        Object.assign(S, { id: null, ref: null, saved: null, savedName: null, hasPrev: false });
        paintActions(); say('Deleted — what is in the editor is not saved anywhere now', 'warn');
      }, true], ['Cancel', null]]);
    }
    function ask(msg, buttons) {
      confirmBar.replaceChildren(h('p', { text: msg }), ...buttons.map(([t, fn, danger], i) => h('button', { type: 'button', class: `ed-btn${i === 0 ? (danger ? ' iqae-danger' : ' ed-btn--primary') : ''}`, 'data-k': i === 0 ? 'ae-confirm-yes' : 'ae-confirm-no', text: t,
        onclick: () => { confirmBar.hidden = true; if (fn) fn(); } })));
      confirmBar.hidden = false;
    }
    async function useIt() {
      if (S.id && !S.readonly && !dirty()) { finish({ src: S.ref }); return; }
      if (S.readonly && S.text === S.saved && S.ref) { finish({ src: S.ref }); return; }   // unchanged bundled one: use it as it is
      if (!server) { say('Saving needs the IniqDash server', 'error'); return; }
      await save(false);
      if (S.id && !dirty()) finish({ src: S.ref });
    }
    function tryClose() {
      if (S.saved === null ? S.text !== BLANK || S.history.length > 1 : S.text !== S.saved) { ask('Close without saving your changes?', [['Close without saving', () => finish(null), true], ['Keep editing', null]]); return; }
      finish(null);
    }
    let done = false;
    function finish(r) { if (done) return; done = true; current = null; try { dlg.close(); } catch (e) { /* closed */ } dlg.remove(); resolve(r); }

    /* ---- start */
    setMode('visual');
    (A().ready || Promise.resolve()).then(() => A().loadMine && A().loadMine()).catch(() => {}).then(() => { fillPicker(); return load(opts.src || '__new'); }).then(() => { paintActions(); });
    return { close: finish, el: dlg, state: S };
  }

  global.IniqAnimationEditor = Object.freeze({ open, _model: { parse, unmanage, applyParams, validate, layers, colorsOf, longest, highlight, normParams, BLANK } });
})(window);
