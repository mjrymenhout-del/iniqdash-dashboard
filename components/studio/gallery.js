/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   WIDGET STUDIO GALLERY — ONE visual picker for Widget Studio (components/studio/studio.js): the Add element gallery and the widget
   picker both use it, so they look and behave the same (search, filters, grid / list, sorting, grouped cards, keyboard, Escape).

     IniqStudioGallery.open({
       host,                 the element the popup is shown in (Studio's dialog: it stays in the same top layer)
       k,                    data-k of the popup (e.g. 'wst-gallery'); cards carry data-k = cardK and data-key = item.key
       cardK, title, intro,
       items: [{ key, name, sub?, desc?, group?, icon? ('mdi:…'), badges?: [text | { text, kind: 'update' | 'ok' | 'warn' }], current?, updated? (ISO), filter?: { <filter id>: value },
                 preview?: (box) → void  (draws a thumbnail into box — called lazily, when the card scrolls into view) , aspect? (w / h) }],
       groups?: [[id, title]],   order of the groups (items without a known group: "Other")
       filters?: [{ id, label, options: [[value, label]], chips? }],   a select each — or chips (one row of toggle buttons)
       views?: ['grid', 'list'], sorts?: [['name', 'Name'], ['recent', 'Recently changed']],
       actions?: [{ k, label, icon, primary?, onClick }],   buttons in the header (e.g. Create blank widget)
       onPick(item, event), onDragStart?(item, event) → bool (the card may be dragged out: the popup lets the drop through),
       empty?: text, remember?: key (localStorage: view / sort / filters, per gallery) })
       → { el, close(), refresh(items) }

     IniqStudioGallery.thumb(box, model, cacheKey)  a Studio design drawn by the REAL widget runtime (MaisonStudioWidget.create), scaled to
       fit box with its proportions; once drawn, a static copy is kept (cacheKey → node) so a large library is drawn once per change.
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
    (Array.isArray(kids) ? kids : [kids]).forEach((c) => c !== null && c !== undefined && c !== false && n.append(c));
    return n;
  };
  const mdi = (name, cls = 'iqsg__ic') => { const s = h('span', { class: cls, 'aria-hidden': 'true', 'data-mdi': name || 'mdi:shape-outline' }); if (global.IniqIcons) global.IniqIcons.fill(s); return s; };
  const store = (key) => ({ get() { try { return JSON.parse(localStorage.getItem(`iq.gallery.${key}`) || 'null') || {}; } catch (e) { return {}; } },
    set(v) { try { localStorage.setItem(`iq.gallery.${key}`, JSON.stringify(v)); } catch (e) { /* private mode */ } } });

  /* ---- THUMBNAILS: the real runtime, drawn once, kept as a static picture */
  const CACHE = new Map();
  function thumb(box, model, cacheKey) {
    if (!box || !model || !model.canvas || !global.MaisonStudioWidget) return false;
    const cw = model.canvas.w || 1, ch = model.canvas.h || 1;
    const fit = () => { const bw = box.clientWidth || 160, bh = box.clientHeight || 100; return Math.min(bw / cw, bh / ch); };
    const place = (node) => { const s = fit(); Object.assign(node.style, { width: `${cw}px`, height: `${ch}px`, transform: `scale(${s})`, transformOrigin: '0 0', position: 'absolute',
      left: `${Math.round(((box.clientWidth || 160) - cw * s) / 2)}px`, top: `${Math.round(((box.clientHeight || 100) - ch * s) / 2)}px` }); box.replaceChildren(node); box.dataset.drawn = '';
      if (global.IniqAnimation) global.IniqAnimation.hydrate(box); };    // an animation keeps moving in its miniature (a copy has no shadow root)
    if (cacheKey && CACHE.has(cacheKey)) { place(CACHE.get(cacheKey).cloneNode(true)); return true; }
    let el = null;
    const timers = [], si = global.setInterval;                 // a picture: a clock or a tick inside never keeps running
    try {
      global.setInterval = function (...a) { const id = si.apply(this, a); timers.push(id); return id; };
      el = global.MaisonStudioWidget.create({ name: model.name || (model.meta && model.meta.name) || '', canvas: model.canvas, components: model.components || [], slots: model.slots, properties: model.properties, settings: model.settings });
    } catch (e) { el = null; } finally { global.setInterval = si; }
    if (!el) return false;
    el.inert = true; el.style.width = `${cw}px`; el.style.height = `${ch}px`;
    const holder = h('div', { class: 'iqsg__pic' }, el);
    place(holder);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      timers.forEach((id) => clearInterval(id));
      if (!holder.isConnected) return;
      const still = holder.cloneNode(true); still.inert = true;
      if (cacheKey) { CACHE.set(cacheKey, still.cloneNode(true)); if (CACHE.size > 300) CACHE.delete(CACHE.keys().next().value); }
      holder.replaceWith(still);
      if (global.IniqAnimation) global.IniqAnimation.hydrate(still);
      if (global.MaisonFit) [el, ...el.querySelectorAll('*')].forEach((n) => { try { global.MaisonFit.unobserve(n); } catch (e) { /* not watched */ } });
    }));
    return true;
  }

  function open(o) {
    const host = o.host || document.body, mem = o.remember ? store(o.remember) : null, saved = mem ? mem.get() : {};
    const st = { q: '', view: (o.views || ['grid']).includes(saved.view) ? saved.view : (o.views || ['grid'])[0], sort: saved.sort || (o.sorts && o.sorts[0] && o.sorts[0][0]) || '', f: {} };
    (o.filters || []).forEach((f) => { st.f[f.id] = saved.f && f.options.some(([v]) => v === saved.f[f.id]) ? saved.f[f.id] : 'all'; });
    let items = o.items || [];
    const persist = () => { if (mem) mem.set({ view: st.view, sort: st.sort, f: st.f }); };
    const search = h('input', { type: 'search', class: 'iqsg__search', placeholder: o.searchPlaceholder || 'Search', 'aria-label': o.searchPlaceholder || 'Search', 'data-k': `${o.k}-search`,
      oninput: () => { st.q = search.value.trim().toLowerCase(); paint(); } });
    const filterEls = (o.filters || []).map((f) => {
      if (f.chips) {
        const row = h('div', { class: 'iqsg__chips', role: 'group', 'aria-label': f.label, 'data-k': `${o.k}-${f.id}` }, [['all', 'All'], ...f.options].map(([v, label]) => h('button', {
          type: 'button', class: 'iqsg__chip', 'data-value': v, 'aria-pressed': String(st.f[f.id] === v), onclick: () => { st.f[f.id] = v; row.querySelectorAll('.iqsg__chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === v))); persist(); paint(); } }, h('span', { text: label }))));
        return row;
      }
      const sel = h('select', { class: 'ef-select iqsg__sel', 'aria-label': f.label, 'data-k': `${o.k}-${f.id}`, onchange: () => { st.f[f.id] = sel.value; persist(); paint(); } },
        [h('option', { value: 'all', text: `${f.label}: all` }), ...f.options.map(([v, label]) => h('option', { value: v, text: label }))]);
      sel.value = st.f[f.id];
      return sel;
    });
    const sortSel = o.sorts && o.sorts.length > 1 ? h('select', { class: 'ef-select iqsg__sel', 'aria-label': 'Sort', 'data-k': `${o.k}-sort`, onchange: () => { st.sort = sortSel.value; persist(); paint(); } },
      o.sorts.map(([v, label]) => h('option', { value: v, text: `Sort: ${label}` }))) : null;
    if (sortSel) sortSel.value = st.sort;
    const views = (o.views || []).length > 1 ? h('div', { class: 'iqsg__views', role: 'group', 'aria-label': 'View' }, o.views.map((v) => h('button', {
      type: 'button', class: 'iqsg__vb', 'data-k': `${o.k}-view-${v}`, 'aria-pressed': String(st.view === v), title: v === 'grid' ? 'Grid view' : 'List view', 'aria-label': v === 'grid' ? 'Grid view' : 'List view',
      onclick: () => { st.view = v; views.querySelectorAll('.iqsg__vb').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === `${o.k}-view-${v}`))); persist(); paint(); } },
      mdi(v === 'grid' ? 'mdi:view-grid-outline' : 'mdi:view-list-outline')))) : null;
    const body = h('div', { class: 'iqsg__body', 'data-k': `${o.k}-body` });
    const close = () => { io && io.disconnect(); wrap.remove(); document.removeEventListener('keydown', onKey, true); if (o.onClose) o.onClose(); };
    const acts = (o.actions || []).map((a) => h('button', { type: 'button', class: `ed-btn ed-btn--sm${a.primary ? ' ed-btn--primary' : ''}`, 'data-k': a.k, title: a.title || a.label, onclick: (e) => a.onClick(e, { close }) },
      [a.icon ? mdi(a.icon, 'iqsg__bic') : null, h('span', { text: a.label })]));
    const panel = h('div', { class: 'iqsg', role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title, 'data-k': o.k }, [
      h('header', { class: 'iqsg__head' }, [h('div', { class: 'iqsg__ttl' }, [h('h3', { text: o.title }), o.intro ? h('p', { text: o.intro }) : null]),
        h('div', { class: 'iqsg__hacts' }, acts),
        h('button', { type: 'button', class: 'iqsg__x', 'data-k': `${o.k}-close`, title: 'Close (Esc)', 'aria-label': 'Close', onclick: () => close() }, mdi('mdi:close'))]),
      h('div', { class: 'iqsg__tools' }, [search, ...filterEls.filter((x) => x.tagName === 'SELECT'), sortSel, views]),
      ...filterEls.filter((x) => x.tagName !== 'SELECT'),
      body]);
    const wrap = h('div', { class: 'iqsg-wrap', 'data-k': `${o.k}-wrap`, onpointerdown: (e) => { if (e.target === wrap) close(); } }, panel);
    host.append(wrap);
    const onKey = (e) => { if (e.key === 'Escape' && wrap.isConnected) { e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); draw(e.target); } }), { root: body, rootMargin: '200px' }) : null;
    const byKey = new Map();
    function draw(box) { const it = byKey.get(box.dataset.for); if (it && it.preview && !box.dataset.drawn) { try { it.preview(box); } catch (e) { /* the icon stays */ } } }
    function card(it) {
      const pv = h('span', { class: 'iqsg__pv', 'data-for': it.key, 'aria-hidden': 'true', style: it.aspect ? `--iqg-ar: ${Math.max(0.35, Math.min(3, it.aspect)).toFixed(3)}` : null }, mdi(it.icon, 'iqsg__pvic'));
      byKey.set(it.key, it);
      const c = h('button', { type: 'button', class: `iqsg__card${it.current ? ' is-current' : ''}`, 'data-k': o.cardK, 'data-key': it.key, ...(it.attrs || {}),
        title: it.title || (it.desc ? `${it.name} — ${it.desc}` : it.name), 'aria-current': it.current ? 'true' : null,
        draggable: o.onDragStart ? 'true' : null, onclick: (e) => o.onPick(it, e, { close }),
        ondragstart: o.onDragStart ? (e) => { if (o.onDragStart(it, e)) setTimeout(() => wrap.classList.add('is-dragging'), 0); } : null,
        ondragend: () => { wrap.classList.remove('is-dragging'); } }, [pv,
        h('span', { class: 'iqsg__t' }, [h('span', { class: 'iqsg__nm' }, [mdi(it.icon, 'iqsg__tic'), h('b', { text: it.name })]),
          it.sub ? h('small', { class: 'iqsg__sub', text: it.sub }) : null, it.desc ? h('small', { class: 'iqsg__desc', text: it.desc }) : null,
          (it.badges || []).length || it.current ? h('span', { class: 'iqsg__badges' }, [it.current ? h('span', { class: 'iqsg__badge iqsg__badge--cur', text: 'Open now' }) : null, ...(it.badges || []).map((b) => (typeof b === 'string' ? h('span', { class: 'iqsg__badge', text: b }) : h('span', { class: `iqsg__badge iqsg__badge--${b.kind || 'plain'}`, text: b.text })))]) : null])]);
      if (io) io.observe(pv); else draw(pv);
      return c;
    }
    function paint() {
      byKey.clear(); if (io) io.disconnect();
      const words = st.q.split(/\s+/).filter(Boolean);
      let list = items.filter((it) => (!words.length || words.every((w) => `${it.name} ${it.sub || ''} ${it.desc || ''} ${(it.badges || []).map((b) => (typeof b === 'string' ? b : b.text)).join(' ')} ${it.search || ''}`.toLowerCase().includes(w)))
        && (o.filters || []).every((f) => st.f[f.id] === 'all' || (it.filter && it.filter[f.id] === st.f[f.id])));
      if (st.sort === 'name') list = list.slice().sort((a, b) => a.name.localeCompare(b.name) || String(a.sub || '').localeCompare(String(b.sub || '')));
      if (st.sort === 'recent') list = list.slice().sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')));
      body.dataset.view = st.view;
      if (!list.length) { body.replaceChildren(h('p', { class: 'iqsg__none', 'data-k': `${o.k}-none`, text: o.empty || 'Nothing matches.' })); return; }
      const order = o.groups || [], known = new Set(order.map(([id]) => id));
      const sections = [...order, ['__other', 'Other']].map(([id, title]) => [title, list.filter((it) => (id === '__other' ? !known.has(it.group) : it.group === id))]).filter(([, xs]) => xs.length);
      body.replaceChildren(...sections.map(([title, xs]) => h('section', { class: 'iqsg__grp', 'data-group': title }, [h('h4', { class: 'iqsg__gh' }, [h('span', { text: title }), h('small', { text: String(xs.length) })]),
        h('div', { class: 'iqsg__grid' }, xs.map(card))])));
    }
    paint();
    setTimeout(() => search.focus(), 0);
    return { el: wrap, close, refresh(next) { items = next || items; paint(); } };
  }

  global.IniqStudioGallery = Object.freeze({ open, thumb, icon: mdi, clearCache: () => CACHE.clear() });
})(window);
