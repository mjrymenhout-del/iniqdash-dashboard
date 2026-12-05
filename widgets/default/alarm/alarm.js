/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   Alarm / Security Widget V1 — the state of an alarm panel and its supported arm / disarm modes.
   No alarm configuration, sensors or automations: Home Assistant stays responsible for those.

   MaisonAlarm.create(config) → HTMLElement (.al), with el.alarm = { getState(), setState(patch) }
   config = {
     id, name, subtitle
     state:          'disarmed' | 'armed_home' | 'armed_away' | 'armed_night' | 'armed_vacation'
                     | 'armed_custom_bypass' | 'pending' | 'arming' | 'disarming' | 'triggered'
                     | 'unavailable' | 'unknown'
     available:      true
     modes:          ['arm_home', 'arm_away', 'arm_night', …]   — only what the panel supports
                     (disarm is always offered)
     confirmDisarm:  true      Disarm needs a second press (when no code is asked for it)
     confirmTimeout: 4000
     onRequest:      (request: 'disarm' | 'arm_home' | …, { source, code? }) => void   — HA layer decides
     variant:        'standard' (as always) | 'keypad' (Full Security Keypad) | 'compact' | 'status' (Security Status: the state only,
                     no control) | 'modern' (Modern Alarm Panel) — the registry's shared Variant system resolves it
     codeRequired:   the KEYPAD preset: whether this panel asks for a code (linked: Home Assistant's code_format; demo: true)
   }
   KEYPAD: digits typed on the widget's own keypad are kept ONLY in memory and shown as dots (never an input field, never storage, never
   the dashboard). A mode button SUBMITS the request with the code to the secure alarm action (onRequest — the HA layer's own path, which
   asks for no second code then); the code is cleared right after, on Cancel, after 30 s without a key, when the tab is hidden and when the
   widget is removed. Nothing is claimed: the state shown is Home Assistant's (Arming… / Disarming… until it reports the result).
   A request shows 'arming' / 'disarming' at once; the real state comes back via setState().
   Responsive (MaisonFit): when a mode button would get too little room for its label, icons only.
   ========================================================================== */
(function (global) {
  'use strict';

  const S = (d, w = 1.9) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const SHIELD = S('<path d="M12 3.2 19 6v5.5c0 4.4-2.9 8-7 9.3-4.1-1.3-7-4.9-7-9.3V6z"/>');
  const ICON = {
    disarm: S('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 7.6-1.7"/>'),
    arm_home: S('<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/>'),
    arm_away: S('<path d="M5 20.5V4.5h9v16"/><path d="M14 4.5l5 2v14l-5-1"/><path d="M18 12h3.5m-1.5-2 2 2-2 2"/>'),
    arm_night: S('<path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z"/>'),
    arm_vacation: S('<path d="M4 20h16"/><path d="M8 20c0-6 2-10 7-13"/><path d="M15 7c-3-1-6 0-8 2 3-.5 6 0 8-2zM15 7c1 3 0 6-2 8 .5-3 0-6 2-8z"/>'),
    arm_custom_bypass: S('<path d="M12 3.2 19 6v5.5c0 4.4-2.9 8-7 9.3-4.1-1.3-7-4.9-7-9.3V6z"/><path d="M9 12h6"/>'),
  };
  const MODE_LABEL = { disarm: 'Disarm', arm_home: 'Home', arm_away: 'Away', arm_night: 'Night', arm_vacation: 'Vacation', arm_custom_bypass: 'Custom' };
  const STATE_LABEL = { disarmed: 'Disarmed', armed_home: 'Armed · Home', armed_away: 'Armed · Away', armed_night: 'Armed · Night', armed_vacation: 'Armed · Vacation',
    armed_custom_bypass: 'Armed · Custom', pending: 'Pending…', arming: 'Arming…', disarming: 'Disarming…', triggered: 'ALARM TRIGGERED', unavailable: 'Unavailable', unknown: 'Unknown' };
  const ORDER = ['arm_home', 'arm_away', 'arm_night', 'arm_vacation', 'arm_custom_bypass'];

  function stateOf(s) {
    if (s.available === false) return 'unavailable';
    const v = String(s.state ?? '').toLowerCase();
    return STATE_LABEL[v] ? v : 'unknown';
  }
  const tone = (st) => (st === 'disarmed' ? 'off' : st.startsWith('armed_') ? 'armed' : st === 'triggered' ? 'alarm' : ['pending', 'arming', 'disarming'].includes(st) ? 'busy' : 'na');

  const VARIANTS = ['standard', 'keypad', 'compact', 'status', 'modern'];
  const IDLE_MS = 30000;
  /* ================================================================ CARD (variant 'card'): the panel as a wide card — a shield tile in the
     tone of its state (disarmed green · armed violet · triggered red), its name, its state in words, "Since 1 h ago", then its buttons:
     the arm modes it supports while disarmed, Disarm while armed. config: readOnly (a lock instead of the buttons) */
  const CARD_WORD = { disarmed: 'Disarmed', armed_home: 'Armed · home', armed_away: 'Armed · away', armed_night: 'Armed · night', armed_vacation: 'Armed · vacation',
    armed_custom_bypass: 'Armed · custom', triggered: 'Triggered', arming: 'Arming…', pending: 'Pending…', disarming: 'Disarming…' };
  const CARD_BTN = { arm_home: ['house-lock', 'Arm home'], arm_away: ['shield-lock', 'Arm away'], arm_night: ['moon-stars', 'Arm night'], arm_vacation: ['airplane', 'Arm vacation'],
    arm_custom_bypass: ['sliders', 'Arm custom'], disarm: ['unlock', 'Disarm'] };
  const agoLong = (ms, now = Date.now()) => { if (!ms) return ''; const m = Math.max(0, Math.round((now - ms) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
  function createCard(config) {
    let s = { state: 'disarmed', available: true, modes: ['arm_home', 'arm_away'], ...(config || {}) };
    const root = document.createElement('article');
    root.className = 'al-card'; root.dataset.variant = 'card';
    root.innerHTML = '<span class="alc__ic" aria-hidden="true"><i class="bi"></i></span><div class="alc__t"><small></small><b></b><span></span></div><i class="bi bi-lock alc__ro" title="View only" hidden></i><div class="alc__ctl"></div>';
    const $ = (q) => root.querySelector(q), ctl = $('.alc__ctl');
    function render() {
      const st = String(s.state), na = s.available === false || ['unavailable', 'unknown'].includes(st), armed = st.startsWith('armed'), trig = st === 'triggered';
      root.dataset.tone = na ? 'na' : trig ? 'trig' : armed ? 'armed' : 'ok';
      $('.alc__ic i').className = `bi bi-${trig ? 'exclamation-octagon-fill' : armed ? 'shield-lock-fill' : 'shield'}`;
      $('.alc__t small').textContent = s.name || s.entityName || 'Alarm';
      $('.alc__t b').textContent = na ? 'Unavailable' : CARD_WORD[st] || st;
      $('.alc__t span').textContent = na ? 'Not reachable' : s.since ? `Since ${agoLong(s.since)}` : '';
      const ro = s.readOnly === true;
      $('.alc__ro').hidden = !ro;
      const want = ro || na ? [] : armed || trig || st === 'pending' || st === 'arming' ? ['disarm'] : (Array.isArray(s.modes) ? s.modes : []).filter((m) => CARD_BTN[m]);
      if (ctl.dataset.modes !== want.join(',')) {
        ctl.dataset.modes = want.join(',');
        ctl.replaceChildren(...want.map((m) => { const b = document.createElement('button'); b.type = 'button'; b.className = `alc__btn${m === 'disarm' ? ' is-disarm' : ''}`; b.dataset.iqControl = '';
          b.innerHTML = `<i class="bi bi-${CARD_BTN[m][0]}"></i>${CARD_BTN[m][1]}`;
          b.addEventListener('click', (e) => { e.stopPropagation(); if (typeof s.onRequest === 'function') s.onRequest(m, { source: 'card' });
            else { s = { ...s, state: m === 'disarm' ? 'disarmed' : `armed_${m.slice(4)}`, since: Date.now() }; render(); } }); return b; }));
      }
      ctl.hidden = !want.length;
      root.setAttribute('aria-label', `${$('.alc__t small').textContent}: ${$('.alc__t b').textContent}`);
    }
    render();
    const tick = setInterval(() => { if (!root.isConnected) { clearInterval(tick); return; } render(); }, 60000);
    root.alarm = { getState: () => ({ state: s.state }), setState(patch) { s = { ...s, ...(patch || {}) }; render(); } };
    return root;
  }


  /* ================================================================ SECURITY LOOKS
     HERO (variant 'hero'): the alarm large — a glowing shield in the state's tone, the name, the state, "Ready", then wide arm / disarm buttons.
     MODES (variant 'modes'): the arm modes as two buttons (Home · Away), the one in force lit.
     RING · TILES · LIST (variants 'ring', 'tiles', 'list'): the house's security SENSORS (config.sensors: [{ entity, name, room, icon }]) read by
     Home Assistant's device class — a ring of how many are closed / open / in motion / alerting; tiles per kind (Doors, Motion, Water); or a list
     of them, each with its state in a chip (Open, Closed, Detected, Dry…). LIST may lead with the alarm itself (config.alarm) and its buttons. */
  const SEC_OPEN = ['door', 'window', 'opening', 'garage_door', 'lock'], SEC_MOTION = ['motion', 'occupancy', 'presence', 'moving'], SEC_WATER = ['moisture'], SEC_ALERT = ['smoke', 'gas', 'carbon_monoxide', 'safety', 'problem', 'tamper', 'heat', 'sound', 'vibration'];
  const secEsc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const secAgo = (t) => { if (!t) return ''; const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
  /** the sensors as shown: Home Assistant's (items.sensors, by entity) or the config's demo state */
  function secSensors(s) {
    const live = s.items && Array.isArray(s.items.sensors) ? new Map(s.items.sensors.map((x) => [x.entity, x])) : null;
    return (Array.isArray(s.sensors) ? s.sensors : []).filter((x) => x && typeof x.entity === 'string').map((x) => {
      const v = live ? live.get(x.entity) : null;
      const d = live ? (v || { available: false, state: 'unavailable' }) : { available: true, state: x.state || 'off', dc: x.dc || null, changed: x.changed || null };
      return { ...x, ...d, name: x.name || (v && v.name) || x.entity, dc: (v && v.dc) || x.dc || null };
    });
  }
  const secKind = (x) => (SEC_OPEN.includes(x.dc) ? 'open' : SEC_MOTION.includes(x.dc) ? 'motion' : SEC_WATER.includes(x.dc) ? 'water' : SEC_ALERT.includes(x.dc) ? 'alert' : 'other');
  /** a sensor's state in a word, and its tone (warn · on · ok · none) */
  function secWord(x) {
    if (x.available === false || x.state === 'unavailable' || x.state === 'unknown') return ['Unavailable', 'na'];
    const on = x.state === 'on', k = secKind(x);
    if (k === 'open') return on ? ['Open', 'warn'] : ['Closed', 'ok'];
    if (k === 'motion') return on ? ['Detected', 'on'] : ['Clear', ''];
    if (k === 'water') return on ? ['Wet', 'warn'] : ['Dry', 'ok'];
    if (k === 'alert') return on ? ['Alert', 'warn'] : ['Clear', 'ok'];
    return on ? ['On', 'on'] : ['Off', ''];
  }
  const SEC_ICON = { door: 'door-open', window: 'window', opening: 'door-open', garage_door: 'house-door', motion: 'person-walking', occupancy: 'person', presence: 'person', moisture: 'droplet-half', smoke: 'fire', gas: 'cloud-haze2', lock: 'lock' };
  function createSecurity(config) {
    let s = { state: 'disarmed', available: true, modes: ['arm_home', 'arm_away'], ...(config || {}) };
    const v = s.variant, root = document.createElement('section');
    root.className = `al-sec al-sec--${v}`; root.dataset.variant = v;
    const ask = (m) => { if (v === 'list' && typeof s.onRequest === 'function') { s.onRequest(s.alarm, { arm: m }); return; } if (typeof s.onRequest === 'function') s.onRequest(m, { source: v }); else { s = { ...s, state: m === 'disarm' ? 'disarmed' : `armed_${m.slice(4)}` }; render(); } };
    const BTN = { arm_home: ['house-lock', 'Arm home', 'Home'], arm_away: ['shield-lock', 'Arm away', 'Away'], arm_night: ['moon', 'Arm night', 'Night'], disarm: ['shield-slash', 'Disarm', 'Off'] };
    const alarmState = () => { const st = String(s.alarmState || s.state); return { st, na: s.available === false || ['unavailable', 'unknown'].includes(st), armed: st.startsWith('armed'), trig: st === 'triggered' }; };
    function buttons(cls) {
      const { st, na, armed, trig } = alarmState(); if (na || s.readOnly === true) return '';
      const want = armed || trig || st === 'pending' || st === 'arming' ? ['disarm'] : (Array.isArray(s.modes) ? s.modes : []).filter((m) => BTN[m]);
      return `<div class="${cls}">${want.map((m) => `<button type="button" class="al-sec__btn${m === 'disarm' ? ' is-disarm' : ''}" data-m="${m}" data-iq-control><i class="bi bi-${BTN[m][0]}"></i>${BTN[m][1]}</button>`).join('')}</div>`;
    }
    function render() {
      const I = s.items && typeof s.items === 'object' ? s.items : null;   // LIST: the alarm's own values arrive with the sensors
      if (I && I.alarmState) s = { ...s, alarmState: I.alarmState, entityName: I.entityName, alarmChanged: I.alarmChanged, available: I.available, ...(Array.isArray(I.modes) && I.modes.length ? { modes: I.modes } : {}) };
      const { st, na, armed, trig } = alarmState();
      if (v === 'hero') {
        root.dataset.tone = na ? 'off' : trig ? 'alert' : armed ? 'armed' : st === 'pending' || st === 'arming' ? 'pending' : 'calm';
        root.innerHTML = `<div class="al-sec__head"><span class="al-sec__shield"><i class="bi bi-${trig ? 'exclamation-octagon' : armed ? 'shield-lock' : 'shield-check'}"></i></span><div><small>${secEsc(s.name || s.entityName || 'Alarm')}</small><b>${na ? 'Unavailable' : CARD_WORD[st] || st}</b><span>${na ? 'Not reachable' : armed ? 'Armed' : trig ? 'Triggered' : 'Ready'}</span></div></div>${buttons('al-sec__ctl')}`;
        root.setAttribute('aria-label', `${s.name || 'Alarm'}: ${CARD_WORD[st] || st}`);
        return;
      }
      if (v === 'modes') {
        const ms = (Array.isArray(s.modes) ? s.modes : []).filter((m) => m.startsWith('arm_') && BTN[m]);
        root.innerHTML = ms.map((m) => { const on = st === `armed_${m.slice(4)}`; return `<button type="button" class="al-sec__mode${on ? ' is-on' : ''}" data-m="${on ? 'disarm' : m}" aria-pressed="${on}" data-iq-control${na || s.readOnly === true ? ' disabled' : ''}><i class="bi bi-${m === 'arm_home' ? 'house-fill' : m === 'arm_away' ? 'house-lock' : BTN[m][0]}"></i>${BTN[m][2]}</button>`; }).join('');
        root.setAttribute('role', 'group'); root.setAttribute('aria-label', 'Alarm mode');
        return;
      }
      const list = secSensors(s);
      if (v === 'ring') {
        const c = { closed: 0, open: 0, motion: 0, alert: 0 };
        list.forEach((x) => { const k = secKind(x), on = x.state === 'on'; if (k === 'open') c[on ? 'open' : 'closed']++; else if (k === 'motion' && on) c.motion++; else if ((k === 'alert' || k === 'water') && on) c.alert++; });
        const total = list.length, R = 40, L = 2 * Math.PI * R, seg = [['closed', '#3ce06a'], ['open', '#ff4b4b'], ['motion', '#ff8a2b'], ['alert', '#ffc83d']];
        let off = 0; const arcs = seg.map(([k, col]) => { const len = total ? (c[k] / total) * L : 0, a = `<circle cx="50" cy="50" r="${R}" fill="none" stroke="${col}" stroke-width="7" stroke-dasharray="${Math.max(0, len - (len > 3 ? 2 : 0)).toFixed(2)} ${L.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" stroke-linecap="round"/>`; off += len; return len ? a : ''; }).join('');
        root.innerHTML = `<h3 class="al-sec__h">${secEsc(s.name || 'Sensors')}</h3><div class="al-sec__ringrow"><div class="al-sec__ring"><svg viewBox="0 0 100 100" aria-hidden="true"><g transform="rotate(-90 50 50)"><circle cx="50" cy="50" r="${R}" fill="none" stroke="#2a2d36" stroke-width="7"/>${arcs}</g></svg><div><b>${total}</b><small>Total</small></div></div>
          <ul class="al-sec__legend">${seg.map(([k, col]) => `<li><i style="background:${col}"></i>${k[0].toUpperCase() + k.slice(1)}<b>${c[k]}</b></li>`).join('')}</ul></div>`;
        root.setAttribute('aria-label', `${total} sensors: ${c.closed} closed, ${c.open} open, ${c.motion} in motion, ${c.alert} alerting`);
        return;
      }
      if (v === 'tiles') {
        const kinds = (Array.isArray(s.kinds) && s.kinds.length ? s.kinds : ['open', 'motion', 'water']).filter((k) => ['open', 'motion', 'water', 'alert'].includes(k));
        const T = { open: ['Doors', 'door-closed'], motion: ['Motion', 'person-walking'], water: ['Water', 'droplet'], alert: ['Alerts', 'exclamation-octagon'] };
        root.innerHTML = kinds.map((k) => { const of = list.filter((x) => secKind(x) === k), on = of.filter((x) => x.state === 'on').length;
          const tone = k === 'open' ? (on ? 'warn' : '') : on ? (k === 'motion' ? 'active' : 'warn') : '';
          const st = k === 'open' ? (on ? `${on} open` : 'All closed') : k === 'motion' ? (on ? 'Detected' : 'Clear') : on ? (k === 'water' ? 'Leak' : 'Alert') : 'Clear';
          const sub = k === 'open' ? `${of.length - on} / ${of.length}` : `${on} active`;
          return `<div class="al-sec__tile${tone ? ` is-${tone}` : ''}"><span class="al-sec__tico"><i class="bi bi-${T[k][1]}"></i></span><b>${T[k][0]}</b><span class="al-sec__tst">${st}</span><small>${sub}</small></div>`; }).join('');
        root.style.setProperty('--n', String(kinds.length));
        return;
      }
      // LIST
      const icon = typeof s.icon === 'string' && /^bi:[a-z0-9-]{1,40}$/.test(s.icon) ? s.icon.slice(3) : 'list-ul';
      const hasAlarm = typeof s.alarm === 'string' && s.alarm;
      const rows = list.map((x) => { const [w, t] = secWord(x), ic = typeof x.icon === 'string' && /^bi:[a-z0-9-]{1,40}$/.test(x.icon) ? x.icon.slice(3) : SEC_ICON[x.dc] || 'circle';
        return `<div class="al-sec__row${x.state === 'on' && t ? ' is-active' : ''}"><span class="al-sec__ric${t === 'warn' ? ' is-warn' : ''}"><i class="bi bi-${ic}"></i></span><div class="al-sec__rb"><b>${secEsc(x.name)}</b><small>${secEsc([x.room, secAgo(x.changed), x.note].filter(Boolean).join(' · '))}</small></div><span class="al-sec__chip${t ? ` is-${t}` : ''}">${w}</span></div>`; }).join('');
      const alarmRow = hasAlarm ? `<div class="al-sec__row"><span class="al-sec__ric"><i class="bi bi-shield"></i></span><div class="al-sec__rb"><b>${secEsc(s.alarmName || s.entityName || 'Alarm')}</b><small>${secEsc([s.alarmRoom, secAgo(s.alarmChanged)].filter(Boolean).join(' · '))}</small></div><span class="al-sec__chip">${na ? 'Unavailable' : CARD_WORD[st] || st}</span></div>${buttons('al-sec__ctl is-small')}` : '';
      const empty = !list.length && !hasAlarm ? `<p class="al-sec__note">${secEsc(s.empty || 'Nothing to show.')}</p>` : '';
      root.innerHTML = `<header class="al-sec__lh"><h3><i class="bi bi-${icon}"></i>${secEsc(s.name || 'Sensors')}</h3>${hasAlarm ? '' : `<span class="al-sec__chip">${list.length}</span>`}</header><div class="al-sec__rows">${alarmRow}${rows}${empty}</div>`;
    }
    root.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (!b || b.disabled) return; e.stopPropagation(); ask(b.dataset.m); });
    render();
    const tick = setInterval(() => { if (!root.isConnected) { if (root.dataset.seen !== undefined) clearInterval(tick); return; } root.dataset.seen = ''; render(); }, 60000);
    root.alarm = { getState: () => ({ state: s.state }), setState(patch) { s = { ...s, ...(patch || {}) }; render(); } };
    return root;
  }

  function create(config) {
    if (config && ['hero', 'modes', 'ring', 'tiles', 'list'].includes(config.variant)) return createSecurity(config);
    if (config && config.variant === 'card') return createCard(config);
    let s = { state: 'disarmed', available: true, modes: ['arm_home', 'arm_away'], confirmDisarm: true, confirmTimeout: 4000, ...(config || {}) };
    const variant = VARIANTS.includes(s.variant) ? s.variant : 'standard';
    const modes = ORDER.filter((m) => (s.modes || []).includes(m));
    const root = document.createElement('article');
    root.className = 'al';
    root.dataset.variant = variant;
    if (s.id) root.dataset.alarmId = s.id;
    root.innerHTML = `
      <div class="al__in">
        <div class="al__head"><span class="al__shield">${variant === 'status' && /^(?:mdi|bi):[a-z0-9-]{1,64}$/.test(s.icon || '') ? `<span data-mdi="${s.icon}"></span>` : SHIELD}</span><div class="al__id"><h3 class="al__name"></h3><p class="al__state" aria-live="polite"></p></div></div>
        <p class="al__hint" aria-live="polite"></p>
        ${variant === 'keypad' ? '<div class="al__pad" role="group" aria-label="Alarm code"><p class="al__code" aria-live="polite"></p><div class="al__keys"></div></div>' : ''}
        <div class="al__modes" role="group"></div>
      </div>`;
    const $ = (q) => root.querySelector(q);
    if (global.IniqIcons) global.IniqIcons.fill($('.al__shield'));
    let armed = false, tArm = 0;
    // THE KEYPAD's code: memory only (never an input, never stored); cleared after a submit, Cancel, 30 s idle, a hidden tab, removal
    let code = '', tIdle = 0;
    const clearCode = () => { code = ''; clearTimeout(tIdle); if ($('.al__code')) render(); };   // the code display and the hint
    const paintCode = () => { const c = $('.al__code'); if (!c) return; c.textContent = code ? '•'.repeat(code.length) : (keypadNeeded() ? 'Enter the code' : 'No code needed'); c.dataset.filled = String(!!code); };
    const keypadNeeded = () => variant === 'keypad' && s.codeRequired !== false;
    if (variant === 'keypad') {
      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'cancel', '0', 'back'];
      keys.forEach((k) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = `al__key al__key--${/\d/.test(k) ? 'digit' : k}`; b.dataset.key = k;
        b.textContent = k === 'back' ? '⌫' : k === 'cancel' ? 'Clear' : k;
        b.setAttribute('aria-label', k === 'back' ? 'Backspace' : k === 'cancel' ? 'Clear the code' : k);
        b.addEventListener('click', () => {
          if (stateOf(s) === 'unavailable') return;
          if (k === 'back') code = code.slice(0, -1); else if (k === 'cancel') code = ''; else if (code.length < 16) code += k;
          clearTimeout(tIdle); if (code) tIdle = setTimeout(clearCode, IDLE_MS);
          paintCode(); render();
        });
        $('.al__keys').appendChild(b);
      });
      // a hidden tab or the widget's removal clears the code; both watchers let go once the widget is gone (nothing keeps it alive)
      let seen = false;
      const onVis = () => { if (document.hidden) clearCode(); if (seen && !root.isConnected) { document.removeEventListener('visibilitychange', onVis); } };
      document.addEventListener('visibilitychange', onVis);
      const mo = new MutationObserver(() => { if (root.isConnected) { seen = true; return; } if (seen) { clearCode(); mo.disconnect(); document.removeEventListener('visibilitychange', onVis); } });
      mo.observe(document.body || document.documentElement, { childList: true, subtree: true });
    }
    const btns = {};
    (variant === 'status' ? [] : ['disarm', ...modes]).forEach((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `al__btn al__btn--${m}`;
      b.dataset.request = m;
      b.innerHTML = `${ICON[m]}<span>${MODE_LABEL[m]}</span>`;
      b.addEventListener('click', () => press(m, 'user'));
      btns[m] = b;
      $('.al__modes').appendChild(b);
    });

    function press(m, source) {
      const st = stateOf(s);
      if (st === 'unavailable' || !btns[m]) return false;
      if (keypadNeeded()) {
        // the keypad preset: the mode button SUBMITS the typed code (no code: nothing is sent)
        if (!code) { $('.al__hint').textContent = 'Enter the code first'; return false; }
        const c = code; clearCode();
        s = { ...s, state: m === 'disarm' ? 'disarming' : 'arming' };
        render();
        if (typeof s.onRequest === 'function') s.onRequest(m, { source, code: c });
        return true;
      }
      if (m === 'disarm' && s.confirmDisarm !== false && !armed && variant !== 'keypad') {
        armed = true; clearTimeout(tArm);
        tArm = setTimeout(() => { armed = false; render(); }, s.confirmTimeout);
        render();
        return 'confirm';
      }
      armed = false; clearTimeout(tArm);
      s = { ...s, state: m === 'disarm' ? 'disarming' : 'arming' };
      render();
      if (typeof s.onRequest === 'function') s.onRequest(m, { source });
      return true;
    }

    function render() {
      const st = stateOf(s);
      root.dataset.state = st;
      root.dataset.tone = tone(st);
      $('.al__name').textContent = [s.name || 'Alarm', s.subtitle].filter(Boolean).join(' · ');
      $('.al__state').textContent = STATE_LABEL[st];
      $('.al__hint').textContent = armed ? 'Press Disarm again to confirm' : keypadNeeded() && code ? 'Choose the action to send with this code' : '';
      paintCode();
      const ok = st !== 'unavailable';
      const busy = ['arming', 'disarming', 'pending'].includes(st);
      Object.entries(btns).forEach(([m, b]) => {
        const active = m === 'disarm' ? st === 'disarmed' : st === m.replace('arm_', 'armed_');
        b.setAttribute('aria-pressed', String(active));
        b.disabled = !ok || active || (busy && m !== 'disarm');
        b.classList.toggle('is-armed', m === 'disarm' && armed);
        b.setAttribute('aria-label', m === 'disarm' ? (armed ? 'Press again to disarm' : 'Disarm') : `Arm: ${MODE_LABEL[m]}`);
      });
    }

    render();
    // labelled buttons wrap onto more rows (never cut off); icons only when no labelled button fits
    // on a row (or only one, unless the box is tall enough for one per row), or when the rows they
    // need do not fit the widget's height. A long strip puts the state and the buttons on one line.
    if (global.MaisonFit) global.MaisonFit.observe(root, { arrange: (w, h) => {
      const n = modes.length + 1;
      if (variant === 'keypad' || variant === 'modern' || variant === 'status') return 'full';   // their own layouts (CSS)
      if (variant === 'compact') return 'compact';
      if (h < 240 && w >= h * 2.4 && w - 280 >= n * 110) return 'strip';
      const perRow = Math.floor((w - 24) / 122), rows = Math.ceil(n / Math.max(1, perRow));
      return perRow < 1 || (perRow < 2 && h < 380) || rows * 46 > h - 104 ? 'compact' : 'full';
    } });
    root.alarm = {
      getState: () => ({ state: stateOf(s), confirming: armed, codeLength: code.length }),
      /** the panel's real state (Home Assistant / demo). Never calls onRequest. */
      setState(patch) { s = { ...s, ...patch }; render(); },
      press: (m) => press(m, 'api'),
    };
    return root;
  }

  /** Smallest usable area: 2 columns × 3 rows (state + icon buttons). */
  function constraints() { return { minW: { desktop: 2, tablet: 2, mobile: 2 }, minH: 3 }; }

  global.MaisonAlarm = { create, constraints, MODE_LABEL, STATE_LABEL, ORDER, VARIANTS };
})(window);
