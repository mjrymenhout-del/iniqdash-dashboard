/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   Calendar Widget V2 — one or SEVERAL calendars merged in one card, each with its own colour and name.

   MaisonCalendar.create(config) → HTMLElement (.ca), with el.calendar = { getState(), setState(patch) }

   config = {
     id, name:   'Family'
     view:       'agenda' (default: the next event large, then a short list) | 'list' (days grouped) | 'day' | 'week' | 'month'
     sources:    [{ key, label, color, ok (bool), message? }]   the calendars (LINKED: from the binding; DEMO: config.demoSources)
     events:     [{ title, start, end?, location?, description?, allDay?, src? }]   start/end: Date or ISO; src = a source key
                 (all-day: end is exclusive — the midnight after the last day; an event may span several days)
     items:      LINKED (bindMany) { sources, events, message } — merged into the state
     message:    a line shown instead of "No upcoming events" (e.g. "Loading events…")
     days:       days ahead in the list view (1–62, default 14)
     weekStart:  '' (from the language) | '1' Monday | '0' Sunday | '6' Saturday
     dayStart, dayEnd: first / last hour of the day and week views (0–23 / 1–24; default 7 → 22)
     legend:     true (default) — the calendars as chips; a tap shows / hides that calendar on this screen
     now:        optional Date/ISO (demo determinism)    locale: 'en-GB'    hour12: false    available: true
     onRange(w): LINKED — the widget asks for the days it shows: { from: 'YYYY-MM-DD', days: 1–62 } (null: the default window)
   }
   One calendar that fails never hides the others: its chip says so and the rest are shown. Overlapping timed events sit side by side
   in the day and week views. A tap on an event opens its details inside the card (Escape or the close button returns).
   ========================================================================== */
(function (global) {
  'use strict';

  const PALETTE = ['#5b8def', '#e8697d', '#3fb68b', '#f2a93b', '#a37cf0', '#36b9cc', '#ef7f4c', '#8aa0b8'];
  const toDate = (v) => { if (v === null || v === undefined || v === '') return null; const d = v instanceof Date ? new Date(v.getTime()) : new Date(v); return Number.isNaN(d.getTime()) ? null : d; };
  const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const sod = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const VIEWS = ['agenda', 'list', 'day', 'week', 'month'];
  const VIEW_LABEL = { agenda: 'Next', list: 'List', day: 'Day', week: 'Week', month: 'Month' };

  /** the first day of the week from the language (Intl weekInfo where the browser has it), else Monday */
  function autoWeekStart(locale) {
    try { const l = new Intl.Locale(locale); const w = l.weekInfo || (l.getWeekInfo && l.getWeekInfo()); if (w && w.firstDay) return w.firstDay % 7; } catch (e) { /* older browser */ }
    return 1;
  }

  /** timed events of ONE day → [{ e, lane, lanes }] — overlapping events share the width side by side */
  function lanes(list) {
    const out = [];
    let group = [], end = -Infinity;
    const flush = () => {
      const cols = [];
      group.forEach((x) => { let i = cols.findIndex((t) => t <= x.s); if (i < 0) { i = cols.length; cols.push(0); } cols[i] = x.f; x.lane = i; });
      group.forEach((x) => { x.lanes = cols.length; out.push(x); });
      group = []; end = -Infinity;
    };
    list.slice().sort((a, b) => a.s - b.s || b.f - a.f).forEach((x) => { if (x.s >= end) flush(); group.push(x); end = Math.max(end, x.f); });
    flush();
    return out;
  }

  /** LINKED (bindMany): config.items = { sources, events, message, available } replaces the demo agenda AND its fixed demo clock */
  function linkedPatch(p) {
    if (!p.items || typeof p.items !== 'object') return p;
    const o = { ...p, sources: p.items.sources, events: p.items.events, message: p.items.message, available: p.items.available !== false, now: undefined, demoSources: undefined };
    delete o.items;
    return o;
  }

  /* ================================================================ CAROUSEL (view 'carousel'): the coming events as full-card slides — one at a
     time, cross-fading every few seconds (paused while the pointer is over it, when the page is hidden, or for one event): each slide its
     KIND (birthday · a waste collection — household, organic, PMC, paper — · holiday · work · appointment) with that kind's animated
     background (balloons and confetti, a bin whose lid lifts, falling leaves, rising bubbles, boxes, sparkles, a clock), its icon in a
     glowing orb, the kind's name with a Reminder badge on its day, the title, when, and the calendar's name; a counter, arrows and dots.
     The kind: the calendar's own (calendars[].type) or found in the title ("General Waste" → household waste), else an appointment.
     config: cycle (s, 3–60, default 7), daysAhead (1–62, default 60), max (1–24, default 12), roomTab (a tab of the tabbed container around
     it: a "Room" button that shows it), types (your own: [{ id, label, icon, accent, match: [words] }] first) */
  const EV_TYPES = [
    { id: 'birthday', label: 'Birthday', icon: 'bi:cake2', accent: '#ff6fae', match: ['birthday', 'bday', 'anniversaire', 'verjaardag', 'jarig', 'geburtstag', 'cumpleanos'], remind: [[-1, '08:00'], [0, '07:00']] },
    { id: 'pmc', label: 'PMC collection', icon: 'bi:recycle', accent: '#2fc0ff', match: ['pmc', 'pmd', 'p+md', 'plastic bottles'], remind: [[0, '06:00']] },
    { id: 'cardboard', label: 'Paper & cardboard', icon: 'bi:box-seam', accent: '#d9a066', match: ['papier', 'carton', 'karton', 'cardboard', 'paper waste', 'oud papier'], remind: [[0, '06:00']] },
    { id: 'organic', label: 'Organic waste', icon: 'leaf', accent: '#3ce06a', match: ['gft', 'organi', 'biodechet', 'bio-dechet', 'dechets verts', 'vegetaux', 'groenafval', 'tuinafval', 'compost', 'green waste', 'garden waste', 'food waste'], remind: [[0, '06:00']] },
    { id: 'household', label: 'Household waste', icon: 'bi:trash3', accent: '#9aa3b2', match: ['restafval', 'residu', 'ordures', 'huisvuil', 'household', 'menager', 'tout-venant', 'general waste', 'grijze container'], remind: [[0, '06:00']] },
    { id: 'holiday', label: 'Holiday', icon: 'bi:flag', accent: '#ffc83d', match: ['jour ferie', 'feestdag', 'public holiday', 'bank holiday'], remind: [[0, '07:00']] },
    { id: 'work', label: 'Work appointment', icon: 'bi:briefcase', accent: '#5ed7ff', match: ['rdv', 'rendez-vous', 'meeting', 'reunion', 'vergadering', 'client', 'klant'], remind: [[-1, '08:00'], [0, '07:00']] },
    { id: 'appointment', label: 'Appointment', icon: 'bi:calendar-event', accent: '#ff8a2b', match: [], remind: [[0, '07:00']] },
  ];
  const EV_BG = ['birthday', 'pmc', 'cardboard', 'organic', 'household', 'holiday', 'appointment'];
  const LEAF = '<svg viewBox="0 0 24 24"><path d="M20.5 3.5c-7.6.1-13.4 2.9-15 9.7-.4 1.9-.2 3.7.5 5.2L4 20.4l1.1 1.1 2-2c1.5.7 3.3.9 5.2.5 6.8-1.6 9.6-7.4 9.7-15 0-.8-.7-1.5-1.5-1.5z"/></svg>';
  const bits = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  const BG = {
    birthday: () => `<span class="evb-glow"></span><svg class="evb-balloons" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">
      <g class="bl"><path d="M62 50 q-3 12 1 24 q3 10 -1 22" /><ellipse cx="62" cy="36" rx="10" ry="13" fill="#ff5fa2"/><ellipse cx="58.5" cy="31" rx="2.6" ry="4" fill="#fff" opacity=".35"/></g>
      <g class="bl"><path d="M78 44 q3 12 -1 24 q-3 12 1 30" /><ellipse cx="78" cy="30" rx="9" ry="12" fill="#ffc83d"/><ellipse cx="75" cy="25" rx="2.3" ry="3.6" fill="#fff" opacity=".35"/></g>
      <g class="bl"><path d="M91 54 q-2 12 1 22 q2 12 -1 22" /><ellipse cx="91" cy="41" rx="8" ry="11" fill="#5ed7ff"/><ellipse cx="88.5" cy="37" rx="2" ry="3.2" fill="#fff" opacity=".35"/></g></svg>
      ${bits(12, (i) => `<i class="evb-cf" style="--x:${48 + ((i * 37) % 50)}%;--d:${-(i * 0.73).toFixed(2)}s;--t:${(5 + (i % 4)).toFixed(1)}s;--c:${['#ff5fa2', '#ffc83d', '#5ed7ff', '#3ce06a', '#c04bff'][i % 5]};--r:${(i * 47) % 180}deg"></i>`)}
      <svg class="evb-candles" viewBox="0 0 60 40" preserveAspectRatio="xMidYMax meet">${[12, 30, 48].map((x, i) => `<rect x="${x - 2.5}" y="18" width="5" height="22" rx="1.2" fill="${['#ff8fc0', '#ffe08a', '#9fe6ff'][i]}"/><ellipse class="fl" style="--d:${-i * 0.35}s" cx="${x}" cy="13" rx="2.4" ry="4.6" fill="#ffb347"/>`).join('')}</svg>`,
    pmc: () => `<span class="evb-glow"></span><i class="bi bi-recycle evb-big"></i>${bits(5, (i) => `<i class="evb-bub" style="--x:${55 + i * 9}%;--d:${-(i * 1.3).toFixed(1)}s;--t:${(7 + i).toFixed(0)}s;--s:${0.6 + (i % 3) * 0.3}"></i>`)}`,
    cardboard: () => `<span class="evb-glow"></span><svg class="evb-boxes" viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet">
      ${[[52, 62, 22, 0], [74, 58, 26, 1], [62, 30, 20, 2]].map(([x, y, z, i]) => `<g class="bx" style="--d:${-i * 0.9}s"><rect x="${x}" y="${y}" width="${z}" height="${z * 0.8}" rx="1.5" fill="#b9864f"/><path d="M${x} ${y + 4} h${z} M${x + z / 2} ${y} v${z * 0.8}" stroke="#8c6236" stroke-width="1.2"/><rect x="${x + z / 2 - 2}" y="${y}" width="4" height="${z * 0.8}" fill="#d9b07a" opacity=".5"/></g>`).join('')}</svg>`,
    organic: () => `<span class="evb-glow"></span>${bits(7, (i) => `<span class="evb-lf" style="--x:${45 + ((i * 29) % 55)}%;--d:${-(i * 1.7).toFixed(1)}s;--t:${(9 + (i % 3) * 2).toFixed(0)}s;--s:${(0.8 + (i % 3) * 0.35).toFixed(2)};--c:${['#3ce06a', '#8ff12e', '#2fb85a'][i % 3]}">${LEAF}</span>`)}`,
    household: () => `<span class="evb-glow"></span><svg class="evb-bin" viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet">
      <g class="lid"><rect x="58" y="26" width="34" height="6" rx="2" fill="#7d8594"/><rect x="70" y="21" width="10" height="5" rx="1.5" fill="#7d8594"/></g>
      <path d="M61 34 h28 l-3 50 h-22 z" fill="#5c6371"/><path d="M68 40 v38 M75 40 v38 M82 40 v38" stroke="#7d8594" stroke-width="2"/></svg>`,
    holiday: () => `<span class="evb-glow"></span>${bits(9, (i) => `<i class="evb-sp" style="--x:${50 + ((i * 31) % 46)}%;--y:${10 + ((i * 23) % 75)}%;--d:${-(i * 0.6).toFixed(1)}s;--s:${(0.6 + (i % 3) * 0.4).toFixed(1)}"></i>`)}`,
    appointment: () => `<span class="evb-glow"></span><span class="evb-sweep"></span><svg class="evb-clock" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">
      <circle cx="76" cy="50" r="20" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="1.5"/>
      ${bits(12, (i) => `<line x1="76" y1="${i % 3 ? 32.5 : 31.5}" x2="76" y2="34" stroke="rgba(255,255,255,.35)" stroke-width="${i % 3 ? 0.8 : 1.4}" transform="rotate(${i * 30} 76 50)"/>`)}
      <line x1="76" y1="50" x2="76" y2="40" stroke="rgba(255,255,255,.55)" stroke-width="2" stroke-linecap="round" transform="rotate(-60 76 50)"/>
      <line class="mh" x1="76" y1="50" x2="76" y2="34.5" stroke="#ff8a2b" stroke-width="1.4" stroke-linecap="round"/><circle cx="76" cy="50" r="1.8" fill="#ff8a2b"/></svg>`,
  };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fold = (t) => String(t || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  const ICON_OK = /^(?:bi|mdi):[a-z0-9-]{1,64}$|^leaf$/;
  const COLOR_OK = /^#[0-9a-f]{6}$/i;
  const orbIcon = (ic) => (ic === 'leaf' ? LEAF.replace('<svg ', '<svg class="evc-leaf" ') : ic.startsWith('bi:') ? `<i class="bi bi-${ic.slice(3)}"></i>` : `<span data-mdi="${esc(ic)}"></span>`);
  function createCarousel(config) {
    let s = linkedPatch({ available: true, locale: 'en-GB', events: [], ...(config || {}) });
    const root = document.createElement('article');
    root.className = 'ca-car'; root.dataset.view = 'carousel'; root.dataset.layout = s.layout === 'row' ? 'row' : 'stack';
    // no layout chosen: by the screen — stacked on a desktop screen (a tall hero beside the other columns), a row on a tablet or a phone (and on
    // any card clearly wider than tall)
    if (s.layout !== 'row' && s.layout !== 'stack' && typeof ResizeObserver === 'function') new ResizeObserver(([en]) => { const r = en.contentRect; if (!r.width || !r.height) return;
      const bp = (root.closest('[data-bp]') || {}).dataset?.bp; root.dataset.layout = r.width / r.height >= 1.5 || (bp && bp !== 'desktop') ? 'row' : 'stack'; }).observe(root);
    root.setAttribute('aria-roledescription', 'carousel'); root.setAttribute('aria-label', s.name || 'Calendar events');
    let i = 0, sig = null, list = [], timer = 0, hover = false;
    const fmt = {}, f = (k, o) => (fmt[`${s.locale}|${k}`] ||= new Intl.DateTimeFormat(s.locale, o));
    const nowOf = () => toDate(s.now) || new Date();
    const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
    const types = () => [...(Array.isArray(s.types) ? s.types.filter((t) => t && typeof t.id === 'string') : []), ...EV_TYPES];
    const typeOf = (e, src) => {
      const all = types(), own = src && src.type && all.find((t) => t.id === src.type);
      if (own) return own;
      const t = fold(e.title);
      return all.find((x) => Array.isArray(x.match) && x.match.some((w) => w && t.includes(fold(w)))) || all.find((x) => x.id === 'appointment');
    };
    const time = (d) => f('t', { hour: '2-digit', minute: '2-digit', hour12: !!s.hour12 }).format(d);
    function dayWord(e, now) {
      const a = sod(e.start), d = Math.round((a - sod(now)) / 86400000), ongoing = e.start <= now && (e.end || e.start) > now;
      return ongoing || d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : f('dl', { weekday: 'long', day: 'numeric', month: 'short' }).format(e.start);
    }
    const timeWord = (e) => (e.allDay ? 'All day' : e.end ? `${time(e.start)}–${time(e.end)}` : time(e.start));
    /** a Reminder while one of the kind's reminder times has passed and the event has not ended (a day before at 08:00, the day at 07:00…) */
    function due(e, t, now) {
      const end = e.end || e.start;
      return (t.remind || [[0, '07:00']]).some(([dd, hm]) => { const [h, m] = String(hm).split(':').map(Number); const at = addDays(sod(e.start), dd); at.setHours(h || 0, m || 0, 0, 0); return now >= at && now < end; });
    }
    function events(now) {
      const src = new Map((Array.isArray(s.sources) ? s.sources : []).map((x, k) => [String(x.key ?? k), x]));
      const until = addDays(sod(now), num(s.daysAhead, 1, 62, 60) + 1);
      return (s.events || []).map((e) => ({ ...e, title: String(e.title ?? '').trim() || '(No title)', start: toDate(e.start), end: toDate(e.end), src: e.src !== undefined ? String(e.src) : null }))
        .filter((e) => e.start && (e.end || e.start) > now && e.start < until)
        .map((e) => (e.allDay && !e.end ? { ...e, end: addDays(sod(e.start), 1) } : e))
        .sort((a, b) => a.start - b.start || (b.allDay - a.allDay) || a.title.localeCompare(b.title))
        .slice(0, num(s.max, 1, 24, 12))
        .map((e) => { const cal = src.get(e.src) || {}, t = typeOf(e, cal); return { ...e, cal, type: t }; });
    }
    function slide(e, k, n, now) {
      const t = e.type, theme = EV_BG.includes(t.id) ? t.id : 'appointment', ac = COLOR_OK.test(t.accent || '') ? t.accent : '#ff8a2b', ic = ICON_OK.test(t.icon || '') ? t.icon : 'bi:calendar-event';
      return `<div class="evc-slide${k === i ? ' is-active' : ''}" style="--ac:${ac}" role="group" aria-roledescription="slide" aria-label="${k + 1} of ${n}: ${esc(e.title)}" tabindex="${k === i ? 0 : -1}">
        <div class="evbg t-${theme}" aria-hidden="true">${BG[theme]()}</div><div class="evc-shade"></div>
        <div class="evc-body"><span class="evc-orb">${orbIcon(ic)}</span><div class="evc-text"><span class="evc-type">${esc(t.label)}<em class="evc-due"${due(e, t, now) ? '' : ' hidden'}>Reminder</em></span>
          <b class="evc-title">${esc(e.title)}</b><span class="evc-when"><i class="bi bi-clock"></i><span>${esc(dayWord(e, now))}</span> · ${esc(timeWord(e))}</span>
          <small class="evc-cal">${esc(e.cal.label || '')}${e.location ? ` · ${esc(e.location)}` : ''}</small></div></div></div>`;
    }
    /* REMINDERS (config.reminders): when an event's reminder time comes (its kind's: a waste collection on its day at 06:00, a birthday the day
       before at 08:00…), one notification — once per event and reminder on this screen (remembered until the event ends) */
    const remKey = 'iq-cal-reminders';
    function remind(list, now) {
      if (s.reminders !== true || !root.isConnected) return;
      let seen = {}; try { seen = JSON.parse(localStorage.getItem(remKey) || '{}') || {}; } catch (e) { seen = {}; }
      const t0 = now.getTime(); Object.keys(seen).forEach((k) => { if (seen[k] < t0) delete seen[k]; });
      // the newest notification sits at the edge: the reminders are raised last-first, so they read in the calendar's own order
      list.slice().reverse().forEach((e) => (e.type.remind || []).forEach(([dd, hm], k) => {
        const [h, m] = String(hm).split(':').map(Number), at = addDays(sod(e.start), dd); at.setHours(h || 0, m || 0, 0, 0);
        const end = (e.end || e.start).getTime(), key = `${e.title}|${e.start.getTime()}|${k}`;
        if (now < at || t0 >= end || seen[key]) return;
        if (t0 - at.getTime() > 12 * 3600000 && dd === 0 && !e.allDay) return;     // a timed event's old reminder: not shown late
        seen[key] = end;
        root.dispatchEvent(new CustomEvent('maison:notify', { bubbles: true, detail: { config: { title: e.title, message: `${dayWord(e, now)} · ${timeWord(e)}`, detail: e.type.label,
          icon: ICON_OK.test(e.type.icon || '') && e.type.icon !== 'leaf' ? e.type.icon : e.type.id === 'organic' ? 'mdi:leaf' : 'bi:calendar-event', accent: COLOR_OK.test(e.type.accent || '') ? e.type.accent : '#ff8a2b', kind: 'calendar', duration: 7 } } }));
      }));
      try { localStorage.setItem(remKey, JSON.stringify(seen)); } catch (e) { /* not available */ }
    }
    function render() {
      const now = nowOf();
      const next = events(now);
      setTimeout(() => remind(next, now), 400);
      const key = next.map((e) => `${e.title}|${e.start.getTime()}|${e.type.id}|${e.cal.label}`).join('§');
      if (key === sig) { paintLabels(now); return; }
      const cur = list[i]; sig = key; list = next;
      const keep = cur ? list.findIndex((e) => e.title === cur.title && e.start.getTime() === cur.start.getTime()) : -1;
      i = keep >= 0 ? keep : 0;
      const n = list.length;
      root.dataset.count = String(n);
      if (!n) { root.innerHTML = `<div class="evc-empty"><i class="bi bi-calendar-check"></i><span>${esc(s.message || 'No upcoming events')}</span></div>${roomBtn()}`; arm(); return; }
      root.innerHTML = `<div class="evc-slides">${list.map((e, k) => slide(e, k, n, now)).join('')}</div>
        <div class="evc-top"><span class="evc-count" aria-live="polite"><b>${i + 1}</b> of ${n}</span>
          ${n > 1 ? '<button type="button" class="evc-btn" data-step="-1" data-iq-control aria-label="Previous event"><i class="bi bi-chevron-left"></i></button><button type="button" class="evc-btn" data-step="1" data-iq-control aria-label="Next event"><i class="bi bi-chevron-right"></i></button>' : ''}
          ${roomBtn()}</div>
        ${n > 1 ? `<div class="evc-dots" aria-hidden="true">${list.map((_, k) => `<i class="${k === i ? 'is-on' : ''}"></i>`).join('')}</div>` : ''}
        <span class="evc-hint" aria-hidden="true"><i class="bi bi-arrows-fullscreen"></i></span>`;
      if (global.IniqIcons) global.IniqIcons.fill(root);
      arm();
    }
    const roomBtn = () => (typeof s.roomTab === 'string' && s.roomTab ? '<button type="button" class="evc-room" data-room data-iq-control title="Show the room card"><i class="bi bi-house"></i><span>Room</span></button>' : '');
    function paintLabels(now) {
      root.querySelectorAll('.evc-slide').forEach((el, k) => { const e = list[k]; if (!e) return; const d = el.querySelector('.evc-when > span'); const w = dayWord(e, now); if (d && d.textContent !== w) d.textContent = w; el.querySelector('.evc-due').hidden = !due(e, e.type, now); });
    }
    function go(k) {
      const n = list.length; if (!n) return;
      i = ((k % n) + n) % n;
      root.querySelectorAll('.evc-slide').forEach((el, x) => { el.classList.toggle('is-active', x === i); el.tabIndex = x === i ? 0 : -1; });
      root.querySelectorAll('.evc-dots i').forEach((el, x) => el.classList.toggle('is-on', x === i));
      const pos = root.querySelector('.evc-count b'); if (pos) pos.textContent = String(i + 1);
      arm();
    }
    const cycle = () => num(s.cycle, 3, 60, 7) * 1000;
    function arm() {
      clearTimeout(timer);
      const reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (list.length < 2 || hover || document.hidden || reduced || !root.isConnected && root.dataset.seen) return;
      timer = setTimeout(() => { if (!root.isConnected) { if (root.dataset.seen) return; arm(); return; } root.dataset.seen = '1'; go(i + 1); }, cycle());
    }
    root.addEventListener('click', (e) => {
      const st = e.target.closest('[data-step]'); if (st) { e.stopPropagation(); go(i + Number(st.dataset.step)); return; }
      if (e.target.closest('[data-room]')) { e.stopPropagation(); const tabs = root.closest('.mtabs'); if (tabs && tabs.tabs) tabs.tabs.select(s.roomTab); }
    });
    root.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); } });
    root.addEventListener('pointerenter', () => { hover = true; arm(); });
    root.addEventListener('pointerleave', () => { hover = false; arm(); });
    document.addEventListener('visibilitychange', () => { root.classList.toggle('is-hidden-page', document.hidden); arm(); });
    if (typeof s.onRange === 'function') s.onRange({ from: ymd(sod(nowOf())), days: num(s.daysAhead, 1, 62, 60) });
    render();
    const tick = setInterval(() => { if (!root.isConnected && root.dataset.seen) { clearInterval(tick); clearTimeout(timer); return; } render(); }, 60000);
    root.calendar = { getState: () => ({ view: 'carousel', upcoming: list.length, index: i }), setState(patch) { s = { ...s, ...linkedPatch({ ...(patch || {}) }) }; render(); }, go };
    return root;
  }

  /* ================================================================ DATES (view 'dates'): the next few events as rows — a date block (weekday · day ·
     month), the title, its time, and how soon ("now", "tomorrow", "in 3 days"). config: count (1–8, default 2), daysAhead (default 60) */
  function createDates(config) {
    let s = linkedPatch({ available: true, locale: 'en-GB', events: [], ...(config || {}) });
    const root = document.createElement('article');
    root.className = 'ca-dates'; root.dataset.view = 'dates';
    const fmt = {}, f = (k, o) => (fmt[`${s.locale}|${k}`] ||= new Intl.DateTimeFormat(s.locale, o));
    const nowOf = () => toDate(s.now) || new Date();
    const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
    const time = (d) => f('t', { hour: '2-digit', minute: '2-digit', hour12: !!s.hour12 }).format(d);
    function rel(e, now) {
      if (e.start <= now && (e.end || e.start) > now) { const last = e.end ? new Date(e.end.getTime() - 1) : e.start; return e.allDay && dayKey(last) !== dayKey(e.start) ? `until ${f('dw', { weekday: 'short' }).format(last)}` : 'now'; }
      const d = Math.round((sod(e.start) - sod(now)) / 86400000);
      return d === 0 ? 'today' : d === 1 ? 'tomorrow' : d < 7 ? `in ${d} days` : d < 14 ? 'next week' : `in ${Math.round(d / 7)} weeks`;
    }
    function when(e) {
      if (e.allDay) { const last = e.end ? new Date(e.end.getTime() - 1) : e.start; return dayKey(last) !== dayKey(e.start) ? `All day · ${e.start.getDate()} ${f('mo', { month: 'short' }).format(e.start)} – ${last.getDate()} ${f('mo', { month: 'short' }).format(last)}` : 'All day'; }
      return e.end ? `${time(e.start)} – ${time(e.end)}` : time(e.start);
    }
    function render() {
      const now = nowOf(), until = addDays(sod(now), num(s.daysAhead, 1, 62, 60) + 1);
      const list = (s.events || []).map((e) => ({ ...e, title: String(e.title ?? '').trim() || '(No title)', start: toDate(e.start), end: toDate(e.end) }))
        .map((e) => (e.allDay && e.start && !e.end ? { ...e, end: addDays(sod(e.start), 1) } : e))
        .filter((e) => e.start && (e.end || e.start) > now && e.start < until)
        .sort((a, b) => a.start - b.start || (b.allDay - a.allDay) || a.title.localeCompare(b.title)).slice(0, num(s.count, 1, 8, 2));
      const ok = s.available !== false;
      root.dataset.count = String(list.length);
      if (!ok || !list.length) { root.innerHTML = `<div class="cad-empty"><i class="bi bi-calendar-${ok ? 'check' : 'x'}"></i>${esc(!ok ? 'Calendar unavailable' : s.message || 'No upcoming events')}</div>`; return; }
      root.innerHTML = list.map((e) => { const d = e.allDay || e.start >= now ? e.start : now;
        return `<div class="cad-row"><div class="cad-date"><span class="cad-dow">${esc(f('dw', { weekday: 'short' }).format(d))}</span><span class="cad-day">${d.getDate()}</span><span class="cad-mon">${esc(f('mo', { month: 'short' }).format(d))}</span></div>
          <div class="cad-info"><b class="cad-title">${esc(e.title)}</b><span class="cad-time"><i class="bi bi-clock"></i>${esc(when(e))}</span></div><span class="cad-rel">${esc(rel(e, now))}</span></div>`; }).join('');
    }
    if (typeof s.onRange === 'function') s.onRange({ from: ymd(sod(nowOf())), days: num(s.daysAhead, 1, 62, 60) });
    render();
    const tick = setInterval(() => { if (!root.isConnected && root.dataset.seen) { clearInterval(tick); return; } if (root.isConnected) root.dataset.seen = '1'; render(); }, 60000);
    root.calendar = { getState: () => ({ view: 'dates', shown: Number(root.dataset.count) }), setState(patch) { s = { ...s, ...linkedPatch({ ...(patch || {}) }) }; render(); } };
    return root;
  }

  function create(config) {
    if (config && config.view === 'carousel') return createCarousel(config);
    if (config && config.view === 'dates') return createDates(config);
    let s = linkedPatch({ available: true, locale: 'en-GB', hour12: false, events: [], view: 'agenda', legend: true, ...(config || {}) });
    const hidden = new Set();            // calendars hidden on THIS screen (legend chips); "hidden at first" from the configuration
    let anchor = null;                   // the day / week / month shown (null: around today)
    let detail = null;                   // the event whose details are open
    const root = document.createElement('article');
    root.className = 'ca';
    if (s.id) root.dataset.calendarId = s.id;
    root.innerHTML = `
      <div class="ca__in">
        <header class="ca__head"><span class="ca__leaf" aria-hidden="true"><b class="ca__leaf-m"></b><b class="ca__leaf-d"></b></span><span class="ca__cal"><span class="ca__cal-name"></span><span class="ca__cal-day"></span></span>
          <nav class="ca__nav" aria-label="Dates"><button type="button" class="ca__navb" data-go="-1" aria-label="Previous">‹</button><button type="button" class="ca__navb ca__today" data-go="0">Today</button><button type="button" class="ca__navb" data-go="1" aria-label="Next">›</button></nav>
        </header>
        <ul class="ca__legend" aria-label="Calendars"></ul>
        <div class="ca__body">
          <div class="ca__next"></div>
          <ol class="ca__list"></ol>
          <p class="ca__more"></p>
        </div>
        <div class="ca__grid" hidden></div>
        <section class="ca__detail" role="dialog" aria-modal="false" hidden><button type="button" class="ca__close" aria-label="Close details">×</button><p class="ca__d-cal"></p><h3 class="ca__d-title"></h3><p class="ca__d-when"></p><p class="ca__d-where"></p><p class="ca__d-desc"></p></section>
      </div>`;
    const $ = (q) => root.querySelector(q);
    const fmt = {};
    const f = (k, o) => (fmt[`${s.locale}|${k}`] ||= new Intl.DateTimeFormat(s.locale, o));
    const time = (d) => f(`t${s.hour12 ? 12 : 24}`, { hour: '2-digit', minute: '2-digit', hour12: !!s.hour12 }).format(d);
    const nowOf = () => toDate(s.now) || new Date();
    const view = () => (VIEWS.includes(s.view) ? s.view : 'agenda');
    function dayLabel(d, now) {
      const diff = Math.round((sod(d) - sod(now)) / 86400000);
      if (diff === 0) return 'Today';
      if (diff === 1) return 'Tomorrow';
      if (diff === -1) return 'Yesterday';
      return diff > 0 && diff < 7 ? f('wd', { weekday: 'long' }).format(d) : f('dm', { weekday: 'short', day: 'numeric', month: 'short' }).format(d);
    }
    const short = (d) => f('ds', { weekday: 'short', day: 'numeric', month: 'short' }).format(d);
    const lastDay = (e) => (e.end ? new Date(e.end.getTime() - (e.allDay ? 1 : 0)) : e.start);
    const multi = (e) => !!e.end && dayKey(e.start) !== dayKey(new Date(e.end.getTime() - 1));
    function when(e, now) {
      if (e.allDay) return multi(e) ? `All day · until ${dayLabel(lastDay(e), now)}` : 'All day';
      if (e.start <= now && e.end && e.end > now) return `Now · until ${dayKey(e.end) === dayKey(now) ? time(e.end) : `${dayLabel(e.end, now)} ${time(e.end)}`}`;
      if (!e.end) return time(e.start);
      return multi(e) ? `${time(e.start)} – ${short(e.end)} ${time(e.end)}` : `${time(e.start)} – ${time(e.end)}`;
    }
    function heroWhen(e, now) {
      if (e.start > now) return `${dayLabel(e.start, now)} · ${when(e, now)}`;
      if (e.allDay) return multi(e) ? `Until ${dayLabel(lastDay(e), now)}` : 'Today · All day';
      return when(e, now);
    }

    /* ---- the calendars and their events */
    function sources() {
      const list = Array.isArray(s.sources) && s.sources.length ? s.sources : Array.isArray(s.demoSources) ? s.demoSources : [];
      // a calendar without its own colour takes the next palette colour NOT already chosen for another calendar (no look-alike pair)
      const taken = new Set(list.map((x) => String(x.color || '').toLowerCase()).filter(Boolean)), free = PALETTE.filter((c) => !taken.has(c));
      let n = 0;
      const auto = () => (free.length ? free[n++ % free.length] : PALETTE[n++ % PALETTE.length]);
      return list.map((x, i) => ({ key: String(x.key ?? i), hiddenAtFirst: x.hidden === true, label: x.label || `Calendar ${i + 1}`, color: x.color || auto(), ok: x.ok !== false, message: x.message || '' }));
    }
    function allEvents() {
      const src = sources(), byKey = new Map(src.map((x) => [x.key, x]));
      return (s.events || [])
        .map((e) => ({ ...e, title: String(e.title ?? '').trim() || '(No title)', start: toDate(e.start), end: toDate(e.end), src: e.src !== undefined ? String(e.src) : (src[0] && src[0].key) }))
        .filter((e) => e.start && !hidden.has(e.src))
        .map((e) => (e.allDay && !e.end ? { ...e, end: new Date(new Date(e.start).setHours(24, 0, 0, 0)) } : e))
        .map((e) => ({ ...e, cal: byKey.get(e.src) || { label: '', color: PALETTE[0] } }))
        .sort((a, b) => a.start - b.start || (b.allDay - a.allDay) || a.title.localeCompare(b.title));
    }
    const upcoming = (now) => allEvents().filter((e) => (e.end || e.start) > now);
    /** events touching the day d (all-day by date, timed by their span) */
    const onDay = (ev, d) => { const a = sod(d), b = addDays(a, 1); return ev.filter((e) => e.start < b && (e.end ? e.end > a : e.start >= a)); };

    /* ---- the period a view shows, and the window it asks Home Assistant for */
    function period(now) {
      const v = view(), base = sod(anchor || now);
      if (v === 'day') return { from: base, days: 1 };
      if (v === 'week') { const ws = s.weekStart === '' || s.weekStart === undefined ? autoWeekStart(s.locale) : Number(s.weekStart); const off = (base.getDay() - ws + 7) % 7; return { from: addDays(base, -off), days: 7 }; }
      if (v === 'month') {
        const first = new Date(base.getFullYear(), base.getMonth(), 1), ws = s.weekStart === '' || s.weekStart === undefined ? autoWeekStart(s.locale) : Number(s.weekStart);
        return { from: addDays(first, -((first.getDay() - ws + 7) % 7)), days: 42, month: first.getMonth(), first };
      }
      if (v === 'list') return { from: anchor ? base : sod(now), days: Math.max(1, Math.min(62, Number(s.days) || 14)) };
      return null;   // agenda: the default window
    }
    let lastAsk = '';
    function ask(now) {
      if (typeof s.onRange !== 'function') return;
      const p = period(now);
      // a day either side: the server's window is in UTC days
      const w = p && (p.days > 14 || anchor || view() !== 'list') ? { from: ymd(addDays(p.from, -1)), days: Math.min(62, p.days + 2) } : null;
      const k = w ? `${w.from}/${w.days}` : '';
      if (k === lastAsk) return;
      lastAsk = k;
      s.onRange(w);
    }

    /* ---- the legend (the calendars, show / hide on this screen) */
    const seenSrc = new Set();
    function legend() {
      const ul = $('.ca__legend'), src = sources();
      src.forEach((x) => { if (!seenSrc.has(x.key)) { seenSrc.add(x.key); if (x.hiddenAtFirst) hidden.add(x.key); } });
      ul.hidden = s.legend === false || src.length < 2 && !(src[0] && !src[0].ok);
      ul.replaceChildren(...src.map((x) => {
        const li = document.createElement('li'), b = document.createElement('button');
        b.type = 'button'; b.className = 'ca__chip'; b.style.setProperty('--c', x.color);
        b.dataset.src = x.key; b.dataset.ok = String(x.ok); b.setAttribute('aria-pressed', String(!hidden.has(x.key)));
        b.title = x.ok ? (hidden.has(x.key) ? `Show ${x.label}` : `Hide ${x.label}`) : `${x.label}: ${x.message || 'could not be loaded'}`;
        b.innerHTML = '<i aria-hidden="true"></i><span></span>';
        b.querySelector('span').textContent = x.ok ? x.label : `${x.label} — ${x.message || 'unavailable'}`;
        b.addEventListener('click', (ev) => { ev.stopPropagation(); if (hidden.has(x.key)) hidden.delete(x.key); else hidden.add(x.key); render(); });
        li.append(b); return li;
      }));
    }

    /* ---- an event as a tappable chip / row (details on tap) */
    function evButton(e, cls, text) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = cls; b.style.setProperty('--c', e.cal.color);
      b.textContent = text;
      b.title = `${e.title}${e.cal.label ? ` · ${e.cal.label}` : ''}`;
      b.addEventListener('click', (ev) => { ev.stopPropagation(); detail = e; showDetail(); });
      return b;
    }
    function showDetail() {
      const d = $('.ca__detail'), now = nowOf();
      d.hidden = !detail;
      if (!detail) return;
      d.style.setProperty('--c', detail.cal.color);
      $('.ca__d-cal').textContent = detail.cal.label || '';
      $('.ca__d-title').textContent = detail.title;
      $('.ca__d-when').textContent = `${detail.allDay ? short(detail.start) : dayLabel(detail.start, now)} · ${when(detail, now)}`;
      $('.ca__d-where').textContent = detail.location || ''; $('.ca__d-where').hidden = !detail.location;
      $('.ca__d-desc').textContent = detail.description || ''; $('.ca__d-desc').hidden = !detail.description;
      $('.ca__close').focus({ preventScroll: true });
    }
    $('.ca__close').addEventListener('click', (ev) => { ev.stopPropagation(); detail = null; showDetail(); });
    root.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && detail) { ev.stopPropagation(); detail = null; showDetail(); } });
    root.querySelectorAll('.ca__navb').forEach((b) => b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const go = Number(b.dataset.go), v = view(), now = nowOf(), base = sod(anchor || now);
      if (!go) anchor = null;
      else if (v === 'month') anchor = new Date(base.getFullYear(), base.getMonth() + go, 1);
      else anchor = addDays(base, go * (v === 'week' ? 7 : v === 'list' ? Math.max(1, Math.min(62, Number(s.days) || 14)) : 1));
      render();
    }));

    /* ---- AGENDA (the original look: the next event large, then as many rows as fit) */
    let rows = [];
    function agenda(now, ok) {
      const ev = ok ? upcoming(now) : [];
      root.dataset.count = String(ev.length);
      const next = $('.ca__next');
      next.replaceChildren();
      if (!ok || !ev.length) {
        const p = document.createElement('p'); p.className = 'ca__empty';
        p.textContent = typeof s.message === 'string' && s.message ? s.message : ok ? 'No upcoming events' : 'Calendar unavailable';
        next.append(p);
      } else {
        const e = ev[0];
        next.innerHTML = '<p class="ca__when"></p><h3 class="ca__title"></h3><p class="ca__where"></p>';
        next.style.setProperty('--c', e.cal.color);
        next.querySelector('.ca__when').textContent = `${heroWhen(e, now)}${sources().length > 1 && e.cal.label ? ` · ${e.cal.label}` : ''}`;
        const t = next.querySelector('.ca__title'); t.replaceChildren(evButton(e, 'ca__hero', e.title));
        next.querySelector('.ca__where').textContent = e.location || '';
        next.querySelector('.ca__where').hidden = !e.location;
        root.dataset.live = e.start <= now ? 'true' : 'false';
      }
      const list = $('.ca__list');
      list.replaceChildren();
      const shown = (e) => (e.start < now ? now : e.start);
      let prevDay = dayKey(ev[0] ? shown(ev[0]) : now);
      rows = ev.slice(1).map((e) => {
        const li = document.createElement('li');
        li.className = 'ca__row'; li.style.setProperty('--c', e.cal.color);
        const dk = dayKey(shown(e));
        li.innerHTML = '<span class="ca__row-t"></span><span class="ca__row-x"><b></b><span></span></span>';
        li.querySelector('.ca__row-t').textContent = e.allDay ? 'All day' : e.start <= now ? 'Now' : time(e.start);
        li.querySelector('b').replaceChildren(evButton(e, 'ca__ev', e.title));
        li.querySelector('.ca__row-x span').textContent = [dk !== prevDay ? dayLabel(shown(e), now) : '',
          multi(e) ? `until ${dayLabel(lastDay(e), now)}${e.allDay ? '' : ` ${time(e.end)}`}` : '', e.location || ''].filter(Boolean).join(' · ');
        prevDay = dk;
        list.appendChild(li);
        return li;
      });
      fit();
    }
    function fit() {
      const list = $('.ca__list'), more = $('.ca__more');
      rows.forEach((r) => { r.hidden = false; });
      more.textContent = '';
      if (view() !== 'agenda' || !rows.length || getComputedStyle(list).display === 'none') { more.hidden = true; return; }
      more.hidden = false; more.textContent = `+${rows.length} more`;
      const box = list.getBoundingClientRect();
      let shown = 0;
      rows.forEach((r) => { const b = r.getBoundingClientRect(); if (b.bottom <= box.bottom + .5) shown += 1; else r.hidden = true; });
      const left = rows.length - shown;
      more.textContent = left ? `+${left} more` : '';
      more.hidden = !left;
    }

    /* ---- LIST (days grouped) */
    function listView(now, ok, grid) {
      const p = period(now), ev = ok ? allEvents() : [];
      const wrap = document.createElement('div'); wrap.className = 'ca__days';
      let any = false;
      for (let i = 0; i < p.days; i++) {
        const d = addDays(p.from, i), day = onDay(ev, d).filter((e) => (e.end || e.start) > (i === 0 && !anchor ? now : d) || e.allDay);
        if (!day.length) continue;
        any = true;
        const sec = document.createElement('section'); sec.className = 'ca__day';
        const h = document.createElement('h4'); h.textContent = dayLabel(d, now); if (dayKey(d) === dayKey(now)) h.dataset.today = 'true';
        const ul = document.createElement('ul');
        day.forEach((e) => { const li = document.createElement('li'); li.className = 'ca__lrow'; li.style.setProperty('--c', e.cal.color);
          const t = document.createElement('span'); t.className = 'ca__lt'; t.textContent = e.allDay || (e.start < sod(d)) ? 'All day' : time(e.start);
          li.append(t, evButton(e, 'ca__ev', e.title)); if (e.location) { const w = document.createElement('span'); w.className = 'ca__lw'; w.textContent = e.location; li.append(w); } ul.append(li); });
        sec.append(h, ul); wrap.append(sec);
      }
      if (!any) { const e = document.createElement('p'); e.className = 'ca__empty'; e.textContent = typeof s.message === 'string' && s.message ? s.message : ok ? 'No events in these days' : 'Calendar unavailable'; wrap.append(e); }
      grid.replaceChildren(wrap);
    }

    /* ---- DAY / WEEK (all-day row, then hours; overlapping events side by side) */
    function timeGrid(now, ok, grid) {
      const p = period(now), ev = ok ? allEvents() : [];
      const h0 = Math.max(0, Math.min(23, Number.isFinite(Number(s.dayStart)) && s.dayStart !== '' && s.dayStart !== undefined ? Number(s.dayStart) : 7));
      const h1 = Math.max(h0 + 1, Math.min(24, Number.isFinite(Number(s.dayEnd)) && s.dayEnd !== '' && s.dayEnd !== undefined ? Number(s.dayEnd) : 22));
      const span = (h1 - h0) * 60;
      const g = document.createElement('div'); g.className = 'ca__tg'; g.style.setProperty('--cols', p.days); g.style.setProperty('--hrs', h1 - h0);
      const head = document.createElement('div'); head.className = 'ca__tg-head';
      const allday = document.createElement('div'); allday.className = 'ca__tg-all';
      const body = document.createElement('div'); body.className = 'ca__tg-body';
      const hours = document.createElement('div'); hours.className = 'ca__tg-hours';
      for (let h = h0; h < h1; h++) { const x = document.createElement('span'); x.textContent = time(new Date(2000, 0, 1, h)); x.style.top = `${((h - h0) * 60 / span) * 100}%`; hours.append(x); }
      head.append(document.createElement('span')); allday.append(Object.assign(document.createElement('span'), { className: 'ca__tg-alll', textContent: 'All day' }));
      body.append(hours);
      for (let i = 0; i < p.days; i++) {
        const d = addDays(p.from, i), day = onDay(ev, d);
        const hd = document.createElement('span'); hd.className = 'ca__tg-d'; hd.textContent = p.days === 1 ? f('full', { weekday: 'long', day: 'numeric', month: 'long' }).format(d) : f('wdd', { weekday: 'short', day: 'numeric' }).format(d);
        if (dayKey(d) === dayKey(now)) hd.dataset.today = 'true';
        head.append(hd);
        const ad = document.createElement('div'); ad.className = 'ca__tg-ad';
        day.filter((e) => e.allDay || multi(e)).forEach((e) => ad.append(evButton(e, 'ca__chipev', e.title)));
        allday.append(ad);
        const col = document.createElement('div'); col.className = 'ca__tg-col';
        if (dayKey(d) === dayKey(now)) { col.dataset.today = 'true'; const m = (now.getHours() * 60 + now.getMinutes()) - h0 * 60; if (m >= 0 && m <= span) { const line = document.createElement('i'); line.className = 'ca__now'; line.style.top = `${(m / span) * 100}%`; col.append(line); } }
        const timed = day.filter((e) => !e.allDay && !multi(e)).map((e) => {
          const a = (e.start.getHours() * 60 + e.start.getMinutes()) - h0 * 60, b = e.end ? (e.end.getHours() * 60 + e.end.getMinutes()) - h0 * 60 : a + 30;
          return { e, s: Math.max(0, a), f: Math.min(span, Math.max(b, a + 20)) };
        }).filter((x) => x.f > 0 && x.s < span);
        lanes(timed).forEach((x) => {
          const b = evButton(x.e, 'ca__blk', '');
          b.style.top = `${(x.s / span) * 100}%`; b.style.height = `${Math.max(2.5, ((x.f - x.s) / span) * 100)}%`;
          b.style.left = `${(x.lane / x.lanes) * 100}%`; b.style.width = `${100 / x.lanes}%`;
          b.innerHTML = '<b></b><small></small>'; b.querySelector('b').textContent = x.e.title; b.querySelector('small').textContent = `${time(x.e.start)}${x.e.location ? ` · ${x.e.location}` : ''}`;
          col.append(b);
        });
        body.append(col);
      }
      g.append(head, allday, body);
      grid.replaceChildren(g);
      if (!ok) { const e = document.createElement('p'); e.className = 'ca__empty ca__over'; e.textContent = 'Calendar unavailable'; grid.append(e); }
    }

    /* ---- MONTH (six weeks; up to as many chips as fit, then "+n") */
    function monthView(now, ok, grid) {
      const p = period(now), ev = ok ? allEvents() : [];
      const m = document.createElement('div'); m.className = 'ca__mo';
      for (let i = 0; i < 7; i++) { const x = document.createElement('span'); x.className = 'ca__mo-wd'; x.textContent = f('wds', { weekday: 'narrow' }).format(addDays(p.from, i)); m.append(x); }
      for (let i = 0; i < 42; i++) {
        const d = addDays(p.from, i), day = onDay(ev, d), cell = document.createElement('div');
        cell.className = 'ca__mo-c'; if (d.getMonth() !== p.month) cell.dataset.out = 'true'; if (dayKey(d) === dayKey(now)) cell.dataset.today = 'true';
        const n = document.createElement('span'); n.className = 'ca__mo-n'; n.textContent = String(d.getDate()); cell.append(n);
        day.slice(0, 3).forEach((e) => cell.append(evButton(e, 'ca__mo-ev', e.title)));
        if (day.length > 3) { const more = document.createElement('span'); more.className = 'ca__mo-more'; more.textContent = `+${day.length - 3}`; cell.append(more); }
        m.append(cell);
      }
      grid.replaceChildren(m);
    }

    function render() {
      const now = nowOf(), ok = s.available !== false, v = view();
      root.dataset.state = ok ? 'ok' : 'unavailable';
      root.dataset.view = v;
      const p = period(now);
      $('.ca__leaf-m').textContent = f('m', { month: 'short' }).format(now);
      $('.ca__leaf-d').textContent = String(now.getDate());
      $('.ca__cal-name').textContent = s.name || 'Calendar';
      $('.ca__cal-day').textContent = !p ? f('today', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)
        : v === 'month' ? f('my', { month: 'long', year: 'numeric' }).format(p.first)
          : v === 'day' ? f('today', { weekday: 'long', day: 'numeric', month: 'long' }).format(p.from)
            : `${f('dmo', { day: 'numeric', month: 'short' }).format(p.from)} – ${f('dmo', { day: 'numeric', month: 'short' }).format(addDays(p.from, p.days - 1))}`;
      $('.ca__nav').hidden = v === 'agenda';
      $('.ca__today').disabled = !anchor;
      legend();
      $('.ca__body').hidden = v !== 'agenda';
      const grid = $('.ca__grid');
      grid.hidden = v === 'agenda';
      if (v === 'agenda') { grid.replaceChildren(); agenda(now, ok); }
      else { rows = []; root.dataset.count = String(ok ? allEvents().length : 0); if (v === 'list') listView(now, ok, grid); else if (v === 'month') monthView(now, ok, grid); else timeGrid(now, ok, grid); }
      if (detail && hidden.has(detail.src)) detail = null;
      showDetail();
      ask(now);
    }
    new ResizeObserver(() => fit()).observe(root);

    render();
    root.calendar = {
      getState: () => ({ upcoming: upcoming(nowOf()).length, available: s.available !== false, view: view(), sources: sources().map((x) => ({ ...x, hidden: hidden.has(x.key) })),
        shown: allEvents().length, anchor: anchor ? ymd(anchor) : null }),
      setState(patch) {
        const p = linkedPatch({ ...(patch || {}) });
        if (p.view !== undefined && p.view !== s.view) anchor = null;
        s = { ...s, ...p }; render();
      },
    };
    return root;
  }

  /** minW 2, minH 3 (agenda). The day / week / month views need room: they ask for more. */
  function constraints(c) {
    const v = c && c.view;
    if (v === 'week' || v === 'month') return { minW: { desktop: 5, tablet: 4, mobile: 4 }, minH: 6 };
    if (v === 'day' || v === 'list' || v === 'carousel') return { minW: { desktop: 3, tablet: 3, mobile: 2 }, minH: 5 };
    return { minW: { desktop: 2, tablet: 2, mobile: 2 }, minH: 3 };
  }

  global.MaisonCalendar = { create, constraints, PALETTE, lanes };
})(window);
