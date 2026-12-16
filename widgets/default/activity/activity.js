/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   Live Activity Widget V1 — what is ACTIVE in the home right now, as a stack of activity cards (Active Status mode).

   MaisonActivity.create(config) → HTMLElement (.iq-act), with el.activity = { getState(), setState(patch) }
   MaisonActivity.entry(e) → HTMLElement (.iq-act__entry)   the reusable ACTIVITY ENTRY (icon · title · status · detail · badge · value)

   config = {
     id, name, subtitle
     items:   LINKED (the HA binding): [{ id, entity, domain, name, text, detail, active, changed (ms), state: 'loading'|'missing'|'ready', available }]
              (Home Assistant's words — nothing is invented; "active" is decided by the binding from the condition you chose)
     demoItems: UNLINKED demo: the same shape, labelled Demo by the registry
     show:    'active' (default: only what is active) | 'all'
     order:   'list' (your order) | 'recent' (most recently changed first — Home Assistant's last_changed)
     max:     at most this many entries (1–20, default 6)
     emptyText, list (the shared expandable list), look per entry / per type / default:
     style:   { color?, icon?, background?: 'tint' | 'solid' | 'surface', badge? }        the widget default
     types:   [{ domain, color?, icon?, background?, badge? }]                            per entity TYPE (domain)
     entries: [{ entity, …, color?, icon?, background?, badge? }]                          per ENTITY (wins)
   }
   Precedence: the entity's own look > its type's look > the widget default. A tap opens Entity Details (the system surface); this
   widget never runs a Home Assistant action itself.
   ========================================================================== */
(function (global) {
  'use strict';
  const ICON = { light: 'mdi:lightbulb', switch: 'mdi:power-plug', fan: 'mdi:fan', climate: 'mdi:fire', binary_sensor: 'mdi:alert-circle-outline', sensor: 'mdi:gauge', media_player: 'mdi:music', cover: 'mdi:window-shutter',
    lock: 'mdi:lock', alarm_control_panel: 'mdi:shield-home', vacuum: 'mdi:robot-vacuum', input_boolean: 'mdi:toggle-switch', person: 'mdi:account', device_tracker: 'mdi:map-marker', water_heater: 'mdi:water-boiler', default: 'mdi:circle-medium' };
  const TOKENS = ['accent', 'accent-hot', 'light-warm', 'warning', 'success', 'info', 'cool', 'danger', 'purple', 'neutral'];
  const colour = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : TOKENS.includes(v) ? `var(--${v})` : null);
  const BG = ['tint', 'solid', 'surface'];

  /** the reusable ACTIVITY ENTRY (a future Studio element): plain text only, colours as tokens / #rrggbb */
  function entry(e = {}) {
    const li = document.createElement('li');
    li.className = 'iq-act__entry';
    li.dataset.bg = BG.includes(e.background) ? e.background : 'tint';
    li.dataset.active = String(!!e.active);
    if (e.state && e.state !== 'ready') li.dataset.state = e.state;
    const c = colour(e.color); if (c) li.style.setProperty('--iq-act-c', c);
    const b = document.createElement(e.onOpen ? 'button' : 'div');
    b.className = 'iq-act__btn';
    if (e.onOpen) { b.type = 'button'; b.dataset.iqControl = ''; b.addEventListener('click', (ev) => { ev.stopPropagation(); e.onOpen(); }); }
    const ic = document.createElement('span'); ic.className = 'iq-act__ic'; ic.setAttribute('aria-hidden', 'true');
    const id = typeof e.icon === 'string' && /^(?:mdi|bi):[a-z0-9-]{1,64}$/.test(e.icon) ? e.icon : ICON[e.domain] || ICON.default;
    ic.dataset.mdi = id; if (global.IniqIcons) global.IniqIcons.fill(ic);
    const tx = document.createElement('span'); tx.className = 'iq-act__tx';
    const t = document.createElement('b'); t.className = 'iq-act__title'; t.textContent = e.title || '';
    const s = document.createElement('span'); s.className = 'iq-act__status'; s.textContent = e.text || '';
    tx.append(t, s);
    if (e.detail) { const d = document.createElement('span'); d.className = 'iq-act__detail'; d.textContent = e.detail; tx.append(d); }
    b.append(ic, tx);
    if (e.badge) { const bd = document.createElement('span'); bd.className = 'iq-act__badge'; bd.textContent = String(e.badge).slice(0, 12); b.append(bd); }
    b.setAttribute('aria-label', [e.title, e.text, e.detail].filter(Boolean).join(', ') + (e.onOpen ? ' — details' : ''));
    li.append(b);
    return li;
  }

  /* ================================================================ PANEL (variant 'panel'): the home's live activity as a stack of cards, each shown
     only while it is happening, the most important first — config.rows:
       { kind: 'feature', entity, name, icon, color, sub: entity (its raw state), preset: true (the entity's preset after it), levels: a select
         (power bars), extra: { entity, label, unit }, page, weight }  — a filled card while the entity is heating (hvac_action) or on
       { kind: 'running', entity, name, icon, color, weight }          — "Running · since 16:57" while the entity is on
       { kind: 'lights', lights: [{ entity, name, room }], page, weight } — "5 lights on", the rooms, a chip per light (a tap turns it off)
       { kind: 'alerts', alerts: [{ entity, state, forMin, title, detail }], page, weight } — "1 alert" while one has lasted long enough
     A count in the header ("8 active"); "All quiet" when nothing is; "Connection lost" while Home Assistant does not answer. */
  function createPanel(config) {
    const s = { ...(config || {}) };
    const rows = (Array.isArray(s.rows) ? s.rows : []).filter((r) => r && typeof r.kind === 'string').slice(0, 12);
    const ID = /^[a-z_]+\.[a-z0-9_]+$/, ok = (id) => typeof id === 'string' && ID.test(id);
    const ids = new Set();
    rows.forEach((r) => { [r.entity, r.sub, r.levels, r.extra && r.extra.entity].forEach((x) => { if (ok(x)) ids.add(x); });
      (r.lights || []).forEach((l) => { if (l && ok(l.entity)) ids.add(l.entity); }); (r.alerts || []).forEach((a) => { if (a && ok(a.entity)) ids.add(a.entity); }); });
    const root = document.createElement('article');
    root.className = 'iq-actp'; root.dataset.variant = 'panel';
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    root.innerHTML = `<header class="iqap-head"><h2 class="iqap-title">${esc(s.name || 'Live activity')}</h2><span class="iqap-count" hidden></span></header><div class="iqap-list"></div>`;
    const list = root.querySelector('.iqap-list'), count = root.querySelector('.iqap-count');
    const HA = global.IniqHA, linked = !!(HA && HA.enabled && HA.enabled() && HA.subscribe);
    const st = new Map();
    const E = (id) => st.get(id) || null;
    const NA = ['unavailable', 'unknown'];
    const hhmm = (v) => { const d = v ? new Date(v) : null; return d && !Number.isNaN(d.getTime()) ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : ''; };
    const col = (c, d) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : d);
    const ic = (v, d) => (typeof v === 'string' && /^bi:[a-z0-9-]{1,40}$/.test(v) ? v.slice(3) : d);
    const go = (page) => { if (page) root.dispatchEvent(new CustomEvent('maison:action', { bubbles: true, detail: { action: { type: 'navigate', page }, meta: { source: 'activity' } } })); };
    function items() {
      const out = [];
      rows.forEach((r) => {
        const w = Number.isFinite(Number(r.weight)) ? Number(r.weight) : 50;
        if (r.kind === 'feature') {
          const e = E(r.entity); if (!e || e.available === false || NA.includes(e.state)) return;
          const a = e.attrs || {}, heating = e.domain === 'climate' ? a.hvac_action === 'heating' : e.state === 'on';
          if (!heating) return;
          const sub = ok(r.sub) && E(r.sub) ? String(E(r.sub).state) : (a.hvac_action ? String(a.hvac_action) : e.state);
          const preset = r.preset && a.preset_mode ? ` · ${a.preset_mode}` : '';
          const tgt = a.temperature ?? a.target_temperature;
          const lv = ok(r.levels) && E(r.levels) ? E(r.levels) : null, opts = lv && Array.isArray((lv.attrs || {}).options) ? lv.attrs.options : [];
          const lvl = lv ? opts.findIndex((o) => String(o) === String(lv.state)) + 1 : 0, n = opts.length || 5;
          const ex = r.extra && ok(r.extra.entity) && E(r.extra.entity) ? Number(E(r.extra.entity).state) : null;
          const flame = lvl > 0 ? `<span class="iqap-flame" aria-label="Power ${lvl} of ${n}">${Array.from({ length: n }, (_, i) => `<i class="${i < lvl ? 'is-on' : ''}" style="height:${40 + (60 * i) / Math.max(1, n - 1)}%"></i>`).join('')}</span><span>Power ${lvl}</span>` : '';
          const extra = Number.isFinite(ex) ? `<span>${esc((r.extra.label || '').trim())} ${Math.round(ex)}${esc(r.extra.unit ?? '°')}</span>` : '';
          out.push({ w, html: `<button type="button" class="iqap-item is-feature" data-page="${esc(r.page || '')}" style="--accent:${col(r.color, '#ff8a2b')}"><span class="iqap-orb"><i class="bi bi-${ic(r.icon, 'fire')}"></i></span>
            <span class="iqap-text"><span class="iqap-t">${esc(r.name || e.name)}</span><span class="iqap-s">${esc(sub)}${esc(preset)}</span></span><span class="iqap-v">${tgt ?? '—'}<small>° target</small></span>
            ${flame || extra ? `<span class="iqap-meta">${flame}${flame && extra ? '<span class="iqap-sep"></span>' : ''}${extra}</span>` : ''}</button>` });
        } else if (r.kind === 'running') {
          const e = E(r.entity); if (!e || e.state !== 'on') return;
          out.push({ w, html: `<div class="iqap-item" style="--accent:${col(r.color, '#2fc0ff')}"><span class="iqap-orb"><i class="bi bi-${ic(r.icon, 'activity')}"></i></span>
            <span class="iqap-text"><span class="iqap-t">${esc(r.name || e.name)}</span><span class="iqap-s">Running · since ${esc(hhmm(e.changed))}</span></span><span></span></div>` });
        } else if (r.kind === 'lights') {
          const on = (r.lights || []).filter((l) => l && E(l.entity) && E(l.entity).state === 'on');
          if (!on.length) return;
          const rooms = [...new Set(on.map((l) => l.room).filter(Boolean))];
          out.push({ w, lights: on.length, html: `<div class="iqap-item" style="--accent:${col(r.color, '#ffc83d')}"><span class="iqap-orb"><i class="bi bi-lightbulb-fill"></i></span>
            <span class="iqap-text"><span class="iqap-t">${on.length} light${on.length === 1 ? '' : 's'} on</span><span class="iqap-s">${esc(rooms.join(' · '))}</span></span>
            ${r.page ? `<button type="button" class="iqap-badge" data-page="${esc(r.page)}" data-iq-control>Lights</button>` : '<span></span>'}
            <span class="iqap-chips">${on.slice(0, 6).map((l) => `<button type="button" class="iqap-chip" data-off="${esc(l.entity)}" data-iq-control title="Turn off" aria-label="Turn off ${esc(l.name || l.entity)}"><i class="bi bi-lightbulb-fill"></i>${esc(l.name || l.entity)}</button>`).join('')}</span></div>` });
        } else if (r.kind === 'alerts') {
          const now = Date.now(), due = (r.alerts || []).filter((a) => { const e = a && E(a.entity); return e && String(e.state) === String(a.state ?? 'on') && (!a.forMin || now - Date.parse(e.changed || 0) >= a.forMin * 60000); });
          if (!due.length) return;
          out.push({ w, html: `<button type="button" class="iqap-item is-alert" data-page="${esc(r.page || '')}"><span class="iqap-orb"><i class="bi bi-bell-fill"></i></span>
            <span class="iqap-text"><span class="iqap-t">${due.length} alert${due.length === 1 ? '' : 's'}</span><span class="iqap-s">${esc(due[0].title || '')}${due[0].detail ? ` · ${esc(due[0].detail)}` : ''}</span></span><span class="iqap-badge">Review</span></button>` });
        }
      });
      return out.sort((a, b) => b.w - a.w);
    }
    let last = '';
    function render() {
      const status = HA && HA.status ? HA.status().state : 'demo', lost = linked && ['ha_unavailable', 'offline'].includes(status);
      const it = items();
      const html = lost ? '<div class="iqap-empty"><span class="iqap-eorb" style="color:#ff8a8a"><i class="bi bi-wifi-off"></i></span><strong>Connection lost</strong><span>Live activity returns when Home Assistant is reachable again.</span></div>'
        : !it.length ? '<div class="iqap-empty"><span class="iqap-eorb"><i class="bi bi-moon-stars"></i></span><strong>All quiet</strong><span>No lights, heating, appliances or media are on right now.</span></div>'
          : it.map((x) => x.html).join('');
      if (html !== last) { list.innerHTML = html; last = html; }
      const n = it.length + Math.max(0, ((it.find((x) => x.lights) || {}).lights || 1) - 1);
      count.hidden = lost || !it.length; count.textContent = `${n} active`;
    }
    root.addEventListener('click', (e) => {
      const off = e.target.closest('[data-off]');
      if (off) { e.stopPropagation(); if (linked && HA.call) { off.disabled = true; HA.call(off.dataset.off, 'turn_off').finally(() => { off.disabled = false; }); } return; }
      const pg = e.target.closest('[data-page]'); if (pg && pg.dataset.page) { e.stopPropagation(); go(pg.dataset.page); }
    });
    if (linked) { ids.forEach((id) => HA.subscribe(id, (e) => { st.set(id, e); render(); })); if (HA.onStatus) HA.onStatus(() => render()); }
    render();
    setInterval(() => { if (root.isConnected) render(); }, 60000);
    root.activity = { getState: () => ({ shown: list.children.length }), setState() { render(); } };
    return root;
  }

  function create(config) {
    if (config && config.variant === 'panel') return createPanel(config);
    let s = { ...(config || {}) };
    const root = document.createElement('article');
    root.className = 'iq-act';
    root.setAttribute('role', 'group');
    if (s.id) root.dataset.iqActId = s.id;
    root.innerHTML = '<header class="iq-act__head"><div class="iq-act__ids"><h3 class="iq-act__name"></h3><p class="iq-act__sub"></p></div><span class="iq-act__count"></span></header><ul class="iq-act__list"></ul><p class="iq-act__empty" hidden></p>';
    const $ = (q) => root.querySelector(q);
    const list = $('.iq-act__list');
    const details = (it) => root.dispatchEvent(new CustomEvent('maison:action', { bubbles: true, detail: { action: { type: 'details', entity: it.entity, info: [], label: it.name }, meta: { source: 'activity' }, widget: 'details' } }));
    /** the look of one item: the entity's own > its type's > the widget default */
    function lookOf(it) {
      const own = (Array.isArray(s.entries) ? s.entries : []).find((x) => x && x.entity === it.entity) || {};
      const type = (Array.isArray(s.types) ? s.types : []).find((x) => x && x.domain === it.domain) || {};
      const def = s.style || {};
      const pick = (k) => (own[k] !== undefined && own[k] !== '' ? own[k] : type[k] !== undefined && type[k] !== '' ? type[k] : def[k]);
      return { color: pick('color'), icon: pick('icon'), background: pick('background'), badge: pick('badge') };
    }
    let drawn = false;
    function render() {
      $('.iq-act__name').textContent = s.name || 'Live activity';
      $('.iq-act__sub').textContent = s.subtitle || ''; $('.iq-act__sub').hidden = !s.subtitle;
      const all = Array.isArray(s.items) ? s.items : Array.isArray(s.demoItems) ? s.demoItems : [];
      let rows = s.show === 'all' ? all.slice() : all.filter((x) => x.active);
      if (s.order === 'recent') rows.sort((a, b) => (b.changed || 0) - (a.changed || 0));
      const max = Math.min(20, Math.max(1, Math.round(Number(s.max) || 6)));
      rows = rows.slice(0, max);
      const nActive = all.filter((x) => x.active).length;
      $('.iq-act__count').textContent = `${nActive} active`; $('.iq-act__count').hidden = !all.length;
      /* ENTER / LEAVE: an entry that was not shown before slides in; one that is no longer shown fades out and folds away (matched by its
         entity, so an entry that only changed is redrawn in place, without moving). Not on the first draw; none with reduced motion. */
      const keyOf = (it) => String(it.entity || it.name || ''), was = new Map(), leaving = [];
      [...list.children].forEach((n, i) => { if (n.dataset.leaving !== undefined) leaving.push([i, n]); else was.set(n.dataset.key, i); });
      const next = rows.map((it) => {
        const L = lookOf(it);
        const text = it.state === 'loading' ? 'Loading…' : it.state === 'missing' ? 'Not found' : it.text;
        const el = entry({ title: it.name, text, detail: it.detail, active: it.active, state: it.state, domain: it.domain, color: L.color, icon: L.icon, background: L.background, badge: L.badge,
          onOpen: it.entity && !it.demo ? () => details(it) : null });
        el.dataset.key = keyOf(it);
        if (drawn && !was.has(el.dataset.key)) { el.classList.add('is-in'); el.addEventListener('animationend', () => el.classList.remove('is-in'), { once: true }); }
        return el;
      });
      const keep = new Set(next.map((n) => n.dataset.key)), old = [...list.children];
      if (drawn) was.forEach((i, k) => { if (!keep.has(k)) { const n = old[i]; n.dataset.leaving = ''; n.removeAttribute('data-key'); n.setAttribute('aria-hidden', 'true');
        n.querySelectorAll('button').forEach((b) => { b.tabIndex = -1; }); leaving.push([i, n]); setTimeout(() => n.remove(), 420); } });
      list.replaceChildren(...next);
      leaving.sort((a, b) => a[0] - b[0]).forEach(([i, n]) => list.insertBefore(n, list.children[i] || null));
      drawn = true;
      const empty = $('.iq-act__empty');
      empty.hidden = rows.length > 0;
      empty.textContent = s.emptyText || (all.length ? 'Nothing active right now.' : 'No entities yet — add them in the widget’s settings.');
      if (global.IniqExpand) global.IniqExpand.apply(list, s.list || {});
      root.dataset.count = String(rows.length);
      root.setAttribute('aria-label', `${s.name || 'Live activity'}: ${nActive} active${rows.length ? ` — ${rows.map((r) => `${r.name} ${r.text || ''}`).join(', ')}` : ''}`);
    }
    if (global.MaisonFit) global.MaisonFit.observe(root, { arrange: (w) => (w >= 360 ? 'wide' : 'narrow') });
    render();
    root.activity = {
      getState: () => ({ items: (s.items || s.demoItems || []).map((x) => ({ entity: x.entity, active: !!x.active, text: x.text })) }),
      /** External update (Home Assistant). Never sends anything. */
      setState(patch = {}) { s = { ...s, ...patch }; render(); },
    };
    return root;
  }

  function constraints() { return { minW: { desktop: 3, tablet: 3, mobile: 2 }, minH: 3 }; }

  global.MaisonActivity = { create, constraints, entry };
})(window);
