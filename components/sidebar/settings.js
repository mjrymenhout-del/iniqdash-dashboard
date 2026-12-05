/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   Sidebar settings — the graphical editor of app.sidebar (components/sidebar/sidebar.js).
   One popup, sections in a list on the left: General · Appearance · Layout · Panels · Transitions · Navigation · Rotation · Responsive.
   Every value is edited with the shared form (MaisonForm: sliders, switches, colour swatches, the gradient-stop and shadow lists of Widget
   Studio, image upload through IniqDash User Assets); appearance = IniqLook.fields; the transition preview uses IniqMotion — the SAME
   engine and the same settings as the real sidebar, on the user's own panels. Changes are previewed live on the real sidebar (preview);
   Apply hands back the stored form (one undo step for the host); Cancel / Escape restores it.

   IniqSidebarSettings.open({ mount, config (stored app.sidebar | null), section?, current?, pages, renderArea(area, cfg) → Node,
                              takenIds() → Set, preview(stored), onApply(stored), onCancel(), onEditPanel(id) }) → { el, close }
   ========================================================================== */
(function (global) {
  'use strict';
  const S = () => global.IniqSidebar, F = () => global.MaisonForm, LK = () => global.IniqLook, MO = () => global.IniqMotion;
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
  const SECTIONS = [
    ['general', 'General', 'Mode, position and width'],
    ['appearance', 'Appearance', 'Background, glass, border, corners, shadows'],
    ['layout', 'Layout', 'Columns, spacing, header and footer'],
    ['panels', 'Panels', 'Create, order and style panels'],
    ['transitions', 'Transitions', 'Animation, swipe, live preview'],
    ['navigation', 'Navigation', 'Arrows, dots, titles, menu style'],
    ['rotation', 'Automatic rotation', 'Wall tablets'],
    ['responsive', 'Responsive', 'Desktop, tablet, phone'],
  ];
  const MODE_HELP = {
    nav: 'The navigation dock, exactly as before.',
    navwidgets: 'Navigation plus widgets: a clock, weather, quick controls…',
    widgets: 'Widgets only — navigate with the dock elsewhere (top, bottom) or none.',
    panels: 'Several panels of widgets: swipe, arrows or dots switch them.',
    off: 'No sidebar. A side dock is hidden too; a top or bottom dock stays.',
  };
  const ICON = { nav: 'M4 6h16M4 12h10M4 18h7', navwidgets: 'M4 4h6v16H4zM13 4h7v7h-7zM13 14h7v6h-7z', widgets: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    panels: 'M3 5h12v14H3zM17 7h4v10h-4z', off: 'M4 4l16 16M5 5h14v14H5z' };
  const glyph = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '1.8'); p.setAttribute('stroke-linejoin', 'round'); p.setAttribute('stroke-linecap', 'round'); s.append(p); return s; };
  const opts = (pairs) => pairs.map(([value, label]) => ({ value, label }));
  const COLS = () => (global.IniqElements && global.IniqElements.COLOURS) || ['accent', 'text-primary', 'text-secondary', 'surface-primary'];
  const col = (key, label, group, extra = {}) => ({ key, type: 'color', label, group, options: COLS(), custom: true, ...extra });
  const rng = (key, label, group, min, max, unit, d, extra = {}) => ({ key, type: 'range', label, group, min, max, step: 1, unit, get: (c) => { const v = key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), c); return typeof v === 'number' ? v : d; }, ...extra });
  const sel = (key, label, group, pairs, extra = {}) => ({ key, type: 'select', label, group, options: opts(pairs), ...extra });
  const bool = (key, label, group, extra = {}) => ({ key, type: 'boolean', label, group, ...extra });

  /* the form fields of each section (MaisonForm definitions: the draft is the COMPLETE normalized configuration) */
  function fieldsOf(sec, d, pages) {
    const g = sec;
    const panelsOn = (c) => c.mode === 'panels';
    switch (sec) {
      case 'general': return [
        sel('position', 'Position', g, [['left', 'Left'], ['right', 'Right']], { half: true }),
        sel('presentation', 'Presentation', g, [['full', 'Full height, edge to edge'], ['inset', 'Inset (margins)'], ['floating', 'Floating rounded panel']], { half: true }),
        rng('width', 'Width', g, 180, 560, 'px', 320, { help: 'While editing the dashboard you can also drag the sidebar’s edge.' }),
        rng('minWidth', 'Smallest width (edge drag)', g, 160, 560, 'px', 220, { half: true }),
        rng('maxWidth', 'Largest width (edge drag)', g, 180, 640, 'px', 480, { half: true }),
        rng('collapsedWidth', 'Collapsed width', g, 0, 160, 'px', 76, { help: 'Collapsed: icons only (navigation and panels).' }),
        rng('marginTop', 'Top margin', g, 0, 64, 'px', 0, { half: true }), rng('marginBottom', 'Bottom margin', g, 0, 64, 'px', 0, { half: true }),
        rng('marginSide', 'Outside margins', g, 0, 64, 'px', 0, { help: 'Room around the sidebar: with corners and a shadow it floats over the page background.' }),
      ];
      case 'appearance': return LK() ? LK().fields('look', { group: g }) : [];
      case 'layout': return [
        rng('cols', 'Widget columns', g, 1, 4, '', 2, { help: 'Small widgets sit side by side; a widget can take the full width.' }),
        rng('row', 'Row height', g, 8, 80, 'px', 40, { half: true }), rng('gap', 'Widget spacing', g, 0, 32, 'px', 12, { half: true }),
        rng('padding', 'Inside padding', g, 0, 48, 'px', 16, { half: true }), rng('sectionGap', 'Space between header, panels and footer', g, 0, 48, 'px', 14, { half: true }),
        sel('valign', 'Vertical alignment of the content', g, [['top', 'Top'], ['center', 'Centre'], ['bottom', 'Bottom']], { half: true }),
        sel('scroll', 'Scrolling', g, [['panel', 'Each panel scrolls'], ['whole', 'The whole sidebar scrolls'], ['none', 'No scrolling']], { half: true }),
        sel('nav.place', 'Navigation', g, [['header', 'Above the panels (header)'], ['footer', 'Below the panels (footer)'], ['panel', 'Inside a panel'], ['outside', 'Outside the sidebar (the dock)']],
          { when: (c) => c.mode !== 'widgets', help: 'Phones keep their own top or bottom navigation.' }),
        { key: 'nav.panel', type: 'select', label: 'Panel with the navigation', group: g, optionsFrom: (c) => c.panels.map((p) => ({ value: p.id, label: p.name })), get: (c) => c.nav.panel || (c.panels[0] && c.panels[0].id), when: (c) => c.nav.place === 'panel' && c.mode !== 'widgets' },
      ];
      case 'transitions': return [
        sel('motion.effect', 'Animation', g, (MO() ? MO().EFFECTS : ['slide']).map((e) => [e, MO() ? MO().EFFECT_LABEL[e] : e])),
        rng('motion.duration', 'Duration', g, 0, 2000, 'ms', 420, { when: (c) => c.motion.effect !== 'none' }),
        sel('motion.easing', 'Easing', g, Object.keys(MO() ? MO().EASINGS : { smooth: 1 }).map((e) => [e, MO() ? MO().EASING_LABEL[e] : e]), { when: (c) => c.motion.effect !== 'none' }),
        sel('motion.sensitivity', 'Swipe sensitivity', g, [['low', 'Low — fewer accidental swipes'], ['normal', 'Normal'], ['high', 'High — the lightest touch']], { half: true }),
        rng('motion.threshold', 'Swipe distance to change panel', g, 10, 60, '%', 25, { half: true }),
        bool('motion.loop', 'Continuous looping (after the last panel comes the first)', g),
        bool('motion.mouse', 'Drag with the mouse', g, { half: true }), bool('motion.wheel', 'Trackpad swipe', g, { half: true }),
        sel('motion.lighten', 'Glass on slower devices', g, [['auto', 'Pause the blur during a panel change when the device cannot keep it smooth'], ['never', 'Always keep the full glass effect']],
          { help: 'Measured on each device. At rest the glass always looks the same; only the change between panels is affected.' }),
      ];
      case 'navigation': return [
        sel('pager.style', 'Panel switcher', g, [['dots', 'Dots'], ['arrows', 'Arrows'], ['both', 'Dots and arrows'], ['titles', 'Panel titles'], ['swipe', 'Swipe only']],
          { help: 'Swipe only: the arrows stay for the keyboard and screen readers (they appear when focused).', when: panelsOn }),
        sel('pager.arrowPos', 'Arrow position', g, [['sides', 'Beside the panel'], ['top', 'Top bar'], ['bottom', 'Bottom bar']], { half: true, when: (c) => panelsOn(c) && ['arrows', 'both'].includes(c.pager.style) }),
        rng('pager.arrowSize', 'Arrow size', g, 20, 56, 'px', 30, { half: true, when: (c) => panelsOn(c) && ['arrows', 'both'].includes(c.pager.style) }),
        col('pager.arrowColor', 'Arrow colour', g, { when: (c) => panelsOn(c) && ['arrows', 'both'].includes(c.pager.style) }),
        col('pager.arrowBg', 'Arrow background', g, { when: (c) => panelsOn(c) && ['arrows', 'both'].includes(c.pager.style) }),
        rng('pager.arrowOpacity', 'Arrow opacity', g, 0, 100, '%', 80, { when: (c) => panelsOn(c) && ['arrows', 'both'].includes(c.pager.style) }),
        sel('pager.dotPos', 'Dots position', g, [['top', 'Top'], ['bottom', 'Bottom']], { half: true, when: (c) => panelsOn(c) && ['dots', 'both'].includes(c.pager.style) }),
        rng('pager.dotSize', 'Dot size', g, 4, 18, 'px', 8, { half: true, when: (c) => panelsOn(c) && ['dots', 'both'].includes(c.pager.style) }),
        rng('pager.dotGap', 'Dot spacing', g, 2, 20, 'px', 8, { when: (c) => panelsOn(c) && ['dots', 'both'].includes(c.pager.style) }),
        col('pager.dotOn', 'Active dot', g, { when: (c) => panelsOn(c) && ['dots', 'both'].includes(c.pager.style) }),
        col('pager.dotOff', 'Other dots', g, { when: (c) => panelsOn(c) && ['dots', 'both'].includes(c.pager.style) }),
        sel('pager.titlePos', 'Title position', g, [['top', 'Top'], ['bottom', 'Bottom']], { half: true, when: (c) => panelsOn(c) && c.pager.style === 'titles' }),
        rng('pager.titleSize', 'Title size', g, 10, 28, 'px', 14, { half: true, when: (c) => panelsOn(c) && c.pager.style === 'titles' }),
        col('pager.titleColor', 'Title colour', g, { when: (c) => panelsOn(c) && c.pager.style === 'titles' }),
        bool('pager.number', 'Show the panel number (2 / 5)', g, { when: panelsOn }),
        { key: 'start', type: 'select', label: 'Default panel', group: g, optionsFrom: (c) => c.panels.map((p) => ({ value: p.id, label: p.name })), get: (c) => c.start || (c.panels[0] && c.panels[0].id), when: panelsOn },
        sel('remember', 'When the dashboard opens', g, [['last', 'Show the panel used last (this device)'], ['default', 'Always show the default panel']], { when: panelsOn }),
        sel('nav.direction', 'Menu direction', g, [['column', 'Vertical list'], ['row', 'Horizontal row']], { half: true, when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' }),
        sel('nav.layout', 'Menu items', g, [['both', 'Icons and text'], ['icons', 'Icons only'], ['text', 'Text only']], { half: true, when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' }),
        sel('nav.align', 'Menu alignment', g, [['start', 'Start'], ['center', 'Centre'], ['end', 'End']], { half: true, when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' }),
        rng('nav.iconSize', 'Menu icon size', g, 14, 40, 'px', 22, { half: true, when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' }),
        rng('nav.gap', 'Menu item spacing', g, 0, 24, 'px', 4, { half: true, when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' }),
        rng('nav.radius', 'Menu item corners', g, 0, 32, 'px', 12, { when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' }),
        sel('nav.indicator', 'Active page indicator', g, [['pill', 'Background'], ['ring', 'Outline'], ['bar', 'Bar'], ['dot', 'Dot'], ['none', 'Colour only']], { when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' }),
        col('nav.active', 'Active item colour', g, { when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' }),
        col('nav.inactive', 'Other items colour', g, { when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' }),
        col('nav.activeBg', 'Active item background', g, { when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' && c.nav.indicator === 'pill' }),
        col('nav.hoverBg', 'Hover background', g, { when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' }),
        col('nav.itemBg', 'Button background', g, { when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside', help: 'Every menu button (the active one uses Active item background).' }),
        col('nav.itemBorder', 'Button border', g, { when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' }),
        col('nav.activeBorder', 'Active button border', g, { when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' }),
        rng('nav.labelSize', 'Label size', g, 10, 22, 'px', 14, { half: true, optional: true, auto: 'Automatic', when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' && c.nav.layout !== 'icons' }),
        rng('nav.labelWeight', 'Label weight', g, 300, 800, '', 600, { half: true, optional: true, auto: 'Automatic', when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' && c.nav.layout !== 'icons' }),
        rng('nav.itemHeight', 'Button height', g, 28, 80, 'px', 44, { half: true, optional: true, auto: 'Automatic', when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' }),
        col('nav.menuBg', 'Menu background', g, { when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside', help: 'The block behind all the menu buttons.' }),
        rng('nav.menuPad', 'Menu padding', g, 0, 24, 'px', 0, { half: true, when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' }),
        rng('nav.menuRadius', 'Menu corners', g, 0, 32, 'px', 14, { half: true, optional: true, auto: 'Automatic', when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' }),
        // each page's label in the menu: its own text, or (empty) the page's name
        ...(pages || []).map((pg) => ({ key: `nav.labels.${pg.id}`, type: 'text', label: `Menu label · ${pg.name}`, group: g, optional: true, maxLength: 40, placeholder: pg.name,
          when: (c) => c.mode !== 'widgets' && c.nav.place !== 'outside' && c.nav.layout !== 'icons', help: pg === pages[0] ? 'Empty: the page’s name. Icons and labels only show when Menu items includes text.' : undefined })),
      ];
      case 'rotation': return [
        bool('rotate.on', 'Rotate the panels automatically', g, { help: 'Off by default. It never interrupts someone using the sidebar.' }),
        rng('rotate.interval', 'Every', g, 5, 600, 's', 30, { when: (c) => c.rotate.on }),
        sel('rotate.direction', 'Direction', g, [['next', 'Forwards'], ['prev', 'Backwards']], { half: true, when: (c) => c.rotate.on }),
        rng('rotate.resume', 'Resume after an interaction', g, 0, 120, 's', 10, { half: true, when: (c) => c.rotate.on }),
        bool('rotate.pauseHover', 'Pause while the mouse is over the sidebar', g, { when: (c) => c.rotate.on }),
        bool('rotate.pauseTouch', 'Pause after a touch', g, { when: (c) => c.rotate.on }),
        bool('rotate.pauseInteract', 'Pause while a control is being used (sliders, thermostats…)', g, { when: (c) => c.rotate.on }),
      ];
      case 'responsive': return [
        sel('responsive.desktop', 'Desktop (960 px and wider)', g, [['visible', 'Always visible'], ['collapsible', 'Collapsible (a button)'], ['floating', 'Floating — opens over the page'], ['hidden', 'Hidden']]),
        sel('responsive.tablet', 'Tablet (560–959 px)', g, [['visible', 'Always visible'], ['compact', 'Compact (icons)'], ['collapsible', 'Collapsible'], ['hidden', 'Hidden']]),
        rng('responsive.tabletWidth', 'Tablet width', g, 180, 560, 'px', 320, { optional: true, auto: 'Same as desktop', when: (c) => ['visible', 'collapsible'].includes(c.responsive.tablet) }),
        sel('responsive.mobile', 'Phone (narrower than 560 px)', g, [['drawer', 'Slide-out drawer'], ['full', 'Full-screen panel'], ['hidden', 'Hidden']], { help: 'The phone keeps its own navigation; a button opens the sidebar.' }),
        rng('responsive.mobileWidth', 'Drawer width', g, 200, 560, 'px', 340, { optional: true, auto: 'Automatic', when: (c) => c.responsive.mobile === 'drawer' }),
      ];
      default: return [];
    }
  }

  let openNow = null;
  function open(o) {
    if (openNow) openNow.close(false);
    const Sb = S();
    let d = Sb.normalize(o.config || { mode: 'nav' }).config;
    const first = JSON.stringify(Sb.store(d));
    let sec = SECTIONS.some(([k]) => k === o.section) ? o.section : 'general', form = null, pvStop = null, panelSel = o.current && d.panels.some((p) => p.id === o.current) ? o.current : (d.panels[0] && d.panels[0].id);
    const push = () => { if (o.preview) o.preview(Sb.store(d)); };
    const dlg = h('dialog', { class: 'sbs', 'data-k': 'sb-settings-dialog', 'aria-labelledby': 'sbs-title' });
    const nav = h('nav', { class: 'sbs__nav', 'aria-label': 'Sidebar settings sections' });
    const body = h('div', { class: 'sbs__body', 'data-k': 'sb-settings-body' });
    const head = h('header', { class: 'sbs__head' }, [
      h('div', {}, [h('h2', { id: 'sbs-title', class: 'sbs__title', text: 'Sidebar' }), h('p', { class: 'sbs__sub', text: 'Navigation, widgets and swipeable panels — previewed live on your dashboard.' })]),
      h('button', { type: 'button', class: 'sbs__x', 'data-k': 'sb-settings-close', 'aria-label': 'Close without applying', onclick: () => close(false) }, glyph('M6 6l12 12M18 6L6 18')),
    ]);
    const foot = h('footer', { class: 'sbs__foot' }, [
      h('span', { class: 'sbs__state', 'data-k': 'sb-settings-state' }),
      h('button', { type: 'button', class: 'ed-btn', 'data-k': 'sb-settings-cancel', onclick: () => close(false) }, h('span', { text: 'Cancel' })),
      h('button', { type: 'button', class: 'ed-btn ed-btn--primary', 'data-k': 'sb-settings-apply', onclick: () => close(true) }, h('span', { text: 'Apply' })),
    ]);
    dlg.append(head, h('div', { class: 'sbs__main' }, [nav, body]), foot);
    dlg.dataset.side = d.position === 'left' ? 'right' : 'left';            // the dialog sits opposite the sidebar, so the preview stays visible
    o.mount.append(dlg);
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(false); });
    function drawNav() {
      nav.replaceChildren(...SECTIONS.map(([k, t, hint]) => {
        const off = d.mode === 'nav' && k !== 'general' || (d.mode !== 'panels' && ['transitions', 'rotation'].includes(k)) || d.mode === 'off' && k !== 'general';
        return h('button', { type: 'button', class: 'sbs__navb', 'data-k': `sb-sec-${k}`, 'aria-current': k === sec ? 'true' : null, 'data-off': off ? '' : null, onclick: () => go(k) },
          [h('b', { text: t }), h('small', { text: off ? (d.mode === 'nav' || d.mode === 'off' ? 'Choose a widget mode first' : 'Multi-panel mode only') : hint })]);
      }));
    }
    function go(k) { sec = k; draw(); body.scrollTop = 0; }
    function changed(c) { d = c; push(); state(); if (sec === 'general' || sec === 'layout' || sec === 'navigation') drawNav(); }
    function state() { const st = foot.querySelector('.sbs__state'); st.textContent = JSON.stringify(Sb.store(d)) === first ? 'No changes' : 'Unapplied changes — previewed on the dashboard'; }
    function formFor(k, extra = []) {
      if (!F()) return h('p', { text: 'Settings form not loaded' });
      form = F().create({ type: { fields: fieldsOf(k, d, o.pages), groups: [[k, (SECTIONS.find((x) => x[0] === k) || [])[1], ''], ...extra] }, config: d, onChange: (c) => changed(c) });
      return form.el;
    }
    function draw() {
      if (pvStop) { pvStop(); pvStop = null; }
      drawNav();
      body.replaceChildren();
      const T = SECTIONS.find((x) => x[0] === sec);
      body.append(h('h3', { class: 'sbs__h', text: T[1] }));
      if (sec === 'general') body.append(modeCards(), formFor('general'));
      else if (sec === 'appearance') body.append(presetRow(), formFor('appearance'));
      else if (sec === 'layout') body.append(formFor('layout'), regionsNote());
      else if (sec === 'panels') body.append(panelManager());
      else if (sec === 'transitions') body.append(previewBox(), formFor('transitions'));
      else body.append(formFor(sec));
      if (d.mode === 'nav' && sec !== 'general') body.prepend(h('p', { class: 'sbs__warn', text: 'Traditional navigation shows the dock only. Choose “Navigation and widgets”, “Widgets only” or “Multi-panel sidebar” under General to use these settings.' }));
      state();
    }
    function modeCards() {
      const box = h('div', { class: 'sbs__modes', role: 'radiogroup', 'aria-label': 'Sidebar mode' });
      Sb.MODES.forEach((m) => box.append(h('button', { type: 'button', role: 'radio', class: 'sbs__mode', 'data-k': `sb-mode-${m}`, 'aria-checked': String(d.mode === m), onclick: () => {
        d = { ...d, mode: m };
        if (m === 'widgets') d.nav = { ...d.nav };
        push(); draw();
      } }, [h('span', { class: 'sbs__mode-ic' }, glyph(ICON[m])), h('b', { text: Sb.MODE_LABEL[m] }), h('small', { text: MODE_HELP[m] })])));
      return box;
    }
    function presetRow() {
      return h('div', { class: 'sbs__presets' }, [h('span', { class: 'sbs__label', text: 'Start from a preset — every value stays editable below' }),
        h('div', { class: 'sbs__prow' }, Object.entries(Sb.PRESETS).map(([k, p]) => {
          const sw = h('span', { class: 'sbs__pswatch' });
          if (LK()) LK().apply(sw, p.patch.look, { theme: 'var(--nav-bg)' });
          return h('button', { type: 'button', class: 'sbs__preset', 'data-k': `sb-preset-${k}`, onclick: () => { d = Sb.normalize(Sb.store({ ...d, ...structuredClone(p.patch) })).config; push(); draw(); } }, [sw, h('span', { text: p.label })]);
        }))]);
    }
    function regionsNote() {
      return h('div', { class: 'sbs__note' }, [h('b', { text: 'Header and footer' }), h('p', { text: 'They stay in place while the panels change — a clock, the date, a security status or quick controls. Edit them like a panel.' }),
        h('div', { class: 'sbs__row' }, ['header', 'footer'].map((k) => h('button', { type: 'button', class: 'ed-btn', 'data-k': `sb-edit-${k}`, disabled: d.mode === 'nav' || d.mode === 'off' ? true : null, onclick: () => editArea(k) }, h('span', { text: `Edit the ${k} (${d[k].items.length} widget${d[k].items.length === 1 ? '' : 's'})` }))))]);
    }
    function editArea(id) { close(true); if (o.onEditPanel) o.onEditPanel(id); }
    /* ------------------------------------------------------------ PANEL MANAGER: visual cards (preview, name, widgets, default, visible) */
    const uid = (base) => { const taken = new Set(d.panels.map((p) => p.id)); let i = d.panels.length + 1, id = `${base}-${i}`; while (taken.has(id)) id = `${base}-${++i}`; return id; };
    function freshItems(items) {
      const taken = o.takenIds ? o.takenIds() : new Set(); d.panels.forEach((p) => p.items.forEach((x) => taken.add(x.id))); ['header', 'footer'].forEach((k) => d[k].items.forEach((x) => taken.add(x.id)));
      const map = new Map();
      const out = items.map((x) => { const y = structuredClone(x), base = x.id.replace(/-\d+$/, ''); let n = 2, id = `${base}-${n}`; while (taken.has(id)) id = `${base}-${++n}`; taken.add(id); map.set(x.id, id); y.id = id; return y; });
      out.forEach((y) => { if (y.parent && map.has(y.parent)) y.parent = map.get(y.parent); });
      return out;
    }
    const setPanels = (list, pick) => { d = { ...d, panels: list }; if (d.start && !list.some((p) => p.id === d.start)) d.start = null; if (d.nav.panel && !list.some((p) => p.id === d.nav.panel)) d.nav = { ...d.nav, panel: null }; if (pick) panelSel = pick; push(); draw(); };
    function panelManager() {
      const wrap = h('div', { class: 'sbs__pm' });
      if (d.mode !== 'panels') wrap.append(h('p', { class: 'sbs__warn', text: d.mode === 'nav' || d.mode === 'off' ? 'Choose a widget mode under General first.' : 'One panel is shown in this mode. Choose “Multi-panel sidebar” to switch between several.' }));
      const grid = h('div', { class: 'sbs__cards', role: 'list', 'data-k': 'sb-panel-cards' });
      let dragFrom = null;
      d.panels.forEach((p, i) => {
        const pv = h('div', { class: 'sbs__pv', 'aria-hidden': 'true' });
        drawThumb(pv, p);
        const name = h('input', { type: 'text', class: 'sbs__pname', value: p.name, maxlength: '60', 'data-k': `sb-pname-${p.id}`, 'aria-label': 'Panel name',
          onchange: (e) => { const v = e.target.value.trim().replace(/[<>]/g, ''); if (!v) { e.target.value = p.name; return; } setPanels(d.panels.map((x) => (x.id === p.id ? { ...x, name: v } : x))); } });
        const isDef = (d.start || d.panels[0].id) === p.id;
        const btn = (k, label, d0, fn, extra = {}) => h('button', { type: 'button', class: `sbs__ib${extra.danger ? ' sbs__ib--danger' : ''}`, 'data-k': `sb-p${k}-${p.id}`, title: label, 'aria-label': `${label}: ${p.name}`, ...(extra.pressed !== undefined ? { 'aria-pressed': String(extra.pressed) } : {}), disabled: extra.disabled ? true : null, onclick: fn }, glyph(d0));
        const del = btn('del', 'Delete panel', 'M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13', () => {
          if (d.panels.length < 2) return;
          const n = p.items.length;
          if (n && del.dataset.armed !== '1') { del.dataset.armed = '1'; del.classList.add('is-armed'); del.title = `Delete “${p.name}” and its ${n} widget${n === 1 ? '' : 's'}? Click again (Undo restores it after Apply)`; tip.textContent = del.title; tip.hidden = false; return; }
          setPanels(d.panels.filter((x) => x.id !== p.id), panelSel === p.id ? d.panels[Math.max(0, i - 1)].id : panelSel);
        }, { danger: true, disabled: d.panels.length < 2 });
        const tip = h('p', { class: 'sbs__tip', role: 'alert', hidden: true });
        const card = h('div', { class: `sbs__card${panelSel === p.id ? ' is-sel' : ''}${p.hidden ? ' is-hidden' : ''}`, role: 'listitem', draggable: 'true', 'data-k': `sb-pcard-${p.id}`, 'data-panel': p.id }, [
          h('button', { type: 'button', class: 'sbs__pvb', 'aria-label': `Select ${p.name}`, onclick: () => { panelSel = p.id; draw(); } }, pv),
          h('div', { class: 'sbs__pmeta' }, [name, h('span', { class: 'sbs__pcount', text: `${i + 1} · ${p.items.length} widget${p.items.length === 1 ? '' : 's'}${isDef ? ' · default' : ''}${p.hidden ? ' · hidden' : ''}` })]),
          h('div', { class: 'sbs__pact' }, [
            btn('up', 'Move earlier', 'M15 6l-6 6 6 6', () => { if (!i) return; const l = d.panels.slice(); [l[i - 1], l[i]] = [l[i], l[i - 1]]; setPanels(l); }, { disabled: !i }),
            btn('down', 'Move later', 'M9 6l6 6-6 6', () => { if (i >= d.panels.length - 1) return; const l = d.panels.slice(); [l[i + 1], l[i]] = [l[i], l[i + 1]]; setPanels(l); }, { disabled: i >= d.panels.length - 1 }),
            btn('default', 'Default panel', 'M12 4l2.4 5 5.6.6-4.2 3.8 1.2 5.6L12 16l-5 3 1.2-5.6L4 9.6 9.6 9z', () => { d = { ...d, start: p.id }; push(); draw(); }, { pressed: isDef }),
            btn('vis', p.hidden ? 'Show panel' : 'Hide panel', p.hidden ? 'M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A9.8 9.8 0 0121 12a17 17 0 01-2.2 3M6.6 6.6A17 17 0 003 12s3.6 7 9 7a9 9 0 004-1' : 'M3 12s3.6-7 9-7 9 7 9 7-3.6 7-9 7-9-7-9-7zM12 9a3 3 0 100 6 3 3 0 000-6z',
              () => { if (!p.hidden && d.panels.filter((x) => !x.hidden).length < 2) return; setPanels(d.panels.map((x) => (x.id === p.id ? { ...x, hidden: !p.hidden } : x))); }, { pressed: !p.hidden }),
            btn('dup', 'Duplicate panel', 'M8 8h12v12H8zM4 16V4h12', () => { if (d.panels.length >= Sb.MAX_PANELS) return; const cp = { ...structuredClone(p), id: uid('panel'), name: `${p.name} copy`.slice(0, 60), items: freshItems(p.items) }; const l = d.panels.slice(); l.splice(i + 1, 0, cp); setPanels(l, cp.id); }, { disabled: d.panels.length >= Sb.MAX_PANELS }),
            btn('edit', 'Edit widgets', 'M4 20h4L19 9l-4-4L4 16v4z', () => editArea(p.id), { disabled: d.mode === 'nav' || d.mode === 'off' }),
            del,
          ]), tip]);
        card.addEventListener('dragstart', (e) => { dragFrom = i; card.classList.add('is-drag'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', p.id); } catch (x) { /* ignore */ } });
        card.addEventListener('dragend', () => card.classList.remove('is-drag'));
        card.addEventListener('dragover', (e) => { if (dragFrom === null) return; e.preventDefault(); card.classList.add('is-over'); });
        card.addEventListener('dragleave', () => card.classList.remove('is-over'));
        card.addEventListener('drop', (e) => { e.preventDefault(); card.classList.remove('is-over'); if (dragFrom === null || dragFrom === i) return; const l = d.panels.slice(); const [m] = l.splice(dragFrom, 1); l.splice(i, 0, m); dragFrom = null; setPanels(l); });
        grid.append(card);
      });
      const add = h('button', { type: 'button', class: 'sbs__card sbs__card--add', 'data-k': 'sb-panel-add', disabled: d.panels.length >= Sb.MAX_PANELS ? true : null, onclick: () => {
        const id = uid('panel'); setPanels([...d.panels, { id, name: `Panel ${d.panels.length + 1}`, lookMode: 'inherit', padding: null, gap: null, align: 'top', title: { show: false, align: 'start', size: 16, color: null }, look: null, items: [] }], id);
      } }, [glyph('M12 5v14M5 12h14'), h('span', { text: 'New panel' })]);
      grid.append(add);
      wrap.append(h('p', { class: 'sbs__hint', text: 'Drag the cards (or use the arrows) to change the order. Each panel keeps its own widgets and may have its own look.' }), grid);
      const p = d.panels.find((x) => x.id === panelSel) || d.panels[0];
      if (p) wrap.append(panelForm(p));
      return wrap;
    }
    function drawThumb(box, p) {
      const w = d.width, n = h('div', { class: 'sbs__thumb', style: `width:${w}px; --isb-gap:${d.gap}px` });
      const look = p.lookMode === 'own' ? p.look : p.lookMode === 'override' ? (LK() ? LK().merge(d.look, p.look) : p.look) : d.look;
      if (LK()) LK().apply(n, look, { theme: 'var(--nav-bg)' });
      if (p.items.length && o.renderArea) { try { n.append(o.renderArea(p, d)); } catch (e) { /* preview only */ } }
      else n.append(h('p', { class: 'sbs__thumb-empty', text: p.name }));
      box.append(n);
      requestAnimationFrame(() => { const k = Math.min(1, (box.clientWidth || 150) / w); n.style.transform = `scale(${k})`; });
    }
    /** one panel's own settings: name, icon, look (inherit / override / own), padding, spacing, alignment, title */
    function panelForm(p) {
      const i = d.panels.indexOf(p), pre = `panels.${i}`, g = 'panel';
      const fields = [
        { key: `${pre}.icon`, type: 'mdi', label: 'Icon (collapsed sidebar)', group: g },
        sel(`${pre}.lookMode`, 'Appearance', g, [['inherit', 'Same as the sidebar'], ['override', 'Change some properties'], ['own', 'Its own background and style']]),
        ...(LK() ? LK().fields(`${pre}.look`, { group: g, inherit: true }).map((f) => ({ ...f, when: (c) => c.panels[i] && c.panels[i].lookMode !== 'inherit' && (!f.when || f.when(c)) })) : []),
        rng(`${pre}.padding`, 'Padding', g, 0, 48, 'px', d.padding, { half: true, optional: true, auto: 'Sidebar' }),
        rng(`${pre}.gap`, 'Widget spacing', g, 0, 32, 'px', d.gap, { half: true, optional: true, auto: 'Sidebar' }),
        sel(`${pre}.align`, 'Content alignment', g, [['top', 'Top'], ['center', 'Centre'], ['bottom', 'Bottom']]),
        bool(`${pre}.title.show`, 'Show the panel title above its widgets', g),
        sel(`${pre}.title.align`, 'Title alignment', g, [['start', 'Start'], ['center', 'Centre'], ['end', 'End']], { half: true, when: (c) => c.panels[i] && c.panels[i].title.show }),
        rng(`${pre}.title.size`, 'Title size', g, 10, 32, 'px', 16, { half: true, when: (c) => c.panels[i] && c.panels[i].title.show }),
        col(`${pre}.title.color`, 'Title colour', g, { when: (c) => c.panels[i] && c.panels[i].title.show }),
      ];
      const f = F().create({ type: { fields, groups: [[g, `Panel “${p.name}”`, 'Its own look, spacing and title — leave “Same as the sidebar” for a uniform sidebar.']] }, config: d, onChange: (c) => { d = c; push(); state(); const card = body.querySelector(`[data-panel="${CSS.escape(p.id)}"] .sbs__pv`); if (card) { card.replaceChildren(); drawThumb(card, d.panels[i]); } } });
      const box = h('div', { class: 'sbs__pform', 'data-k': `sb-pform-${p.id}` }, [f.el]);
      return box;
    }
    /* ------------------------------------------------------------ TRANSITION PREVIEW: the real engine, the user's own panels */
    function previewBox() {
      const stage = h('div', { class: 'sbs__pvstage', 'data-k': 'sb-pv-stage', tabindex: '0', 'aria-label': 'Animation preview: swipe, or use the buttons' });
      const list = d.panels.filter((p) => !p.hidden);
      const slides = (list.length >= 2 ? list : [...list, { id: 'pv-b', name: 'Next panel', items: [], lookMode: 'inherit' }, { id: 'pv-c', name: 'Third panel', items: [], lookMode: 'inherit' }]).slice(0, 5)
        .map((p, i) => { const s = h('div', { class: 'sbs__slide', 'data-i': String(i), hidden: i ? true : null }); drawThumb(s, p); return s; });
      stage.append(...slides);
      let cur = 0, auto = null;
      const label = h('span', { class: 'sbs__pvlabel', 'data-k': 'sb-pv-label' });
      const setLabel = () => { label.textContent = `${cur + 1} / ${slides.length}`; };
      const opts1 = (dir) => ({ effect: d.motion.effect, duration: d.motion.duration, easing: d.motion.easing, dir });
      const stepPv = (dir) => {
        const n = cur + dir; let j = n;
        if (n < 0 || n >= slides.length) { if (!d.motion.loop && !auto) return null; j = (n + slides.length) % slides.length; }
        const from = slides[cur]; cur = j; setLabel();
        return MO() ? MO().run(stage, from, slides[j], opts1(dir)) : null;
      };
      const detach = MO() ? MO().swipe(stage, { axis: 'x', mouse: true, threshold: d.motion.threshold / 100, sensitivity: d.motion.sensitivity,
        begin: (dir) => { let j = cur + dir; if (j < 0 || j >= slides.length) { if (!d.motion.loop) return null; j = (j + slides.length) % slides.length; }
          const sc = MO().scrub(stage, slides[cur], slides[j], { ...opts1(dir), effect: d.motion.effect === 'none' ? 'slide' : d.motion.effect });
          return { set: (x) => sc.set(x), commit: () => { cur = j; setLabel(); return sc.commit(); }, cancel: () => sc.cancel() }; } }) : null;
      const playB = h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'sb-pv-play', 'aria-pressed': 'false', onclick: () => {
        if (auto) { clearInterval(auto); auto = null; playB.setAttribute('aria-pressed', 'false'); playB.firstChild.textContent = 'Play'; return; }
        stepPv(1); auto = setInterval(() => stepPv(1), Math.max(900, d.motion.duration + 700)); playB.setAttribute('aria-pressed', 'true'); playB.firstChild.textContent = 'Stop'; } }, h('span', { text: 'Play' }));
      stage.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); stepPv(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); stepPv(-1); } });
      pvStop = () => { if (auto) clearInterval(auto); if (detach) detach(); };
      setLabel();
      return h('div', { class: 'sbs__pvbox' }, [
        h('div', { class: 'sbs__pvhead' }, [h('b', { text: 'Live preview' }), h('span', { class: 'sbs__pvnote', text: list.length >= 2 ? 'Your panels, with the settings below — swipe it, or use the buttons.' : 'Add a second panel to preview your own panels.' })]),
        stage,
        h('div', { class: 'sbs__pvbar' }, [
          h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'sb-pv-prev', onclick: () => stepPv(-1) }, h('span', { text: '‹ Previous' })), label,
          h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'sb-pv-next', onclick: () => stepPv(1) }, h('span', { text: 'Next ›' })), playB]),
      ]);
    }
    function close(apply) {
      if (pvStop) { pvStop(); pvStop = null; }
      if (dlg.open) dlg.close();
      dlg.remove();
      openNow = null;
      if (apply) { const out = Sb.store(d); if (JSON.stringify(out) !== first || !o.config) { if (o.onApply) o.onApply(out); } else if (o.onCancel) o.onCancel(); }
      else if (o.onCancel) o.onCancel();
    }
    draw();
    dlg.showModal();
    openNow = { el: dlg, close, draft: () => d };
    return openNow;
  }
  global.IniqSidebarSettings = Object.freeze({ open, SECTIONS, fieldsOf, current: () => openNow });
})(window);
