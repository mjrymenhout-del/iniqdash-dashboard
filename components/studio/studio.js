/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   Widget Studio — PROOF OF CONCEPT (docs/WIDGET-STUDIO-POC.md). A HOST: it composes a widget from the shared component foundation and
   knows no component itself.
     COMPONENTS  the palette: IniqComponents.composable() — every registered component a host can place (registry-driven)
     CANVAS      the INSIDE of one widget: a fixed logical design size; drawn by the widget RUNTIME itself (MaisonStudioWidget.create —
                 the same code the dashboard uses), with an editor-only selection layer on top (never part of the widget)
     PROPERTIES  the component's BOX (x · y · w · h, logical px — Studio's own) and its configuration: the SHARED editor builder of that
                 component (IniqComponents.editor(type)(compose.editor)) + its preview data fields, in the shared form (MaisonForm)
     HOME ASSISTANT  each component's own binding (IniqBinding.fields(compose) — built from what the component declares it can consume
                 and report; Studio names no component and no domain)
     WIDGET      the definition's LIBRARY metadata (name, collection — chosen or created here —, category, description, gallery icon) — shown while no
                 component is selected
   The model it edits is a MY WIDGETS DEFINITION (components/studio/library.js, server/StudioWidgets.php): { meta, canvas, components:
   [{ id, type, x, y, w, h, config, data, binding? }] } — saved server-side as a reusable definition (its stable id is the server's), then
   added to any dashboard from the gallery (in its collection and category). An older Studio widget saved as a dashboard item (the proof of
   concept) can still be opened: saving it makes it a definition and that item an instance of it (opts.adopt).

   IniqStudio.open({ mount, library (IniqStudioLibrary), categories: [[id, name]…], collections() → [{ id, name }] (the ones a widget may
     belong to), createCollection(name) → Promise<{ ok, collection }>, legacy() → [{ id, name, config }], adopt(itemId, defId),
     scope, builtins }) → { close(), save(), state(), select(id) }
   ========================================================================== */
(function (global) {
  'use strict';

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
  const GROUP_TITLE = { animation: 'Playback', content: 'Content', presentation: 'Presentation', icon: 'Icon', look: 'Appearance', appearance: 'Appearance', image: 'Image', data: 'Preview value', item: 'Properties',
    widget: 'Widget', ha: 'Data', format: 'Value', range: 'Range', arc: 'Arc', ticks: 'Ticks', marker: 'Marker', face: 'Face', typo: 'Text', surface: 'Background', slider: 'Appearance' };
  const META0 = { collection: '', category: 'controls', description: '', icon: 'mdi:widgets' };
  const CANVAS = { w: 360, h: 240 };
  const CANVAS_LIMITS = { min: 40, max: 2000 };            // logical px (the server's limits)
  const CLIP = { items: null, from: null };                 // Studio's clipboard (this page): copied elements, and the design they came from
  const clone = (v) => structuredClone(v);

  /* ---------------------------------------------------------------- THE SNAP ENGINE (the canvas's — never a component's): it works on
     component BOXES only ({ x, y, w, h } in LOGICAL canvas px), so every composable component — today's and any future one — takes part
     without being known. Order: the proposed box (already logical) → SMART alignment (canvas edges / centres, other boxes' edges /
     centres: the nearest line within T logical px wins) → else the GRID → minimum size → the canvas. Guides: the lines the result is
     aligned on (editor-only, never stored).
       snapBox(box, { mode: 'move' | 'resize', others: [box…], canvas: { w, h }, grid: px, useGrid, useSmart, min: { w, h }, T })
         → { x, y, w, h, guides: [{ axis: 'x' | 'y', at }] }
       move:   the box's start / centre / end on each axis snap to a target line; resize: its right / bottom EDGE (the corner handle). */
  const SNAP_T = 5;
  function snapBox(box, { mode = 'move', others = [], canvas = CANVAS, grid = 8, useGrid = true, useSmart = true, min = { w: 1, h: 1 }, T = SNAP_T } = {}) {
    const b = { x: box.x, y: box.y, w: box.w, h: box.h };
    const axes = [['x', 'w', canvas.w], ['y', 'h', canvas.h]];
    const targets = (p, z, full) => (useSmart ? [0, full / 2, full, ...others.flatMap((o) => [o[p], o[p] + o[z] / 2, o[p] + o[z]])] : []);
    const nearest = (lines, ts) => { let best = null; lines.forEach((l) => ts.forEach((t) => { const d = t - l; if (Math.abs(d) <= T && (!best || Math.abs(d) < Math.abs(best))) best = d; })); return best; };
    const g = Math.max(1, grid);
    axes.forEach(([p, z, full]) => {
      const ts = targets(p, z, full), mn = z === 'w' ? min.w : min.h;
      if (mode === 'move') {
        const d = nearest([b[p], b[p] + b[z] / 2, b[p] + b[z]], ts);
        if (d !== null) b[p] += d; else if (useGrid) b[p] = Math.round(b[p] / g) * g;
        b[p] = Math.round(Math.max(0, Math.min(full - b[z], b[p])));            // inside the canvas — never resized by moving
      } else {
        const d = nearest([b[p] + b[z]], ts);
        if (d !== null) b[z] += d; else if (useGrid) b[z] = Math.round(b[z] / g) * g;
        b[z] = Math.round(Math.max(mn, Math.min(full - b[p], b[z])));            // its minimum, and inside the canvas
      }
    });
    // the guides: every target line the result is exactly on (its start / centre / end; resize: its moving edge)
    const guides = [];
    if (useSmart) axes.forEach(([p, z, full]) => {
      const lines = mode === 'move' ? [b[p], b[p] + b[z] / 2, b[p] + b[z]] : [b[p] + b[z]];
      [...new Set(targets(p, z, full))].forEach((t) => { if (lines.some((l) => Math.abs(l - t) <= 0.5)) guides.push({ axis: p, at: t }); });
    });
    return { ...b, guides };
  }

  function open({ mount, library = global.IniqStudioLibrary, categories = [], collections = () => [], createCollection = null, legacy = () => [], adopt = null, scope = 'studio', builtins = [], draft = null, onSaved = null,
    actions = [] }) {
    let lastCollection = '';                                       // a new widget starts in the collection used last (else the user's first)
    // design packages are offered only where the server can install them (not in the hosted public demo, not without PHP's zip extension)
    // (hidden only once the server has answered — engine() is null until the library's first refresh)
    const canInstallPkg = () => !!(library && library.installPackage && !document.querySelector('meta[name="iniqdash-demo-session"]')
      && !(library.engine && library.engine() !== null && library.packagesAvailable && !library.packagesAvailable()));
    const meta0 = () => ({ ...META0, collection: lastCollection || ((collections().find((c) => c.user) || {}).id || '') });
    const IC = global.IniqComponents, W = global.MaisonStudioWidget, Form = global.MaisonForm, BIND = global.IniqBinding;
    // src: what is open — a definition { kind: 'def', id, revision }, an older dashboard item { kind: 'item', id }, or null (new)
    let def = null, src = null, sel = null, dirty = false, widget = null, form = null, formFor = null;
    let multi = new Set();                                         // the SELECTION (sel: its primary — the one the Properties show)
    // an entity's state / attributes arrived: a component whose entity was just chosen takes its defaults (its binding layer's), the form
    // shows the entity's real values
    const offAttrs = BIND && BIND.onAttributes ? BIND.onAttributes(() => {
      // every component waiting for its slot's preview entity (mapped before the preview was known) settles now — not only the selected one
      let changed = false;
      list().forEach((x) => { if (x.binding && x.binding.auto && BIND.settle && BIND.settle(x, IC.get(x.type).compose)) { changed = true; updateNode(x); } });
      if (changed) { touch(); if (formFor) { formFor = null; drawProps(); } return; }
      if (form && formFor) form.refresh(); }) : null;
    // the canvas's EDITING aids (Studio session preferences — never part of the widget)
    const aids = { show: true, grid: 8, snapGrid: true, snapSmart: true };

    /* ---- chrome: ONE compact toolbar (icons with tooltips, in groups) · the CANVAS toolbar (arrange · grid · snap) · the canvas with a
       floating LAYERS panel · the PROPERTIES of the selected element. Adding an element, opening a widget and the widget's own settings are
       popups (components/studio/gallery.js and the settings popup below): the canvas keeps the room. */
    const G = global.IniqStudioGallery;
    const ico = (name, cls = 'wst__ic') => (G && G.icon ? G.icon(name, cls) : h('span', { class: cls, 'aria-hidden': 'true' }));
    const tbtn = (k, icon, label, onclick, o = {}) => h('button', { type: 'button', class: `wst__tb${o.text ? ' wst__tb--text' : ''}${o.cls ? ` ${o.cls}` : ''}`, 'data-k': k, title: o.tip || label, 'aria-label': label,
      ...(o.pressed !== undefined ? { 'aria-pressed': String(o.pressed) } : {}), ...(o.disabled ? { disabled: true } : {}), onclick }, [ico(icon), o.text ? h('span', { text: o.text }) : null]);
    const status = h('span', { class: 'wst__status', role: 'status', 'aria-live': 'polite', 'data-k': 'wst-status' });
    const msgs = h('div', { class: 'wst__msgs', 'data-k': 'wst-msgs', role: 'status', 'aria-live': 'polite', hidden: true });
    const nameIn = h('input', { type: 'text', class: 'wst__name', maxlength: '60', 'aria-label': 'Widget name', title: 'Widget name', 'data-k': 'wst-name', oninput: () => { if (def) { def.name = nameIn.value; touch(); if (wsOpen) paintSettingsName(); } } });
    const btnOpen = tbtn('wst-widget-open', 'mdi:view-grid-outline', 'Open a widget', () => openWidgetGallery(), { text: 'Widgets', tip: 'Open a widget from your library…' });
    const btnNew = tbtn('wst-new', 'mdi:plus-box-outline', 'Create blank widget', () => askSwitch(() => blank()), { tip: 'Create a blank widget' });
    const btnAdd = tbtn('wst-add-open', 'mdi:plus', 'Add element', () => openAddGallery(), { text: 'Add element', cls: 'wst__tb--add', tip: 'Add an element to the canvas…' });
    const btnSettings = tbtn('wst-settings', 'mdi:cog-outline', 'Widget settings', () => openSettings(), { tip: 'Widget settings — name, canvas, entity bindings, each copy…' });
    const LAYERS_KEY = 'iq.studio.layers';
    let layersOpen = false; try { layersOpen = localStorage.getItem(LAYERS_KEY) === '1'; } catch (e) { layersOpen = false; }
    const btnLayers = tbtn('wst-layers-open', 'mdi:layers-outline', 'Layers', () => setLayers(!layersOpen), { pressed: layersOpen, tip: 'Show or hide the Layers panel' });
    const btnUndo = tbtn('wst-undo', 'mdi:undo', 'Undo', () => undo(), { tip: 'Undo (Ctrl / ⌘ + Z)', disabled: true });
    const btnRedo = tbtn('wst-redo', 'mdi:redo', 'Redo', () => redo(), { tip: 'Redo (Ctrl / ⌘ + Shift + Z)', disabled: true });
    const btnPreview = tbtn('wst-preview', 'mdi:eye-outline', 'Preview', () => setPreview(dlg.dataset.preview !== 'on'), { pressed: false, tip: 'Preview: the widget as a dashboard shows it (no selection, no grid; its controls answer)' });
    // the COLLECTION the open widget is saved in — always visible next to its name; click to choose another or create one
    const btnColl = h('button', { type: 'button', class: 'wst__chip wst__collchip', 'data-k': 'wst-collection-chip', title: 'The collection this widget is saved in — click to change',
      onclick: () => { if (def) askSaveDetails({ change: true }); } }, [ico('mdi:folder-outline'), h('span', { class: 'wst__collname' })]);
    function paintColl() {
      const c = def && collections().find((x) => x.id === def.meta.collection);
      btnColl.hidden = !def; btnColl.querySelector('.wst__collname').textContent = c ? c.name : 'No collection';
      btnColl.classList.toggle('is-missing', !!def && !c);
    }
    // extra header actions an edition adds (e.g. "Add to dashboard" in Home Assistant): { k, label, icon, tip, onClick(api) }
    const extra = (Array.isArray(actions) ? actions : []).map((a) => tbtn(a.k, a.icon || 'mdi:plus', a.label, () => a.onClick(api), { text: a.label, tip: a.tip || a.label, cls: 'wst__tb--extra' }));
    const btnSave = h('button', { type: 'button', class: 'ed-btn ed-btn--primary wst__save', 'data-k': 'wst-save', title: 'Save (in Add to dashboard)', onclick: () => doSave() }, [ico('mdi:content-save-outline'), h('span', { text: 'Save' })]);
    const btnClose = h('button', { type: 'button', class: 'wst__tb wst__tb--text', 'data-k': 'wst-close', title: 'Close Widget Studio', 'aria-label': 'Close', onclick: () => askSwitch(() => close(), { verb: 'close Widget Studio' }) }, [ico('mdi:close'), h('span', { text: 'Close' })]);
    const layers = h('ol', { class: 'wst__layers', 'data-k': 'wst-layers', 'aria-label': 'Layers (top first): click to select, Shift + click to add to the selection' });
    const board = h('div', { class: 'wst__board', 'data-k': 'wst-board' });
    if (global.MaisonTheme) global.MaisonTheme.scope(board);        // the widget drawn in the dashboard's active theme (components/theme)
    const layer = h('div', { class: 'wst__layer', 'data-k': 'wst-layer', tabindex: '-1', 'aria-label': 'Canvas: click a component to select it, Delete removes it' });
    const viewport = h('div', { class: 'wst__viewport' }, [board]);
    const selHost = h('div', { class: 'wst__selhost' }), guideHost = h('div', { class: 'wst__guides', 'data-k': 'wst-guides' });
    layer.append(selHost, guideHost);
    const tog = (k, icon, label, tip, on) => h('button', { type: 'button', class: 'wst__tg', 'data-k': k, title: tip, 'aria-label': tip, 'aria-pressed': String(on), onclick: (e) => setAid(k, e.currentTarget) }, [ico(icon), h('span', { text: label })]);
    /* ARRANGE (the selection): align · distribute · stack · group · copy / paste — boxes only, never a component's configuration */
    const ARR = [['wst-align-left', 'Align left', 'mdi:align-horizontal-left', () => align('left')], ['wst-align-center', 'Align centres (horizontally)', 'mdi:align-horizontal-center', () => align('center')],
      ['wst-align-right', 'Align right', 'mdi:align-horizontal-right', () => align('right')], ['wst-align-top', 'Align top', 'mdi:align-vertical-top', () => align('top')],
      ['wst-align-middle', 'Align middles (vertically)', 'mdi:align-vertical-center', () => align('middle')], ['wst-align-bottom', 'Align bottom', 'mdi:align-vertical-bottom', () => align('bottom')], null,
      ['wst-dist-h', 'Distribute horizontally (equal gaps)', 'mdi:distribute-horizontal-center', () => distribute('x')], ['wst-dist-v', 'Distribute vertically (equal gaps)', 'mdi:distribute-vertical-center', () => distribute('y')],
      ['wst-stack-h', 'Stack in a row (one grid step apart)', 'mdi:view-column-outline', () => stack('x')], ['wst-stack-v', 'Stack in a column (one grid step apart)', 'mdi:view-agenda-outline', () => stack('y')], null,
      ['wst-group', 'Group (move and select together)', 'mdi:group', () => group()], ['wst-ungroup', 'Ungroup', 'mdi:ungroup', () => ungroup()], null,
      ['wst-copy', 'Copy the selection (Ctrl / ⌘ + C)', 'mdi:content-copy', () => copySel()], ['wst-paste', 'Paste (Ctrl / ⌘ + V)', 'mdi:content-paste', () => paste()]];
    const arrange = h('div', { class: 'wst__arrange', role: 'group', 'aria-label': 'Arrange the selection', 'data-k': 'wst-arrange' },
      ARR.map((a) => (a ? h('button', { type: 'button', class: 'wst__tg wst__ar', 'data-k': a[0], title: a[1], 'aria-label': a[1], onclick: a[3] }, ico(a[2])) : h('span', { class: 'wst__sep', 'aria-hidden': 'true' }))));
    const zoomLbl = h('span', { class: 'wst__zoom', 'data-k': 'wst-zoom', title: 'Canvas zoom (fits the window)' });
    const tools = h('div', { class: 'wst__tools', role: 'toolbar', 'aria-label': 'Canvas tools' }, [arrange, h('span', { class: 'wst__grow' }),
      h('div', { class: 'wst__aids', role: 'group', 'aria-label': 'Grid and snapping' }, [
        tog('wst-grid', 'mdi:grid', 'Grid', 'Show the grid', aids.show),
        h('span', { class: 'wst__seg', role: 'group', 'aria-label': 'Grid size (logical px)' }, [4, 8, 12, 16].map((n) => h('button', { type: 'button', class: 'wst__tg wst__tg--n', 'data-k': 'wst-gsize', 'data-size': String(n), title: `Grid ${n} px`, 'aria-pressed': String(n === aids.grid), onclick: () => setGrid(n) }, h('span', { text: String(n) })))),
        h('span', { class: 'wst__sep', 'aria-hidden': 'true' }),
        tog('wst-snap-grid', 'mdi:magnet', 'Snap', 'Snap to the grid', aids.snapGrid), tog('wst-snap-smart', 'mdi:vector-polyline', 'Guides', 'Snap to other elements (smart guides)', aids.snapSmart),
        h('span', { class: 'wst__help', tabindex: '0', title: 'Alt: no snapping · arrows: 1 px · Shift + arrows: a grid step · Shift + click: add to the selection · Shift + resize: scale', 'aria-label': 'Keyboard and mouse tips' }, ico('mdi:help-circle-outline'))]),
      zoomLbl]);

    function setAid(k, btn) {
      const key = { 'wst-grid': 'show', 'wst-snap-grid': 'snapGrid', 'wst-snap-smart': 'snapSmart' }[k];
      aids[key] = !aids[key]; btn.setAttribute('aria-pressed', String(aids[key])); paintGrid();
    }
    function setGrid(n) { aids.grid = n; tools.querySelectorAll('[data-k=wst-gsize]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.size) === n))); paintGrid(); }
    /** the grid: a CSS background of the selection layer, in LOGICAL px (it scales with the canvas) — no element per line */
    function paintGrid() { layer.dataset.grid = aids.show ? 'on' : 'off'; layer.style.setProperty('--wst-grid', `${aids.grid}px`); }
    paintGrid();
    const props = h('div', { class: 'wst__props', 'data-k': 'wst-props' });
    /* the LAYERS panel floats over the canvas (left), opened from the toolbar — never a permanent column */
    const layersPanel = h('aside', { class: 'wst__lpanel', 'data-k': 'wst-layers-panel', 'aria-label': 'Layers', hidden: !layersOpen }, [
      h('div', { class: 'wst__lphead' }, [ico('mdi:layers-outline'), h('b', { text: 'Layers' }), h('small', { class: 'wst__lpn', 'data-k': 'wst-layers-count' }),
        h('button', { type: 'button', class: 'wst__tb wst__tb--sm', 'data-k': 'wst-layers-close', title: 'Hide Layers', 'aria-label': 'Hide Layers', onclick: () => setLayers(false) }, ico('mdi:close'))]), layers]);
    function setLayers(on) { layersOpen = !!on; layersPanel.hidden = !layersOpen; dlg.classList.toggle('has-layers', layersOpen); requestAnimationFrame(() => zoom()); btnLayers.setAttribute('aria-pressed', String(layersOpen)); try { localStorage.setItem(LAYERS_KEY, layersOpen ? '1' : '0'); } catch (e) { /* private mode */ } }
    function setPreview(on) { dlg.dataset.preview = on ? 'on' : 'off'; btnPreview.setAttribute('aria-pressed', String(!!on)); status.textContent = on ? 'Preview — click Preview again to keep designing' : (dirty ? 'Unsaved changes' : ''); }
    const grp = (kids, cls = '') => h('div', { class: `wst__tgrp${cls ? ` ${cls}` : ''}` }, kids);
    const dlg = h('dialog', { class: 'wst', 'aria-label': 'Widget Studio', 'data-preview': 'off' }, [
      h('div', { class: 'wst__head', role: 'toolbar', 'aria-label': 'Widget Studio' }, [
        h('h2', { class: 'wst__title' }, [ico('mdi:widgets', 'wst__logo'), h('span', { text: 'Widget Studio' })]),
        grp([btnOpen, btnNew, nameIn, btnColl], 'wst__tgrp--doc'), grp([btnAdd, btnSettings, btnLayers]), grp([btnUndo, btnRedo]), grp([btnPreview]),
        status, grp([...extra, btnSave, btnClose], 'wst__tgrp--end')]),
      msgs,
      h('div', { class: 'wst__body' }, [
        h('main', { class: 'wst__col wst__col--c' }, [tools, viewport, layersPanel]),
        h('aside', { class: 'wst__col wst__col--r', 'aria-label': 'Properties' }, [props]),
      ]),
    ]);
    dlg.classList.toggle('has-layers', layersOpen);
    dlg.addEventListener('close', () => dlg.remove());
    if (global.MaisonConfigure && global.MaisonConfigure.guard) global.MaisonConfigure.guard(dlg);   // backdrop: nothing; Escape: close
    (mount || document.body).append(dlg);
    dlg.showModal();

    /* ---- the ADD ELEMENT gallery: every COMPOSABLE registered component (nothing listed here by name is required: an element not in this
       map goes to its foundation category, else "Other"), each with a miniature drawn by the REAL runtime from its own starting
       configuration. Click adds it in the middle of the canvas and selects it; dragging a card onto the canvas drops it there. */
    const EL_GROUPS = IC.GALLERY_GROUPS || [];
    const elIcon = (type) => ((IC.galleryOf && IC.galleryOf(type)) || {}).icon || 'mdi:shape-outline';
    let gallery = null;
    function elementItems() {
      // an element may offer PRESETS (e.g. Animation: one card per animation, and "Upload your own") — each its own card, added with
      // that starting configuration (key "<type>|<preset id>")
      const presetItems = IC.composable().filter((d) => typeof d.compose.presets === 'function').flatMap((d) => {
        const c = d.compose, b = c.box || { w: 120, h: 60 }, g = (IC.galleryOf && IC.galleryOf(d.id)) || {};
        let list = []; try { list = c.presets() || []; } catch (e) { list = []; }
        return list.map((p) => ({ key: `${d.id}|${p.id}`, name: p.name, desc: p.sub || '', group: p.group || g.group || 'other', icon: p.icon || (p.upload ? 'mdi:upload' : g.icon),
          attrs: { 'data-type': d.id, 'data-preset': p.id }, aspect: b.w / b.h, filter: { group: p.group || g.group || 'other' }, search: `${d.id} ${p.search || p.name}`,
          preview: p.upload ? null : (box) => G.thumb(box, { canvas: { w: b.w, h: b.h }, components: [{ id: `${d.id}-1`, name: 'Preview', type: d.id, x: 0, y: 0, w: b.w, h: b.h,
            config: { ...clone(c.initial ? c.initial() : c.defaults), ...clone(p.config || {}) }, data: clone(c.data || {}) }] }, `el:${d.id}:${p.id}`) }));
      });
      return [...IC.composable().filter((d) => typeof d.compose.presets !== 'function').map((d) => {
        const c = d.compose, b = c.box || { w: 120, h: 60 }, g = (IC.galleryOf && IC.galleryOf(d.id)) || { group: 'other', icon: 'mdi:shape-outline', drawn: true };
        return { key: d.id, name: d.name, desc: (d.capabilities || []).slice(0, 3).join(' · '), group: g.group, icon: g.icon,
          attrs: { 'data-type': d.id }, aspect: b.w / b.h, filter: { group: g.group }, search: `${d.id} ${d.category}`,
          // the MINIATURE: the element's own starting configuration drawn by the real runtime (a sample picture where it starts without one)
          preview: g.drawn === false ? null : (box) => G.thumb(box, { canvas: { w: b.w, h: b.h }, components: [{ id: `${d.id}-1`, name: 'Preview', type: d.id, x: 0, y: 0, w: b.w, h: b.h,
            config: { ...clone(c.initial ? c.initial() : c.defaults), ...(g.sample || {}) }, data: clone(c.data || {}) }] }, `el:${d.id}`) };
      }), ...presetItems];
    }
    /** a gallery key → [type, the preset's starting configuration] (a preset that UPLOADS first asks for the file) */
    async function presetOf(key) {
      const [type, pid] = String(key).split('|'), d = IC.get(type);
      if (!d || !d.compose) return null;
      if (!pid) return { type, config: null };
      const pre = (d.compose.presets ? d.compose.presets() || [] : []).find((x) => x.id === pid);
      if ((pid === '__upload' || (pre && pre.upload)) && typeof d.compose.uploadPreset === 'function') {   // uploads, or creates first (e.g. the animation editor)
        const r = await d.compose.uploadPreset(pid);
        if (!r) return null;
        if (r.error) { status.textContent = r.error; return null; }
        return { type, config: r.config };
      }
      const p = (d.compose.presets() || []).find((x) => x.id === pid);
      return p ? { type, config: p.config || null } : null;
    }
    async function addKey(key, at = null) { const r = await presetOf(key); if (r) add(r.type, at, r.config); }
    function openAddGallery() {
      if (!G) return;
      closeOverlays(); closeSettings();
      gallery = G.open({ host: dlg, k: 'wst-gallery', cardK: 'wst-add', title: 'Add element', intro: 'Click an element to add it — or drag it onto the canvas.', searchPlaceholder: 'Search elements — e.g. gauge, text, slider',
        items: elementItems(), groups: EL_GROUPS, filters: [{ id: 'group', label: 'Category', chips: true, options: EL_GROUPS }], remember: 'studio-elements',
        onPick: (it, e, g) => { g.close(); addKey(it.key); }, onClose: () => { gallery = null; },
        onDragStart: (it, e) => { e.dataTransfer.setData('text/x-iq-component', it.key); e.dataTransfer.effectAllowed = 'copy'; return true; } });
    }
    function closeOverlays() { if (gallery) gallery.close(); gallery = null; if (wgallery) wgallery.close(); wgallery = null; }

    /* ---- the WIDGET gallery (the toolbar's Widgets): every saved design with a thumbnail drawn from the SAVED definition, its collection and
       category, grouped by collection; the one open now marked; same names told apart (collection, package, date, id). Opening another
       widget with unsaved changes asks first (Save · Discard · Cancel). */
    let wgallery = null;
    let catNewer = {};                    // the online gallery: installed package id → its newer version there (read when the gallery opens)
    const CAT = () => global.IniqStudioCatalog && library && library.catalogAvailable && library.catalogAvailable() && !document.querySelector('meta[name="iniqdash-demo-session"]');
    async function readCatalogUpdates() {
      if (!CAT()) return;
      let r; try { r = await library.catalog(false); } catch (e) { r = null; }
      // the installed packages (which widget came with which): HA reads them on demand, the standalone library with its first refresh
      try { if (library.loadPackages) await library.loadPackages(); else if (library.engine && library.engine() === null && library.refresh) await library.refresh(); } catch (e) { /* shown without */ }
      catNewer = {}; ((r && r.ok && r.packages) || []).forEach((p) => { if (p.update) catNewer[p.id] = p.version; });
      const n = Object.keys(catNewer).length, b = wgallery && wgallery.el.querySelector('[data-k="wst-wg-catalog"]');
      if (b) { b.querySelector('.iqsg__bcount')?.remove(); if (n) b.append(h('span', { class: 'iqsg__bcount', 'data-k': 'wst-wg-catalog-updates', title: `${n} update${n === 1 ? '' : 's'} available`, text: String(n) })); }
      if (wgallery) wgallery.refresh(widgetItems());
    }
    function openCatalog() {
      global.IniqStudioCatalog.open({ host: dlg, library, onStatus: (t) => { status.textContent = t; },
        onInstalled: () => { refreshPick(); if (wgallery) wgallery.refresh(widgetItems()); readCatalogUpdates(); } });
    }
    const fmtDate = (iso) => { const d = new Date(iso || 0); return Number.isFinite(d.getTime()) && d.getTime() > 0 ? d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : ''; };
    function widgetItems() {
      const defs = library ? library.list() : [], cols = collections(), items0 = legacy().filter((w) => w.config && !w.config.definition);
      const colName = (id) => (cols.find((c) => c.id === id) || {}).name || (id === 'iniqdash' ? 'IniqDash' : 'Other collection');
      const catName = (id) => (categories.find(([c]) => c === id) || [])[1] || id || '';
      const same = {}; defs.forEach((w) => { const n = String(w.definition.meta.name || '').trim().toLowerCase(); same[n] = (same[n] || 0) + 1; });
      const out = defs.map((w) => {
        const m = w.definition.meta, cv = w.definition.canvas || { w: 1, h: 1 }, pk = library.packageOf ? library.packageOf(w.id) : null, dup = same[String(m.name || '').trim().toLowerCase()] > 1;
        return { key: `def:${w.id}`, name: m.name || '(unnamed)', sub: `${colName(m.collection)} · ${catName(m.category)}`, desc: m.description || '', group: m.collection || 'other', icon: m.icon,
          current: !!(src && src.kind === 'def' && src.id === w.id), updated: w.updated, aspect: cv.w / cv.h, filter: { collection: m.collection || 'other', category: m.category || '' },
          badges: [...(pk ? [`${pk.name} ${pk.version}`] : []), ...(pk && catNewer[pk.id] ? [{ text: `Update to ${catNewer[pk.id]}`, kind: 'update' }] : []), ...(dup ? [`Changed ${fmtDate(w.updated)}`, `id …${w.id.slice(-4)}`] : [])],
          title: `${m.name} — ${colName(m.collection)}${dup ? ` · saved ${fmtDate(w.updated)} · id ${w.id}` : ''}`,
          preview: (box) => G.thumb(box, w.definition, `w:${w.id}:${w.revision}`) };
      });
      items0.forEach((w) => out.push({ key: `item:${w.id}`, name: w.name || w.id, sub: 'Older Studio widget on this dashboard', group: '__legacy', icon: 'mdi:widgets', current: !!(src && src.kind === 'item' && src.id === w.id),
        filter: { collection: '__legacy', category: '' }, aspect: (w.config.canvas || CANVAS).w / (w.config.canvas || CANVAS).h, preview: (box) => G.thumb(box, { canvas: w.config.canvas || CANVAS, components: w.config.components || [] }, null) }));
      return out;
    }
    function openWidgetGallery() {
      if (!G) return;
      closeOverlays(); closeSettings();
      const cols = collections(), defs = library ? library.list() : [];
      const usedCols = cols.filter((c) => defs.some((w) => w.definition.meta.collection === c.id));
      const groupsW = [...usedCols.map((c) => [c.id, c.name]), ...(defs.some((w) => w.definition.meta.collection === 'iniqdash') && !usedCols.some((c) => c.id === 'iniqdash') ? [['iniqdash', 'IniqDash']] : []), ['__legacy', 'Older Studio widgets on this dashboard']];
      const pkIn = h('input', { type: 'file', accept: '.zip,application/zip', hidden: true, 'data-k': 'wst-wg-install-input', onchange: async () => {
        const f = pkIn.files && pkIn.files[0]; pkIn.value = ''; if (!f) return;
        let r = await library.installPackage(f);
        if (r.error === 'already_installed' && global.confirm && global.confirm(`Version ${r.installed} is already installed. Install it again (changes to its widgets are replaced)?`)) r = await library.installPackage(f, true);
        status.textContent = r.ok ? `${r.package.name} ${r.package.version} ${r.action}.` : r.error === 'pictures_unsupported' ? `Not installed: this package brings its own pictures (${r.detail}), which this edition cannot store yet. Packages without own pictures install fully.` : `Not installed (${r.error}${r.detail ? `: ${r.detail}` : ''}).`;
        if (wgallery) wgallery.refresh(widgetItems());
        if (r.ok && r.widgets.length) askSwitch(() => { closeOverlays(); load(`def:${r.widgets[0].id}`); status.textContent = `${r.package.name} ${r.package.version} ${r.action}.`; });
      } });
      dlg.append(pkIn);
      wgallery = G.open({ host: dlg, k: 'wst-wgallery', cardK: 'wst-wcard', title: 'Open a widget', intro: `${defs.length} widget${defs.length === 1 ? '' : 's'} in your library — click one to edit it.`,
        searchPlaceholder: 'Search widgets by name', items: widgetItems(), groups: groupsW, views: ['grid', 'list'], sorts: [['name', 'Name'], ['recent', 'Recently changed']], remember: 'studio-widgets',
        filters: [{ id: 'collection', label: 'Collection', options: [...usedCols.map((c) => [c.id, c.name])] }, { id: 'category', label: 'Category', options: categories.map(([id, n]) => [id, n]) }],
        empty: 'No widget matches — create a blank widget or install a design package.',
        actions: [{ k: 'wst-wg-new', label: 'Create blank widget', icon: 'mdi:plus-box-outline', primary: true, onClick: () => askSwitch(() => { closeOverlays(); blank(); }) },
          { k: 'wst-wg-import', label: 'Import…', icon: 'mdi:import', title: 'Import a widget file (.json) or a design package (.zip) exported from IniqDash',
            onClick: () => importFiles((t) => { status.textContent = t; }, (id) => askSwitch(() => { closeOverlays(); load(`def:${id}`); })) },
          ...(CAT() ? [{ k: 'wst-wg-catalog', label: 'Online gallery', icon: 'mdi:storefront-outline', title: 'Ready-made designs to install — and updates for the ones you installed', onClick: () => openCatalog() }] : []),
          ...(canInstallPkg() ? [{ k: 'wst-wg-install', label: 'Install design package…', icon: 'mdi:package-variant-closed', onClick: () => pkIn.click() }] : []),
          ...(global.IniqWidgetManager ? [{ k: 'wst-wg-manage', label: 'Manage…', icon: 'mdi:folder-open-outline', title: 'Manage widgets: collections, delete, design packages', onClick: () => { closeOverlays(); global.IniqWidgetManager.open({ mount: document.body, onChange: () => refreshPick() }); } }] : [])],
        onPick: (it) => { if (it.current) { closeOverlays(); return; } askSwitch(() => { closeOverlays(); load(it.key); }); }, onClose: () => { wgallery = null; pkIn.remove(); } });
      readCatalogUpdates();
    }
    /** IMPORT — one entry point for both export formats of either edition: a widget file (.json, "iniqdash-studio-widgets" v1, from
        Export…) or a design package (.zip, v2, from Export package…, where this edition installs packages). Nothing existing is replaced:
        imported widgets are added (a package update replaces only that package's own widgets). report(text) shows the outcome;
        opened(id) is called with the first imported widget. */
    function importFiles(report, opened) {
      const zipOk = !!(library && library.installPackage) && canInstallPkg();
      const inp = h('input', { type: 'file', accept: zipOk ? '.json,.zip,application/json,application/zip' : '.json,application/json', hidden: true, 'data-k': 'wst-import-input', onchange: async () => {
        const f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
        if (/\.zip$/i.test(f.name) || f.type === 'application/zip') {
          if (!zipOk) { report('Not imported: design packages (.zip) cannot be installed here — export the widget as a widget file (.json) instead.'); return; }
          report('Installing the design package…');
          let r = await library.installPackage(f);
          if (r.error === 'already_installed' && global.confirm && global.confirm(`Version ${r.installed} is already installed. Install it again (changes to its widgets are replaced)?`)) r = await library.installPackage(f, true);
          if (!r.ok) { report(r.error === 'engine_too_old' ? `Not installed: it needs Widget Studio engine ${r.required} (this one has ${r.current}).` : r.error === 'downgrade' ? `Not installed: a newer version (${r.installed}) is installed.`
            : r.error === 'already_installed' ? `Not installed: version ${r.installed} is already installed.` : r.error === 'pictures_unsupported' ? `Not installed: this package brings its own pictures (${r.detail}), which this edition cannot store yet. Packages without own pictures install fully.` : `Not installed (${r.error}${r.detail ? `: ${r.detail}` : ''}).`); return; }
          refreshPick(); if (r.widgets.length && opened) await opened(r.widgets[0].id);
          report(`${r.package.name} ${r.package.version} ${r.action}: ${r.widgets.map((w) => w.name).join(', ')}.`);
          return;
        }
        if (f.size > 2_000_000) { report('Not imported: the file is too large.'); return; }
        let data = null; try { data = JSON.parse(await f.text()); } catch (e) { report('Not imported: this is not a widget file (.json).'); return; }
        const r = await library.importFile(data, (def && def.meta && def.meta.collection) || lastCollection || null);
        if (r.error === 'not_a_studio_file') { report('Not imported: this is not an IniqDash widget file. Use a file made with Export… in Widget Studio.'); return; }
        refreshPick(); if (r.imported.length && opened) await opened(r.imported[0].id);
        report(`${r.imported.length} widget${r.imported.length === 1 ? '' : 's'} imported${r.failed.length ? ` · ${r.failed.length} refused (${r.failed.map((x) => `${x.name}: ${x.error}`).join('; ')})` : ''}.`);
      } });
      dlg.append(inp); inp.click();
    }
    /** SAVE DETAILS — the widget's NAME and COLLECTION, asked only when a save would otherwise fail (no name, no valid collection) or when
        the header's collection chip is clicked. There is always a sensible default: the collection used last, the user's first one, or —
        when there is none yet — a new "My widgets", created on Save. A collection can be created right here and is selected at once.
        Cancel or a failure keeps the widget and every unsaved change as they are. → Promise<boolean> (true: details set) */
    const DEFAULT_COLLECTION = 'My widgets';
    function askSaveDetails({ change = false } = {}) {
      return new Promise((resolve) => {
        const cols = collections(), users = cols.filter((c) => c.user);
        const cur = cols.find((c) => c.id === def.meta.collection) || cols.find((c) => c.id === lastCollection) || users[0] || null;
        const NEW = '__new';
        const nameF = h('input', { type: 'text', class: 'ef-input wst__sdname', maxlength: '60', value: (def.name || '').trim() || 'My widget', 'data-k': 'wst-sd-name', 'aria-label': 'Widget name' });
        const sel = h('select', { class: 'ef-select', 'data-k': 'wst-sd-collection', 'aria-label': 'Collection' }, [
          ...cols.map((c) => h('option', { value: c.id, text: c.name })),
          h('option', { value: NEW, text: users.length ? '+ New collection…' : `${DEFAULT_COLLECTION} (new)` })]);
        sel.value = cur ? cur.id : NEW;
        const newF = h('input', { type: 'text', class: 'ef-input', maxlength: '60', value: users.length ? '' : DEFAULT_COLLECTION, placeholder: 'New collection name — e.g. Living room', 'data-k': 'wst-sd-newname', 'aria-label': 'New collection name' });
        const newRow = h('label', { class: 'wst__sdrow' }, [h('span', { text: 'New collection' }), newF]);
        const err = h('p', { class: 'wst__sderr', role: 'alert', 'data-k': 'wst-sd-error' });
        const sync = () => { newRow.hidden = sel.value !== NEW; if (!newRow.hidden && !newF.value) newF.focus(); };
        sel.addEventListener('change', sync);
        const finish = (ok) => { box.remove(); resolve(ok); };
        const go = async () => {
          const n = nameF.value.trim();
          if (!n) { err.textContent = 'Give the widget a name'; nameF.focus(); return; }
          let colId = sel.value;
          if (colId === NEW) {
            const cn = newF.value.trim();
            if (!cn) { err.textContent = 'Give the new collection a name'; newF.focus(); return; }
            const same = collections().find((c) => c.name.toLowerCase() === cn.toLowerCase());
            if (same) colId = same.id;
            else {
              if (!createCollection) { err.textContent = 'A collection cannot be created here — choose an existing one'; return; }
              okBtn.disabled = true; err.textContent = 'Creating the collection…';
              const r = await createCollection(cn);
              okBtn.disabled = false;
              if (!r || !r.ok) { err.textContent = r && r.error === 'name_invalid' ? 'Use plain text for the collection name, 1–60 characters' : `The collection was not created (${(r && (r.detail || r.error)) || 'no answer'}) — your widget is unchanged`; return; }
              colId = r.collection.id;
            }
          }
          def.name = n; nameIn.value = n; def.meta.collection = colId; lastCollection = colId;
          if (wsOpen) { try { paintSettingsName(); } catch (e) { /* settings closed */ } }
          touch(); finish(true);
        };
        const okBtn = h('button', { type: 'button', class: 'ed-btn ed-btn--sm ed-btn--primary', 'data-k': 'wst-sd-save', onclick: go }, h('span', { text: change ? 'Done' : 'Save widget' }));
        const box = h('div', { class: 'wst__ask-wrap', 'data-k': 'wst-save-details' }, h('div', { class: 'wst__ask wst__sd', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Save widget' }, [
          h('div', { class: 'wst__askh' }, [ico('mdi:content-save-outline'), h('b', { text: change ? 'Collection' : 'Save widget' })]),
          h('p', { text: change ? 'Collections group your widgets — in the widget list and when you add one to a dashboard.'
            : 'Choose a name and the collection to keep it in. Collections group your widgets — in the widget list and when you add one to a dashboard.' }),
          h('label', { class: 'wst__sdrow' }, [h('span', { text: 'Name' }), nameF]),
          h('label', { class: 'wst__sdrow' }, [h('span', { text: 'Collection' }), sel]), newRow, err,
          h('div', { class: 'wst__acts wst__acts--end' }, [
            h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-sd-cancel', onclick: () => { if (!change) status.textContent = 'Not saved — your changes are kept'; finish(false); } }, h('span', { text: 'Cancel' })), okBtn])]));
        box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); go(); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); } });
        dlg.append(box); sync();
        (change ? sel : nameF).focus(); if (!change) nameF.select();
      });
    }
    /** UNSAVED CHANGES before switching away (another widget, a blank one, closing): Save · Discard · Cancel */
    function askSwitch(go, { verb = 'leave this widget' } = {}) {
      const risky = def && dirty && (src || list().length);
      if (!risky) { go(); return; }
      const box = h('div', { class: 'wst__ask-wrap', 'data-k': 'wst-switch' }, h('div', { class: 'wst__ask', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': 'Unsaved changes' }, [
        h('div', { class: 'wst__askh' }, [ico('mdi:content-save-outline'), h('b', { text: 'Unsaved changes' })]),
        h('p', { text: `“${def.name || 'This widget'}” has changes that are not saved. Save them before you ${verb}?` }),
        h('div', { class: 'wst__acts wst__acts--end' }, [
          h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-switch-cancel', onclick: () => box.remove() }, h('span', { text: 'Cancel' })),
          h('button', { type: 'button', class: 'ed-btn ed-btn--sm ed-btn--danger', 'data-k': 'wst-switch-discard', onclick: () => { box.remove(); dirty = false; go(); } }, h('span', { text: 'Discard changes' })),
          h('button', { type: 'button', class: 'ed-btn ed-btn--sm ed-btn--primary', 'data-k': 'wst-switch-save', onclick: async () => { const r = await doSave(); box.remove(); if (r && r.ok) go(); } }, h('span', { text: 'Save' }))])]));
      dlg.append(box);
      box.querySelector('[data-k=wst-switch-save]').focus();
    }

    /* ---- the model */
    const list = () => (def ? def.components : []);
    const byId = (id) => list().find((x) => x.id === id) || null;
    const touch = () => { dirty = true; status.textContent = 'Unsaved changes'; clearTimeout(hist.t); hist.t = setTimeout(commitHist, 250); paintColl(); };
    /* ---- UNDO / REDO: snapshots of the whole design (canvas, components, properties, settings…) — one per change; typing and a gesture
       coalesce (250 ms). Selection is not part of the design (restored when the element still exists). */
    const hist = { stack: [], at: -1, t: 0 };
    const snap = () => JSON.stringify({ name: def.name, meta: def.meta, canvas: def.canvas, slots: def.slots, properties: def.properties, modes: def.modes, settings: def.settings, components: def.components });
    function resetHist() { clearTimeout(hist.t); hist.stack = def ? [snap()] : []; hist.at = hist.stack.length - 1; paintHist(); }
    function commitHist() {
      clearTimeout(hist.t); if (!def) return;
      const s0 = snap(); if (s0 === hist.stack[hist.at]) return;
      hist.stack = hist.stack.slice(0, hist.at + 1); hist.stack.push(s0);
      if (hist.stack.length > 200) hist.stack.shift();
      hist.at = hist.stack.length - 1; paintHist();
    }
    function restore(state) {
      const o = JSON.parse(state);
      Object.assign(def, o); nameIn.value = def.name || '';
      if (!byId(sel)) sel = null; multi = new Set([...multi].filter((id) => byId(id)));
      dirty = true; formFor = null; draw(); drawProps();
    }
    function undo() { commitHist(); if (hist.at <= 0) return; hist.at -= 1; restore(hist.stack[hist.at]); status.textContent = 'Undone — unsaved changes'; paintHist(); }
    function redo() { commitHist(); if (hist.at >= hist.stack.length - 1) return; hist.at += 1; restore(hist.stack[hist.at]); status.textContent = 'Redone — unsaved changes'; paintHist(); }
    function paintHist() { btnUndo.disabled = !def || hist.at <= 0; btnRedo.disabled = !def || hist.at >= hist.stack.length - 1; }
    /** a NEW component id: one past the highest of its type (a deleted control's id is not handed straight to a newcomer) */
    function freshId(type) { const n = list().map((x) => (x.id.startsWith(`${type}-`) ? Number(x.id.slice(type.length + 1)) : 0)).filter(Number.isFinite); return `${type}-${Math.max(0, ...n) + 1}`; }
    /* COMPONENT NAMES (VB style: Dial1, ValueText2, Button1 — renameable, unique in the widget). The stable id (`dial-1`) never changes and
       never depends on the name: bindings, layers and saved copies all use the id. */
    const NAME_RE = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
    const nameBase = (type) => { const D = IC.get(type); return ((D && D.compose && D.compose.nameBase) || (D ? D.name : type)).replace(/[^A-Za-z0-9]+(.)?/g, (m, c) => (c ? c.toUpperCase() : '')).replace(/^[^A-Za-z]+/, '') || 'Item'; };
    function freshName(type, taken = new Set(list().map((x) => String(x.name || '').toLowerCase()))) { const b = nameBase(type); let k = 1; while (taken.has(`${b}${k}`.toLowerCase())) k++; return `${b}${k}`; }
    /** components saved before names: each gets its type's next free name (in layer order) */
    function named(comps) {
      const taken = new Set(comps.map((x) => (NAME_RE.test(x.name || '') ? x.name.toLowerCase() : null)).filter(Boolean));
      comps.forEach((x) => { if (!NAME_RE.test(x.name || '')) { x.name = freshName(x.type, taken); taken.add(x.name.toLowerCase()); } });
      return comps;
    }
    function clamp(x) {
      const c = IC.get(x.type).compose, cw = def.canvas.w, ch = def.canvas.h;
      x.w = Math.round(Math.max(c.min.w, Math.min(cw, x.w))); x.h = Math.round(Math.max(c.min.h, Math.min(ch, x.h)));
      x.x = Math.round(Math.max(0, Math.min(cw - x.w, x.x))); x.y = Math.round(Math.max(0, Math.min(ch - x.h, x.y)));
      return x;
    }
    /* THE COMPONENT'S CONTRACT (Studio says only "this box changed" / "this presentation changed" / "scale this by k"):
       resize.toBox: a presentation that outgrows its box → the box it needs; scale: what scales in proportion (Shift + resize) */
    const composeOf = (x) => IC.get(x.type).compose;
    function looksChanged(x, prev) { const R = composeOf(x).resize; const p = R.toBox ? R.toBox(x.config, prev, { w: x.w, h: x.h }) : null; if (p) { Object.assign(x, p); clamp(x); return true; } return false; }
    /** a scaled presentation: every scalable property = its value at the START of the gesture × k (never compounded), in its range */
    function scaled(x, cfg0, base, k) {
      const S = composeOf(x).scale, c = clone(cfg0);
      Object.entries(base || {}).forEach(([p, v]) => { const [lo, hi] = S.props[p] || [0, Infinity]; c[p] = Math.round(Math.max(lo, Math.min(hi, v * k))); });
      return c;
    }
    /** one component brought up to date IN PLACE (the runtime's own update path: its view, else a fresh element for it alone) */
    function updateNode(x) { if (widget) widget.studio.update(x); applyPanels(); }
    /* PANELS on the canvas (Tab bar, Swipe pages — components/panels/panels.js): ONE panel at a time — the one the selected element is on,
       else the one the control opens on; the other panels' elements are not drawn (they would all lie on top of each other) */
    const PANEL_TYPES = ['tab-bar', 'swipe-pages'], panelView = {};
    function applyPanels() {
      if (!widget || !def) return;
      const ctl = new Map(list().filter((y) => PANEL_TYPES.includes(y.type)).map((y) => [y.id, y]));
      const s = byId(sel);
      if (s && s.showWhen && ctl.has(s.showWhen.control)) panelView[s.showWhen.control] = s.showWhen.is;
      ctl.forEach((y, id) => {
        const opts = Array.isArray((y.config || {}).options) ? y.config.options : [];
        if (!opts.some((o) => o && o.id === panelView[id])) panelView[id] = (y.data && y.data.selected) || (opts[0] || {}).id;
        const nd = widget.studio.node(id), r = nd && nd.querySelector('.iqpn');
        if (r && r.__view) r.__view(panelView[id]);
      });
      list().forEach((x) => {
        const nd = widget.studio.node(x.id); if (!nd) return;
        const on = x.showWhen && ctl.has(x.showWhen.control) ? x.showWhen.is === panelView[x.showWhen.control] : null;
        nd.toggleAttribute('data-panel-off', on === false); nd.toggleAttribute('data-panel-on', on === true);
      });
    }
    function blank() {
      def = { name: 'New widget', meta: meta0(), canvas: { ...CANVAS }, slots: [], properties: [], components: [] }; src = null; sel = null; multi = new Set(); dirty = true;
      status.textContent = 'New widget — not saved yet'; say([], []);
      refreshPick(); draw(); drawProps(); resetHist();
    }
    /** open a saved definition ('def:<id>') or an older Studio widget saved on this dashboard ('item:<id>') */
    /** a component's binding as its component declares it today (an older Dial's target / state / drag are no longer its inputs or actions) */
    const tidy = (list0) => list0.map((x) => { const D = IC.get(x.type); if (!x.binding || !BIND || !D || !D.compose) return x; const b = BIND.clean(x.binding, D.compose); return { ...x, binding: b }; });
    function load(key) {
      const [kind, id] = String(key || '').split(':');
      if (kind === 'def') {
        const w = library && library.get(id); if (!w) return;
        const d = BIND ? BIND.migrate(w.definition) : w.definition;      // an older definition's direct entities → entity slots (preview only)
        def = { slots: clone(d.slots || []), properties: clone(d.properties || []), modes: clone(d.modes || []), settings: clone(d.settings || []), name: d.meta.name, meta: { collection: d.meta.collection || '', category: d.meta.category, description: d.meta.description || '', icon: d.meta.icon },
          canvas: clone(d.canvas), components: named(tidy(clone(d.components || []))) };
        src = { kind: 'def', id: w.id, revision: w.revision };
      } else if (kind === 'item') {
        const w = legacy().find((x) => x.id === id); if (!w || !w.config || w.config.definition) return;
        const m = BIND ? BIND.migrate({ components: clone(Array.isArray(w.config.components) ? w.config.components : []) }) : { components: clone(w.config.components || []) };
        def = { name: w.config.name || 'Studio widget', meta: meta0(), canvas: clone(w.config.canvas || CANVAS), slots: m.slots || [], properties: m.properties || [], components: named(tidy(m.components)) };
        src = { kind: 'item', id: w.id };
      } else if (kind === 'draft' && draft) {
        // EDIT IN WIDGET STUDIO: a new, unsaved definition made from a standard widget (components/studio/convert.js)
        const d = BIND ? BIND.migrate(draft.definition) : draft.definition;
        def = { slots: clone(d.slots || []), properties: clone(d.properties || []), modes: clone(d.modes || []), settings: clone(d.settings || []), name: d.meta.name, meta: { ...meta0(), category: d.meta.category || META0.category, description: d.meta.description || '', icon: d.meta.icon || META0.icon },
          canvas: clone(d.canvas), components: named(tidy(clone(d.components || []))) };
        src = null;
      } else return;
      sel = null; multi = new Set(); dirty = kind === 'draft'; status.textContent = kind === 'draft' ? (draft.note || 'A Studio copy — Save to keep it') : src.kind === 'item' ? 'An older Studio widget — Save makes it a reusable definition' : ''; say([], []);
      refreshPick(); draw(); drawProps(); resetHist();
    }
    function add(type, at = null, preset = null) {
      if (!def) blank();
      const c = IC.get(type).compose, n = list().length;
      // a new component is INDEPENDENT: its own id and name, its own configuration, no property (nothing is ever assigned automatically);
      // dropped on the canvas it is centred on the drop point
      const x = clamp({ id: freshId(type), name: freshName(type), type, x: at ? Math.round(at.x - c.box.w / 2) : Math.round((def.canvas.w - c.box.w) / 2) + (n % 5) * 12 - 24,
        y: at ? Math.round(at.y - c.box.h / 2) : Math.round((def.canvas.h - c.box.h) / 2) + (n % 5) * 12 - 24,
        w: c.box.w, h: c.box.h, config: { ...clone(c.initial ? c.initial() : c.defaults), ...clone(preset || {}) }, data: clone(c.data) });
      // a design with ONE tab bar / swipe pages: a new element goes on the panel shown on the canvas (its Show setting can change it)
      const ctls = list().filter((y) => PANEL_TYPES.includes(y.type));
      if (ctls.length === 1 && !PANEL_TYPES.includes(type) && panelView[ctls[0].id]) x.showWhen = { control: ctls[0].id, is: panelView[ctls[0].id] };
      def.components.push(x);                                  // a new component is on top (the list is the layer order)
      select(x.id); touch(); draw();
    }
    function duplicate() {
      const s = byId(sel); if (!s) return;
      const x = clamp({ ...clone(s), id: freshId(s.type), name: freshName(s.type), x: s.x + 12, y: s.y + 12 });
      delete x.group;                                          // a copy is on its own
      def.components.splice(def.components.indexOf(s) + 1, 0, x);
      select(x.id); touch(); draw();
    }
    /* ---- COPY / CUT / PASTE: the selected elements (with their configuration, preview data, rotation, rules), across widgets in this
       session. Pasted elements get fresh ids and names; a binding / rule / setting that names a property this widget does not have is
       dropped (never pointed at something else); a pasted group stays a group (a new one). */
    function copySel() {
      const xs = chosen(); if (!xs.length) return false;
      CLIP.items = clone(xs); CLIP.from = def; paintArrange(); status.textContent = `${xs.length} copied`; return true;
    }
    function paste() {
      if (!def || !CLIP.items || !CLIP.items.length) return;
      const props = new Set(props_().map((p) => p.id)), same = CLIP.from === def, groups = new Map(), out = [], ids = new Map();
      const usedG = list().map((x) => Number(String(x.group || '').slice(1)) || 0);
      let nextG = Math.max(0, ...usedG) + 1;
      CLIP.items.forEach((c) => {
        if (!IC.get(c.type) || !IC.get(c.type).compose) return;
        const x = clone(c);
        x.id = freshId(x.type); x.name = freshName(x.type);
        if (same) { x.x += 16; x.y += 16; }
        if (x.binding && !props.has(x.binding.property)) delete x.binding;
        if (x.showWhen && !x.showWhen.control && !props.has(x.showWhen.property)) delete x.showWhen;
        if (Array.isArray(x.when)) { x.when = x.when.filter((r) => r && (r.mode ? (def.modes || []).some((m) => m.id === r.mode && props.has(m.property)) : props.has(r.property))); if (!x.when.length) delete x.when; }
        if (x.group) { if (!groups.has(x.group)) groups.set(x.group, `g${nextG++}`); x.group = groups.get(x.group); }
        delete x.locked;
        ids.set(c.id, x.id);
        def.components.push(clamp(x)); out.push(x.id);
      });
      if (!out.length) return;
      // CLIP TO: pasted together → the pasted partner; otherwise kept only while that element is in this widget
      out.forEach((id) => { const x = byId(id), to = x.style && x.style.clipTo; if (!to) return;
        if (ids.has(to)) x.style.clipTo = ids.get(to); else if (!same || !byId(to)) { delete x.style.clipTo; if (!Object.keys(x.style).length) delete x.style; } });
      multi = new Set(out); sel = out[out.length - 1]; formFor = null;
      touch(); draw(); drawProps(); status.textContent = `${out.length} pasted`;
    }
    function remove() {
      const gone = new Set(multi.size ? multi : [sel]); if (!gone.size || !byId(sel)) return;
      def.components = def.components.filter((x) => !gone.has(x.id));
      def.components.forEach((x) => { if (x.style && gone.has(x.style.clipTo)) { delete x.style.clipTo; if (!Object.keys(x.style).length) delete x.style; } });   // nothing clips to an element that is gone
      sel = null; multi = new Set(); touch(); draw(); drawProps();
    }
    /** LAYER ORDER of the selection (its group / every chosen element moves together, keeping their own order):
          d = -1 backward / +1 forward: past the next element that actually OVERLAPS it (so every press shows a change — an element
                 elsewhere on the canvas is skipped); if nothing overlaps, one place
          'back' / 'front': to the very bottom / top */
    function restack(d) {
      const a = def.components, moving = chosen().length ? chosen() : [byId(sel)].filter(Boolean);
      if (!moving.length) return;
      const set = new Set(moving), rest = a.filter((x) => !set.has(x));
      const ov = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
      const hits = (y) => !y.hidden && moving.some((x) => ov(x, y));
      let at;                                                        // where the block goes among the others (index into rest)
      if (d === 'back') at = 0;
      else if (d === 'front') at = rest.length;
      else {
        const lo = a.indexOf(moving[0]), hi = a.indexOf(moving[moving.length - 1]);
        const below = a.slice(0, lo).filter((y) => !set.has(y)), above = a.slice(hi + 1).filter((y) => !set.has(y));
        if (d < 0) { if (!below.length) return; const t = [...below].reverse().find(hits) || below[below.length - 1]; at = rest.indexOf(t); }
        else { if (!above.length) return; const t = above.find(hits) || above[0]; at = rest.indexOf(t) + 1; }
      }
      const next = [...rest.slice(0, at), ...moving, ...rest.slice(at)];
      if (next.every((x, i) => x === a[i])) return;
      a.splice(0, a.length, ...next); touch(); draw(); drawLayers();
    }
    /** a LAYERS-panel drop: the dragged element(s) go above / below the target row */
    function restackTo(id, targetId, abovePlace) {
      const a = def.components, x = byId(id), t = byId(targetId);
      if (!x || !t || x === t) return;
      const moving = multi.has(id) && chosen().length ? chosen() : [x];
      if (moving.includes(t)) return;
      const rest = a.filter((y) => !moving.includes(y)), at = rest.indexOf(t) + (abovePlace ? 1 : 0);   // the list is drawn top first
      a.splice(0, a.length, ...rest.slice(0, at), ...moving, ...rest.slice(at)); touch(); draw(); drawLayers(); drawSel();
    }
    /** select one (its GROUP comes with it), or — additive (Shift) — add / remove one to the selection */
    function select(id, additive = false) {
      const x = byId(id);
      if (additive && x) {
        const mates = x.group ? list().filter((y) => y.group === x.group).map((y) => y.id) : [id];
        if (multi.has(id)) { mates.forEach((m) => multi.delete(m)); sel = multi.size ? [...multi][multi.size - 1] : null; } else { mates.forEach((m) => multi.add(m)); sel = id; }
      } else {
        sel = x ? id : null;
        multi = new Set(x ? (x.group ? list().filter((y) => y.group === x.group).map((y) => y.id) : [id]) : []);
      }
      if (x && wsOpen) { wsOpen = false; if (wsWrap) wsWrap.remove(); wsWrap = null; wsForm = null; }
      formFor = null; drawSel(); drawProps();
    }
    const chosen = () => list().filter((x) => multi.has(x.id));
    const bounds = (xs) => { const x0 = Math.min(...xs.map((x) => x.x)), y0 = Math.min(...xs.map((x) => x.y)); return { x: x0, y: y0, w: Math.max(...xs.map((x) => x.x + x.w)) - x0, h: Math.max(...xs.map((x) => x.y + x.h)) - y0 }; };
    function placed(xs) { xs.forEach((x) => { clamp(x); const node = widget && widget.studio.node(x.id); if (node) widget.studio.place(node, x); }); touch(); drawSel(); boxFields(); drawLayers(); }
    /** ALIGN: one element → on the canvas; several → on the selection's bounds (a locked element never moves) */
    function align(how) {
      const xs = chosen(); if (!xs.length) return;
      const b = xs.length === 1 ? { x: 0, y: 0, w: def.canvas.w, h: def.canvas.h } : bounds(xs);
      xs.filter((x) => !x.locked).forEach((x) => {
        if (how === 'left') x.x = b.x; else if (how === 'right') x.x = b.x + b.w - x.w; else if (how === 'center') x.x = Math.round(b.x + (b.w - x.w) / 2);
        else if (how === 'top') x.y = b.y; else if (how === 'bottom') x.y = b.y + b.h - x.h; else if (how === 'middle') x.y = Math.round(b.y + (b.h - x.h) / 2);
      });
      placed(xs);
    }
    /** DISTRIBUTE: the first and last stay; the ones between get equal gaps (three or more) */
    function distribute(axis) {
      const z = axis === 'x' ? 'w' : 'h', xs = chosen().sort((a, b) => a[axis] - b[axis]); if (xs.length < 3) return;
      const first = xs[0], last = xs[xs.length - 1], gap = (last[axis] + last[z] - first[axis] - xs.reduce((s, x) => s + x[z], 0)) / (xs.length - 1);
      let at = first[axis] + first[z] + gap;
      xs.slice(1, -1).forEach((x) => { if (!x.locked) x[axis] = Math.round(at); at += x[z] + gap; });
      placed(xs);
    }
    /** STACK: a row (x) or a column (y) — one grid step apart, from the first, aligned on its start */
    function stack(axis) {
      const z = axis === 'x' ? 'w' : 'h', other = axis === 'x' ? 'y' : 'x', xs = chosen().sort((a, b) => a[axis] - b[axis]); if (xs.length < 2) return;
      let at = xs[0][axis];
      xs.forEach((x) => { if (!x.locked) { x[axis] = at; x[other] = xs[0][other]; } at += x[z] + aids.grid; });
      placed(xs);
    }
    function group() { const xs = chosen(); if (xs.length < 2) return; const used = list().map((x) => Number(String(x.group || '').slice(1)) || 0); const g = `g${Math.max(0, ...used) + 1}`; xs.forEach((x) => { x.group = g; }); touch(); drawLayers(); drawProps(); }
    function ungroup() { chosen().forEach((x) => { delete x.group; }); touch(); drawLayers(); drawProps(); }
    function paintArrange() {
      const k = multi.size;
      arrange.querySelectorAll('button').forEach((b) => { const id = b.dataset.k;
        b.disabled = id === 'wst-paste' ? !def || !CLIP.items : !def || !k || (id.startsWith('wst-dist') && k < 3) || (id.startsWith('wst-stack') && k < 2) || (id === 'wst-group' && k < 2) || (id === 'wst-ungroup' && !chosen().some((x) => x.group)); });
    }
    /** the LAYERS panel (top first): select (Shift: add), Visible, Locked — the same model the canvas draws */
    /* the Layers panel's own two glyphs (Studio chrome, fixed paths — Studio uses no component module) */
    const GLYPHS = { 'mdi:eye-outline': 'M12 5C6.5 5 2.7 9.4 1.5 12c1.2 2.6 5 7 10.5 7s9.3-4.4 10.5-7C21.3 9.4 17.5 5 12 5zm0 11.5A4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 0 1 0 9zm0-2.3a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
      'mdi:eye-off-outline': 'M3.3 2 2 3.3l3.2 3.2C3.3 7.9 2.1 9.8 1.5 12c1.2 2.6 5 7 10.5 7 1.8 0 3.4-.5 4.8-1.2l3.9 3.9 1.3-1.3L3.3 2zM12 16.5A4.5 4.5 0 0 1 7.5 12c0-.7.2-1.4.5-2l1.7 1.7a2.3 2.3 0 0 0 2.6 2.6L14 16c-.6.3-1.3.5-2 .5zM12 5c5.5 0 9.3 4.4 10.5 7-.6 1.4-1.7 3-3.2 4.3l-2.7-2.7c.3-.6.4-1.3.4-2.1A4.5 4.5 0 0 0 12 7.5c-.8 0-1.5.1-2.1.4L7.7 5.7C9 5.3 10.5 5 12 5z',
      'mdi:lock': 'M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 0 1 6 0v3H9z',
      'mdi:lock-open-variant-outline': 'M17 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-4V7a3 3 0 0 1 6 0v2h2V7a5 5 0 0 0-5-5zM6 12h12v8H6v-8z' };
    const mdi = (name) => { const s = h('span', { class: 'wst__mdi', 'aria-hidden': 'true' }); const v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); v.setAttribute('viewBox', '0 0 24 24');
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', GLYPHS[name] || ''); v.append(p); s.append(v); return s; };
    function drawLayers() {
      if (!def) { layers.replaceChildren(); paintArrange(); return; }
      layers.replaceChildren(...[...list()].reverse().map((x) => {
        const row = h('li', { class: `wst__lyr${multi.has(x.id) ? ' is-sel' : ''}${x.id === sel ? ' is-primary' : ''}${x.hidden ? ' is-hidden' : ''}${x.locked ? ' is-locked' : ''}`, 'data-cid': x.id,
          draggable: 'true', title: 'Drag to change the layer order',
          ondragstart: (e) => { e.dataTransfer.setData('text/x-iq-layer', x.id); e.dataTransfer.effectAllowed = 'move'; row.classList.add('is-dragging'); },
          ondragend: () => { row.classList.remove('is-dragging'); layers.querySelectorAll('.is-drop-above, .is-drop-below').forEach((r) => r.classList.remove('is-drop-above', 'is-drop-below')); },
          ondragover: (e) => { if (![...e.dataTransfer.types].includes('text/x-iq-layer')) return; e.preventDefault(); const r = row.getBoundingClientRect(), up = e.clientY < r.top + r.height / 2;
            row.classList.toggle('is-drop-above', up); row.classList.toggle('is-drop-below', !up); },
          ondragleave: () => row.classList.remove('is-drop-above', 'is-drop-below'),
          ondrop: (e) => { const id = e.dataTransfer.getData('text/x-iq-layer'); if (!id) return; e.preventDefault(); const r = row.getBoundingClientRect(); restackTo(id, x.id, e.clientY < r.top + r.height / 2); } }, [
          h('button', { type: 'button', class: 'wst__lyr-eye', 'data-k': 'wst-layer-hide', 'aria-pressed': String(!x.hidden), title: x.hidden ? 'Hidden — show it' : 'Visible — hide it', 'aria-label': `${x.hidden ? 'Show' : 'Hide'} ${x.name}`,
            onclick: (e) => { e.stopPropagation(); if (x.hidden) delete x.hidden; else x.hidden = true; updateNode(x); touch(); drawLayers(); } }, mdi(x.hidden ? 'mdi:eye-off-outline' : 'mdi:eye-outline')),
          h('button', { type: 'button', class: 'wst__lyr-lock', 'data-k': 'wst-layer-lock', 'aria-pressed': String(!!x.locked), title: x.locked ? 'Locked — unlock it' : 'Unlocked — lock it (not moved on the canvas)', 'aria-label': `${x.locked ? 'Unlock' : 'Lock'} ${x.name}`,
            onclick: (e) => { e.stopPropagation(); if (x.locked) delete x.locked; else x.locked = true; touch(); drawLayers(); drawSel(); } }, mdi(x.locked ? 'mdi:lock' : 'mdi:lock-open-variant-outline')),
          h('button', { type: 'button', class: 'wst__lyr-name', 'data-k': 'wst-lyr', onclick: (e) => select(x.id, e.shiftKey), ondblclick: () => { const i = props.querySelector('[data-k=wst-cname]'); if (i) { i.focus(); i.select(); } } },
            [h('b', { text: x.name || x.id }), h('small', { text: `${(IC.get(x.type) || {}).name || x.type}${x.group ? ` · ${x.group.toUpperCase()}` : ''}` })])]);
        return row;
      }));
      if (!list().length) layers.append(h('li', { class: 'wst__hint', text: 'No elements yet.' }));
      const lc = layersPanel.querySelector('[data-k=wst-layers-count]'); if (lc) lc.textContent = String(list().length);
      paintArrange();
    }

    /* ---- the canvas: the widget RUNTIME draws it (the same component renderers as the dashboard); the selection layer is Studio's */
    function draw() {
      if (!def) {
        // the empty state: start a widget — or install a finished design (a design package) / organise the library
        const pkIn = h('input', { type: 'file', accept: '.zip,application/zip', hidden: true, 'data-k': 'wst-empty-pkg-input', onchange: async () => {
          const f = pkIn.files && pkIn.files[0]; pkIn.value = ''; if (!f) return;
          msg.textContent = 'Installing…';
          let r = await library.installPackage(f);
          if (r.error === 'already_installed' && global.confirm && global.confirm(`Version ${r.installed} is already installed. Install it again (changes to its widgets are replaced)?`)) r = await library.installPackage(f, true);
          msg.textContent = r.ok ? `${r.package.name} ${r.package.version} ${r.action}.` : r.error === 'engine_too_old' ? `Not installed: it needs Widget Studio engine ${r.required} (this IniqDash has ${r.current}).`
            : r.error === 'pictures_unsupported' ? `Not installed: this package brings its own pictures (${r.detail}), which this edition cannot store yet. Packages without own pictures install fully.` : `Not installed (${r.error}${r.detail ? `: ${r.detail}` : ''}).`;
          refreshPick(); if (r.ok && r.widgets.length) { load(`def:${r.widgets[0].id}`); status.textContent = msg.textContent; } } });
        const msg = h('p', { class: 'ef-help', role: 'status', 'data-k': 'wst-empty-msg' });
        board.replaceChildren(h('div', { class: 'wst__empty' }, [h('p', { text: canInstallPkg() ? 'Create a blank widget, then add components to it — or import a widget or design package made in IniqDash.'
            : 'Create a blank widget, then add components to it — or import a widget made in IniqDash (Export… makes the file).' }),
          h('div', { class: 'wst__acts' }, [h('button', { type: 'button', class: 'ed-btn ed-btn--primary', 'data-k': 'wst-new-empty', onclick: () => blank() }, h('span', { text: 'Create blank widget' })),
            library ? h('button', { type: 'button', class: 'ed-btn', 'data-k': 'wst-empty-import', onclick: () => importFiles((t) => { msg.textContent = t; }, (id) => load(`def:${id}`)) }, h('span', { text: 'Import…' })) : null,
            canInstallPkg() ? h('button', { type: 'button', class: 'ed-btn', 'data-k': 'wst-empty-pkg', onclick: () => pkIn.click() }, h('span', { text: 'Install design package…' })) : null,
            global.IniqWidgetManager ? h('button', { type: 'button', class: 'ed-btn', 'data-k': 'wst-empty-manage', onclick: () => global.IniqWidgetManager.open({ mount: document.body, onChange: () => refreshPick() }) }, h('span', { text: 'Manage widgets…' })) : null, pkIn]), msg]));
        return;
      }
      board.style.width = `${def.canvas.w}px`; board.style.height = `${def.canvas.h}px`;
      widget = W.create(def);
      widget.style.width = `${def.canvas.w}px`; widget.style.height = `${def.canvas.h}px`;
      board.replaceChildren(widget, layer, canvasGrip);
      zoom(); drawSel(); drawLayers();
    }
    function zoom() {
      if (!def) return;
      const r = viewport.getBoundingClientRect(), z = Math.max(0.5, Math.min(2.5, Math.min((r.width - 48) / def.canvas.w, (r.height - 48) / def.canvas.h))) || 1;
      board.style.transform = `scale(${z.toFixed(3)})`; board.dataset.zoom = z.toFixed(3); board.style.setProperty('--wst-z', z.toFixed(3));   // the selection chrome keeps its screen size
      zoomLbl.textContent = `${Math.round(z * 100)} %`;
    }
    function drawSel() {
      selHost.replaceChildren();
      chosen().filter((x) => x.id !== sel).forEach((x) => { const o = h('div', { class: 'wst__sel wst__sel--also', 'data-cid': x.id });
        Object.assign(o.style, { left: `${x.x}px`, top: `${x.y}px`, width: `${x.w}px`, height: `${x.h}px` }); selHost.append(o); });
      applyPanels();
      const s = byId(sel); if (!s) { drawLayers(); return; }
      const one = multi.size <= 1 && !s.locked;
      const o = h('div', { class: `wst__sel${s.locked ? ' is-locked' : ''}`, 'data-k': 'wst-sel', 'data-cid': s.id }, [h('span', { class: 'wst__tag', text: `${s.name || s.id}${s.locked ? ' · locked' : ''}${multi.size > 1 ? ` · ${multi.size} selected` : ''}` }),
        one ? h('span', { class: 'wst__grip', 'data-k': 'wst-resize', 'aria-hidden': 'true' }) : null]);
      Object.assign(o.style, { left: `${s.x}px`, top: `${s.y}px`, width: `${s.w}px`, height: `${s.h}px`, transform: s.rotate ? `rotate(${s.rotate}deg)` : '' });
      selHost.append(o);
      drawLayers();
    }
    /** the smart guides of the current gesture (temporary: removed when it ends) */
    function drawGuides(gs = []) {
      guideHost.replaceChildren(...gs.map((g) => { const l = h('span', { class: `wst__guide wst__guide--${g.axis}`, 'data-axis': g.axis, 'data-at': String(g.at) });
        l.style[g.axis === 'x' ? 'left' : 'top'] = `${g.at}px`; return l; }));
    }
    /** a pointer in LOGICAL canvas px (the board's own size: the zoom never changes a coordinate) */
    const logical = (e) => { const r = board.getBoundingClientRect(); return { x: (e.clientX - r.left) * def.canvas.w / r.width, y: (e.clientY - r.top) * def.canvas.h / r.height }; };
    let drag = null;
    layer.addEventListener('pointerdown', (e) => {
      if (!def || e.button > 0) return;
      layer.focus({ preventScroll: true });
      const p = logical(e), resize = !!e.target.closest('[data-k=wst-resize]');
      // a LOCKED element is not picked on the canvas (select it in Layers); Shift + click adds to / removes from the selection
      // an edge is hit within ~1.5 screen px (in logical px at the current zoom): a press on a corner never falls through to what is below
      const tol = 1.5 * def.canvas.w / (board.getBoundingClientRect().width || def.canvas.w);
      const hit = resize ? byId(sel) : [...list()].reverse().find((x) => !x.locked && p.x >= x.x - tol && p.x <= x.x + x.w + tol && p.y >= x.y - tol && p.y <= x.y + x.h + tol);
      if (!hit) { if (!e.shiftKey) select(null); return; }
      if (e.shiftKey && !resize) { select(hit.id, true); return; }
      if (!multi.has(hit.id)) select(hit.id); else if (hit.id !== sel) { sel = hit.id; formFor = null; drawSel(); drawProps(); }
      e.preventDefault(); layer.setPointerCapture(e.pointerId);
      // a resize keeps a SNAPSHOT of the presentation: a Shift-resize scales from it (base × k), a normal resize restores it
      const S = IC.get(hit.type).compose.scale;
      drag = { id: e.pointerId, mode: resize ? 'resize' : 'move', p, o: { x: hit.x, y: hit.y, w: hit.w, h: hit.h }, moved: false, cfg0: clone(hit.config), base: resize && S ? S.base(hit.config) : null,
        // the OTHER selected elements move with it (the same delta, kept inside the canvas together)
        mates: resize ? [] : chosen().filter((x) => x !== hit && !x.locked).map((x) => ({ x, o: { x: x.x, y: x.y } })) };
    });
    layer.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      // pointer → LOGICAL delta → the proposed box → the snap engine (smart → grid → minimum → canvas); Alt: no snapping
      const s = byId(sel), p = logical(e), dx = p.x - drag.p.x, dy = p.y - drag.p.y, free = e.altKey, o = drag.o, C = IC.get(s.type).compose;
      const snapOpts = { others: list().filter((x) => x !== s && !(drag.mates || []).some((m) => m.x === x)), canvas: def.canvas, grid: aids.grid, useGrid: aids.snapGrid && !free, useSmart: aids.snapSmart && !free, min: C.min };
      if (drag.mode === 'resize' && e.shiftKey && drag.base) {
        // SHIFT + RESIZE = SCALE: one uniform factor k (the box keeps its proportions; circles stay circles) — the proposed box snapped
        // first, k taken from the SNAPPED box, kept inside the canvas and over the minimum; the presentation = snapshot × k
        const k0 = Math.max(0.05, ((o.w + dx) / o.w + (o.h + dy) / o.h) / 2);
        const r = snapBox({ ...o, w: o.w * k0, h: o.h * k0 }, { ...snapOpts, mode: 'resize' });
        const byY = r.guides.some((g) => g.axis === 'y') && !r.guides.some((g) => g.axis === 'x');
        let k = byY ? r.h / o.h : r.w / o.w;
        k = Math.max(Math.max(C.min.w / o.w, C.min.h / o.h), Math.min(k, (def.canvas.w - o.x) / o.w, (def.canvas.h - o.y) / o.h));
        Object.assign(s, { w: Math.round(o.w * k), h: Math.round(o.h * k), config: scaled(s, drag.cfg0, drag.base, k) });
        drawGuides(r.guides.filter((g) => g.axis === (byY ? 'y' : 'x')));
      } else {
        // a MOVE, or a NORMAL RESIZE = the layout box only (the presentation as it was at the start)
        const proposed = drag.mode === 'move' ? { ...o, x: o.x + dx, y: o.y + dy } : { ...o, w: o.w + dx, h: o.h + dy };
        const r = snapBox(proposed, { ...snapOpts, mode: drag.mode });
        if (drag.mode === 'move' && drag.mates.length) {          // the whole selection inside the canvas: the delta limited by every member
          let ddx = r.x - o.x, ddy = r.y - o.y;
          drag.mates.forEach((m) => { ddx = Math.max(-m.o.x, Math.min(def.canvas.w - m.x.w - m.o.x, ddx)); ddy = Math.max(-m.o.y, Math.min(def.canvas.h - m.x.h - m.o.y, ddy)); });
          r.x = o.x + ddx; r.y = o.y + ddy;
          drag.mates.forEach((m) => { m.x.x = Math.round(m.o.x + ddx); m.x.y = Math.round(m.o.y + ddy); const nd = widget && widget.studio.node(m.x.id); if (nd) widget.studio.place(nd, m.x); });
        }
        Object.assign(s, { x: r.x, y: r.y, w: r.w, h: r.h });
        if (drag.mode === 'resize') s.config = clone(drag.cfg0);
        drawGuides(r.guides);
      }
      clamp(s); drag.moved = true;
      if (drag.mode === 'resize') updateNode(s);                       // the component's own response (its update / its renderer)
      else { const node = widget && widget.studio.node(s.id); if (node) widget.studio.place(node, s); }   // a move: the same box, no re-render
      drawSel(); boxFields();
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const moved = drag.moved, resized = drag.mode === 'resize'; drag = null;
      drawGuides([]);
      if (moved) { touch(); if (resized) { formFor = null; drawProps(); } }   // its Properties show the REAL values now (scaled ones included)
    };
    layer.addEventListener('pointerup', end); layer.addEventListener('pointercancel', end);
    // DROP from the toolbox: the element is placed where it is dropped
    layer.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('text/x-iq-component')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    layer.addEventListener('drop', (e) => { const t = e.dataTransfer && e.dataTransfer.getData('text/x-iq-component'); const ty = String(t || '').split('|')[0]; if (!t || !IC.get(ty) || !IC.get(ty).compose) return; e.preventDefault(); closeOverlays(); if (!def) blank(); addKey(t, logical(e)); });
    const ro = new ResizeObserver(() => zoom()); ro.observe(viewport);
    // the CANVAS GRIP (bottom-right corner of the board): drag to resize the canvas (Shift: keep its proportions); snapped to the grid
    const canvasGrip = h('span', { class: 'wst__cgrip', 'data-k': 'wst-canvas-grip', title: 'Drag to resize the canvas', 'aria-hidden': 'true' });
    let cdrag = null;
    canvasGrip.addEventListener('pointerdown', (e) => {
      if (!def || e.button > 0) return; e.preventDefault(); e.stopPropagation(); canvasGrip.setPointerCapture(e.pointerId);
      cdrag = { id: e.pointerId, x: e.clientX, y: e.clientY, w: def.canvas.w, h: def.canvas.h, z: Number(board.dataset.zoom) || 1 };
    });
    canvasGrip.addEventListener('pointermove', (e) => {
      if (!cdrag || e.pointerId !== cdrag.id) return;
      let w = cdrag.w + (e.clientX - cdrag.x) / cdrag.z, hh = cdrag.h + (e.clientY - cdrag.y) / cdrag.z;
      if (e.shiftKey) { const k = Math.max(w / cdrag.w, hh / cdrag.h); w = cdrag.w * k; hh = cdrag.h * k; }
      if (aids.snapGrid && !e.altKey) { w = Math.round(w / aids.grid) * aids.grid; hh = Math.round(hh / aids.grid) * aids.grid; }
      w = Math.round(Math.max(CANVAS_LIMITS.min, Math.min(CANVAS_LIMITS.max, w))); hh = Math.round(Math.max(CANVAS_LIMITS.min, Math.min(CANVAS_LIMITS.max, hh)));
      board.style.width = `${w}px`; board.style.height = `${hh}px`; cdrag.nw = w; cdrag.nh = hh; status.textContent = `Canvas ${w} × ${hh}`;
    });
    const cend = (e) => { if (!cdrag || e.pointerId !== cdrag.id) return; const d = cdrag; cdrag = null; if (d.nw) setCanvas(d.nw, d.nh); };
    canvasGrip.addEventListener('pointerup', cend); canvasGrip.addEventListener('pointercancel', cend);
    // keys on the canvas (never while a field or control of the Properties has focus): Delete removes; arrows move 1 logical px,
    // Shift + arrows one grid step — inside the canvas
    const FIELD = 'input, textarea, select, [contenteditable], .wst__props, [role=slider], [role=radiogroup], [role=listbox], [role=menu], .wst__tools, .wst__head, .wst__lpanel';
    dlg.addEventListener('keydown', (e) => {
      // a POPUP on top (unsaved-changes question · widget settings) takes Escape first — Studio itself stays open
      if (e.key === 'Escape') {
        const ask = dlg.querySelector('[data-k=wst-switch]');
        if (ask) { e.preventDefault(); e.stopPropagation(); ask.remove(); return; }
        if (wsOpen && !e.target.closest('dialog[data-k=item-editor], .iqi__panel, .iqp__panel')) { e.preventDefault(); e.stopPropagation(); closeSettings(); return; }
      }
      if (wsOpen || dlg.querySelector('[data-k=wst-switch], .iqsg-wrap')) return;     // no canvas shortcut behind a popup
      const mod = e.ctrlKey || e.metaKey, typing = e.target.closest('input, textarea, select, [contenteditable]');
      if (mod && !typing && def) {
        const k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
        if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); return; }
        if (k === 'c') { if (copySel()) e.preventDefault(); return; }
        if (k === 'x') { if (copySel()) { e.preventDefault(); remove(); } return; }
        if (k === 'v') { if (CLIP.items) { e.preventDefault(); paste(); } return; }
        if (k === 'd') { if (sel) { e.preventDefault(); duplicate(); } return; }
        if ((e.key === '[' || e.key === '{' || e.code === 'BracketLeft') && sel) { e.preventDefault(); restack(e.shiftKey ? 'back' : -1); return; }
        if ((e.key === ']' || e.key === '}' || e.code === 'BracketRight') && sel) { e.preventDefault(); restack(e.shiftKey ? 'front' : 1); return; }
      }
      if (!sel || e.target.closest(FIELD)) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); select(null); return; }   // back to the widget's own settings (Escape again closes Studio)
      if (['Delete', 'Backspace'].includes(e.key)) { e.preventDefault(); remove(); return; }
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      const n = e.shiftKey ? aids.grid : 1, xs = chosen().filter((x) => !x.locked);
      if (!xs.length) return;
      const b = bounds(xs), dx = Math.max(-b.x, Math.min(def.canvas.w - b.x - b.w, step[0] * n)), dy = Math.max(-b.y, Math.min(def.canvas.h - b.y - b.h, step[1] * n));
      xs.forEach((x) => { x.x += dx; x.y += dy; });
      placed(xs);
    });

    /* ---- properties: the BOX (Studio's) + the component's SHARED configuration editor and its preview data */
    const num = (key, label, get, set) => {
      const i = h('input', { type: 'number', step: '1', class: 'wst__num', 'data-k': `wst-${key}`, 'aria-label': label,
        onchange: () => { const s = byId(sel); if (!s || !Number.isFinite(Number(i.value))) return; set(s, Number(i.value)); clamp(s);
          touch(); updateNode(s); drawSel(); boxFields(); } });                   // exact numbers: a NORMAL (layout) change — never scaled
      i.dataset.get = key;
      return h('label', { class: 'wst__field' }, [h('span', { text: label }), i]);
    };
    function boxFields() {
      const s = byId(sel); if (!s) return;
      props.querySelectorAll('input[data-get]').forEach((i) => { if (document.activeElement !== i) i.value = String(s[i.dataset.get] ?? 0); });
    }
    /* ---- the PROPERTY SHEET (VB style): the selected component's own properties only — IDENTITY (its name) · DATA (the widget property
       it uses) · its own groups (from its editor) · PREVIEW VALUE · LAYOUT (its box, layer, duplicate, delete). Every section collapses;
       which ones are closed is remembered while Studio is open (editor state only). */
    const closed = new Set();
    const section = (g, title, kids, badge = null, icon = null) => {
      const d = h('details', { class: `ef-group ef-group--acc ef-group--${g}`, 'data-group': g, open: !closed.has(g) }, [h('summary', { class: 'ef-acc__h' }, [icon ? ico(icon, 'wst__sic') : null,
        h('span', { class: 'ef-acc__t', text: title }), badge !== null && badge !== undefined && badge !== '' ? h('span', { class: 'wst__badge', 'data-k': `wst-badge-${g}`, text: String(badge) }) : null]), ...kids]);
      return d;
    };
    /** NOTHING SELECTED: a clean start — add an element, or open the widget's own settings */
    function drawEmpty() {
      unwatchRows.splice(0).forEach((f) => f()); form = null; formFor = null;
      const n = list().length, np = props_().length, ns = settings_().filter((st) => list().some((x) => x.id === st.component)).length;
      const stat = (label, v, k) => h('div', { class: 'wst__stat', 'data-k': k }, [h('small', { text: label }), h('b', { text: v })]);
      props.replaceChildren(h('div', { class: 'wst__emptyp', 'data-k': 'wst-empty-props' }, [
        h('div', { class: 'wst__emptyic' }, ico('mdi:cursor-default-click-outline')),
        h('b', { class: 'wst__emptyt', text: n ? 'Nothing selected' : 'An empty canvas' }),
        h('p', { class: 'wst__hint', text: n ? 'Click an element on the canvas — or in Layers — to edit its properties here.' : 'Add the first element: a shape for the background, a text, a gauge, a control…' }),
        h('div', { class: 'wst__emptyacts' }, [
          h('button', { type: 'button', class: 'ed-btn ed-btn--primary', 'data-k': 'wst-empty-add', onclick: () => openAddGallery() }, [ico('mdi:plus'), h('span', { text: 'Add element' })]),
          h('button', { type: 'button', class: 'ed-btn', 'data-k': 'wst-empty-settings', onclick: () => openSettings() }, [ico('mdi:cog-outline'), h('span', { text: 'Widget settings' })]),
          n ? h('button', { type: 'button', class: 'ed-btn', 'data-k': 'wst-empty-layers', onclick: () => setLayers(true) }, [ico('mdi:layers-outline'), h('span', { text: 'Show layers' })]) : null]),
        h('div', { class: 'wst__stats' }, [stat('Canvas', `${def.canvas.w} × ${def.canvas.h}`, 'wst-stat-canvas'), stat('Elements', String(n), 'wst-stat-elements'),
          stat('Entity bindings', String(np), 'wst-stat-bindings'), stat('Per-copy settings', String(ns), 'wst-stat-copy')]),
        np ? null : h('button', { type: 'button', class: 'wst__link', 'data-k': 'wst-empty-bind', onclick: () => openSettings('bindings') }, [ico('mdi:link-variant'), h('span', { text: 'Add an entity binding…' })])]));
    }
    const remember = (root) => root.querySelectorAll('details[data-group]').forEach((d) => { if (closed.has(d.dataset.group)) d.open = false;
      d.addEventListener('toggle', () => { if (d.open) closed.delete(d.dataset.group); else closed.add(d.dataset.group); }); });
    let editLink = null, truth = null, paintTruth = null;
    function drawProps() {
      const s = byId(sel);
      if (!def) { props.replaceChildren(h('p', { class: 'wst__hint', text: 'No widget open.' })); form = null; formFor = null; return; }
      if (wsOpen) renderSettings();
      if (!s) { drawEmpty(); return; }
      if (multi.size > 1) { drawMultiProps(); return; }
      if (formFor === s.id && form) { boxFields(); return; }
      unwatchRows.splice(0).forEach((f) => f());
      const D = IC.get(s.type), builder = IC.editor(s.type);
      // its own configuration (its editor) · its DATA (which widget property — from what it declares, Studio names nothing) · its preview value
      const own = [...(D.compose.fields ? D.compose.fields() : builder ? builder({ ...D.compose.editor, builtins }) : []), ...(D.compose.extraFields ? D.compose.extraFields() : [])];
      const bind = BIND ? BIND.fields(D.compose, bindCtx) : [], grp = (f) => f.group || 'item';
      const fields = [...own.filter((f) => grp(f) === 'ha'), ...bind, ...own.filter((f) => grp(f) !== 'ha'), ...D.compose.dataFields];
      const groups = [...new Set(fields.map(grp))].map((g) => [g, GROUP_TITLE[g] || g.replace(/^./, (c) => c.toUpperCase()), '']);
      form = Form.create({ type: { fields: fields.map((f) => ({ ...f, group: grp(f) })), groups, accordion: 'all' }, config: { ...clone(s.config), data: clone(s.data || {}), binding: clone(s.binding || {}) }, scope,
        onChange: (c) => { const x = byId(formFor); if (!x) return; const { data, binding, ...cfg } = c, prev = x.config; x.config = cfg; x.data = data || {};
          if (binding && binding.property) x.binding = binding; else delete x.binding;
          if (editLink) editLink.hidden = !(x.binding && x.binding.property);
          if (paintTruth) paintTruth();
          looksChanged(x, prev); touch(); updateNode(x); drawSel(); boxFields(); } });   // the changed component only
      formFor = s.id;
      // IDENTITY: its name (unique in the widget; the binding and the layer order never depend on it)
      const nmErr = h('p', { class: 'ef-err', 'data-k': 'wst-cname-err', hidden: true });
      const nm = h('input', { type: 'text', maxlength: '40', value: s.name || '', 'data-k': 'wst-cname', 'aria-label': 'Name', spellcheck: 'false',
        oninput: () => { const x = byId(sel), v = nm.value.trim(), dup = list().some((y) => y !== x && String(y.name || '').toLowerCase() === v.toLowerCase());
          const bad = !NAME_RE.test(v) ? 'Letters, digits and _ — starting with a letter' : dup ? 'Another component has this name' : '';
          nmErr.textContent = bad; nmErr.hidden = !bad;
          if (!bad && x) { x.name = v; touch(); title.textContent = v; drawSel(); } } });
      const title = h('span', { class: 'wst__pname', 'data-k': 'wst-pname', text: s.name || s.id });
      const identity = section('identity', 'Identity', [h('div', { class: 'ef-field ef-field--text', 'data-key': 'name' }, [h('label', { class: 'ef-label', text: 'Name' }), nm, nmErr])]);
      /* ELEMENT ACTIONS: one compact bar of icons (tooltips) — the layer order, duplicate, hide, lock, delete (Delete is undoable: Ctrl / ⌘ + Z) */
      const act = (k, icon, label, fn, o = {}) => h('button', { type: 'button', class: `wst__eact${o.danger ? ' wst__eact--danger' : ''}`, 'data-k': k, title: label, 'aria-label': label,
        ...(o.pressed !== undefined ? { 'aria-pressed': String(o.pressed) } : {}), onclick: fn }, ico(icon));
      const flipHidden = () => { const x = byId(sel); if (!x) return; if (x.hidden) delete x.hidden; else x.hidden = true; updateNode(x); touch(); drawLayers(); formFor = null; drawProps(); };
      const flipLocked = () => { const x = byId(sel); if (!x) return; if (x.locked) delete x.locked; else x.locked = true; touch(); drawSel(); formFor = null; drawProps(); };
      const actions = h('div', { class: 'wst__eacts', role: 'toolbar', 'aria-label': 'Element actions', 'data-k': 'wst-element-actions' }, [
        act('wst-to-back', 'mdi:arrange-send-to-back', 'Send to back (Ctrl / ⌘ + Shift + [)', () => restack('back')),
        act('wst-back', 'mdi:arrange-send-backward', 'Send backward — behind the next element it overlaps (Ctrl / ⌘ + [)', () => restack(-1)),
        act('wst-fwd', 'mdi:arrange-bring-forward', 'Bring forward — over the next element it overlaps (Ctrl / ⌘ + ])', () => restack(1)),
        act('wst-to-front', 'mdi:arrange-bring-to-front', 'Bring to front (Ctrl / ⌘ + Shift + ])', () => restack('front')),
        act('wst-dup', 'mdi:content-duplicate', 'Duplicate (Ctrl / ⌘ + D)', () => duplicate()), h('span', { class: 'wst__sep', 'aria-hidden': 'true' }),
        act('wst-visible', s.hidden ? 'mdi:eye-off-outline' : 'mdi:eye-outline', s.hidden ? 'Hidden on the dashboard — show it' : 'Shown on the dashboard — hide it', flipHidden, { pressed: !!s.hidden }),
        act('wst-lock', s.locked ? 'mdi:lock' : 'mdi:lock-open-variant-outline', s.locked ? 'Locked on the canvas — unlock it' : 'Lock it on the canvas (cannot be moved by mistake)', flipLocked, { pressed: !!s.locked }),
        h('span', { class: 'wst__grow' }), act('wst-del', 'mdi:delete-outline', 'Delete (undo with Ctrl / ⌘ + Z)', () => remove(), { danger: true })]);
      const fieldRow = (label, help, control, k) => h('div', { class: 'wst__frow', 'data-k': k }, [h('span', { class: 'wst__frowt' }, [h('b', { text: label }), help ? h('small', { text: help }) : null]), control]);
      const sw = (k, on, label, fn) => h('button', { type: 'button', class: 'ef-switch', role: 'switch', 'data-k': k, 'aria-checked': String(!!on), 'aria-label': label, onclick: fn }, [h('span', { class: 'ef-switch__k' })]);
      // LAYOUT: the box (logical px inside the widget), rotation, PINS (how it follows a dashboard cell of another shape)
      const pinSel = (ax, label, opts) => {
        const sel0 = h('select', { class: 'ef-select', 'data-k': `wst-pin-${ax}`, 'aria-label': label, onchange: () => { const x = byId(sel); if (!x) return;
          const pin = { ...(x.pin || {}) }; if (!sel0.value) delete pin[ax]; else pin[ax] = sel0.value; if (Object.keys(pin).length) x.pin = pin; else delete x.pin; touch(); } },
        [['', ax === 'h' ? 'Automatic — centred with the rest' : 'Automatic — at the top with the rest'], ...opts].map(([v, t]) => h('option', { value: v, text: t })));
        sel0.value = (s.pin && s.pin[ax]) || '';
        return h('label', { class: 'wst__pin' }, [ico(ax === 'h' ? 'mdi:arrow-collapse-horizontal' : 'mdi:arrow-expand-all'), h('span', { text: label }), sel0]);
      };
      const layout = section('layout', 'Layout', [
        h('div', { class: 'wst__box', role: 'group', 'aria-label': 'Component box (inside the widget)' }, [
          num('x', 'X', (o) => o.x, (o, v) => { o.x = v; }), num('y', 'Y', (o) => o.y, (o, v) => { o.y = v; }),
          num('w', 'Width', (o) => o.w, (o, v) => { o.w = v; }), num('h', 'Height', (o) => o.h, (o, v) => { o.h = v; }),
          num('rotate', 'Rotation °', (o) => o.rotate || 0, (o, v) => { const r = Math.max(-360, Math.min(360, Math.round(v))); if (r) o.rotate = r; else delete o.rotate; })]),
        h('span', { class: 'wst__flabel', text: 'Pins — on a dashboard cell of another shape' }),
        h('div', { class: 'wst__pins', role: 'group', 'aria-label': 'Pins' }, [
          pinSel('h', 'Horizontal', [['left', 'Left'], ['right', 'Right'], ['stretch', 'Left and right (stretch)'], ['center', 'Centre'], ['scale', 'Scale with the width']]),
          pinSel('v', 'Vertical', [['top', 'Top'], ['bottom', 'Bottom'], ['stretch', 'Top and bottom (stretch)'], ['center', 'Centre'], ['scale', 'Scale with the height']])]),
        h('p', { class: 'ef-help', text: def.canvas.fit === 'fit' ? 'This widget is set to “Fit the whole design” (Widget settings → Canvas): pins only matter when the canvas is resized.' : 'Used when a placed copy has another shape than the design, and when the canvas is resized.' })]);
      /* VISIBILITY — three different things, named apart: shown on the DASHBOARD (the element is part of the design but not drawn) ·
         CONDITIONAL (only when a property has a source in the copy, or while a segmented control shows an option) · the EDITOR lock */
      const segs = list().filter((y) => { const C = IC.get(y.type) && IC.get(y.type).compose, acts0 = (C && C.actions) || {}; return y.id !== s.id && Object.values(acts0).some((a0) => a0.kind === 'option') && Array.isArray((y.config || {}).options); });
      const segOpts = segs.flatMap((y) => y.config.options.filter((o) => o && o.id).map((o) => [`c|${y.id}|${o.id}`, `${y.name} shows “${o.label || o.id}”`]));
      const cur0 = s.showWhen && s.showWhen.control ? `c|${s.showWhen.control}|${s.showWhen.is}` : s.showWhen && props_().some((p) => p.id === s.showWhen.property) ? s.showWhen.property : '';
      let showMode = cur0.startsWith('c|') ? 'switch' : cur0 ? 'data' : 'always';
      const showSel = h('select', { class: 'ef-select', 'data-k': 'wst-showwhen', 'aria-label': 'Show only',
        onchange: () => { const x = byId(sel); if (!x) return; const v = showSel.value;
          if (v.startsWith('c|')) { const [, control, is] = v.split('|'); x.showWhen = { control, is }; } else if (v) x.showWhen = { property: v }; else delete x.showWhen; touch(); updateNode(x); } });
      const showHelp = h('p', { class: 'ef-help', 'data-k': 'wst-show-help' });
      const paintShow = () => {
        const opts = showMode === 'data' ? props_().map((p) => [p.id, `${p.name} has a source in the copy`]) : showMode === 'switch' ? segOpts : [];
        showSel.replaceChildren(...opts.map(([v, t]) => h('option', { value: v, text: t })));
        showSel.hidden = showMode === 'always';
        const want = opts.some(([v]) => v === cur()) ? cur() : (opts[0] || [''])[0];
        showSel.value = want || '';
        showHelp.textContent = showMode === 'always' ? 'Always drawn (unless hidden above).' : showMode === 'data' ? 'Left out of a copy whose source for this property has no entity (an optional source left empty).'
          : 'Shown only while that segmented control shows the option — tabs inside a widget.';
        modeBar.querySelectorAll('.wst__segb').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === showMode)));
      };
      const cur = () => { const x = byId(sel); return x && x.showWhen ? (x.showWhen.control ? `c|${x.showWhen.control}|${x.showWhen.is}` : x.showWhen.property) : ''; };
      const setMode = (m) => { showMode = m; paintShow(); const x = byId(sel); if (!x) return; if (m === 'always') delete x.showWhen; else showSel.dispatchEvent(new Event('change')); touch(); updateNode(x); };
      const modeBar = h('div', { class: 'wst__segc', role: 'group', 'aria-label': 'Show', 'data-k': 'wst-show-mode' }, [['always', 'Always', 'mdi:eye-outline', true], ['data', 'With data', 'mdi:link-variant', props_().length > 0],
        ['switch', 'With a tab', 'mdi:view-column-outline', segOpts.length > 0]].map(([m, label, icon, ok]) => h('button', { type: 'button', class: 'wst__segb', 'data-mode': m, 'data-k': `wst-show-${m}`, disabled: !ok || undefined,
        title: m === 'always' ? 'Always shown' : m === 'data' ? (ok ? 'Only when a property has an entity in the copy' : 'Add an entity binding first (Widget settings)') : (ok ? 'Only while a segmented control shows an option' : 'Needs a segmented control in this widget'),
        'aria-pressed': 'false', onclick: () => setMode(m) }, [ico(icon), h('span', { text: label })])));
      paintShow();
      const visibility = section('visibility', 'Visibility', [
        fieldRow('Shown on the dashboard', 'Off: kept in the design but not drawn (Studio shows it faintly).', sw('wst-vis-switch', !s.hidden, 'Shown on the dashboard', flipHidden), 'wst-vis-row'),
        h('div', { class: 'ef-field ef-field--select', 'data-key': 'showWhen' }, [h('label', { class: 'ef-label', text: 'Show' }), modeBar, showSel, showHelp]),
        fieldRow('Locked in the editor', 'Cannot be moved or resized on the canvas by mistake — select it in Layers. No effect on the dashboard.', sw('wst-lock-switch', !!s.locked, 'Locked in the editor', flipLocked), 'wst-lock-row'),
        h('p', { class: 'wst__phelp', text: 'Per-screen (phone / tablet) visibility of single elements is not available; a placed copy as a whole can be shown or hidden by a Home Assistant state in its Configure → Visibility.' })], null, 'mdi:eye-outline');
      /* INTERACTION — what a tap on the element does on the dashboard. Its own Home Assistant action (a button press, a switch's options)
         is part of its Data. */
      const pages = (global.editor && global.editor.getModel ? global.editor.getModel().pages : []) || [];
      const tapSel = h('select', { class: 'ef-select', 'data-k': 'wst-tap', 'aria-label': 'Page to open', onchange: () => { const x = byId(sel); if (!x) return; if (tapSel.value) x.tap = { page: tapSel.value }; else if (x.tap && x.tap.page !== undefined) delete x.tap; touch(); } },
        [...pages.map((p) => h('option', { value: p.id, text: p.name || p.id })), ...(s.tap && !pages.some((p) => p.id === s.tap.page) ? [h('option', { value: s.tap.page, text: `${s.tap.page} (not in this dashboard)` })] : [])]);
      tapSel.value = (s.tap && s.tap.page) || '';
      const tapPage = h('div', { class: 'wst__tapp', hidden: !(s.tap && typeof s.tap.page === 'string') }, [h('label', { class: 'ef-label', text: 'Page' }), tapSel]);
      const ownAct = D.compose.actions ? Object.values(D.compose.actions)[0] : null;
      const tapKind = (t) => (!t ? 'none' : t.open === 'details' || t.open === 'popup' ? t.open : 'page');
      const tapCards = h('div', { class: 'wst__choice wst__choice--2', role: 'radiogroup', 'aria-label': 'On tap', 'data-k': 'wst-tap-kind' }, [['none', 'mdi:cursor-default-click-outline', 'Nothing', ownAct ? 'Only its own action (Data)' : 'A tap does nothing'],
        ['page', 'mdi:arrow-right-bold-box-outline', 'Open a page', pages.length ? `One of the ${pages.length} pages of this dashboard` : 'This dashboard has no other page'],
        ['details', 'mdi:information-outline', 'Show details', 'Its entity’s details (in Home Assistant: its own more-info dialog)'],
        ['popup', 'mdi:card-outline', 'Open the popup', 'The popup chosen where the widget is placed']].map(([v, icon, t, d]) => h('button', {
        type: 'button', class: 'wst__opt', role: 'radio', 'data-k': `wst-tap-${v}`, 'aria-checked': String(tapKind(s.tap) === v), disabled: (v === 'page' && !pages.length && tapKind(s.tap) !== 'page') || undefined,
        onclick: () => { const x = byId(sel); if (!x) return;
          if (v === 'none') delete x.tap; else if (v === 'page') x.tap = { page: tapSel.value || (pages[0] && pages[0].id) || '' }; else x.tap = { open: v };
          if (x.tap && v === 'page' && !x.tap.page) delete x.tap; tapSel.value = (x.tap && x.tap.page) || ''; tapPage.hidden = tapKind(x.tap) !== 'page';
          tapCards.querySelectorAll('.wst__opt').forEach((o) => o.setAttribute('aria-checked', String(o.dataset.k === `wst-tap-${tapKind(x.tap)}`))); touch(); } },
        [ico(icon), h('span', {}, [h('b', { text: t }), h('small', { text: d })])])));
      const interaction = section('interaction', 'Interaction', [h('span', { class: 'wst__flabel', text: 'On tap' }), tapCards, tapPage,
        ownAct ? h('p', { class: 'wst__phelp', text: `Its own action — ${ownAct.label.toLowerCase()} — is set under Data (the property it uses).` }) : null], null, 'mdi:gesture-tap');
      /* CUSTOMIZE EACH COPY: which of this element's own properties every placed copy of the widget may set differently (its title, a
         time, an icon…). Content properties first; the rest under "More properties", searchable. Turning one on lists it in the copy's
         Configure → This copy, under the name given here. */
      const own2 = own.filter((f) => f && typeof f.key === 'string' && /^[A-Za-z][A-Za-z0-9]{0,40}$/.test(f.key) && (global.MaisonStudioWidget ? global.MaisonStudioWidget.SETTABLE() : []).includes(f.type));
      const KIND = { text: 'Text', textarea: 'Text', mdi: 'Icon', color: 'Colour', artwork: 'Picture', image: 'Picture', select: 'Choice', range: 'Number', number: 'Number', boolean: 'On / off' };
      const CONTENT = ['text', 'textarea', 'mdi', 'artwork', 'image'];
      const settingOf = (f) => settings_().find((st) => st.component === s.id && st.key === f.key);
      const copyRow = (f) => {
        const st = settingOf(f);
        const nameIn2 = st ? h('input', { type: 'text', maxlength: '40', class: 'wst__csname', value: st.label, 'data-k': 'wst-copyset-name', 'data-key': f.key, 'aria-label': `Name shown in a copy for ${f.label}`,
          oninput: () => { const t = settingOf(f); if (t) { t.label = nameIn2.value; touch(); } } }) : null;
        const b = h('button', { type: 'button', class: 'ef-switch', role: 'switch', 'data-k': 'wst-copyset', 'data-key': f.key, 'aria-checked': String(!!st), 'aria-label': `Each copy sets ${f.label}`,
          onclick: () => { const c0 = settingOf(f);
            if (c0) def.settings = settings_().filter((x) => x !== c0);
            else settings_().push({ id: `k${hex8()}`, label: `${s.name || s.id} ${f.label}`.slice(0, 40), component: s.id, key: f.key });
            touch(); paintCopy(); } }, [h('span', { class: 'ef-switch__k' })]);
        return h('div', { class: `wst__cs${st ? ' is-on' : ''}`, 'data-key': `copy.${f.key}`, 'data-label': f.label.toLowerCase() }, [
          h('span', { class: 'wst__cst' }, [h('b', { text: f.label }), h('small', { text: `${KIND[f.type] || f.type}${GROUP_TITLE[f.group] ? ` · ${GROUP_TITLE[f.group]}` : ''}` })]), b,
          nameIn2 ? h('label', { class: 'wst__csn' }, [h('span', { text: 'Name in a copy' }), nameIn2]) : null]);
      };
      const copyBody = h('div', { class: 'wst__csbody', 'data-k': 'wst-copyset-list' });
      let copyQ = '', copyMore = false;
      const paintCopy = () => {
        const on = own2.filter((f) => settingOf(f)), main = own2.filter((f) => !settingOf(f) && CONTENT.includes(f.type)), rest = own2.filter((f) => !settingOf(f) && !CONTENT.includes(f.type));
        const match = (f) => !copyQ || `${f.label} ${KIND[f.type] || ''} ${GROUP_TITLE[f.group] || ''}`.toLowerCase().includes(copyQ);
        const find = h('input', { type: 'search', class: 'wst__csfind', placeholder: `Search ${rest.length} more properties`, 'data-k': 'wst-copyset-find', value: copyQ, 'aria-label': 'Search properties',
          oninput: () => { copyQ = find.value.trim().toLowerCase(); copyMore = true; const fx = document.activeElement === find; paintCopy(); if (fx) { const n = copyBody.querySelector('[data-k=wst-copyset-find]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); } } });
        const groupsRest = [...new Set(rest.filter(match).map((f) => f.group || 'item'))];
        const more = h('details', { class: 'wst__csmore', open: copyMore || undefined, ontoggle: (e) => { copyMore = e.currentTarget.open; } }, [h('summary', { 'data-k': 'wst-copyset-more' }, [h('span', { text: `More properties (${rest.length})` })]),
          rest.length > 6 ? find : null, ...groupsRest.map((g) => h('div', { class: 'wst__csg' }, [h('span', { class: 'wst__csgh', text: GROUP_TITLE[g] || g }), ...rest.filter((f) => (f.group || 'item') === g && match(f)).map(copyRow)])),
          groupsRest.length ? null : h('p', { class: 'wst__phelp', text: 'Nothing matches.' })]);
        copyBody.replaceChildren(
          on.length ? h('div', { class: 'wst__csg wst__csg--on' }, [h('span', { class: 'wst__csgh', text: `Set by each copy (${on.length})` }), ...on.map(copyRow)]) : null,
          main.length ? h('div', { class: 'wst__csg' }, [h('span', { class: 'wst__csgh', text: on.length ? 'Suggested' : 'Suggested — the content' }), ...main.map(copyRow)]) : null,
          rest.length ? more : null);
        const bd = copySec && copySec.querySelector('[data-k=wst-badge-copy]'); if (bd) { bd.textContent = on.length ? `${on.length} on` : 'off'; bd.dataset.on = String(on.length > 0); }
      };
      const copySec = own2.length ? section('copy', 'Customize each copy', [h('p', { class: 'ef-help', text: 'Turn a property on and every placed copy of this widget can give it its own value — e.g. a room name — in its Configure → This copy. The design keeps its value as the default.' }), copyBody], 'off', 'mdi:account-edit-outline') : null;
      if (copySec) paintCopy();
      // WHEN: up to 8 rules — while a property's current value passes a test, some of this element's own properties take other values
      const rulesBox = h('div', { class: 'wst__when', 'data-k': 'wst-when' });
      const drawRules = () => {
        const x = byId(sel); if (!x) return;
        const rules = Array.isArray(x.when) ? x.when : [];
        const keys = own2.map((f) => [f.key, f.label]);
        const commitRules = () => { const y = byId(sel); if (!y) return; const w = (y.when || []).filter(Boolean); if (w.length) y.when = w; else delete y.when; touch(); updateNode(y); };
        const row = (r, i) => {
          // a property (then a test and a value) — or a MODE of the widget (its states are the copy's)
          const pSel = h('select', { class: 'ef-select', 'data-k': 'wst-when-prop', 'aria-label': 'Property or mode',
            onchange: () => { if (pSel.value.startsWith('mode:')) { r.mode = pSel.value.slice(5); delete r.property; delete r.test; delete r.value; } else { delete r.mode; r.property = pSel.value; r.test = r.test || 'is'; r.value = r.value ?? ''; } commitRules(); drawRules(); } },
            [...props_().map((p) => h('option', { value: p.id, text: p.name })), ...modes_().filter((m) => m.name).map((m) => h('option', { value: `mode:${m.id}`, text: `Mode: ${m.name}` }))]);
          pSel.value = r.mode ? `mode:${r.mode}` : r.property;
          const tSel = h('select', { class: 'ef-select', 'data-k': 'wst-when-test', 'aria-label': 'Test', onchange: () => { r.test = tSel.value; commitRules(); } },
            [['is', 'is'], ['in', 'is one of'], ['has', 'contains any of'], ['not', 'is not'], ['above', 'is above'], ['below', 'is below']].map(([v, t]) => h('option', { value: v, text: t })));
          tSel.value = r.test;
          const vIn = h('input', { type: 'text', maxlength: '60', class: 'wst__in', value: String(r.value ?? ''), 'data-k': 'wst-when-value', 'aria-label': 'Value',
            oninput: () => { const t = vIn.value.trim(); r.value = ['above', 'below'].includes(r.test) && t !== '' && Number.isFinite(Number(t)) ? Number(t) : t; commitRules(); } });
          const [k0, v0] = Object.entries(r.set || {})[0] || [keys[0] && keys[0][0], ''];
          const kSel = h('select', { class: 'ef-select', 'data-k': 'wst-when-key', 'aria-label': 'Then set', onchange: () => { r.set = { [kSel.value]: sIn.value }; commitRules(); } }, keys.map(([k, l]) => h('option', { value: k, text: l })));
          kSel.value = k0 || '';
          const sIn = h('input', { type: 'text', maxlength: '400', class: 'wst__in', value: String(v0 ?? ''), 'data-k': 'wst-when-set', 'aria-label': 'To',
            oninput: () => { const f = own2.find((y) => y.key === kSel.value), t = sIn.value.trim(); r.set = { [kSel.value]: f && ['range', 'number'].includes(f.type) && t !== '' ? Number(t) : f && f.type === 'boolean' ? t === 'true' : t }; commitRules(); } });
          const del = h('button', { type: 'button', class: 'wst__eact wst__eact--danger', 'data-k': 'wst-when-del', title: 'Remove this rule', 'aria-label': 'Remove this rule', onclick: () => { x.when.splice(i, 1); commitRules(); drawRules(); } }, ico('mdi:delete-outline'));
          return h('div', { class: 'wst__rule', 'data-k': 'wst-when-rule' }, [
            h('div', { class: 'wst__rrow' }, [h('span', { class: 'wst__rw', text: 'When' }), pSel, del]),
            r.mode ? h('div', { class: 'wst__rrow' }, [h('small', { class: 'wst__phelp', text: 'is the current mode (each copy says which of its device’s states it is)' })]) : h('div', { class: 'wst__rrow' }, [tSel, vIn]),
            h('div', { class: 'wst__rrow' }, [h('span', { class: 'wst__rw', text: 'set' }), kSel]),
            h('div', { class: 'wst__rrow' }, [h('span', { class: 'wst__rw', text: 'to' }), sIn])]);
        };
        const add = h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-when-add', disabled: !props_().length || !keys.length || rules.length >= 8 || undefined,
          onclick: () => { const y = byId(sel); y.when = [...(y.when || []), { property: props_()[0].id, test: 'is', value: 'on', set: { [keys[0][0]]: '' } }]; drawRules(); } }, [ico('mdi:plus'), h('span', { text: 'Add rule' })]);
        rulesBox.replaceChildren(...rules.map(row), add, h('p', { class: 'ef-help', text: props_().length ? `Up to 8 rules; a later rule wins. “is one of” and “contains any of” take a list: washing, heating. E.g. When Person is home set Border colour to #2fd36b. Values are checked like the property itself.` : 'Add an entity binding first (Widget settings → Entity bindings).' }));
        const bd = whenSec && whenSec.querySelector('[data-k=wst-badge-when]'); if (bd) bd.textContent = rules.length ? String(rules.length) : '';
      };
      const whenSec = section('when', 'When… (conditional values)', [rulesBox], Array.isArray(s.when) && s.when.length ? String(s.when.length) : '', 'mdi:call-split');
      drawRules();
      // ELEMENT STYLE (every element type): opacity, blend, blur, shadows / glow that follow its outline, clip with corner radii
      const P = global.IniqPaint, BL = (W && W.BLENDS) || ['normal'];
      const stKey = (k) => ({ get: (o) => (o.style || {})[k], set: (o, v) => { o.style = { ...(o.style || {}) }; if (v === undefined || v === null || v === '' || (k === 'blend' && v === 'normal') || (k === 'clip' && !v)) delete o.style[k]; else o.style[k] = v; if (!Object.keys(o.style).length) delete o.style; } });
      const styleFields = [
        { key: 'style.opacity', type: 'range', label: 'Element opacity', group: 'estyle', min: 0, max: 100, step: 1, unit: '%', auto: 'Opaque', autoValue: 100, optional: true, ...stKey('opacity') },
        { key: 'style.blend', type: 'select', label: 'Blend mode', group: 'estyle', options: BL.map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1).replace('-', ' ') })), ...stKey('blend'), get: (o) => (o.style || {}).blend || 'normal' },
        { key: 'style.blur', type: 'range', label: 'Blur', group: 'estyle', min: 0, max: 40, step: 1, unit: 'px', auto: 'None', autoValue: 0, optional: true, ...stKey('blur') },
        ...(P ? [{ ...P.listField('style.shadows', 'Shadows and glow (follow the element’s outline; a glow: X 0, Y 0, a colour, a blur)', 'estyle', 'shadows', { spread: false }), group: 'estyle' }] : []),
        { key: 'style.clipTo', type: 'select', label: 'Clip to another element (its outline)', group: 'estyle', ...stKey('clipTo'), get: (o) => (o.style || {}).clipTo || '',
          options: [{ value: '', label: 'None' }, ...list().filter((y) => y.id !== s.id).map((y) => ({ value: y.id, label: y.name || y.id }))],
          help: 'E.g. a photo cut to a card with a tab: the photo shows only inside that card. Moving either keeps them together.' },
        { key: 'style.clip', type: 'boolean', label: 'Clip to its box', group: 'estyle', ...stKey('clip'), get: (o) => (o.style || {}).clip === true },
        { key: 'style.radius', type: 'range', label: 'Clip corner radius', group: 'estyle', min: 0, max: 400, step: 1, unit: 'px', auto: 'Square', autoValue: 0, optional: true, when: (o) => (o.style || {}).clip === true, ...stKey('radius') },
        ...[['radiusTL', 'Top-left'], ['radiusTR', 'Top-right'], ['radiusBR', 'Bottom-right'], ['radiusBL', 'Bottom-left']].map(([k, l]) => ({ key: `style.${k}`, type: 'range', label: `${l} corner`, group: 'estyle', half: true,
          min: 0, max: 400, step: 1, unit: 'px', optional: true, when: (o) => (o.style || {}).clip === true, ...stKey(k) }))];
      const styleForm = Form.create({ type: { fields: styleFields, groups: [['estyle', '', '']] }, config: { style: clone(s.style || {}) }, scope,
        onChange: (c) => { const x = byId(sel); if (!x) return; if (c.style && Object.keys(c.style).length) x.style = clone(c.style); else delete x.style; touch(); updateNode(x); } });
      const styleSec = section('estyle', 'Element style', [styleForm.el]);
      props.replaceChildren(...[h('div', { class: 'wst__ptitle' }, [h('span', { class: 'wst__ptic' }, ico(elIcon(s.type))), h('span', { class: 'wst__ptt' }, [h('b', { text: D.name }), title]),
        h('button', { type: 'button', class: 'wst__tb wst__tb--sm', 'data-k': 'wst-to-widget', title: 'Widget settings (the widget itself)', 'aria-label': 'Widget settings', onclick: () => openSettings() }, ico('mdi:cog-outline'))]),
        actions, form.el].filter(Boolean));
      // THE SEVEN SECTIONS: Studio's own groups join the element's in the section each belongs to (General · Appearance · Layout & Position ·
      // Data & Home Assistant · Behavior & Actions · Animation · Advanced)
      if (form.place) { form.place(identity, 'identity', { first: true }); form.place(styleSec, 'estyle'); form.place(layout, 'layout'); form.place(interaction, 'interaction');
        form.place(visibility, 'visibility'); form.place(copySec, 'copysettings'); form.place(whenSec, 'when'); }
      else props.append(...[identity, styleSec, visibility, interaction, copySec, whenSec, layout].filter(Boolean));
      // EDIT beside its Property: the ONE definition of that property (family, value, source, preview entity) — the same editor as the widget's
      const pf = form.el.querySelector('.ef-field[data-key="binding.property"]');
      paintTruth = null;
      if (pf) {
        const back = () => { formFor = null; drawProps(); };
        editLink = h('button', { type: 'button', class: 'ed-btn ed-btn--sm wst__pedit', 'data-k': 'wst-propedit-here', onclick: () => {
          const x = byId(sel), p = x && x.binding && props_().find((y) => y.id === x.binding.property);
          if (!p || props.querySelector('[data-k=wst-peditor]')) return;
          pf.after(propertyEditor({ prop: p, compose: D.compose, onDone: back, onCancel: back }));
        } }, h('span', { text: 'Edit property' }));
        editLink.hidden = !(s.binding && s.binding.property);
        pf.append(editLink);
        // CONNECT TO AN ENTITY — the short way: pick an entity; its source and property are made (or reused) behind the scenes
        const qc = quickConnect(s, D.compose);
        if (qc) pf.before(qc);
        // the TRUTH: what this control does with Home Assistant right now (nothing, without a property)
        truth = h('p', { class: 'wst__truth', 'data-k': 'wst-truth' });
        paintTruth = () => { const x = byId(sel), p = x && x.binding && bindCtx.properties().find((y) => y.id === x.binding.property); truth.textContent = BIND.describe(D.compose, p || null, x && x.binding); truth.dataset.bound = String(!!p); };
        paintTruth();
        pf.append(truth);
      }
      remember(props);
      boxFields();
    }

    /** SEVERAL elements selected: what they are, and the arrange tools (their own properties: select one) */
    function drawMultiProps() {
      unwatchRows.splice(0).forEach((f) => f()); form = null; formFor = null;
      const xs = chosen(), b = bounds(xs);
      const tool = (k) => { const src0 = arrange.querySelector(`[data-k="${k}"]`); return h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': `${k}-p`, disabled: src0.disabled || undefined, onclick: () => src0.click() }, h('span', { text: src0.title })); };
      props.replaceChildren(h('div', { class: 'wst__ptitle' }, [h('b', { text: 'Selection' }), h('span', { class: 'wst__pname', 'data-k': 'wst-pname', text: `${xs.length} elements` })]),
        section('selection', 'Selected', [h('ul', { class: 'wst__mlist' }, xs.map((x) => h('li', { text: `${x.name} · ${(IC.get(x.type) || {}).name || x.type}${x.locked ? ' · locked' : ''}` }))),
          h('p', { class: 'wst__hint', text: `Bounds ${b.x}, ${b.y} · ${b.w} × ${b.h} logical px. Select one element to edit its own properties.` })]),
        section('arrange', 'Arrange', [h('div', { class: 'wst__acts' }, ['wst-align-left', 'wst-align-center', 'wst-align-right', 'wst-align-top', 'wst-align-middle', 'wst-align-bottom'].map(tool)),
          h('div', { class: 'wst__acts' }, ['wst-dist-h', 'wst-dist-v', 'wst-stack-h', 'wst-stack-v'].map(tool)), h('div', { class: 'wst__acts' }, ['wst-group', 'wst-ungroup'].map(tool)),
          // LAYER ORDER of the whole selection (kept in its own order)
          h('div', { class: 'wst__acts', 'data-k': 'wst-multi-order' }, [['wst-to-back', 'To back', 'back'], ['wst-back', 'Backward', -1], ['wst-fwd', 'Forward', 1], ['wst-to-front', 'To front', 'front']]
            .map(([k, t, d]) => h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': k, onclick: () => restack(d) }, h('span', { text: t })))),
          h('div', { class: 'wst__acts' }, [h('button', { type: 'button', class: 'ed-btn ed-btn--sm ed-btn--danger', 'data-k': 'wst-del', onclick: () => remove() }, h('span', { text: `Delete ${xs.length}` }))])]));
      remember(props);
    }
    /* ---- WIDGET SETTINGS (the toolbar's gear — whatever is selected): a popup over the editor with every widget-level setting in sections
       (General · Canvas and size · Appearance · Entity bindings · Customize each copy · File and library) and a section list to jump to.
       Closing it keeps the selection and the canvas as they were. */
    let wsOpen = false, wsForm = null, wsWrap = null;
    const wsBody = h('div', { class: 'wst__props wst__wsbody', 'data-k': 'wst-settings-body' });
    const WS_SECTIONS = [['general', 'General', 'mdi:information-outline'], ['canvas', 'Canvas and size', 'mdi:crop-free'], ['appearance', 'Appearance', 'mdi:palette-outline'],
      ['bindings', 'Entity bindings', 'mdi:link-variant'], ['copies', 'Customize each copy', 'mdi:account-edit-outline'], ['file', 'File and library', 'mdi:package-variant-closed']];
    const wsNav = h('nav', { class: 'wst__wsnav', 'aria-label': 'Widget settings sections' });
    const wsTitle = h('span', { class: 'wst__wstn', 'data-k': 'wst-settings-name' });
    function paintSettingsName() { wsTitle.textContent = def ? def.name || 'New widget' : ''; }
    function openSettings(sectionId = null) {
      if (!def) return;
      closeOverlays();
      if (!wsOpen) {
        wsOpen = true;
        wsWrap = h('div', { class: 'wst__wswrap', 'data-k': 'wst-settings-wrap', onpointerdown: (e) => { if (e.target === wsWrap) closeSettings(); } },
          h('div', { class: 'wst__ws', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Widget settings', 'data-k': 'wst-settings-popup' }, [
            h('header', { class: 'wst__wshead' }, [ico('mdi:cog-outline', 'wst__wsic'), h('div', { class: 'wst__wst' }, [h('h3', { text: 'Widget settings' }), wsTitle]),
              h('button', { type: 'button', class: 'iqsg__x', 'data-k': 'wst-settings-close', title: 'Close (Esc)', 'aria-label': 'Close widget settings', onclick: () => closeSettings() }, ico('mdi:close'))]),
            h('div', { class: 'wst__wsmain' }, [wsNav, wsBody])]));
        dlg.append(wsWrap);
      }
      renderSettings();
      if (sectionId) { const t = wsBody.querySelector(`[data-sec="${sectionId}"]`); if (t) t.scrollIntoView({ block: 'start' }); }
    }
    function closeSettings() {
      if (!wsOpen) return;
      wsOpen = false; if (wsWrap) wsWrap.remove(); wsWrap = null; wsForm = null;
      unwatchRows.splice(0).forEach((f) => f());
      formFor = null; drawProps();                                   // the element panel again — the same selection, the bindings it lists up to date
    }
    function renderSettings() {
      if (!wsOpen || !def) return;
      const top = wsBody.scrollTop;
      paintSettingsName();
      drawWidgetProps();
      wsNav.replaceChildren(...WS_SECTIONS.filter(([id]) => wsBody.querySelector(`[data-sec="${id}"]`)).map(([id, label, icon]) => h('button', { type: 'button', class: 'wst__wsnb', 'data-k': `wst-settings-nav-${id}`,
        onclick: () => { const t = wsBody.querySelector(`[data-sec="${id}"]`); if (t) t.scrollIntoView({ block: 'start', behavior: 'smooth' }); wsNav.querySelectorAll('.wst__wsnb').forEach((b) => b.setAttribute('aria-current', String(b === wsNav.querySelector(`[data-k="wst-settings-nav-${id}"]`)))); } },
        [ico(icon), h('span', { text: label })])));
      wsBody.scrollTop = top;
    }
    const wsSection = (id, title, intro, kids) => h('section', { class: 'wst__wss', 'data-sec': id }, [h('h4', { class: 'wst__wssh', text: title }), intro ? h('p', { class: 'wst__wssi', text: intro }) : null, ...kids]);
    /* ---- the WIDGET's own settings (rendered into the settings popup) */
    function drawWidgetProps() {
      const fields = [
        { key: 'name', type: 'text', label: 'Name', group: 'widget', maxLength: 60, required: true },
        { key: 'category', type: 'select', label: 'Category', group: 'widget', options: categories.map(([value, label]) => ({ value, label })),
          help: 'Where it is listed in the gallery.' },
        { key: 'description', type: 'text', label: 'Description', group: 'widget', optional: true, maxLength: 200 },
        { key: 'icon', type: 'mdi', label: 'Gallery icon', group: 'widget', help: 'Shown in Add to dashboard.' }];
      wsForm = Form.create({ type: { fields, groups: [['widget', '', '']] },
        config: { name: def.name, ...def.meta }, scope,
        onChange: (c) => { if (!def) return; def.name = typeof c.name === 'string' ? c.name : def.name; def.meta = { ...def.meta, category: c.category, description: c.description || '', icon: c.icon || def.meta.icon };
          nameIn.value = def.name; paintSettingsName(); touch(); } });
      // the COLLECTION: the organisational group the widget belongs to (required) — an existing one, or a new one created right here
      const sel0 = h('select', { class: 'ef-select wst__csel', 'data-k': 'wst-collection', 'aria-label': 'Collection',
        onchange: () => { def.meta.collection = sel0.value; lastCollection = sel0.value; touch(); } });
      const fill = () => { const list = collections();
        sel0.replaceChildren(...(def.meta.collection && list.some((c) => c.id === def.meta.collection) ? [] : [h('option', { value: '', text: 'Choose a collection…' })]),
          ...list.map((c) => h('option', { value: c.id, text: c.name })));
        sel0.value = list.some((c) => c.id === def.meta.collection) ? def.meta.collection : ''; };
      fill();
      const nameNew = h('input', { type: 'text', class: 'wst__cname', maxlength: '60', placeholder: 'Collection name — e.g. Maison', 'aria-label': 'New collection name', 'data-k': 'wst-collection-name' });
      const err = h('small', { class: 'wst__cerr', role: 'alert', 'data-k': 'wst-collection-err' });
      const create = async () => {
        const n = nameNew.value.trim();
        if (!n) { err.textContent = 'Give the collection a name'; nameNew.focus(); return; }
        if (!createCollection) { err.textContent = 'Collections can be created when IniqDash runs on its server'; return; }
        err.textContent = 'Creating…';
        const r = await createCollection(n);
        if (!r || !r.ok) { err.textContent = r && r.error === 'name_taken' ? 'A collection with this name exists — choose it above' : r && r.error === 'name_invalid' ? 'Use plain text, 1–60 characters' : 'Not created'; return; }
        def.meta.collection = r.collection.id; lastCollection = r.collection.id; touch();
        err.textContent = ''; nameNew.value = ''; adder.hidden = true; btnNewC.hidden = false; fill(); sel0.focus();
      };
      nameNew.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); create(); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); adder.hidden = true; btnNewC.hidden = false; } });
      const adder = h('div', { class: 'wst__cnew', hidden: true }, [nameNew,
        h('button', { type: 'button', class: 'ed-btn ed-btn--sm ed-btn--primary', 'data-k': 'wst-collection-create', onclick: create }, h('span', { text: 'Create' })),
        h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-collection-cancel', onclick: () => { adder.hidden = true; btnNewC.hidden = false; err.textContent = ''; } }, h('span', { text: 'Cancel' }))]);
      const btnNewC = h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-collection-new', onclick: () => { adder.hidden = false; btnNewC.hidden = true; nameNew.focus(); } }, h('span', { text: '+ New' }));
      const coll = h('div', { class: 'wst__coll' }, [h('label', { class: 'wst__clabel', text: 'Collection' }), h('div', { class: 'wst__crow' }, [sel0, btnNewC]), adder, err,
        h('small', { class: 'wst__chelp', text: 'Your own grouping in Add to dashboard (e.g. Maison).' })]);
      wsBody.replaceChildren(
        wsSection('general', 'General', 'How the finished widget is found in Add to dashboard.', [h('div', { class: 'wst__wmeta', 'data-k': 'wst-meta' }, [wsForm.el, coll])]),
        wsSection('canvas', 'Canvas and size', 'The design size, and how a placed copy is sized on a dashboard.', [canvasSection()]),
        wsSection('appearance', 'Appearance', null, [appearanceSection()]),
        wsSection('bindings', 'Entity bindings', 'The Home Assistant data this widget uses. Each binding (a property) reads one value from a source; every placed copy chooses ONE entity per source.', [dataProperties(), sourceGroups() || h('p', { class: 'wst__phelp', text: 'Sources appear here once a property exists.' }), modesSection()]),
        wsSection('copies', 'Customize each copy', 'What every placed copy may set differently — its own title, times, icon… Turn it on for an element property in that element\'s Customize each copy.', [copySettings() || h('p', { class: 'wst__phelp', 'data-k': 'wst-copyset-none', text: 'No per-copy settings yet.' })]),
        wsSection('file', 'File and library', null, [libraryFile()]));
      remember(wsBody);
    }
    /** APPEARANCE: a Studio widget has no hidden "card" of its own — its look is its elements (a background shape, borders, shadows); a placed
        copy's corners and visibility are the dashboard's (Configure → Appearance). This lists the elements that make the background. */
    function appearanceSection() {
      const cw = def.canvas.w, ch = def.canvas.h;
      const bg = list().filter((x) => x.w * x.h >= cw * ch * 0.6 && ['shape', 'panel', 'image', 'image-overlay'].includes(x.type));
      return h('div', { class: 'wst__appear', 'data-k': 'wst-appearance' }, [
        h('p', { class: 'wst__phelp', text: 'The widget’s background, border, corner radius and shadows are the properties of its background element (usually a Shape that fills the canvas). A placed copy’s corners and visibility are set on the dashboard (Configure → Appearance / Visibility).' }),
        bg.length ? h('div', { class: 'wst__bglist' }, bg.map((x) => h('button', { type: 'button', class: 'wst__bgrow', 'data-k': 'wst-appearance-select', 'data-cid': x.id, onclick: () => { closeSettings(); select(x.id); } },
          [ico(elIcon(x.type)), h('span', {}, [h('b', { text: x.name }), h('small', { text: `${(IC.get(x.type) || {}).name || x.type} · ${x.w} × ${x.h} — edit its fill, border, radius, shadows` })]), ico('mdi:chevron-right')])))
          : h('div', { class: 'wst__acts' }, [h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-appearance-add', onclick: () => { closeSettings(); add('shape'); const x = byId(sel); if (x) { x.x = 0; x.y = 0; x.w = cw; x.h = ch; def.components.splice(def.components.indexOf(x), 1); def.components.unshift(x); touch(); draw(); formFor = null; drawProps(); } } },
            [ico('mdi:shape-outline'), h('span', { text: 'Add a background shape' })])])]);
    }

    /* ---- MODES: named states of the device this widget shows (Washing, Spinning…) — each: a name, the property it watches and the words
       its value contains by default. An element's When… rule can then say "Mode: Spinning" instead of a test; every placed COPY maps its
       own device's states to the modes and may choose its own look per mode (the copy's Edit → Modes). */
    function modesSection() {
      const box = h('div', { class: 'wst__modes', 'data-k': 'wst-modes' });
      const hex8 = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, '0')).join('');
      const redraw = () => { touch(); if (wsOpen) renderSettings(); };
      const rows = modes_().map((m, i) => h('div', { class: 'wst__mode', 'data-k': 'wst-mode', 'data-mode': m.id }, [
        h('input', { type: 'text', class: 'wst__in', maxlength: '40', value: m.name || '', 'data-k': 'wst-mode-name', 'aria-label': 'Mode name', placeholder: 'e.g. Spinning',
          onchange: (e) => { m.name = e.target.value.trim(); redraw(); } }),
        (() => { const sel0 = h('select', { class: 'ef-select', 'data-k': 'wst-mode-prop', 'aria-label': 'Watches the property', onchange: (e) => { m.property = e.target.value; redraw(); } },
          props_().map((p) => h('option', { value: p.id, text: p.name }))); sel0.value = m.property; return sel0; })(),
        h('input', { type: 'text', class: 'wst__in', maxlength: '120', value: m.words || '', 'data-k': 'wst-mode-words', 'aria-label': 'Its value contains (default)', placeholder: 'spin, drain',
          onchange: (e) => { m.words = e.target.value.trim(); redraw(); } }),
        h('button', { type: 'button', class: 'wst__eact wst__eact--danger', 'data-k': 'wst-mode-del', title: 'Remove this mode (and the rules that use it)', 'aria-label': 'Remove this mode',
          onclick: () => { modes_().splice(i, 1); list().forEach((x) => { if (Array.isArray(x.when)) { x.when = x.when.filter((r) => r.mode !== m.id); if (!x.when.length) delete x.when; } }); redraw(); drawProps(); } }, ico('mdi:delete-outline'))]));
      const add = h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-mode-add', disabled: !props_().length || modes_().length >= 16 || undefined,
        onclick: () => { modes_().push({ id: `m${hex8()}`, name: `Mode ${modes_().length + 1}`, property: props_()[0].id, words: '' }); redraw(); } }, [ico('mdi:plus'), h('span', { text: 'Add a mode' })]);
      box.append(h('b', { class: 'wst__flabel', text: 'Modes' }),
        h('p', { class: 'wst__phelp', text: 'Named states of the device (Washing, Spinning…): the property they watch and the words its value contains by default. An element’s When… rule can use a mode; each placed copy maps its own device’s states to the modes and may choose its own look per mode.' }),
        ...rows, add);
      return box;
    }

    /* ---- the widget's DATA PROPERTIES (no component selected): one compact row per property — its name, "Family · Value", its source,
       its current preview value, who uses it — with Edit and Delete (a property in use: confirm, then its components go back to None). */
    let unwatchRows = [];
    function dataProperties() {
      const body = h('div', { class: 'wst__dprops', 'data-k': 'wst-dataprops' });
      const usersOf = (pid) => list().filter((x) => (x.binding && x.binding.property === pid) || (Array.isArray(x.when) && x.when.some((r) => r && r.property === pid)) || (x.showWhen && x.showWhen.property === pid));
      const how = (x, pid) => [x.binding && x.binding.property === pid ? null : Array.isArray(x.when) && x.when.some((r) => r && r.property === pid) ? 'When… rule' : 'Show condition'].filter(Boolean);
      // inside Widget settings every change redraws the whole popup (the sources and per-copy lists below depend on the properties)
      const redraw = () => { if (wsOpen) renderSettings(); else draw(); };
      const draw = () => {
        unwatchRows.splice(0).forEach((f) => f());
        const rows = props_().map((p) => {
          const g = groups().find((y) => y.id === p.group) || {}, fam = BIND.familyOf(g.family), users = usersOf(p.id);
          const cur = h('small', { class: 'wst__pcur', 'data-k': 'wst-propcurrent' });
          if (g.preview) unwatchRows.push(BIND.watchPreview(g.family, p, g.preview, (r) => { cur.textContent = `Preview: ${r.status === 'ready' ? r.text : r.text.toLowerCase()}`; cur.dataset.status = r.status; }));
          else { cur.textContent = 'No preview entity'; cur.dataset.status = 'none'; }
          const confirm = h('div', { class: 'wst__confirm', 'data-k': 'wst-propconfirm', hidden: true });
          const row = h('div', { class: 'wst__prop', 'data-k': 'wst-prop', 'data-prop': p.name }, [
            h('div', { class: 'wst__prow' }, [h('b', { class: 'wst__pn', text: p.name }),
              h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-propedit', onclick: () => { unwatchRows.splice(0).forEach((f) => f()); row.replaceWith(propertyEditor({ prop: p, onDone: () => { refreshUsers(p.id); redraw(); }, onCancel: () => redraw() })); } }, h('span', { text: 'Edit' })),
              h('button', { type: 'button', class: 'ed-btn ed-btn--sm ed-btn--ghost', 'data-k': 'wst-propdel', onclick: () => {
                const u = usersOf(p.id);
                if (!u.length) { deleteProperty(p.id); redraw(); return; }
                confirm.replaceChildren(h('p', { text: `${p.name} is used by ${u.length} component${u.length === 1 ? '' : 's'} (${u.map((x) => x.name || x.id).join(', ')}).` }),
                  h('div', { class: 'wst__acts' }, [h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-propconfirm-cancel', onclick: () => { confirm.hidden = true; } }, h('span', { text: 'Cancel' })),
                    h('button', { type: 'button', class: 'ed-btn ed-btn--sm ed-btn--danger', 'data-k': 'wst-propconfirm-ok', onclick: () => { deleteProperty(p.id); redraw(); } }, h('span', { text: 'Remove property and unbind components' }))]));
                confirm.hidden = false; } }, h('span', { text: 'Delete' }))]),
            h('small', { class: 'wst__pmeta', 'data-k': 'wst-propmeta', text: `${fam ? fam.label : g.family || '—'} · ${BIND.valueOf(g.family, p).label}` }),
            h('small', { class: 'wst__pmeta', 'data-k': 'wst-propsource', text: `Source: ${g.label || '—'}` }),
            cur,
            h('small', { class: `wst__users${users.length ? '' : ' is-unused'}`, 'data-k': 'wst-propusers', text: users.length ? `Used by: ${users.map((x) => `${x.name || x.id}${how(x, p.id).length ? ` (${how(x, p.id)[0]})` : ''}`).join(', ')}` : 'Unused' }),
            confirm]);
          return row;
        });
        const add = h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-prop-add', onclick: () => { add.hidden = true; body.append(propertyEditor({ onDone: () => redraw(), onCancel: () => redraw() })); } }, h('span', { text: '+ Add property' }));
        body.replaceChildren(...(rows.length ? rows : [h('p', { class: 'wst__phelp', text: 'No data properties yet — add one (e.g. Room Temperature: a sensor\'s state), then choose it on a component.' })]), add);
      };
      draw();
      return section('dataprops', 'Properties', [body], props_().length || null);
    }
    /** the CANVAS: the widget's own design size in logical px (a placed copy scales it to its cell). Shrinking keeps every element inside. */
    function setCanvas(w, h, why = 'Canvas resized') {
      const W0 = Math.round(Math.max(CANVAS_LIMITS.min, Math.min(CANVAS_LIMITS.max, w))), H0 = Math.round(Math.max(CANVAS_LIMITS.min, Math.min(CANVAS_LIMITS.max, h)));
      if (!def || (W0 === def.canvas.w && H0 === def.canvas.h)) return;
      // a widget that FILLS its cell: resizing the canvas moves / stretches the elements by their pins (what a cell of that shape shows)
      if (def.canvas.fit !== 'fit' && W && W.geo) list().forEach((x) => { const g = W.geo(x, { cw: def.canvas.w, ch: def.canvas.h, W: W0, H: H0 }, true); x.x = Math.round(g.x); x.y = Math.round(g.y); x.w = Math.round(g.w); x.h = Math.round(g.h); });
      def.canvas = { ...def.canvas, w: W0, h: H0 }; list().forEach((x) => clamp(x));
      touch(); draw(); status.textContent = `${why}: ${W0} × ${H0}`;
      dlg.querySelectorAll('[data-k=wst-canvas-w]').forEach((i) => { if (document.activeElement !== i) i.value = String(W0); });
      dlg.querySelectorAll('[data-k=wst-canvas-h]').forEach((i) => { if (document.activeElement !== i) i.value = String(H0); });
    }
    function canvasSection() {
      const field = (k, label, get) => { const i = h('input', { type: 'number', min: String(CANVAS_LIMITS.min), max: String(CANVAS_LIMITS.max), step: '1', class: 'wst__num', 'data-k': k, 'aria-label': label, value: String(get()),
        onchange: () => { const v = Number(i.value); if (Number.isFinite(v)) setCanvas(k === 'wst-canvas-w' ? v : def.canvas.w, k === 'wst-canvas-h' ? v : def.canvas.h); } });
        return h('label', { class: 'wst__field' }, [h('span', { text: label }), i]); };
      const fit = h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-canvas-fit', onclick: () => {
        if (!list().length) return; const b = bounds(list()); setCanvas(b.x + b.w + b.x, b.y + b.h + b.y, 'Canvas fitted to the content'); } }, h('span', { text: 'Fit to content' }));
      // DASHBOARD SIZING: Fill (the design takes the cell's shape, elements follow their pins) or Fit (scaled whole) — two clear choices
      const mode = h('div', { class: 'wst__choice', role: 'radiogroup', 'aria-label': 'In a dashboard cell', 'data-k': 'wst-canvas-mode' }, [
        ['fill', 'mdi:arrow-expand-all', 'Fill the cell', 'Like a standard widget: the design takes the cell\'s shape — each element follows its pins (Layout).'],
        ['fit', 'mdi:crop-free', 'Fit the whole design', 'The design is scaled as a whole into the cell; empty bands where the shape differs.']].map(([v, icon, t, d]) => h('button', {
        type: 'button', class: 'wst__opt', role: 'radio', 'data-k': `wst-canvas-mode-${v}`, 'aria-checked': String((def.canvas.fit === 'fit' ? 'fit' : 'fill') === v),
        onclick: () => { if (v === 'fit') def.canvas = { ...def.canvas, fit: 'fit' }; else { const { fit: f0, ...rest } = def.canvas; void f0; def.canvas = rest; }
          mode.querySelectorAll('.wst__opt').forEach((o) => o.setAttribute('aria-checked', String(o.dataset.k === `wst-canvas-mode-${v}`))); touch(); draw(); paintSizes(); } },
        [ico(icon), h('span', {}, [h('b', { text: t }), h('small', { text: d })])])));
      const minIn = h('input', { type: 'number', min: '20', max: '100', step: '5', class: 'wst__num', 'data-k': 'wst-canvas-minscale', 'aria-label': 'Smallest size on a dashboard (% of the design)', placeholder: 'none',
        value: def.canvas.minScale ? String(def.canvas.minScale) : '',
        onchange: () => { const v = Math.round(Number(minIn.value)); if (minIn.value === '' || !Number.isFinite(v)) { const { minScale: m0, ...rest } = def.canvas; void m0; def.canvas = rest; }
          else def.canvas = { ...def.canvas, minScale: Math.max(20, Math.min(100, v)) }; minIn.value = def.canvas.minScale ? String(def.canvas.minScale) : ''; touch(); paintSizes(); } });
      // what the dashboard does with it: the recommended size of a new copy and the grips' minimum (computed by the widget itself)
      const sizes = h('div', { class: 'wst__stats', 'data-k': 'wst-canvas-sizes' });
      const paintSizes = () => {
        const cfg = { name: def.name, canvas: def.canvas, components: [] };
        const rec = W && W.sizeFor ? W.sizeFor(cfg) : null, c = W && W.constraints ? W.constraints(cfg) : null;
        sizes.replaceChildren(h('div', { class: 'wst__stat', 'data-k': 'wst-size-recommended' }, [h('small', { text: 'New copy (recommended)' }), h('b', { text: rec ? `${rec.w} × ${rec.h} grid units` : '—' })]),
          h('div', { class: 'wst__stat', 'data-k': 'wst-size-minimum' }, [h('small', { text: 'Smallest (grips)' }), h('b', { text: c && c.minH > 1 ? `${c.minW.desktop} col × ${c.minH} rows` : 'no minimum' })]));
      };
      paintSizes();
      return h('div', { class: 'wst__canvasset', 'data-k': 'wst-canvas-settings' }, [
        h('div', { class: 'wst__box wst__box--2' }, [field('wst-canvas-w', 'Width (logical px)', () => def.canvas.w), field('wst-canvas-h', 'Height (logical px)', () => def.canvas.h)]),
        h('div', { class: 'wst__acts' }, [fit, h('small', { class: 'wst__phelp', text: `${CANVAS_LIMITS.min}–${CANVAS_LIMITS.max} px. Or drag the blue handle at the canvas's bottom-right corner.` })]),
        h('span', { class: 'wst__flabel', text: 'In a dashboard cell' }), mode,
        h('label', { class: 'wst__field wst__field--row' }, [h('span', {}, [h('b', { text: 'Smallest size on a dashboard' }), h('small', { text: '% of the design — the grips never make a copy smaller (empty: no minimum).' })]), minIn]),
        h('span', { class: 'wst__flabel', text: 'On a dashboard' }), sizes]);
    }
    /** the WIDGET FILE: duplicate · delete (refused while dashboards use it) · export · import */
    function libraryFile() {
      const note = h('p', { class: 'ef-help', 'data-k': 'wst-file-msg', role: 'status' });
      const saved = src && src.kind === 'def' && library && library.get(src.id);
      const dupBtn = h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-file-duplicate', onclick: () => {
        // a copy of the design as it is now (unsaved changes included), not yet saved: a new widget named "… copy"
        const d = clone(def); d.name = `${(def.name || 'Widget').slice(0, 54)} copy`; def = d; src = null; sel = null; multi = new Set(); nameIn.value = def.name;
        status.textContent = 'A copy — not saved yet'; refreshPick(); draw(); drawProps(); resetHist(); touch(); } }, h('span', { text: 'Duplicate widget' }));
      const delBtn = h('button', { type: 'button', class: 'ed-btn ed-btn--sm ed-btn--danger', 'data-k': 'wst-file-delete', disabled: !saved || undefined, onclick: async () => {
        if (!saved) return;
        if (delBtn.dataset.armed !== '1') { delBtn.dataset.armed = '1'; delBtn.querySelector('span').textContent = 'Delete — click again to confirm'; return; }
        const r = await library.remove(src.id, src.revision);
        if (r.ok) { def = null; src = null; sel = null; multi = new Set(); status.textContent = 'Widget deleted'; refreshPick(); draw(); drawProps(); resetHist(); return; }
        delBtn.dataset.armed = ''; delBtn.querySelector('span').textContent = 'Delete widget';
        note.textContent = r.error === 'in_use' ? `Not deleted: it is placed on ${r.dashboards.map((d) => `“${d.name}”`).join(', ')}. Remove those copies first.`
          : r.error === 'conflict' ? 'Not deleted: it was changed elsewhere — reopen it first.' : `Not deleted (${r.error}).`; } }, h('span', { text: 'Delete widget' }));
      const expBtn = h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-file-export', disabled: !saved || undefined, onclick: () => {
        const file = library.exportFile([src.id]), url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' }));
        const a = h('a', { href: url, download: `${String(def.name || 'widget').replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 60)}.iniqdash-widget.json` });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
        note.textContent = dirty ? 'Exported the SAVED version (save first to include the unsaved changes).' : 'Exported.'; } }, h('span', { text: 'Export…' }));
      const fileIn = h('input', { type: 'file', accept: '.json,application/json', 'data-k': 'wst-file-import-input', hidden: true, onchange: async () => {
        const f = fileIn.files && fileIn.files[0]; fileIn.value = ''; if (!f) return;
        if (f.size > 2_000_000) { note.textContent = 'Not imported: the file is too large.'; return; }
        let data = null; try { data = JSON.parse(await f.text()); } catch (e) { note.textContent = 'Not imported: not a JSON file.'; return; }
        const r = await library.importFile(data, def && def.meta && def.meta.collection);
        if (r.error === 'not_a_studio_file') { note.textContent = 'Not imported: not an IniqDash widget file.'; return; }
        note.textContent = `${r.imported.length} imported${r.failed.length ? ` · ${r.failed.length} refused (${r.failed.map((x) => `${x.name}: ${x.error}`).join('; ')})` : ''}.`;
        refreshPick(); if (r.imported.length) load(`def:${r.imported[0].id}`); } });
      const impBtn = h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-file-import', onclick: () => fileIn.click() }, h('span', { text: 'Import…' }));
      // DESIGN PACKAGES (server/StudioPackages.php): install / update a design ZIP · export this widget as one (its pictures included)
      const pkgNote = (r) => r.ok ? `${r.package.name} ${r.package.version} ${r.action === 'updated' ? `updated (was ${r.from})` : r.action}: ${r.widgets.map((w) => w.name).join(', ')}.`
        : r.error === 'already_installed' ? `Not installed: version ${r.installed} is already installed.` : r.error === 'downgrade' ? `Not installed: a newer version (${r.installed}) is installed.`
          : r.error === 'engine_too_old' ? `Not installed: it needs Widget Studio engine ${r.required} (this IniqDash has ${r.current}) — update IniqDash first.`
            : r.error === 'zip_unavailable' ? 'Not installed: this server cannot read ZIP files (PHP zip extension missing).' : r.error === 'demo' ? 'Packages cannot be installed in the demo.'
              : r.error === 'pictures_unsupported' ? `Not installed: this package brings its own pictures (${r.detail}), which this edition cannot store yet. Packages without own pictures install fully.` : `Not installed (${r.error}${r.detail ? `: ${r.detail}` : ''}).`;
      const pkgIn = h('input', { type: 'file', accept: '.zip,application/zip', 'data-k': 'wst-pkg-install-input', hidden: true, onchange: async () => {
        const f = pkgIn.files && pkgIn.files[0]; pkgIn.value = ''; if (!f) return;
        note.textContent = 'Installing…';
        let r = await library.installPackage(f);
        if (r.error === 'already_installed' && global.confirm && global.confirm(`Version ${r.installed} is already installed. Install it again (your changes to its widgets are replaced)?`)) r = await library.installPackage(f, true);
        note.textContent = pkgNote(r); refreshPick(); if (r.ok && r.widgets.length) { load(`def:${r.widgets[0].id}`); status.textContent = pkgNote(r); } } });
      const pkgBtn = canInstallPkg() ? h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-pkg-install', onclick: () => pkgIn.click() }, h('span', { text: 'Install package…' })) : null;
      const pkgExpBtn = library.exportPackage ? h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-pkg-export', disabled: !saved || undefined, onclick: async () => {
        const r = await library.exportPackage([src.id]);
        if (!r.ok) { note.textContent = `Not exported (${r.error}).`; return; }
        const url = URL.createObjectURL(r.blob), a = h('a', { href: url, download: r.filename });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
        note.textContent = `${dirty ? 'Exported the SAVED version as a package' : 'Exported as a package'}: ${r.filename}`; } }, h('span', { text: 'Export package…' })) : null;
      const from = saved && library.packageOf ? library.packageOf(src.id) : null;
      // MANAGE WIDGETS: every collection and widget at once (rename, delete, move, delete several) — components/studio/manager.js
      const mgrBtn = global.IniqWidgetManager ? h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-manage', onclick: () => global.IniqWidgetManager.open({ mount: document.body, onChange: () => refreshPick() }) }, h('span', { text: 'Manage widgets…' })) : null;
      return section('file', 'Widget file', [h('div', { class: 'wst__acts' }, [dupBtn, expBtn, impBtn, delBtn, mgrBtn, fileIn]),
        h('div', { class: 'wst__acts' }, [pkgBtn, pkgExpBtn, pkgIn]), note,
        from ? h('p', { class: 'ef-help', 'data-k': 'wst-pkg-from', text: `From the design package “${from.name}” ${from.version}. Updating the package replaces this widget (every placed copy follows); remove the package in Manage widgets.` }) : null,
        h('p', { class: 'ef-help', text: 'Export makes a file another IniqDash can import. Import adds new widgets — nothing existing is replaced. Delete is refused while a dashboard uses the widget. A design package (.zip) installs, updates and removes a design on its own, pictures included.' })]);
    }
    /** SOURCE GROUPS: required (every copy chooses an entity) or OPTIONAL (a copy may leave it empty — its elements with "Show only when…"
        are then left out) */
    function sourceGroups() {
      const gs = groups().filter((g) => props_().some((p) => p.group === g.id));
      if (!gs.length) return null;
      return section('sources', 'Sources (one entity per placed copy)', gs.map((g) => {
        const fam = BIND.familyOf(g.family), provides = props_().filter((p) => p.group === g.id).map((p) => p.name);
        const b = h('button', { type: 'button', class: 'ef-switch', role: 'switch', 'data-k': 'wst-optional', 'data-group': g.label, 'aria-checked': String(g.optional === true), 'aria-label': `${g.label} is optional`,
          onclick: () => { if (g.optional) delete g.optional; else g.optional = true; b.setAttribute('aria-checked', String(g.optional === true)); req.textContent = g.optional ? 'Optional — a copy may leave it empty' : 'Required — every copy chooses an entity'; touch(); } }, [h('span', { class: 'ef-switch__k' })]);
        const req = h('small', { class: 'wst__srcreq', text: g.optional ? 'Optional — a copy may leave it empty' : 'Required — every copy chooses an entity' });
        return h('div', { class: 'wst__src', 'data-k': 'wst-source', 'data-source': g.label }, [
          h('div', { class: 'wst__srch' }, [ico('mdi:link-variant'), h('b', { text: g.label }), h('span', { class: 'wst__chip', text: fam ? fam.label : g.family || '—' })]),
          h('dl', { class: 'wst__srcdl' }, [h('dt', { text: 'Entity types' }), h('dd', { 'data-k': 'wst-source-domains', text: fam ? fam.domains.join(', ') : 'any' }),
            h('dt', { text: 'Provides' }), h('dd', { text: provides.join(', ') || '—' }),
            h('dt', { text: 'Preview' }), h('dd', { text: g.preview || 'no preview entity (design data)' })]),
          h('div', { class: 'wst__srcopt' }, [h('span', {}, [h('b', { text: 'Optional in a copy' }), req]), b]),
          g.optional ? h('p', { class: 'wst__phelp', text: 'Left empty in a copy: elements on it show their preview value — set “Show → When data is available” on an element to leave it out instead.' }) : null]);
      }));
    }
    /** COPY SETTINGS (the widget's): their names as a placed copy's Configure shows them — rename, or remove */
    function copySettings() {
      const sts = settings_().filter((st) => list().some((x) => x.id === st.component));
      if (!sts.length) return null;
      return section('copysettings', 'Per-copy settings', sts.map((st) => {
        const x = byId(st.component);
        const inp = h('input', { type: 'text', maxlength: '40', value: st.label, 'data-k': 'wst-copyset-label', 'aria-label': 'Setting name', oninput: () => { st.label = inp.value; touch(); } });
        return h('div', { class: 'ef-field ef-field--text', 'data-k': 'wst-copyset-row' }, [h('label', { class: 'ef-label', text: `${x ? x.name || x.id : st.component} · ${st.key}` }), inp,
          h('button', { type: 'button', class: 'ed-btn ed-btn--sm ed-btn--ghost', 'data-k': 'wst-copyset-del', onclick: () => { def.settings = settings_().filter((y) => y !== st); touch(); drawProps(); } }, h('span', { text: 'Remove' }))]);
      }));
    }
    /** delete a property: the components using it go back to None (never deleted, never re-bound to something else) */
    function deleteProperty(pid) {
      list().filter((x) => x.binding && x.binding.property === pid).forEach((x) => { delete x.binding; updateNode(x); });
      list().filter((x) => x.showWhen && x.showWhen.property === pid).forEach((x) => { delete x.showWhen; updateNode(x); });
      def.properties = props_().filter((p) => p.id !== pid);
      def.slots = groups().filter((g) => props_().some((p) => p.group === g.id));
      touch();
    }
    /** the components on a source follow its preview entity: redrawn now; those still on their defaults (a range, options) prefill as soon
        as Home Assistant has reported the entity */
    function settleSource(gid) {
      const g = groups().find((x) => x.id === gid), on = () => list().filter((x) => x.binding && props_().some((p) => p.group === gid && p.id === x.binding.property));
      on().forEach((x) => updateNode(x));
      if (!g || !g.preview || !BIND.settle) return;
      BIND.whenReported(g.preview, () => { let changed = false; on().forEach((x) => { if (x.binding.auto && BIND.settle(x, IC.get(x.type).compose)) { changed = true; updateNode(x); } }); if (changed) { touch(); if (formFor) { formFor = null; drawProps(); } } });
    }
    function refreshUsers(pid) { list().filter((x) => x.binding && x.binding.property === pid).forEach((x) => updateNode(x)); }
    /** CONNECT TO AN ENTITY: one entity picker on the selected element (where Home Assistant entities can be listed). Choosing an entity
        makes — or reuses — the SOURCE for that entity (named after it, its preview entity) and a PROPERTY reading the first value this
        element can show, then binds the element to it. The same result as "+ New property" with its defaults; the Property field below
        stays for everything else (another value, an attribute, sharing a source). */
    function quickConnect(s, compose) {
      const HAx = global.IniqHA;
      if (!BIND || !HAx || !HAx.picker || !(HAx.enabled && HAx.enabled())) return null;
      const fams = BIND.FAMILIES.filter((f) => f.values.some((v) => BIND.compatible(compose, f.id, { read: v.read.read, attribute: v.read.attribute })));
      if (!fams.length) return null;
      const cur = s.binding && props_().find((p) => p.id === s.binding.property), g = cur && groups().find((x) => x.id === cur.group);
      const pk = HAx.picker({ value: (g && g.preview) || '', label: 'Entity', domains: [...new Set(fams.flatMap((f) => f.domains))], clear: cur ? 'Disconnect' : false, empty: 'Not connected — it shows its design preview',
        onPick: (e) => {
          const x = byId(s.id); if (!x) return;
          if (!e) { delete x.binding; updateNode(x); touch(); formFor = null; drawProps(); return; }
          const dom = e.id.split('.')[0], f = fams.find((y) => y.domains.includes(dom));
          if (!f) return;
          const v = f.values.find((y) => BIND.compatible(compose, f.id, { read: y.read.read, attribute: y.read.attribute }));
          const nice = String(e.name || (HAx.entity && HAx.entity(e.id) && HAx.entity(e.id).name) || e.id).trim().slice(0, 34) || e.id;
          const free = (base, taken) => { let n = base, i = 2; while (taken.some((t) => t.toLowerCase() === n.toLowerCase())) n = `${base.slice(0, 34)} ${i++}`; return n; };
          let grp0 = groups().find((y) => y.preview === e.id && y.family === f.id);
          if (!grp0) { grp0 = { id: uid('s', groups()), label: free(nice, groups().map((y) => y.label)), family: f.id, preview: e.id }; groups().push(grp0); }
          let prop = props_().find((p) => p.group === grp0.id && (p.read || 'state') === v.read.read && (p.attribute || '') === (v.read.attribute || ''));
          if (!prop) {
            prop = { id: uid('p', props_()), name: free(v.id === 'state' ? nice : `${nice} ${v.label}`.slice(0, 40), props_().map((p) => p.name)), group: grp0.id, read: v.read.read };
            if (v.read.attribute) prop.attribute = v.read.attribute;
            props_().push(prop);
          }
          def.slots = groups().filter((y) => props_().some((p) => p.group === y.id));
          x.binding = { source: 'ha', property: prop.id, auto: true };
          // a label still at its starting text takes the entity's name
          if (x.config && typeof x.config.label === 'string' && /^(Label|Title|Name)$/.test(x.config.label.trim())) x.config.label = nice;
          if (BIND.settle) BIND.settle(x, compose);
          updateNode(x); touch(); settleSource(grp0.id); formFor = null; drawProps();
        } });
      return h('div', { class: 'ef-field wst__qc', 'data-k': 'wst-connect' }, [h('label', { class: 'ef-label', text: 'Connect to an entity' }), pk,
        h('small', { class: 'wst__phelp', text: cur ? `Shows “${cur.name}”. Each dashboard copy chooses its own entity for it.` : 'Pick the Home Assistant entity this element shows. Each dashboard copy can choose its own.' })]);
    }
    /** the PROPERTY EDITOR (create, or edit one): PROPERTY — its name; HOME ASSISTANT — family, value (a sensor: State), source (the entity
       a placed copy chooses — properties sharing a source share it; a new one is named after the property), the source's preview entity
       (design only) and, right there, the CURRENT PREVIEW VALUE Studio receives (with Home Assistant's unit). compose: the component it is
       made for (only values that component can use). */
    function propertyEditor({ prop = null, compose = null, onDone, onCancel }) {
      const editing = !!prop, g0 = prop ? groups().find((g) => g.id === prop.group) || null : null;
      let preview = g0 ? g0.preview || '' : '', previewTouched = false, srcNameTouched = false, unwatch = () => {};
      const err = h('p', { class: 'ef-err', 'data-k': 'wst-pe-err', hidden: true }), warn = h('p', { class: 'wst__pwarn', 'data-k': 'wst-pe-warn', hidden: true });
      const name = h('input', { type: 'text', maxlength: '40', 'data-k': 'wst-pe-name', placeholder: 'e.g. Room Temperature', 'aria-label': 'Property name', value: prop ? prop.name : '' });
      const fam = h('select', { 'data-k': 'wst-pe-family', 'aria-label': 'Family' }), val = h('select', { 'data-k': 'wst-pe-value', 'aria-label': 'Value' });
      const src = h('select', { 'data-k': 'wst-pe-source', 'aria-label': 'Source' }), srcName = h('input', { type: 'text', maxlength: '40', 'data-k': 'wst-pe-sname', 'aria-label': 'New source name' });
      const pickHost = h('div', { class: 'wst__pick' }), cur = h('div', { class: 'wst__pcurrent', 'data-k': 'wst-pe-current', role: 'status' });
      const usable = (f) => f.values.filter((v) => !compose || BIND.compatible(compose, f.id, { read: v.read.read, attribute: v.read.attribute }));
      fam.replaceChildren(...BIND.FAMILIES.filter((f) => usable(f).length).map((f) => h('option', { value: f.id, text: f.label })));
      if (g0 && [...fam.options].some((o) => o.value === g0.family)) fam.value = g0.family;
      const valueNow = () => { const f = BIND.familyOf(fam.value); return f && f.values.find((x) => x.id === val.value); };
      const field = (label, el, k) => h('label', { class: 'wst__pf', 'data-k': k }, [h('span', { text: label }), el]);
      const sourceLabel = () => (src.value ? (groups().find((g) => g.id === src.value) || {}).label : srcName.value.trim() || name.value.trim() || 'New source');
      const watch = () => {
        unwatch(); const v = valueNow();
        unwatch = BIND.watchPreview(fam.value, v ? { read: v.read.read, attribute: v.read.attribute } : {}, preview, (r) => {
          if (!box.isConnected && box.__shown) { unwatch(); return; }
          cur.replaceChildren(h('span', { class: 'wst__pcl', text: 'Current preview value' }), h('b', { text: r.status === 'ready' ? r.text : r.text }));
          cur.dataset.status = r.status;
        });
      };
      const drawPicker = () => {
        const pk = BIND.previewPicker({ label: sourceLabel(), family: fam.value, preview }, (id) => { preview = id || ''; previewTouched = true; watch(); });
        pickHost.replaceChildren(pk || h('small', { class: 'wst__phelp', text: 'A preview entity can be chosen when IniqDash runs on its server.' }));
      };
      const fill = (keepValue) => {
        const f = BIND.familyOf(fam.value), was = keepValue ? val.value : null;
        val.replaceChildren(...usable(f).map((v) => h('option', { value: v.id, text: v.label })));
        const mine = prop && g0 && g0.family === f.id ? BIND.valueOf(f.id, prop).id : null;
        val.value = [...val.options].some((o) => o.value === was) ? was : [...val.options].some((o) => o.value === mine) ? mine : (val.options[0] || {}).value || '';
        const keepSrc = src.value;
        src.replaceChildren(...groups().filter((g) => g.family === f.id).map((g) => h('option', { value: g.id, text: g.label })), h('option', { value: '', text: 'New source…' }));
        src.value = [...src.options].some((o) => o.value === keepSrc && keepSrc) ? keepSrc : g0 && g0.family === f.id ? g0.id : '';
        if (!previewTouched) preview = src.value ? (groups().find((g) => g.id === src.value) || {}).preview || '' : '';
        box.querySelector('[data-k=wst-pf-sname]').hidden = !!src.value;
        drawPicker(); watch(); warnUsers();
      };
      /** editing a property components use: say which ones cannot use the new value (the save then names them) */
      const warnUsers = () => {
        if (!editing) return;
        const v = valueNow(), bad = v ? list().filter((x) => x.binding && x.binding.property === prop.id && !BIND.compatible(IC.get(x.type).compose, fam.value, { read: v.read.read, attribute: v.read.attribute })) : [];
        warn.textContent = bad.length ? `${bad.map((x) => x.name || x.id).join(', ')} cannot use this value` : ''; warn.hidden = !bad.length;
      };
      fam.addEventListener('change', () => { previewTouched = false; fill(false); });
      val.addEventListener('change', () => { watch(); warnUsers(); });
      src.addEventListener('change', () => { previewTouched = false; fill(true); });
      name.addEventListener('input', () => { if (!srcNameTouched) srcName.value = name.value; });
      srcName.addEventListener('input', () => { srcNameTouched = true; });
      const ok = () => {
        const n = name.value.trim(), f = BIND.familyOf(fam.value), v = valueNow(), sn = src.value ? '' : (srcName.value.trim() || n);
        const bad = !n ? 'Give the property a name' : props_().some((p) => p !== prop && p.name.trim().toLowerCase() === n.toLowerCase()) ? 'A property with this name exists'
          : !v ? 'Choose a value' : !src.value && groups().some((g) => g.label.trim().toLowerCase() === sn.toLowerCase()) ? `A source "${sn}" exists — choose it` : '';
        err.textContent = bad; err.hidden = !bad;
        if (bad) return;
        let gid = src.value;
        if (!gid) { gid = uid('s', groups()); groups().push({ id: gid, label: sn.slice(0, 40), family: f.id }); }
        const g = groups().find((x) => x.id === gid);
        if (preview) g.preview = preview; else delete g.preview;                     // the SOURCE's preview entity (design only)
        const target = prop || { id: uid('p', props_()) };
        Object.assign(target, { name: n.slice(0, 40), group: gid, read: v.read.read });
        if (v.read.attribute) target.attribute = v.read.attribute; else delete target.attribute;
        if (!prop) props_().push(target);
        def.slots = groups().filter((x) => props_().some((p) => p.group === x.id));
        touch(); unwatch();
        // every component on this source follows its (new) preview entity at once
        settleSource(gid);
        onDone(target.id);
      };
      const box = h('div', { class: 'wst__peditor', 'data-k': 'wst-peditor', role: 'group', 'aria-label': editing ? `Edit property ${prop.name}` : 'New property' }, [
        h('b', { class: 'wst__ctitle', text: editing ? 'Edit property' : 'New property' }),
        field('Name', name, 'wst-pf-name'),
        h('span', { class: 'wst__psec', text: 'Home Assistant' }),
        h('div', { class: 'wst__prow' }, [field('Family', fam, 'wst-pf-family'), field('Value', val, 'wst-pf-value')]),
        field('Source', src, 'wst-pf-source'), field('New source name', srcName, 'wst-pf-sname'),
        h('small', { class: 'wst__phelp', text: 'Properties with the same source use ONE entity when the widget is placed.' }),
        h('div', { class: 'wst__pf' }, [h('span', { text: 'Preview entity' }), pickHost, h('small', { class: 'wst__phelp', text: 'Used only while designing.' })]),
        cur, warn, err,
        h('div', { class: 'wst__acts' }, [h('button', { type: 'button', class: 'ed-btn ed-btn--sm ed-btn--primary', 'data-k': 'wst-pe-save', onclick: ok }, h('span', { text: editing ? 'Save' : 'Create' })),
          h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'wst-pe-cancel', onclick: () => { unwatch(); onCancel(); } }, h('span', { text: 'Cancel' }))])]);
      if (!editing) srcName.value = '';
      fill(false);
      box.__shown = true;
      setTimeout(() => { if (!editing) name.focus(); }, 0);
      return box;
    }

    /* ---- save · the widget list */
    function refreshPick() {
      // the toolbar follows what is open (the widget gallery is drawn from the library each time it opens)
      if (wgallery) wgallery.refresh(widgetItems());
      nameIn.value = def ? def.name : ''; nameIn.disabled = !def; btnSave.disabled = !def; btnSettings.disabled = !def; paintColl();
      btnOpen.querySelector('span:last-child').textContent = 'Widgets';
    }
    function say(errors, warnings) {
      msgs.replaceChildren(...errors.map((t) => h('p', { class: 'wst__msg wst__msg--err', text: t })), ...warnings.map((t) => h('p', { class: 'wst__msg wst__msg--warn', text: t })));
      msgs.hidden = !errors.length && !warnings.length;
    }
    /* ---- WIDGET PROPERTIES + SOURCE GROUPS: the widget's named data ("Room Temperature": Climate · Current temperature) and the entities
       they come from ("Climate": one entity a placed copy chooses, several properties may share it). Components only REFERENCE a property —
       never another component. Internally a source group is an entity slot (stable id: a copy's config.entities key); ids never show. */
    const groups = () => (def ? (def.slots = def.slots || []) : []);
    const settings_ = () => (def ? (def.settings = def.settings || []) : []);
    const hex8 = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('');
    const props_ = () => (def ? (def.properties = def.properties || []) : []);
    const modes_ = () => (def ? (def.modes = def.modes || []) : []);
    const uid = (k, list0) => { let id; do { id = `${k}${Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0')}`; } while (list0.some((x) => x.id === id) || !/^[sp][0-9a-f]{8}$/.test(id)); return id; };
    const bindCtx = {
      /** the widget's properties as a component sees them: name, its group's family and preview entity */
      properties: () => props_().map((p) => { const g = groups().find((y) => y.id === p.group) || {}; return { ...p, family: g.family, preview: g.preview }; }),
      /** "+ New property" on the selected component: the property editor, right under its Property field; done → the component uses it */
      create(compose) {
        const cid = sel, at = props.querySelector('.ef-field[data-key="binding.property"]');
        if (!at || props.querySelector('[data-k=wst-peditor]')) return;
        const back = () => { formFor = null; drawProps(); };
        at.after(propertyEditor({ compose, onCancel: back, onDone: (pid) => {
          const x = byId(cid);
          if (x) { x.binding = { source: 'ha', property: pid, auto: true }; if (BIND.settle) BIND.settle(x, IC.get(x.type).compose); updateNode(x); }
          back();
        } }));
      },
    };
    /** what is saved: declarative only — the library metadata, the canvas, the SOURCE GROUPS that have a property (stable id, name, HA family,
        the designer's preview entity), the WIDGET PROPERTIES (stable id, name, group, what they read), each component's id / name / box /
        configuration / preview data / binding (a property reference — never an entity) */
    function definitionOf() {
      const live0 = groups().filter((g) => props_().some((p) => p.group === g.id));
      return { schema: BIND ? BIND.SCHEMA : 2, meta: { name: (def.name || '').trim(), collection: def.meta.collection, category: def.meta.category, description: (def.meta.description || '').trim(), icon: def.meta.icon || META0.icon }, canvas: { ...def.canvas },
        slots: live0.map((x) => ({ id: x.id, label: x.label.trim(), ...(x.family ? { family: x.family } : {}), ...(x.preview ? { preview: x.preview } : {}), ...(x.optional === true ? { optional: true } : {}) })),
        properties: props_().map((p) => ({ id: p.id, name: p.name.trim(), group: p.group, read: p.read || 'state', ...(p.read && p.read !== 'state' && p.attribute ? { attribute: p.attribute } : {}) })),
        ...(modes_().filter((m) => props_().some((p) => p.id === m.property) && String(m.name || '').trim()).length ? { modes: modes_().filter((m) => props_().some((p) => p.id === m.property) && String(m.name || '').trim())
          .map((m) => ({ id: m.id, name: String(m.name).trim().slice(0, 40), property: m.property, ...(String(m.words || '').trim() ? { words: String(m.words).trim().slice(0, 120) } : {}) })) } : {}),
        components: list().map((x) => ({ id: x.id, name: x.name, type: x.type, x: x.x, y: x.y, w: x.w, h: x.h, config: clone(x.config || {}), data: clone(x.data || {}),
          ...(x.binding && BIND ? { binding: BIND.clean(x.binding, IC.get(x.type) && IC.get(x.type).compose) } : {}),
          ...(x.locked === true ? { locked: true } : {}), ...(x.hidden === true ? { hidden: true } : {}), ...(x.group ? { group: x.group } : {}),
          ...(typeof x.rotate === 'number' && x.rotate ? { rotate: Math.max(-360, Math.min(360, x.rotate)) } : {}),
          ...(x.tap && typeof x.tap.page === 'string' && x.tap.page ? { tap: { page: x.tap.page } } : x.tap && (x.tap.open === 'details' || x.tap.open === 'popup') ? { tap: { open: x.tap.open } } : {}),
          ...(x.pin && (x.pin.h || x.pin.v) ? { pin: { ...(x.pin.h ? { h: x.pin.h } : {}), ...(x.pin.v ? { v: x.pin.v } : {}) } } : {}),
          ...(x.style && typeof x.style === 'object' && Object.keys(x.style).length ? { style: clone(x.style) } : {}),
          ...(x.showWhen && props_().some((p) => p.id === x.showWhen.property) ? { showWhen: { property: x.showWhen.property } } : {}),
          ...(x.showWhen && x.showWhen.control && list().some((y) => y.id === x.showWhen.control) && typeof x.showWhen.is === 'string' ? { showWhen: { control: x.showWhen.control, is: x.showWhen.is } } : {}),
          ...((() => { const w = (Array.isArray(x.when) ? x.when : []).filter((r) => r && (r.mode ? modes_().some((m) => m.id === r.mode) : props_().some((p) => p.id === r.property)) && r.set && Object.keys(r.set).length).slice(0, 8)
            .map((r) => (r.mode ? { mode: r.mode, set: { ...r.set } } : { property: r.property, test: r.test, value: r.value, set: { ...r.set } })); return w.length ? { when: w } : {}; })()) })),
        settings: settings_().filter((st) => list().some((x) => x.id === st.component)).map((st) => ({ id: st.id, label: String(st.label || '').trim().slice(0, 40), component: st.component, key: st.key })) };
    }
    /** configuration errors stop a save; Home Assistant's current state (offline, an entity unavailable) is only a note */
    function validate() {
      const errors = [], warnings = [];
      if (!(def.name || '').trim()) errors.push('The widget needs a name');
      if (!def.meta.collection || !collections().some((c) => c.id === def.meta.collection)) errors.push('Choose a collection (or create one)');
      if (!categories.some(([c]) => c === def.meta.category)) errors.push('Choose a category');
      if (!/^(?:mdi|bi):[a-z0-9-]{1,64}$/.test(def.meta.icon || '')) errors.push('Choose a gallery icon');
      const names = new Set();
      list().forEach((x) => {
        const d = IC.get(x.type), who = x.name || x.id;
        if (!NAME_RE.test(x.name || '')) errors.push(`${who}: a component name uses letters, digits and _, starting with a letter`);
        else if (names.has(x.name.toLowerCase())) errors.push(`Two components are named ${x.name}`);
        names.add(String(x.name || '').toLowerCase());
        if (!d || !d.compose) { errors.push(`${who}: "${x.type}" is not an available component`); return; }
        if (!BIND || !x.binding) return;
        const p = bindCtx.properties().find((y) => y.id === x.binding.property);
        if (!p) { errors.push(`${who}: its property no longer exists — choose another (or none)`); return; }
        if (!BIND.compatible(d.compose, p.family, p)) { errors.push(`${who} cannot use ${p.name} (${BIND.valueOf(p.family, p).label})`); return; }
        const r = BIND.validate({ ...BIND.expandComponent(x, def), id: who }, d.compose, groups()); errors.push(...r.errors); warnings.push(...r.warnings);
      });
      const ps = props_(), gs = groups().filter((g) => ps.some((p) => p.group === g.id));
      if (ps.some((p) => !p.name.trim())) errors.push('Every property needs a name');
      if (new Set(ps.map((p) => p.name.trim().toLowerCase())).size !== ps.length) errors.push('Two properties have the same name');
      if (gs.some((g) => !g.label.trim())) errors.push('Every source group needs a name');
      const sts = settings_().filter((st) => list().some((x) => x.id === st.component));
      if (sts.some((st) => !String(st.label || '').trim())) errors.push('Every copy setting needs a name');
      if (new Set(sts.map((st) => String(st.label || '').trim().toLowerCase())).size !== sts.length) errors.push('Two copy settings have the same name');
      if (new Set(gs.map((g) => g.label.trim().toLowerCase())).size !== gs.length) errors.push('Two source groups have the same name — a dashboard could not tell them apart');
      return { errors, warnings };
    }
    async function doSave() {
      if (!def || !library) return { ok: false, error: 'no_library' };
      def.name = (nameIn.value || '').trim();
      // a save that would fail only for its name or collection asks for them instead (a default is always offered)
      if (!def.name || !def.meta.collection || !collections().some((c) => c.id === def.meta.collection)) {
        if (!(await askSaveDetails())) return { ok: false, error: 'cancelled' };
      }
      const v = validate();
      say(v.errors, v.warnings);
      if (v.errors.length) { status.textContent = 'Not saved — fix the problems listed'; return { ok: false, error: 'invalid', errors: v.errors }; }
      status.textContent = 'Saving…';
      const was = src;
      const r = await library.save(src && src.kind === 'def' ? src.id : null, src && src.kind === 'def' ? src.revision : null, definitionOf());
      if (r && r.ok) {
        src = { kind: 'def', id: r.entry.id, revision: r.entry.revision }; dirty = false;
        if (was && was.kind === 'item' && adopt) await adopt(was.id, r.entry.id);       // the older dashboard item becomes an instance of it
        if (onSaved) { try { await onSaved(r.entry, { first: !was }); } catch (e) { console.error(e); } }
        status.textContent = v.warnings.length ? 'Saved (see the notes)' : `Saved in ${(collections().find((c) => c.id === def.meta.collection) || { name: 'your widgets' }).name}`;
        refreshPick(); draw(); formFor = null; drawProps();
      } else status.textContent = r && r.error === 'conflict' ? 'Not saved — it was changed elsewhere; reopen it' : `Not saved${r && r.detail ? ` — ${r.detail}` : ''} — your changes are kept`;
      return r && r.ok ? { ok: true, id: r.entry.id } : r;
    }
    function close() { ro.disconnect(); if (offAttrs) offAttrs(); if (dlg.open) dlg.close(); else dlg.remove(); }

    // opens on the most recently saved definition (or nothing: create one)
    const last = (library ? library.list() : []).sort((a, b) => String(b.updated).localeCompare(String(a.updated)))[0];
    if (draft) load('draft:new'); else if (last) load(`def:${last.id}`); else { refreshPick(); draw(); drawProps(); }
    const api = { close, save: doSave, state: () => ({ def: clone(def), defId: src && src.kind === 'def' ? src.id : null, revision: src && src.kind === 'def' ? src.revision : null, itemId: src && src.kind === 'def' ? src.id : null,
      source: src ? { ...src } : null, sel, dirty, aids: { ...aids } }), select, load, el: dlg };
    dlg.studio = api;
    return api;
  }

  global.IniqStudio = { open, snapBox, SNAP_T };
})(window);
