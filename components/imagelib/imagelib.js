/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   IniqImageLib — THE SMART HOME IMAGE LIBRARY: IniqDash's built-in pictures (rooms, appliances, equipment, lighting, energy), browsed by
   category and searched by name / keyword, shown as lazy thumbnails. It is a SHARED capability: every image field of the configurator
   (form.js 'artwork' and 'image') offers it next to its own choices and the owner's uploads; a chosen picture is stored as an ordinary
   image path (assets/img/library/<category>/<id>.webp), so every widget that takes an image takes it, and it stays replaceable.

   Data: assets/img/library/library.json (tools/build-image-library.py) — { categories: [{ id, name }], items: [{ id, name, category,
   kind: 'photo' | 'product' | 'cutout', keywords, src, thumb, w, h }] }. Loaded once, on first use.

   IniqImageLib.load()                         → Promise<manifest>
   IniqImageLib.find(src)                      → the item for a stored path (or null) — e.g. to name the current choice
   IniqImageLib.browse({ categories?, current?, title? }) → Promise<src | null>   (the dialog; categories = the categories to open on)
   IniqImageLib.search(items, query)           → the items matching every word of the query (name, keywords, category)
   ========================================================================== */
(function (global) {
  'use strict';
  const URL_ = 'assets/img/library/library.json';
  // an asset path is relative to the page; an edition served from elsewhere (the Home Assistant cards) sets IniqAssetBase. Unset: unchanged
  const asset = (p) => (global.IniqAssetBase && typeof p === 'string' && /^(assets|widgets)\//.test(p) ? global.IniqAssetBase + p : p);
  /* the dialog lives in document.body (the browser's top layer). An edition whose forms are drawn in a shadow root (Home Assistant) gives
     the library's own styles as IniqImageLibCss: added to the document once, so the dialog is styled there too. Unset: the page's css. */
  const ensureCss = () => { const c = global.IniqImageLibCss; if (typeof c !== 'string' || !c || document.querySelector('style[data-ilib-css]')) return;
    const st = document.createElement('style'); st.dataset.ilibCss = ''; st.textContent = c; document.head.append(st); };
  let manifest = null, loading = null;
  const load = () => {
    if (manifest) return Promise.resolve(manifest);
    if (!loading) loading = fetch(URL_, { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((m) => {
      manifest = m && Array.isArray(m.items) ? m : { categories: [], items: [] }; return manifest; }).catch(() => (manifest = { categories: [], items: [] }));
    return loading;
  };
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function search(items, q) {
    const words = norm(q).split(/[\s,]+/).filter(Boolean);
    if (!words.length) return items;
    return items.filter((it) => { const hay = norm([it.name, it.category, ...(it.keywords || [])].join(' ')); return words.every((w) => hay.includes(w)); });
  }
  const find = (src) => (manifest && typeof src === 'string' ? manifest.items.find((it) => it.src === src) || null : null);
  const h = (tag, attrs = {}, kids = []) => {
    const n = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => { if (v === null || v === undefined || v === false) return; if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); });
    (Array.isArray(kids) ? kids : [kids]).forEach((c) => c && n.append(c));
    return n;
  };

  function browse(opts = {}) {
    return load().then((m) => new Promise((resolve) => {
      const back = document.activeElement;
      const want = Array.isArray(opts.categories) ? opts.categories.filter((c) => m.categories.some((x) => x.id === c)) : [];
      let cat = want[0] || 'all', q = '';
      const grid = h('div', { class: 'ilib__grid', role: 'listbox', 'aria-label': 'Images' });
      const empty = h('p', { class: 'ilib__empty', role: 'status', text: '' });
      const input = h('input', { class: 'ilib__q', type: 'search', placeholder: 'Search images — e.g. kitchen, washer, lamp', 'aria-label': 'Search images', autocomplete: 'off' });
      const cats = h('nav', { class: 'ilib__cats', 'aria-label': 'Categories' });
      const count = (c) => (c === 'all' ? m.items.length : m.items.filter((it) => it.category === c).length);
      const catBtn = (id, name) => h('button', { type: 'button', class: 'ilib__cat', 'data-cat': id, 'aria-pressed': 'false', onclick: () => { cat = id; draw(); } },
        [h('span', { text: name }), h('b', { text: String(count(id)) })]);
      cats.append(catBtn('all', 'All images'), ...m.categories.filter((c) => count(c.id)).map((c) => catBtn(c.id, c.name)));
      let done = false;
      const close = (val) => { if (done) return; done = true; try { box.close(); } catch (e) { /* closed */ } box.remove(); if (back && back.focus) back.focus(); resolve(val); };
      function draw() {
        [...cats.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === cat)));
        const list = search(cat === 'all' ? m.items : m.items.filter((it) => it.category === cat), q);
        grid.replaceChildren(...list.map((it) => h('button', { type: 'button', class: 'ilib__it', role: 'option', 'data-id': it.id, 'data-kind': it.kind, 'aria-selected': String(it.src === opts.current),
          title: it.name, onclick: () => close(it.src) }, [h('img', { src: asset(it.thumb), alt: '', loading: 'lazy', decoding: 'async' }), h('span', { text: it.name })])));
        empty.textContent = list.length ? '' : q ? `No image matches “${q}”. Try another word, or another category.` : 'No images in this category yet.';
        empty.hidden = !!list.length;
      }
      input.addEventListener('input', () => { q = input.value.trim(); draw(); });
      const dlg = h('div', { class: 'ilib__dlg', role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title || 'Image library' }, [
        h('header', { class: 'ilib__head' }, [h('h2', { class: 'ilib__t', text: opts.title || 'Image library' }), input,
          h('button', { type: 'button', class: 'ilib__x', 'aria-label': 'Close', onclick: () => close(null), text: '×' })]),
        h('div', { class: 'ilib__body' }, [cats, h('div', { class: 'ilib__main' }, [grid, empty])])]);
      // a MODAL dialog (the browser's top layer): above the configuration dialog it is opened from; Escape closes only the library
      const box = h('dialog', { class: 'ilib', 'data-ilib': '', onclick: (e) => { if (e.target === box) close(null); } }, dlg);
      box.addEventListener('cancel', (e) => { e.preventDefault(); e.stopPropagation(); close(null); });
      box.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.stopPropagation(); });
      ensureCss();
      document.body.append(box);
      if (typeof box.showModal === 'function') box.showModal(); else box.setAttribute('open', '');
      draw();
      input.focus();
    }));
  }
  global.IniqImageLib = Object.freeze({ load, browse, search, find, asset });
})(window);
