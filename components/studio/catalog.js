/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   THE ONLINE GALLERY — ready-made Widget Studio designs from the published catalog (packaging/catalog.mjs), in BOTH editions: only their
   pictures are shown; a click installs the design package (the server downloads it, checks its SHA-256 and installs it with the ordinary
   package checks). An installed design whose catalog version is newer shows "Update to x.y.z" — updates are only ever installed by hand.

     IniqStudioCatalog.open({ host, library, onInstalled?(result), onStatus?(text) }) → { close }
     IniqStudioCatalog.updates(library) → Promise<number>   how many installed designs have a newer version (0 when unreachable)

   The library adapter (components/studio/library.js · ha/frontend/src/library.js) provides:
     catalogAvailable() · catalog(refresh) · catalogPreview(id) → Promise<url | null> · catalogInstall(id, reinstall) · catalogSource(url | null)
   ========================================================================== */
(function (global) {
  'use strict';
  const CATS = [['appliances', 'Appliances'], ['climate', 'Climate'], ['energy', 'Energy'], ['security', 'Security'], ['controls', 'Lights & controls'],
    ['weather', 'Weather & time'], ['overview', 'Overview'], ['other', 'Other']];
  const WHY = { unreachable: 'the gallery cannot be reached (no internet connection, or the address is wrong)', not_found: 'no gallery at this address',
    invalid: 'this address does not serve an IniqDash gallery', checksum: 'the download did not match the gallery’s checksum — nothing was installed',
    already_installed: 'this version is already installed', downgrade: 'a newer version is already installed', engine_too_old: 'it needs a newer IniqDash',
    pictures_unsupported: 'it brings its own pictures, which this edition cannot store yet', demo: 'not in the online demo', too_large: 'the package is too large' };
  const why = (r) => `${WHY[r.error] || r.error}${r.detail && r.error !== 'invalid' ? ` (${r.detail})` : ''}`;

  async function updates(library) {
    if (!library || !library.catalogAvailable || !library.catalogAvailable()) return 0;
    try { const r = await library.catalog(false); return r && r.ok ? r.updates || 0 : 0; } catch (e) { return 0; }
  }

  function open({ host, library, onInstalled, onStatus }) {
    const G = global.IniqStudioGallery;
    if (!G || !library || !library.catalog) return null;
    let data = null, g = null;
    const say = (t) => { const p = g && g.el.querySelector('.iqsg__ttl p'); if (p) p.textContent = t; if (onStatus) onStatus(t); };
    const intro = 'Ready-made designs. Click one to install it — an installed design shows when a newer version is available.';
    const items = () => (data && data.ok ? data.packages : []).map((p) => {
      const st = p.incompatible ? 'incompatible' : p.update ? 'update' : p.installed ? 'installed' : 'new';
      const badges = p.incompatible ? [{ text: 'Incompatible', kind: 'warn' }, `Needs a newer IniqDash${p.installed ? ` · installed ${p.installed}` : ''}`] : p.update ? [{ text: `Update to ${p.version}`, kind: 'update' }, `Installed ${p.installed}`]
        : p.installed ? [{ text: p.installed === p.version ? 'Installed' : `Installed ${p.installed}`, kind: 'ok' }] : [`Version ${p.version}`];
      return { key: `cat:${p.id}`, name: p.name, sub: `${(CATS.find(([c]) => c === p.category) || [null, 'Other'])[1]} · ${p.widgets} widget${p.widgets === 1 ? '' : 's'}`,
        desc: p.description || '', group: p.update ? '__updates' : p.installed ? '__installed' : p.category || 'other', icon: 'mdi:package-variant-closed', badges, pkg: p,
        filter: { category: p.category || 'other', state: st }, aspect: 1.4,
        attrs: { 'data-id': p.id, 'data-state': st },
        title: `${p.name} ${p.version}${p.description ? ` — ${p.description}` : ''}`,
        preview: p.preview ? (box) => { box.dataset.drawn = ''; library.catalogPreview(p.id).then((url) => { if (url && box.isConnected) box.replaceChildren(Object.assign(document.createElement('img'), { className: 'iqcat__img', src: url, alt: '', loading: 'lazy' })); }); } : null };
    });
    const o = { host, k: 'wst-catalog', cardK: 'wst-catcard', title: 'Online gallery', intro: 'Loading the gallery…', searchPlaceholder: 'Search designs — e.g. light, washing machine',
      items: [], views: ['grid', 'list'], sorts: [['name', 'Name']], remember: 'studio-catalog', empty: 'Loading…',
      groups: [['__updates', 'Updates available'], ...CATS, ['__installed', 'Installed']],
      filters: [{ id: 'state', label: 'Show', options: [['new', 'Not installed'], ['installed', 'Installed'], ['update', 'Updates'], ['incompatible', 'Incompatible']], chips: true }],
      actions: [{ k: 'wst-cat-updateall', label: 'Update all', icon: 'mdi:update', primary: true, onClick: () => updateAll() },
        { k: 'wst-cat-refresh', label: 'Refresh', icon: 'mdi:refresh', onClick: () => load(true) },
        ...(library.catalogSource ? [{ k: 'wst-cat-source', label: 'Address…', icon: 'mdi:link-variant', title: 'Where the gallery is read from', onClick: () => source() }] : [])],
      onPick: (it, e) => install(it, e.currentTarget), onClose: () => { g = null; } };
    g = G.open(o);
    const upBtn = () => g && g.el.querySelector('[data-k="wst-cat-updateall"]');
    function paint() {
      if (!g) return;
      const n = data && data.ok ? data.updates || 0 : 0, b = upBtn();
      if (b) { b.hidden = n === 0; b.querySelector('span:last-child').textContent = `Update all (${n})`; }
      if (data && !data.ok) o.empty = `Not available: ${why(data)}.`;
      else o.empty = 'No design matches.';
      g.refresh(items());
    }
    async function load(refresh) {
      say(refresh ? 'Checking the gallery…' : 'Loading the gallery…');
      try { data = await library.catalog(refresh); } catch (e) { data = { ok: false, error: 'unreachable' }; }
      paint();
      say(data.ok ? `${data.packages.length} design${data.packages.length === 1 ? '' : 's'}${data.updates ? ` · ${data.updates} update${data.updates === 1 ? '' : 's'} available` : ''}. ${intro}` : `The online gallery is not available: ${why(data)}.`);
    }
    async function run(p, reinstall) {
      const r = await library.catalogInstall(p.id, reinstall);
      if (r && r.ok && onInstalled) onInstalled(r);
      return r || { ok: false, error: 'unreachable' };
    }
    async function install(it, cardEl) {
      const p = it.pkg; if (!p) return;
      if (p.incompatible) { say(`${p.name} ${p.version} needs a newer IniqDash — update IniqDash first. Nothing was installed.`); return; }
      const ask = (t) => !global.confirm || global.confirm(t);
      let reinstall = false;
      if (p.update) { if (!ask(`Update ${p.name} from ${p.installed} to ${p.version}?\n\nDashboards that use it keep it and show the new version. Changes you made to its widgets are replaced.`)) return; }
      else if (p.installed) { if (p.installed !== p.version || !ask(`${p.name} ${p.version} is already installed. Install it again (changes you made to its widgets are replaced)?`)) return; reinstall = true; }
      if (cardEl) cardEl.classList.add('is-busy');
      say(`${p.update ? 'Updating' : 'Installing'} ${p.name}…`);
      const r = await run(p, reinstall);
      if (cardEl) cardEl.classList.remove('is-busy');
      await load(false);
      say(r.ok ? `${r.package.name} ${r.package.version} ${r.action}${r.action === 'installed' ? ' — it is in your library now' : ''}.` : `${p.name} was not installed: ${why(r)}.`);
    }
    async function updateAll() {
      const list = (data && data.ok ? data.packages : []).filter((p) => p.update);
      if (!list.length || (global.confirm && !global.confirm(`Update ${list.length} design${list.length === 1 ? '' : 's'}: ${list.map((p) => `${p.name} ${p.installed} → ${p.version}`).join(', ')}?\n\nChanges you made to their widgets are replaced.`))) return;
      let ok = 0; const bad = [];
      for (const p of list) { say(`Updating ${p.name}…`); const r = await run(p, false); if (r.ok) ok++; else bad.push(`${p.name}: ${why(r)}`); }
      await load(false);
      say(`${ok} design${ok === 1 ? '' : 's'} updated${bad.length ? ` · not updated — ${bad.join('; ')}` : ''}.`);
    }
    async function source() {
      const cur = data && data.source ? data.source : '';
      const v = global.prompt ? global.prompt(`The gallery’s address (empty: the default${data && data.default ? `, ${data.default}` : ''}):`, data && data.custom ? cur : '') : null;
      if (v === null) return;
      const r = await library.catalogSource(v.trim() || null);
      if (!r.ok) { say(`Address not changed: ${why(r)}.`); return; }
      await load(true);
    }
    load(false);
    return { close: () => g && g.close() };
  }

  global.IniqStudioCatalog = Object.freeze({ open, updates });
})(window);
