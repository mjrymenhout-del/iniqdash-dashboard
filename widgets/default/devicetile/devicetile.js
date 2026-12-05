/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   Device tile V1 — one device as a square tile: what it is doing in one word (ON · HEAT · PLAYING · OFF · IDLE), a switch, its icon, its
   name and how long it has been like that ("5 min"). Active, the tile fills with its colour (warm yellow for a light, orange for heating…);
   off, it is a quiet dark tile. Optionally a picture of the device fades into the corner. One tile type for lights, switches, fans,
   heating and speakers.

   MaisonDeviceTile.create(config) → HTMLElement (.iq-dev), with el.devicetile = { getState(), setState(patch) }
   config = { id, name, icon ('mdi:…'), color ('yellow' | 'orange' | 'blue' | 'green' | 'pink' | 'purple' | '#rrggbb'), image?, entity?,
     state ('on' | 'off' | …), label (the word, e.g. HEAT), active (bool), since (ms), available, onChange(next, prev, meta) }
   Unlinked: a demo device that switches locally. The switch is the tile's own control (never a card gesture).
   ========================================================================== */
(function (global) {
  'use strict';
  const COLORS = { yellow: ['#ffd65a', '#ffb92e'], orange: ['#ffa550', '#fc7a22'], blue: ['#6fd0ff', '#2f9cf0'], green: ['#8ff06a', '#3fc35c'], pink: ['#ff86a8', '#ff4f7f'], purple: ['#c287ff', '#9248ff'] };
  const SAFE_IMG = /^(?!.*\.\.)((assets|widgets\/(default|custom))\/[A-Za-z0-9._\/-]+|api\/asset\.php\?id=[0-9a-f]{32})$/;
  const el = (tag, cls, attrs = {}) => { const n = document.createElement(tag); if (cls) n.className = cls; Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); return n; };
  const ago = (ms, now = Date.now()) => { if (!ms) return ''; const m = Math.max(0, Math.round((now - ms) / 60000)); return m < 1 ? 'now' : m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`; };
  /* ================================================================ ROW (variant 'row'): a device as a wide card — an icon tile in the tone of
     its state, then two kinds of text:
       a SENSOR (binary_sensor): HA's word for the state (Occupied · Detected · Closed), its name, "Since 14 min ago"; tone: on = amber
         (a danger class — smoke, gas, water… — red), off = green, unreachable = grey
       a SWITCH (switch · input_boolean · fan · light): its name, "Off · read-only" (Running while config.running is on), then its switch —
         or a lock when config.readOnly
     config: icon ('bi:…' | 'mdi:…'; else from its kind and state), readOnly, running (an entity: on → "Running"), onText / offText (your own words) */
  const DANGER = ['smoke', 'gas', 'carbon_monoxide', 'moisture', 'safety', 'tamper', 'problem'];
  const SEC_ICON = { occupancy: ['person', 'person-fill'], presence: ['person', 'person-fill'], motion: ['person-walking', 'person-walking'], door: ['door-closed', 'door-open'],
    opening: ['door-closed', 'door-open'], garage_door: ['door-closed', 'door-open'], window: ['window', 'window-dash'], smoke: ['fire', 'fire'], moisture: ['droplet', 'droplet-fill'],
    gas: ['cloud-haze2', 'cloud-haze2-fill'], vibration: ['activity', 'activity'], lock: ['lock', 'unlock'], tamper: ['exclamation-triangle', 'exclamation-triangle-fill'] };
  const agoLong = (ms, now = Date.now()) => { if (!ms) return ''; const m = Math.max(0, Math.round((now - ms) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
  function createRow(config) {
    let s = { available: true, ...(config || {}) };
    let running = false, unRun = null;
    const root = el('article', 'iq-devr');
    const ic = el('span', 'iq-devr__ic', { 'aria-hidden': 'true' }), txt = el('div', 'iq-devr__t'), b = el('b'), small = el('small'), span = el('span');
    txt.append(b, small, span); root.append(ic, txt);
    const sw = el('button', 'iq-devr__sw', { type: 'button', role: 'switch', 'data-iq-control': '' }), lock = el('i', 'bi bi-lock iq-devr__ro', { title: 'Read-only on the dashboard' });
    sw.addEventListener('click', (ev) => { ev.stopPropagation(); if (s.available === false) return;
      if (typeof s.onChange === 'function') { s.onChange({ toggle: true }, { state: s.state }, { source: 'user' }); return; } s = { ...s, state: s.state === 'on' ? 'off' : 'on', since: Date.now() }; render(); });
    const isSensor = () => (s.domain ? s.domain === 'binary_sensor' : !!s.dc);
    const HA = global.IniqHA;
    if (typeof s.running === 'string' && /^[a-z_]+\.[a-z0-9_]+$/.test(s.running) && HA && HA.enabled && HA.enabled() && HA.subscribe) {
      const upd = (e) => { running = !!(e && e.available !== false && (HA.isActive ? HA.isActive(e) : e.state === 'on')); render(); };
      unRun = HA.subscribe(s.running, upd); }
    function render() {
      const na = s.available === false || ['unavailable', 'unknown'].includes(String(s.state)), on = s.state === 'on';
      const name = s.name || s.entityName || 'Device';
      root.dataset.kind = isSensor() ? 'sensor' : 'switch';
      root.dataset.tone = na ? 'na' : isSensor() ? (on ? (DANGER.includes(s.dc) ? 'alert' : 'on') : 'ok') : on ? 'on' : 'off';
      let icon = /^(?:mdi|bi):[a-z0-9-]+$/.test(s.icon || '') ? s.icon : null;
      if (!icon && isSensor()) { const p = SEC_ICON[s.dc] || ['circle', 'circle-fill']; icon = `bi:${on ? p[1] : p[0]}`; }
      if (!icon) icon = 'bi:plug';
      if (ic.dataset.icon !== icon) { ic.dataset.icon = icon; ic.replaceChildren(icon.startsWith('bi:') ? el('i', `bi bi-${icon.slice(3)}`) : el('span', '', { 'data-mdi': icon })); if (global.IniqIcons) global.IniqIcons.fill(ic); }
      if (isSensor()) {
        b.textContent = na ? (String(s.state) === 'unknown' ? 'Unknown' : 'Unavailable') : (on && s.onText) || (!on && s.offText) || s.word || (on ? 'On' : 'Off');
        small.textContent = name; span.textContent = na ? 'Not reachable' : s.since ? `Since ${agoLong(s.since)}` : ''; span.hidden = !span.textContent;
        sw.remove(); lock.remove();
      } else {
        b.textContent = name;
        small.textContent = [na ? 'Not reachable' : running ? 'Running' : on ? 'On' : 'Off', s.readOnly && !na ? 'read-only' : null].filter(Boolean).join(' · ');
        span.hidden = true;
        if (s.readOnly || s.canToggle === false) { sw.remove(); if (!na) root.append(lock); else lock.remove(); }
        else { lock.remove(); root.append(sw); sw.setAttribute('aria-checked', String(on)); sw.disabled = na; sw.setAttribute('aria-label', `${name}: ${on ? 'on' : 'off'}`); }
      }
      root.setAttribute('aria-label', `${name}, ${b.textContent === name ? small.textContent : b.textContent}`);
    }
    render();
    const tick = setInterval(() => { if (!root.isConnected) { clearInterval(tick); if (unRun) unRun(); return; } render(); }, 60000);
    root.devicetile = { getState: () => ({ ...s }), setState(patch) { s = { ...s, ...(patch || {}) }; render(); } };
    return root;
  }

  /** "1hr 33min" (config.sinceStyle 'hm'): how long it has been like that, in hours and minutes */
  const hm = (ms, now = Date.now()) => { if (!ms) return ''; const m = Math.max(0, Math.floor((now - ms) / 60000)); return m < 60 ? `${m}min` : `${Math.floor(m / 60)}hr ${String(m % 60).padStart(2, '0')}min`; };
  /* ================================================================ ORB (variant 'orb'): a device as a ring — its icon in a ring that fills
     with how long it has been on (a full ring: 8 hours), glowing in its colour while on; its name, its state and for how long. A tap on the
     ring switches it (a light, a switch, a fan); the same data as the tile. */
  function createOrb(config) {
    let s = { state: 'on', available: true, color: 'yellow', icon: 'mdi:lightbulb', ...(config || {}) };
    if (s.since === undefined && !s.entity) s.since = Date.now() - 95 * 60000;
    const root = el('article', 'iq-orb'); root.dataset.variant = 'orb';
    const ring = el('button', 'iq-orb__r', { type: 'button', role: 'switch', 'data-iq-control': '' }), ic = el('span', 'iq-orb__ic', { 'aria-hidden': 'true' });
    ring.append(ic);
    const tx = el('div', 'iq-orb__tx'), name = el('b'), st = el('small');
    tx.append(name, st); root.append(ring, tx);
    const active = () => (typeof s.active === 'boolean' ? s.active : s.state === 'on');
    ring.addEventListener('click', (ev) => { ev.stopPropagation(); if (s.available === false) return;
      const prev = { state: s.state, active: active() };
      if (typeof s.onChange === 'function') { s.onChange({ toggle: true }, prev, { source: 'user' }); return; }
      s = { ...s, state: active() ? 'off' : 'on', active: !active(), label: undefined, since: Date.now() }; render(); });
    const hmShort = (ms) => { if (!ms) return ''; const m = Math.max(0, Math.floor((Date.now() - ms) / 60000)); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}`; };
    function render() {
      const on = active() && s.available !== false, c = COLORS[s.color] || (/^#[0-9a-f]{6}$/i.test(s.color || '') ? [s.color, s.color] : COLORS.yellow);
      root.dataset.on = on ? 'true' : 'false'; root.dataset.available = s.available === false ? 'false' : 'true';
      root.style.setProperty('--orb-c', /^#[0-9a-f]{6}$/i.test(s.iconColor || '') ? s.iconColor : c[0]);
      const f = on && s.since ? Math.max(.04, Math.min(1, (Date.now() - s.since) / (8 * 3600000))) : 0;
      root.style.setProperty('--orb-p', `${(f * 100).toFixed(1)}%`);
      ic.innerHTML = ''; ic.append(el('span', '', { 'data-mdi': /^(?:mdi|bi):[a-z0-9-]+$/.test(s.icon || '') ? s.icon : 'mdi:power' }));
      name.textContent = s.name || '';
      const word = s.available === false ? 'Unavailable' : String(s.label || (on ? 'On' : 'Off')).replace(/^./, (x) => x.toUpperCase());
      st.textContent = [word, on && s.since ? hmShort(s.since) : ''].filter(Boolean).join(' · ');
      ring.setAttribute('aria-checked', on ? 'true' : 'false'); ring.setAttribute('aria-label', `${s.name || 'Device'}: ${on ? 'on' : 'off'}`); ring.disabled = s.available === false;
      if (global.IniqIcons) global.IniqIcons.fill(root);
    }
    render();
    const tick = setInterval(() => { if (!root.isConnected) { if (root.dataset.seen !== undefined) clearInterval(tick); return; } root.dataset.seen = ''; render(); }, 60000);
    root.devicetile = { getState: () => ({ ...s }), setState(patch) { s = { ...s, ...(patch || {}) }; render(); } };
    return root;
  }
  function create(config) {
    if (config && config.variant === 'orb') return createOrb(config);
    if (config && config.variant === 'row') return createRow(config);
    let s = { state: 'on', available: true, color: 'yellow', icon: 'mdi:lightbulb', ...(config || {}) };
    if (s.since === undefined && !s.entity) s.since = Date.now() - 5 * 60000;
    const root = el('article', 'iq-dev');
    const pic = el('span', 'iq-dev__pic', { 'aria-hidden': 'true' });
    const top = el('div', 'iq-dev__top'), word = el('span', 'iq-dev__word');
    const sw = el('button', 'iq-dev__sw', { type: 'button', role: 'switch' }); sw.append(el('span', 'iq-dev__knob'));
    const ic = el('span', 'iq-dev__ic', { 'aria-hidden': 'true' }), name = el('span', 'iq-dev__name'), since = el('span', 'iq-dev__since');
    top.append(word, sw);
    const body = el('div', 'iq-dev__body'); body.append(ic, name, since);
    root.append(pic, top, body);
    // the DEVICE PICTURE (config.deviceBg: an IniqDeviceBg preset, in its compact placement) behind the tile
    const dbg = typeof s.deviceBg === 'string' && s.deviceBg !== 'none' && global.IniqDeviceBg ? global.IniqDeviceBg.render(s.deviceBg, { design: config && config.design,  compact: true }) : null;
    if (dbg) root.prepend(dbg);
    const active = () => (typeof s.active === 'boolean' ? s.active : s.state === 'on');
    sw.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (s.available === false) return;
      const prev = { state: s.state, active: active() };
      if (typeof s.onChange === 'function') { s.onChange({ toggle: true }, prev, { source: 'user' }); return; }
      s = { ...s, state: active() ? 'off' : 'on', active: !active(), label: undefined, since: Date.now() }; render();   // demo: switches locally
    });
    function render() {
      const on = active() && s.available !== false, c = COLORS[s.color] || (/^#[0-9a-f]{6}$/i.test(s.color || '') ? [s.color, s.color] : COLORS.yellow);
      root.dataset.on = on ? 'true' : 'false';
      root.dataset.color = COLORS[s.color] ? s.color : 'custom';
      root.dataset.available = s.available === false ? 'false' : 'true';
      root.style.setProperty('--dev-a', c[0]); root.style.setProperty('--dev-b', c[1]);
      word.textContent = s.available === false ? 'UNAVAILABLE' : String(s.label || (on ? 'On' : 'Off')).toUpperCase();
      sw.setAttribute('aria-checked', on ? 'true' : 'false');
      sw.setAttribute('aria-label', `${s.name || 'Device'}: ${on ? 'on' : 'off'}`);
      sw.disabled = s.available === false;
      ic.innerHTML = ''; ic.append(el('span', '', { 'data-mdi': /^(?:mdi|bi):[a-z0-9-]+$/.test(s.icon || '') ? s.icon : 'mdi:power' }));
      name.textContent = s.name || '';
      since.textContent = s.sinceStyle === 'hm' ? hm(s.since) : ago(s.since); since.hidden = !s.since;
      if (/^#[0-9a-f]{6}$/i.test(s.iconColor || '')) root.style.setProperty('--dev-ic', s.iconColor);
      if (dbg) global.IniqDeviceBg.update(dbg, { state: s.available === false ? 'na' : on ? 'on' : 'off', compact: true });
      pic.style.backgroundImage = s.image && SAFE_IMG.test(s.image) ? `url("${s.image}")` : '';
      if (global.IniqIcons) global.IniqIcons.fill(root);
    }
    render();
    const tick = setInterval(() => { if (!root.isConnected) { clearInterval(tick); return; } since.textContent = s.sinceStyle === 'hm' ? hm(s.since) : ago(s.since); }, 60000);
    root.devicetile = { getState: () => ({ ...s }), setState(patch) { s = { ...s, ...(patch || {}) }; render(); } };
    return root;
  }
  function constraints(c) { return c && c.variant === 'row' ? { minW: { desktop: 3, tablet: 3, mobile: 2 }, minH: 2 } : { minW: { desktop: 2, tablet: 2, mobile: 2 }, minH: 3 }; }
  global.MaisonDeviceTile = { create, constraints, COLORS };
})(window);
