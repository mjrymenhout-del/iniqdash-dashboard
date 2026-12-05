/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   Text / Label Widget V1 — headings and labels ("Living Room", "Ground Floor", "Welcome Home"),
   or a live line from Home Assistant ("Outside Temperature · 12.4 °C").

   MaisonText.create(config) → HTMLElement (.tx), with el.text = { getState(), setState(patch) }
   variant 'divider': a line across the widget, its primary text (optional) as a label · 'spacer': empty room in a layout
   config = {
     id
     primary:    main text                 secondary: optional second line
     align:      'left' | 'center' | 'right'
     size:       's' | 'm' | 'l' | 'xl'    (relative to the widget's own box — MaisonFit)
     emphasis:   'normal' | 'strong' | 'muted'
     surface:    true → card background; false → text directly on the dashboard
     tone:       'none' | 'unavailable'     (set by the HA binding)
   }
   PLAIN TEXT ONLY: everything is written with textContent — no HTML is ever interpreted.
   ========================================================================== */
(function (global) {
  'use strict';

  function create(config) {
    // TEMPLATES ({{ … }}, components/ha/template.js): linked → config.items holds the rendered lines (the binding re-renders on every
    // change); not linked → rendered once without live values ("—" where a value would be)
    const T = global.IniqTemplate;
    const lines = (p) => { if (p.items && typeof p.items === 'object') { const o = { ...p, primary: p.items.primary, secondary: p.items.secondary }; delete o.items; return o; }
      if (T && (T.has(p.primary) || T.has(p.secondary))) return { ...p, primary: T.render(p.primary || '', () => null), secondary: T.render(p.secondary || '', () => null) }; return p; };
    let s = lines({ primary: 'Label', secondary: '', align: 'left', size: 'm', emphasis: 'strong', surface: false, ...(config || {}) });
    const root = document.createElement('article');
    root.className = 'tx';
    if (s.id) root.dataset.textId = s.id;
    root.innerHTML = '<div class="tx__in"><p class="tx__p"></p><p class="tx__s"></p></div>';
    const $ = (q) => root.querySelector(q);
    function render() {
      root.dataset.align = ['left', 'center', 'right'].includes(s.align) ? s.align : 'left';
      // the text size: a number (its size at the reference box, the configurator's shared Slider + Number) or a former Small…Extra large
      if (typeof s.size === 'number' && Number.isFinite(s.size)) { root.dataset.size = 'n'; root.style.setProperty('--tx-size', String(Math.min(80, Math.max(10, s.size)))); }
      else { root.dataset.size = ['s', 'm', 'l', 'xl'].includes(s.size) ? s.size : 'm'; root.style.removeProperty('--tx-size'); }
      root.dataset.emphasis = ['normal', 'strong', 'muted'].includes(s.emphasis) ? s.emphasis : 'strong';
      root.dataset.surface = String(!!s.surface);
      root.dataset.tone = s.tone || 'none';
      // DIVIDER: a line across the widget (its primary text, when set, as a label in the middle) · SPACING: empty room (a gap in a layout)
      root.dataset.variant = s.variant === 'divider' || s.variant === 'spacer' ? s.variant : 'text';
      if (s.variant === 'spacer') root.setAttribute('aria-hidden', 'true'); else root.removeAttribute('aria-hidden');
      // an ACCENT part (accentText): the first place it occurs in the primary text is drawn in the theme's accent (e.g. a brand: INIQ·DASH)
      const prim = String(s.primary ?? ''), acc = typeof s.accentText === 'string' && s.accentText ? s.accentText : '', at = acc ? prim.indexOf(acc) : -1;
      if (at >= 0) { const a = document.createElement('span'); a.className = 'tx__acc'; a.textContent = acc; $('.tx__p').replaceChildren(prim.slice(0, at), a, prim.slice(at + acc.length)); }
      else $('.tx__p').textContent = prim;
      $('.tx__s').textContent = String(s.secondary ?? '');
      $('.tx__s').hidden = !s.secondary && s.secondary !== 0;
      root.setAttribute('aria-label', [s.primary, s.secondary].filter((x) => x !== '' && x !== undefined && x !== null).join(': '));
      head();
    }
    /* a PAGE HEADER (heading): a LIVE badge after the title (config.badge 'live': Live · Demo · Offline, the Home Assistant connection) and
       round TOOL buttons on the right (config.tools: [{ icon: 'bi:…', label, page | popup | edit: true }] — a page, a popup, or the editor) */
    const HA = global.IniqHA;
    let unStatus = null;
    function head() {
      const tools = (Array.isArray(s.tools) ? s.tools : []).filter((t) => t && typeof t.label === 'string').slice(0, 4);
      let badge = root.querySelector('.tx__badge'), box = root.querySelector('.tx__tools');
      if (s.badge === 'live') {
        if (!badge) { badge = document.createElement('span'); badge.className = 'tx__badge'; $('.tx__p').after(badge); }
        const paint = () => { if (root.isConnected) root.dataset.seen = ''; else if ('seen' in root.dataset && unStatus) { unStatus(); unStatus = null; return; }
          const st = HA && HA.status ? HA.status() : null, v = !HA || !HA.enabled || !HA.enabled() ? 'demo' : st && st.state === 'connected' ? 'live' : st && st.state === 'connecting' ? 'connecting' : 'offline';
          badge.dataset.state = v; badge.textContent = { live: 'Live', demo: 'Demo', connecting: '…', offline: 'Offline' }[v]; };
        paint(); if (!unStatus && HA && HA.onStatus) unStatus = HA.onStatus(paint);
      } else if (badge) badge.remove();
      root.dataset.head = String(s.badge === 'live' || tools.length > 0);
      // a SECTION title (look 'section'): smaller, an icon before it (config.icon 'bi:…')
      if (s.look === 'section') root.dataset.look = 'section'; else delete root.dataset.look;
      let ico = root.querySelector('.tx__ico');
      if (typeof s.icon === 'string' && /^bi:[a-z0-9-]{1,40}$/.test(s.icon)) { if (!ico) { ico = document.createElement('i'); ico.className = 'tx__ico'; ico.setAttribute('aria-hidden', 'true'); $('.tx__p').before(ico); } ico.className = `tx__ico bi bi-${s.icon.slice(3)}`; }
      else if (ico) ico.remove();
      if (!tools.length) { if (box) box.remove(); return; }
      if (!box) { box = document.createElement('div'); box.className = 'tx__tools'; root.querySelector('.tx__in').append(box); }
      box.replaceChildren(...tools.map((t) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'tx__tool'; b.dataset.iqControl = '';
        b.title = t.label; b.setAttribute('aria-label', t.label);
        const i = document.createElement('i'); i.className = `bi bi-${typeof t.icon === 'string' && /^bi:[a-z0-9-]{1,40}$/.test(t.icon) ? t.icon.slice(3) : 'circle'}`; i.setAttribute('aria-hidden', 'true'); b.append(i);
        b.addEventListener('click', (e) => { e.stopPropagation();
          const action = t.edit === true ? { type: 'edit' } : typeof t.popup === 'string' && t.popup ? { type: 'popup', popup: t.popup } : typeof t.page === 'string' && t.page ? { type: 'navigate', page: t.page } : null;
          if (action) root.dispatchEvent(new CustomEvent('maison:action', { bubbles: true, detail: { action, meta: { source: 'heading' } } })); });
        return b; }));
    }
    render();
    if (global.MaisonFit) global.MaisonFit.observe(root, { arrange: (w, h) => (h < 70 ? 'line' : 'block') });
    root.text = {
      getState: () => ({ primary: s.primary, secondary: s.secondary }),
      setState(patch) { s = { ...s, ...lines({ ...(patch || {}) }) }; render(); },
    };
    return root;
  }

  function constraints() { return { minW: { desktop: 1, tablet: 1, mobile: 1 }, minH: 1 }; }

  global.MaisonText = { create, constraints };
})(window);
