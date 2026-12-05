/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   IniqDiscoveryUI — THE SMART DISCOVERY WINDOW ("Discover new devices"). Read-only until the user approves:

     scan (progress) → overview + filters + device cards (recommended widget, destination page, room popup, ignore) → review of the
     exact changes (additions apart from destructive ones) → apply (one save through the dashboards' storage, revision checked) → result
     with Undo.

   The engine (components/discovery/engine.js) decides; this file only shows and asks. Every text from Home Assistant is set as text
   (textContent), never as markup. Requests: api/discovery.php and api/dashboards.php with the session's CSRF token; a simulated-home
   dashboard (or the online demo) sends X-IniqDash-Simulated, so it never reaches a real Home Assistant.

     IniqDiscoveryUI.open({ filter? })    the window (from the editor's More menu, the Dashboards window, a notification)
     IniqDiscoveryUI.auto()               the automatic check when the dashboard opens / while it stays open (settings decide)
   ========================================================================== */
(function (global) {
  'use strict';

  const E = () => global.IniqDiscovery;
  const meta = (n) => document.querySelector(`meta[name="${n}"]`)?.content || '';
  const ed = () => global.editor || null;
  const simulated = () => { try { const m = ed() && ed().getModel(); return !!(m && m.app && m.app.simulated) || document.documentElement.classList.contains('is-demo') || !!global.IniqDemoSession; } catch (e) { return false; } };
  const headers = (json) => ({ ...(json ? { 'Content-Type': 'application/json', 'X-CSRF-Token': meta('iniqdash-csrf') } : {}), ...(simulated() ? { 'X-IniqDash-Simulated': '1' } : {}) });
  /* FINGERPRINTS: what makes a change MATERIAL (an ignored / later suggestion comes back when it differs) — the entity's domain, device
     class, unit, supported features and modes; a device's: the set of its entities' fingerprints. State values never count. */
  const hash = (t) => { let x = 5381; for (let i = 0; i < t.length; i++) x = ((x * 33) ^ t.charCodeAt(i)) >>> 0; return x.toString(36); };
  const fpRow = (e) => (e ? hash([e.id, e.domain, e.dc || '', e.unit || '', JSON.stringify(e.x || {})].join('|')) : '');
  const fpDevice = (d) => (d ? hash(d.entities.map(fpRow).sort().join(',')) : '');
  async function api(body, { method = 'POST', url = 'api/discovery.php', signal } = {}) {
    let res;
    try { res = await fetch(url, { method, credentials: 'same-origin', cache: 'no-store', headers: headers(method === 'POST'), ...(body ? { body: JSON.stringify(body) } : {}), signal }); }
    catch (e) { return { ok: false, error: e && e.name === 'AbortError' ? 'cancelled' : 'network' }; }
    try { return await res.json(); } catch (e) { return { ok: false, error: res.status === 401 || res.status === 403 ? 'signed_out' : 'network' }; }
  }
  const ERR = {
    not_configured: 'IniqDash is not connected to Home Assistant yet. Connect it in More → Home Assistant first.',
    unreachable: 'Home Assistant could not be reached. Nothing was compared and nothing was changed — try again when it is online.',
    timeout: 'Home Assistant did not answer in time. Nothing was compared and nothing was changed.',
    auth: 'Home Assistant refused the access token. Check the connection in More → Home Assistant. Nothing was changed.',
    http: 'Home Assistant answered with an error. Nothing was compared and nothing was changed.',
    invalid: 'Home Assistant sent an answer IniqDash does not understand. Nothing was changed.',
    incomplete: 'Home Assistant reported no entities at all (it may still be starting). Nothing was compared and nothing was changed.',
    storage_unavailable: 'The private storage folder is not available on this server.',
    network: 'The IniqDash server could not be reached. Check your connection and try again.',
    signed_out: 'You were signed out. Sign in again and retry.',
    conflict: 'This dashboard was saved somewhere else in the meantime. Nothing was overwritten: run Discover again to start from the newest version.',
    changed_since: 'The dashboard was changed after this update. Undo would throw that work away, so it was not done.',
    cancelled: 'The scan was cancelled. Nothing was changed.',
  };
  const errText = (r) => (r && (r.detail || ERR[r.error])) || 'Something went wrong. Nothing was changed.';

  /* ---------------------------------------------------------------- tiny DOM helper (text only) */
  function h(tag, attrs, kids) {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === undefined || v === null || v === false) return;
      if (k === 'text') el.textContent = v; else if (k === 'class') el.className = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'checked' || k === 'selected' || k === 'disabled' || k === 'value') el[k] = v; else el.setAttribute(k, v === true ? '' : v);
    });
    (Array.isArray(kids) ? kids : kids != null ? [kids] : []).flat().forEach((c) => { if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c))); });
    return el;
  }
  const icon = (mdi, cls = '') => h('span', { class: `sd-ic ${cls}`, 'data-mdi': mdi, 'aria-hidden': 'true' });
  const fillIcons = (root) => { if (global.IniqIcons && global.IniqIcons.fill) global.IniqIcons.fill(root); };
  const when = (iso) => { if (!iso) return '—'; const d = new Date(iso), now = new Date(); const t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === now.toDateString() ? `Today, ${t}` : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${t}`; };
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

  /* ---------------------------------------------------------------- categories (filters) and their look */
  const FILTERS = [['all', 'All changes', 'mdi:view-list'], ['new', 'New devices', 'mdi:new-box'], ['entities', 'New entities', 'mdi:plus-circle-outline'], ['renamed', 'Renamed', 'mdi:rename-box'],
    ['moved', 'Relocated', 'mdi:home-switch-outline'], ['removed', 'Removed', 'mdi:minus-circle-outline'], ['unshown', 'Not on this dashboard', 'mdi:eye-off-outline'], ['attention', 'Attention', 'mdi:alert-circle-outline']];
  const TONE = { new: 'good', entities: 'info', renamed: 'violet', moved: 'warm', removed: 'bad', unshown: 'muted', attention: 'warn', room: 'good' };
  const CAT_TONE = { lights: 'warn', climate: 'warm', appliances: 'info', energy: 'good', security: 'bad', media: 'violet', vehicle: 'info', family: 'violet', devices: 'muted', sensors: 'muted', home: 'info' };

  let open1 = null;          // one Smart Discovery window at a time

  /* ======================================================================== THE WINDOW */
  async function open(opts = {}) {
    if (open1 && open1.isConnected) { open1.showModal && !open1.open && open1.showModal(); return open1; }
    const S = { filter: opts.filter || 'all', q: '', items: [], scan: null, dash: null, dashes: [], model: null, revision: null, busy: false, showTech: false, more: 40 };
    const body = h('div', { class: 'sd-body' });
    const foot = h('div', { class: 'sd-foot' });
    const d = h('dialog', { class: 'ed-dlg sd', 'aria-label': 'Smart Discovery', 'data-k': 'sd' }, [
      h('div', { class: 'sd-head' }, [h('div', { class: 'sd-head__t' }, [icon('mdi:radar', 'sd-head__ic'), h('div', {}, [h('h3', { text: 'Smart Discovery' }), h('p', { class: 'sd-head__sub', text: 'New devices and changes in Home Assistant — your dashboard stays as you made it.' })])]),
        h('button', { type: 'button', class: 'ed-btn ed-btn--ghost', 'data-k': 'sd-close', onclick: () => d.close() }, h('span', { text: 'Close' }))]),
      body, foot]);
    d.addEventListener('close', () => { if (S.ctrl) S.ctrl.abort(); d.remove(); open1 = null; });
    if (global.MaisonConfigure && global.MaisonConfigure.guard) global.MaisonConfigure.guard(d);
    (document.querySelector('[data-editor]') || document.body).append(d);
    d.showModal();
    open1 = d;
    const set = (kids, footKids = []) => { body.replaceChildren(...[kids].flat().filter(Boolean)); foot.replaceChildren(...footKids.filter(Boolean)); fillIcons(d); };

    /* ---------------------------------------------------------------- 1 · SCAN */
    async function scan() {
      S.busy = true;
      const steps = ['Connecting to Home Assistant', 'Reading devices, entities and areas', 'Comparing with the last review', 'Looking at your dashboard', 'Preparing recommendations'];
      const list = h('ol', { class: 'sd-steps' }, steps.map((t, i) => h('li', { class: i === 0 ? 'is-on' : '', text: t })));
      const t0 = Date.now(), clock = h('span', { class: 'sd-muted', text: '0 s' });
      let k = 0;
      const tick = setInterval(() => { clock.textContent = `${Math.round((Date.now() - t0) / 1000)} s`; if (k < 2) { list.children[k].className = 'is-done'; k++; list.children[k].className = 'is-on'; } }, 700);
      S.ctrl = new AbortController();
      set(h('div', { class: 'sd-scan', 'data-k': 'sd-scanning', role: 'status', 'aria-live': 'polite' }, [h('div', { class: 'sd-radar', 'aria-hidden': 'true' }, [h('span'), h('span'), h('span')]),
        h('div', {}, [h('p', { class: 'sd-scan__t', text: 'Scanning your home…' }), list, clock])]),
      [h('button', { type: 'button', class: 'ed-btn', 'data-k': 'sd-cancel', onclick: () => S.ctrl.abort() }, h('span', { text: 'Cancel' }))]);
      const [r, dl] = await Promise.all([api({ action: 'scan' }, { signal: S.ctrl.signal }), api(null, { method: 'GET', url: 'api/dashboards.php' })]);
      clearInterval(tick);
      S.busy = false;
      if (!r.ok) return failed(r);
      [...list.children].forEach((li) => { li.className = 'is-done'; });
      S.scan = r;
      S.dashes = (dl && dl.ok && dl.dashboards) || [];
      const cur = ed() && ed().dashboard && ed().dashboard();
      await pickDashboard((cur && S.dashes.find((x) => x.id === cur.id) ? cur.id : (S.dashes[0] && S.dashes[0].id)) || null);
      review();
    }
    function failed(r) {
      set(h('div', { class: 'sd-empty sd-empty--bad', 'data-k': 'sd-error', role: 'alert' }, [icon('mdi:lan-disconnect', 'sd-empty__ic'), h('p', { class: 'sd-empty__t', text: r.error === 'cancelled' ? 'Scan cancelled' : 'Home Assistant could not be scanned' }),
        h('p', { class: 'sd-muted', text: errText(r) }), r.lastScan ? h('p', { class: 'sd-muted', text: `Last successful scan: ${when(r.lastScan.at)}.` }) : null,
        h('p', { class: 'sd-safe' }, [icon('mdi:shield-check-outline'), ' A failed scan never counts as devices removed. Your dashboards are unchanged.'])]),
      [h('button', { type: 'button', class: 'ed-btn', onclick: () => d.close() }, h('span', { text: 'Close' })), h('button', { type: 'button', class: 'ed-btn ed-btn--primary', 'data-k': 'sd-retry', onclick: () => scan() }, h('span', { text: 'Try again' }))]);
    }

    /* ---------------------------------------------------------------- the dashboard to update */
    async function pickDashboard(id) {
      S.dash = id; S.model = null; S.revision = null;
      if (!id) return;
      const r = await api(null, { method: 'GET', url: `api/dashboards.php?id=${encodeURIComponent(id)}` });
      if (r && r.ok) { S.model = r.dashboard; S.revision = r.revision; S.dashName = r.name; }
      buildItems();
    }

    /* ---------------------------------------------------------------- the REVIEW ITEMS from the server's changes */
    function buildItems() {
      const D = E(), r = S.scan, model = S.model || { pages: [], popups: [] };
      const rowsById = new Map(r.rows.map((x) => [x.id, x]));
      const refIndex = D.refs(model);
      const devs = D.devices(r.rows, { areas: r.areas, deviceAreas: Object.fromEntries(Object.entries(r.devices || {}).map(([id, v]) => [id, v.a || null])) });
      const devByDevice = new Map(devs.filter((x) => x.device).map((x) => [x.device, x])), devByEntity = new Map();
      devs.forEach((x) => x.entities.forEach((e) => devByEntity.set(e.id, x)));
      const rowByKey = new Map(r.rows.map((x) => [x.key, x]));
      const shown = (dev) => dev.useful.some((e) => refIndex.has(e.id));
      const ctx = { rowsById, refIndex };
      const items = [];
      // IGNORED / LATER — remembered on the server with a FINGERPRINT of what the device or entity offered then: it is suggested again
      // only when something MATERIAL changes (its entities, domains, device classes, units, supported features or modes) or a "Later"
      // has run out
      const fpDev = new Map(devs.filter((x) => x.device).map((x) => [x.device, fpDevice(x)])), fpEnt = new Map(r.rows.map((x) => [x.key, fpRow(x)]));
      const ignored = new Set((r.ignored || []).filter((i) => (!i.until || Date.parse(i.until) > Date.now())
        && (!i.fp || i.fp === (i.type === 'device' ? fpDev.get(i.key) : i.type === 'entity' ? fpEnt.get(i.key) : i.fp))).map((i) => `${i.type}:${i.key}`));
      const deviceItem = (dev, status, change) => {
        const recs = D.recommend(dev);
        if (!recs.length) return null;
        const dest = D.destinations(dev, model, ctx);
        return { kind: 'device', status, dev, change, recs, dest, sel: status === 'new' && dev.useful.length > 0, opt: 0, page: dest.page || (dest.newPage ? `new:${dest.newPage.name}` : ''),
          popup: !!dest.popup, extras: new Set(recs[0].extra.map((_, i) => i)), cat: status === 'new' ? 'new' : status === 'unshown' ? 'unshown' : 'entities' };
      };
      const newDeviceIds = new Set();
      r.changes.forEach((c) => {
        if (c.kind === 'device_new') {
          const dev = devByDevice.get(c.device);
          if (dev) { newDeviceIds.add(c.device); const it = deviceItem(dev, 'new', c); if (it) items.push(it); }
        }
      });
      // new entities: grouped per device — ENHANCE the widget that already shows the device, else offer them like a device
      const byDev = new Map();
      r.changes.filter((c) => c.kind === 'entity_new').forEach((c) => { const row = rowsById.get(c.entity); if (!row) return; const dev = devByEntity.get(c.entity); const k = dev ? dev.key : c.entity; if (!byDev.has(k)) byDev.set(k, { dev, rows: [], changes: [] }); byDev.get(k).rows.push(row); byDev.get(k).changes.push(c); });
      byDev.forEach(({ dev, rows, changes }) => {
        if (!dev) return;
        const useful = dev.useful.filter((e) => rows.some((x) => x.id === e.id));
        const enh = [];
        if (shown(dev)) {
          const holders = new Map();
          dev.useful.forEach((e) => (refIndex.get(e.id) || []).forEach((ref) => { if (ref.where !== 'notification') holders.set(`${ref.holder}/${ref.item}`, ref); }));
          holders.forEach((ref) => {
            const h0 = [...(model.pages || []), ...(model.popups || []), ...D.sideHolders(model)].find((x) => x.id === ref.holder), it = h0 && h0.items.find((x) => x.id === ref.item);
            if (!it) return;
            rows.forEach((row) => { const path = D.roleFor(it.type, { ...row, role: 'reading' }); if (path && !path.split('.').reduce((v, k) => (v == null ? undefined : v[k]), it.config)) enh.push({ holder: ref.holder, holderName: ref.holderName, item: it.id, itemName: (it.config && (it.config.name || it.config.title)) || it.type, type: it.type, path, entity: row.id, entityName: row.name }); });
          });
        }
        if (enh.length) items.push({ kind: 'enhance', cat: 'entities', dev, enh, sel: true, changes });
        else if (useful.length) {
          const sub = { ...dev, entities: dev.entities.filter((e) => rows.some((x) => x.id === e.id)), useful, name: dev.name };
          sub.kind = D.kindOf(sub);
          const it = deviceItem(sub, 'entities', changes[0]);
          if (it) { it.changes = changes; it.sel = !shown(dev); it.onDevice = dev.name; items.push(it); }
        } else items.push({ kind: 'info', cat: 'entities', tone: 'muted', icon: 'mdi:wrench-outline', title: `${plural(rows.length, 'technical entity', 'technical entities')} on ${dev.name}`,
          text: 'Diagnostic or configuration entities — not useful on a dashboard. Accepted as reviewed.', changes, accept: true, tech: true });
      });
      // renames
      r.changes.filter((c) => ['entity_renamed', 'possible_rename'].includes(c.kind)).forEach((c) => {
        const used = refIndex.get(c.old) || [];
        items.push({ kind: 'rename', cat: 'renamed', change: c, used, sel: c.confidence === 'confirmed' && used.length > 0, uncertain: c.confidence !== 'confirmed' });
      });
      // names of devices / entities / rooms
      const retitles = (oldName, newName) => {
        const out = [];
        [...(model.pages || []), ...(model.popups || []), ...E().sideHolders(model)].forEach((hh) => {
          if (hh.name === oldName || (hh.config && hh.config.title === oldName)) out.push({ holder: hh.id, item: null, from: oldName, to: newName, where: hh.name || hh.id });
          (hh.items || []).forEach((it) => { if (it.config && ['name', 'title', 'location'].some((kk) => it.config[kk] === oldName)) out.push({ holder: hh.id, item: it.id, from: oldName, to: newName, where: hh.name || hh.id }); });
        });
        return out;
      };
      r.changes.filter((c) => ['device_renamed', 'entity_name'].includes(c.kind)).forEach((c) => {
        const rt = retitles(c.old, c.new);
        items.push({ kind: 'retitle', cat: 'renamed', change: c, rt, sel: false, title: c.kind === 'device_renamed' ? `Device renamed: ${c.old} → ${c.new}` : `Name changed: ${c.old} → ${c.new}` });
      });
      // rooms
      const areaName = (id) => (id && (r.areas[id] || (r.baseAreas || {})[id])) || 'no room';
      r.changes.filter((c) => c.kind === 'area_new').forEach((c) => {
        const inside = devs.filter((x) => x.areaId === c.area && x.useful.length && !shown(x));
        const roomsPage = (model.pages || []).find((p) => /room|pi[eè]ce|kamer|zimmer/i.test(`${p.id} ${p.name}`)) || null;
        items.push({ kind: 'room', cat: 'new', change: c, area: { id: c.area, name: c.name }, devs: inside, sel: inside.length > 0, page: roomsPage ? roomsPage.id : '' });
      });
      r.changes.filter((c) => c.kind === 'area_renamed').forEach((c) => {
        const pop = E().roomPopupOf(model, c.area, c.old, rowsById, refIndex);
        const rt = retitles(c.old, c.new);
        items.push({ kind: 'roomname', cat: 'renamed', change: c, pop, rt, sel: rt.length > 0, title: `Room renamed: ${c.old} → ${c.new}` });
      });
      r.changes.filter((c) => c.kind === 'area_removed').forEach((c) => {
        const pop = E().roomPopupOf(model, c.area, c.name, rowsById, refIndex);
        items.push({ kind: 'roomgone', cat: 'removed', change: c, pop, choice: 'keep', sel: true });
      });
      // moves
      r.changes.filter((c) => ['device_moved', 'entity_moved'].includes(c.kind)).forEach((c) => {
        const dev = c.device ? devByDevice.get(c.device) : devByEntity.get(c.entity);
        const ents = dev ? dev.entities.map((e) => e.id) : [c.entity];
        const fromPop = E().roomPopupOf(model, c.from, areaName(c.from), rowsById, refIndex), toPop = E().roomPopupOf(model, c.to, areaName(c.to), rowsById, refIndex);
        const inFrom = fromPop ? [...new Set(ents.flatMap((e) => (refIndex.get(e) || []).filter((x) => x.holder === fromPop.id).map((x) => x.item)))] : [];
        items.push({ kind: 'move', cat: 'moved', change: c, name: (dev && dev.name) || c.name, from: areaName(c.from), to: areaName(c.to), fromPop, toPop, inFrom, choice: 'keep', sel: true });
      });
      // removals (with possible replacements)
      const gone = r.gone || {};
      const removedDevs = [];
      r.changes.filter((c) => ['device_removed', 'entity_removed'].includes(c.kind)).forEach((c) => {
        const recs = (c.kind === 'device_removed' ? c.entities : [c.key]).map((k) => gone[k]).filter(Boolean);
        const ents = recs.map((g) => ({ id: g.e, domain: g.dom, dc: g.dc || null, unit: g.unit || null, name: g.n, areaId: g.a || null, role: 'reading', state: 'unknown' }));
        const used = [...new Set(ents.flatMap((e) => (refIndex.get(e.id) || [])))];
        const pseudo = { key: c.device || c.key, device: c.device || null, name: c.name, areaId: c.area || (ents[0] && ents[0].areaId) || null, entities: ents, useful: ents };
        pseudo.kind = D.kindOf(pseudo);
        const it = { kind: 'removed', cat: 'removed', change: c, dev: pseudo, used, choice: 'keep', sel: true, replace: '' };
        removedDevs.push(it);
        items.push(it);
      });
      const newDevs = items.filter((x) => x.kind === 'device' && x.status === 'new');
      D.replacements(removedDevs.map((x) => x.dev), newDevs.map((x) => x.dev)).forEach((rp) => {
        const it = removedDevs.find((x) => x.dev === rp.old), nw = newDevs.find((x) => x.dev === rp.new);
        if (!it || !it.used.length) return;
        it.replacement = { dev: rp.new, item: nw, ...D.roleMap(rp.old.entities, rp.new.entities) };
      });
      // other changes — information only (nothing to do on the dashboard)
      r.changes.filter((c) => c.kind === 'capability_changed').forEach((c) => items.push({ kind: 'info', cat: 'entities', tone: 'info', icon: 'mdi:star-four-points-outline', title: `${c.name} has new capabilities`,
        text: (refIndex.get(c.entity) || []).length ? 'Its widgets read the capabilities from Home Assistant and show the new controls by themselves.' : 'Not on this dashboard — add it from “Not on this dashboard” if you want it.', changes: [c], accept: true }));
      r.changes.filter((c) => ['entity_unavailable', 'entity_disabled'].includes(c.kind)).forEach((c) => items.push({ kind: 'info', cat: 'attention', tone: 'warn', icon: 'mdi:power-plug-off-outline',
        title: `${c.name} is ${c.kind === 'entity_disabled' ? 'disabled in Home Assistant' : 'unavailable'}`, text: 'Not treated as removed: its widgets stay. It may be switched off or offline for now.', changes: [c], accept: false, sel: false }));
      // NOT ON THIS DASHBOARD: existing devices that no widget of the selected dashboard shows (never pre-selected)
      const skip = new Set(items.filter((x) => x.dev).map((x) => x.dev.key));
      devs.filter((x) => !skip.has(x.key) && x.useful.length && !shown(x) && !(x.device && newDeviceIds.has(x.device)) && !ignored.has(`device:${x.device}`) && !x.useful.every((e) => ignored.has(`entity:${e.key || ''}`))
        && !['scene', 'person', 'weather'].includes(x.kind.kind) && !x.entities.every((e) => e.service))
        .sort((a, b) => (a.area || '~').localeCompare(b.area || '~') || a.name.localeCompare(b.name))
        .forEach((x) => { const it = deviceItem(x, 'unshown', null); if (it) { it.sel = false; items.push(it); } });
      // attention: removals and renames that touch widgets
      items.forEach((x) => { x.attention = (x.kind === 'removed' && x.used.length > 0) || (x.kind === 'rename' && x.used.length > 0) || x.uncertain || x.cat === 'attention'; });
      S.items = items;
      S.ctx = ctx;
      S.rowByKey = rowByKey;
    }

    /* ---------------------------------------------------------------- 2 · REVIEW */
    const count = (cat) => S.items.filter((x) => cat === 'all' ? x.cat !== 'unshown' : cat === 'attention' ? x.attention : x.cat === cat).length;
    function review() {
      const r = S.scan;
      const st = r.counts || {};
      const tiles = [['new', (st.device_new || 0), 'new device'], ['entities', (st.entity_new || 0), 'new entity', 'new entities'], ['renamed', (st.entity_renamed || 0) + (st.possible_rename || 0), 'renamed entity', 'renamed entities'],
        ['removed', (st.device_removed || 0) + (st.entity_removed || 0), 'removal'], ['moved', (st.device_moved || 0) + (st.entity_moved || 0), 'moved device'], ['unshown', count('unshown'), 'not on this dashboard', 'not on this dashboard']];
      const status = h('div', { class: 'sd-status' }, [
        h('span', { class: 'sd-dot sd-dot--ok', 'aria-hidden': 'true' }),
        h('span', { text: simulated() ? 'Simulated home scanned (no real Home Assistant)' : 'Home Assistant connected successfully' }),
        h('span', { class: 'sd-muted', text: `· Last scan: ${when(r.scan && r.scan.at)} · ${plural(r.scan.devices, 'device')}, ${plural(r.scan.entities, 'entity', 'entities')}, ${plural(r.scan.areas, 'room')}` })]);
      const notes = [];
      if (r.mode === 'limited') notes.push(h('p', { class: 'sd-note sd-note--warn', 'data-k': 'sd-limited' }, [icon('mdi:information-outline'), ' Limited discovery: Home Assistant’s device registry could not be read, so devices are not grouped and renames cannot be confirmed. Removals are only reported after two scans.']));
      if (r.withheld) notes.push(h('p', { class: 'sd-note', 'data-k': 'sd-withheld' }, [icon('mdi:shield-check-outline'), ` ${plural(r.withheld, 'missing entity', 'missing entities')} not reported as removed yet — Home Assistant looked incomplete. They are checked again next time.`]));
      if (r.initial) notes.push(h('div', { class: 'sd-hero', 'data-k': 'sd-initial' }, [icon('mdi:check-decagram', 'sd-hero__ic'), h('div', {}, [h('p', { class: 'sd-hero__t', text: 'Your home is now known to Smart Discovery' }),
        h('p', { class: 'sd-muted', text: `This first scan is the starting point: ${plural(r.scan.devices, 'device')} and ${plural(r.scan.entities, 'entity', 'entities')}. Nothing is “new” yet — from now on, new devices and changes in Home Assistant are listed here. Devices you have that are not on this dashboard are under “Not on this dashboard”.` })])]));
      const summary = h('div', { class: 'sd-tiles' }, tiles.map(([cat, n, one, many]) => h('button', { type: 'button', class: `sd-tile sd-tone-${TONE[cat]}${S.filter === cat ? ' is-on' : ''}`, 'data-k': `sd-tile-${cat}`, onclick: () => { S.filter = cat; renderList(); syncChips(); } },
        [h('span', { class: 'sd-tile__n', text: String(n) }), h('span', { class: 'sd-tile__l', text: n === 1 ? one : (many || `${one}s`) })])));
      // dashboard + search + filters
      const dashSel = h('select', { class: 'sd-select', 'data-k': 'sd-dashboard', 'aria-label': 'Dashboard to update', onchange: async (e) => { await pickDashboard(e.target.value); review(); } },
        S.dashes.map((x) => h('option', { value: x.id, text: x.name, selected: x.id === S.dash })));
      const search = h('input', { type: 'search', class: 'sd-search', placeholder: 'Search devices, rooms, entities…', 'aria-label': 'Search', 'data-k': 'sd-search', value: S.q, oninput: (e) => { S.q = e.target.value; renderList(); } });
      const chips = h('div', { class: 'sd-chips', role: 'tablist', 'aria-label': 'Show' }, FILTERS.map(([id, label, ic]) => h('button', { type: 'button', role: 'tab', class: `sd-chip${S.filter === id ? ' is-on' : ''}`, 'data-k': `sd-filter-${id}`, 'data-f': id,
        'aria-selected': String(S.filter === id), onclick: () => { S.filter = id; renderList(); syncChips(); } }, [icon(ic), h('span', { text: label }), h('b', { text: String(count(id)) })])));
      function syncChips() { [...chips.children].forEach((b) => { const on = b.dataset.f === S.filter; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', String(on)); }); [...summary.children].forEach((b) => b.classList.toggle('is-on', b.dataset.k === `sd-tile-${S.filter}`)); }
      const bulk = h('div', { class: 'sd-bulk' }, [
        h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'sd-select-all', onclick: () => { visible().forEach((x) => { if (x.kind !== 'info') x.sel = true; }); renderList(); } }, h('span', { text: 'Select all' })),
        h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'sd-select-none', onclick: () => { visible().forEach((x) => { x.sel = false; }); renderList(); } }, h('span', { text: 'Deselect all' })),
        h('span', { class: 'sd-muted sd-bulk__n', 'data-k': 'sd-count' })]);
      S.listEl = h('div', { class: 'sd-list', 'data-k': 'sd-list' });
      const demoBar = simulated() ? demoTools() : null;
      set([status, demoBar, ...notes, summary, h('div', { class: 'sd-tools' }, [h('label', { class: 'sd-dash' }, [h('span', { text: 'Dashboard' }), dashSel]), search]), chips, bulk, S.listEl],
        [h('button', { type: 'button', class: 'ed-btn ed-btn--ghost', 'data-k': 'sd-more', onclick: () => extras() }, [icon('mdi:history'), h('span', { text: 'History, ignored & settings' })]),
          h('span', { class: 'sd-foot__gap' }),
          h('button', { type: 'button', class: 'ed-btn', 'data-k': 'sd-reviewed', title: 'Mark the selected changes as seen without changing the dashboard', onclick: () => markReviewed() }, h('span', { text: 'Mark as reviewed' })),
          S.applyBtn = h('button', { type: 'button', class: 'ed-btn ed-btn--primary', 'data-k': 'sd-next', onclick: () => preview() }, h('span', { text: 'Review changes' }))]);
      renderList();
    }
    const visible = () => {
      const q = S.q.trim().toLowerCase();
      return S.items.filter((x) => (S.filter === 'all' ? x.cat !== 'unshown' : S.filter === 'attention' ? x.attention : x.cat === S.filter) && (!x.tech || S.showTech)
        && (!q || JSON.stringify([x.dev && x.dev.name, x.dev && x.dev.area, x.title, x.change && x.change.name, x.change && x.change.old, x.change && x.change.new, x.dev && x.dev.entities.map((e) => e.id)]).toLowerCase().includes(q)));
    };
    function renderList() {
      const v = visible();
      const shownList = v.slice(0, S.more);
      S.listEl.replaceChildren(...(shownList.length ? shownList.map(card) : [emptyList()]), ...(v.length > S.more ? [h('button', { type: 'button', class: 'ed-btn sd-moreitems', 'data-k': 'sd-show-more', onclick: () => { S.more += 40; renderList(); } }, h('span', { text: `Show ${Math.min(40, v.length - S.more)} more` }))] : []));
      fillIcons(S.listEl);
      const n = S.items.filter((x) => x.sel && x.kind !== 'info').length;
      const c = body.querySelector('[data-k="sd-count"]'); if (c) c.textContent = `${n} selected`;
      if (S.applyBtn) { S.applyBtn.disabled = n === 0 && !S.items.some((x) => x.kind === 'info' && x.accept); S.applyBtn.querySelector('span').textContent = n ? `Review ${plural(n, 'change')}` : 'Review changes'; }
    }
    function emptyList() {
      const quiet = !S.items.some((x) => x.cat !== 'unshown');
      return h('div', { class: 'sd-empty', 'data-k': 'sd-empty' }, [icon(quiet ? 'mdi:check-circle-outline' : 'mdi:filter-outline', 'sd-empty__ic'),
        h('p', { class: 'sd-empty__t', text: quiet && S.filter === 'all' ? 'Everything is up to date' : 'Nothing here' }),
        h('p', { class: 'sd-muted', text: quiet && S.filter === 'all' ? 'No new devices or changes since the last review. Devices you have that are not on this dashboard are under “Not on this dashboard”.' : 'No change matches this filter.' })]);
    }

    /* ---------------------------------------------------------------- the CARDS */
    const check = (it) => h('input', { type: 'checkbox', class: 'sd-check', checked: !!it.sel, 'aria-label': 'Include this change', 'data-k': 'sd-check', onchange: (e) => { it.sel = e.target.checked; renderList(); } });
    const badge = (text, tone) => h('span', { class: `sd-badge sd-tone-${tone}`, text });
    const select = (val, options, onchange, attrs = {}) => h('select', { class: 'sd-select', ...attrs, onchange: (e) => onchange(e.target.value) }, options.map(([v, t]) => h('option', { value: v, text: t, selected: v === val })));
    function card(it) {
      const fn = { device: deviceCard, enhance: enhanceCard, rename: renameCard, retitle: retitleCard, room: roomCard, roomname: retitleCard, roomgone: roomGoneCard, move: moveCard, removed: removedCard, info: infoCard }[it.kind];
      return fn(it);
    }
    function deviceCard(it) {
      const dev = it.dev, rec = it.recs[it.opt], model = S.model || { pages: [], popups: [] };
      const roomItem = S.items.find((x) => x.kind === 'room' && x.sel && x.area.id === dev.areaId);
      const status = it.status === 'new' ? badge('New in Home Assistant', 'good') : it.status === 'entities' ? badge(`New on ${it.onDevice || dev.name}`, 'info') : badge('Not on this dashboard yet', 'muted');
      // the sidebar's panels are offered too (a destination the user picks — never chosen automatically)
      const sbp = (model.app && model.app.sidebar && ['navwidgets', 'widgets', 'panels'].includes(model.app.sidebar.mode) && Array.isArray(model.app.sidebar.panels) ? model.app.sidebar.panels : []).slice(0, model.app && model.app.sidebar && model.app.sidebar.mode === 'panels' ? 12 : 1);
      const pages = [...(model.pages || []).map((p) => [p.id, p.name || p.id]), ...sbp.map((p) => [`sidebar:${p.id}`, `Sidebar · ${p.name || p.id}`]), ...(it.dest.newPage ? [[`new:${it.dest.newPage.name}`, `New page: ${it.dest.newPage.name}`]] : [['new:Devices', 'New page: Devices']]), ['', 'No main page']];
      const pop = it.dest.popup && model.popups.find((p) => p.id === it.dest.popup);
      const details = h('details', { class: 'sd-details' }, [h('summary', { text: `${plural(dev.entities.length, 'entity', 'entities')}${dev.technical ? ` · ${dev.technical} technical` : ''}` }),
        h('ul', { class: 'sd-ents' }, dev.entities.map((e) => h('li', { class: e.role === 'technical' || e.role === 'config' ? 'is-tech' : '' }, [h('span', { class: 'sd-ent__n', text: e.name }), h('code', { text: e.id }),
          h('span', { class: 'sd-muted', text: `${e.state}${e.unit ? ` ${e.unit}` : ''}` }), h('span', { class: 'sd-role', text: e.role }),
          // what Home Assistant says about it: integration, device class, supported features, the attributes it reports (names only)
          h('span', { class: 'sd-ent__meta', 'data-k': 'sd-ent-meta', text: [e.platform ? `Integration: ${e.platform}` : '', e.dc ? `Device class: ${e.dc}` : '', e.x && Number.isInteger(e.x.sf) ? `Supported features: ${e.x.sf}` : '',
            e.x && e.x.hv ? `Modes: ${e.x.hv.join(', ')}` : '', e.x && e.x.cm ? `Colour modes: ${e.x.cm.join(', ')}` : '', Array.isArray(e.attrs) && e.attrs.length ? `Attributes: ${e.attrs.join(', ')}` : ''].filter(Boolean).join(' · ') })])))]);
      return h('article', { class: `sd-card${it.sel ? ' is-sel' : ''}`, 'data-k': 'sd-card', 'data-device': dev.device || dev.key, 'data-kind': dev.kind.kind }, [
        h('div', { class: 'sd-card__top' }, [check(it), h('span', { class: `sd-bubble sd-tone-${CAT_TONE[dev.kind.category] || 'muted'}` }, icon(dev.kind.icon)),
          h('div', { class: 'sd-card__id' }, [h('p', { class: 'sd-card__t', text: dev.name }), h('p', { class: 'sd-muted' }, [dev.kind.label, dev.area ? ` · ${dev.area}` : ' · no room'])]), status,
          ignoreMenu(it)]),
        h('div', { class: 'sd-card__rec' }, [h('div', { class: 'sd-rec__txt' }, [h('p', { class: 'sd-rec' }, [icon('mdi:auto-fix'), h('b', { text: `Recommended: ${it.recs[0].label}` })]), rec.why ? h('p', { class: 'sd-muted', text: rec.why }) : null,
          ...(rec.limits || []).map((l) => h('p', { class: 'sd-note sd-note--warn', text: l })),
          h('div', { class: 'sd-rec__btns' }, [
            h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'sd-customize', title: 'Change the proposed widget before it is placed', onclick: () => customize(it) }, [icon('mdi:tune-variant'), h('span', { text: rec.customized ? 'Customized — edit again' : 'Customize' })]),
            h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'sd-later', title: 'Not now — suggest it again tomorrow (or as soon as it changes)', onclick: () => later(it) }, [icon('mdi:clock-outline'), h('span', { text: 'Later' })])])]),
          widgetPreview(it, rec)]),
        h('div', { class: 'sd-grid' }, [
          h('label', {}, [h('span', { text: 'Widget' }), select(String(it.opt), it.recs.map((o, i) => [String(i), o.label]), (v) => { it.opt = Number(v); it.extras = new Set(it.recs[it.opt].extra.map((_, i) => i)); renderList(); }, { 'data-k': 'sd-widget' })]),
          h('label', {}, [h('span', { text: 'Dashboard page' }), select(it.page, pages, (v) => { it.page = v; }, { 'data-k': 'sd-page' })]),
          roomItem ? h('p', { class: 'sd-muted sd-pop', text: `Goes in the popup of the new room “${roomItem.area.name}”.` })
            : pop ? h('label', { class: 'sd-toggle' }, [h('input', { type: 'checkbox', checked: it.popup, 'data-k': 'sd-popup', onchange: (e) => { it.popup = e.target.checked; } }), h('span', { text: `Also in the ${pop.name} popup → ${it.dest.createTab ? `new “${it.dest.tab}” tab` : it.dest.tab}` })])
              : h('p', { class: 'sd-muted sd-pop', text: dev.areaId ? 'No room popup for this room on this dashboard.' : 'Not in a Home Assistant room.' })]),
        rec.extra.length ? h('div', { class: 'sd-extras' }, rec.extra.map((x, i) => h('label', { class: 'sd-toggle' }, [h('input', { type: 'checkbox', checked: it.extras.has(i), onchange: (e) => { if (e.target.checked) it.extras.add(i); else it.extras.delete(i); } }), h('span', { text: `Also add: ${x.label}` })]))) : null,
        details]);
    }
    /** the PROPOSED WIDGET drawn by its real renderer (its proposed bindings: the live values when the server provides Home Assistant) */
    function widgetPreview(it, rec) {
      const R = global.MaisonRegistry, box = h('div', { class: 'sd-pv', 'data-k': 'sd-preview-widget', 'aria-label': `Preview: ${rec.label}` });
      try {
        const T = R.TYPES[rec.type], size = (T && T.size) || { w: 4, h: 4 }, w = Math.max(2, Math.min(6, size.w)) * 62, hh = Math.max(2, Math.min(6, size.h)) * 44;
        const el = R.instantiate(rec.type, R.previewSafe(rec.type, R.fullConfig(rec.type, rec.config || {})));
        el.inert = true; el.style.width = `${w}px`; el.style.height = `${hh}px`;
        const holder = h('div', { class: 'sd-pv__w', style: `width:${w}px;height:${hh}px` }, el);
        box.append(holder);
        requestAnimationFrame(() => { const k = Math.min(1, (box.clientWidth || 240) / w, 160 / hh); holder.style.transform = `scale(${k})`; box.style.height = `${Math.round(hh * k)}px`; });
      } catch (e) { box.append(h('p', { class: 'sd-muted', text: 'No preview for this widget.' })); }
      return box;
    }
    /** CUSTOMIZE: the standard widget configuration (the same dialog as Edit) on the PROPOSED widget — what is applied is what you set */
    function customize(it) {
      const rec = it.recs[it.opt], C = global.MaisonConfigure;
      if (!C) return;
      C.open({ mount: document.querySelector('.ed') || document.body, mode: 'edit', type: rec.type, config: structuredClone(rec.config || {}),
        onApply: ({ config }) => { rec.config = config; rec.customized = true; it.sel = true; renderList(); toast(`${rec.label}: your settings will be used when it is added.`); } });
    }
    /** LATER: hidden until tomorrow — or sooner, when the device changes (the fingerprint); nothing is accepted or changed */
    async function later(it) {
      const dev = it.dev, key = dev && dev.device ? dev.device : dev && dev.useful[0] ? (dev.useful[0].key || '') : '';
      if (!key) return;
      const type = dev.device ? 'device' : 'entity', fp = type === 'device' ? fpDevice(dev) : fpRow(dev.useful[0]);
      const r = await api({ action: 'resolve', items: [{ decision: 'defer', type, key, name: dev.name, fp, hours: 24 }] });
      if (r.ok) { S.scan.ignored = r.ignored; S.items = S.items.filter((x) => x !== it); renderList(); toast(`${dev.name}: suggested again tomorrow, or as soon as it changes.`); }
      else toast(errText(r), true);
    }
    function ignoreMenu(it) {
      const dev = it.dev;
      const opts = [['', 'Ignore…'], ...(dev && dev.device ? [['device', 'Ignore this device']] : []), ...(dev && dev.useful.length === 1 ? [['entity', 'Ignore this entity']] : []), ...(it.change ? [['suggestion', 'Ignore this suggestion']] : [])];
      return select('', opts, async (v) => {
        if (!v) return;
        const key = v === 'device' ? dev.device : v === 'entity' ? (dev.useful[0].key || (S.scan.rows.find((r) => r.id === dev.useful[0].id) || {}).key) : it.change.id;
        const fp = v === 'device' ? fpDevice(dev) : v === 'entity' ? fpRow(S.scan.rows.find((r) => r.key === key) || dev.useful[0]) : undefined;
        const items = [{ decision: 'ignore', type: v, key, name: dev ? dev.name : '', ...(fp ? { fp } : {}) }, ...[it.change, ...(it.changes || [])].filter(Boolean).map((c) => ({ decision: 'ignore', id: c.id }))];
        const r = await api({ action: 'resolve', items });
        if (r.ok) { S.scan.ignored = r.ignored; S.items = S.items.filter((x) => x !== it); renderList(); toast(`${dev ? dev.name : 'The suggestion'} will not be suggested again. Find it under History, ignored & settings.`); }
        else toast(errText(r), true);
      }, { class: 'sd-select sd-ignore', 'aria-label': 'Ignore', 'data-k': 'sd-ignore' });
    }
    const where = (refsList) => [...new Set(refsList.map((x) => `${x.where === 'popup' ? 'popup' : x.where === 'notification' ? '' : 'page'} ${x.holderName}`.trim()))];
    function enhanceCard(it) {
      return h('article', { class: `sd-card${it.sel ? ' is-sel' : ''}`, 'data-k': 'sd-card', 'data-type': 'enhance' }, [
        h('div', { class: 'sd-card__top' }, [check(it), h('span', { class: 'sd-bubble sd-tone-info' }, icon('mdi:puzzle-plus-outline')), h('div', { class: 'sd-card__id' }, [h('p', { class: 'sd-card__t', text: `Enhance existing widget: ${it.dev.name}` }),
          h('p', { class: 'sd-muted', text: 'New capability on a device that is already on your dashboard — no duplicate widget.' })]), badge('New capability', 'info')]),
        h('ul', { class: 'sd-changes' }, it.enh.map((x) => h('li', {}, [icon('mdi:link-plus'), h('span', { text: `Connect ${x.entityName} to “${x.itemName}” (${x.holderName}) as ${x.path.split('.').pop().replace(/([A-Z])/g, ' $1').toLowerCase()}` })])))]);
    }
    function renameCard(it) {
      const c = it.change;
      return h('article', { class: `sd-card${it.sel ? ' is-sel' : ''}`, 'data-k': 'sd-card', 'data-type': 'rename' }, [
        h('div', { class: 'sd-card__top' }, [check(it), h('span', { class: 'sd-bubble sd-tone-violet' }, icon('mdi:rename-box')), h('div', { class: 'sd-card__id' }, [h('p', { class: 'sd-card__t', text: c.name }),
          h('p', { class: 'sd-rename' }, [h('code', { text: c.old }), h('span', { 'aria-hidden': 'true', text: ' → ' }), h('code', { text: c.new })])]),
          it.uncertain ? badge('Possible rename — please confirm', 'warn') : badge('Same entity (Home Assistant registry)', 'violet')]),
        it.used.length ? h('p', { class: 'sd-muted', text: `Update ${plural(it.used.length, 'binding')} on ${where(it.used).join(', ')}. Design, position, size, labels and actions stay as they are.` })
          : h('p', { class: 'sd-muted', text: 'Not used on this dashboard — nothing to update.' })]);
    }
    function retitleCard(it) {
      return h('article', { class: `sd-card${it.sel ? ' is-sel' : ''}`, 'data-k': 'sd-card', 'data-type': it.kind }, [
        h('div', { class: 'sd-card__top' }, [it.rt.length ? check(it) : null, h('span', { class: 'sd-bubble sd-tone-violet' }, icon('mdi:form-textbox')), h('div', { class: 'sd-card__id' }, [h('p', { class: 'sd-card__t', text: it.title }),
          h('p', { class: 'sd-muted', text: it.rt.length ? `Update the title on ${plural(it.rt.length, 'widget / popup', 'widgets / popups')} that show the old name (the design is kept).` : 'No widget shows the old name — nothing to update.' })])])]);
    }
    function roomCard(it) {
      const model = S.model || { pages: [] };
      return h('article', { class: `sd-card sd-card--room${it.sel ? ' is-sel' : ''}`, 'data-k': 'sd-card', 'data-type': 'room' }, [
        h('div', { class: 'sd-card__top' }, [check(it), h('span', { class: 'sd-bubble sd-tone-good' }, icon('mdi:home-plus-outline')), h('div', { class: 'sd-card__id' }, [h('p', { class: 'sd-card__t', text: `New room: ${it.area.name}` }),
          h('p', { class: 'sd-muted', text: it.devs.length ? `${plural(it.devs.length, 'device')}: ${it.devs.slice(0, 6).map((x) => x.name).join(', ')}${it.devs.length > 6 ? '…' : ''}` : 'No devices in it yet.' })]), badge('New room', 'good')]),
        h('p', { class: 'sd-muted', text: 'Creates a room card in your dashboard’s own room-card design and its popup (Lights, Heating, Media, Security, Sensors — only the tabs it needs). Existing rooms are not touched.' }),
        h('div', { class: 'sd-grid' }, [h('label', {}, [h('span', { text: 'Room card on' }), select(it.page, [...(model.pages || []).map((p) => [p.id, p.name || p.id]), ['', 'No card (popup only)']], (v) => { it.page = v; }, { 'data-k': 'sd-room-page' })])])]);
    }
    function roomGoneCard(it) {
      return h('article', { class: `sd-card${it.choice !== 'keep' ? ' is-sel is-danger' : ''}`, 'data-k': 'sd-card', 'data-type': 'roomgone' }, [
        h('div', { class: 'sd-card__top' }, [h('span', { class: 'sd-bubble sd-tone-bad' }, icon('mdi:home-remove-outline')), h('div', { class: 'sd-card__id' }, [h('p', { class: 'sd-card__t', text: `Room removed in Home Assistant: ${it.change.name}` }),
          h('p', { class: 'sd-muted', text: it.pop ? `Its popup “${it.pop.name}” is still on this dashboard.` : 'No popup of this room on this dashboard.' })])]),
        it.pop ? h('div', { class: 'sd-radio' }, [['keep', 'Keep the room card and popup'], ['remove', 'Remove the room card and its popup']].map(([v, t]) => h('label', { class: v === 'remove' ? 'is-danger' : '' }, [h('input', { type: 'radio', name: `rg-${it.change.id}`, value: v, checked: it.choice === v, onchange: () => { it.choice = v; renderList(); } }), h('span', { text: t })]))) : null]);
    }
    function moveCard(it) {
      const opts = [['keep', 'Keep the widgets where they are']];
      if (it.fromPop && it.toPop && it.inFrom.length) opts.push(['move', `Move its widget${it.inFrom.length === 1 ? '' : 's'} from the ${it.fromPop.name} popup to ${it.toPop.name}`], ['copy', `Also add ${it.inFrom.length === 1 ? 'it' : 'them'} to the ${it.toPop.name} popup`]);
      return h('article', { class: `sd-card${it.choice !== 'keep' ? ' is-sel' : ''}`, 'data-k': 'sd-card', 'data-type': 'move' }, [
        h('div', { class: 'sd-card__top' }, [h('span', { class: 'sd-bubble sd-tone-warm' }, icon('mdi:home-switch-outline')), h('div', { class: 'sd-card__id' }, [h('p', { class: 'sd-card__t', text: it.name }),
          h('p', { class: 'sd-muted', text: `Moved from ${it.from} to ${it.to} in Home Assistant.` })]), badge('Relocated', 'warm')]),
        h('p', { class: 'sd-muted', text: 'Main dashboard pages are never reorganised automatically — your layout may intentionally differ from Home Assistant’s rooms.' }),
        h('div', { class: 'sd-radio' }, opts.map(([v, t]) => h('label', {}, [h('input', { type: 'radio', name: `mv-${it.change.id}`, value: v, checked: it.choice === v, onchange: () => { it.choice = v; renderList(); } }), h('span', { text: t })])))]);
    }
    function removedCard(it) {
      const c = it.change;
      const opts = [['keep', 'Keep the widgets (they show “unavailable”)']];
      if (it.replacement) opts.push(['replacement', `Use the new ${it.replacement.dev.name} in the existing widgets`]);
      if (it.used.length) opts.push(['replace', 'Replace the entity in the widgets with…'], ['remove', `Remove ${plural(new Set(it.used.map((x) => x.item)).size, 'widget')} that ${new Set(it.used.map((x) => x.item)).size === 1 ? 'uses' : 'use'} it`]);
      const cands = it.choice === 'replace' ? S.scan.rows.filter((r) => it.dev.entities.some((e) => e.domain === r.domain)).slice(0, 300) : [];
      return h('article', { class: `sd-card${it.choice === 'remove' ? ' is-sel is-danger' : it.choice !== 'keep' ? ' is-sel' : ''}`, 'data-k': 'sd-card', 'data-type': 'removed' }, [
        h('div', { class: 'sd-card__top' }, [h('span', { class: 'sd-bubble sd-tone-bad' }, icon('mdi:minus-circle-outline')), h('div', { class: 'sd-card__id' }, [h('p', { class: 'sd-card__t', text: c.name }),
          h('p', { class: 'sd-muted', text: `${c.kind === 'device_removed' ? 'Device' : 'Entity'} removed from Home Assistant${c.confidence === 'uncertain' ? ' (not found in two scans — limited discovery)' : ''}.` })]), badge(it.used.length ? `Used in ${plural(new Set(it.used.map((x) => x.item)).size, 'widget')}` : 'Not on this dashboard', it.used.length ? 'bad' : 'muted')]),
        it.replacement ? h('div', { class: 'sd-replace', 'data-k': 'sd-replacement' }, [icon('mdi:swap-horizontal'), h('div', {}, [h('p', { class: 'sd-card__t', text: 'Possible device replacement' }),
          h('p', { class: 'sd-muted', text: `Old device: ${c.name} · New device: ${it.replacement.dev.name} — same kind, same room. Update the existing widgets instead of creating new ones?` }),
          it.replacement.missing.length ? h('p', { class: 'sd-note sd-note--warn', text: `Not available on the new device: ${it.replacement.missing.map((e) => e.name || e.id).join(', ')} — those bindings stay as they are.` }) : null])]) : null,
        it.used.length ? h('p', { class: 'sd-muted', text: `Used on ${where(it.used).join(', ')}.` }) : null,
        it.used.length || it.replacement ? h('div', { class: 'sd-radio' }, opts.map(([v, t]) => h('label', { class: v === 'remove' ? 'is-danger' : '' }, [h('input', { type: 'radio', name: `rm-${c.id}`, value: v, checked: it.choice === v, onchange: () => { it.choice = v; renderList(); } }), h('span', { text: t })]))) : null,
        it.choice === 'replace' ? h('label', { class: 'sd-grid' }, [h('span', { text: 'Replacement entity' }), select(it.replace, [['', 'Choose an entity…'], ...cands.map((r) => [r.id, `${r.name} (${r.id})`])], (v) => { it.replace = v; }, { 'data-k': 'sd-replace-entity' })]) : null]);
    }
    function infoCard(it) {
      return h('article', { class: 'sd-card sd-card--info', 'data-k': 'sd-card', 'data-type': 'info' }, [
        h('div', { class: 'sd-card__top' }, [h('span', { class: `sd-bubble sd-tone-${it.tone}` }, icon(it.icon)), h('div', { class: 'sd-card__id' }, [h('p', { class: 'sd-card__t', text: it.title }), h('p', { class: 'sd-muted', text: it.text })])])]);
    }

    /* ---------------------------------------------------------------- the PLAN from the selections */
    function makePlan() {
      const D = E();
      const plan = { add: [], rebind: {}, enhance: [], rooms: [], retitle: [], movePopup: [], remove: [], removePopup: [] };
      const lines = { add: [], bind: [], room: [], danger: [] }, changeIds = new Set();
      const roomAreas = new Set(S.items.filter((x) => x.kind === 'room' && x.sel).map((x) => x.area.id));
      const pageName = (id) => { const p = (S.model.pages || []).find((x) => x.id === id); if (p) return p.name || p.id;
        const sp = String(id).startsWith('sidebar:') && S.model.app && S.model.app.sidebar ? (S.model.app.sidebar.panels || []).find((x) => `sidebar:${x.id}` === id) : null; return sp ? `the sidebar panel “${sp.name}”` : id; };
      S.items.forEach((it) => {
        const ids = [it.change, ...(it.changes || [])].filter(Boolean).map((c) => c.id);
        if (it.kind === 'info') { if (it.accept) ids.forEach((i) => changeIds.add(i)); return; }
        if (it.kind === 'roomgone') { if (it.choice === 'remove' && it.pop) { plan.removePopup.push(it.pop.id); lines.danger.push(`Remove the ${it.pop.name} room popup and its room card`); } ids.forEach((i) => changeIds.add(i)); return; }
        if (it.kind === 'move') {
          if (it.choice !== 'keep' && it.fromPop && it.toPop) { plan.movePopup.push({ from: it.fromPop.id, to: it.toPop.id, items: it.inFrom, copy: it.choice === 'copy' }); lines.bind.push(`${it.choice === 'copy' ? 'Also show' : 'Move'} ${it.name} in the ${it.toPop.name} popup`); }
          ids.forEach((i) => changeIds.add(i)); return;
        }
        if (it.kind === 'removed') {
          if (it.choice === 'remove') { [...new Map(it.used.filter((x) => x.where !== 'notification').map((x) => [`${x.holder}/${x.item}`, x])).values()].forEach((x) => { plan.remove.push({ holder: x.holder, item: x.item }); lines.danger.push(`Remove the widget using ${it.change.name} from ${x.holderName}`); }); }
          if (it.choice === 'replace' && it.replace) { it.dev.entities.forEach((e) => { plan.rebind[e.id] = it.replace; }); lines.bind.push(`Use ${it.replace} instead of ${it.change.name}`); }
          if (it.choice === 'replacement' && it.replacement) {
            Object.assign(plan.rebind, it.replacement.map); lines.bind.push(`Update the widgets of ${it.change.name} to the new ${it.replacement.dev.name} (${plural(Object.keys(it.replacement.map).length, 'binding')})`);
            if (it.replacement.item) { it.replacement.item.sel = false; (it.replacement.item.change ? [it.replacement.item.change.id] : []).forEach((i) => changeIds.add(i)); }
          }
          ids.forEach((i) => changeIds.add(i)); return;
        }
        if (!it.sel) return;
        ids.forEach((i) => changeIds.add(i));
        if (it.kind === 'device') {
          const opt = it.recs[it.opt];
          const page = it.page && !it.page.startsWith('new:') ? it.page : null, newPage = it.page && it.page.startsWith('new:') ? { name: it.page.slice(4), icon: (it.dest.newPage && it.dest.newPage.icon) || 'plug' } : null;
          const inRoom = roomAreas.has(it.dev.areaId);
          const popup = !inRoom && it.popup ? it.dest.popup : null;
          plan.add.push({ device: it.dev, option: opt, extra: [...it.extras], page, newPage, popup, tab: it.dest.tab, createTab: it.dest.createTab });
          if (page || newPage) lines.add.push(`Add ${opt.label} for ${it.dev.name} to ${page ? pageName(page) : `a new “${newPage.name}” page`}${[...it.extras].length ? ' (with its extra widget)' : ''}`);
          if (popup) lines.add.push(`Add ${it.dev.name} to the ${(S.model.popups.find((p) => p.id === popup) || {}).name} popup${it.dest.createTab ? ` (new ${it.dest.tab} tab)` : ''}`);
        } else if (it.kind === 'enhance') {
          it.enh.forEach((x) => { plan.enhance.push({ holder: x.holder, item: x.item, path: x.path, entity: x.entity }); lines.bind.push(`Connect ${x.entityName} to “${x.itemName}”`); });
        } else if (it.kind === 'rename') {
          plan.rebind[it.change.old] = it.change.new; if (it.used.length) lines.bind.push(`Update ${plural(it.used.length, 'binding')}: ${it.change.old} → ${it.change.new}`);
        } else if (it.kind === 'retitle' || it.kind === 'roomname') {
          plan.retitle.push(...it.rt); if (it.rt.length) lines.bind.push(`${it.title} — update ${plural(it.rt.length, 'title')}`);
        } else if (it.kind === 'room') {
          plan.rooms.push({ area: it.area, devices: it.devs, page: it.page || null, rowsById: S.ctx.rowsById });
          lines.room.push(`Create the room “${it.area.name}”: its popup${it.page ? ` and a room card on ${pageName(it.page)}` : ''}`);
        }
      });
      return { plan, lines, changeIds: [...changeIds] };
    }

    /* ---------------------------------------------------------------- 3 · PREVIEW (Review dashboard updates) */
    function preview() {
      if (!S.model) { toast('Choose a dashboard to update first.', true); return; }
      const { plan, lines, changeIds } = makePlan();
      const R = global.MaisonRegistry;
      const res = E().build(S.model, plan, R);
      const hasWork = lines.add.length + lines.bind.length + lines.room.length + lines.danger.length > 0;
      const sec = (title, list, ic, tone) => (list.length ? h('section', { class: `sd-sec sd-tone-${tone}` }, [h('p', { class: 'sd-sec__t' }, [icon(ic), title]), h('ul', {}, list.map((t) => h('li', { text: t })))]) : null);
      const busyEdit = ed() && ed().dashboard && ed().dashboard() && ed().dashboard().id === S.dash && ed().isDirty && ed().isDirty();
      set([h('div', { class: 'sd-preview', 'data-k': 'sd-preview' }, [
        h('p', { class: 'sd-hero__t', text: 'Review dashboard updates' }),
        h('p', { class: 'sd-muted', text: `Dashboard: ${S.dashName || ''}. ${hasWork ? 'The following changes will be made:' : 'No dashboard change is selected — the selected items are only marked as reviewed.'}` }),
        sec('Additions', lines.add, 'mdi:plus-circle-outline', 'good'), sec('Rooms', lines.room, 'mdi:home-plus-outline', 'good'), sec('Binding and title updates', lines.bind, 'mdi:link-variant', 'info'),
        sec('Removals — destructive, explicitly chosen', lines.danger, 'mdi:alert-outline', 'bad'),
        ...(res.notes || []).map((n) => h('p', { class: 'sd-note', text: n })),
        res.ok ? h('p', { class: 'sd-safe' }, [icon('mdi:shield-check-outline'), ' Existing widgets and dashboard layouts are preserved: nothing else moves, no widget design changes, no Widget Studio design is touched.'])
          : h('div', { class: 'sd-note sd-note--bad', role: 'alert', 'data-k': 'sd-build-error' }, [h('b', { text: 'These changes cannot be applied: ' }), (res.errors || []).join(' · ')]),
        busyEdit ? h('p', { class: 'sd-note sd-note--warn', 'data-k': 'sd-dirty' }, [icon('mdi:content-save-alert-outline'), ' This dashboard has unsaved changes in the editor. Save or discard them first — Smart Discovery never overwrites unsaved work.']) : null])],
      [h('button', { type: 'button', class: 'ed-btn', 'data-k': 'sd-back', onclick: () => review() }, h('span', { text: 'Back' })),
        h('button', { type: 'button', class: 'ed-btn', onclick: () => d.close() }, h('span', { text: 'Cancel' })),
        h('span', { class: 'sd-foot__gap' }),
        h('button', { type: 'button', class: `ed-btn ed-btn--primary${lines.danger.length ? ' sd-btn--danger' : ''}`, 'data-k': 'sd-apply', disabled: !res.ok || busyEdit,
          onclick: (e) => { e.currentTarget.disabled = true; apply(hasWork ? res.model : null, changeIds, res.summary); } }, h('span', { text: hasWork ? (lines.danger.length ? 'Apply, including removals' : 'Apply selected changes') : 'Mark as reviewed' }))]);
    }

    /* ---------------------------------------------------------------- 4 · APPLY + RESULT + UNDO */
    async function apply(model, changeIds, summary) {
      let r;
      if (model) {
        const batch = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
        S.lastBatch = batch;
        r = await api({ action: 'apply', batch, id: S.dash, revision: S.revision, dashboard: model, changes: changeIds, summary });
      } else r = await api({ action: 'resolve', items: changeIds.map((id) => ({ decision: 'accept', id })) });
      if (!r.ok) {
        set(h('div', { class: 'sd-empty sd-empty--bad', role: 'alert', 'data-k': 'sd-apply-error' }, [icon('mdi:alert-circle-outline', 'sd-empty__ic'), h('p', { class: 'sd-empty__t', text: 'The dashboard was not changed' }), h('p', { class: 'sd-muted', text: errText(r) })]),
          [h('button', { type: 'button', class: 'ed-btn', onclick: () => d.close() }, h('span', { text: 'Close' })), h('button', { type: 'button', class: 'ed-btn ed-btn--primary', onclick: () => scan() }, h('span', { text: 'Scan again' }))]);
        return;
      }
      const s = summary || {};
      const facts = model ? [s.added && plural(s.added, 'widget') + ' added', s.popups && plural(s.popups, 'widget') + ' added to room popups', s.bindings && plural(s.bindings, 'binding') + ' updated', s.rooms && plural(s.rooms, 'room') + ' created',
        s.pages && plural(s.pages, 'page') + ' created', s.updated && plural(s.updated, 'title / widget', 'titles / widgets') + ' updated', s.removed && plural(s.removed, 'widget') + ' removed'].filter(Boolean) : [`${plural(changeIds.length, 'change')} marked as reviewed`];
      const isOpen = ed() && ed().dashboard && ed().dashboard() && ed().dashboard().id === S.dash;
      if (model && isOpen && ed().reload) await ed().reload();
      const undoBtn = model ? h('button', { type: 'button', class: 'ed-btn', 'data-k': 'sd-undo', onclick: async (e) => {
        e.currentTarget.disabled = true;
        const u = await api({ action: 'undo', batch: S.lastBatch });
        if (u.ok) { if (isOpen && ed().reload) await ed().reload(); toast('Undone — the dashboard is back as it was.'); set(h('div', { class: 'sd-empty', 'data-k': 'sd-undone' }, [icon('mdi:undo-variant', 'sd-empty__ic'), h('p', { class: 'sd-empty__t', text: 'Undone' }), h('p', { class: 'sd-muted', text: 'The dashboard is exactly as it was before. The changes are pending again in Smart Discovery.' })]), [h('button', { type: 'button', class: 'ed-btn ed-btn--primary', onclick: () => d.close() }, h('span', { text: 'Close' }))]); }
        else toast(errText(u), true);
      } }, [icon('mdi:undo-variant'), h('span', { text: 'Undo' })]) : null;
      set(h('div', { class: 'sd-done', 'data-k': 'sd-done', role: 'status' }, [h('span', { class: 'sd-done__ic' }, icon('mdi:check-bold')), h('p', { class: 'sd-hero__t', text: model ? 'Dashboard successfully updated' : 'Marked as reviewed' }),
        h('ul', { class: 'sd-done__facts' }, facts.map((f) => h('li', { text: f }))), model ? h('p', { class: 'sd-muted', text: 'Your existing dashboard design has been preserved.' }) : null]),
      [undoBtn, h('span', { class: 'sd-foot__gap' }), h('button', { type: 'button', class: 'ed-btn', onclick: () => scan() }, h('span', { text: 'Scan again' })),
        h('button', { type: 'button', class: 'ed-btn ed-btn--primary', 'data-k': 'sd-view', onclick: () => { d.close(); if (!isOpen && model) location.href = `${location.pathname}?d=${encodeURIComponent(S.dash)}`; } }, h('span', { text: model ? 'View the dashboard' : 'Close' }))]);
    }
    async function markReviewed() {
      const ids = S.items.filter((x) => x.sel || (x.kind === 'info' && x.accept)).flatMap((x) => [x.change, ...(x.changes || [])].filter(Boolean).map((c) => c.id));
      if (!ids.length) { toast('Select the changes to mark as reviewed first.', true); return; }
      apply(null, [...new Set(ids)], null);
    }

    /* ---------------------------------------------------------------- HISTORY · IGNORED · SETTINGS */
    async function extras() {
      const st = await api(null, { method: 'GET' });
      if (!st.ok) { toast(errText(st), true); return; }
      const autoSel = select(st.settings.auto, [['off', 'Off — only when I click Discover'], ['open', 'When IniqDash opens'], ['15m', 'Every 15 minutes'], ['30m', 'Every 30 minutes'], ['1h', 'Every hour'], ['6h', 'Every 6 hours'], ['1d', 'Once a day']],
        async (v) => { const r = await api({ action: 'settings', auto: v }); toast(r.ok ? 'Saved.' : errText(r), !r.ok); }, { 'data-k': 'sd-auto' });
      const H = { baseline: 'First scan (starting point)', scan: 'Scan', scan_failed: 'Scan failed', reviewed: 'Marked as reviewed', applied: 'Applied to a dashboard', undone: 'Undone' };
      const ign = h('ul', { class: 'sd-ignored', 'data-k': 'sd-ignored' }, (st.ignored || []).length ? st.ignored.map((i) => h('li', {}, [h('span', { text: `${i.name} (${i.type})${i.until ? ` · later, until ${new Date(i.until).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : i.fp ? ' · until it changes' : ''}` }), h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'sd-unignore', onclick: async (e) => {
        const r = await api({ action: 'resolve', items: [{ decision: 'unignore', type: i.type, key: i.key }] });
        if (r.ok) { e.currentTarget.closest('li').remove(); toast(`${i.name} can be suggested again.`); } else toast(errText(r), true);
      } }, h('span', { text: 'Suggest again' }))])) : [h('li', { class: 'sd-muted', text: 'Nothing ignored.' })]);
      const hist = h('ul', { class: 'sd-hist', 'data-k': 'sd-history' }, (st.history || []).slice(0, 20).map((x) => h('li', {}, [h('span', { class: 'sd-muted', text: when(x.at) }), h('span', { text: `${H[x.what] || x.what}${x.changes ? ` · ${plural(x.changes, 'change')}` : ''}${x.error ? ` · ${ERR[x.error] ? x.error : 'error'}` : ''}${x.added ? ` · ${plural(x.added, 'widget')} added` : ''}` })])));
      const batches = h('ul', { class: 'sd-hist', 'data-k': 'sd-batches' }, (st.batches || []).slice(0, 10).map((b) => h('li', {}, [h('span', { class: 'sd-muted', text: when(b.at) }), h('span', { text: `${(S.dashes.find((x) => x.id === b.dashboard) || {}).name || 'Dashboard'}: ${plural(b.summary.added + b.summary.popups, 'widget')} added, ${plural(b.summary.bindings, 'binding')} updated${b.undone ? ' · undone' : ''}` }),
        b.undone ? null : h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'sd-undo-batch', onclick: async (e) => { e.currentTarget.disabled = true; const u = await api({ action: 'undo', batch: b.id }); toast(u.ok ? 'Undone.' : errText(u), !u.ok); if (u.ok && ed() && ed().dashboard && ed().dashboard() && ed().dashboard().id === b.dashboard && ed().reload) await ed().reload(); } }, h('span', { text: 'Undo' }))])));
      set(h('div', { class: 'sd-extra' }, [
        h('section', { class: 'sd-sec' }, [h('p', { class: 'sd-sec__t' }, [icon('mdi:timer-sync-outline'), 'Automatic discovery']), h('label', { class: 'sd-grid' }, [h('span', { text: 'Check Home Assistant for changes' }), autoSel]),
          h('p', { class: 'sd-muted', text: 'Automatic checks run while IniqDash is open in a browser (one scan at a time, whichever screen is open). To check while no screen is open, the server administrator can schedule discovery-cron.php (see the documentation). Checks never change a dashboard: they only tell you when something new is found.' }),
          h('p', { class: 'sd-muted', text: `Last successful scan: ${when(st.lastScan && st.lastScan.at)}${st.lastFail ? ` · last failed: ${when(st.lastFail.at)}` : ''}${st.counts ? ` · pending: ${Object.values(st.counts).reduce((a, b) => a + b, 0)}` : ''}` })]),
        h('section', { class: 'sd-sec' }, [h('p', { class: 'sd-sec__t' }, [icon('mdi:eye-off-outline'), 'Ignored devices, entities and suggestions']), ign]),
        h('section', { class: 'sd-sec' }, [h('p', { class: 'sd-sec__t' }, [icon('mdi:undo-variant'), 'Applied updates (undo)']), batches.children.length ? batches : h('p', { class: 'sd-muted', text: 'No update applied yet.' })]),
        h('section', { class: 'sd-sec' }, [h('p', { class: 'sd-sec__t' }, [icon('mdi:history'), 'History']), hist])]),
      [h('button', { type: 'button', class: 'ed-btn', 'data-k': 'sd-back', onclick: () => (S.scan ? review() : scan()) }, h('span', { text: 'Back' }))]);
    }

    /* ---------------------------------------------------------------- the ONLINE DEMO: simulate changes in the simulated home */
    function demoTools() {
      const go = async (scenario) => { const r = await api({ action: 'simulate', scenario }); if (!r.ok) { toast(errText(r), true); return; } scan(); };
      return h('div', { class: 'sd-demo', 'data-k': 'sd-demo' }, [h('p', { class: 'sd-demo__t' }, [icon('mdi:flask-outline'), h('b', { text: ' Try it in the simulated home' }), h('span', { class: 'sd-muted', text: ' — simulated changes, this visitor only' })]),
        h('div', { class: 'sd-demo__b' }, [['new', 'Simulate new devices', 'mdi:plus-box-multiple-outline'], ['rename', 'Rename an entity', 'mdi:rename-box'], ['move', 'Move a device', 'mdi:home-switch-outline'],
          ['remove', 'Remove a device', 'mdi:minus-box-outline'], ['capability', 'New capabilities', 'mdi:star-four-points-outline'], ['reset', 'Reset the simulation', 'mdi:restore']]
          .map(([s, t, ic]) => h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': `sd-sim-${s}`, onclick: () => go(s) }, [icon(ic), h('span', { text: t })])))]);
    }

    /* ---------------------------------------------------------------- small notices inside the window */
    function toast(text, bad = false) {
      const t = h('p', { class: `sd-toast${bad ? ' sd-toast--bad' : ''}`, role: bad ? 'alert' : 'status', text });
      d.append(t); setTimeout(() => t.remove(), 4200);
    }

    scan();
    return d;
  }

  /* ======================================================================== AUTOMATIC CHECK + NOTIFICATION */
  let autoTimer = null, shownFp = null;
  async function auto() {
    const run = async () => {
      if (document.hidden) return;
      const r = await api({ action: 'auto' });
      if (!r || !r.ok || !r.notice || r.notice.fp === shownFp || open1) return;
      shownFp = r.notice.fp;
      notifyFound(r.notice);
    };
    const st = await api(null, { method: 'GET' });
    if (!st || !st.ok || !st.configured || st.settings.auto === 'off') return;
    await run();
    if (autoTimer) clearInterval(autoTimer);
    if (st.settings.auto !== 'open') autoTimer = setInterval(run, 5 * 60 * 1000);       // the server decides when a scan is really due
  }
  /** ONE grouped notification for a set of notable changes: Review changes · Remind me later · Dismiss (reviewable any time) */
  function notifyFound(n) {
    const c = n.counts || {};
    const parts = [c.devices && plural(c.devices, 'new device'), c.entities && plural(c.entities, 'new entity', 'new entities'), c.areas && plural(c.areas, 'new room'), c.renamed && plural(c.renamed, 'renamed entity', 'renamed entities') + ' used on a dashboard',
      c.removed && plural(c.removed, 'removed device') + ' used on a dashboard', c.capabilities && plural(c.capabilities, 'new capability', 'new capabilities')].filter(Boolean);
    const el = h('div', { class: 'sd-notice', role: 'dialog', 'aria-label': 'Smart Discovery', 'data-k': 'sd-notice' }, [
      h('div', { class: 'sd-notice__top' }, [h('span', { class: 'sd-bubble sd-tone-good' }, icon('mdi:radar')), h('div', {}, [h('p', { class: 'sd-card__t', text: c.devices || c.areas ? 'New devices discovered' : 'Changes in Home Assistant' }),
        h('p', { class: 'sd-muted', text: `${parts.join(', ')} ${parts.length === 1 ? 'is' : 'are'} available in Home Assistant.` })])]),
      h('div', { class: 'sd-notice__b' }, [
        h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'sd-notice-dismiss', onclick: () => { api({ action: 'notice', fp: n.fp, how: 'dismissed' }); el.remove(); } }, h('span', { text: 'Dismiss' })),
        h('button', { type: 'button', class: 'ed-btn ed-btn--sm', 'data-k': 'sd-notice-later', onclick: () => { api({ action: 'notice', fp: n.fp, how: 'later' }); el.remove(); } }, h('span', { text: 'Remind me later' })),
        h('button', { type: 'button', class: 'ed-btn ed-btn--sm ed-btn--primary', 'data-k': 'sd-notice-review', onclick: () => { api({ action: 'notice', fp: n.fp, how: 'shown' }); el.remove(); open({ filter: 'all' }); } }, h('span', { text: 'Review changes' }))])]);
    document.body.append(el);
    fillIcons(el);
    // the dashboard's own notification centre keeps a line of it (the inbox), like every notification it shows
    if (global.MaisonInbox && global.MaisonInbox.current) { try { global.MaisonInbox.current().add({ title: 'New devices discovered', message: parts.join(', '), icon: 'mdi:radar', tone: 'info', category: 'system' }); } catch (e) { /* no inbox */ } }
  }

  global.IniqDiscoveryUI = Object.freeze({ open, auto, notifyFound });
})(window);
