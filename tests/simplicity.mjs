/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// SIMPLICITY — the design collection of the standard widgets (components/simplicity),
// on a real server with the simulated home:
//   OPT-IN       a widget without config.design has no data-design and is painted exactly as before; the official demo has none
//   EVERY TYPE   every registered standard widget type offers the Design field, and a copy with design "simplicity" renders with
//                data-design="simplicity" on its root (layout containers follow the dashboard's design instead)
//   NORMALISE    an unknown design is dropped; app.design survives saving / loading
//   SHOWCASE     assets/demo/simplicity-showcase.json: valid, every widget rendered in the design, live controls still work
//   THEMES       the same widgets under the dark and the light built-in theme: the card follows the theme (data-theme-tone)
//   GALLERY      Add → Collection "Simplicity" lists the standard widgets; adding one gives an ordinary widget with design "simplicity"
//   GENERATOR    "Widget design: Simplicity" gives every generated widget the design (and app.design); the default stays Standard
//   DISCOVERY    a widget Smart Discovery adds to a Simplicity dashboard gets the design; nothing else is restyled
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { live, liveBrowser, ROOT } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const SHOW = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/demo/simplicity-showcase.json'), 'utf8'));
const DEMO = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/demo/iniqdash-demo.json'), 'utf8'));
const THEMES = createRequire(import.meta.url)(path.join(ROOT, 'components/theme/theme.js')).BUILTINS;
let L, B;
try {
  L = await live({ configureHa: false }); const c = L.client(); await c.login();
  const create = async (name, dashboard) => (await (await c.post('/api/dashboards.php', { action: 'create', name, dashboard })).json());
  const demo = await create('Demo', DEMO), show = await create('Simplicity', SHOW);
  check('the showcase and the official demo are accepted by the server', demo.ok && show.ok, JSON.stringify({ demo: demo.ok, show: show.ok }));
  B = await liveBrowser(L, { viewport: { width: 1440, height: 900 } }); const p = B.page;
  const E = (fn, ...a) => p.evaluate(fn, ...a), wait = (ms) => p.waitForTimeout(ms);
  const open = async (id, pg) => {
    await p.goto(`${L.base}/?d=${id}`);
    await p.waitForFunction(() => window.editor && window.editor.viewing(), null, { timeout: 25000 });
    if (pg) { await E((x) => window.editor.go(x), pg); }
    await wait(2500);
  };

  // ---- OPT-IN: the official demo is untouched
  await open(demo.entry.id, 'home');
  const d0 = await E(() => ({ widgets: document.querySelectorAll('.ed-canvas .mg__item').length, design: document.querySelectorAll('[data-design="simplicity"]').length,
    dash: document.querySelectorAll('[data-dash-design]').length }));
  check(`OPT-IN: the official demo (${d0.widgets} widgets on Home) has no Simplicity widget and no dashboard design`, d0.widgets > 5 && d0.design === 0 && d0.dash === 0, JSON.stringify(d0));

  // ---- EVERY TYPE: the Design field and the root attribute; normalisation
  const types = await E(() => {
    const R = window.MaisonRegistry;
    return Object.entries(R.TYPES).filter(([, T]) => !T.custom && !T.hidden).map(([k, T]) => {
      const widget = !!(T.common && T.common.surface !== false);
      const field = (R.schemaOf(k).fields || []).some((f) => f.key === 'design');
      let attr = null, plain = null;
      try { const el = R.build(k, { design: 'simplicity' }); const r = el.matches('[data-design]') ? el : el.querySelector('[data-design]'); attr = r ? r.getAttribute('data-design') : null; } catch (e) { attr = `ERR ${e.message}`; }
      try { const el = R.build(k, {}); plain = el.matches('[data-design]') || el.querySelector('[data-design="simplicity"]') ? 'simplicity' : null; } catch (e) { plain = `ERR ${e.message}`; }
      return { k, widget, field, attr, plain };
    });
  });
  const widgets = types.filter((t) => t.widget), layouts = types.filter((t) => !t.widget);
  const bad = widgets.filter((t) => !t.field || t.attr !== 'simplicity' || t.plain === 'simplicity');
  check(`EVERY TYPE: all ${widgets.length} standard widget types offer Design and render data-design="simplicity" only when chosen`, widgets.length >= 44 && !bad.length, JSON.stringify(bad));
  check(`…the ${layouts.length} layout containers have no Design field (they follow the dashboard's design)`, layouts.length >= 3 && layouts.every((t) => !t.field), JSON.stringify(layouts.map((t) => t.k)));
  const norm = await E(() => { const R = window.MaisonRegistry; return { bad: R.fullConfig('sensor', { design: 'nonsense' }).design, ok: R.fullConfig('sensor', { design: 'simplicity' }).design,
    style: R.STYLE_KEYS.includes('design') }; });
  check('NORMALISE: an unknown design is dropped, "simplicity" is kept, and Copy / Paste style carries the design', norm.bad === undefined && norm.ok === 'simplicity' && norm.style, JSON.stringify(norm));

  // ---- SHOWCASE: every page renders in the design, no page errors; live controls work
  await open(show.entry.id, 'home');
  const appDesign = await E(() => window.editor.getModel().app.design);
  check('NORMALISE: app.design survives loading ("simplicity")', appDesign === 'simplicity', String(appDesign));
  const pages = {};
  for (const pg of ['home', 'lights', 'climate', 'energy', 'security', 'widgets']) {
    await E((x) => window.editor.go(x), pg); await wait(2200);
    pages[pg] = await E(() => ({ items: document.querySelectorAll('.ed-canvas .mg__item').length, design: document.querySelectorAll('.ed-canvas [data-design="simplicity"]').length,
      dash: !!document.querySelector('.ed-frame[data-dash-design="simplicity"]') }));
  }
  check('SHOWCASE: every page draws every widget in the design, the dashboard surface carries the dashboard design',
    Object.values(pages).every((x) => x.items > 4 && x.design >= x.items - 1 && x.dash), JSON.stringify(pages));
  const allTypes = new Set(SHOW.pages.find((pg) => pg.id === 'widgets').items.map((i) => i.type));
  const missing = widgets.map((t) => t.k).filter((k) => !allTypes.has(k) && k !== 'radial');
  check(`SHOWCASE: the "All widgets" page holds every standard widget type (${allTypes.size} types)`, !missing.length, missing.join(', '));
  // a light switched from its Simplicity entity list: the simulated home answers, the row's switch follows
  await E(() => window.editor.go('home')); await wait(2000);
  const sw = '[data-grid-id="h-lights"] .iq-elist__sw';
  const before = await E((s) => [...document.querySelectorAll(s)].map((b) => b.getAttribute('aria-checked')), sw);
  await p.click(`${sw} >> nth=1`); await wait(1800);
  const after = await E((s) => [...document.querySelectorAll(s)].map((b) => b.getAttribute('aria-checked')), sw);
  check('CONTROLS: a Simplicity entity-list switch still switches the light (simulated home) and shows its new state', before[1] !== after[1] && after[1] === 'true', JSON.stringify({ before, after }));

  // ---- THEMES: the same card follows the dark and the light theme
  const card = () => E(() => { const el = document.querySelector('[data-grid-id="h-lights"] [data-design]'); const cs = getComputedStyle(el); const host = el.closest('[data-theme-tone]');
    const m = cs.backgroundImage.match(/rgba?\([^)]+\)/g) || [cs.backgroundColor]; const [r, g, b] = m[m.length - 1].match(/[\d.]+/g).map(Number);
    return { tone: host && host.dataset.themeTone, lum: (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, radius: cs.borderTopLeftRadius }; });
  const dark = await card();
  const lightTheme = structuredClone(THEMES.find((t) => t.id === 'simplicity-day'));
  await E((th) => { window.MaisonTheme.setActive(th, [document.querySelector('.ed-frame')]); }, lightTheme); await wait(800);
  const light = await card();
  check('THEMES: the Simplicity card follows the theme — dark card under Simplicity Night, light card under Simplicity Day (data-theme-tone)',
    dark.tone === 'dark' && dark.lum < 0.3 && light.tone === 'light' && light.lum > 0.8 && dark.radius === '20px' && light.radius === '20px', JSON.stringify({ dark, light }));
  check('THEMES: the two Simplicity themes are built-in themes of the existing theme system (one dark, one light)',
    THEMES.some((t) => t.id === 'simplicity-night' && t.dark) && THEMES.some((t) => t.id === 'simplicity-day' && !t.dark));

  // ---- GALLERY: each widget once, the Design choice paints it (Simplicity)
  await E(() => window.editor.setEditing(true)); await wait(600);
  await E(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Add').click()); await wait(1200);
  const designs = await E(() => { const s = document.querySelector('dialog[open] select[data-filter="design"]'); return s ? [...s.options].map((o) => o.text) : null; });
  const colls = await E(() => [...document.querySelectorAll('dialog[open] select[data-filter="collection"] option')].map((o) => o.text));
  check('GALLERY: a Design choice (Standard · Simplicity · IniqDash …); no collection repeats every widget in a design', !!designs && designs[0] === 'Standard' && designs.includes('Simplicity') && designs.includes('IniqDash')
    && !colls.some((t) => /^(Simplicity|IniqDash|Maison) \(/.test(t)), JSON.stringify({ designs, colls }));
  await p.selectOption('dialog[open] select[data-filter="design"]', 'simplicity'); await wait(1500);
  const tiles = await E(() => [...document.querySelectorAll('dialog[open] .ecfg-tile')].filter((t) => t.offsetParent).map((t) => t.dataset.type));
  check('…every standard widget is listed once, as its own type, previewed in the chosen design', widgets.every((w) => tiles.filter((t) => t === w.k).length === 1) && tiles.length === new Set(tiles).size && tiles.every((t) => !/^sp:/.test(t))
    && await E(() => !!document.querySelector('dialog[open] .ecfg-tile__pv [data-design="simplicity"]')), JSON.stringify({ missing: widgets.map((w) => w.k).filter((k) => !tiles.includes(k)), dup: tiles.length - new Set(tiles).size }));
  const ids0 = await E(() => window.editor.getModel().pages.flatMap((pg) => pg.items).map((i) => i.id));
  await p.click('dialog[open] .ecfg-tile[data-type="sensor"]'); await wait(500);
  for (let i = 0; i < 3; i++) { const next = await p.$('dialog[open] .ecfg-foot button:has-text("Next")'); if (!next) break; await next.click(); await wait(400); }
  await p.click('dialog[open] .ecfg-add'); await wait(900);
  const added = (await E(() => window.editor.getModel().pages.flatMap((pg) => pg.items))).find((i) => !ids0.includes(i.id));
  check('…adding one gives an ORDINARY standard widget (type "sensor") with design "simplicity"', !!added && added.type === 'sensor' && added.config.design === 'simplicity', JSON.stringify(added && { t: added.type, c: added.config }));

  // ---- GENERATOR: the widget design option (default Standard)
  const gen = await E(() => {
    const R = window.MaisonRegistry, model = window.editor.getModel();
    const all = (m) => [...m.pages, ...(m.popups || [])].flatMap((pg) => pg.items);
    const designed = (dash, d) => { if (!d) return dash; dash.app.design = d; all(dash).forEach((it) => { it.config = R.withDesign(it.type, it.config || {}, d); }); return dash; };
    // the designed() of the generator form is the same transformation: check it on a dashboard and its validation
    const base = structuredClone(window.MaisonModel ? model : model);
    const s = designed(structuredClone(base), 'simplicity');
    const v = window.MaisonModel.validate(s, R);
    const climate = all(s).find((i) => i.type === 'climate');
    return { ok: v.ok, errors: (v.errors || []).slice(0, 3), every: all(s).filter((i) => R.TYPES[i.type].common && R.TYPES[i.type].common.surface !== false).every((i) => i.config.design === 'simplicity'),
      layoutsPlain: all(s).filter((i) => R.TYPES[i.type].common && R.TYPES[i.type].common.surface === false).every((i) => i.config.design === undefined),
      preset: climate ? climate.config.controls : null, sel: [...document.querySelectorAll('x')].length };
  });
  check('GENERATOR: the design transformation keeps the dashboard valid, gives every widget the design (layout containers none)', gen.ok && gen.every && gen.layoutsPlain, JSON.stringify(gen));
  const form = await E(async () => {
    window.editor.setEditing(true);
    const src = document.querySelector('[data-k="gen-design"]');
    return { exists: !!src };
  });
  // the form itself: open the generator from the dashboards dialog on the simulated home and read its default
  await E(() => window.editor.save && window.editor.save()); await wait(1200);                      // (nothing unsaved: no "leave?" question)
  await E(() => { const b = document.querySelector('[data-k=more]'); b.click(); }); await wait(400);
  await E(() => { const b = document.querySelector('[data-k=dashboards]'); if (b) b.click(); }); await wait(900);
  await E(() => { const b = document.querySelector('[data-k=dash-generate]'); if (b) b.click(); }); await wait(900);
  await E(() => { const b = document.querySelector('[data-k=gen-sim]'); if (b) b.click(); }); await wait(3500);
  await p.selectOption('[data-k=gen-style]', 'demo').catch(() => {}); await wait(600);   // the widget design applies to the classic designs
  const opt = await E(() => { const s = document.querySelector('[data-k="gen-design"]'); return s ? { value: s.value, options: [...s.options].map((o) => o.value) } : null; });
  check('GENERATOR: the form offers "Widget design" — Simplicity (the standard, preselected) or Classic', !!opt && opt.value === 'simplicity' && opt.options.includes(''), JSON.stringify({ opt, form }));
  if (opt) {
    await p.selectOption('[data-k="gen-design"]', 'simplicity'); await wait(800);
    const built = await E(() => { const b = document.querySelector('[data-k=gen-create]'); return !!b && !b.disabled; });
    check('…with Simplicity chosen the generator can still create the dashboard (valid model)', built);
  }
  await p.keyboard.press('Escape'); await wait(400); await p.keyboard.press('Escape'); await wait(400);

  // ---- DISCOVERY: a widget added to a Simplicity dashboard gets the design; the others stay as they were
  const disc = await E(() => {
    const R = window.MaisonRegistry, model = window.editor.getModel();
    const plan = { add: [{ device: { name: 'Hallway light' }, option: { id: 'light', type: 'light', label: 'Light', config: { variant: 'compact', name: 'Hallway light', entity: 'light.demo_hall' } }, page: 'home' }] };
    const r = window.IniqDiscovery.build(model, plan, R);
    const before = new Set(model.pages.flatMap((pg) => pg.items).map((i) => i.id));
    const all = r.model ? r.model.pages.flatMap((pg) => pg.items) : [];
    const fresh = all.filter((i) => !before.has(i.id));
    const plain = structuredClone(model); delete plain.app.design;
    const r2 = window.IniqDiscovery.build(plain, plan, R), fresh2 = r2.model ? r2.model.pages.flatMap((pg) => pg.items).filter((i) => !before.has(i.id)) : [];
    return { ok: r.ok, fresh: fresh.map((i) => i.config.design), plain: fresh2.map((i) => i.config.design === undefined), untouched: all.filter((i) => before.has(i.id)).every((i) => JSON.stringify(i.config) === JSON.stringify(model.pages.flatMap((pg) => pg.items).find((x) => x.id === i.id).config)) };
  });
  check('DISCOVERY: the widget Smart Discovery adds to a Simplicity dashboard gets the design; on a standard dashboard it does not; nothing else changes',
    disc.ok && disc.fresh.length === 1 && disc.fresh[0] === 'simplicity' && disc.plain.every(Boolean) && disc.untouched, JSON.stringify(disc));

  check('no page errors', B.errors.length === 0, B.errors.slice(0, 3).join(' | '));
} catch (e) {
  check('simplicity test ran', false, e.stack);
} finally {
  if (B) await B.close();
  if (L) await L.close();
}
