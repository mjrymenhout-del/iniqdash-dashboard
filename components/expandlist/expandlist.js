/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   IniqExpand — the shared EXPANDABLE LIST behaviour of list widgets (Entity List first; any widget with a <ul> of rows can use it).

   IniqExpand.apply(list, opts) → { expanded(), toggle(force?) }   — call after every render of the list's rows (it keeps its state)
     list    the list element (<ul>/<ol>); its row children (<li>) are the items
     opts    { mode: 'all' | 'expand' · count: rows shown collapsed (1–20, default 3) · expanded: start expanded (default false)
               control: 'arrow' | 'text' | 'button' · animate (default true) }
   'all' (the default): nothing changes — the list is what it always was (it scrolls inside its own box).
   'scroll': scrolls inside its own box with NO scrollbar (wheel, trackpad, touch, keyboard); the edge that has more rows beyond it
   fades out, and a small chip there says how many ("+3 more" / "2 more" ↑) — a press scrolls one page that way.
   'expand': the first `count` rows; a control reveals the rest (and hides them again). Fewer rows than `count` + 1: no control.
   Expanding never resizes the widget or its grid cell: the revealed rows scroll inside the widget's own box. The control is a real
   button (aria-expanded, aria-controls, keyboard, 44 px touch target); revealed rows fade in (none under reduced motion).
   The expanded state lives with the list element (it survives re-renders, not a reload — `expanded` sets how it starts).
   ========================================================================== */
(function (global) {
  'use strict';
  let uid = 0;
  const CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const clean = (o = {}) => ({ mode: o.mode === 'expand' || o.mode === 'scroll' ? o.mode : 'all', count: Math.min(20, Math.max(1, Math.round(Number(o.count) || 3))), expanded: o.expanded === true,
    control: ['arrow', 'text', 'button'].includes(o.control) ? o.control : 'button', animate: o.animate !== false });

  function apply(list, opts) {
    if (!list) return null;
    const o = clean(opts);
    const st = list.__iqx || (list.__iqx = { open: o.expanded, btn: null, startedExpanded: o.expanded });
    if (st.startedExpanded !== o.expanded) { st.open = o.expanded; st.startedExpanded = o.expanded; }   // the setting changed in the editor
    const rows = [...list.children].filter((n) => n.tagName === 'LI');
    if (o.mode === 'scroll') {
      rows.forEach((r) => { r.hidden = false; delete r.dataset.iqxExtra; });
      if (st.btn) { st.btn.remove(); st.btn = null; }
      scroller(list, st);
      return { expanded: () => true, toggle() {} };
    }
    if (st.sc) { st.sc.off(); st.sc = null; }
    const more = Math.max(0, rows.length - o.count);
    if (o.mode !== 'expand' || !more) {
      rows.forEach((r) => { r.hidden = false; delete r.dataset.iqxExtra; });
      if (st.btn) { st.btn.remove(); st.btn = null; }
      delete list.dataset.iqx;
      return { expanded: () => true, toggle() {} };
    }
    if (!list.id) list.id = `iqx-${++uid}`;
    list.dataset.iqx = st.open ? 'open' : 'closed';
    rows.forEach((r, i) => { const extra = i >= o.count; if (extra) r.dataset.iqxExtra = ''; else delete r.dataset.iqxExtra; r.hidden = extra && !st.open; });
    if (!st.btn) {
      st.btn = document.createElement('button');
      st.btn.type = 'button'; st.btn.className = 'iqx'; st.btn.dataset.iqControl = ''; st.btn.dataset.k = 'list-expand';
      st.btn.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
      list.after(st.btn);
    } else if (st.btn.previousElementSibling !== list) list.after(st.btn);
    const b = st.btn;
    b.dataset.control = o.control;
    b.setAttribute('aria-controls', list.id);
    b.setAttribute('aria-expanded', String(st.open));
    const label = st.open ? 'Show less' : `Show ${more} more`;
    b.setAttribute('aria-label', label);
    b.innerHTML = o.control === 'arrow' ? CHEV : `<span>${label}</span>${o.control === 'button' ? CHEV : ''}`;
    function toggle(force) {
      st.open = typeof force === 'boolean' ? force : !st.open;
      const reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const extra = [...list.children].filter((n) => n.dataset && 'iqxExtra' in n.dataset);
      extra.forEach((r) => { r.hidden = !st.open; if (st.open && o.animate && !reduced && r.animate) r.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'ease-out' }); });
      apply(list, opts);
      if (st.open && extra[0] && extra[0].scrollIntoView) extra[0].scrollIntoView({ block: 'nearest' });   // inside the list's own box only
    }
    return { expanded: () => st.open, toggle };
  }

  /* SCROLL mode: hidden scrollbar + fade edges + "N more" chips, kept live (scroll, resize, rows added/removed/animating) */
  const ARROW = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d === 'up' ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  function scroller(list, st) {
    list.dataset.iqx = 'scroll';
    if (st.sc) { st.sc.update(); return; }
    const host = list.parentElement;
    if (host && global.getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const chip = (dir) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'iqx-more'; b.dataset.iqControl = ''; b.dataset.dir = dir; b.hidden = true;
      b.addEventListener('click', (e) => { e.stopPropagation(); list.scrollBy({ top: (dir === 'up' ? -1 : 1) * Math.max(40, list.clientHeight * 0.8), behavior: reduced() ? 'auto' : 'smooth' }); });
      return b;
    };
    const up = chip('up'), down = chip('down');
    list.after(up, down);
    let raf = 0;
    const reduced = () => !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const update = () => {
      raf = 0;
      if (!list.isConnected) return;
      const top = list.scrollTop, bottom = top + list.clientHeight, base = list.getBoundingClientRect().top - top;
      let above = 0, below = 0;
      for (const r of list.children) {
        if (r.tagName !== 'LI' || r.hidden || r.dataset.leaving !== undefined) continue;
        const b = r.getBoundingClientRect(), y0 = b.top - base, y1 = b.bottom - base;
        if (y1 - y0 < 1) continue;
        if (y0 < top - 1 && (y1 - top) < (y1 - y0) / 2) above++;            // more than half hidden above
        else if (y1 > bottom + 1 && (bottom - y0) < (y1 - y0) / 2) below++;  // more than half hidden below
      }
      const canUp = top > 1, canDown = top + list.clientHeight < list.scrollHeight - 1;
      list.toggleAttribute('data-iqx-up', canUp);
      list.toggleAttribute('data-iqx-down', canDown);
      const set = (b, n, can, word) => {
        const show = can && n > 0;
        b.hidden = !show;
        if (!show) return;
        b.innerHTML = `${b.dataset.dir === 'up' ? ARROW('up') : ''}<span>${n} more</span>${b.dataset.dir === 'down' ? ARROW('down') : ''}`;
        b.setAttribute('aria-label', `${n} more ${word}, scroll ${word === 'above' ? 'up' : 'down'}`);
        b.style.top = b.dataset.dir === 'up' ? `${list.offsetTop + 6}px` : `${list.offsetTop + list.offsetHeight - b.offsetHeight - 6}px`;
      };
      set(up, above, canUp, 'above');
      set(down, below, canDown, 'below');
    };
    const later = () => { if (!raf) raf = global.requestAnimationFrame(update); };
    list.addEventListener('scroll', later, { passive: true });
    list.addEventListener('animationend', later);
    list.addEventListener('transitionend', later);
    const ro = global.ResizeObserver ? new ResizeObserver(later) : null;
    if (ro) ro.observe(list);
    const mo = new MutationObserver(later);
    mo.observe(list, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'data-leaving'] });
    st.sc = { update: later, off() { list.removeEventListener('scroll', later); list.removeEventListener('animationend', later); list.removeEventListener('transitionend', later);
      if (ro) ro.disconnect(); mo.disconnect(); up.remove(); down.remove(); list.removeAttribute('data-iqx-up'); list.removeAttribute('data-iqx-down'); delete list.dataset.iqx; } };
    later();
  }

  global.IniqExpand = { apply, clean };
})(window);
