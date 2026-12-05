/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   Readings V1 — a few values side by side in ONE card: each a coloured bar, its value large with its unit, and a label ("18.2 °C ·
   Indoor temp", "61 % · Humidity"). Two columns by default, thin dividers between. Read only: a tap opens the entity's details.

   MaisonReadings.create(config) → HTMLElement (.iq-rd), with el.readings = { getState(), setState(patch) }
   config = { id, columns (1–4, default 2),
     items: LINKED (binding): [{ id, entity, label, color, value (text), unit, available }]
     demo:  UNLINKED: [{ label, value, unit, color }] }
   ========================================================================== */
(function (global) {
  'use strict';
  const DEMO = [{ label: 'Indoor temp', value: '20.6', unit: '°C', color: 'danger' }, { label: 'Outdoor temp', value: '10.2', unit: '°C', color: 'warning' },
    { label: 'Humidity', value: '46', unit: '%', color: 'info' }, { label: 'Wind', value: '9', unit: 'km/h', color: 'purple' }];
  const TOKENS = { danger: 'var(--danger, #ff5d6c)', warning: 'var(--warning, #fc8427)', info: 'var(--info, #3fb6ff)', success: 'var(--success, #3ddc84)', accent: 'var(--accent)', purple: 'var(--rd-purple, #a74cff)', yellow: '#ffcb42' };
  const colour = (c) => TOKENS[c] || (/^#[0-9a-f]{6}$/i.test(c || '') ? c : TOKENS.accent);
  const el = (tag, cls, attrs = {}) => { const n = document.createElement(tag); if (cls) n.className = cls; Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); return n; };
  function create(config) {
    let s = { columns: 2, ...(config || {}) };
    const root = el('article', 'iq-rd', { role: 'group' });
    // the card's TITLE (opt-in: showTitle) — its name above the values
    const title = el('h3', 'iq-rd__title'); title.hidden = true;
    const grid = el('ul', 'iq-rd__grid'); root.append(title, grid);
    let lastNarrow = null;
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => { const n = root.getBoundingClientRect().width < 400; if (n !== lastNarrow) { lastNarrow = n; render(); } }).observe(root);
    function render() {
      const list = Array.isArray(s.items) ? s.items : (Array.isArray(s.demo) && s.demo.length ? s.demo : DEMO).map((d, i) => ({ id: `d${i}`, ...d, available: true }));
      // a narrow card (a phone) shows at most two columns: three or four values side by side would overflow their cells
      const want = Math.max(1, Math.min(4, Number(s.columns) || 2)), w = root.getBoundingClientRect().width;
      const cols = w > 0 && w < 400 ? Math.min(want, 2) : want;
      root.style.setProperty('--rd-cols', String(cols)); root.dataset.cols = String(cols);
      root.setAttribute('aria-label', s.name || 'Readings');
      title.textContent = s.name || ''; title.hidden = !(s.showTitle === true && s.name); root.toggleAttribute('data-titled', !title.hidden);
      // RINGS (look 'rings'): each value a glowing ring, filled by where the value sits in its usual range (x.min…x.max, else one by its unit)
      root.dataset.look = s.look === 'rings' ? 'rings' : 'bars';
      if (s.look === 'rings') {
        const RANGE = (u) => (/%/.test(u) ? [0, 100] : /°|c$|f$/i.test(u) ? [-10, 35] : /km\/h|mph|m\/s/i.test(u) ? [0, 60] : /kw/i.test(u) ? [0, 5] : /w$/i.test(u) ? [0, 3000] : [0, 100]);
        root.style.setProperty('--rd-cols', String(Math.min(4, list.length || 1)));
        grid.replaceChildren(...list.map((x) => {
          const li = el('li', 'iq-rd__ring'), n = Number(String(x.value ?? '').replace(',', '.').replace(/[^0-9.+-]/g, '')), [a, z] = Number.isFinite(x.min) && Number.isFinite(x.max) ? [x.min, x.max] : RANGE(x.unit || '');
          const f = x.available === false || !Number.isFinite(n) ? 0 : Math.max(0, Math.min(1, (n - a) / (z - a))), c = colour(x.color), L = 2 * Math.PI * 24;
          li.innerHTML = `<span class="iq-rd__rg"><svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="24" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="4"/><circle cx="28" cy="28" r="24" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(f * L).toFixed(1)} ${L.toFixed(1)}" style="filter:drop-shadow(0 0 4px ${c})"/></svg><b></b></span><small></small>`;
          li.querySelector('b').textContent = x.available === false ? '—' : `${x.value ?? '—'}${/°/.test(x.unit || '') ? '°' : /%/.test(x.unit || '') ? '%' : ''}`;
          li.querySelector('small').textContent = `${x.label || ''}${x.unit && !/°|%/.test(x.unit) ? ` · ${String(x.unit).trim()}` : ''}`;
          li.setAttribute('aria-label', `${x.label || ''}: ${x.value ?? '—'} ${x.unit || ''}`.trim());
          return li; }));
        return;
      }
      grid.replaceChildren(...list.map((x, i) => {
        const li = el('li', 'iq-rd__it');
        if (i % cols !== 0) li.dataset.left = '';
        if (i >= cols) li.dataset.top = '';
        const b = el(x.entity ? 'button' : 'div', 'iq-rd__b');
        if (x.entity) { b.type = 'button'; b.addEventListener('click', (ev) => { ev.stopPropagation();
          root.dispatchEvent(new CustomEvent('maison:action', { bubbles: true, detail: { action: { type: 'details', entity: x.entity, info: [], label: x.label }, meta: { source: 'more' }, widget: 'details' } })); }); }
        b.style.setProperty('--rd-c', colour(x.color));
        const v = el('span', 'iq-rd__v'), u = el('span', 'iq-rd__u'), l = el('span', 'iq-rd__l');
        v.textContent = x.available === false ? '—' : (x.value ?? '—'); u.textContent = x.available === false ? '' : (x.unit || '');
        l.textContent = x.label || ''; if (x.label) l.title = x.label;
        const val = el('span', 'iq-rd__val'); val.append(v, u);
        // an ICON (when the value has one) instead of the coloured bar — the same colour
        const mark = x.icon ? el('span', 'iq-rd__ic', { 'aria-hidden': 'true', 'data-mdi': x.icon }) : el('span', 'iq-rd__bar', { 'aria-hidden': 'true' });
        b.append(mark, val, l);
        if (x.icon) b.dataset.icon = '';
        b.setAttribute('aria-label', `${x.label || ''}: ${v.textContent} ${u.textContent}`.trim());
        li.append(b); return li;
      }));
      if (global.IniqIcons) global.IniqIcons.fill(grid);
    }
    render();
    root.readings = { getState: () => ({ ...s }), setState(patch) { s = { ...s, ...(patch || {}) }; render(); } };
    return root;
  }
  function constraints() { return { minW: { desktop: 2, tablet: 2, mobile: 2 }, minH: 2 }; }
  global.MaisonReadings = { create, constraints, DEMO };
})(window);
