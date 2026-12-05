/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   THE HOSTED PUBLIC DEMO — the GUIDED TOUR (spotlight onboarding). Loaded ONLY on the public demo (gate.php, next to demo-session.js);
   a normal installation never has it.

   - A welcome card once per NEW demo (remembered in this browser per demo: a refresh, another page or an extension never shows it again;
     Reset starts a new demo, so it is welcomed again). "Quick tour" in the demo menu restarts the tour at any time.
   - Twelve steps on the IniqDash demo, each pointing at a REAL control of the application (the navigation, the room spotlight, a device ring,
     a room card, the Showcase's animated widgets, Edit dashboard, Add, Edit configuration, Widget Studio, More → Dashboards (generate from
     Home Assistant), More → Discover new devices, the timer): the surroundings darken, the control stays clear (a spotlight), a compact card
     sits next to it with Back / Next / Skip tour and "Step n of 12".
   - The tour USES the application as a visitor would — its own page switch (editor.go), edit mode (setEditing), selection (select), the
     real More menu and the real "Edit dashboard" control — and NEVER changes the dashboard: nothing is added, moved, configured or saved.
     When it ends, the application is put back as it was (page, edit mode, selection, menus).
   - Missing element (a customised dashboard, an unusual screen): the step explains itself without a spotlight; nothing breaks.
   - The demo's five-minute warning and its end always come first: the tour closes for them.
   - Keyboard: Tab stays in the card, ← / → go back / next, Escape leaves the tour. Reduced motion: no animation.
   ========================================================================== */
(function () {
  'use strict';
  const S = window.IniqDemoSession;
  if (!S || !document.querySelector('meta[name="iniqdash-demo-session"]')) return;

  const KEY = 'iniqdash.demo.welcomed';                 // per demo: the demo's creation time
  const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const ed = () => window.editor;
  const vis = (el) => { if (!el || !el.isConnected) return false; const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden'; };
  /** the first match that is visible (a selector, or a function returning an element) — waited for up to `ms` */
  async function find(q, ms = 4000) {
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      const list = typeof q === 'function' ? [q()].flat() : [...document.querySelectorAll(q)];
      const hit = list.find(vis);
      if (hit) return hit;
      await sleep(120);
    }
    return null;
  }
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

  /* ---------------------------------------------------------------- the application, through its own controls */
  const model = () => (ed() && ed().getModel ? ed().getModel() : null);
  const page = () => { try { return ed().navigation().current; } catch (e) { return null; } };
  /** a placed widget on a page: the first whose type matches (and whose entity, when asked) — its element on screen */
  function widget(pageId, test) {
    const m = model();
    const p = m && m.pages.find((x) => x.id === pageId);
    const it = p && p.items.find((i) => test(i));
    return it ? document.querySelector(`[data-grid-id="${CSS.escape(it.id)}"]`) : null;
  }
  const lightTile = () => widget('home', (i) => i.type === 'devicetile' && /^light\./.test((i.config && i.config.entity) || '') && !i.parent)
    || widget('home', (i) => i.type === 'devicetile' && /^light\./.test((i.config && i.config.entity) || ''))
    || widget('home', (i) => i.type === 'light') || widget('lights', (i) => i.type === 'light');
  const lightId = () => { const e = lightTile(); return e ? e.dataset.gridId : null; };
  async function go(pageId) {
    if (!ed() || !ed().go) return;
    if (page() !== pageId) { ed().go(pageId); await sleep(reduced() ? 150 : 450); }
  }
  async function editing(on) {
    if (!ed() || !ed().setEditing) return;
    const now = document.querySelector('.ed--editing') !== null;
    if (now !== on) { ed().setEditing(on); await sleep(reduced() ? 250 : 700); }
  }
  function moreMenu(open) {
    const btn = document.querySelector('[data-k=more]');
    if (!btn) return;
    if ((btn.getAttribute('aria-expanded') === 'true') !== open) btn.click();
  }
  let revealTimer = 0;
  function keepEditControl(on) {
    clearInterval(revealTimer);
    const a = ed() && ed().editAccess && ed().editAccess();
    if (!a) return;
    if (on) { a.reveal(); revealTimer = setInterval(() => a.reveal(), 400); } else a.hide(true);
  }
  const deselect = () => { try { if (ed() && ed().select) ed().select(null); } catch (e) { /* no selection */ } };

  /* ---------------------------------------------------------------- the steps */
  const st = () => S.status();
  const STEPS = [
    { k: 'navigation', title: 'Navigate your home',
      text: 'Home, Lights, Climate, Rooms, Meters, Security — and the Showcase of animated widgets. On a phone this bar sits at the bottom of the screen.',
      async enter() { await editing(false); await go('home'); }, target: () => find('nav.mnav') },
    { k: 'spotlight', title: 'Room spotlight',
      text: 'Pick a room, slide its brightness, start a scene — or flip to the coming events. Everything here reacts to the (simulated) home in real time.',
      async enter() { await editing(false); await go('home'); }, target: () => find('[data-grid-id="home-hero"]') },
    { k: 'widgets', title: 'Interactive widgets',
      text: 'Tap a ring to switch a device — its ring fills with the time it has been on. Lights, climate, fans and media all respond just as they would with Home Assistant.',
      async enter() { await editing(false); await go('home'); }, target: () => find('[data-grid-id="home-dev-1"]') },
    { k: 'rooms', title: 'Room cards',
      text: 'Every room has a photo card. Open one to get its popup: the room\'s lights, climate, media, security, switches and sensors in tabs.',
      async enter() { await editing(false); await go('rooms'); }, target: () => find(() => widget('rooms', (i) => i.type === 'roomtile')) },
    { k: 'showcase', title: 'Animated widgets',
      text: 'Seven appliance widgets made in Widget Studio, each driven live by its appliance: the washer\'s drum spins faster as it spins, the robot heads home, the fan speeds up, the coffee brews. Connect one to your own device in a click.',
      async enter() { await editing(false); await go('showcase'); }, target: () => find(() => widget('showcase', (i) => i.type === 'studio')) },
    { k: 'edit', title: 'Edit dashboard',
      text: 'This opens the editor. It appears when you rest the pointer in the top-right corner for two seconds (press and hold on a touch screen). Move, resize, add, remove and configure widgets — no YAML.',
      async enter() { await editing(false); await go('home'); keepEditControl(true); await sleep(250); }, leave() { keepEditControl(false); },
      target: () => find('[data-k=edit-dashboard]') },
    { k: 'add', title: 'Add widgets',
      text: 'The editor is open. Add opens the library: every widget once, in the design you choose — Standard, Simplicity or IniqDash — with its own variants and options.',
      async enter() { deselect(); await editing(true); }, target: () => find('[data-k=add]') },
    { k: 'customize', title: 'Customize any widget',
      text: 'Select a widget to see its tools. Edit configuration opens its settings — entities, appearance, design, layout and size — with a live preview. (The tour only shows the way: nothing is changed.)',
      async enter() { await editing(true); const id = (lightTile() || {}).dataset ? lightTile().dataset.gridId : 'home-dev-1'; if (ed().select) { ed().select(id, true); await sleep(500); } },
      leave() { deselect(); }, target: () => find('[data-k=edit-config]') },
    { k: 'studio', title: 'Widget Studio',
      text: 'Design your own widgets visually — pictures, animations, values, gauges and buttons, with rules that react to your devices. The Showcase widgets are in it, ready to open and change.',
      async enter() { deselect(); await editing(true); }, target: () => find('[data-k=studio]') },
    { k: 'generate', title: 'Your dashboard, generated',
      text: 'More → Dashboards → Generate from Home Assistant: INIQDASH reads your areas and devices and builds this design with your own rooms, lights, climate, meters and security. Every widget stays editable.',
      async enter() { deselect(); await editing(true); moreMenu(true); await sleep(250); }, leave() { moreMenu(false); }, target: () => find('[data-k=dashboards]') },
    { k: 'discovery', title: 'Smart Discovery',
      text: 'More → Discover new devices: when you add a device, a sensor or a room in Home Assistant, INIQDASH finds it, recommends the right widget and where it goes, and adds only what you approve — your design stays as it is. In this demo, “Simulate new devices” shows how it works.',
      async enter() { deselect(); await editing(true); moreMenu(true); await sleep(250); }, leave() { moreMenu(false); }, target: () => find('[data-k=discover]') },
    { k: 'timer', title: 'Your demo session',
      text: () => { const s = st(); return `Your personal demo lasts ${S.span(s.initial)}. Click this timer to extend it by ${S.span(s.extend)} without losing your work (up to ${S.span(s.maxEnd - s.created)} in total), to reset it, or to take this tour again. A reminder appears ${S.span(s.warning)} before it ends.`; },
      async enter() { await editing(false); await go('home'); }, target: () => find('[data-k=demo-pill]') },
  ];

  /* ---------------------------------------------------------------- the overlay (one top-layer element: above the application and the demo timer) */
  const spot = el('div', { class: 'iq-tour__spot', 'aria-hidden': 'true' });
  const catcher = el('div', { class: 'iq-tour__catch', 'aria-hidden': 'true' });
  const card = el('div', { class: 'iq-tour__card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'iq-tour-title', 'aria-describedby': 'iq-tour-text', 'data-k': 'tour-card' });
  const arrow = el('span', { class: 'iq-tour__arrow', 'aria-hidden': 'true' });
  const root = el('div', { class: 'iq-tour', 'data-k': 'tour', hidden: true }, [catcher, spot, card]);
  const live = el('p', { class: 'iq-tour__sr', role: 'status', 'aria-live': 'polite' });
  let active = false, index = -1, before = null, target = null, token = 0, lastFocus = null;

  function show() {
    // opening: the card and the spotlight appear in place at once (no slide from a default position); only steps animate afterwards
    root.classList.add('is-opening');
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('is-opening')));
    root.hidden = false;
    if (!root.isConnected) document.body.append(root, live);
    if (typeof root.showPopover === 'function') { try { root.setAttribute('popover', 'manual'); root.hidePopover(); root.showPopover(); } catch (e) { /* shown */ } }
    root.classList.toggle('is-still', reduced());
  }
  function hideOverlay() {
    if (typeof root.hidePopover === 'function') { try { root.hidePopover(); } catch (e) { /* hidden */ } }
    root.hidden = true;
  }
  const btn = (text, k, cls, onclick) => el('button', { type: 'button', class: `iq-tour__btn ${cls || ''}`, 'data-k': k, text, onclick });

  /** the card's content; centred (no target) or placed next to the target */
  function fill({ title, text, step, buttons, wide }) {
    card.replaceChildren(
      ...(step ? [el('p', { class: 'iq-tour__step', 'data-k': 'tour-step', text: `Step ${step} of ${STEPS.length}` }),
        el('div', { class: 'iq-tour__bar', 'aria-hidden': 'true' }, el('span', { style: `width:${Math.round((step / STEPS.length) * 100)}%` }))] : []),
      el('h2', { id: 'iq-tour-title', text: title }),
      ...[text].flat().map((t, i) => el('p', { id: i ? null : 'iq-tour-text', class: 'iq-tour__text', text: t })),
      el('div', { class: 'iq-tour__actions' }, buttons), arrow,
    );
    card.classList.toggle('is-wide', !!wide);
    live.textContent = `${step ? `Step ${step} of ${STEPS.length}. ` : ''}${title}`;
  }

  /** place the spotlight on the target and the card beside it — on the side with room, always inside the window */
  function place() {
    const vw = window.innerWidth, vh = window.innerHeight, M = 12, G = 14;
    if (!target || !vis(target)) {
      root.classList.add('is-centred'); root.classList.remove('has-target');
      card.style.left = `${Math.max(M, (vw - card.offsetWidth) / 2)}px`; card.style.top = `${Math.max(M, (vh - card.offsetHeight) / 2)}px`;
      arrow.hidden = true;
      return;
    }
    root.classList.remove('is-centred'); root.classList.add('has-target');
    const r = target.getBoundingClientRect(), P = 6;
    const sx = Math.max(4, r.left - P), sy = Math.max(4, r.top - P), sw = Math.min(vw - 8, r.right + P) - sx, sh = Math.min(vh - 8, r.bottom + P) - sy;
    Object.assign(spot.style, { left: `${sx}px`, top: `${sy}px`, width: `${sw}px`, height: `${sh}px`,
      borderRadius: `${Math.min(22, parseFloat(getComputedStyle(target).borderTopLeftRadius) + P || 14)}px` });
    const cw = card.offsetWidth, ch = card.offsetHeight;
    const room = { bottom: vh - (sy + sh) - G - M, top: sy - G - M, right: vw - (sx + sw) - G - M, left: sx - G - M };
    const narrow = vw <= 640;
    const order = narrow ? ['bottom', 'top', 'right', 'left'] : ['right', 'bottom', 'left', 'top'];
    let side = order.find((s) => ((s === 'bottom' || s === 'top') ? room[s] >= ch : room[s] >= cw));
    if (!side) side = Object.entries(room).sort((a, b) => b[1] - a[1])[0][0];
    const cx = sx + sw / 2, cy = sy + sh / 2;
    let x, y;
    if (side === 'bottom') { x = cx - cw / 2; y = sy + sh + G; }
    else if (side === 'top') { x = cx - cw / 2; y = sy - G - ch; }
    else if (side === 'right') { x = sx + sw + G; y = cy - ch / 2; }
    else { x = sx - G - cw; y = cy - ch / 2; }
    x = Math.min(Math.max(M, x), vw - cw - M);
    y = Math.min(Math.max(M, y), vh - ch - M);
    card.style.left = `${Math.round(x)}px`; card.style.top = `${Math.round(y)}px`;
    // the arrow points at the target's centre along the card's edge (hidden when the card had to overlap the target)
    const overlaps = !(x + cw <= sx || x >= sx + sw || y + ch <= sy || y >= sy + sh);
    arrow.hidden = overlaps;
    arrow.className = `iq-tour__arrow iq-tour__arrow--${side}`;
    if (side === 'bottom' || side === 'top') arrow.style.left = `${Math.min(cw - 22, Math.max(14, cx - x - 7))}px`, arrow.style.top = '';
    else arrow.style.top = `${Math.min(ch - 22, Math.max(14, cy - y - 7))}px`, arrow.style.left = '';
  }

  /* ---------------------------------------------------------------- the flow */
  async function welcome() {
    if (!ready()) return;
    begin();
    index = -1; target = null;
    fill({ title: 'Welcome to INIQDASH', wide: true,
      text: ['Explore your own interactive smart home, customize dashboards and create your own widgets.',
        'This is your personal demo environment. Everything you change is isolated from other visitors. No installation or Home Assistant connection is required.'],
      buttons: [btn('Explore on my own', 'tour-skip', '', () => end()), btn('Take a quick tour', 'tour-start', 'iq-tour__btn--primary', () => step(0))] });
    root.dataset.step = 'welcome';
    place(); focusCard('[data-k=tour-start]');
  }
  async function step(i) {
    if (!active) begin();
    const my = ++token;
    if (index >= 0 && STEPS[index] && STEPS[index].leave) STEPS[index].leave();
    index = i;
    const s = STEPS[i];
    root.dataset.step = s.k;
    root.classList.add('is-moving');
    try { await s.enter(); } catch (e) { /* the application could not do it: the step still explains itself */ }
    if (my !== token || !active) return;
    target = await s.target();
    if (my !== token || !active) return;
    if (target) {
      try { target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); } catch (e) { /* not scrollable */ }
      await sleep(reduced() ? 60 : 380);
      if (my !== token || !active) return;
    }
    const last = i === STEPS.length - 1;
    fill({ title: s.title, text: typeof s.text === 'function' ? s.text() : s.text, step: i + 1,
      buttons: [btn('Skip tour', 'tour-skip', 'iq-tour__btn--ghost', () => end()), ...(i > 0 ? [btn('Back', 'tour-back', '', () => step(i - 1))] : []),
        btn(last ? 'Finish' : 'Next', 'tour-next', 'iq-tour__btn--primary', () => (last ? finish() : step(i + 1)))] });
    root.classList.remove('is-moving');
    place();
    focusCard('[data-k=tour-next]');
  }
  async function finish() {
    const my = ++token;
    if (index >= 0 && STEPS[index].leave) STEPS[index].leave();
    index = STEPS.length; target = null;
    await restore(false);
    if (my !== token || !active) return;
    root.dataset.step = 'finish';
    fill({ title: 'You\'re ready to explore INIQDASH!', wide: true,
      text: ['Experiment freely. Move widgets, change themes, create custom designs and make this dashboard your own.',
        'If you like INIQDASH, you can download it for free and connect it to your own Home Assistant installation.'],
      buttons: [el('a', { class: 'iq-tour__btn', 'data-k': 'tour-download', href: st().urls.download || 'go/download', target: '_blank', rel: 'noopener', text: 'Download INIQDASH', onclick: () => end() }),
        btn('Start exploring', 'tour-done', 'iq-tour__btn--primary', () => end())] });
    place(); focusCard('[data-k=tour-done]');
  }

  /** the tour starts: remember how the application looked, so it can be put back */
  function begin() {
    active = true;
    markWelcomed();                                   // a tour that has started (welcome, menu or script) counts: no welcome later
    lastFocus = document.activeElement;
    if (!before) before = { page: page(), editing: document.querySelector('.ed--editing') !== null };
    show();
  }
  /** put the application back as it was before the tour (page, edit mode, menus, selection) */
  async function restore(all = true) {
    keepEditControl(false); moreMenu(false); deselect();
    const b = before;
    if (b) { await editing(b.editing); if (b.page) await go(b.page); }
    if (all) before = null;
  }
  async function end() {
    if (!active) return;
    const my = ++token;
    if (index >= 0 && STEPS[index] && STEPS[index].leave) STEPS[index].leave();
    active = false; index = -1; target = null;
    hideOverlay();
    await restore(true);
    if (my !== token) return;
    if (lastFocus && lastFocus.isConnected && typeof lastFocus.focus === 'function') { try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
  }
  /** close at once, without moving anything (the demo's warning or its end is about to be shown) */
  function interrupt() {
    if (!active) return;
    ++token;
    if (index >= 0 && STEPS[index] && STEPS[index].leave) STEPS[index].leave();
    active = false; index = -1; target = null;
    keepEditControl(false); moreMenu(false);
    hideOverlay();
    before = null;
  }
  function focusCard(sel) { const b = card.querySelector(sel); if (b) { try { b.focus({ preventScroll: true }); } catch (e) { b.focus(); } } }

  /** the application is ready for a tour: the dashboard is shown, no dialog is open, the demo is not ending */
  function ready() {
    const s = st();
    return !!(ed() && ed().getModel && document.querySelector('nav.mnav, .mg__item')) && !s.ended && !s.warningOpen && s.left > s.warning + 30
      && !document.querySelector('dialog[open]');
  }

  /* ---------------------------------------------------------------- keyboard, resize, scroll */
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {                                      // focus stays in the card
      const f = [...card.querySelectorAll('button, a[href]')].filter(vis);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });
  document.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); return; }
    if (index >= 0 && index < STEPS.length && !e.altKey && !e.ctrlKey && !e.metaKey) {
      if (e.key === 'ArrowRight') { e.preventDefault(); index === STEPS.length - 1 ? finish() : step(index + 1); }
      else if (e.key === 'ArrowLeft' && index > 0) { e.preventDefault(); step(index - 1); }
    }
  }, true);
  let raf = 0;
  const replace = () => { if (!active) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(place); };
  window.addEventListener('resize', replace);
  window.addEventListener('scroll', replace, true);
  // a target that moves on its own (a layout settling, a menu opening) keeps its spotlight
  setInterval(() => { if (active && target) place(); }, 500);
  // the card itself changing size (a font arriving late, a longer text) is placed again at once — it never ends up outside the window
  if (typeof ResizeObserver === 'function') new ResizeObserver(replace).observe(card);

  /* ---------------------------------------------------------------- the demo session comes first */
  S.on('warning', interrupt);
  S.on('ended', interrupt);
  S.on('tour', () => { if (active) return; before = null; begin(); step(0); });

  /* ---------------------------------------------------------------- once per new demo: the welcome */
  const welcomed = () => { try { return localStorage.getItem(KEY) === String(st().created); } catch (e) { return true; } };
  const markWelcomed = () => { try { localStorage.setItem(KEY, String(st().created)); } catch (e) { /* storage unavailable: shown once per page */ } };
  if (!welcomed()) {
    (async () => {
      for (let i = 0; i < 60 && !ready(); i++) {
        const s = st();
        if (s.ended || s.left <= s.warning + 30) { markWelcomed(); return; }   // a demo already near its end is not welcomed (not later either)
        await sleep(250);
      }
      await sleep(600);
      if (ready() && !welcomed() && !active) { markWelcomed(); welcome(); }
    })();
  }
  window.IniqDemoTour = Object.freeze({ start: () => { if (!active) { before = null; begin(); step(0); } }, welcome, end, active: () => active, step: () => index });
}());
