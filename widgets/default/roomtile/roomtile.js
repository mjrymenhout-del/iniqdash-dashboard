/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   Room tile V1 — a room as a photo card: its picture fills the card; its humidity (top left) and how many lights are on (top right) in
   chips; its temperature large in the middle; at the bottom an icon in the room's colour, its name, what it has ("Lights · Climate") and
   a chevron. The card's own Tap (Interactions) opens the room — typically its popup. Read only.

   MaisonRoomTile.create(config) → HTMLElement (.iq-rt), with el.roomtile = { getState(), setState(patch) }
   config = { id, name, subtitle, icon ('mdi:…'), color ('#rrggbb' | 'purple' | 'orange' | 'green' | 'pink' | 'blue' | 'yellow'), image,
     temperature / humidity / lights: entity ids (each optional);
     items: LINKED (binding): { temperature: { text, unit }, humidity: { text, unit }, lights: { text } } — each absent when not linked / unknown
     demo:  UNLINKED: { temperature: '18.0', humidity: '61', lights: '1/1' } }

   OVERVIEW (variant 'scene' — the first tab of a room popup): the room LARGE. Its photo drifts slowly (a gentle Ken Burns), the
   temperature is big with "Room temperature" under it, the chips (humidity, lights on) sit at the top, and the room's devices
   (config.actions, up to 8) are glass BUBBLES along the bottom — each with its own ANIMATION from the IniqDash library (a glowing bulb,
   stove flames, a radiator's heat, a turning fan, an extractor…: automatic by device type, or the one chosen per device) that RUNS
   only while the device is on, its short name and its state ("Heating · 21°", "80 %", "Playing"). A light, switch or fan toggles on
   a tap. Reduced motion: the photo stays still and the animations show their still frame.
   ========================================================================== */
(function (global) {
  'use strict';
  const DOMAIN_ICON = { light: 'mdi:lightbulb-outline', switch: 'mdi:power', fan: 'mdi:fan', climate: 'mdi:thermometer', media_player: 'mdi:speaker', cover: 'mdi:blinds',
    input_boolean: 'mdi:toggle-switch-outline', vacuum: 'mdi:robot-vacuum', lock: 'mdi:lock-outline', camera: 'mdi:cctv' };
  const COLORS = { purple: '#a74cff', orange: '#ff8c2d', green: '#8ee63a', pink: '#ff5181', blue: '#3fb6ff', yellow: '#ffc23d' };
  const SAFE_IMG = /^(?!.*\.\.)((assets|widgets\/(default|custom))\/[A-Za-z0-9._\/-]+|api\/asset\.php\?id=[0-9a-f]{32})$/;
  const CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  /* the OVERVIEW animations (assets/animations — the IniqDash library): automatic by device type, or chosen per device */
  const A = (set, id) => `assets/animations/${set}/${id}.svg`;
  const ANIMS = [[A('showcase', 'smart-bulb'), 'Glowing bulb'], [A('showcase', 'rgb-led-strip'), 'LED strip'], [A('simple', 'amber-pulse'), 'Warm pulse'],
    [A('showcase', 'pellet-stove-flames'), 'Stove flames'], [A('showcase', 'radiator'), 'Radiator'], [A('simple', 'heat-waves'), 'Heat waves'], [A('showcase', 'air-conditioner'), 'Air conditioner'],
    [A('simple', 'snowflake'), 'Cooling'], [A('showcase', 'ceiling-fan'), 'Ceiling fan'], [A('simple', 'fan'), 'Fan'], [A('showcase', 'ventilation-extractor'), 'Extractor'],
    [A('showcase', 'pulsing-glow'), 'Glow (music)'], [A('simple', 'amber-swirl'), 'Swirl'], [A('showcase', 'robot-vacuum'), 'Robot vacuum'], [A('showcase', 'washing-machine'), 'Washing machine'],
    [A('showcase', 'electrical-energy'), 'Power'], [A('showcase', 'humidifier'), 'Humidifier'], [A('showcase', 'air-purifier'), 'Air purifier'], [A('showcase', 'coffee-machine'), 'Coffee machine']];
  function autoAnim(a) {
    const d = a.domain || String(a.entity || '').split('.')[0], hay = `${a.entity || ''} ${a.name || ''} ${a.label || ''}`.toLowerCase();
    if (d === 'light') return /strip|led/.test(hay) ? A('showcase', 'rgb-led-strip') : A('showcase', 'smart-bulb');
    if (d === 'climate' || d === 'water_heater') return a.heat === 'cooling' ? A('showcase', 'air-conditioner') : /pellet|stove|poele|poêle|fire|wood|kachel/.test(hay) ? A('showcase', 'pellet-stove-flames') : A('showcase', 'radiator');
    if (d === 'fan') return /extract|bath|hood|vent/.test(hay) ? A('showcase', 'ventilation-extractor') : A('showcase', 'ceiling-fan');
    if (d === 'media_player') return A('showcase', 'pulsing-glow');
    if (d === 'vacuum') return A('showcase', 'robot-vacuum');
    if (d === 'humidifier') return A('showcase', 'humidifier');
    if (/extract|vent/.test(hay)) return A('showcase', 'ventilation-extractor');
    if (/wash/.test(hay)) return A('showcase', 'washing-machine');
    if (/coffee/.test(hay)) return A('showcase', 'coffee-machine');
    if (/purif/.test(hay)) return A('showcase', 'air-purifier');
    return d === 'switch' || d === 'input_boolean' ? A('showcase', 'electrical-energy') : null;
  }
  const el = (tag, cls, attrs = {}) => { const n = document.createElement(tag); if (cls) n.className = cls; Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v)); return n; };
  const HERO_IMG = /^(?!.*\.\.)((assets|widgets\/(default|custom))\/[A-Za-z0-9._\/-]+|api\/asset\.php\?id=[0-9a-f]{32})$/;
  const LIGHT_IC = 'mdi:lightbulb';

  /* ================================================================ SPOTLIGHT (variant 'spot'): one room at a time over its photo — tabs to switch
     rooms, its name and what is happening in it in words, its temperature · humidity · lights, a few scene buttons, an events chip (eventsTab),
     and a tall BRIGHTNESS rail on the photo that dims or brightens the room's lights together (a tap on the bulb switches them).
     config.rooms: [{ name, image, lights: [ids], temperature, humidity (sensor ids) }], config.scenes: [{ name, icon, accent, on: [ids], off: [ids] }] */
  function createSpot(config) {
    const s = { ...(config || {}) };
    const SID = /^[a-z_]+\.[a-z0-9_]+$/;
    const rooms = (Array.isArray(s.rooms) ? s.rooms : []).filter((r) => r && typeof r.name === 'string').slice(0, 12)
      .map((r) => ({ name: r.name, image: HERO_IMG.test(r.image || '') ? r.image : '', lights: (Array.isArray(r.lights) ? r.lights : []).filter((id) => /^(light|switch)\.[a-z0-9_]+$/.test(id)).slice(0, 24),
        temperature: SID.test(r.temperature || '') ? r.temperature : null, humidity: SID.test(r.humidity || '') ? r.humidity : null }));
    const scenes = (Array.isArray(s.scenes) ? s.scenes : []).filter((x) => x && typeof x.name === 'string').slice(0, 3);
    let k = 0, busy = false, drag = null;
    const HA = global.IniqHA, linked = !!(HA && HA.enabled && HA.enabled() && HA.subscribe);
    const root = document.createElement('article');
    root.className = 'iq-rspot'; root.dataset.variant = 'spot';
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    root.innerHTML = `<div class="iq-rspot__img"></div><div class="iq-rspot__shade"></div>
      <nav class="iq-rspot__tabs"></nav>
      <div class="iq-rspot__info"><small class="iq-rspot__k"></small><h2 class="iq-rspot__name"></h2><p class="iq-rspot__say"></p><div class="iq-rspot__stats"></div></div>
      <div class="iq-rspot__btns"></div>
      <div class="iq-rspot__rail" role="slider" aria-label="Brightness" tabindex="0" data-iq-control><i class="iq-rspot__fill"></i><b class="iq-rspot__pct"></b><button type="button" class="iq-rspot__bulb" data-iq-control aria-label="Switch the lights"><i class="bi bi-lightbulb-fill"></i></button></div>`;
    const $ = (q) => root.querySelector(q);
    const state = new Map(), get = (id) => state.get(id) || null;
    const subs = new Set();
    const onIds = (r) => r.lights.filter((id) => { const e = get(id); return e && e.state === 'on'; });
    const level = (r) => { const v = onIds(r).map((id) => Number(get(id)?.attrs?.brightness_pct)).filter(Number.isFinite); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : onIds(r).length ? 100 : 0; };
    const val = (id, d) => { const e = id && get(id); const n = e ? Number(e.state) : NaN; return Number.isFinite(n) ? n.toFixed(d) : null; };
    const SHOWN = typeof s.eventsTab === 'string' && s.eventsTab ? 2 : 3;   // room names in the row (one place goes to the Events button)
    // (after the helpers: Home Assistant may answer at once, inside subscribe)
    if (linked) rooms.forEach((r) => [...r.lights, r.temperature, r.humidity].filter(Boolean).forEach((id) => { if (!subs.has(id)) { subs.add(id); HA.subscribe(id, (e) => { state.set(id, e); paint(); }); } }));
    else rooms.forEach((r, i) => r.lights.forEach((id, j) => state.set(id, { state: i === 0 && j < 2 ? 'on' : 'off', available: true, attrs: { brightness_pct: 71 } })));
    function paint() {
      const r = rooms[k];
      // first in the row: the way back to the events (a tab of the container around it) — always in sight, never a scene that wraps away
      $('.iq-rspot__tabs').innerHTML = (typeof s.eventsTab === 'string' && s.eventsTab ? '<button type="button" data-events data-iq-control class="ev" aria-label="Events" title="Events"><i class="bi bi-calendar-event"></i></button>' : '')
        + rooms.slice(0, SHOWN).map((x, i) => `<button type="button" data-i="${i}" data-iq-control class="${i === k ? 'on' : ''}">${esc(x.name)}</button>`).join('')
        + (rooms.length > SHOWN ? `<button type="button" data-more data-iq-control class="${k >= SHOWN ? 'on' : ''}">${k >= SHOWN ? esc(rooms[k].name) : `+${rooms.length - SHOWN}`}</button>` : '');
      if (!r) { $('.iq-rspot__name').textContent = 'Choose a room'; return; }
      const img = $('.iq-rspot__img'); img.style.backgroundImage = r.image ? `url("${r.image}")` : '';
      const on = onIds(r).length, n = r.lights.length, lv = level(r), t = val(r.temperature, 1), h = val(r.humidity, 0);
      $('.iq-rspot__k').textContent = `ROOM ${k + 1} / ${rooms.length}`;
      $('.iq-rspot__name').textContent = r.name;
      const dim = lv && lv < 100 ? `, dimmed to ${lv}%` : '';
      $('.iq-rspot__say').textContent = !n ? 'No lights here.' : n === 1 ? (on ? `The light is on${dim}.` : 'The light is off.') : on === n ? `All ${n} lights are on${dim}.` : on ? `${on} of ${n} lights on${dim}.` : 'All lights are off.';
      $('.iq-rspot__stats').innerHTML = [t !== null ? [`${t}°`, 'Room'] : null, h !== null ? [`${h}%`, 'Humidity'] : null, n ? [`${on} / ${n}`, 'Lights'] : null].filter(Boolean).map(([a, b]) => `<div><b>${esc(a)}</b><small>${b}</small></div>`).join('');
      root.classList.toggle('is-dark', n > 0 && on === 0);
      if (!drag) { $('.iq-rspot__fill').style.height = `${lv}%`; $('.iq-rspot__pct').textContent = on ? `${lv}%` : 'Off'; }
      $('.iq-rspot__rail').setAttribute('aria-valuenow', String(lv)); $('.iq-rspot__rail').hidden = !n;
      $('.iq-rspot__bulb').setAttribute('aria-pressed', String(on > 0));
      root.setAttribute('aria-label', `${r.name}: ${$('.iq-rspot__say').textContent}`);
    }
    $('.iq-rspot__btns').innerHTML = scenes.map((x, i) => `<button type="button" data-s="${i}" data-iq-control style="--ac:${/^#[0-9a-f]{6}$/i.test(x.accent || '') ? x.accent : '#ff8a3d'}"><i class="bi bi-${/^bi:[a-z0-9-]{1,40}$/.test(x.icon || '') ? x.icon.slice(3) : 'stars'}"></i>${esc(x.name)}</button>`).join('')
      ;   // the way back to the events is the first button of the room row (paint)
    root.addEventListener('click', async (e) => {
      if (e.target.closest('[data-events]')) { e.stopPropagation(); const tabs = root.closest('.mtabs'); if (tabs && tabs.tabs) tabs.tabs.select(s.eventsTab); return; }
      const tab = e.target.closest('.iq-rspot__tabs button'); if (tab) { e.stopPropagation(); k = tab.dataset.more !== undefined ? (k >= SHOWN ? (k + 1) % rooms.length || SHOWN : SHOWN) : Number(tab.dataset.i); paint(); return; }
      const sc = e.target.closest('[data-s]'); if (sc) { e.stopPropagation(); const x = scenes[Number(sc.dataset.s)]; if (!x) return;
        const ids = (a) => (Array.isArray(a) ? a : []).filter((id) => /^(light|switch)\.[a-z0-9_]+$/.test(id));
        if (linked) { ids(x.on).forEach((id) => HA.call(id, 'turn_on')); ids(x.off).forEach((id) => HA.call(id, 'turn_off')); }
        else { ids(x.on).forEach((id) => state.set(id, { ...(get(id) || {}), state: 'on', available: true })); ids(x.off).forEach((id) => state.set(id, { ...(get(id) || {}), state: 'off', available: true })); paint(); }
        sc.classList.add('is-run'); setTimeout(() => sc.classList.remove('is-run'), 1200); return; }
      if (e.target.closest('.iq-rspot__bulb')) { e.stopPropagation(); const r = rooms[k]; if (!r || busy) return; const anyOn = onIds(r).length > 0;
        if (!linked) { r.lights.forEach((id) => state.set(id, { ...(get(id) || {}), state: anyOn ? 'off' : 'on', available: true })); paint(); return; }
        busy = true; await Promise.allSettled(r.lights.filter((id) => { const x = get(id); return x && x.available !== false && (x.state === 'on') === anyOn; }).map((id) => HA.call(id, anyOn ? 'turn_off' : 'turn_on'))); busy = false; paint(); }
    });
    // the BRIGHTNESS rail: drag (or the arrow keys) — every light of the room that dims gets the level, the others switch on / off
    const rail = $('.iq-rspot__rail');
    const at = (ev) => { const b = rail.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(100, (b.bottom - ev.clientY) / b.height * 100))); };
    const apply = (v) => { const r = rooms[k]; if (!r) return;
      r.lights.forEach((id) => { const e = get(id); if (linked) { if (!e || e.available === false) return; if (v === 0) HA.call(id, 'turn_off'); else if (id.startsWith('light.') && e.caps?.brightness) HA.call(id, 'brightness', Math.max(1, v)); else HA.call(id, 'turn_on'); }
        else state.set(id, { ...(e || {}), state: v ? 'on' : 'off', available: true, attrs: { brightness_pct: v } }); });
      if (!linked) paint(); };
    rail.addEventListener('pointerdown', (ev) => { if (ev.target.closest('.iq-rspot__bulb')) return; ev.stopPropagation(); rail.setPointerCapture(ev.pointerId); drag = at(ev); $('.iq-rspot__fill').style.height = `${drag}%`; $('.iq-rspot__pct').textContent = `${drag}%`; });
    rail.addEventListener('pointermove', (ev) => { if (drag === null) return; drag = at(ev); $('.iq-rspot__fill').style.height = `${drag}%`; $('.iq-rspot__pct').textContent = `${drag}%`; });
    rail.addEventListener('pointerup', () => { if (drag === null) return; const v = drag; drag = null; apply(v); });
    rail.addEventListener('keydown', (ev) => { const r = rooms[k]; if (!r) return; const d = ev.key === 'ArrowUp' ? 10 : ev.key === 'ArrowDown' ? -10 : 0; if (!d) return; ev.preventDefault(); apply(Math.max(0, Math.min(100, level(r) + d))); });
    paint();
    root.roomtile = { getState: () => ({ room: rooms[k] ? rooms[k].name : null }), setState() {} };
    return root;
  }

  function create(config) {
    if (config && config.variant === 'spot') return createSpot(config);
    let s = { icon: 'mdi:sofa-outline', color: 'purple', ...(config || {}) };
    const root = el('article', 'iq-rt');
    root.innerHTML = `<span class="iq-rt__pic" aria-hidden="true"></span><span class="iq-rt__big" aria-hidden="true"></span><span class="iq-rt__shade" aria-hidden="true"></span>
      <div class="iq-rt__top"><span class="iq-rt__chip" data-k="humidity"><span data-mdi="mdi:water-outline"></span><b></b></span><span class="iq-rt__chip" data-k="lights"><span data-mdi="mdi:lightbulb"></span><b></b></span></div>
      <div class="iq-rt__temp"></div>
      <div class="iq-rt__acts" role="group" aria-label="Quick actions" hidden></div>
      <div class="iq-rt__hero" hidden><span class="iq-rt__hv"></span><span class="iq-rt__hl">Room temperature</span><span class="iq-rt__hs"></span></div>
      <div class="iq-rt__th" role="group" aria-label="Thermostat" hidden>
        <svg class="iq-rt__tg" viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="iqrtg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ffb347"/><stop offset=".55" stop-color="#ff7a3d"/><stop offset="1" stop-color="#ff3d6e"/></linearGradient>
          <filter id="iqrtglow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter></defs>
          <g class="iq-rt__tk"></g>
          <path class="iq-rt__tt" d="" fill="none" stroke-width="12" stroke-linecap="round"/>
          <path class="iq-rt__ta iq-rt__ta--glow" d="" fill="none" stroke="url(#iqrtg)" stroke-width="12" stroke-linecap="round" filter="url(#iqrtglow)"/>
          <path class="iq-rt__ta" d="" fill="none" stroke="url(#iqrtg)" stroke-width="12" stroke-linecap="round"/>
          <circle class="iq-rt__tn" r="9"/><circle class="iq-rt__tc" r="4"/></svg>
        <div class="iq-rt__tv"><span class="iq-rt__tl">Target</span><b class="iq-rt__tx2"></b><span class="iq-rt__ts"></span></div>
        <div class="iq-rt__tb"><button type="button" class="iq-rt__tbtn" data-d="-1" data-iq-control aria-label="Lower the target">−</button><button type="button" class="iq-rt__tbtn" data-d="1" data-iq-control aria-label="Raise the target">+</button></div>
      </div>
      <div class="iq-rt__devs" role="group" aria-label="Devices" hidden></div>
      <div class="iq-rt__now" hidden><div class="iq-rt__nh"><h3 class="iq-rt__nt">Active now</h3><p class="iq-rt__ns"></p></div><div class="iq-rt__ng" role="list"></div><p class="iq-rt__ne" hidden></p></div>
      <div class="iq-rt__foot"><span class="iq-rt__ic" aria-hidden="true"></span><span class="iq-rt__tx"><span class="iq-rt__name"></span><span class="iq-rt__sub"></span></span><span class="iq-rt__go" aria-hidden="true">${CHEV}</span></div>`;
    const $ = (q) => root.querySelector(q);
    // each tile's own SVG ids (a gradient referenced by id must never resolve to another, hidden tile's)
    const uid = `iqrt${Math.random().toString(36).slice(2, 9)}`;
    root.querySelectorAll('[id^="iqrt"]').forEach((x) => { x.id = `${uid}${x.id.slice(4)}`; });
    root.querySelectorAll('[stroke^="url(#iqrt"], [filter^="url(#iqrt"]').forEach((x) => ['stroke', 'filter'].forEach((a) => { const v = x.getAttribute(a); if (v && v.startsWith('url(#iqrt')) x.setAttribute(a, `url(#${uid}${v.slice(9)}`); }));
    function vals() {
      if (s.items && typeof s.items === 'object') return s.items;
      const d = s.demo || { temperature: '20.0', humidity: '50', lights: '1/2' };
      return { temperature: d.temperature !== undefined ? { text: String(d.temperature), unit: '°' } : null, humidity: d.humidity !== undefined ? { text: String(d.humidity), unit: '%' } : null,
        lights: d.lights !== undefined ? { text: String(d.lights) } : null };
    }
    function render() {
      const v = vals(), col = COLORS[s.color] || (/^#[0-9a-f]{6}$/i.test(s.color || '') ? s.color : COLORS.purple);
      root.style.setProperty('--rt-c', col);
      const photo = !!(s.image && SAFE_IMG.test(s.image));
      $('.iq-rt__pic').style.backgroundImage = photo ? `url("${s.image}")` : '';
      // NO PICTURE: a surface in the room's own colour with its icon drawn large and faint — never a flat black card
      root.dataset.photo = String(photo);
      const big = $('.iq-rt__big'); big.innerHTML = ''; if (!photo) big.append(el('span', '', { 'data-mdi': /^(?:mdi|bi):[a-z0-9-]+$/.test(s.icon || '') ? s.icon : 'mdi:home-outline' }));
      const chip = (k, x, fmt) => { const c = $(`.iq-rt__chip[data-k="${k}"]`); c.hidden = !x; if (x) c.querySelector('b').textContent = fmt(x); };
      chip('humidity', v.humidity, (x) => `${x.text}${x.unit || ''}`);
      chip('lights', v.lights, (x) => x.text);
      const lit = v.lights && /^([1-9]\d*)/.test(String(v.lights.text)); $('.iq-rt__chip[data-k="lights"]').dataset.on = lit ? 'true' : 'false';
      // the picture's LIGHT: lit (a light on) · dark (lights, all off) · none (no lights counted); the colour name for a design's palette
      root.dataset.lit = !v.lights ? 'none' : lit ? 'on' : 'off';
      root.dataset.color = COLORS[s.color] ? s.color : 'custom';
      // a Bootstrap room icon: the chips' icons come from the same family (a drop; a bulb, filled while one is on)
      const bi = /^bi:/.test(s.icon || ''), setIc = (k, id) => { const n = $(`.iq-rt__chip[data-k="${k}"] > span`); if (n && n.getAttribute('data-mdi') !== id) { n.setAttribute('data-mdi', id); n.innerHTML = ''; } };
      setIc('humidity', bi ? 'bi:droplet' : 'mdi:water-outline'); setIc('lights', bi ? (lit ? 'bi:lightbulb-fill' : 'bi:lightbulb') : LIGHT_IC);
      const t = v.temperature; $('.iq-rt__temp').textContent = t ? `${t.text}${t.unit === '°C' || t.unit === '°F' || t.unit === '°' ? '°' : t.unit ? ` ${t.unit}` : '°'}` : '';
      const ic = $('.iq-rt__ic'); ic.innerHTML = ''; ic.append(el('span', '', { 'data-mdi': /^(?:mdi|bi):[a-z0-9-]+$/.test(s.icon || '') ? s.icon : 'mdi:home-outline' }));
      // QUICK ACTIONS: round buttons along the bottom — a light / switch / fan toggles (it does not open the room); a thermostat or a
      // player is shown by its state (tapping it opens the room, like the card). Linked: Home Assistant's states; demo: their own.
      const acts = Array.isArray(v.actions) ? v.actions : Array.isArray(s.actions) && !s.items ? s.actions.map((a, i) => ({ ...a, id: a.id || `a${i}`, demo: true, on: !!a.on, available: true, control: /^(light|switch|fan|input_boolean)\./.test(a.entity || '') ? { type: 'toggle', on: !!a.on } : null })) : [];
      const box = $('.iq-rt__acts'); box.hidden = !acts.length; root.dataset.acts = String(acts.length);
      box.replaceChildren(...acts.map((a) => {
        const icon = /^(?:mdi|bi):[a-z0-9-]+$/.test(a.icon || '') ? a.icon : DOMAIN_ICON[a.domain || String(a.entity || '').split('.')[0]] || 'mdi:circle-outline';
        const can = !!(a.control && a.control.type === 'toggle');
        const b = el(can ? 'button' : 'span', 'iq-rt__act', can ? { type: 'button', 'aria-pressed': String(!!a.on), 'aria-label': `${a.name || a.entity}: turn ${a.on ? 'off' : 'on'}`, 'data-iq-control': '' } : { 'aria-label': `${a.name || a.entity}: ${a.on ? 'on' : 'off'}` });
        b.dataset.on = String(!!a.on); b.dataset.na = String(a.available === false); b.dataset.entity = a.entity || '';
        b.append(el('span', '', { 'data-mdi': icon, 'aria-hidden': 'true' }));
        if (can) b.addEventListener('click', (e) => { e.stopPropagation(); press(a); });
        return b; }));
      $('.iq-rt__name').textContent = s.name || 'Room';
      // OVERVIEW: the big temperature, a summary and the animated device bubbles (the quick-action strip gives way to them)
      // ACTIVE NOW (variant 'active' — the first tab of a room popup): the room's devices that are ON, live, as cards
      const nowV = s.variant === 'active';
      $('.iq-rt__now').hidden = !nowV;
      if (nowV) { root.dataset.variant = 'active'; root.dataset.acts = '0'; box.hidden = true; renderNow(acts, v.climate || null); if (global.IniqIcons) global.IniqIcons.fill(root); return; }
      const scene = s.variant === 'scene';
      root.dataset.variant = scene ? 'scene' : 'card';
      root.dataset.name = String(!(scene && s.showName === false));
      if (scene) root.dataset.acts = '0';   // the device bubbles replace the quick-action strip (a design's strip rules stay out)
      $('.iq-rt__hero').hidden = !scene; $('.iq-rt__devs').hidden = !scene || !acts.length;
      if (scene) {
        box.hidden = true;
        $('.iq-rt__hv').textContent = t ? `${t.text}°` : '';
        $('.iq-rt__hl').hidden = !t;
        const on = acts.filter((a) => a.on).length;
        $('.iq-rt__hs').textContent = acts.length ? (on ? `${on} of ${acts.length} device${acts.length === 1 ? '' : 's'} on` : 'Everything is off') : '';
        renderDevs(acts);
        renderTh(v.climate || (!s.items && s.climate ? { demo: true, available: true, target: s.demoTarget ?? 21, current: t ? Number(t.text) : 20.5, min: 7, max: 30, step: 0.5, action: 'heating', mode: 'heat', canTarget: true } : null));
      } else $('.iq-rt__th').hidden = true;
      // LIVE SUMMARY (summary: 'live'): "4 devices on • 21°C" — the quick-action devices that are on, and the room temperature
      // LIGHTS SUMMARY (summary: 'lights'): your subtitle, then how many lights are on — "5 rooms • 12 lights on"
      if (s.summary === 'lights') {
        const n = v.lights ? /^(\d+)/.exec(String(v.lights.text)) : null;
        const txt = [s.subtitle || '', n ? `${n[1]} light${n[1] === '1' ? '' : 's'} on` : ''].filter(Boolean).join('  •  ');
        root.dataset.summary = 'lights'; $('.iq-rt__sub').textContent = txt; $('.iq-rt__sub').hidden = !txt;
        $('.iq-rt__name').textContent = s.name || 'Room';
        root.setAttribute('aria-label', [s.name || 'Room', txt].filter(Boolean).join(', '));
        if (global.IniqIcons) global.IniqIcons.fill(root);
        return;
      }
      const live = s.summary === 'live';
      root.dataset.summary = live ? 'live' : 'text';
      const sub = live ? [acts.length ? `${acts.filter((a) => a.on).length} device${acts.filter((a) => a.on).length === 1 ? '' : 's'} on` : '', t ? `${Number.isFinite(Number(t.text)) ? Math.round(Number(t.text)) : t.text}${t.unit && t.unit !== '°' ? t.unit : '°'}` : ''].filter(Boolean).join('  •  ') : s.subtitle || '';
      $('.iq-rt__sub').textContent = sub; $('.iq-rt__sub').hidden = !sub;
      root.setAttribute('aria-label', [s.name || 'Room', t ? `${t.text}°` : '', v.humidity ? `humidity ${v.humidity.text}%` : '', v.lights ? `lights ${v.lights.text}` : ''].filter(Boolean).join(', '));
      if (global.IniqIcons) global.IniqIcons.fill(root);
    }
    /** the device BUBBLES (OVERVIEW): kept between renders (an animation is not restarted by a live update — only fed its new state) */
    const bubbles = new Map();
    function renderDevs(acts) {
      const wrap = $('.iq-rt__devs'), AN = global.IniqAnimation, seen = new Set();
      acts.forEach((a, i) => {
        const key = a.id || a.entity || String(i); seen.add(key);
        let b = bubbles.get(key);
        const can = !!(a.control && a.control.type === 'toggle');
        if (!b || b.can !== can) {
          if (b) b.node.remove();
          const node = el(can ? 'button' : 'div', 'iq-rt__dev', can ? { type: 'button', 'data-iq-control': '' } : {});
          node.innerHTML = '<span class="iq-rt__da"></span><span class="iq-rt__dn"></span><span class="iq-rt__ds"></span>';
          if (can) node.addEventListener('click', (e) => { e.stopPropagation(); press(b.a); });
          b = { node, can, src: undefined, host: null }; bubbles.set(key, b);
        }
        b.a = a; wrap.append(b.node);
        const src = a.anim === 'none' ? null : a.anim || autoAnim(a), on = !!a.on;
        const box = b.node.querySelector('.iq-rt__da');
        if (src !== b.src || !b.host) {
          b.src = src; box.replaceChildren();
          if (src && AN) b.host = AN.render({ src, fit: 'contain', run: 'on', stopped: 'pause' }, { active: on });
          else { b.host = null; box.append(el('span', 'iq-rt__di', { 'data-mdi': /^(?:mdi|bi):[a-z0-9-]+$/.test(a.icon || '') ? a.icon : DOMAIN_ICON[a.domain || String(a.entity || '').split('.')[0]] || 'mdi:circle-outline' })); }
          if (b.host) box.append(b.host);
        } else if (b.host && AN) AN.update(b.host, { src, fit: 'contain', run: 'on', stopped: 'pause' }, { active: on });
        b.node.dataset.on = String(on); b.node.dataset.na = String(a.available === false); b.node.dataset.kind = a.domain || String(a.entity || '').split('.')[0];
        if (a.heat) b.node.dataset.heat = a.heat; else delete b.node.dataset.heat;
        const nm = a.label || a.name || a.entity || 'Device';
        b.node.querySelector('.iq-rt__dn').textContent = nm;
        const stx = a.state || (a.available === false ? 'Unavailable' : on ? 'On' : 'Off');
        b.node.querySelector('.iq-rt__ds').textContent = stx;
        b.node.setAttribute('aria-label', can ? `${nm}, ${stx}: turn ${on ? 'off' : 'on'}` : `${nm}, ${stx}`);
        if (can) b.node.setAttribute('aria-pressed', String(on));
      });
      [...bubbles.keys()].forEach((k) => { if (!seen.has(k)) { bubbles.get(k).node.remove(); bubbles.delete(k); } });
      wrap.dataset.n = String(acts.length);
    }
    /* the THERMOSTAT (OVERVIEW, config.climate): a 270° gauge — the target as a glowing arc from the minimum, the room's own temperature as
       a small dot, the target large in the middle, − / + under it. A press moves the target at once on screen and is sent after a short
       pause (several presses = one request); Home Assistant's own value takes over when it reports back. */
    const A0 = 135, SWEEP = 270, R = 78, CX = 100, CY = 100;
    const pt = (deg) => { const r = (deg - 90) * Math.PI / 180; return [CX + R * Math.cos(r), CY + R * Math.sin(r)]; };
    const arc = (a, b) => { if (b - a < 0.5) b = a + 0.5; const [x1, y1] = pt(a + 90), [x2, y2] = pt(b + 90); return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${R} ${R} 0 ${b - a > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`; };
    let th = null, thLocal = null, thTimer = 0;
    (() => { const g = $('.iq-rt__tk'); for (let i = 0; i <= 40; i++) { const a = A0 + SWEEP * i / 40 + 90, r = (a - 90) * Math.PI / 180, l = i % 5 ? 4 : 8;
      const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line'); ln.setAttribute('x1', (CX + (R + 13) * Math.cos(r)).toFixed(2)); ln.setAttribute('y1', (CY + (R + 13) * Math.sin(r)).toFixed(2));
      ln.setAttribute('x2', (CX + (R + 13 + l) * Math.cos(r)).toFixed(2)); ln.setAttribute('y2', (CY + (R + 13 + l) * Math.sin(r)).toFixed(2)); g.append(ln); } })();
    $('.iq-rt__tt').setAttribute('d', arc(A0, A0 + SWEEP));
    root.querySelectorAll('.iq-rt__tbtn').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); bump(Number(b.dataset.d)); }));
    function renderTh(c) {
      const box = $('.iq-rt__th'); th = c; box.hidden = !c; root.dataset.th = String(!!c);
      if (!c) return;
      const tgt = thLocal ?? c.target, lo = Number.isFinite(c.min) ? c.min : 7, hi = Number.isFinite(c.max) && c.max > lo ? c.max : 30;
      const f = (x) => Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
      const off = c.mode === 'off' || !c.available;
      box.dataset.off = String(off); box.dataset.act = c.action || (off ? 'off' : 'idle');
      const end = A0 + SWEEP * (Number.isFinite(tgt) ? f(tgt) : 0);
      root.querySelectorAll('.iq-rt__ta').forEach((x) => x.setAttribute('d', arc(A0, end)));
      const [nx, ny] = pt(end + 90); const n = $('.iq-rt__tn'); n.setAttribute('cx', nx.toFixed(2)); n.setAttribute('cy', ny.toFixed(2));
      const cd = $('.iq-rt__tc'); if (Number.isFinite(c.current)) { const [cx, cy] = pt(A0 + SWEEP * f(c.current) + 90); cd.setAttribute('cx', cx.toFixed(2)); cd.setAttribute('cy', cy.toFixed(2)); cd.style.display = ''; } else cd.style.display = 'none';
      const dec = (c.step || 0.5) < 1 ? 1 : 0;
      $('.iq-rt__tx2').textContent = Number.isFinite(tgt) ? `${tgt.toFixed(dec)}°` : '—';
      $('.iq-rt__ts').textContent = !c.available ? 'Unavailable' : off ? 'Off' : c.action === 'heating' ? 'Heating' : c.action === 'cooling' ? 'Cooling' : c.action === 'idle' ? 'Idle · at target' : (c.mode ? c.mode.charAt(0).toUpperCase() + c.mode.slice(1) : '');
      root.querySelectorAll('.iq-rt__tbtn').forEach((b) => { b.disabled = !c.available || !c.canTarget; });
    }
    function bump(d) {
      if (!th || !th.available || !th.canTarget) return;
      const step = th.step || 0.5, lo = Number.isFinite(th.min) ? th.min : 7, hi = Number.isFinite(th.max) ? th.max : 30;
      const base = thLocal ?? th.target ?? 20;
      thLocal = Math.min(hi, Math.max(lo, Math.round((base + d * step) / step) * step));
      if (s.variant === 'active') render(); else renderTh(th);
      clearTimeout(thTimer);
      thTimer = setTimeout(() => {
        const v = thLocal;
        if (th.demo) { s.demoTarget = v; thLocal = null; return; }
        if (typeof s.onRequest === 'function') s.onRequest(th.entity, { type: 'target', value: v });
        setTimeout(() => { thLocal = null; }, 2500);
      }, 650);
    }
    /* ACTIVE NOW: a card per device that is on — its animation in a glowing tile (running), its name, its state and its control: a
       switch for a light / switch / fan, the target with − / + for the room's thermostat. A device switched off leaves the list. */
    const nowCards = new Map();
    function renderNow(acts, clim) {
      const grid = $('.iq-rt__ng'), AN = global.IniqAnimation, on = acts.filter((a) => a.on), seen = new Set();
      $('.iq-rt__nt').textContent = s.title || 'Active now';
      $('.iq-rt__ns').textContent = on.length ? `${on.length} device${on.length === 1 ? '' : 's'} on in this room` : 'Nothing is on in this room';
      const empty = $('.iq-rt__ne'); empty.hidden = !!on.length; empty.textContent = s.emptyText || 'Everything is off — tap a tab to switch something on.';
      on.forEach((a, i) => {
        const key = a.id || a.entity || String(i); seen.add(key);
        let c = nowCards.get(key);
        const d = a.domain || String(a.entity || '').split('.')[0], isClim = d === 'climate';
        const can = !!(a.control && a.control.type === 'toggle') && !isClim;
        if (!c || c.can !== can || c.isClim !== isClim) {
          if (c) c.node.remove();
          const node = el('div', 'iq-rt__nc', { role: 'listitem' });
          // the thermostat: − target + (default) · or a "Thermostat ›" pill that opens another tab of the same tabbed container (thermoTab)
          const goTab = isClim && typeof s.thermoTab === 'string' && s.thermoTab;
          node.innerHTML = `<span class="iq-rt__ni"></span><span class="iq-rt__nx"><b class="iq-rt__nn"></b><span class="iq-rt__nst"></span></span>${can ? '<button type="button" class="iq-rt__sw" role="switch" data-iq-control><i></i></button>' : goTab ? '<button type="button" class="iq-rt__tgo" data-iq-control><span>Thermostat</span><i class="bi bi-chevron-right" aria-hidden="true"></i></button>' : isClim ? '<span class="iq-rt__np"><button type="button" class="iq-rt__npb" data-d="-1" data-iq-control aria-label="Lower the target">−</button><b class="iq-rt__npv"></b><button type="button" class="iq-rt__npb" data-d="1" data-iq-control aria-label="Raise the target">+</button></span>' : ''}`;
          if (goTab) node.querySelector('.iq-rt__tgo').addEventListener('click', (e) => { e.stopPropagation(); const T = root.closest('.mtabs'); if (T && T.tabs) T.tabs.select(goTab); });
          c = { node, can, isClim, src: undefined, host: null }; nowCards.set(key, c);
          if (can) node.querySelector('.iq-rt__sw').addEventListener('click', (e) => { e.stopPropagation(); press(c.a); });
          if (isClim) node.querySelectorAll('.iq-rt__npb').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); if (clim && clim.entity === c.a.entity) bump(Number(b.dataset.d)); }));
        }
        c.a = a; grid.append(c.node);
        c.node.dataset.kind = d; if (a.heat) c.node.dataset.heat = a.heat; else delete c.node.dataset.heat;
        // the tile: the device's ANIMATION (default) or its ICON (tileArt: 'icon' — the action's own icon, else the device type's)
        const src = s.tileArt === 'icon' || a.anim === 'none' ? null : a.anim || autoAnim(a), tile = c.node.querySelector('.iq-rt__ni');
        if (src !== c.src || !c.host) {
          c.src = src; tile.replaceChildren();
          if (src && AN) { c.host = AN.render({ src, fit: 'contain', run: 'on', stopped: 'pause' }, { active: true }); tile.append(c.host); }
          else { c.host = null; tile.append(el('span', '', { 'data-mdi': /^(?:mdi|bi):[a-z0-9-]+$/.test(a.icon || '') ? a.icon : DOMAIN_ICON[d] || 'mdi:circle-outline' })); }
        }
        c.node.querySelector('.iq-rt__nn').textContent = a.label || a.name || a.entity;
        c.node.querySelector('.iq-rt__nst').textContent = (s.stateWords === 'long' ? a.detail : null) || a.state || 'On';
        if (can) { const sw = c.node.querySelector('.iq-rt__sw'); sw.setAttribute('aria-checked', 'true'); sw.setAttribute('aria-label', `${a.label || a.name}: turn off`); }
        if (isClim) {
          const pv = c.node.querySelector('.iq-rt__npv');
          if (!pv) { /* the "Thermostat ›" pill: no target shown here */ } else if (clim && clim.entity === a.entity) { th = clim; const tgt = thLocal ?? clim.target; pv.textContent = Number.isFinite(tgt) ? `${tgt.toFixed((clim.step || .5) < 1 ? 1 : 0)}°` : '—'; }
          else { const p = c.node.querySelector('.iq-rt__np'); if (p) p.hidden = true; }
        }
      });
      [...nowCards.keys()].forEach((k) => { if (!seen.has(k)) { nowCards.get(k).node.remove(); nowCards.delete(k); } });
      root.dataset.n = String(on.length);
    }
    const pend = new Set();
    function press(a) {
      if (a.demo) { const x = s.actions.find((y) => (y.id || '') === a.id || y.entity === a.entity); if (x) x.on = !x.on; render(); return; }
      if (typeof s.onRequest !== 'function' || pend.has(a.entity)) return;
      pend.add(a.entity); setTimeout(() => pend.delete(a.entity), 1500);
      s.onRequest(a.entity, a.control);
    }
    render();
    root.roomtile = { getState: () => ({ ...s }), setState(patch) { s = { ...s, ...(patch || {}) }; render(); } };
    return root;
  }
  function constraints(c) { return c && c.variant === 'scene' ? { minW: { desktop: 6, tablet: 6, mobile: 4 }, minH: 8 } : { minW: { desktop: 3, tablet: 3, mobile: 2 }, minH: 4 }; }
  global.MaisonRoomTile = { create, constraints, COLORS, ANIMS, autoAnim };
})(window);
