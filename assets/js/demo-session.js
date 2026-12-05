/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   THE HOSTED PUBLIC DEMO — the visitor's demo controls. Loaded ONLY when the server runs as the public demo (gate.php adds this file and
   <meta name="iniqdash-demo-session"> with the session's times); on every other installation it is never part of the page.

   - a small "DEMO · 48:32" control (bottom-left) → Time remaining · Extend by 60 minutes · Reset demo · Quick tour · Try Smart Discovery · Download INIQDASH · GitHub
   - the five-minute warning (once per end time) with Extend / Continue
   - the "Reset your demo?" confirmation
   - the "Your demo session has ended" screen (also when another request finds the demo ended) and the "replaced in another tab" notice

   TIME: every end time comes from the SERVER (the meta tag, api/demo.php and the X-IniqDash-Demo header of every API answer) together with
   the server's "now"; the countdown uses the difference, so a wrong clock on the visitor's device never shortens or lengthens it, and a
   refresh, another page or Widget Studio shows the same time. The server enforces the end on every request whatever this script shows.
   ========================================================================== */
(function () {
  'use strict';
  const meta = document.querySelector('meta[name="iniqdash-demo-session"]');
  if (!meta) return;
  let st;
  try { st = JSON.parse(meta.getAttribute('content') || ''); } catch (e) { return; }
  if (!st || !st.active) return;

  const listeners = {};                                     // the guided tour's events (see the end of this file) — declared first: a warning
                                                            // can be due the moment the page loads
  let offset = st.now * 1000 - Date.now();                 // server clock − this device's clock (ms)
  let ended = false, stale = false, busy = false;
  const nowS = () => (Date.now() + offset) / 1000;
  const left = () => Math.max(0, Math.floor(st.expires - nowS()));
  const csrf = () => (document.querySelector('meta[name="iniqdash-csrf"]') || {}).content || '';
  const WARNED = 'iniqdash.demo.warned';
  const warnedFor = () => { try { return Number(sessionStorage.getItem(WARNED)) || 0; } catch (e) { return 0; } };
  const setWarned = (v) => { try { sessionStorage.setItem(WARNED, String(v)); } catch (e) { /* unavailable */ } };

  /** 48:32 · 1:48:32 */
  const clock = (s) => {
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60, p = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${p(m)}:${p(x)}` : `${p(m)}:${p(x)}`;
  };
  const words = (s) => {
    const total = Math.max(1, Math.ceil(s / 60)), h = Math.floor(total / 60), m = total % 60;
    return h > 0 ? `${h} hour${h > 1 ? 's' : ''}${m ? ` ${m} minute${m > 1 ? 's' : ''}` : ''}` : `${Math.max(1, m)} minute${m > 1 ? 's' : ''}`;
  };
  /** "60 minutes" · "1 minute" · "2 hours" — whole durations (the configured warning and extension) */
  const span = (sec) => { const m = Math.max(1, Math.round(sec / 60)); return m % 60 === 0 && m >= 120 ? `${m / 60} hours` : `${m} minute${m === 1 ? '' : 's'}`; };
  const extLabel = `Extend by ${span(st.extend || 3600)}`;
  const maxWords = () => words(Math.max(0, st.maxEnd - st.created));

  const el = (tag, attrs = {}, kids = []) => {
    const n = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => {
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
    });
    (Array.isArray(kids) ? kids : [kids]).forEach((c) => c !== null && c !== undefined && n.append(c));
    return n;
  };

  /* ---------------------------------------------------------------- the control and its menu */
  const time = el('span', { class: 'iq-demo__time', 'data-k': 'demo-time' });
  const pill = el('button', { type: 'button', class: 'iq-demo__pill', 'data-k': 'demo-pill', 'aria-haspopup': 'true', 'aria-expanded': 'false' },
    [el('span', { class: 'iq-demo__dot', 'aria-hidden': 'true' }), el('span', { class: 'iq-demo__label', text: 'Demo' }), time]);
  const menuTime = el('strong', { 'data-k': 'demo-menu-time' });
  const extendBtn = el('button', { type: 'button', class: 'iq-demo__item iq-demo__item--primary', 'data-k': 'demo-extend', text: extLabel, onclick: () => extend() });
  const maxNote = el('p', { class: 'iq-demo__note', 'data-k': 'demo-max-note', hidden: true });
  const menu = el('div', { class: 'iq-demo__menu', 'data-k': 'demo-menu', role: 'dialog', 'aria-label': 'Online demo', hidden: true }, [
    el('p', { class: 'iq-demo__head' }, [el('span', { text: 'Time remaining' }), menuTime]),
    el('p', { class: 'iq-demo__note', text: 'This is your own demo with a simulated home: nothing here controls real devices. Your changes are kept until the demo ends.' }),
    extendBtn, maxNote,
    el('button', { type: 'button', class: 'iq-demo__item', 'data-k': 'demo-reset', text: 'Reset demo…', onclick: () => { closeMenu(); confirmReset(); } }),
    el('button', { type: 'button', class: 'iq-demo__item', 'data-k': 'demo-tour', text: 'Quick tour', hidden: true, onclick: () => { closeMenu(); emit('tour'); } }),
    // SMART DISCOVERY on the simulated home: simulate new devices, renames, moves, removals — then review and apply them
    el('button', { type: 'button', class: 'iq-demo__item', 'data-k': 'demo-discover', text: 'Try Smart Discovery', onclick: () => { closeMenu(); if (window.IniqDiscoveryUI) window.IniqDiscoveryUI.open(); } }),
    el('hr', { class: 'iq-demo__sep' }),
    el('a', { class: 'iq-demo__item', 'data-k': 'demo-download', href: st.urls.download, target: '_blank', rel: 'noopener', text: 'Download INIQDASH' }),
    el('a', { class: 'iq-demo__item', 'data-k': 'demo-github', href: st.urls.github, target: '_blank', rel: 'noopener', text: 'INIQDASH on GitHub' }),
  ]);
  const root = el('div', { class: 'iq-demo', 'data-k': 'demo-controls' }, [menu, pill]);
  const toast = el('p', { class: 'iq-demo__toast', 'data-k': 'demo-toast', role: 'status', 'aria-live': 'polite', hidden: true });

  const openMenu = () => { menu.hidden = false; pill.setAttribute('aria-expanded', 'true'); render(); };
  const closeMenu = () => { menu.hidden = true; pill.setAttribute('aria-expanded', 'false'); };
  pill.addEventListener('click', () => (menu.hidden ? openMenu() : closeMenu()));
  document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !root.contains(e.target)) closeMenu(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { closeMenu(); pill.focus(); } });

  let toastTimer = 0;
  const say = (text, ms = 4500) => {
    toast.textContent = text; toast.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.hidden = true; }, ms);
  };

  /* ---------------------------------------------------------------- dialogs (the editor's own look: its colour tokens) */
  function dialog(k, title, body, buttons) {
    const d = el('dialog', { class: 'iq-demo__dlg', 'data-k': k, 'aria-labelledby': `${k}-title` }, [
      el('h2', { id: `${k}-title`, text: title }), ...body,
      el('div', { class: 'iq-demo__actions' }, buttons),
    ]);
    d.addEventListener('close', () => d.remove());
    d.addEventListener('cancel', (e) => { if (d.dataset.locked) e.preventDefault(); });
    document.body.append(d);
    try { d.showModal(); } catch (e) { d.setAttribute('open', ''); }
    return d;
  }

  let warning = null;
  function warn() {
    setWarned(st.expires);
    if (warning || ended) return;
    emit('warning');                                   // the warning comes first: a running guided tour closes (assets/js/demo-tour.js)
    const remain = el('strong', { 'data-k': 'demo-warn-time' });
    const tick = () => { remain.textContent = clock(left()); };
    tick();
    const t = setInterval(tick, 1000);
    const canExt = st.canExtend;
    warning = dialog('demo-warning', 'Your demo session is about to expire', [
      el('p', {}, [document.createTextNode(`You have less than ${span(st.warning)} remaining (`), remain, document.createTextNode(').')]),
      el('p', { text: 'Your dashboards, custom widgets and other changes will be deleted when your session expires.' }),
      canExt ? el('p', { text: 'Need more time? Extend your session and continue experimenting without losing your work.' })
        : el('p', { 'data-k': 'demo-warn-max', text: `Your demo has reached its maximum time of ${maxWords()} and cannot be extended further. You can download INIQDASH to keep building your own dashboard.` }),
    ], [
      canExt ? el('button', { type: 'button', class: 'iq-demo__btn iq-demo__btn--primary', 'data-k': 'demo-warn-extend', text: extLabel, onclick: async (e) => { e.target.disabled = true; if (await extend()) warning.close(); else e.target.disabled = false; } })
        : el('a', { class: 'iq-demo__btn iq-demo__btn--primary', href: st.urls.download, target: '_blank', rel: 'noopener', text: 'Download INIQDASH' }),
      el('button', { type: 'button', class: 'iq-demo__btn', 'data-k': 'demo-warn-continue', text: 'Continue', onclick: () => warning.close() }),
    ]);
    warning.addEventListener('close', () => { clearInterval(t); warning = null; });
  }

  function confirmReset() {
    const d = dialog('demo-reset-dlg', 'Reset your demo?', [
      el('p', { text: 'All changes you have made to this demo will be permanently deleted. Your dashboard will return to its original configuration.' }),
    ], [
      el('button', { type: 'button', class: 'iq-demo__btn', 'data-k': 'demo-reset-cancel', text: 'Cancel', onclick: () => d.close() }),
      el('button', { type: 'button', class: 'iq-demo__btn iq-demo__btn--danger', 'data-k': 'demo-reset-confirm', text: 'Reset demo', onclick: async (e) => {
        e.target.disabled = true; d.dataset.locked = '1';
        const r = await post({ action: 'reset' });
        if (r && r.ok) { clearLocal(); location.replace('./'); return; }
        d.dataset.locked = ''; e.target.disabled = false;
        say(r && r.error === 'limited' ? 'Too many demos were started from your network. Please try again a little later.'
          : r && r.error === 'busy' ? 'The demo is busy right now. Please try again in a few minutes.' : 'The demo could not be reset. Please try again.');
        d.close();
      } }),
    ]);
  }

  /** this browser's copies of the demo (inbox, editor drafts and preferences): a reset starts from the original everywhere */
  function clearLocal() {
    try { Object.keys(localStorage).filter((k) => k.startsWith('iniqdash.') || k.startsWith('maison.')).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* unavailable */ }
    try { sessionStorage.clear(); } catch (e) { /* unavailable */ }
  }

  /* ---------------------------------------------------------------- the end */
  function endScreen(kind) {
    if (ended) return;
    ended = true;
    emit('ended');
    clearInterval(ticker); clearInterval(syncer);
    document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch (e) { /* closed */ } });
    const isStale = kind === 'stale';
    const box = el('div', { class: 'iq-demo__end', 'data-k': isStale ? 'demo-stale' : 'demo-ended', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'iq-demo-end-title' }, [
      el('div', { class: 'iq-demo__endcard' }, [
        el('p', { class: 'iq-demo__eyebrow', text: 'INIQDASH · ONLINE DEMO' }),
        el('h2', { id: 'iq-demo-end-title', text: isStale ? 'This page belongs to an earlier demo' : 'Your INIQDASH demo session has ended' }),
        ...(isStale ? [el('p', { text: 'Your demo was reset or started again in another tab or window. This page can no longer save anything.' })]
          : [el('p', { class: 'iq-demo__lead', text: 'Thank you for exploring INIQDASH.' }),
            el('p', { text: 'Your temporary demo and any changes you made have been removed for privacy and security. You can start a new demo, or download INIQDASH and install your own permanent dashboard.' })]),
        el('p', { class: 'iq-demo__actions' }, [
          el('a', { class: 'iq-demo__btn iq-demo__btn--primary', 'data-k': 'demo-start', href: isStale ? './' : './?start=1', text: isStale ? 'Open my current demo' : 'Start a new demo' }),
          el('a', { class: 'iq-demo__btn', href: st.urls.download, target: '_blank', rel: 'noopener', text: 'Download INIQDASH' }),
          el('a', { class: 'iq-demo__btn', href: st.urls.github, target: '_blank', rel: 'noopener', text: 'Visit GitHub' }),
        ]),
      ]),
    ]);
    document.body.append(box);
    root.remove();
    box.querySelector('a').focus();
  }

  /* ---------------------------------------------------------------- talking to the server */
  /** a server answer about this demo: "active <expires> <now> <maxEnd>" | ended | stale | quota | busy */
  function header(v) {
    if (!v || ended) return;
    const [kind, e, n, m] = String(v).split(' ');
    if (kind === 'active' && Number(e) > 0) {
      offset = Number(n) * 1000 - Date.now();
      const extended = Number(e) > st.expires;
      st.expires = Number(e); st.maxEnd = Number(m) || st.maxEnd; st.canExtend = st.expires < st.maxEnd;
      if (extended && warning && left() > st.warning) warning.close();
      render();
    } else if (kind === 'ended') endScreen('ended');
    else if (kind === 'stale') endScreen('stale');
    else if (kind === 'quota') say('Your demo has reached its storage limit. Delete something (a dashboard, an image) or reset the demo to continue.', 8000);
    else if (kind === 'busy' && !busy) { busy = true; say('Slow down a little — the demo allows a limited number of requests per minute.', 6000); setTimeout(() => { busy = false; }, 10000); }
  }
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async function (...args) {
    const r = await nativeFetch(...args);
    try { header(r.headers.get('X-IniqDash-Demo')); } catch (e) { /* not ours */ }
    return r;
  };

  async function post(body) {
    try {
      const r = await fetch('api/demo.php', { method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf() }, body: JSON.stringify(body) });
      return await r.json().catch(() => null);
    } catch (e) { return null; }
  }
  function apply(d) {
    if (!d || !d.expires) return;
    offset = d.now * 1000 - Date.now();
    Object.assign(st, { expires: d.expires, maxEnd: d.maxEnd, canExtend: d.canExtend, created: d.created || st.created });
    render();
  }
  async function extend() {
    const r = await post({ action: 'extend' });
    if (r && r.ok) {
      apply(r.demo);
      say(`Demo extended — ${clock(left())} remaining. Your work is unchanged.`);
      return true;
    }
    if (r && r.demo) apply(r.demo);
    say(r && r.error === 'max_reached' ? `Your demo has reached its maximum time of ${maxWords()}.` : 'The demo could not be extended. Please try again.', 6000);
    return false;
  }
  async function sync() {
    try {
      const r = await fetch('api/demo.php', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } });
      if (r.ok) apply((await r.json()).demo);
    } catch (e) { /* offline: the next tick tries again */ }
  }

  /* ---------------------------------------------------------------- every second */
  function render() {
    const s = left();
    time.textContent = clock(s);
    menuTime.textContent = clock(s);
    pill.setAttribute('aria-label', `Online demo: ${words(s)} remaining. Demo options`);
    pill.classList.toggle('is-low', s <= st.warning);
    extendBtn.disabled = !st.canExtend;
    maxNote.hidden = st.canExtend;
    maxNote.textContent = `This demo has reached its maximum time of ${maxWords()}.`;
  }
  let checking = false;
  async function tick() {
    if (ended) return;
    render();
    const s = left();
    if (s <= 0) {
      if (checking) return;
      checking = true;
      await sync();                                          // extended in another tab? the server decides
      checking = false;
      // the server's answer ends it (X-IniqDash-Demo: ended); this device's clock (whole server seconds) may run up to ~2 s ahead, so it
      // ends the demo on its own only when the server could not be asked and the end is clearly past — never while the server still has it
      if (!ended && nowS() >= st.expires + 2) endScreen('ended');
      return;
    }
    if (s <= st.warning && warnedFor() !== st.expires) warn();
  }
  const ticker = setInterval(tick, 1000);
  const syncer = setInterval(sync, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });

  /* the control stays visible above the application's full-screen dialogs (Widget Studio, Theme Studio, configuration): it lives in the
     browser's TOP LAYER (a manual popover) and is brought forward whenever one of those dialogs opens — never above the demo's own dialogs */
  const topLayer = typeof root.showPopover === 'function';
  // (while a MODAL dialog is open the browser makes everything outside it inert: the control is then shown — the time stays visible —
  // and becomes clickable again when the dialog closes; the demo's own warning, a newer modal, always opens above it)
  const raise = () => { if (!topLayer || ended || !root.isConnected) return; try { root.hidePopover(); root.showPopover(); root.dataset.raised = String(performance.now()); } catch (e) { /* not shown */ } };
  const mount = () => {
    document.body.append(root, toast);
    if (topLayer) { root.setAttribute('popover', 'manual'); raise(); }
    new MutationObserver((list) => {
      if (list.some((m) => m.target.tagName === 'DIALOG' && m.target.open && !m.target.classList.contains('iq-demo__dlg'))) raise();
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
    tick();
  };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);

  /* ---------------------------------------------------------------- for the guided tour (assets/js/demo-tour.js) — read-only status and events */
  function emit(kind) { (listeners[kind] || []).forEach((fn) => { try { fn(); } catch (e) { /* a listener's problem stays its own */ } }); }
  window.IniqDemoSession = Object.freeze({
    /** the session as the server counts it: times in seconds; left = seconds remaining now */
    status: () => ({ created: st.created, expires: st.expires, maxEnd: st.maxEnd, canExtend: st.canExtend, warning: st.warning, extend: st.extend, initial: st.initial || 3600,
      left: left(), ended, warningOpen: !!warning, urls: { ...st.urls } }),
    /** 'warning' (just before the five-minute warning opens) · 'ended' · 'tour' (the menu's Quick tour) */
    on: (kind, fn) => { (listeners[kind] = listeners[kind] || []).push(fn); if (kind === 'tour') document.querySelector('[data-k=demo-tour]').hidden = false; },
    span,
  });
}());
