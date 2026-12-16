/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   PANELS FOR WIDGET STUDIO — two elements that split ONE design into several panels (a popup with tabs, a card you swipe through):

     Tab bar       'tab-bar'      a row of tabs; the selected tab is the panel shown
     Swipe pages   'swipe-pages'  page dots; a swipe left / right on the widget (or a click on a dot, the arrow keys, an optional
                                  timer) shows the next panel — with a slide

   Neither holds the panel's elements: every other element chooses where it belongs with its own Show setting ("Tab bar shows
   ‘Lights’") — the mechanism the segmented control already has (widgets/default/studio/studio.js, present()). So a design stays ONE flat
   list of elements, and both editions read it unchanged (schema 2; the server checks no element type).

   Both report a choice as the segmented control does (ctx.onAction('select', option id)), take `selected` as their input and keep
   data.selected (the panel the design opens on).
   ========================================================================== */
(function (global) {
  'use strict';
  const IC = global.IniqComponents;
  if (!IC) return;
  const h = (tag, cls, attrs = {}) => { const n = document.createElement(tag); if (cls) n.className = cls; Object.entries(attrs).forEach(([k, v]) => { if (v !== null && v !== undefined) n.setAttribute(k, v); }); return n; };
  const col = (v, d) => (global.IniqElements && global.IniqElements.colour ? global.IniqElements.colour(v, d) : d);
  const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
  const optionsOf = (c) => (Array.isArray(c.options) ? c.options : []).filter((o) => o && typeof o.id === 'string' && o.id).slice(0, 12);
  /** an input value (an option's id, value or label) → its id */
  const match = (c, v) => { if (v === null || v === undefined || v === '') return null; const t = String(v).toLowerCase(), os = optionsOf(c);
    const o = os.find((x) => x.id === v) || os.find((x) => [x.value, x.id, x.label].some((y) => typeof y === 'string' && y.toLowerCase() === t)); return o ? o.id : null; };
  const report = (c, ctx, id) => { const o = optionsOf(c).find((x) => x.id === id); if (ctx && ctx.onAction) ctx.onAction('select', o && typeof o.value === 'string' && o.value ? o.value : id); };
  const icon = (name, size) => { const s = h('span', 'iqpn__ic', { 'aria-hidden': 'true', 'data-mdi': name }); s.style.setProperty('--iqpn-ic', `${size}px`); if (global.IniqIcons) global.IniqIcons.fill(s); return s; };
  /** the widget around an element (a placed copy, a popup's design, or Studio's canvas) */
  const stageOf = (el) => el.closest('.stw__stage') || el.closest('.stw') || el.parentElement;
  const inStudio = (el) => !!el.closest('.wst, dialog.wst');

  /* ---------------------------------------------------------------- TAB BAR */
  function paintTabs(root, c, d, ctx) {
    const os = optionsOf(c), sel = root.__sel && os.some((o) => o.id === root.__sel) ? root.__sel : (match(c, d && d.selected) || (os[0] || {}).id);
    root.__sel = sel; root.__c = c; root.__ctx = ctx;
    const style = ['underline', 'pills', 'boxed'].includes(c.style) ? c.style : 'underline';
    root.className = `iqel iqpn iqpn-tabs iqpn-tabs--${style}`;
    root.dataset.fill = '';
    root.style.setProperty('--iqpn-accent', col(c.color, 'var(--accent, #ff7a1a)'));
    root.style.setProperty('--iqpn-text', col(c.textColor, 'var(--text-secondary, #a1a1aa)'));
    root.style.setProperty('--iqpn-size', `${num(c.textSize, 8, 48, 14)}px`);
    root.style.justifyContent = c.align === 'start' ? 'flex-start' : c.align === 'center' ? 'center' : 'stretch';
    root.setAttribute('role', 'tablist'); root.setAttribute('aria-label', c.label || 'Tabs');
    root.replaceChildren(...os.map((o) => {
      const b = h('button', 'iqpn-tab', { type: 'button', role: 'tab', 'aria-selected': String(o.id === sel), tabindex: o.id === sel ? '0' : '-1', 'data-id': o.id });
      if (c.align !== 'start' && c.align !== 'center') b.style.flex = '1 1 0';
      if (o.icon) b.append(icon(o.icon, num(c.iconSize, 8, 72, 18)));
      if (o.showLabel !== false && o.label) b.append(Object.assign(h('span', 'iqpn__lb'), { textContent: o.label }));
      b.title = o.label || o.id;
      return b;
    }));
  }
  function tabBar(c, d, ctx) {
    const root = h('div');
    const pick = (id, focus) => { if (!id || id === root.__sel) return; root.__sel = id; paintTabs(root, root.__c, null, root.__ctx); report(root.__c, root.__ctx, id); if (focus) root.querySelector(`[data-id="${CSS.escape(id)}"]`)?.focus(); };
    root.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('.iqpn-tab'); if (b) { e.stopPropagation(); pick(b.dataset.id, true); } });
    root.addEventListener('keydown', (e) => {
      const os = optionsOf(root.__c), i = os.findIndex((o) => o.id === root.__sel);
      const j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? os.length - 1 : null;
      if (j === null || !os.length) return; e.preventDefault(); pick(os[(j + os.length) % os.length].id, true);
    });
    root.__view = (id) => { if (id && id !== root.__sel) { root.__sel = id; paintTabs(root, root.__c, null, root.__ctx); } };   // Widget Studio: the panel on its canvas
    paintTabs(root, c, d, ctx);
    return root;
  }

  /* ---------------------------------------------------------------- SWIPE PAGES */
  function paintPages(root, c, d, ctx) {
    const os = optionsOf(c), sel = root.__sel && os.some((o) => o.id === root.__sel) ? root.__sel : (match(c, d && d.selected) || (os[0] || {}).id);
    root.__sel = sel; root.__c = c; root.__ctx = ctx;
    const style = ['dots', 'bars', 'numbers'].includes(c.style) ? c.style : 'dots';
    root.className = `iqel iqpn iqpn-pages iqpn-pages--${style}`;
    root.dataset.fill = '';
    root.style.setProperty('--iqpn-accent', col(c.color, 'var(--accent, #ff7a1a)'));
    root.style.setProperty('--iqpn-dot', `${num(c.dotSize, 4, 24, 8)}px`);
    root.setAttribute('role', 'tablist'); root.setAttribute('aria-label', c.label || 'Pages');
    const i = Math.max(0, os.findIndex((o) => o.id === sel));
    const dots = os.map((o, k) => { const b = h('button', 'iqpn-dot', { type: 'button', role: 'tab', 'aria-selected': String(o.id === sel), 'aria-label': o.label || `Page ${k + 1}`, title: o.label || `Page ${k + 1}`, tabindex: o.id === sel ? '0' : '-1', 'data-id': o.id });
      if (style === 'numbers') b.textContent = String(k + 1); return b; });
    const kids = [];
    if (c.arrows === true) kids.push(Object.assign(h('button', 'iqpn-arr iqpn-arr--prev', { type: 'button', 'aria-label': 'Previous', 'data-go': '-1' }), { textContent: '‹' }));
    kids.push(...dots);
    if (c.arrows === true) kids.push(Object.assign(h('button', 'iqpn-arr iqpn-arr--next', { type: 'button', 'aria-label': 'Next', 'data-go': '1' }), { textContent: '›' }));
    root.replaceChildren(...kids);
    root.dataset.page = String(i + 1);
    armTimer(root);
  }
  function go(root, step, id) {
    const c = root.__c, os = optionsOf(c); if (!os.length) return;
    const i = os.findIndex((o) => o.id === root.__sel);
    let j = id ? os.findIndex((o) => o.id === id) : i + step;
    if (j < 0 || j >= os.length) { if (c.loop === false) return; j = (j + os.length) % os.length; }
    if (j === i) return;
    const stage = stageOf(root);
    if (stage && c.transition !== 'none') {           // the panels that appear slide in from the side they come from
      stage.dataset.iqpnSlide = j > i ? 'next' : 'prev'; stage.dataset.iqpnFx = c.transition === 'fade' ? 'fade' : 'slide';
      clearTimeout(stage.__iqpnT); stage.__iqpnT = setTimeout(() => { delete stage.dataset.iqpnSlide; delete stage.dataset.iqpnFx; }, 450);
    }
    root.__sel = os[j].id; paintPages(root, c, null, root.__ctx); report(c, root.__ctx, os[j].id);
  }
  function armTimer(root) {
    clearInterval(root.__auto); const s = num(root.__c.autoplay, 0, 600, 0);
    if (!s || inStudio(root)) return;
    root.__auto = setInterval(() => { if (!root.isConnected) { clearInterval(root.__auto); return; } if (!root.__hold) go(root, 1); }, s * 1000);
  }
  /** the SWIPE: on the whole widget around the element (not from a slider, a field or another control that drags) */
  function armSwipe(root) {
    const stage = stageOf(root);
    if (!stage || stage.__iqpnSwipe === root) return;
    if (stage.__iqpnOff) stage.__iqpnOff();
    let x0 = null, y0 = 0, t0 = 0;
    const down = (e) => { if (!root.isConnected) { off(); return; } if (inStudio(root) || (e.button !== undefined && e.button !== 0)) return;
      if (e.target.closest && e.target.closest('input, textarea, select, [role=slider], [data-noswipe], .iqsl, .iqc-slider')) return;
      x0 = e.clientX; y0 = e.clientY; t0 = Date.now(); root.__hold = true;
      if (e.pointerType === 'mouse') { const r = root.getRootNode(), sel = r.getSelection ? r.getSelection() : global.getSelection(); if (sel) sel.removeAllRanges(); }
      // the release is read wherever it happens (a swipe often ends beyond the widget's edge)
      global.addEventListener('pointerup', up, { once: true }); global.addEventListener('pointercancel', cancel, { once: true }); };
    const up = (e) => { root.__hold = false; global.removeEventListener('pointercancel', cancel); if (x0 === null) return; const dx = e.clientX - x0, dy = e.clientY - y0, fast = Date.now() - t0 < 800; x0 = null;
      const w = stage.getBoundingClientRect().width || 300;
      if (fast && Math.abs(dx) > Math.max(36, w * 0.12) && Math.abs(dx) > Math.abs(dy) * 1.4) {
        go(root, dx < 0 ? 1 : -1);
        const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); }; stage.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => stage.removeEventListener('click', stop, { capture: true }), 60);
      } };
    const cancel = () => { x0 = null; root.__hold = false; global.removeEventListener('pointerup', up); };
    // a mouse drag over text left selected by the last swipe starts a native drag, which cancels the pointer
    const nodrag = (e) => { if (x0 !== null) e.preventDefault(); };
    const off = () => { stage.removeEventListener('pointerdown', down); stage.removeEventListener('dragstart', nodrag); if (stage.__iqpnSwipe === root) { stage.__iqpnSwipe = null; stage.__iqpnOff = null; } };
    stage.addEventListener('pointerdown', down); stage.addEventListener('dragstart', nodrag);
    stage.__iqpnSwipe = root; stage.__iqpnOff = off;
    stage.style.touchAction = 'pan-y';                 // a vertical scroll stays the page's; a horizontal swipe is ours
  }
  function swipePages(c, d, ctx) {
    const root = h('div');
    root.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (!b) return; e.stopPropagation(); if (b.dataset.go) go(root, Number(b.dataset.go)); else go(root, 0, b.dataset.id); });
    root.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(root, e.key === 'ArrowRight' ? 1 : -1); root.querySelector('[aria-selected=true]')?.focus(); } });
    root.__view = (id) => { if (id && id !== root.__sel) { root.__sel = id; paintPages(root, root.__c, null, root.__ctx); } };
    paintPages(root, c, d, ctx);
    requestAnimationFrame(() => armSwipe(root));
    return root;
  }

  /* ---------------------------------------------------------------- the elements' Studio fields */
  const opt = (l) => l.map(([value, label]) => ({ value, label }));
  const COL = () => (global.IniqElements && global.IniqElements.COLOURS) || [];
  const set = (k) => (o, v) => { if (v === undefined || v === null || v === '') delete o[k]; else o[k] = v; };
  const fld = (key, x) => ({ key, get: (o) => o[key], set: set(key), ...x });
  let n = 0;
  const optionList = (what, max) => ({ key: 'options', type: 'collection', label: what === 'tab' ? 'Tabs' : 'Pages', group: 'content', max, min: 1, itemLabel: what, addLabel: `+ Add a ${what}`,
    get: (o) => optionsOf(o), set: (o, l) => { o.options = l; },
    create: () => ({ id: `${what}-${Date.now().toString(36)}${(n++).toString(36)}`, label: what === 'tab' ? 'New tab' : 'New page' }),
    summary: (x) => ({ title: x.label || x.id }),
    fields: [{ key: 'label', type: 'text', label: 'Name', maxLength: 30 }, ...(what === 'tab' ? [{ key: 'icon', type: 'icon', label: 'Icon', optional: true }] : [])],
    help: what === 'tab' ? 'Each element chooses its tab in its own Show setting: “Tab bar shows …”.' : 'Each element chooses its page in its own Show setting: “Swipe pages shows …”.' });
  const tabFields = () => [
    optionList('tab', 8),
    fld('style', { type: 'select', label: 'Style', group: 'style', half: true, get: (o) => o.style || 'underline', options: opt([['underline', 'Underline'], ['pills', 'Pills'], ['boxed', 'Boxed']]) }),
    fld('align', { type: 'select', label: 'Tabs', group: 'style', half: true, get: (o) => o.align || 'stretch', options: opt([['stretch', 'Share the width'], ['start', 'From the left'], ['center', 'Centred']]) }),
    fld('color', { type: 'color', label: 'Selected colour', group: 'style', options: COL(), custom: true, optional: true }),
    fld('textColor', { type: 'color', label: 'Text colour', group: 'style', options: COL(), custom: true, optional: true }),
    fld('textSize', { type: 'range', label: 'Text size', group: 'style', min: 8, max: 48, step: 1, unit: 'px', get: (o) => o.textSize ?? 14 }),
    fld('iconSize', { type: 'range', label: 'Icon size', group: 'style', min: 8, max: 72, step: 1, unit: 'px', get: (o) => o.iconSize ?? 18 }),
  ];
  const pageFields = () => [
    optionList('page', 12),
    fld('style', { type: 'select', label: 'Indicator', group: 'style', half: true, get: (o) => o.style || 'dots', options: opt([['dots', 'Dots'], ['bars', 'Bars'], ['numbers', 'Numbers']]) }),
    fld('transition', { type: 'select', label: 'Change', group: 'style', half: true, get: (o) => o.transition || 'slide', options: opt([['slide', 'Slide'], ['fade', 'Fade'], ['none', 'At once']]) }),
    fld('color', { type: 'color', label: 'Current page colour', group: 'style', options: COL(), custom: true, optional: true }),
    fld('dotSize', { type: 'range', label: 'Dot size', group: 'style', min: 4, max: 24, step: 1, unit: 'px', get: (o) => o.dotSize ?? 8 }),
    fld('arrows', { type: 'boolean', label: 'Arrows beside the dots', group: 'behavior', get: (o) => o.arrows === true, set: (o, v) => { if (v) o.arrows = true; else delete o.arrows; } }),
    fld('loop', { type: 'boolean', label: 'After the last page, start again', group: 'behavior', get: (o) => o.loop !== false, set: (o, v) => { if (v) delete o.loop; else o.loop = false; } }),
    fld('autoplay', { type: 'range', label: 'Next page by itself every', group: 'behavior', min: 0, max: 60, step: 1, unit: 's', auto: 'Never', autoValue: 0, optional: true }),
  ];
  const dataFields = [{ key: 'data.selected', type: 'select', label: 'Opens on', group: 'data', optionsFrom: (c) => optionsOf(c).map((o) => ({ value: o.id, label: o.label || o.id })) }];
  const common = { inputs: { selected: { label: 'Selected', kind: 'option', primary: true } }, actions: { select: { label: 'Choosing', kind: 'option', control: true } }, resize: { mode: 'fill', aspect: 'free' } };

  IC.define('tab-bar', { name: 'Tab bar', category: 'layout', module: 'IniqPanels (tab-bar)', gallery: { group: 'shapes', icon: 'mdi:tab' },
    render: (c, d, ctx) => tabBar(c || {}, d || {}, ctx || {}),
    contract: { options: '[{ id, label, icon? }]', style: "'underline' | 'pills' | 'boxed'", align: "'stretch' | 'start' | 'center'" },
    capabilities: ['tabs with icons', 'each element shows on its tab', 'keyboard (arrow keys)'], state: '{ selected }',
    compose: { nameBase: 'Tabs', defaults: { label: 'Tabs', options: [{ id: 'tab-1', label: 'Overview' }, { id: 'tab-2', label: 'Details' }, { id: 'tab-3', label: 'Settings' }] },
      data: { selected: 'tab-1' }, box: { w: 300, h: 44 }, min: { w: 80, h: 24 }, fields: tabFields, dataFields, ...common,
      render: (c, d = {}, ctx = {}) => tabBar(c || {}, d, ctx),
      update: (root, c, d = {}, ctx = {}) => { if (!root.classList.contains('iqpn-tabs')) return false; const s = match(c, d && d.selected); if (s && s !== root.__sel && root.__fromData !== s) root.__sel = s; root.__fromData = s; paintTabs(root, c || {}, d, ctx); return true; } } });
  IC.define('swipe-pages', { name: 'Swipe pages', category: 'layout', module: 'IniqPanels (swipe-pages)', gallery: { group: 'shapes', icon: 'mdi:gesture-swipe-horizontal' },
    render: (c, d, ctx) => swipePages(c || {}, d || {}, ctx || {}),
    contract: { options: '[{ id, label }]', style: "'dots' | 'bars' | 'numbers'", transition: "'slide' | 'fade' | 'none'", loop: 'boolean', autoplay: 's', arrows: 'boolean' },
    capabilities: ['swipe left / right on the widget', 'page dots', 'each element shows on its page', 'timer'], state: '{ selected }',
    compose: { nameBase: 'Pages', defaults: { label: 'Pages', options: [{ id: 'page-1', label: 'Page 1' }, { id: 'page-2', label: 'Page 2' }, { id: 'page-3', label: 'Page 3' }] },
      data: { selected: 'page-1' }, box: { w: 120, h: 24 }, min: { w: 24, h: 12 }, fields: pageFields, dataFields, ...common,
      render: (c, d = {}, ctx = {}) => swipePages(c || {}, d, ctx),
      update: (root, c, d = {}, ctx = {}) => { if (!root.classList.contains('iqpn-pages')) return false; const s = match(c, d && d.selected); if (s && s !== root.__sel && root.__fromData !== s) root.__sel = s; root.__fromData = s; paintPages(root, c || {}, d, ctx); armSwipe(root); return true; } } });
  if (IC.editor) { IC.editor('tab-bar', () => tabFields()); IC.editor('swipe-pages', () => pageFields()); }
  global.IniqPanels = Object.freeze({ optionsOf });
})(window);
