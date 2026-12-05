/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   Action Widget V1 — press to REQUEST an action (scene, script, button entity, "open gate"…).
   No persistent ON/OFF: it rests in 'ready', may show running / done / failed, and returns to rest.

   MaisonAction.create(config) → HTMLElement (.aw), with
     el.action = { getState(), setState(patch), activate(opts) }

   config = {
     id, name, subtitle
     icon:                  'moon' | 'gate' | 'vacuum' | 'scene' | 'bell' | 'restart' | 'script' | raw SVG
     status:                'ready' | 'running' | 'done' | 'failed' | 'unavailable'   (execution status)
     available:             true
     requiresConfirmation:  false   — consequential actions need a second, deliberate press
     confirmTimeout:        4000    — ms the confirmation stays armed
     resetAfter:            2500    — ms after which done / failed return to ready (null = stay)
     runningTimeout:        15000   — safety: a request nobody answers returns to ready
     look:                  'button' (default) | 'scene' — a scene card (large round icon in iconColor, name, subtitle) | 'pill' — a capsule: round icon + name
     iconColor:             'orange' | 'pink' | 'yellow' | 'green' | 'blue' | 'purple' | '#rrggbb' (scene card)
     onActivate:            (request, { source: 'user'|'keyboard'|'api' }) => void
                            request = { id, name } — the HA layer decides what to call
   }
   The component reports the request and shows 'running' at once; the real outcome comes back
   through setState({ status: 'done' | 'failed' }). setState() never calls onActivate.
   ========================================================================== */
(function (global) {
  'use strict';

  const S = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  /** the scene card's icon colours (a light → deep gradient) */
  const SCENE_COLORS = { orange: ['#ffb062', '#fc7a22'], pink: ['#ff8fb0', '#ff4f7f'], yellow: ['#ffe07a', '#ffb92e'], green: ['#b4f56a', '#5fcf3a'], blue: ['#7fd6ff', '#2f9cf0'], purple: ['#c99bff', '#9248ff'] };
  const ICONS = {
    moon: S('<path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z"/>'),
    gate: S('<path d="M3.5 20V8.5M20.5 20V8.5M3.5 10.5h17M3.5 15.5h17M7.8 10.5v9.5M12 10.5v9.5M16.2 10.5v9.5"/><path d="M3.5 8.5 12 4l8.5 4.5"/>'),
    vacuum: S('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M12 3.5v3"/>'),
    scene: S('<path d="m12 3.5 2.3 4.9 5.2.6-3.9 3.6 1.1 5.2L12 15.2 7.3 17.8l1.1-5.2L4.5 9l5.2-.6z"/>'),
    bell: S('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
    restart: S('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>'),
    script: S('<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5.5l-3 13"/>'),
    generic: S('<circle cx="12" cy="12" r="8.5"/><path d="m10 8.5 5 3.5-5 3.5z"/>'),
  };
  const MARK = {
    done: S('<path d="m6 12.5 4 4 8-9"/>'),
    failed: S('<path d="M12 7.5v6"/><path d="M12 16.8v.2"/>'),
  };
  const STATUS = ['ready', 'running', 'done', 'failed', 'unavailable'];
  const TEXT = { ready: '', running: 'Running…', done: 'Done', failed: 'Failed', unavailable: 'Unavailable', confirm: 'Press again to confirm' };

  /* ================================================================ SCENES (variant 'scenes'): a row of scene cards, two at a time — each its orb, name
     and what it does — with arrows and page dots. A scene here is a set of lights: those it turns on, those it turns off ('*' = every light
     it knows), or a helper it switches (helper: an input_boolean / switch; none: "Not set up"). The last scene used on this screen is marked
     ACTIVE. config.scenes: [{ id, name, desc, icon ('bi:…'), accent (#rrggbb), on: [entity…], off: [entity…] | '*', helper: entity | null }] */
  function createScenes(config) {
    const s = { ...(config || {}) };
    const list = (Array.isArray(s.scenes) ? s.scenes : []).filter((x) => x && typeof x.name === 'string').slice(0, 16);
    const ID = /^[a-z_]+\.[a-z0-9_]+$/, ids = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && ID.test(x)) : []);
    const every = [...new Set(list.flatMap((x) => [...ids(x.on), ...ids(x.off)]))];
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const KEY = `iq-scene:${s.id || s.name || 'scenes'}`;
    let active = null; try { active = sessionStorage.getItem(KEY); } catch (e) { /* not available */ }
    const root = document.createElement('article');
    root.className = 'iq-scn'; root.dataset.variant = 'scenes';
    root.innerHTML = `<header class="iqs-head"><h2 class="iqs-title">${esc(s.name || 'Scenes')}</h2><span class="iqs-nav"><button type="button" class="iqs-arrow" data-d="-1" data-iq-control aria-label="Previous scenes"><i class="bi bi-chevron-left"></i></button>
      <button type="button" class="iqs-arrow" data-d="1" data-iq-control aria-label="Next scenes"><i class="bi bi-chevron-right"></i></button></span></header><div class="iqs-track" role="list"></div><div class="iqs-dots" aria-hidden="true"></div>`;
    const track = root.querySelector('.iqs-track'), dots = root.querySelector('.iqs-dots');
    const HA = global.IniqHA, linked = !!(HA && HA.enabled && HA.enabled() && HA.call);
    const ok = (x) => typeof x.helper === 'string' ? ID.test(x.helper) : x.helper === null || x.helper === false ? false : true;
    function render() {
      track.innerHTML = list.map((x, i) => { const act = active === String(x.id || i), unset = !ok(x), ac = typeof x.accent === 'string' && /^#[0-9a-f]{6}$/i.test(x.accent) ? x.accent : '#ff8a2b';
        const ic = typeof x.icon === 'string' && /^bi:[a-z0-9-]{1,40}$/.test(x.icon) ? x.icon.slice(3) : 'stars';
        return `<button type="button" class="iqs-card${act ? ' is-active' : ''}${unset ? ' is-unset' : ''}" role="listitem" data-i="${i}" data-iq-control style="--accent:${ac}" aria-pressed="${act}">
          <span class="iqs-state">${act ? 'ACTIVE' : unset ? 'NOT SET UP' : ''}</span><span class="iqs-orb"><i class="bi bi-${ic}"></i></span><span class="iqs-name">${esc(x.name)}</span><span class="iqs-desc">${esc(unset ? (x.unsetText || 'Not set up yet') : x.desc || '')}</span></button>`; }).join('');
      paintDots();
    }
    const pages = () => Math.max(1, Math.ceil(list.length / 2));
    function paintDots() {
      const card = track.firstElementChild, step = card ? card.getBoundingClientRect().width + 10 : 1;
      const at = Math.min(pages() - 1, Math.round(track.scrollLeft / (step * 2) || 0));
      dots.innerHTML = Array.from({ length: pages() }, (_, k) => `<i class="${k === at ? 'is-on' : ''}"></i>`).join('');
    }
    async function apply(i) {
      const x = list[i]; if (!x || !ok(x)) return;
      active = String(x.id || i); try { sessionStorage.setItem(KEY, active); } catch (e) { /* not available */ }
      render();
      if (!linked) return;
      if (typeof x.helper === 'string') { await HA.call(x.helper, 'toggle'); return; }
      const on = ids(x.on), off = x.off === '*' ? every.filter((id) => !on.includes(id)) : ids(x.off);
      await Promise.allSettled([...on.map((id) => HA.call(id, 'turn_on')), ...off.map((id) => HA.call(id, 'turn_off'))]);
    }
    root.addEventListener('click', (e) => {
      const a = e.target.closest('.iqs-arrow'); if (a) { e.stopPropagation(); const card = track.firstElementChild; track.scrollBy({ left: Number(a.dataset.d) * (card ? (card.getBoundingClientRect().width + 10) * 2 : 200), behavior: 'smooth' }); return; }
      const c = e.target.closest('.iqs-card'); if (c) { e.stopPropagation(); apply(Number(c.dataset.i)); }
    });
    track.addEventListener('scroll', () => paintDots(), { passive: true });
    render();
    requestAnimationFrame(paintDots);
    root.action = { getState: () => ({ active }), setState() {} };
    return root;
  }

  /* ================================================================ RAIL (variant 'rail'): a small pill of round icon buttons, one above the other (a
     sidebar's shortcuts) — each opens a page or a popup. config.buttons: [{ id, label, icon: 'bi:…' | 'dots' (two overlapping orbs), page | popup }];
     the first button sits pressed in */
  function createRail(config) {
    const s = { ...(config || {}) };
    const list = (Array.isArray(s.buttons) ? s.buttons : []).filter((b) => b && typeof b.label === 'string').slice(0, 6);
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const root = document.createElement('nav');
    root.className = 'iq-rail'; root.dataset.variant = 'rail'; root.setAttribute('aria-label', s.name || 'Shortcuts');
    root.innerHTML = `<ul class="iqr-list">${list.map((b, i) => `<li><button type="button" class="iqr-btn" data-i="${i}" data-iq-control aria-label="${esc(b.label)}" title="${esc(b.label)}">${b.icon === 'dots' ? '<span class="iqr-dots" aria-hidden="true"><span></span><span></span></span>'
      : `<i class="bi bi-${typeof b.icon === 'string' && /^bi:[a-z0-9-]{1,40}$/.test(b.icon) ? b.icon.slice(3) : 'circle'}" aria-hidden="true"></i>`}</button></li>`).join('')}</ul>`;
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('.iqr-btn'); if (!btn) return; e.stopPropagation();
      const b = list[Number(btn.dataset.i)]; if (!b) return;
      const action = typeof b.popup === 'string' && b.popup ? { type: 'popup', popup: b.popup } : typeof b.page === 'string' && b.page ? { type: 'navigate', page: b.page } : null;
      if (action) root.dispatchEvent(new CustomEvent('maison:action', { bubbles: true, detail: { action, meta: { source: 'rail' } } }));
    });
    root.action = { getState: () => ({}), setState() {} };
    return root;
  }


  /* ================================================================ TABS (variant 'tabs'): pages shown as pill tabs — e.g. a section's Overview ·
     Cameras · Notifications, each its own page; config.buttons: [{ id, label, page, count | badgeCount: [entities on] }], config.current: the
     id of the tab of THIS page (lit). QUICK (variant 'quick'): a row of square buttons, each an icon over its label — a page, a popup, or
     lights / switches to toggle together (config.buttons: [{ id, label, icon, color, page | popup | entities }]) */
  function createTabs(config) {
    const s = { ...(config || {}) };
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const list = (Array.isArray(s.buttons) ? s.buttons : []).filter((b) => b && typeof b.label === 'string').slice(0, 8);
    const root = document.createElement('nav');
    root.className = 'iq-ptabs'; root.dataset.variant = 'tabs'; root.setAttribute('aria-label', s.name || 'Sections');
    root.innerHTML = list.map((b, i) => `<button type="button" class="iq-ptab${b.id === s.current ? ' is-active' : ''}" data-i="${i}" data-iq-control${b.id === s.current ? ' aria-current="page"' : ''}>${esc(b.label)}<span class="iq-ptab__n" hidden></span></button>`).join('');
    const HA = global.IniqHA, counts = list.map((b) => (Number.isInteger(b.count) ? b.count : 0));
    const paint = () => root.querySelectorAll('.iq-ptab').forEach((el, i) => { const n = counts[i], c = el.querySelector('.iq-ptab__n'); c.hidden = !n; c.textContent = n ? String(n) : ''; });
    list.forEach((b, i) => {
      const ids = (Array.isArray(b.badgeCount) ? b.badgeCount : []).filter((id) => typeof id === 'string' && /^[a-z_]+\.[a-z0-9_]+$/.test(id)).slice(0, 24);
      if (!ids.length || !HA || !HA.enabled || !HA.enabled() || !HA.subscribe) return;
      const on = new Map(); let seen = false;
      ids.forEach((id) => HA.subscribe(id, (e) => { if (!root.isConnected && seen) return; seen = true; on.set(id, !!e && ['on', 'open', 'unlocked', 'triggered', 'problem'].includes(String(e.state))); counts[i] = [...on.values()].filter(Boolean).length; paint(); }));
    });
    paint();
    root.addEventListener('click', (e) => { const el = e.target.closest('.iq-ptab'); if (!el) return; e.stopPropagation(); const b = list[Number(el.dataset.i)]; if (!b || b.id === s.current) return;
      const action = typeof b.popup === 'string' && b.popup ? { type: 'popup', popup: b.popup } : typeof b.page === 'string' && b.page ? { type: 'navigate', page: b.page } : null;
      if (action) root.dispatchEvent(new CustomEvent('maison:action', { bubbles: true, detail: { action, meta: { source: 'tabs' } } })); });
    root.action = { getState: () => ({}), setState() {} };
    return root;
  }
  function createQuick(config) {
    const s = { ...(config || {}) };
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const list = (Array.isArray(s.buttons) ? s.buttons : []).filter((b) => b && typeof b.label === 'string').slice(0, 6);
    const root = document.createElement('section');
    root.className = 'iq-quick'; root.dataset.variant = 'quick';
    root.innerHTML = `${s.name ? `<h3 class="iq-quick__h">${esc(s.name)}</h3>` : ''}<div class="iq-quick__row" style="--n:${Math.max(1, list.length)}">${list.map((b, i) => `<button type="button" class="iq-quick__btn" data-i="${i}" data-iq-control style="--ac:${/^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color : '#2fc0ff'}"><i class="bi bi-${typeof b.icon === 'string' && /^bi:[a-z0-9-]{1,40}$/.test(b.icon) ? b.icon.slice(3) : 'circle'}" aria-hidden="true"></i>${esc(b.label)}</button>`).join('')}</div>`;
    root.addEventListener('click', (e) => {
      const el = e.target.closest('.iq-quick__btn'); if (!el) return; e.stopPropagation(); const b = list[Number(el.dataset.i)]; if (!b) return;
      const ids = (Array.isArray(b.entities) ? b.entities : []).filter((id) => typeof id === 'string' && /^(light|switch|input_boolean|fan)\.[a-z0-9_]+$/.test(id));
      const HA = global.IniqHA;
      if (ids.length) { if (!HA || !HA.enabled || !HA.enabled() || !HA.call) return;
        const anyOn = ids.some((id) => { const x = HA.get && HA.get(id); return x && x.state === 'on'; });
        ids.forEach((id) => HA.call(id, anyOn ? 'turn_off' : 'turn_on')); el.classList.add('is-done'); setTimeout(() => el.classList.remove('is-done'), 900); return; }
      const action = typeof b.popup === 'string' && b.popup ? { type: 'popup', popup: b.popup } : typeof b.page === 'string' && b.page ? { type: 'navigate', page: b.page } : null;
      if (action) root.dispatchEvent(new CustomEvent('maison:action', { bubbles: true, detail: { action, meta: { source: 'quick' } } }));
    });
    root.action = { getState: () => ({}), setState() {} };
    return root;
  }

  function create(config) {
    if (config && config.variant === 'tabs') return createTabs(config);
    if (config && config.variant === 'quick') return createQuick(config);
    if (config && config.variant === 'rail') return createRail(config);
    if (config && config.variant === 'scenes') return createScenes(config);
    let s = { status: 'ready', available: true, requiresConfirmation: false, confirmTimeout: 4000, resetAfter: 2500, runningTimeout: 15000, ...(config || {}) };
    let confirming = false, tConfirm = null, tReset = null, tRun = null;

    const root = document.createElement('article');
    root.className = 'aw';
    if (s.id) root.dataset.actionId = s.id;
    const sid = `aw-${Math.random().toString(36).slice(2, 8)}`;
    root.innerHTML = `
      <button type="button" class="aw__trigger" aria-describedby="${sid}">
        <span class="aw__glyph"><span class="aw__ring"></span><span class="aw__icon"></span><span class="aw__mark"></span></span>
        <span class="aw__id"><span class="aw__name"></span><span class="aw__sub"></span></span>
        <span class="aw__status" id="${sid}" aria-live="polite"><i class="aw__dot" aria-hidden="true"></i><span class="aw__status-t"></span></span>
        <span class="aw__go" aria-hidden="true"></span>
      </button>
      <button type="button" class="aw__cancel" aria-label="Cancel">${S('<path d="M7 7l10 10M17 7 7 17"/>')}</button>`;
    const $ = (q) => root.querySelector(q);
    const trigger = $('.aw__trigger'), cancel = $('.aw__cancel');
    root.style.setProperty('--aw-confirm', `${s.confirmTimeout}ms`);

    const statusOf = () => (s.available === false ? 'unavailable' : STATUS.includes(s.status) ? s.status : 'unavailable');
    const clearTimers = () => { clearTimeout(tConfirm); clearTimeout(tReset); clearTimeout(tRun); };

    function disarm() { confirming = false; clearTimeout(tConfirm); render(); }
    function run(source) {
      disarm();
      setStatus('running');
      if (typeof s.onActivate === 'function') s.onActivate({ id: s.id, name: s.name }, { source });
    }
    /** A press: arm the confirmation first when required, otherwise run. */
    function press(source, opts = {}) {
      const st = statusOf();
      if (st === 'unavailable' || st === 'running') return false;
      if (s.requiresConfirmation && !confirming && !opts.skipConfirm) {
        confirming = true;
        render();
        clearTimeout(tConfirm);
        tConfirm = setTimeout(disarm, s.confirmTimeout);
        return 'confirm';
      }
      run(source);
      return true;
    }
    function setStatus(st) {
      s = { ...s, status: st };
      clearTimeout(tReset); clearTimeout(tRun);
      if ((st === 'done' || st === 'failed') && s.resetAfter) tReset = setTimeout(() => setStatus('ready'), s.resetAfter);
      if (st === 'running' && s.runningTimeout) tRun = setTimeout(() => setStatus('ready'), s.runningTimeout);
      render();
    }

    let lastKey = false;
    trigger.addEventListener('keydown', () => { lastKey = true; });
    trigger.addEventListener('click', () => { const src = lastKey ? 'keyboard' : 'user'; lastKey = false; press(src); });
    cancel.addEventListener('click', () => { disarm(); trigger.focus(); });
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && confirming) { e.preventDefault(); disarm(); trigger.focus(); } });

    function render() {
      const st = statusOf();
      const shown = confirming ? 'confirm' : st;
      root.dataset.status = shown;
      root.dataset.hasSub = s.subtitle ? 'true' : 'false';
      // LOOK: 'button' (default) · 'scene' — a scene card: a large round icon filled with its colour, the name and subtitle below
      root.dataset.look = s.look === 'scene' || s.look === 'pill' ? s.look : 'button';
      const col = SCENE_COLORS[s.iconColor] || (/^#[0-9a-f]{6}$/i.test(s.iconColor || '') ? [s.iconColor, s.iconColor] : SCENE_COLORS.orange);
      root.style.setProperty('--aw-c1', col[0]); root.style.setProperty('--aw-c2', col[1]);
      // an MDI icon (mdi:…) from the shared icon library; else one of the built-in icons
      const ico = $('.aw__icon');
      if (/^(?:mdi|bi):[a-z0-9-]+$/.test(String(s.icon || '')) && global.IniqIcons) { ico.innerHTML = ''; ico.dataset.mdi = s.icon; global.IniqIcons.fill(ico); }
      else { delete ico.dataset.mdi; ico.innerHTML = ICONS[s.icon] || (String(s.icon || '').trim().startsWith('<svg') ? s.icon : ICONS.generic); }
      $('.aw__mark').innerHTML = MARK[st] || '';
      $('.aw__name').textContent = s.name || 'Action';
      $('.aw__sub').textContent = s.subtitle || '';
      $('.aw__sub').hidden = !s.subtitle;
      $('.aw__status-t').textContent = TEXT[shown];
      $('.aw__status').hidden = !TEXT[shown];
      $('.aw__go').textContent = confirming ? 'Confirm' : 'Run';
      trigger.disabled = st === 'unavailable';
      trigger.setAttribute('aria-disabled', String(st === 'unavailable' || st === 'running'));
      trigger.setAttribute('aria-label', `${confirming ? 'Confirm: ' : ''}${s.name || 'Action'}${s.subtitle ? ', ' + s.subtitle : ''}`);
      cancel.hidden = !confirming;
    }

    render();
    root.action = {
      getState: () => ({ status: statusOf(), confirming }),
      /** External update (later: Home Assistant reports the outcome). Never calls onActivate. */
      setState(patch) {
        const { status, ...rest } = patch;
        s = { ...s, ...rest };
        if (status !== undefined) setStatus(status); else render();
      },
      /** Programmatic press (e.g. a voice shortcut). Respects confirmation unless { skipConfirm: true }. */
      activate: (opts = {}) => press('api', opts),
      destroy: clearTimers,
    };
    return root;
  }

  /** Smallest usable area: minW 2, minH 2 (one line: icon, name, status) everywhere. */
  function constraints(c) { return { minW: { desktop: 2, tablet: 2, mobile: 2 }, minH: c && c.look === 'pill' ? 1 : 2 }; }   // a pill is one row tall

  global.MaisonAction = { create, constraints, ICONS };
})(window);
