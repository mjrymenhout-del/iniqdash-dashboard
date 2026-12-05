/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   IniqAnimation — the ANIMATION element of Widget Studio: an animated SVG (its own CSS keyframes / SMIL) in its own box, that STARTS and
   STOPS with Home Assistant. The built-in animations are assets/animations/animations.json (tools/build-animations.py); your own are SVG
   files you upload (server/UserAssets.php cleans them; they belong to the 'studio-animation' library).

   How it is drawn: the SVG text is fetched (same origin), CLEANED again here (no script, foreignObject, embedded documents, event handlers,
   outside links or url()), and placed in the element's own SHADOW ROOT — its styles and ids stay inside it (two animations never clash,
   the page's styles never reach it) and it can be paused: CSS animations through animation-play-state and the Web Animations API (speed),
   SMIL through pauseAnimations().

   config = { src: 'assets/animations/<set>/<id>.svg' | 'api/asset.php?id=<32 hex>', fit: 'contain' | 'cover',
              run: 'always' (default) | 'on' (while its Running property is on) | 'off' (while it is off) | 'never' (stopped),
              stopped: 'pause' (default: the still frame stays) | 'hide', speed: % (25–300, 100), opacity: %, tapToggle: bool (a tap starts /
              stops it, until Home Assistant changes the Running property) }
   data   = { active: true | false }  — the RUNNING property (a binding feeds it: on / heating / playing… are true); preview: data.active
   IniqAnimation.items() → [{ id, name, set, group, keywords, src }] (built-in + your uploads, once loaded) · ready (Promise)
   IniqAnimation.upload(file) → Promise<{ ok, src } | { ok: false, message }> · IniqAnimation.SAFE
   ========================================================================== */
(function (global) {
  'use strict';

  const SAFE = /^(assets\/animations\/[a-z0-9-]+\/[a-z0-9-]+\.svg|api\/asset\.php\?id=[0-9a-f]{32}|api\/animations\.php\?id=[0-9a-f]{32}&svg=1)$/;
  const SCOPE = 'studio-animation';
  const n = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const texts = new Map();                                   // src → Promise<cleaned SVG text | null>
  let builtins = [], mine = [];

  /* ---- the LIBRARY: the built-in animations + the ones uploaded on this server */
  const ready = (async () => {
    try { const r = await fetch('assets/animations/animations.json', { cache: 'no-cache' }); const d = await r.json(); builtins = Array.isArray(d.items) ? d.items.filter((x) => SAFE.test(x.src)) : []; } catch (e) { builtins = []; }
    await loadMine();
  })();
  async function loadMine() {
    if (document.querySelector('meta[name="iniqdash-server"]')?.content !== '1') { mine = []; return; }
    try {
      // named animations (the editor's store) first, then SVGs uploaded before the editor existed (still usable, editable as a copy)
      const r = await fetch('api/animations.php', { credentials: 'same-origin', cache: 'no-store' }); const d = await r.json();
      const named = (d && d.ok && Array.isArray(d.items) ? d.items : []).map((x) => x && SAFE.test(x.ref) ? { id: `mine/${x.id}`, mineId: x.id, name: String(x.name || 'Your animation'), set: 'mine', group: 'Your animations', keywords: ['your', 'own', 'custom'], src: x.ref, rev: x.rev } : null).filter(Boolean);
      const legacy = (d && d.ok && Array.isArray(d.legacy) ? d.legacy : []).map((x, i) => x && SAFE.test(x.ref) ? { id: `mine/${x.ref.slice(-32)}`, name: `Uploaded animation ${i + 1}`, set: 'mine', group: 'Your animations', keywords: ['your', 'own', 'upload'], src: x.ref, legacy: true } : null).filter(Boolean);
      mine = [...named, ...legacy];
    } catch (e) { mine = []; }
  }
  const csrf = () => document.querySelector('meta[name="iniqdash-csrf"]')?.content || '';
  /** one call to the animation store (api/animations.php) → the JSON reply (or { ok:false, error:'network' }) */
  async function api(body) {
    try {
      const r = await fetch('api/animations.php', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf() }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => null); return d || { ok: false, error: 'bad_reply' };
    } catch (e) { return { ok: false, error: 'network' }; }
  }
  async function getMine(id) {
    try { const r = await fetch(`api/animations.php?id=${encodeURIComponent(id)}`, { credentials: 'same-origin', cache: 'no-store' }); return await r.json(); } catch (e) { return { ok: false, error: 'network' }; }
  }
  /** forget a cached SVG text (after an edit), so every element showing it loads the new version */
  function refresh(src) {
    texts.delete(src);
    document.querySelectorAll('.iqan-host').forEach((h) => { if (h.__src === src) { h.__src = null; draw(h); } });
  }
  const MESSAGES = { too_large: 'Too large: at most 2 MB', not_svg: 'This is not a usable SVG (scripts, a DOCTYPE or another format are refused)', too_complex: 'Too complex: too many elements or nested too deeply', in_use: 'It is in use', not_found: 'It no longer exists', network: 'The server could not be reached — try again' };
  const message = (d) => (d && MESSAGES[d.error]) || (d && d.message) || 'That did not work — try again';
  const items = () => [...builtins, ...mine];

  /** upload your own SVG animation (cleaned by the server); it joins your animations */
  async function upload(file) {
    if (!file || !(/\.svg$/i.test(file.name || '') || file.type === 'image/svg+xml')) return { ok: false, message: 'Choose an SVG file (.svg)' };
    if (file.size > 2 * 1024 * 1024) return { ok: false, message: 'File too large: at most 2 MB' };
    let text; try { text = await file.text(); } catch (e) { return { ok: false, message: 'The file could not be read' }; }
    const name = String(file.name || 'Animation').replace(/\.svg$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 60) || 'Animation';
    const d = await api({ action: 'save', name, svg: text });
    if (d.ok && SAFE.test(d.ref)) { await loadMine(); return { ok: true, src: d.ref, id: d.item && d.item.id }; }
    return { ok: false, message: message(d) };
  }

  /* ---- CLEANING (again, in the browser: the same rules as the server) */
  const safeRef = (v) => /^\s*#/.test(v) || /^\s*data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/.test(v);
  const cleanCss = (css) => String(css).replace(/@import[^;]*;?/gi, '').replace(/expression\s*\(/gi, 'none(')
    .replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gis, (m, q, u) => (safeRef(u) ? m : 'none'))
    .replace(/:root\b/g, ':host');                           // its own variables (":root { --speed … }") live on the element's shadow host
  const BAD = new Set(['script', 'foreignobject', 'iframe', 'object', 'embed', 'audio', 'video', 'handler', 'listener']);
  function clean(text) {
    if (typeof text !== 'string' || !text || /<!DOCTYPE|<!ENTITY/i.test(text)) return null;
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    const root = doc.documentElement;
    if (!root || root.localName !== 'svg' || doc.getElementsByTagName('parsererror').length) return null;
    const walk = (el) => {
      [...el.children].forEach((c) => {
        const name = c.localName.toLowerCase(), an = String(c.getAttribute('attributeName') || '').toLowerCase();
        if (BAD.has(name) || (['set', 'animate'].includes(name) && ['href', 'xlink:href'].includes(an))) { c.remove(); return; }
        [...c.attributes].forEach((a) => {
          const k = a.name.toLowerCase();
          if (k.startsWith('on') || (['href', 'xlink:href', 'src'].includes(k) && !safeRef(a.value))) c.removeAttribute(a.name);
          else if (/url\(/i.test(a.value)) c.setAttribute(a.name, cleanCss(a.value));
        });
        if (name === 'style') c.textContent = cleanCss(c.textContent);
        walk(c);
      });
    };
    walk(root);
    [...root.attributes].forEach((a) => { if (a.name.toLowerCase().startsWith('on')) root.removeAttribute(a.name); });
    return root;
  }
  function load(src) {
    if (!texts.has(src)) texts.set(src, fetch(src, { credentials: 'same-origin', cache: 'no-cache' }).then((r) => (r.ok ? r.text() : null)).catch(() => null));
    return texts.get(src);
  }

  /* ---- the ELEMENT */
  const BASE = `:host{display:block;position:relative;width:100%;height:100%}
    .iqan{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
    .iqan>svg{width:100%;height:100%;display:block;overflow:visible}
    :host([data-playing="false"]) .iqan *,:host([data-playing="false"]) .iqan *::before,:host([data-playing="false"]) .iqan *::after{animation-play-state:paused!important}
    :host([data-playing="false"][data-stopped="hide"]) .iqan{visibility:hidden}`;
  function playing(host) {
    const c = host.__c || {}, d = host.__d || {};
    const run = ['always', 'on', 'off', 'never'].includes(c.run) ? c.run : 'always';
    let on = run === 'always' ? true : run === 'never' ? false : run === 'on' ? !!d.active : !d.active;
    if (c.tapToggle === true && host.__tap !== undefined) on = host.__tap;
    return on;
  }
  function apply(host) {
    const on = playing(host), c = host.__c || {};
    host.dataset.playing = String(on);
    host.dataset.stopped = c.stopped === 'hide' ? 'hide' : 'pause';
    host.style.opacity = String(n(c.opacity, 0, 100, 100) / 100);
    host.style.pointerEvents = c.tapToggle === true ? 'auto' : 'none';            // a tap reaches it only when it starts / stops it
    if (c.tapToggle === true) host.dataset.iqControl = ''; else delete host.dataset.iqControl;
    const svg = host.shadowRoot && host.shadowRoot.querySelector('.iqan > svg');
    if (!svg) return;
    try { if (on) svg.unpauseAnimations(); else svg.pauseAnimations(); } catch (e) { /* no SMIL */ }
    const rate = n(c.speed, 25, 300, 100) / 100;
    try { svg.getAnimations({ subtree: true }).forEach((a) => { a.playbackRate = rate; }); } catch (e) { /* no Web Animations API */ }
  }
  function draw(host) {
    const c = host.__c || {}, src = typeof c.src === 'string' && SAFE.test(c.src) ? c.src : null;
    const wrap = host.shadowRoot.querySelector('.iqan');
    if (host.__src === src) { apply(host); return; }
    host.__src = src;
    wrap.replaceChildren();
    if (!src) { host.dataset.empty = ''; apply(host); return; }
    delete host.dataset.empty;
    load(src).then((text) => {
      if (host.__src !== src) return;
      const root = clean(text);
      if (!root) { host.dataset.empty = 'invalid'; return; }
      root.removeAttribute('width'); root.removeAttribute('height');
      root.setAttribute('preserveAspectRatio', c.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet');
      wrap.replaceChildren(document.importNode(root, true));
      requestAnimationFrame(() => apply(host));
    });
  }
  function render(c = {}, d = {}, into = null) {
    const host = into || document.createElement('div');
    host.className = 'iqan-host';
    host.setAttribute('aria-hidden', 'true');
    host.dataset.anim = JSON.stringify({ src: c.src, fit: c.fit, speed: c.speed, opacity: c.opacity, run: c.run, stopped: c.stopped, active: !!(d && d.active) });
    const sh = host.shadowRoot || host.attachShadow({ mode: 'open' });
    sh.replaceChildren();
    const st = document.createElement('style'); st.textContent = BASE;
    const wrap = document.createElement('div'); wrap.className = 'iqan';
    sh.append(st, wrap);
    host.__c = c; host.__d = d;
    // A TAP starts / stops it (when chosen) — until Home Assistant changes its Running property
    host.addEventListener('click', (e) => { if ((host.__c || {}).tapToggle !== true) return; e.stopPropagation(); host.__tap = !playing(host); apply(host); });
    draw(host);
    return host;
  }
  function update(host, c = {}, d = {}) {
    if (!host || !host.classList.contains('iqan-host')) return false;
    const was = host.__d ? !!host.__d.active : undefined;
    host.__c = c; host.__d = d;
    host.dataset.anim = JSON.stringify({ src: c.src, fit: c.fit, speed: c.speed, opacity: c.opacity, run: c.run, stopped: c.stopped, active: !!(d && d.active) });
    if (was !== undefined && was !== !!d.active) delete host.__tap;   // Home Assistant changed: it decides again
    if (c.fit !== host.__fit) { host.__fit = c.fit; host.__src = undefined; }
    draw(host);
    return true;
  }

  /** a COPIED element (a still miniature: cloneNode keeps no shadow root) draws its animation again from what it recorded */
  function hydrate(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('.iqan-host').forEach((h) => {
      if (h.shadowRoot) return;
      let o = {}; try { o = JSON.parse(h.dataset.anim || '{}'); } catch (e) { o = {}; }
      render({ src: o.src, fit: o.fit, speed: o.speed, opacity: o.opacity, run: o.run, stopped: o.stopped }, { active: !!o.active }, h);
    });
  }

  global.IniqAnimation = Object.freeze({ render, update, items, upload, ready, hydrate, SAFE, SCOPE, clean, api, getMine, loadMine, refresh, message, load });

  /* ---- the element in the shared component foundation (Widget Studio lists it; each animation is its own card in Add element) */
  const IC = global.IniqComponents;
  if (!IC) return;
  const pick = () => items()[0] ? items()[0].src : '';
  IC.define('animation', { name: 'Animation', category: 'visual', module: 'IniqAnimation.render', render: (c, d) => render(c, d),
    gallery: { group: 'animations', icon: 'mdi:animation-play-outline' },
    contract: { src: 'a built-in animation or your uploaded SVG', fit: "'contain' | 'cover'", run: "'always' | 'on' | 'off' | 'never'", stopped: "'pause' | 'hide'", speed: '% (25–300)', opacity: '%', tapToggle: 'bool' },
    capabilities: ['animated SVG', 'starts / stops with Home Assistant', 'speed', 'tap to start / stop'], state: '{ active }',
    compose: { nameBase: 'Animation', defaults: { fit: 'contain', run: 'always' }, initial: () => ({ src: pick(), fit: 'contain', run: 'always' }), data: { active: true },
      box: { w: 120, h: 120 }, min: { w: 16, h: 16 },
      inputs: { active: { label: 'Running', kind: 'boolean', primary: true } },
      dataFields: [{ key: 'data.active', type: 'boolean', label: 'Running (preview)', group: 'data', help: 'Design only — shown until its Running property gives Home Assistant’s value.' }],
      fields: () => [
        { key: 'src', type: 'select', label: 'Animation', group: 'content', optionsFrom: () => items().map((x) => ({ value: x.src, label: `${x.name} (${x.set === 'mine' ? 'yours' : x.group})` })) },
        { key: '_editor', type: 'action', label: 'Animation editor', button: 'Edit this animation…', k: 'an-edit', group: 'content',
          help: 'Change its colours, speed, layers or source. A built-in animation is never changed: you edit your own copy.',
          run: (c) => (global.IniqAnimationEditor ? global.IniqAnimationEditor.open({ src: c.src }).then((r) => (r && r.src ? { src: r.src } : null)) : null) },
        { key: 'run', type: 'select', label: 'Runs', group: 'animation', get: (c) => c.run || 'always',
          options: [{ value: 'always', label: 'Always' }, { value: 'on', label: 'While its Running property is on' }, { value: 'off', label: 'While its Running property is off' }, { value: 'never', label: 'Stopped' }],
          help: 'Connect it to Home Assistant under Data → Property: it starts when that entity is on / heating / playing… and stops when it is not.' },
        { key: 'stopped', type: 'select', label: 'When stopped', group: 'animation', half: true, get: (c) => c.stopped || 'pause', options: [{ value: 'pause', label: 'Keep the still frame' }, { value: 'hide', label: 'Hide it' }] },
        { key: 'tapToggle', type: 'boolean', label: 'A tap starts / stops it', group: 'animation', get: (c) => c.tapToggle === true },
        { key: 'fit', type: 'select', label: 'Fit', group: 'look', half: true, get: (c) => c.fit || 'contain', options: [{ value: 'contain', label: 'Contain' }, { value: 'cover', label: 'Cover' }] },
        { key: 'speed', type: 'range', label: 'Speed', group: 'animation', unit: '%', min: 25, max: 300, step: 5, optional: true, auto: 'Normal', autoValue: 100 },
        { key: 'opacity', type: 'range', label: 'Opacity', group: 'look', unit: '%', min: 0, max: 100, step: 1, optional: true, auto: 'Automatic', autoValue: 100 }],
      // ONE CARD PER ANIMATION in Add element (its own live miniature) + your own upload
      presets: () => [...items().map((x) => ({ id: x.id, name: x.name, group: 'animations', search: `${x.name} ${(x.keywords || []).join(' ')} ${x.group}`, sub: x.set === 'mine' ? 'Your animation' : x.group,
        config: { src: x.src, fit: 'contain', run: 'always' } })),
        { id: '__create', name: 'Create or edit an animation', group: 'animations', search: 'create new edit own svg animation editor', sub: 'The animation editor', upload: true, icon: 'mdi:draw' },
        { id: '__upload', name: 'Upload your own SVG animation', group: 'animations', search: 'upload own svg animation', sub: 'An animated .svg file', upload: true }],
      uploadPreset: (pid) => pid === '__create' ? (global.IniqAnimationEditor ? global.IniqAnimationEditor.open({}).then((r) => (r ? { config: { src: r.src, fit: 'contain', run: 'always' } } : null)) : Promise.resolve(null)) : new Promise((resolve) => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.svg,image/svg+xml';
        inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; if (!f) return resolve(null); const r = await upload(f); resolve(r.ok ? { config: { src: r.src, fit: 'contain', run: 'always' } } : { error: r.message }); });
        inp.click();
      }),
      resize: { mode: 'fill', aspect: 'free' }, scale: null,
      render: (c, d) => render(c, d), update: (el, c, d) => update(el, c, d) } });
  // its configuration builder in the shared foundation (the same fields Widget Studio's properties show)
  if (IC.editor) IC.editor('animation', () => IC.get('animation').compose.fields());
})(window);
