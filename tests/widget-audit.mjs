/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE WIDGET AUDIT — every registered widget type (MaisonRegistry.TYPES), on the hosted demo's SIMULATED home (no real Home Assistant):
//   gallery (category + a tile in Add) · insertion (rendered on the grid) · property sections (no lost / doubled setting) · an edit re-renders
//   it · a Home Assistant entity of its domain binds (simulated) · a MISSING entity fails gracefully ("Not found", no exception) · resize ·
//   save → reload keeps its configuration · light and dark themes · desktop / tablet / phone widths (visible, inside the screen)
// Writes the matrix to docs/development/widget-audit.md (AUDIT_WRITE=0 to skip) and fails on any red cell.
import fs from 'node:fs';
import { live } from './lib/live.mjs';
import { check, playwright } from './lib/harness.mjs';

let L, br;
const rows = [];
// a type whose entity only applies in a mode (an Action / a Button that runs a Home Assistant action) is audited in that mode
const NEEDS = { action: { run: 'ha' }, button: { action: 'ha' } };
const sid = (t) => String(t).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 60);
try {
  L = await live({ publicDemo: {} });
  br = await playwright().chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 }, extraHTTPHeaders: { 'X-Forwarded-Proto': 'https' } });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const E = (fn, a) => page.evaluate(fn, a), wait = (ms = 300) => page.waitForTimeout(ms);
  const boot = async () => {
    await page.waitForFunction(() => window.editor && window.MaisonRegistry && window.IniqHA, null, { timeout: 30000 });
    const wel = await page.waitForSelector('[data-k=tour-skip]', { timeout: 6000 }).catch(() => null); if (wel) { await wel.click(); await wait(400); }
  };
  await page.goto(`${L.base}/`); await boot();

  // ---------------------------------------------------------------- the types, their gallery tiles, their property sections
  const types = await E(() => {
    const R = window.MaisonRegistry, F = window.MaisonForm, HA = window.IniqHA;
    return Object.entries(R.TYPES).filter(([, T]) => !T.missing).map(([type, T]) => {
      let form = null, err = null; try { form = F.create({ type, config: R.fullConfig(type, {}), onChange: () => {} }); } catch (e) { err = String(e); }
      const want = {}; T.fields.forEach((f) => { want[f.key] = (want[f.key] || 0) + 1; });
      const got = {}; if (form) form.el.querySelectorAll('.ef-field[data-key]').forEach((w) => { got[w.dataset.key] = (got[w.dataset.key] || 0) + 1; });
      const text = T.fields.find((f) => f.type === 'text' && /^(name|title|label|primary|heading|text|caption)$/.test(f.key) && !f.when && !/not shown/i.test(f.help || ''));   // (an editor-only name is not drawn)
      const entity = T.fields.find((f) => f.key === 'entity' && f.type === 'entity');
      return { type, label: T.label, category: T.category || '', group: T.group || '', hidden: !!T.hidden, container: !!T.isContainer, size: T.size || { w: 4, h: 4 },
        sections: form ? [...form.el.querySelectorAll(':scope > .ef-sec')].map((s) => s.querySelector('.ef-sec__h').textContent) : [], formErr: err,
        lost: Object.keys(want).filter((k) => (got[k] || 0) < want[k]), doubled: Object.keys(want).filter((k) => (got[k] || 0) > want[k]),
        textKey: text ? text.key : null, entityKey: entity ? 'entity' : null, binding: !!(HA.bindings && HA.bindings[type]), domains: (HA.domainsFor && HA.domainsFor(type)) || null };
    });
  });
  await E(() => window.editor.setEditing(true)); await wait(400);
  await page.click('[data-k=add]'); await page.waitForSelector('dialog.ed-dlg--cfg[open] .ecfg-tile', { timeout: 15000 }); await wait(800);
  const tiles = await E(() => [...document.querySelectorAll('dialog.ed-dlg--cfg[open] .ecfg-tile[data-type]')].map((t) => ({ type: t.dataset.type, thumb: !!t.querySelector('svg, img, canvas, .ecfg-thumb > *, [class*=thumb] > *') })));
  await page.keyboard.press('Escape'); await wait(400);
  const tileOf = (t) => tiles.find((x) => x.type === t);

  // ---------------------------------------------------------------- one page with every type: bound to a simulated entity of its domain
  const ents = await E(async () => (await window.IniqHA.entities()).map((e) => ({ id: e.id, domain: e.domain })));
  const pick = (domains) => (domains && domains.length ? ents.find((e) => domains.includes(e.domain)) : null);
  let y = 1;
  const items = types.map((t) => {
    const w = Math.min(12, Math.max(2, t.size.w || 4)), h = Math.max(2, t.size.h || 4);
    const e = t.entityKey && t.binding ? pick(t.domains) : null;
    const it = { id: `a_${sid(t.type)}`, type: t.type, parent: null, config: { ...(e ? { ...(NEEDS[t.type] || {}), entity: e.id } : {}) }, layout: { desktop: { x: 1, y, w, h }, tablet: { x: 1, y, w: Math.min(8, w), h }, mobile: { w: 4, h } } };
    t.bound = e ? e.id : null; y += h;
    return it;
  });
  // the twin with a MISSING entity (same domain, an id the home does not have)
  const missing = types.filter((t) => t.entityKey && t.binding && t.domains && t.domains.length).map((t) => {
    const it = { id: `m_${sid(t.type)}`, type: t.type, parent: null, config: { ...(NEEDS[t.type] || {}), entity: `${t.domains[0]}.audit_missing_entity` }, layout: { desktop: { x: 1, y, w: 6, h: 4 }, tablet: { x: 1, y, w: 6, h: 4 }, mobile: { w: 4, h: 4 } } };
    y += 4; return it;
  });
  const setRes = await E(({ items }) => {
    const R = window.MaisonRegistry, m = window.editor.getModel();
    const pg = { ...m.pages[0], id: m.pages[0].id, items: items.map((it) => ({ ...it, config: R.fullConfig(it.type, it.config) })) };
    m.pages = [pg, ...m.pages.slice(1)];
    const r = window.editor.setModel(m); return r && r.ok !== false ? { ok: true } : r;
  }, { items: [...items, ...missing] });
  check('the audit page (every type + a missing-entity twin of each bound type) is accepted by the editor', setRes.ok, JSON.stringify(setRes).slice(0, 400));
  await wait(4500);
  const probe = () => E(() => {
    const out = {};
    document.querySelectorAll('[data-grid-id]').forEach((cell) => {
      const id = cell.dataset.gridId; if (!/^[am]_/.test(id)) return;
      const r = cell.getBoundingClientRect(), badge = [...cell.querySelectorAll('.iqha__badge')].map((b) => b.textContent).join(' ');
      out[id] = { w: Math.round(r.width), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right), kids: cell.querySelectorAll('*').length, text: (cell.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200), badge,
        color: (() => { const x = cell.querySelector('*:not(.ed-sel):not(.ed-handle)'); return x ? getComputedStyle(x).color + '|' + getComputedStyle(x).backgroundColor : ''; })() };
    });
    return { cells: out, vw: window.innerWidth };
  });
  const p0 = await probe();
  const errs0 = errors.length;

  // ---------------------------------------------------------------- edits re-render (the configuration changed in the editor model)
  const edits = await E(async ({ list }) => {
    const R = window.MaisonRegistry, m = window.editor.getModel(), res = {};
    list.forEach(({ type, id, key }) => { const it = m.pages[0].items.find((x) => x.id === id); if (it) R.setPath(it.config, key, `Audit ${type}`); });
    window.editor.setModel(m); await new Promise((r) => setTimeout(r, 1500));
    list.forEach(({ type, id }) => { const c = document.querySelector(`[data-grid-id="${id}"]`); const want = `audit ${type}`.toLowerCase(); res[type] = !!c && (c.textContent.toLowerCase().includes(want) || [...c.querySelectorAll('[aria-label]')].some((x) => x.getAttribute('aria-label').toLowerCase().includes(want))); });
    return res;
  }, { list: types.filter((t) => t.textKey).map((t) => ({ type: t.type, id: `a_${sid(t.type)}`, key: t.textKey })) });

  // ---------------------------------------------------------------- resize (desktop width −1 column, or +1)
  const before = await probe();
  const resized = await E(async () => {
    const m = window.editor.getModel();
    m.pages[0].items.filter((x) => /^a_/.test(x.id)).forEach((x) => { const d = x.layout.desktop; d.w = d.w >= 12 ? 11 : d.w + 1; });
    window.editor.setModel(m); await new Promise((r) => setTimeout(r, 1500)); return true;
  });
  const after = await probe();

  // ---------------------------------------------------------------- themes
  const themeProbe = async (tone) => {
    await E((tone) => { const m = window.editor.getModel(); const T = (window.MaisonTheme && window.MaisonTheme.BUILTINS || []).find((t) => (tone === 'light' ? /day|light/ : /night|dark/).test(t.id)); if (T) { m.app.theme = structuredClone(T); window.editor.setModel(m); } }, tone);
    await wait(1500); return probe();
  };
  const light = await themeProbe('light'), dark = await themeProbe('dark');

  // ---------------------------------------------------------------- save → reload (a fresh page from the server)
  const saved = await E(async () => { const ok = await window.editor.save(); return { ok, items: window.editor.getModel().pages[0].items.map((x) => ({ id: x.id, c: JSON.stringify(x.config) })) }; });
  await page.reload(); await boot(); await wait(3500);
  const reloaded = await E(() => window.editor.getModel().pages[0].items.map((x) => ({ id: x.id, c: JSON.stringify(x.config) })));
  const pR = await probe();

  // ---------------------------------------------------------------- widths
  const widths = {};
  for (const [name, w] of [['desktop', 1440], ['tablet', 900], ['phone', 420]]) { await page.setViewportSize({ width: w, height: 900 }); await wait(1800); widths[name] = await probe(); }

  // ---------------------------------------------------------------- the matrix
  const yes = (b) => (b ? '✅' : '❌');
  for (const t of types) {
    const id = `a_${sid(t.type)}`, c0 = p0.cells[id], cR = pR.cells[id], m = pR.cells[`m_${sid(t.type)}`] || p0.cells[`m_${sid(t.type)}`];
    const sv = saved.items.find((x) => x.id === id), rl = reloaded.find((x) => x.id === id);
    const r = {
      type: t.type, label: t.label, category: t.hidden ? '(internal)' : `${t.category}${t.group ? ` · ${t.group}` : ''}`,
      gallery: t.hidden ? 'n/a' : yes(!!tileOf(t.type)),
      insert: yes(!!c0 && c0.w > 0 && c0.h > 0 && c0.kids > 0),
      sections: t.sections.length && !t.lost.length && !t.doubled.length && !t.formErr ? `✅ ${t.sections.length}` : `❌ ${t.formErr || [...t.lost, ...t.doubled].join(',')}`,
      edit: t.textKey ? yes(edits[t.type]) : 'n/a',
      ha: t.bound ? (c0 && !/Not found/.test(c0.badge) ? `✅ ${t.bound}` : `❌ ${c0 && c0.badge}`) : t.binding ? 'mappings' : 'no entity',
      missing: t.bound ? (m && /Not found/.test(m.badge) && m.w > 0 ? '✅' : `❌ ${m ? m.badge || '(no badge)' : '(not drawn)'}`) : 'n/a',
      resize: yes(before.cells[id] && after.cells[id] && after.cells[id].w !== before.cells[id].w),
      save: yes(!!sv && !!rl && sv.c === rl.c && cR && cR.w > 0),
      themes: yes(light.cells[id] && dark.cells[id] && light.cells[id].w > 0 && dark.cells[id].w > 0),
      themeDiff: light.cells[id] && dark.cells[id] && light.cells[id].color !== dark.cells[id].color ? 'differs' : 'same',
      widths: ['desktop', 'tablet', 'phone'].map((k) => { const x = widths[k].cells[id]; return x && x.w > 0 && x.h > 0 && x.right <= widths[k].vw + 1 && x.left >= -1 ? '✅' : '❌'; }).join(''),
    };
    rows.push(r);
  }
  const red = rows.filter((r) => Object.values(r).some((v) => typeof v === 'string' && v.startsWith('❌')));
  check(`every registered widget type (${rows.length}) passes the audit (gallery, insert, sections, edit, HA binding, missing entity, resize, save/reload, themes, widths)`, red.length === 0, JSON.stringify(red.slice(0, 6)));
  check('a saved dashboard reloads with every configuration identical', saved.ok !== false && reloaded.length === saved.items.length, `${saved.ok} ${reloaded.length}/${saved.items.length}`);
  check('no page errors while rendering, editing, theming, saving and resizing every widget', errors.length === 0, `${errs0} at first render; ${errors.slice(0, 4).join(' | ')}`);

  if (process.env.AUDIT_WRITE !== '0') {
    const head = '| Widget | Type | Gallery category | Gallery tile | Inserted | Sections | Edit re-renders | HA binding (simulated) | Missing entity | Resize | Save → reload | Light / dark | Desktop · tablet · phone |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|\n';
    const body = rows.map((r) => `| ${r.label} | \`${r.type}\` | ${r.category} | ${r.gallery} | ${r.insert} | ${r.sections} | ${r.edit} | ${r.ha} | ${r.missing} | ${r.resize} | ${r.save} | ${r.themes} (${r.themeDiff}) | ${r.widths} |`).join('\n');
    const md = fs.readFileSync('docs/development/widget-audit.md', 'utf8').replace(/<!-- matrix -->[\s\S]*<!-- \/matrix -->/, `<!-- matrix -->\n${head}${body}\n<!-- /matrix -->`)
      .replace(/<!-- summary -->[\s\S]*<!-- \/summary -->/, `<!-- summary -->\n${rows.length} registered widget types · ${rows.length - red.length} fully green · ${red.length} with a red cell · generated by \`node tests/widget-audit.mjs\` on ${new Date().toISOString().slice(0, 10)}\n<!-- /summary -->`);
    fs.writeFileSync('docs/development/widget-audit.md', md);
  }
} catch (e) {
  console.error(e); check('the audit ran to the end', false, String(e));
} finally {
  if (br) await br.close(); if (L) await L.close();
}
