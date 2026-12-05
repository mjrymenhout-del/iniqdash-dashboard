/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   IniqSidebar — the dashboard SIDEBAR as a layout area: navigation, a persistent header and footer, and one or more swipeable PANELS
   of ordinary dashboard items (standard widgets, Widget Studio designs, containers). It renders NO widget itself: the host (the editor /
   viewer) draws every area with the one dashboard renderer (renderArea), so a sidebar widget is the same widget as on a page — the same
   configuration dialogs, entity bindings, constraints and live Home Assistant updates.
   Appearance: IniqLook (components/look) · transitions and swipe: IniqMotion (components/motion).

   CONFIGURATION (app.sidebar — absent: the classic navigation dock, exactly as before; see normalize() for every key and its limits)
     mode          'nav' (traditional navigation only — the dock) · 'navwidgets' · 'widgets' · 'panels' (several swipeable panels) · 'off'
     position      'left' | 'right'      width / minWidth / maxWidth / collapsedWidth (px)      presentation 'full' | 'inset' | 'floating'
     marginTop / marginBottom / marginSide · padding · gap (between widgets) · sectionGap (between header, panels, footer) · valign · scroll
     cols (widget columns, 1–4) · row (px per grid row)
     look          IniqLook — the sidebar's background, glass, border, corners, shadows, typography
     nav           { place 'header' | 'footer' | 'panel' | 'outside', panel (the panel holding it), layout 'both' | 'icons' | 'text', align,
                     iconSize, gap, radius, active / inactive / activeBg / hoverBg colours, indicator 'none' | 'bar' | 'dot' | 'pill',
                     order 'first' | 'after' (the navigation before or after the area's own widgets) }
     header, footer { items: [ITEM] }     panels [{ id, name, icon?, hidden?, lookMode 'inherit' | 'override' | 'own', look?, padding?,
                     gap?, align?, title?: { show, align, size, color }, items: [ITEM] }]
     start (the default panel) · remember 'default' | 'last'
     motion        { effect (IniqMotion.EFFECTS), duration, easing, sensitivity, threshold (%), loop, mouse, wheel,
                     lighten: 'auto' (a device that cannot keep glass smooth while panels change pauses the blur during the change) | 'never' }
     rotate        { on (never by default), interval (s), direction, pauseHover, pauseTouch, pauseInteract, resume (s) }
     pager         { style 'dots' | 'arrows' | 'both' | 'titles' | 'swipe', arrowPos, arrowColor, arrowSize, arrowBg, arrowOpacity,
                     dotPos, dotOn, dotOff, dotSize, dotGap, titlePos, titleSize, titleColor, number }
     responsive    { desktop 'visible' | 'collapsible' | 'floating' | 'hidden', tablet 'visible' | 'compact' | 'collapsible' | 'hidden',
                     mobile 'drawer' | 'full' | 'hidden', tabletWidth?, mobileWidth? }
   ITEM = the dashboard item of a page (MaisonModel); its layout uses the sidebar's own grid (cols columns, at its "mobile" key — the
   sidebar's grid is always narrower than a tablet).

   IniqSidebar.normalize(raw) → { config, errors }       IniqSidebar.areas(config) → [{ id, kind: 'header' | 'footer' | 'panel', name, area }]
   IniqSidebar.geo(config) → the grid geometry of its areas  IniqSidebar.PRESETS — appearance presets (real configuration values)
   IniqSidebar.create({ config, host, renderArea(area, kind) → Node, dock, dockHome(), editing, storeKey, onEdit(areaId), onSettings(),
                        onWidth(px) }) → { el, update(config), setEditing(on), go(id, source), next(), prev(), current(), state(), destroy() }
   ========================================================================== */
(function (global) {
  'use strict';
  const M = () => global.IniqMotion, L = () => global.IniqLook;
  const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
  const MODES = ['nav', 'navwidgets', 'widgets', 'panels', 'off'];
  const MODE_LABEL = { nav: 'Traditional navigation', navwidgets: 'Navigation and widgets', widgets: 'Widgets only', panels: 'Multi-panel sidebar', off: 'Disabled' };
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const PLAIN = (v, max) => typeof v === 'string' && v.length <= max && !/[<>]/.test(v);
  const MAX_PANELS = 12;
  /* every setting: [default, kind, …] — kind: [lo, hi] (whole number) · a list of names · 'bool' · 'colour' */
  const TOP = { mode: ['nav', MODES], position: ['left', ['left', 'right']], width: [320, [56, 560]], minWidth: [220, [56, 560]], maxWidth: [480, [56, 640]],
    collapsedWidth: [76, [0, 160]], presentation: ['full', ['full', 'inset', 'floating']], marginTop: [0, [0, 64]], marginBottom: [0, [0, 64]], marginSide: [0, [0, 64]],
    padding: [16, [0, 48]], gap: [12, [0, 32]], sectionGap: [14, [0, 48]], valign: ['top', ['top', 'center', 'bottom']], scroll: ['panel', ['panel', 'whole', 'none']],
    cols: [2, [1, 4]], row: [40, [8, 80]], start: [null, 'id'], remember: ['last', ['default', 'last']] };
  const NAV = { place: ['header', ['header', 'footer', 'panel', 'outside']], panel: [null, 'id'], layout: ['both', ['both', 'icons', 'text']], align: ['start', ['start', 'center', 'end']],
    iconSize: [22, [14, 40]], gap: [4, [0, 24]], radius: [12, [0, 32]], active: [null, 'colour'], inactive: [null, 'colour'], activeBg: [null, 'colour'], hoverBg: [null, 'colour'],
    indicator: ['pill', ['none', 'bar', 'dot', 'pill', 'ring']], direction: ['column', ['column', 'row']], order: ['first', ['first', 'after']],
    labelSize: [null, [10, 22]], labelWeight: [null, [300, 800]], itemHeight: [null, [28, 80]], itemBg: [null, 'colour'], itemBorder: [null, 'colour'],
    activeBorder: [null, 'colour'], menuBg: [null, 'colour'], menuPad: [0, [0, 24]], menuRadius: [null, [0, 32]], labels: [null, 'labels'] };
  const MOTION = { effect: ['slide', ['none', 'slide', 'slide-v', 'fade', 'slide-fade', 'zoom', 'flip', 'cube']], duration: [420, [0, 2000]],
    easing: ['smooth', ['ease', 'ease-in', 'ease-out', 'ease-in-out', 'linear', 'smooth']], sensitivity: ['normal', ['low', 'normal', 'high']], threshold: [25, [10, 60]],
    loop: [false, 'bool'], mouse: [true, 'bool'], wheel: [true, 'bool'], lighten: ['auto', ['auto', 'never']] };
  const ROTATE = { on: [false, 'bool'], interval: [30, [5, 600]], direction: ['next', ['next', 'prev']], pauseHover: [true, 'bool'], pauseTouch: [true, 'bool'],
    pauseInteract: [true, 'bool'], resume: [10, [0, 120]] };
  const PAGER = { style: ['dots', ['dots', 'arrows', 'both', 'titles', 'swipe']], arrowPos: ['sides', ['sides', 'top', 'bottom']], arrowColor: [null, 'colour'], arrowSize: [30, [20, 56]],
    arrowBg: [null, 'colour'], arrowOpacity: [80, [0, 100]], dotPos: ['bottom', ['top', 'bottom']], dotOn: [null, 'colour'], dotOff: [null, 'colour'], dotSize: [8, [4, 18]], dotGap: [8, [2, 20]],
    titlePos: ['top', ['top', 'bottom']], titleSize: [14, [10, 28]], titleColor: [null, 'colour'], number: [false, 'bool'] };
  const RESP = { desktop: ['visible', ['visible', 'collapsible', 'floating', 'hidden']], tablet: ['visible', ['visible', 'compact', 'collapsible', 'hidden']],
    mobile: ['drawer', ['drawer', 'full', 'hidden']], tabletWidth: [null, [180, 560]], mobileWidth: [null, [200, 560]] };
  const PANEL = { lookMode: ['inherit', ['inherit', 'override', 'own']], padding: [null, [0, 48]], gap: [null, [0, 32]], align: ['top', ['top', 'center', 'bottom']] };
  const TITLE = { show: [false, 'bool'], align: ['start', ['start', 'center', 'end']], size: [16, [10, 32]], color: [null, 'colour'] };
  const colourOk = (v) => (L() ? L().isColour(v) : typeof v === 'string');

  /** apply a table of rules to `src` → a complete object (defaults for missing values); messages for wrong ones */
  function table(rules, src, at, errors) {
    const out = {};
    const s = isObj(src) ? src : {};
    if (src !== undefined && !isObj(src)) errors.push(`${at}: must be an object`);
    Object.keys(s).forEach((k) => { if (!rules[k]) errors.push(`${at}: unknown key "${k}"`); });
    Object.entries(rules).forEach(([k, [d, kind]]) => {
      const v = s[k];
      if (v === undefined || v === null) { out[k] = d; return; }
      if (Array.isArray(kind) && typeof kind[0] === 'number') {
        if (!Number.isInteger(v) || v < kind[0] || v > kind[1]) { errors.push(`${at}.${k}: a whole number from ${kind[0]} to ${kind[1]}`); out[k] = d; } else out[k] = v;
      } else if (Array.isArray(kind)) { if (!kind.includes(v)) { errors.push(`${at}.${k}: one of ${kind.join(', ')}`); out[k] = d; } else out[k] = v; }
      else if (kind === 'bool') { if (typeof v !== 'boolean') { errors.push(`${at}.${k}: true or false`); out[k] = d; } else out[k] = v; }
      else if (kind === 'colour') { if (!colourOk(v)) { errors.push(`${at}.${k}: a colour (#rrggbb or a theme colour)`); out[k] = d; } else out[k] = v; }
      else if (kind === 'id') { if (typeof v !== 'string' || !ID.test(v)) { errors.push(`${at}.${k}: an id`); out[k] = d; } else out[k] = v; }
      else if (kind === 'labels') {   // { pageId: 'its own menu label' } — plain text, at most 40 characters
        if (!isObj(v) || Object.entries(v).some(([id, t]) => !ID.test(id) || !PLAIN(t, 40))) { errors.push(`${at}.${k}: { page id: plain text (max 40) }`); out[k] = d; }
        else { const o = Object.fromEntries(Object.entries(v).filter(([, t]) => t.trim()).map(([id, t]) => [id, t.trim()])); out[k] = Object.keys(o).length ? o : null; }
      }
    });
    return out;
  }
  /** the stored form: the defaults are left out (a sidebar saved today stays small and readable) */
  function sparse(rules, full) {
    const o = {};
    Object.entries(rules).forEach(([k, [d]]) => { if (full[k] !== d && full[k] !== null && full[k] !== undefined) o[k] = full[k]; });
    return o;
  }
  const lookOk = (v, at, errors) => {
    if (v === undefined) return null;
    if (!isObj(v)) { errors.push(`${at}: must be an object`); return null; }
    return L() ? L().clean(v) : v;
  };
  const areaItems = (a) => (isObj(a) && Array.isArray(a.items) ? a.items : []);

  /** check + complete a sidebar configuration. Items are checked by the host (MaisonModel: the same checks as a page's items). */
  function normalize(raw) {
    const errors = [];
    if (!isObj(raw)) return { config: null, errors: ['app.sidebar: must be an object'] };
    const known = [...Object.keys(TOP), 'nav', 'look', 'header', 'footer', 'panels', 'motion', 'rotate', 'pager', 'responsive'];
    Object.keys(raw).forEach((k) => { if (!known.includes(k)) errors.push(`app.sidebar: unknown key "${k}"`); });
    const c = table(TOP, Object.fromEntries(Object.entries(raw).filter(([k]) => TOP[k])), 'app.sidebar', errors);
    if (c.minWidth > c.maxWidth) errors.push('app.sidebar.minWidth: not more than maxWidth');
    c.nav = table(NAV, raw.nav, 'app.sidebar.nav', errors);
    c.motion = table(MOTION, raw.motion, 'app.sidebar.motion', errors);
    c.rotate = table(ROTATE, raw.rotate, 'app.sidebar.rotate', errors);
    c.pager = table(PAGER, raw.pager, 'app.sidebar.pager', errors);
    c.responsive = table(RESP, raw.responsive, 'app.sidebar.responsive', errors);
    c.look = lookOk(raw.look, 'app.sidebar.look', errors);
    ['header', 'footer'].forEach((k) => {
      const a = raw[k];
      if (a !== undefined && (!isObj(a) || Object.keys(a).some((x) => x !== 'items') || !Array.isArray(a.items))) errors.push(`app.sidebar.${k}: { items: [] }`);
      c[k] = { items: areaItems(a) };
    });
    const panels = raw.panels === undefined ? [] : raw.panels;
    if (!Array.isArray(panels)) errors.push('app.sidebar.panels: must be a list');
    else if (panels.length > MAX_PANELS) errors.push(`app.sidebar.panels: at most ${MAX_PANELS} panels`);
    const ids = new Set();
    c.panels = (Array.isArray(panels) ? panels : []).slice(0, MAX_PANELS).map((p, i) => {
      const at = `app.sidebar.panels[${i}]`;
      if (!isObj(p)) { errors.push(`${at}: must be an object`); return null; }
      Object.keys(p).forEach((k) => { if (!['id', 'name', 'icon', 'hidden', 'look', 'title', 'items', ...Object.keys(PANEL)].includes(k)) errors.push(`${at}: unknown key "${k}"`); });
      if (typeof p.id !== 'string' || !ID.test(p.id)) errors.push(`${at}.id: required, letters/digits/-/_ (max 64)`);
      else if (ids.has(p.id) || p.id === 'header' || p.id === 'footer') errors.push(`${at}.id: duplicate or reserved id "${p.id}"`);
      else ids.add(p.id);
      if (!PLAIN(p.name, 60) || !p.name.trim()) errors.push(`${at}.name: required plain text, at most 60 characters`);
      if (p.icon !== undefined && !(typeof p.icon === 'string' && /^(?:mdi|bi):[a-z0-9-]{1,64}$/.test(p.icon))) errors.push(`${at}.icon: an icon such as "mdi:home"`);
      if (p.hidden !== undefined && typeof p.hidden !== 'boolean') errors.push(`${at}.hidden: true or false`);
      if (!Array.isArray(p.items)) errors.push(`${at}.items: must be a list`);
      const o = { id: p.id, name: typeof p.name === 'string' ? p.name.trim() : '', ...(p.icon ? { icon: p.icon } : {}), ...(p.hidden === true ? { hidden: true } : {}),
        ...table(PANEL, Object.fromEntries(Object.entries(p).filter(([k]) => PANEL[k])), at, errors), title: table(TITLE, p.title, `${at}.title`, errors), look: lookOk(p.look, `${at}.look`, errors), items: areaItems(p) };
      return o;
    }).filter(Boolean);
    if (!c.panels.length) c.panels = [{ id: 'panel-1', name: 'Main', lookMode: 'inherit', padding: null, gap: null, align: 'top', title: table(TITLE, undefined, '', []), look: null, items: [] }];
    if (c.start && !c.panels.some((p) => p.id === c.start)) errors.push(`app.sidebar.start: no panel "${c.start}"`);
    if (c.nav.panel && !c.panels.some((p) => p.id === c.nav.panel)) errors.push(`app.sidebar.nav.panel: no panel "${c.nav.panel}"`);
    return { config: c, errors };
  }
  /** the stored (sparse) form of a normalized configuration — what a dashboard saves */
  function store(c) {
    const o = { ...sparse(TOP, c) };
    o.mode = c.mode;
    [['nav', NAV], ['motion', MOTION], ['rotate', ROTATE], ['pager', PAGER], ['responsive', RESP]].forEach(([k, rules]) => { const s = sparse(rules, c[k]); if (Object.keys(s).length) o[k] = s; });
    if (c.look) o.look = c.look;
    o.header = { items: c.header.items }; o.footer = { items: c.footer.items };
    o.panels = c.panels.map((p) => {
      const t = sparse(TITLE, p.title);
      return { id: p.id, name: p.name, ...(p.icon ? { icon: p.icon } : {}), ...(p.hidden ? { hidden: true } : {}), ...sparse(PANEL, p), ...(Object.keys(t).length ? { title: t } : {}), ...(p.look ? { look: p.look } : {}), items: p.items };
    });
    return o;
  }
  /** every layout area of a sidebar: header, the panels, footer (each { id, kind, name, area } — area holds its items) */
  function areas(c) {
    if (!isObj(c)) return [];
    const out = [];
    if (isObj(c.header)) out.push({ id: 'header', kind: 'header', name: 'Header', area: c.header });
    (Array.isArray(c.panels) ? c.panels : []).forEach((p) => { if (isObj(p)) out.push({ id: p.id, kind: 'panel', name: p.name || p.id, area: p }); });
    if (isObj(c.footer)) out.push({ id: 'footer', kind: 'footer', name: 'Footer', area: c.footer });
    return out;
  }
  /** the grid of every sidebar area: cols columns, row px rows, gap px — the same at every breakpoint key (the grid is narrow: "mobile") */
  function geo(c) {
    const g = { cols: (c && c.cols) || 2, row: (c && c.row) || 40, gap: c && Number.isInteger(c.gap) ? c.gap : 12 };
    return { desktop: { ...g }, tablet: { ...g }, mobile: { ...g } };
  }
  const widgetsOn = (c) => !!c && ['navwidgets', 'widgets', 'panels'].includes(c.mode);

  /* APPEARANCE PRESETS — real configuration values (look + presentation): applying one fills the settings, every value stays editable */
  const PRESETS = {
    classic: { label: 'Classic', patch: { presentation: 'full', marginTop: 0, marginBottom: 0, marginSide: 0, look: { bg: 'theme', borderWidth: 1, borderColor: 'border-subtle', borderAlpha: 100 } } },
    minimal: { label: 'Minimal', patch: { presentation: 'full', marginTop: 0, marginBottom: 0, marginSide: 0, look: { bg: 'transparent' } } },
    glass: { label: 'Glass', patch: { presentation: 'floating', marginTop: 12, marginBottom: 12, marginSide: 12, look: { bg: 'glass', color: 'surface-primary', opacity: 34, blur: 22, saturate: 150, sheen: 35, radius: 24, glassEdge: true, shadows: [{ x: 0, y: 18, blur: 48, spread: -16, color: '#000000', opacity: 55 }] } } },
    gradient: { label: 'Gradient', patch: { presentation: 'full', marginTop: 0, marginBottom: 0, marginSide: 0, look: { bg: 'linear', angle: 165, stops: [{ color: '#1d2b4f' }, { color: '#2a1f4a', at: 55 }, { color: '#11141c' }], opacity: 100 } } },
    floating: { label: 'Floating', patch: { presentation: 'floating', marginTop: 16, marginBottom: 16, marginSide: 16, look: { bg: 'theme', radius: 22, borderWidth: 1, borderColor: 'border-subtle', shadows: [{ x: 0, y: 22, blur: 50, spread: -18, color: '#000000', opacity: 60 }] } } },
    transparent: { label: 'Transparent', patch: { presentation: 'inset', marginTop: 8, marginBottom: 8, marginSide: 8, look: { bg: 'transparent', borderWidth: 1, borderColor: 'border-subtle', borderAlpha: 60, radius: 18 } } },
  };

  /* ================================================================== runtime */
  const h = (tag, attrs = {}, kids = []) => {
    const n = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => {
      if (v === undefined || v === null || v === false) return;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
    });
    (Array.isArray(kids) ? kids : [kids]).forEach((c) => c !== null && c !== undefined && n.append(c));
    return n;
  };
  const ICON = {
    left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', menu: 'M4 7h16M4 12h16M4 17h16', close: 'M6 6l12 12M18 6L6 18',
    side: 'M4 5h16v14H4zM10 5v14', pen: 'M4 20h4L19 9l-4-4L4 16v4z', gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
  };
  const svg = (k) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICON[k]); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor');
    p.setAttribute('stroke-width', '2'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round'); s.append(p); return s; };
  const mdi = (name) => { const s = h('span', { class: 'isb__ico', 'aria-hidden': 'true' }); if (name && global.IniqIcons && global.IniqIcons.present) { try { global.IniqIcons.present(s, { icon: name }); } catch (e) { /* unknown icon */ } } return s; };
  const bpOf = (w) => (w >= 960 ? 'desktop' : w >= 560 ? 'tablet' : 'mobile');
  const mem = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } },
  };
  const colour = (v) => (v ? (L() ? L().cssColour(v, '') : v) : '');
  /* GLASS DURING A PANEL CHANGE — backdrop blur is recomputed on every frame of a transition; on a device that cannot keep up (measured
     here: two glass transitions under 40 frames / s) or that asks for reduced transparency, the blur pauses while panels change: the glass
     shows its own tint (almost opaque, as on browsers without blur) for the duration of the change and is glass again at rest. Remembered
     on this device; motion.lighten 'never' keeps the full effect. */
  const LITE_KEY = 'iq.sidebar.lite';
  const lessGlass = () => !!(global.matchMedia && global.matchMedia('(prefers-reduced-transparency: reduce)').matches);
  let liteDevice = mem.get(LITE_KEY) === '1', slowRuns = 0, lastFrameMs = null;
  /** frames of a running transition: stop() → median frame interval (ms) or null when too few frames were seen */
  function frameProbe() {
    const gaps = []; let last = 0, on = true; const t0 = global.performance ? global.performance.now() : 0;
    const tick = (t) => { if (last) gaps.push(t - last); last = t; if (on) global.requestAnimationFrame(tick); };
    if (global.requestAnimationFrame) global.requestAnimationFrame(tick);
    return () => {
      on = false;
      const span = global.performance ? global.performance.now() - t0 : 0;
      if (span < 150) return null;                                   // too short to say anything
      if (gaps.length < 6) return span / Math.max(1, gaps.length);    // very few frames in a whole transition: that is the slow case
      gaps.sort((a, b) => a - b); return gaps[Math.floor(gaps.length / 2)];
    };
  }

  function create(opts) {
    let cfg = opts.config;
    let editing = !!opts.editing;
    const host = opts.host || null;                         // the shell: its width decides desktop / tablet / mobile
    const keyBase = `iq.sidebar.${opts.storeKey || 'default'}`;
    const root = h('aside', { class: 'isb', 'aria-label': 'Sidebar' });
    const surface = h('div', { class: 'isb__surface' });
    const head = h('div', { class: 'isb__head' }), foot = h('div', { class: 'isb__foot' });
    const stage = h('div', { class: 'isb__stage', role: 'group', 'aria-roledescription': 'carousel', tabindex: '-1' });
    const pagerTop = h('div', { class: 'isb__pager isb__pager--top' }), pagerBottom = h('div', { class: 'isb__pager isb__pager--bottom' });
    const viewWrap = h('div', { class: 'isb__view' }, [stage]);
    const panelsBox = h('div', { class: 'isb__panels' }, [pagerTop, viewWrap, pagerBottom]);
    const rail = h('div', { class: 'isb__rail', role: 'tablist', 'aria-label': 'Sidebar panels' });          // collapsed: one icon per panel
    const editBar = h('div', { class: 'isb__editbar', role: 'toolbar', 'aria-label': 'Sidebar editing' });
    const grip = h('div', { class: 'isb__grip', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Drag to change the sidebar width', tabindex: '0', 'data-k': 'sb-grip' });
    const toggle = h('button', { type: 'button', class: 'isb__toggle', 'data-k': 'sb-toggle', 'aria-label': 'Collapse the sidebar', title: 'Collapse / expand the sidebar', onclick: () => setCollapsed(!collapsed) }, svg('left'));
    surface.append(editBar, head, panelsBox, rail, foot);
    root.append(surface, grip, toggle);
    // MOBILE: the drawer button (outside the sidebar, so it stays when the drawer is closed) and the backdrop
    const opener = h('button', { type: 'button', class: 'isb-open', 'data-k': 'sb-open', 'aria-label': 'Open the sidebar', title: 'Open the sidebar', onclick: () => setOpen(true) }, svg('side'));
    const backdrop = h('div', { class: 'isb-backdrop', 'data-k': 'sb-backdrop', onclick: () => setOpen(false) });
    const closer = h('button', { type: 'button', class: 'isb__close', 'data-k': 'sb-close', 'aria-label': 'Close the sidebar', onclick: () => setOpen(false) }, svg('close'));
    surface.prepend(closer);

    let panelEls = new Map(), rendered = new Set(), cur = null, busy = false, bp = 'desktop', collapsed = mem.get(`${keyBase}.collapsed`) === '1', open = false;
    let rot = null, pausedUntil = 0, hover = false, detachSwipe = null, ro = null, lastSig = '';
    const visible = () => cfg.panels.filter((p) => !p.hidden || editing);
    const multi = () => cfg.mode === 'panels' && visible().length > 1;
    const idx = (id) => visible().findIndex((p) => p.id === id);
    /* ------------------------------------------------------------ build */
    function build() {
      const c = cfg;
      root.dataset.mode = c.mode;
      root.toggleAttribute('data-editing', editing);
      root.dataset.pos = c.position;
      root.dataset.present = c.presentation;
      root.dataset.scroll = c.scroll;
      root.dataset.valign = c.valign;
      root.dataset.pager = multi() ? c.pager.style : 'none';
      root.dataset.navPlace = c.mode === 'widgets' ? 'outside' : c.nav.place;
      root.dataset.navLayout = c.nav.layout;
      root.dataset.navAlign = c.nav.align;
      root.dataset.navInd = c.nav.indicator;
      root.dataset.navDir = c.nav.direction;
      const s = root.style, set = (k, v) => s.setProperty(k, v);
      set('--isb-w', `${c.width}px`); set('--isb-wc', `${c.collapsedWidth}px`);
      set('--isb-wt', `${c.responsive.tabletWidth || c.width}px`); set('--isb-wm', `${c.responsive.mobileWidth || Math.min(c.width, 360)}px`);
      set('--isb-mt', `${c.marginTop}px`); set('--isb-mb', `${c.marginBottom}px`); set('--isb-ms', `${c.marginSide}px`);
      set('--isb-pad', `${c.padding}px`); set('--isb-gap', `${c.gap}px`); set('--isb-sgap', `${c.sectionGap}px`);
      set('--isb-dur', `${c.motion.duration}ms`);
      const n = c.nav;
      [['--isb-nav-ic', `${n.iconSize}px`], ['--isb-nav-gap', `${n.gap}px`], ['--isb-nav-r', `${n.radius}px`]].forEach(([k, v]) => set(k, v));
      [['--isb-nav-on', n.active], ['--isb-nav-off', n.inactive], ['--isb-nav-onbg', n.activeBg], ['--isb-nav-hover', n.hoverBg], ['--isb-nav-itembg', n.itemBg],
        ['--isb-nav-border', n.itemBorder], ['--isb-nav-onborder', n.activeBorder], ['--isb-nav-menubg', n.menuBg]].forEach(([k, v]) => { if (v) set(k, colour(v)); else s.removeProperty(k); });
      [['--isb-nav-fs', n.labelSize, 'px'], ['--isb-nav-fw', n.labelWeight, ''], ['--isb-nav-h', n.itemHeight, 'px'], ['--isb-nav-menur', n.menuRadius, 'px']].forEach(([k, v, u]) => { if (Number.isInteger(v)) set(k, `${v}${u}`); else s.removeProperty(k); });
      set('--isb-nav-menupad', `${n.menuPad || 0}px`);
      root.dataset.navBorder = n.itemBorder ? 'on' : 'off';
      const P = c.pager;
      [['--isb-arrow', P.arrowColor], ['--isb-arrow-bg', P.arrowBg], ['--isb-dot-on', P.dotOn], ['--isb-dot-off', P.dotOff], ['--isb-title-c', P.titleColor]].forEach(([k, v]) => { if (v) set(k, colour(v)); else s.removeProperty(k); });
      set('--isb-arrow-s', `${P.arrowSize}px`); set('--isb-arrow-a', String(P.arrowOpacity / 100)); set('--isb-dot', `${P.dotSize}px`); set('--isb-dot-gap', `${P.dotGap}px`); set('--isb-title-s', `${P.titleSize}px`);
      root.dataset.arrowPos = P.arrowPos; root.dataset.dotPos = P.dotPos; root.dataset.titlePos = P.titlePos;
      if (L()) L().apply(surface, c.look, { theme: 'var(--nav-bg)' });
      surface.style.setProperty('--lk-r0', c.presentation === 'full' ? '0px' : c.presentation === 'floating' ? '22px' : '16px');
      // regions
      head.replaceChildren(); foot.replaceChildren();
      const hItems = c.header.items.length, fItems = c.footer.items.length;
      if (hItems || editing) head.append(areaEl({ id: 'header', name: 'Header', items: c.header.items }, 'header'));
      if (fItems || editing) foot.append(areaEl({ id: 'footer', name: 'Footer', items: c.footer.items }, 'footer'));
      head.hidden = !hItems && !editing && c.nav.place !== 'header';
      foot.hidden = !fItems && !editing && c.nav.place !== 'footer';
      // panels: built lazily (an element now, its widgets when first shown)
      panelEls.forEach((el) => el.remove());
      panelEls = new Map(); rendered = new Set();
      const list = c.mode === 'panels' ? visible() : c.panels.slice(0, 1);
      list.forEach((p) => {
        const el = h('section', { class: 'isb__panel', 'data-panel': p.id, role: 'tabpanel', 'aria-roledescription': 'slide', 'aria-label': p.name, hidden: true, inert: true });
        el.dataset.align = p.align || 'top';
        if (Number.isInteger(p.padding)) el.style.setProperty('--isb-ppad', `${p.padding}px`);
        if (Number.isInteger(p.gap)) el.style.setProperty('--isb-gap', `${p.gap}px`);
        const look = p.lookMode === 'own' ? p.look : p.lookMode === 'override' ? (L() ? L().merge(c.look, p.look) : p.look) : null;
        if (L()) L().apply(el, p.lookMode === 'inherit' ? null : look, { none: p.lookMode === 'inherit' || !(look && look.bg), theme: 'var(--nav-bg)' });
        panelEls.set(p.id, el);
        stage.append(el);
      });
      // the current panel: kept when it still exists; else the remembered one (remember: 'last') or the default panel
      const remembered = c.remember === 'last' ? mem.get(`${keyBase}.panel`) : null;
      const pick = [cur, remembered, c.start, list[0] && list[0].id].find((id) => id && panelEls.has(id));
      cur = null;
      showNow(pick);
      placeNav();
      buildPager(); buildRail(); buildEditBar();
      applyBp();
      setupSwipe();
      setupRotation();
    }
    function areaEl(area, kind) {
      const box = h('div', { class: `isb__area isb__area--${kind}`, 'data-area': area.id });
      // EDITING: one steady bar on top of every area (its name + Edit) — always visible, never floating over the widgets, never moving
      if (editing && opts.onEdit) {
        box.dataset.editing = '';
        box.append(h('div', { class: 'isb__areahead' }, [
          h('span', { class: 'isb__areaname', text: kind === 'panel' ? area.name : kind === 'header' ? 'Header' : 'Footer' }),
          h('button', { type: 'button', class: 'isb__areaedit', 'data-k': `sb-edit-${area.id}`, title: `Edit the ${kind === 'panel' ? `panel “${area.name}”` : kind}`, onclick: (e) => { e.stopPropagation(); opts.onEdit(area.id); } }, [svg('pen'), h('span', { text: 'Edit' })])]));
      }
      let node = null;
      try { node = opts.renderArea ? opts.renderArea(area, kind) : null; } catch (e) { node = null; }
      if (node) box.append(node);
      if (editing && !area.items.length) box.append(h('p', { class: 'isb__empty', text: kind === 'panel' ? 'Empty — Edit to add widgets' : `Empty — Edit to add a clock, a status…` }));
      return box;
    }
    function fill(id) {
      if (rendered.has(id)) return;
      const p = cfg.panels.find((x) => x.id === id), el = panelEls.get(id);
      if (!p || !el) return;
      rendered.add(id);
      const kids = [];
      if (p.title && p.title.show) {
        const t = h('h3', { class: 'isb__ptitle', text: p.name });
        t.style.textAlign = p.title.align === 'center' ? 'center' : p.title.align === 'end' ? 'right' : 'left';
        t.style.fontSize = `${p.title.size}px`;
        if (p.title.color) t.style.color = colour(p.title.color);
        kids.push(t);
      }
      kids.push(areaEl(p, 'panel'));
      el.replaceChildren(...[...el.querySelectorAll(':scope > .iq-look__l')], h('div', { class: 'isb__pin' }, kids));
      placeNav();
    }
    /** the navigation: in the header, the footer, a panel, or outside (the dock stays in the shell) */
    function placeNav() {
      const dock = opts.dock; if (!dock) return;
      const place = cfg.mode === 'widgets' || cfg.mode === 'off' ? 'outside' : cfg.nav.place;
      const mobileHome = bp === 'mobile';                     // a phone keeps its own (bottom / top) navigation
      const home = opts.dockHome ? opts.dockHome() : null;
      let target = null;
      if (!mobileHome && place === 'header') target = head;
      else if (!mobileHome && place === 'footer') target = foot;
      else if (!mobileHome && place === 'panel') { const pid = cfg.nav.panel && panelEls.has(cfg.nav.panel) ? cfg.nav.panel : [...panelEls.keys()][0]; const pin = panelEls.get(pid) && panelEls.get(pid).querySelector('.isb__pin'); target = pin || null; }
      // order 'after': the navigation follows the area's own widgets (a profile above the page icons); 'first': before them
      if (target) { if (cfg.nav.order === 'after') { if (dock.parentElement !== target || dock.nextElementSibling) target.append(dock); } else if (dock.parentElement !== target) target.prepend(dock); dock.classList.add('mnav--side'); }
      else if (home && dock.parentElement !== home) { home.append(dock); dock.classList.remove('mnav--side'); }
      if (opts.onDock) opts.onDock(!!target);
    }
    /* ------------------------------------------------------------ pager: arrows · dots · titles · number */
    function buildPager() {
      pagerTop.replaceChildren(); pagerBottom.replaceChildren();
      viewWrap.querySelectorAll(':scope > .isb__arrow').forEach((n) => n.remove());
      if (!multi()) return;
      const P = cfg.pager, list = visible();
      const arrows = P.style === 'arrows' || P.style === 'both', dots = P.style === 'dots' || P.style === 'both', titles = P.style === 'titles';
      const arrow = (d) => h('button', { type: 'button', class: `isb__arrow isb__arrow--${d < 0 ? 'prev' : 'next'}${arrows ? '' : ' isb__sr'}`, 'data-k': `sb-${d < 0 ? 'prev' : 'next'}`,
        'aria-label': d < 0 ? 'Previous panel' : 'Next panel', onclick: () => step(d, 'arrow') }, svg(d < 0 ? 'left' : 'right'));
      const dotRow = h('div', { class: 'isb__dots', role: 'tablist', 'aria-label': 'Panels' }, list.map((p, i) => h('button', { type: 'button', role: 'tab', class: 'isb__dot', 'data-k': `sb-dot-${p.id}`,
        'aria-label': `${p.name} (${i + 1} of ${list.length})`, title: p.name, onclick: () => go(p.id, 'dot') })));
      const title = h('div', { class: 'isb__ptab', 'aria-live': 'polite' }, [h('span', { class: 'isb__ptab-t', 'data-k': 'sb-title' }), P.number ? h('span', { class: 'isb__num', 'data-k': 'sb-num' }) : null]);
      const prev = arrow(-1), next = arrow(1);
      if (P.arrowPos === 'sides' || !arrows) { viewWrap.append(prev, next); }
      const bar = P.style === 'dots' || P.style === 'both' ? (P.dotPos === 'top' ? pagerTop : pagerBottom) : titles ? (P.titlePos === 'top' ? pagerTop : pagerBottom) : (P.arrowPos === 'top' ? pagerTop : pagerBottom);
      if (arrows && P.arrowPos !== 'sides') { const ab = P.arrowPos === 'top' ? pagerTop : pagerBottom; ab.append(prev); if (ab === bar) ab.append(dots ? dotRow : titles ? title : h('span', { class: 'isb__fill' })); ab.append(next); if (ab !== bar && (dots || titles)) bar.append(dots ? dotRow : title); }
      else if (dots) bar.append(dotRow);
      if (titles && !(arrows && P.arrowPos !== 'sides' && bar === (P.arrowPos === 'top' ? pagerTop : pagerBottom))) bar.append(title);
      if (P.number && !titles) (P.dotPos === 'top' ? pagerTop : pagerBottom).append(h('span', { class: 'isb__num', 'data-k': 'sb-num' }));
      pagerTop.hidden = !pagerTop.childElementCount; pagerBottom.hidden = !pagerBottom.childElementCount;
      syncPager();
    }
    function syncPager() {
      const list = visible(), i = idx(cur), p = list[i];
      root.querySelectorAll('.isb__dot').forEach((d) => { const on = d.dataset.k === `sb-dot-${cur}`; d.setAttribute('aria-selected', String(on)); d.tabIndex = on ? 0 : -1; });
      root.querySelectorAll('[data-k="sb-title"]').forEach((t) => { t.textContent = p ? p.name : ''; });
      root.querySelectorAll('[data-k="sb-num"]').forEach((t) => { t.textContent = p ? `${i + 1} / ${list.length}` : ''; });
      const loop = cfg.motion.loop;
      root.querySelectorAll('[data-k="sb-prev"]').forEach((b) => { b.disabled = !loop && i <= 0; });
      root.querySelectorAll('[data-k="sb-next"]').forEach((b) => { b.disabled = !loop && i >= list.length - 1; });
      rail.querySelectorAll('.isb__railb').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.panel === cur)));
      stage.setAttribute('aria-label', p ? `${p.name} — panel ${i + 1} of ${list.length}` : 'Sidebar');
    }
    function buildRail() {
      rail.replaceChildren(...(cfg.mode === 'panels' ? visible() : []).map((p) => h('button', { type: 'button', role: 'tab', class: 'isb__railb', 'data-panel': p.id, title: p.name, 'aria-label': p.name,
        onclick: () => { go(p.id, 'rail'); if (cfg.responsive[bp] === 'compact' || collapsed) setCollapsed(false); } }, [mdi(p.icon || 'mdi:view-dashboard-outline'), h('span', { class: 'isb__railt', text: p.name })])));
    }
    function buildEditBar() {
      editBar.replaceChildren();
      editBar.hidden = !editing;
      if (!editing) return;
      editBar.append(
        h('span', { class: 'isb__editt', text: cfg.mode === 'panels' ? `Sidebar · ${(cfg.panels.find((p) => p.id === cur) || {}).name || ''}` : 'Sidebar' }),
        opts.onEdit ? h('button', { type: 'button', class: 'isb__eb', 'data-k': 'sb-edit-current', title: 'Edit the widgets of this panel', onclick: () => opts.onEdit(cur) }, [svg('pen'), h('span', { text: 'Edit' })]) : null,
        opts.onSettings ? h('button', { type: 'button', class: 'isb__eb', 'data-k': 'sb-settings', title: 'Sidebar settings', 'aria-label': 'Sidebar settings', onclick: () => opts.onSettings() }, svg('gear')) : null);
    }
    /* ------------------------------------------------------------ switching panels */
    function showNow(id) {
      if (!id || !panelEls.has(id)) return;
      fill(id);
      panelEls.forEach((el, k) => { const on = k === id; el.hidden = !on; if (on) el.removeAttribute('inert'); else el.setAttribute('inert', ''); });
      cur = id;
      syncPager();
      buildEditBar();
    }
    /** the motion settings, turned around for a 'prev' step when the direction is reversed */
    const motionOpts = (dir) => ({ effect: cfg.motion.effect, duration: cfg.motion.duration, easing: cfg.motion.easing, dir });
    function remember() { if (cfg.remember === 'last') mem.set(`${keyBase}.panel`, cur); }
    const hasGlass = () => !!root.querySelector('.iq-look--glass') || root.classList.contains('iq-look--glass');
    /** a panel change starts: the blur pauses on this device when needed; returns end() */
    function glassDuring() {
      if (!hasGlass() || cfg.motion.lighten === 'never') return () => {};
      const lite = liteDevice || lessGlass();
      if (lite) { root.setAttribute('data-motion-lite', ''); backdrop.setAttribute('data-motion-lite', ''); }
      const probe = lite ? null : frameProbe();
      return () => {
        root.removeAttribute('data-motion-lite'); backdrop.removeAttribute('data-motion-lite');
        const med = probe ? probe() : null;
        if (med !== null) lastFrameMs = Math.round(med * 10) / 10;
        if (med !== null && med > 25) { slowRuns += 1; if (slowRuns >= 2) { liteDevice = true; mem.set(LITE_KEY, '1'); } } else if (med !== null) slowRuns = 0;
      };
    }
    function go(id, source = 'api', dirHint = 0) {
      if (!panelEls.has(id) || id === cur) return false;
      const from = panelEls.get(cur), to = panelEls.get(id);
      const i0 = idx(cur), i1 = idx(id);
      const dir = dirHint || (i1 > i0 ? 1 : -1);
      fill(id);
      if (M()) M().finish(stage);
      cur = id;
      remember(); syncPager(); buildEditBar();
      if (source !== 'rotate') kick();
      if (!from || !M()) { showNow(id); return true; }
      busy = true;
      const glassEnd = glassDuring();
      M().run(stage, from, to, motionOpts(dir)).then(() => { busy = false; glassEnd(); panelEls.forEach((el, k) => { if (k !== cur) { el.hidden = true; el.setAttribute('inert', ''); } }); });
      if (opts.onChange) opts.onChange(id, source);
      return true;
    }
    /** one step: d = +1 next / -1 previous (looping when allowed) */
    function target(d) {
      const list = visible(), i = idx(cur);
      let j = i + d;
      if (j < 0 || j >= list.length) { if (!cfg.motion.loop) return null; j = (j + list.length) % list.length; }
      return list[j] && list[j].id !== cur ? list[j].id : null;
    }
    function step(d, source = 'api') { const t = target(d); return t ? go(t, source, d) : false; }
    /* ------------------------------------------------------------ swipe (touch, mouse drag, trackpad) */
    function setupSwipe() {
      if (detachSwipe) { detachSwipe(); detachSwipe = null; }
      if (!M() || !multi()) return;
      detachSwipe = M().swipe(stage, {
        axis: 'x', threshold: cfg.motion.threshold / 100, sensitivity: cfg.motion.sensitivity, mouse: cfg.motion.mouse, wheel: cfg.motion.wheel,
        enabled: () => !editing && !collapsed,
        begin: (d) => {
          const t = target(d); if (!t) return null;
          fill(t);
          const from = panelEls.get(cur), to = panelEls.get(t);
          const sc = M().scrub(stage, from, to, { ...motionOpts(d), effect: cfg.motion.effect === 'none' ? 'slide' : cfg.motion.effect });
          busy = true; kick();
          const glassEnd = glassDuring();
          return {
            set: (p) => sc.set(p),
            commit: () => { cur = t; remember(); syncPager(); buildEditBar(); if (opts.onChange) opts.onChange(t, 'swipe'); return sc.commit().then(() => { busy = false; glassEnd(); }); },
            cancel: () => sc.cancel().then(() => { busy = false; glassEnd(); }),
          };
        },
        step: (d) => step(d, 'wheel'),
      });
    }
    stage.addEventListener('keydown', (e) => {
      if (!multi() || editing) return;
      const k = e.key;
      if (k === 'ArrowRight' || k === 'PageDown') { e.preventDefault(); step(1, 'keyboard'); }
      else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); step(-1, 'keyboard'); }
      else if (k === 'Home') { e.preventDefault(); const l = visible(); if (l[0]) go(l[0].id, 'keyboard'); }
      else if (k === 'End') { e.preventDefault(); const l = visible(); if (l.length) go(l[l.length - 1].id, 'keyboard'); }
    });
    root.addEventListener('keydown', (e) => {
      if (!e.target.closest('.isb__dots')) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1, 'keyboard'); const d = root.querySelector(`.isb__dot[data-k="sb-dot-${cur}"]`); if (d) d.focus(); }
    });
    /* ------------------------------------------------------------ automatic rotation (never on by default) — pauses for people */
    function kick(ms) { pausedUntil = Math.max(pausedUntil, performance.now() + (ms !== undefined ? ms : cfg.rotate.resume * 1000)); }
    function setupRotation() {
      if (rot) { clearInterval(rot); rot = null; }
      if (!cfg.rotate.on || !multi()) return;
      let last = performance.now();
      rot = setInterval(() => {
        const now = performance.now();
        if (editing || collapsed || busy || document.hidden || (cfg.rotate.pauseHover && hover) || now < pausedUntil || (bp === 'mobile' && !open && cfg.responsive.mobile !== 'hidden' && false)) { last = now; return; }
        if (now - last < cfg.rotate.interval * 1000) return;
        last = now;
        const d = cfg.rotate.direction === 'prev' ? -1 : 1;
        if (!target(d)) { const l = visible(); const first = d > 0 ? l[0] : l[l.length - 1]; if (first && first.id !== cur) go(first.id, 'rotate', d); }   // the end: back to the first
        else step(d, 'rotate');
      }, 250);
    }
    root.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hover = true; });
    root.addEventListener('pointerleave', () => { hover = false; });
    root.addEventListener('pointerdown', (e) => {
      if (cfg.rotate.pauseTouch && e.pointerType !== 'mouse') kick();
      if (cfg.rotate.pauseInteract && M() && M().keeps(e.target)) kick();
    }, true);
    ['input', 'change', 'focusin'].forEach((t) => root.addEventListener(t, () => { if (cfg.rotate.pauseInteract) kick(); }, true));
    /* ------------------------------------------------------------ responsive: desktop / tablet / mobile, collapse, drawer */
    function behaviour() { return cfg.responsive[bp] || 'visible'; }
    function applyBp() {
      const b = behaviour();
      root.dataset.bp = bp;
      root.dataset.behave = b;
      const canCollapse = (bp === 'desktop' && b === 'collapsible') || (bp === 'tablet' && b === 'collapsible');
      const isCompact = bp === 'tablet' && b === 'compact';
      root.dataset.collapsed = String((canCollapse && collapsed) || isCompact);
      toggle.hidden = !canCollapse;
      toggle.setAttribute('aria-expanded', String(!collapsed));
      toggle.setAttribute('aria-label', collapsed ? 'Expand the sidebar' : 'Collapse the sidebar');
      const drawer = bp === 'mobile' || (bp === 'desktop' && b === 'floating');
      root.dataset.drawer = drawer ? (bp === 'mobile' && b === 'full' ? 'full' : 'drawer') : 'off';
      root.dataset.open = String(drawer && open);
      opener.hidden = !drawer || b === 'hidden' || open;
      backdrop.hidden = !(drawer && open);
      closer.hidden = !drawer;
      root.hidden = b === 'hidden' && !editing;
      grip.hidden = !editing || drawer;
      placeNav();
    }
    function setCollapsed(on) { collapsed = !!on; mem.set(`${keyBase}.collapsed`, collapsed ? '1' : null); applyBp(); if (opts.onLayout) opts.onLayout(); }
    function setOpen(on) {
      open = !!on; applyBp();
      if (open) { const f = surface.querySelector('.isb__close'); if (f) f.focus({ preventScroll: true }); }
      else opener.focus({ preventScroll: true });
    }
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false); } });
    function measure() {
      const w = host ? host.getBoundingClientRect().width / (scaleOf(host) || 1) : innerWidth;
      const nb = bpOf(w);
      if (nb !== bp) { bp = nb; if (bp !== 'mobile') open = false; applyBp(); }
    }
    const scaleOf = (el) => { const r = el.getBoundingClientRect(); return el.offsetWidth ? r.width / el.offsetWidth : 1; };
    if (host && typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(() => measure()); ro.observe(host); }
    /* ------------------------------------------------------------ the width grip (editing): drag the inner edge */
    grip.addEventListener('pointerdown', (e) => {
      if (!editing) return;
      e.preventDefault(); e.stopPropagation();
      const k = scaleOf(root) || 1, x0 = e.clientX, w0 = cfg.width, sgn = cfg.position === 'right' ? -1 : 1;
      grip.setPointerCapture(e.pointerId);
      root.classList.add('is-resizing');
      let w = w0;
      const mv = (ev) => { w = Math.round(Math.max(cfg.minWidth, Math.min(cfg.maxWidth, w0 + sgn * (ev.clientX - x0) / k))); root.style.setProperty('--isb-w', `${w}px`); grip.setAttribute('aria-valuenow', String(w)); if (opts.onLayout) opts.onLayout(); };
      const upx = () => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', upx); grip.removeEventListener('pointercancel', upx); root.classList.remove('is-resizing'); if (w !== w0 && opts.onWidth) opts.onWidth(w); };
      grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', upx); grip.addEventListener('pointercancel', upx);
    });
    grip.addEventListener('keydown', (e) => {
      if (!editing || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      const d = (e.key === 'ArrowRight' ? 1 : -1) * (cfg.position === 'right' ? -1 : 1) * (e.shiftKey ? 40 : 8);
      const w = Math.max(cfg.minWidth, Math.min(cfg.maxWidth, cfg.width + d));
      if (w !== cfg.width && opts.onWidth) opts.onWidth(w);
    });

    /* ------------------------------------------------------------ API */
    const sigOf = (c, e) => JSON.stringify([c, e]);
    function update(c, force) {
      const s = sigOf(c, editing);
      cfg = c;
      if (!force && s === lastSig) return;
      lastSig = s;
      build();
    }
    update(cfg, true);
    measure();
    return {
      el: root, opener, backdrop,
      update,
      setEditing(on) { if (!!on === editing) return; editing = !!on; if (editing) open = false; update(cfg, true); },
      go: (id, source) => go(id, source || 'api'),
      next: () => step(1, 'api'), prev: () => step(-1, 'api'),
      current: () => cur,
      open: (on = true) => setOpen(on),
      collapse: (on = true) => setCollapsed(on),
      measure,
      state: () => ({ lite: liteDevice || lessGlass(), frameMs: lastFrameMs, current: cur, bp, behaviour: behaviour(), collapsed: root.dataset.collapsed === 'true', open, busy, rendered: [...rendered], mode: cfg.mode, paused: performance.now() < pausedUntil || hover }),
      destroy() { if (rot) clearInterval(rot); if (detachSwipe) detachSwipe(); if (ro) ro.disconnect(); const home = opts.dockHome && opts.dockHome(); if (opts.dock && home && opts.dock.parentElement !== home) { home.append(opts.dock); opts.dock.classList.remove('mnav--side'); } root.remove(); opener.remove(); backdrop.remove(); },
    };
  }

  global.IniqSidebar = Object.freeze({ MODES, MODE_LABEL, MAX_PANELS, PRESETS, normalize, store, areas, geo, widgetsOn, create, RULES: { TOP, NAV, MOTION, ROTATE, PAGER, RESP, PANEL, TITLE } });
})(window);
