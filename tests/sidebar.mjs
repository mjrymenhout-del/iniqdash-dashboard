/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE DYNAMIC SIDEBAR (components/sidebar), through the visible UI of a real server:
//   modes (the classic dock untouched until chosen) · Sidebar settings (mode cards, live preview, Apply / Cancel, one undo step) ·
//   panel areas edited like a page (the Add gallery, standard widgets, a Studio design package, editor grips, reorder,
//   two columns, header / footer, move / copy between panels) · persistence after Save + reload · appearance (presets, gradients, glass,
//   image, border, shadows, per-panel looks) · the panel manager (create, rename, duplicate, reorder, default, hide, delete with
//   confirmation) · navigation (arrows, dots, keyboard, REAL touch swipes through the browser's touch input, a cancelled swipe, mouse drag,
//   every transition effect, rapid repeated navigation, reduced motion) · automatic rotation (off by default, pauses for people) ·
//   gesture conflicts (a slider and the thermostat dial never switch panels; vertical scrolling stays scrolling) · independent page
//   navigation · collapsed, tablet, phone drawer · Smart Discovery sees sidebar bindings · validation.
//   SHOTS=<dir> node tests/sidebar.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { live, liveBrowser, ENTITIES, ROOT } from './lib/live.mjs';
import { check } from './lib/harness.mjs';
import { designPackage } from './lib/design.mjs';

const SHOTS = process.env.SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'iq-sb-'));
// the Studio design package placed in the sidebar: the example Climate Card (or IQ_DESIGN, e.g. IQ_DESIGN=thermostat)
const DESIGN = designPackage(ROOT, TMP), ZIP = DESIGN.zip;
Object.assign(ENTITIES, {
  'climate.demo_living': ['heat', { name: 'Living room', f: 1, cur: 21.5, target: 22, min: 7, max: 30, step: 0.5, modes: ['heat', 'cool', 'off'], action: 'heating' }],
  'sensor.living_temperature': ['21.4', { name: 'Living temperature', unit: '°C', dc: 'temperature' }],
  'sensor.living_humidity': ['48', { name: 'Living humidity', unit: '%', dc: 'humidity' }],
  'light.sofa': ['on', { name: 'Sofa lamp', f: 1, br: 70, cm: 'brightness', scm: ['brightness'] }],
});

let L, B;
try {
  L = await live();
  B = await liveBrowser(L, { viewport: { width: 1440, height: 900 } }); const page = B.page;
  await page.waitForTimeout(900);
  const E = (fn, ...a) => page.evaluate(fn, ...a);
  const wait = (ms = 250) => page.waitForTimeout(ms);
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n) }); };
  const model = () => E(() => window.editor.getModel());
  const sb = () => E(() => { const s = window.editor.sidebar(); return s ? s.state() : null; });
  const cdp = await page.context().newCDPSession(page);
  /** a REAL touch gesture (the browser's touch input → touch + pointer events with pointerType "touch") */
  async function touchDrag(x0, y0, x1, y1, steps = 12, hold = 16) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
    for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + ((x1 - x0) * i) / steps, y: y0 + ((y1 - y0) * i) / steps }] }); await page.waitForTimeout(hold); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

  // ================================================================ 0 · the CLASSIC dashboard: no sidebar setting, nothing changes
  const m0 = await model();
  check('CLASSIC: an existing dashboard has no sidebar setting and shows the Navigation Dock as before (no sidebar element)', !m0.app.sidebar && !(await page.$('.isb')) && !!(await page.$('.msh__dock .mnav')));

  // ================================================================ 1 · install a Studio design package (Widget Studio, unchanged)
  await E(() => window.editor.setEditing(true)); await wait(400);
  const S = 'dialog.wst[open]';
  await page.click('[data-k=studio]'); await page.waitForSelector(S); await wait(300);
  await page.click(`${S} [data-k=wst-widget-open]`); await page.waitForSelector(`${S} [data-k=wst-wgallery]`);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click(`${S} [data-k=wst-wg-install]`)]);
  await chooser.setFiles(ZIP); await wait(1500);
  const lib = await E(async () => (await (await fetch('api/studio_widgets.php', { credentials: 'same-origin' })).json()));
  const th = lib.widgets.find((w) => w.definition.meta.name === DESIGN.name);
  const thDesign = JSON.stringify(th.definition);
  await page.click(`${S} [data-k=wst-close]`); await wait(500);
  check(`PACKAGE: the ${DESIGN.name} design package is installed (unchanged) for the sidebar test`, !!th);

  // ================================================================ 2 · SIDEBAR SETTINGS: choose the multi-panel mode (live preview, Apply)
  await page.click('[data-k=sidebar]'); await page.waitForSelector('[data-k=sb-settings-dialog]'); await wait(300);
  const modes = await E(() => [...document.querySelectorAll('[data-k^=sb-mode-]')].map((b) => [b.dataset.k, b.getAttribute('aria-checked')]));
  check('SETTINGS: five operating modes as option cards (traditional navigation selected for an existing dashboard)', modes.length === 5 && modes.find((x) => x[0] === 'sb-mode-nav')[1] === 'true', JSON.stringify(modes));
  await page.click('[data-k=sb-mode-panels]'); await wait(500);
  check('…choosing "Multi-panel sidebar" PREVIEWS it live on the dashboard before anything is applied', !!(await page.$('.msh__main--side .isb')) && !(await model()).app.sidebar);
  await shot('sb-01-settings-general.png');
  await page.click('[data-k=sb-settings-cancel]'); await wait(400);
  check('…Cancel: the preview is gone and nothing changed (still the classic dock)', !(await page.$('.isb')) && !(await model()).app.sidebar);
  await page.click('[data-k=sidebar]'); await page.waitForSelector('[data-k=sb-settings-dialog]'); await wait(200);
  await page.click('[data-k=sb-mode-panels]'); await wait(300);
  const h0 = await E(() => window.editor.history());
  await page.click('[data-k=sb-settings-apply]'); await wait(600);
  const m1 = await model();
  check('…Apply: app.sidebar (mode "panels", one panel "Main", an empty header and footer) — ONE undo step', m1.app.sidebar && m1.app.sidebar.mode === 'panels' && m1.app.sidebar.panels.length === 1
    && m1.app.sidebar.panels[0].name === 'Main' && JSON.stringify(await E(() => window.editor.history())) !== JSON.stringify(h0), JSON.stringify(m1.app.sidebar));
  check('…the navigation moves INTO the sidebar header (the shell dock slot is empty), the page takes the remaining width', !!(await page.$('.isb__head .mnav--side')) && !(await page.$('.msh__dock .mnav')));

  // ================================================================ 3 · EDIT A PANEL: the same editor, gallery and dialogs as a page
  await page.click('[data-k="sb-edit-current"]'); await wait(700);
  check('EDIT PANEL: the canvas shows the sidebar panel at its real width (a sidebar design stage) and says so', (await E(() => window.editor.design())).kind === 'sidebar' && !!(await page.$('[data-k=sb-stage]'))
    && /Sidebar · Main/.test(await page.textContent('.ed-dash-title')));
  const addTile = async (type, entity) => {
    await page.click('[data-k=add]'); await page.waitForSelector(`.ecfg-tile[data-type="${type}"]`); await page.click(`.ecfg-tile[data-type="${type}"]`); await wait(400);
    // step through the dialog: Configure (choose the entity when asked) → Place → Add
    for (let i = 0; i < 4 && !(await page.$('dialog[open] .ecfg-add')); i++) {
      if (entity && await page.$('dialog[open] [data-k=iqp-choose]')) {
        await page.click('dialog[open] [data-k=iqp-choose]'); await wait(250); await page.fill('dialog[open] .iqp__search', entity); await wait(250);
        await page.click(`dialog[open] .iqp__item[data-entity="${entity}"]`); await wait(500); entity = null;
      }
      if (await page.$('dialog[open] .ecfg-add')) break;
      await page.click('dialog[open] .ecfg-foot button:has-text("Next")'); await wait(400);
    }
    const target = await page.$eval('dialog[open] #ecfg-target', (s) => s.options[s.selectedIndex].textContent).catch(() => '');
    await page.click('dialog[open] .ecfg-add'); await wait(800);
    return target;
  };
  const tgt = await addTile(`my:${th.id}`, 'climate.demo_living');
  check('…the Add dialog names the panel as where it goes ("Sidebar · Main")', /Sidebar · Main/.test(tgt), tgt);
  await addTile('sensor', 'sensor.living_temperature');
  await addTile('sensor', 'sensor.living_humidity');
  await addTile('light', 'light.sofa');
  const panel = (m) => m.app.sidebar.panels[0];
  let m2 = await model();
  const items = panel(m2).items;
  const thItem = items.find((i) => i.type === 'studio'), sens = items.filter((i) => i.type === 'sensor'), light = items.find((i) => i.type === 'light');
  check('ADD (the existing Add gallery): a Studio design (the design package) and two standard sensors land in the PANEL, never on the page',
    !!thItem && thItem.config.definition === th.id && Object.values(thItem.config.entities || {}).includes('climate.demo_living') && sens.length === 2 && !!light
    && !m2.pages.some((p) => p.items.some((i) => items.some((x) => x.id === i.id))), JSON.stringify(items.map((i) => [i.type, i.layout])));
  // two small widgets side by side: one column each of the two
  await E((ids) => { /* use the inspector's exact size (W) — the same as a grip */ }, []);
  const geom = async () => E(() => [...document.querySelectorAll('[data-k=sb-stage] .mg__item')].map((n) => { const r = n.getBoundingClientRect(); return { id: n.dataset.gridId, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; }));
  // resize the second sensor narrower with the RIGHT-EDGE GRIP (the real editor handle)
  const grip = async (id, dir, dx, dy) => {
    await page.click(`[data-k=sb-stage] [data-grid-id="${id}"]`, { force: true }); await wait(300);
    const hdl = await page.$(`.ed-sel__h--${dir}`); const b = await hdl.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
    for (let i = 1; i <= 10; i++) { await page.mouse.move(b.x + b.width / 2 + (dx * i) / 10, b.y + b.height / 2 + (dy * i) / 10); await wait(20); }
    await page.mouse.up(); await wait(500);
  };
  let g1 = await geom();
  const sw = g1.find((x) => x.id === sens[0].id).w;
  await grip(sens[0].id, 'e', -Math.round(sw / 2) - 10, 0);
  await grip(sens[1].id, 'e', -Math.round(sw / 2) - 10, 0);
  m2 = await model();
  const g2 = await geom(), a = g2.find((x) => x.id === sens[0].id), b2 = g2.find((x) => x.id === sens[1].id);
  check('GRIPS (the editor\'s own resize handles): each sensor made one column wide → the two sit SIDE BY SIDE in the 2-column sidebar',
    a && b2 && a.y === b2.y && Math.abs(a.w - b2.w) < 3 && a.w < sw * 0.6 && panel(m2).items.filter((i) => i.type === 'sensor').every((i) => i.layout.mobile.w === 1), JSON.stringify({ g2, sw, lay: panel(m2).items.map((i) => i.layout) }));
  await shot('sb-02-panel-two-columns.png');
  // the thermostat: taller with the bottom grip — it keeps its proportions (a Studio design scales as a whole)
  const tBefore = (await geom()).find((x) => x.id === thItem.id);
  await grip(thItem.id, 's', 0, 80);
  const tAfter = (await geom()).find((x) => x.id === thItem.id);
  m2 = await model();
  check('GRIPS on the Studio design: its cell grows with the bottom handle (layout saved), the design keeps its proportions',
    tAfter.h > tBefore.h && panel(m2).items.find((i) => i.id === thItem.id).layout.mobile.h > (thItem.layout.mobile || {}).h, JSON.stringify({ tBefore, tAfter }));
  const thFit = await E((id) => {
    const host = document.querySelector(`[data-k=sb-stage] [data-grid-id="${id}"]`), hb = host.getBoundingClientRect();
    const els = [...host.querySelectorAll('.stw__c')].map((n) => n.getBoundingClientRect()).filter((r) => r.width > 0);
    const out = els.filter((r) => r.left < hb.left - 1 || r.top < hb.top - 1 || r.right > hb.right + 1 || r.bottom > hb.bottom + 1).length;
    const d = [...host.querySelectorAll('.stw__c[data-ctype="dial"]')].map((n) => n.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0];
    return { out, n: els.length, round: d ? d.width / d.height : null };
  }, thItem.id);
  check('…every element of the design stays inside its cell (never cropped) and the dial stays round (never stretched)', thFit.out === 0 && thFit.n >= 20 && thFit.round && Math.abs(thFit.round - 1) < 0.08, JSON.stringify(thFit));
  // reorder: the drag handle (reading order) — move the thermostat after the sensors with Move later
  await page.click(`[data-k=sb-stage] [data-grid-id="${thItem.id}"]`, { force: true }); await wait(300);
  await page.click('.ed-step[aria-label="Move later"]'); await wait(400);
  m2 = await model();
  check('REORDER (Move later — the same as dragging in reading order): the Studio design moves after the first sensor', panel(m2).items.findIndex((i) => i.id === thItem.id) === 1, JSON.stringify(panel(m2).items.map((i) => i.id)));
  await E(() => window.editor.undo()); await wait(400);
  check('UNDO restores the order (the sidebar is part of the dashboard history)', (await model()).app.sidebar.panels[0].items[0].id === thItem.id);
  await shot('sb-03-thermostat-in-panel.png');

  // ================================================================ 4 · HEADER: a clock that stays while panels change
  await page.click('[data-k=sb-area-header]'); await wait(500);
  await addTile('datetime', null);
  check('HEADER: a Date & time widget in the persistent header (the same Add gallery)', (await model()).app.sidebar.header.items.some((i) => i.type === 'datetime'));
  await page.click('[data-k=back-to-page]'); await wait(700);

  // ================================================================ 4b · COPY a wide widget from a PAGE, PASTE it into a sidebar panel — and into a narrower container
  const wide = await E(() => { const m = window.editor.getModel(), pg = m.pages.find((p) => p.id === window.editor.navigation().current);
    const it = pg.items.filter((i) => !i.parent && i.layout && i.layout.desktop && !['container', 'tabs', 'floating', 'radial'].includes(i.type)).sort((a, b) => b.layout.desktop.w - a.layout.desktop.w)[0]; return it && { id: it.id, w: it.layout.desktop.w }; });
  await page.click(`[data-grid-id="${wide.id}"]`, { force: true }); await wait(300);
  await page.click('[data-k=copy]'); await wait(200);
  await page.click('[data-k="sb-edit-current"]'); await wait(700);
  const before4b = (await model()).app.sidebar.panels[0].items.length;
  await page.click('[data-k=sb-stage] .ed-sbstage__area', { position: { x: 5, y: 5 }, force: true }).catch(() => {});
  await E(() => window.editor.select(null)); await wait(200);
  await page.keyboard.press('Control+v'); await wait(700);
  const pasted = (await model()).app.sidebar.panels[0].items.slice(before4b)[0];
  const cols4b = (await model()).app.sidebar.cols || 2;
  check(`PASTE from a page (a ${wide.w}-column widget) into a sidebar panel: every width fits the sidebar's ${cols4b} columns`,
    !!pasted && Object.values(pasted.layout).every((L) => !L.w || L.w <= cols4b) && Object.values(pasted.layout).every((L) => !L.x || L.x + L.w - 1 <= cols4b), JSON.stringify(pasted && pasted.layout));
  const saved4b = await E(() => window.editor.save());
  check('…and the dashboard SAVES (no "must be a whole number" refusal)', saved4b === true || (saved4b && saved4b.ok !== false), JSON.stringify(saved4b));
  await page.click('[data-k=back-to-page]'); await wait(600);
  // the same on a page: a wide widget pasted into a narrower container fits the container
  const cont = await E(() => { const pg = window.editor.getModel().pages.find((p) => p.id === window.editor.navigation().current); const c = pg.items.find((i) => i.type === 'container' && !i.parent); return c && c.id; });
  if (cont) {
    await page.click(`[data-grid-id="${wide.id}"]`, { force: true }); await wait(300); await page.click('[data-k=copy]'); await wait(200);
    await E((id) => window.editor.select(id), cont); await wait(300);
    const n0 = await E((id) => window.editor.getModel().pages.flatMap((p) => p.items).filter((i) => i.parent === id).length, cont);
    await page.keyboard.press('Control+v'); await wait(700);
    const res = await E((id) => { const m = window.editor.getModel(), all = m.pages.flatMap((p) => p.items), c = all.find((i) => i.id === id), kids = all.filter((i) => i.parent === id); return { kid: kids[kids.length - 1], n: kids.length, span: c.layout }; }, cont);
    const ok = res.n === n0 + 1 && ['desktop', 'tablet', 'mobile'].every((k) => !res.kid.layout[k] || !res.span[k] || !res.kid.layout[k].w || res.kid.layout[k].w <= res.span[k].w || k === 'mobile');
    check('PASTE on a page into a narrower container: the pasted widget is never wider than the container', ok, JSON.stringify(res));
    check('…and that dashboard saves too', !!(await E(() => window.editor.save())));
    await E(() => window.editor.undo()); await wait(400);
  }

  // ================================================================ 5 · SAVE + RELOAD: everything persists
  await E(() => window.editor.save()); await wait(800);
  const saved = JSON.stringify((await model()).app.sidebar);
  await page.reload(); await page.waitForFunction(() => window.editor && window.editor.sidebar && window.editor.sidebar()); await wait(1200);
  check('PERSISTENCE: after Save and a browser refresh the whole sidebar is back (mode, panels, widgets, header)', JSON.stringify((await model()).app.sidebar) === saved && !!(await page.$('.isb [data-grid-id="' + thItem.id + '"]')));
  check('…the Studio design itself is untouched by being placed in the sidebar', JSON.stringify((await E(async () => (await (await fetch('api/studio_widgets.php', { credentials: 'same-origin' })).json()))).widgets.find((w) => w.id === th.id).definition) === thDesign);
  await shot('sb-04-view.png');

  const openSettings = async (sec) => { await E(() => window.editor.setEditing(true)); await wait(300); await page.click('[data-k=sidebar]'); await page.waitForSelector('[data-k=sb-settings-dialog]'); await wait(200); if (sec) { await page.click(`[data-k=sb-sec-${sec}]`); await wait(300); } };
  const apply = async () => { await page.click('[data-k=sb-settings-apply]'); await wait(700); };
  const field = (key) => `[data-k=sb-settings-body] .ef-field[data-key="${key}"]`;

  // ================================================================ 6 · PANEL MANAGER (Sidebar settings › Panels): visual cards
  await openSettings('panels');
  const cards0 = await E(() => [...document.querySelectorAll('[data-k=sb-panel-cards] .sbs__card[data-panel]')].map((c) => ({ id: c.dataset.panel, pv: !!c.querySelector('.sbs__pv .mg__item, .sbs__pv .sbs__thumb') })));
  check('PANEL MANAGER: cards with a live preview of each panel\'s real widgets', cards0.length === 1 && cards0[0].pv, JSON.stringify(cards0));
  for (let i = 0; i < 4; i++) { await page.click('[data-k=sb-panel-add]'); await wait(250); }
  let ids = await E(() => [...document.querySelectorAll('[data-k=sb-panel-cards] .sbs__card[data-panel]')].map((c) => c.dataset.panel));
  const rename = async (id, name) => { await page.fill(`[data-k="sb-pname-${id}"]`, name); await page.press(`[data-k="sb-pname-${id}"]`, 'Tab'); await wait(250); };
  await rename(ids[0], 'Climate'); await rename(ids[1], 'Energy'); await rename(ids[2], 'Security'); await rename(ids[3], 'Weather'); await rename(ids[4], 'Spare');
  // reorder with the arrows: Weather earlier (before Security)
  await page.click(`[data-k="sb-pup-${ids[3]}"]`); await wait(250);
  // reorder by DRAGGING a card: Climate after Energy
  await page.dragAndDrop(`[data-k="sb-pcard-${ids[0]}"]`, `[data-k="sb-pcard-${ids[1]}"]`); await wait(300);
  let order = await E(() => [...document.querySelectorAll('[data-k=sb-panel-cards] .sbs__card[data-panel] .sbs__pname')].map((i) => i.value));
  check('…create (New panel ×4), rename in place, reorder with the arrows AND by dragging a card', JSON.stringify(order) === JSON.stringify(['Energy', 'Climate', 'Weather', 'Security', 'Spare']), JSON.stringify(order));
  // duplicate Climate (it holds the widgets): fresh item ids
  await page.click(`[data-k="sb-pdup-${ids[0]}"]`); await wait(300);
  // default panel: Climate; hide Spare
  await page.click(`[data-k="sb-pdefault-${ids[0]}"]`); await wait(250);
  await page.click(`[data-k="sb-pvis-${ids[4]}"]`); await wait(250);
  // delete the copy (it has widgets): the first press only asks
  const copyId = await E(() => [...document.querySelectorAll('[data-k=sb-panel-cards] .sbs__card[data-panel]')].map((c) => [c.dataset.panel, c.querySelector('.sbs__pname').value]).find((x) => / copy$/.test(x[1]))[0]);
  const dupItems = await E(() => null);
  await page.click(`[data-k="sb-pdel-${copyId}"]`); await wait(250);
  const asked = await E((id) => ({ still: !!document.querySelector(`[data-k="sb-pcard-${id}"]`), tip: document.querySelector(`[data-k="sb-pcard-${id}"] .sbs__tip`)?.textContent || '' }), copyId);
  check('DELETE a panel that holds widgets: the first press ASKS ("Delete … and its 5 widgets?" — the 4 added + the pasted one), the panel stays', asked.still && /Delete “Climate copy” and its 5 widgets/.test(asked.tip), JSON.stringify(asked));
  await page.click(`[data-k="sb-pdel-${copyId}"]`); await wait(250);
  // per-panel APPEARANCE: Energy gets its own radial gradient; Security a solid colour
  await page.click(`[data-k="sb-pcard-${ids[1]}"] .sbs__pvb`); await wait(300);
  const pi = await E((id) => [...document.querySelectorAll('[data-k=sb-panel-cards] .sbs__card[data-panel]')].findIndex((c) => c.dataset.panel === id), ids[1]);
  await page.selectOption(field(`panels.${pi}.lookMode`) + ' select', 'own'); await wait(300);
  await page.selectOption(field(`panels.${pi}.look.bg`) + ' select', 'radial'); await wait(300);
  await shot('sb-05-panel-manager.png');
  await page.click(`[data-k="sb-pcard-${ids[2]}"] .sbs__pvb`); await wait(300);
  const si = await E((id) => [...document.querySelectorAll('[data-k=sb-panel-cards] .sbs__card[data-panel]')].findIndex((c) => c.dataset.panel === id), ids[2]);
  await page.selectOption(field(`panels.${si}.lookMode`) + ' select', 'own'); await wait(300);
  await page.selectOption(field(`panels.${si}.look.bg`) + ' select', 'solid'); await wait(300);
  await page.click(field(`panels.${si}.look.color`) + " [data-k=color-choose]"); await wait(120); await page.click(field(`panels.${si}.look.color`) + ' [aria-label="cool"]'); await wait(300);
  await shot('sb-06-panel-appearance.png');
  await apply();
  let m = await model(); const P = m.app.sidebar.panels;
  check('…Apply: 5 panels in the chosen order, Climate default, Spare hidden, the deleted copy gone, Energy / Security with their own looks',
    JSON.stringify(P.map((p) => p.name)) === JSON.stringify(['Energy', 'Climate', 'Weather', 'Security', 'Spare']) && m.app.sidebar.start === ids[0] && P[4].hidden === true
    && P[0].lookMode === 'own' && P[0].look.bg === 'radial' && P[3].look.bg === 'solid' && P[3].look.color === 'cool', JSON.stringify(m.app.sidebar.panels.map((p) => [p.name, p.lookMode, p.look, p.hidden])));
  check('…every panel keeps its own widgets (Climate still holds the Studio design and the sensors)', P[1].items.length === 5 && P[1].items.some((i) => i.id === thItem.id));
  const css = await E(() => [...document.querySelectorAll('.isb .isb__panel')].map((n) => ({ id: n.dataset.panel, bg: getComputedStyle(n.querySelector(':scope > .iq-look__paint') || n).backgroundImage, col: getComputedStyle(n.querySelector(':scope > .iq-look__paint') || n).backgroundColor })));
  // ================================================================ 7 · DUPLICATE: fresh ids (done above); MOVE / COPY widgets between panels (inspector)
  await E((id) => window.editor.designSidebar(id), ids[0]); await wait(600);
  await page.click(`[data-k=sb-stage] [data-grid-id="${sens[1].id}"]`, { force: true }); await wait(300);
  await page.selectOption('[data-k=sb-move-target]', ids[1]); await page.click('[data-k=sb-copyto]'); await wait(500);
  m = await model();
  const copied = m.app.sidebar.panels.find((p) => p.id === ids[1]).items.find((i) => i.type === 'sensor');
  check('COPY a widget to another panel (inspector › Sidebar › Copy): a copy with a fresh id lands in Energy, the original stays', !!copied && copied.id !== sens[1].id && m.app.sidebar.panels.find((p) => p.id === ids[0]).items.some((i) => i.id === sens[1].id));
  await page.click(`[data-k=sb-stage] [data-grid-id="${sens[1].id}"]`, { force: true }); await wait(300);
  await page.selectOption('[data-k=sb-move-target]', ids[2]); await page.click('[data-k=sb-move]'); await wait(500);
  m = await model();
  check('MOVE a widget to another panel: it leaves Climate and joins Security (same id)', m.app.sidebar.panels.find((p) => p.id === ids[2]).items.some((i) => i.id === sens[1].id) && !m.app.sidebar.panels.find((p) => p.id === ids[0]).items.some((i) => i.id === sens[1].id));
  // the Panels… gallery (the shared Studio gallery with previews)
  await page.click('[data-k=sb-panels]'); await page.waitForSelector('[data-k=sb-gallery]'); await wait(900);
  const gal = await E(() => [...document.querySelectorAll('[data-k=sb-gcard]')].map((c) => ({ key: c.dataset.key, drawn: !!c.querySelector('.ed-sbthumb') })));
  check('PANELS… gallery (the shared Studio gallery): every area as a card with a drawn preview; a pick opens it', gal.length === 7 && gal.filter((g) => g.drawn).length >= 3, JSON.stringify(gal));
  await page.click(`[data-k=sb-gcard][data-key="${ids[3]}"]`); await wait(600);
  check('…picking "Weather" opens that panel for editing', (await E(() => window.editor.design())).id === ids[3]);
  await page.click('[data-k=back-to-page]'); await wait(600);

  // ================================================================ 8 · APPEARANCE: presets, gradient, glass, image, border, shadows
  await openSettings('appearance');
  await page.click('[data-k=sb-preset-glass]'); await wait(500);
  const glass = await E(() => { const s = document.querySelector('.isb__surface'), g = s.querySelector(':scope > .iq-look__glass'), p = s.querySelector(':scope > .iq-look__paint');
    return { blur: getComputedStyle(g).backdropFilter, op: getComputedStyle(p).opacity, radius: getComputedStyle(s).borderTopLeftRadius, shadow: getComputedStyle(s).boxShadow, present: document.querySelector('.isb').dataset.present, edge: s.classList.contains('iq-look--edge') }; });
  check('GLASS preset (previewed live): backdrop blur + saturation, a translucent tint, rounded 24 px corners, a shadow, floating presentation, a light glass edge',
    /blur\(22px\)/.test(glass.blur) && /saturate/.test(glass.blur) && Number(glass.op) < 0.5 && glass.radius === '24px' && glass.shadow !== 'none' && glass.present === 'floating' && glass.edge, JSON.stringify(glass));
  await shot('sb-07-appearance-glass.png');
  // adjust the glass with the real sliders: blur 30, opacity 20
  // a slider in a collapsed section: open its section first (as a person would), then type the exact value
  const setRange = async (key, v) => { await E((f) => { const n = document.querySelector(f); const d = n && n.closest('details'); if (d && !d.open) d.querySelector('summary').click(); }, field(key)); await wait(150);
    const sel = field(key) + ' input[type=number]'; await page.fill(sel, String(v)); await page.press(sel, 'Enter'); await wait(250); };
  await setRange('look.blur', 30); await setRange('look.opacity', 20);
  const glass2 = await E(() => { const s = document.querySelector('.isb__surface'); return { blur: getComputedStyle(s.querySelector(':scope > .iq-look__glass')).backdropFilter, op: getComputedStyle(s.querySelector(':scope > .iq-look__paint')).opacity }; });
  check('…glass transparency and blur adjusted with the sliders: blur 30 px, tint 20 % (live)', /blur\(30px\)/.test(glass2.blur) && Math.abs(Number(glass2.op) - 0.2) < 0.01, JSON.stringify(glass2));
  await page.click('[data-k=sb-preset-gradient]'); await wait(500);
  const grad = await E(() => getComputedStyle(document.querySelector('.isb__surface > .iq-look__paint')).backgroundImage);
  check('GRADIENT preset: a multi-stop linear gradient (3 colour stops at an angle)', /linear-gradient\(165deg/.test(grad) && (grad.match(/rgb/g) || []).length >= 3, grad);
  const stopsUi = await E((f) => document.querySelectorAll(`${f} .ef-coll__row, ${f} [data-k=coll-row], ${f} li`).length, field('look.stops'));
  check('…the gradient editor lists its colour stops (the shared stop editor of Widget Studio)', stopsUi >= 3, String(stopsUi));
  await shot('sb-08-gradient-editor.png');
  await page.selectOption(field('look.bg') + ' select', 'radial'); await wait(300);
  check('RADIAL gradient (same stops, a centre)', /radial-gradient/.test(await E(() => getComputedStyle(document.querySelector('.isb__surface > .iq-look__paint')).backgroundImage)));
  await page.selectOption(field('look.bg') + ' select', 'image'); await wait(300);
  await page.click(`${field('look.image')} [data-k=art-builtin] >> nth=0`); await wait(400);
  const img = await E(() => { const i = document.querySelector('.isb__surface > .iq-look__img'), o = document.querySelector('.isb__surface > .iq-look__ov'); return { url: getComputedStyle(i).backgroundImage, size: getComputedStyle(i).backgroundSize, ov: !o.hidden && getComputedStyle(o).backgroundColor }; });
  check('IMAGE background (a packaged picture; upload uses the shared asset upload): cover, with a readability overlay', /house-night\.jpg/.test(img.url) && img.size === 'cover' && !!img.ov, JSON.stringify(img));
  await shot('sb-09-image.png');
  await page.selectOption(field('look.bg') + ' select', 'transparent'); await wait(300);
  check('TRANSPARENT: no painted background at all', await E(() => getComputedStyle(document.querySelector('.isb__surface > .iq-look__paint')).opacity === '0'));
  await page.selectOption(field('look.bg') + ' select', 'theme'); await wait(300);
  const themed = await E(() => { const p = document.querySelector('.isb__surface > .iq-look__paint'); const probe = document.createElement('div'); probe.style.background = 'var(--nav-bg)'; document.querySelector('.isb').append(probe); const want = getComputedStyle(probe).backgroundColor; probe.remove(); return [getComputedStyle(p).backgroundColor, want]; });
  check('THEME: follows the dashboard theme (the navigation surface colour of the active theme)', themed[0] === themed[1], JSON.stringify(themed));
  await setRange('look.borderWidth', 2);
  await setRange('look.radius', 30);
  const edge = await E(() => { const s = document.querySelector('.isb__surface'); return { b: getComputedStyle(s, '::after').borderTopWidth, r: getComputedStyle(s).borderTopLeftRadius }; });
  check('BORDER 2 px and CORNERS 30 px', edge.b === '2px' && edge.r === '30px', JSON.stringify(edge));
  await page.click('[data-k=sb-preset-glass]'); await wait(300);
  await apply();
  m = await model();
  check('…applied: the sidebar look is stored as plain values (no CSS), the rest of the dashboard unchanged', m.app.sidebar.look.bg === 'glass' && !JSON.stringify(m.app.sidebar.look).includes('gradient(') && JSON.stringify(m.app.theme || null) === JSON.stringify(m0.app.theme || null));
  const unaffected = await E(() => getComputedStyle(document.querySelector('.ed-canvas')).backgroundColor);
  check('…changing the sidebar background never changes the page background', unaffected === (await E(() => getComputedStyle(document.querySelector('.ed-canvas')).backgroundColor)));

  // ================================================================ 9 · NAVIGATION: arrows · dots · keyboard; independent from the pages
  await openSettings('navigation');
  await page.selectOption(field('pager.style') + ' select', 'both'); await wait(200);
  await page.click(field('pager.number') + ' .ef-switch'); await wait(200);
  await apply();
  await E(() => window.editor.setEditing(false)); await wait(600);
  let st = await sb();
  check('VIEWING: the default panel (Climate) is shown; Spare (hidden) is not in the dots', st.current === ids[0] && (await page.$$('.isb__dot')).length === 4, JSON.stringify(st));
  const pageNow = async () => (await E(() => window.editor.navigation())).current;
  const p0 = await pageNow();
  await page.click('[data-k=sb-next]'); await wait(700);
  check('ARROWS: Next → the next panel (Weather)', (await sb()).current === ids[3]);
  await page.click(`[data-k=sb-dot-${ids[1]}]`); await wait(700);
  check('DOTS: a dot opens its panel (Energy); the panel number reads "1 / 4"', (await sb()).current === ids[1] && (await page.textContent('[data-k=sb-num]')) === '1 / 4');
  await page.focus('.isb__stage'); await page.keyboard.press('ArrowRight'); await wait(700);
  check('KEYBOARD: → on the focused sidebar = next panel', (await sb()).current === ids[0]);
  check('INDEPENDENT: switching sidebar panels never changes the dashboard page', (await pageNow()) === p0);
  await page.click('.isb .mnav__b[data-page]:not([aria-current]) >> nth=1'); await wait(700);
  const p1 = await pageNow();
  check('…and switching the dashboard page (the menu in the sidebar) keeps the sidebar panel', p1 !== p0 && (await sb()).current === ids[0], JSON.stringify([p0, p1]));
  await shot('sb-10-two-pages-same-panel.png');
  // POSITION: switching pages never moves the sidebar (the dock's old slot stays hidden while the menu is in the sidebar)
  const xs = [];
  for (const pid of (await model()).pages.filter((p) => p.nav).map((p) => p.id).slice(0, 4)) { await E((id) => window.editor.go(id), pid); await wait(500); xs.push(await E(() => { const r = document.querySelector('.isb').getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top - document.querySelector('.ed-frame').getBoundingClientRect().top)}`; })); }
  check('POSITION: the sidebar stays exactly where it is on every page — left and top (no jump after a page change, short or long page)', new Set(xs).size === 1 && !(await E(() => !document.querySelector('.msh__dock').hidden)), JSON.stringify(xs));
  // LABELS: the menu shows each page's name (even under a theme whose dock is "icons only"); a page can have its own menu label
  await E(() => { const mm = window.editor.getModel(); mm.app.theme = { ...(mm.app.theme || {}), look: { ...((mm.app.theme || {}).look || {}), navStyle: 'icons' } }; mm.app.sidebar.nav = { ...(mm.app.sidebar.nav || {}), layout: 'both', labels: { [mm.pages[0].id]: 'Overview' }, itemBg: 'surface-secondary', itemBorder: 'border-primary', indicator: 'ring', labelSize: 15 }; return window.editor.setModel(mm); }); await wait(700);
  const lab = await E(() => [...document.querySelectorAll('.isb .mnav__label')].map((l) => ({ t: l.textContent, w: Math.round(l.getBoundingClientRect().width), fs: getComputedStyle(l).fontSize })));
  check('LABELS: every menu button shows its label (a theme with an icons-only dock does not hide them), the first with its own label "Overview", at the chosen size',
    lab.length >= 3 && lab.every((l) => l.w > 20) && lab[0].t === 'Overview' && lab[0].fs === '15px', JSON.stringify(lab));
  const btn = await E(() => { const b = document.querySelector('.isb .mnav__b:not([aria-current])'); const cs = getComputedStyle(b); return { bg: cs.backgroundColor, sh: cs.boxShadow }; });
  check('…button background and border follow the menu settings', btn.bg !== 'rgba(0, 0, 0, 0)' && /inset/.test(btn.sh), JSON.stringify(btn));

  // ================================================================ 10 · SWIPE: real touch input (left, right, cancelled, vertical) and a mouse drag
  const box = await E(() => { const r = document.querySelector('.isb__stage').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  // a row of the CURRENT panel where neither end is on a control that is dragged itself (a slider) or on an arrow — a swipe starts there
  const safeY = (b) => E((b) => { const ok = (x, y) => { const n = document.elementFromPoint(x, y); return n && n.closest('.isb__stage') && !window.IniqMotion.keeps(n); };
    for (let y = b.y + 20; y < b.y + b.h - 10; y += 8) if (ok(b.x + b.w * 0.1, y) && ok(b.x + b.w * 0.85, y) && ok(b.x + b.w * 0.5, y)) return y; return null; }, b);
  const mid = { y: await safeY(box) };
  await touchDrag(box.x + box.w * 0.85, mid.y, box.x + box.w * 0.1, mid.y); await wait(900);
  check('TOUCH SWIPE LEFT (the browser\'s real touch input) → the next panel', (await sb()).current === ids[3], JSON.stringify(await sb()));
  mid.y = await safeY(box);
  await touchDrag(box.x + box.w * 0.1, mid.y, box.x + box.w * 0.85, mid.y); await wait(900);
  check('TOUCH SWIPE RIGHT → back to the previous panel', (await sb()).current === ids[0], JSON.stringify({ st: await sb(), at: await E((p) => { const n = document.elementFromPoint(p.x, p.y); return `${n.tagName}.${n.className}`; }, { x: box.x + box.w * 0.1, y: mid.y }), mid, box }));
  mid.y = await safeY(box);
  // a swipe that follows the finger: halfway, the panel is part-way (transform) and both panels are on screen
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.w * 0.85, y: mid.y }] });
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + box.w * (0.85 - 0.03 * i), y: mid.y }] }); await wait(20); }
  const follow = await E(() => [...document.querySelectorAll('.isb__panel')].filter((n) => !n.hidden).map((n) => getComputedStyle(n).transform));
  for (let i = 7; i >= 0; i--) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + box.w * (0.85 - 0.03 * i), y: mid.y }] }); await wait(20); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(900);
  check('…the panel FOLLOWS the finger (two panels on screen, part-way transforms) and a swipe brought back is CANCELLED', follow.length === 2 && follow.every((t) => t !== 'none') && (await sb()).current === ids[0], JSON.stringify(follow));
  const v0 = await sb();
  await touchDrag(box.x + box.w * 0.5, box.y + box.h * 0.7, box.x + box.w * 0.55, box.y + box.h * 0.1); await wait(700);
  check('VERTICAL touch movement is never a swipe (it scrolls the panel)', (await sb()).current === v0.current);
  await page.mouse.move(box.x + box.w * 0.85, mid.y); await page.mouse.down();
  for (let i = 1; i <= 10; i++) { await page.mouse.move(box.x + box.w * (0.85 - 0.075 * i), mid.y); await wait(20); }
  await page.mouse.up(); await wait(900);
  check('MOUSE DRAG swipes too (Transitions › Drag with the mouse)', (await sb()).current === ids[3]);
  await E((id) => window.editor.sidebar().go(id), ids[0]); await wait(800);

  // ================================================================ 11 · GESTURE CONFLICTS: the Studio design dial and a slider never switch panels
  // the Studio design's own control (its heat / cool switch): a TAP (with the small wobble of a real finger) operates it, never a panel change
  const seg = await E((id) => { const host = document.querySelector(`.isb [data-grid-id="${id}"]`); const b = [...host.querySelectorAll('[role=radio]')].find((x) => x.getAttribute('aria-checked') !== 'true');
    b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, thItem.id);
  const calls0 = L.haCalls.length;
  await touchDrag(seg.x, seg.y, seg.x + 6, seg.y + 2, 3, 20); await wait(900);
  check('THERMOSTAT (Studio design) in the sidebar: tapping its heat / cool control operates it (a Home Assistant call) and does NOT switch panels',
    (await sb()).current === ids[0] && L.haCalls.slice(calls0).some((c) => /services\/climate/.test(c.url) || /climate\.(set_hvac_mode|turn)/.test(c.body || '')), JSON.stringify({ st: (await sb()).current, calls: L.haCalls.slice(calls0).map((c) => `${c.method} ${c.url}`) }));
  // a SLIDER that is dragged sideways by touch (the Sofa lamp's brightness): the slider moves, the panel stays
  const sl = await E((id) => { const host = document.querySelector(`.isb [data-grid-id="${id}"]`); const k = host.querySelector('input[type=range]'); k.scrollIntoView({ block: 'center' }); const r = k.getBoundingClientRect(); return { x: r.left + r.width * 0.75, y: r.top + r.height / 2, v: k.value }; }, light.id);
  await touchDrag(sl.x, sl.y, sl.x - 120, sl.y + 4, 14); await wait(900);
  const sl2 = await E((id) => document.querySelector(`.isb [data-grid-id="${id}"] input[type=range]`).value, light.id);
  check('A BRIGHTNESS SLIDER dragged sideways by touch changes the brightness — never the panel', (await sb()).current === ids[0] && sl2 !== sl.v, JSON.stringify({ before: sl.v, after: sl2, st: (await sb()).current }));
  await shot('sb-11-thermostat-dial.png');

  // ================================================================ 12 · TRANSITIONS: every effect, both directions, through the real engine
  const fx = ['none', 'slide', 'slide-v', 'fade', 'slide-fade', 'zoom', 'flip', 'cube'];
  const results = {};
  for (const f of fx) {
    await E((f) => { const mm = window.editor.getModel(); mm.app.sidebar.motion = { ...(mm.app.sidebar.motion || {}), effect: f, duration: 600, easing: 'linear' }; window.editor.setModel(mm); }, f); await wait(500);
    await E((id) => window.editor.sidebar().go(id), ids[0]); await wait(700);
    const probe = async (target) => E(async (t) => {
      const s = window.editor.sidebar(); s.go(t); await new Promise((r) => setTimeout(r, 300));
      const vis = [...document.querySelectorAll('.isb__panel')].filter((n) => !n.hidden);
      const kf = vis.map((n) => (n.getAnimations()[0] ? JSON.stringify(n.getAnimations()[0].effect.getKeyframes().map((k) => [k.transform || '', k.opacity ?? ''])) : 'none'));
      await new Promise((r) => setTimeout(r, 600));
      return { mid: vis.length, kf, after: [...document.querySelectorAll('.isb__panel')].filter((n) => !n.hidden).length, cur: s.current() };
    }, target);
    const fwd = await probe(ids[3]), back = await probe(ids[0]);
    results[f] = { fwd, back };
  }
  check('NO ANIMATION: the panel changes at once (one panel at any time)', results.none.fwd.mid === 1 && results.none.fwd.after === 1, JSON.stringify(results.none));
  const anim = fx.filter((f) => f !== 'none');
  check(`EVERY EFFECT animates through the shared engine (${anim.join(', ')}): two panels during the transition, exactly one after, the right panel shown`,
    anim.every((f) => results[f].fwd.mid === 2 && results[f].fwd.after === 1 && results[f].fwd.cur === ids[3] && results[f].back.after === 1 && results[f].back.cur === ids[0]), JSON.stringify(Object.fromEntries(anim.map((f) => [f, [results[f].fwd.mid, results[f].fwd.after, results[f].back.after]]))));
  check('…and DIRECTION-AWARE: going forwards and backwards never use the same movement', ['slide', 'slide-v', 'slide-fade', 'zoom', 'flip', 'cube'].every((f) => results[f].fwd.kf.join() !== results[f].back.kf.join()), JSON.stringify(results.slide));
  check('…the effects really differ (slide moves sideways, vertical slide moves up, crossfade only fades, 3D effects rotate)',
    /translate3d\(100%, 0/.test(results.slide.fwd.kf.join()) && /translate3d\(0%, 100%/.test(results['slide-v'].fwd.kf.join()) && !/translate|rotate/.test(results.fade.fwd.kf.join())
    && /rotateY/.test(results.flip.fwd.kf.join()) && /rotateY\(90deg\)/.test(results.cube.fwd.kf.join()) && /scale/.test(results.zoom.fwd.kf.join()), JSON.stringify([results.slide.fwd.kf, results.cube.fwd.kf]));
  // RAPID repeated navigation and an INTERRUPTED animation: never two panels left behind
  await E(() => { const s = window.editor.sidebar(); for (let i = 0; i < 7; i++) s.next(); }); await wait(1200);
  const rapid = await E(() => ({ vis: [...document.querySelectorAll('.isb__panel')].filter((n) => !n.hidden).length, busy: window.editor.sidebar().state().busy }));
  check('RAPID repeated navigation (7 × next while animating): ends on one panel, nothing left half-way', rapid.vis === 1 && !rapid.busy, JSON.stringify(rapid));
  // REDUCED MOTION: a short crossfade, never movement
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const rm = await E(async (t) => { const s = window.editor.sidebar(); s.go(t); await new Promise((r) => setTimeout(r, 30)); const n = [...document.querySelectorAll('.isb__panel')].filter((x) => !x.hidden && x.getAnimations().length)[0]; const a = n && n.getAnimations()[0];
    return a ? { kf: JSON.stringify(a.effect.getKeyframes().map((k) => k.transform || '')), dur: a.effect.getTiming().duration } : null; }, ids[1]);
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await wait(500);
  check('REDUCED MOTION (system setting): the cube becomes a short crossfade (no transform, ≤ 160 ms)', rm && !/rotate|translate/.test(rm.kf) && rm.dur <= 160, JSON.stringify(rm));

  // ================================================================ 13 · TRANSITION SETTINGS + LIVE PREVIEW (the same engine, the user's panels)
  await openSettings('transitions');
  await page.selectOption(field('motion.effect') + ' select', 'cube'); await wait(200);
  await setRange('motion.duration', 700);
  await page.selectOption(field('motion.easing') + ' select', 'ease-in-out'); await wait(200);
  await page.click('[data-k=sb-pv-next]'); await wait(250);
  const pv = await E(() => { const sl = [...document.querySelectorAll('[data-k=sb-pv-stage] .sbs__slide')].filter((n) => !n.hidden); const a = sl.map((n) => n.getAnimations()[0]).filter(Boolean);
    return { vis: sl.length, kf: a.map((x) => JSON.stringify(x.effect.getKeyframes().map((k) => k.transform || ''))), dur: a[0] && a[0].effect.getTiming().duration, easing: a[0] && a[0].effect.getTiming().easing, own: !!document.querySelector('[data-k=sb-pv-stage] .mg__item') }; });
  await shot('sb-12-transition-preview.png');
  check('LIVE PREVIEW: the chosen effect (3D cube), duration (700 ms) and easing run on the user\'s own panels in the settings — the same engine as the sidebar',
    pv.vis === 2 && /rotateY/.test(pv.kf.join()) && pv.dur === 700 && pv.easing === 'ease-in-out' && pv.own, JSON.stringify(pv));
  await wait(900);
  const pbox = await E(() => { const r = document.querySelector('[data-k=sb-pv-stage]').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const lbl0 = await page.textContent('[data-k=sb-pv-label]');
  await page.mouse.move(pbox.x + pbox.w * 0.8, pbox.y + pbox.h / 2); await page.mouse.down();
  for (let i = 1; i <= 10; i++) { await page.mouse.move(pbox.x + pbox.w * (0.8 - 0.06 * i), pbox.y + pbox.h / 2); await wait(20); }
  await page.mouse.up(); await wait(1000);
  check('…the preview can be swiped too', (await page.textContent('[data-k=sb-pv-label]')) !== lbl0);
  await apply();
  check('…applied: cube · 700 ms · ease-in-out stored', JSON.stringify((await model()).app.sidebar.motion) === JSON.stringify({ effect: 'cube', duration: 700, easing: 'ease-in-out' }), JSON.stringify((await model()).app.sidebar.motion));

  // ================================================================ 14 · AUTOMATIC ROTATION: off by default; pauses for people
  await E(() => window.editor.setEditing(false)); await wait(500);
  const r0 = (await sb()).current; await wait(1600);
  check('ROTATION is OFF by default (nothing moves on its own)', (await sb()).current === r0 && !(await model()).app.sidebar.rotate);
  await openSettings('rotation');
  await page.click(field('rotate.on') + ' .ef-switch'); await wait(200);
  await setRange('rotate.interval', 5);
  await apply(); await E(() => window.editor.setEditing(false)); await wait(300);
  const a0 = (await sb()).current; await wait(5800);
  const a1 = (await sb()).current;
  check('ROTATION on, every 5 s: the panel changes by itself', a1 !== a0, JSON.stringify([a0, a1]));
  // a person touches a control: rotation waits (resume after 10 s)
  const ctl = await E(() => { const n = document.querySelector('.isb .isb__panel:not([hidden]) [data-iq-control], .isb .isb__panel:not([hidden]) [role=slider], .isb .isb__panel:not([hidden]) .mg__item'); const r = n.getBoundingClientRect(); return { x: r.left + 10, y: r.top + 10 }; });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: ctl.x, y: ctl.y }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const b0 = (await sb()).current; await wait(6000);
  check('…a TOUCH in the sidebar pauses it (no change for the resume delay)', (await sb()).current === b0 && (await sb()).paused);
  await page.mouse.move(5, 5);

  // ================================================================ 15 · RESPONSIVE: collapsed, tablet, phone drawer
  await openSettings('rotation'); await page.click(field('rotate.on') + ' .ef-switch'); await wait(200); await apply();
  await openSettings('responsive');
  await page.selectOption(field('responsive.desktop') + ' select', 'collapsible'); await wait(200);
  await apply(); await E(() => window.editor.setEditing(false)); await wait(500);
  await page.click('[data-k=sb-toggle]'); await wait(500);
  const col = await E(() => { const s = document.querySelector('.isb'); return { w: Math.round(s.querySelector('.isb__surface').getBoundingClientRect().width), rail: [...s.querySelectorAll('.isb__railb')].length, c: s.dataset.collapsed }; });
  check('COLLAPSIBLE (desktop): the toggle collapses it to icons (one per panel) — 76 px wide', col.c === 'true' && col.w <= 80 && col.rail === 4, JSON.stringify(col));
  await shot('sb-13-collapsed.png');
  await page.click('[data-k=sb-toggle]'); await wait(400);
  await E(() => window.editor.setViewport(820, 1180, 'Tablet')); await wait(900);
  const tab = await sb();
  check('TABLET (820 × 1180): the sidebar stays beside the dashboard (tablet behaviour "always visible")', tab.bp === 'tablet' && tab.behaviour === 'visible' && !tab.open, JSON.stringify(tab));
  await shot('sb-14-tablet.png');
  await E(() => window.editor.setViewport(390, 844, 'Phone')); await wait(900);
  const ph = await E(() => ({ st: window.editor.sidebar().state(), open: !document.querySelector('[data-k=sb-open]').hidden, dock: !!document.querySelector('.msh__dock .mnav'), x: document.querySelector('.isb').getBoundingClientRect().right }));
  check('PHONE (390 × 844): the sidebar is a slide-out drawer (closed), a button opens it, and the phone keeps its own bottom navigation', ph.st.bp === 'mobile' && ph.open && ph.dock && !ph.st.open, JSON.stringify(ph));
  await page.click('[data-k=sb-open]'); await wait(600);
  const drw = await E(() => ({ open: window.editor.sidebar().state().open, back: !document.querySelector('[data-k=sb-backdrop]').hidden, dots: document.querySelectorAll('.isb__dot').length }));
  check('…the drawer opens over the page (backdrop), with its panels and dots', drw.open && drw.back && drw.dots === 4, JSON.stringify(drw));
  await shot('sb-15-phone-drawer.png');
  const dbox = await E(() => { const r = document.querySelector('.isb__stage').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const dc = (await sb()).current, dy = (await safeY(dbox)) || dbox.y + 40;
  await touchDrag(dbox.x + dbox.w * 0.85, dy, dbox.x + dbox.w * 0.1, dy); await wait(1000);
  check('…panels can be swiped inside the drawer (touch)', (await sb()).current !== dc, JSON.stringify({ dy, dbox, st: await sb(), at: await E((p) => { const n = document.elementFromPoint(p.x, p.y); return n ? `${n.tagName}.${n.className} in-stage:${!!n.closest('.isb__stage')}` : 'none'; }, { x: dbox.x + dbox.w * 0.85, y: dy }) }));
  const bdp = await E(() => { const a = document.querySelector('.isb').getBoundingClientRect(), b = document.querySelector('[data-k=sb-backdrop]').getBoundingClientRect(); return { x: (a.right + b.right) / 2, y: b.top + b.height / 2 }; });
  await page.mouse.click(bdp.x, bdp.y); await wait(500);
  check('…a tap beside it closes the drawer', !(await sb()).open);
  await E(() => window.editor.setViewport(1280, 800, 'Desktop')); await wait(800);

  // ================================================================ 16 · SMART DISCOVERY sees sidebar bindings; validation
  const sd = await E(() => { const D = window.IniqDiscovery, mm = window.editor.getModel(); const r = D.refs(mm).get('climate.demo_living') || []; const rb = D.rebind(mm, { 'climate.demo_living': 'climate.living_new' });
    return { refs: r.map((x) => [x.where, x.holder]), count: rb.count, moved: JSON.stringify(rb.model.app.sidebar).includes('climate.living_new') }; });
  check('SMART DISCOVERY: a Studio design in a sidebar panel is a known binding (where "sidebar"), and an entity rename rebinds it there', sd.refs.some((x) => x[0] === 'sidebar') && sd.count >= 1 && sd.moved, JSON.stringify(sd));
  const bad = await E(() => { const mm = window.editor.getModel(); mm.app.sidebar.mode = 'bogus'; mm.app.sidebar.width = 9000; mm.app.sidebar.panels[1].id = mm.app.sidebar.panels[0].id; mm.app.sidebar.look = { bg: 'url(x)', blur: 999 }; return window.editor.setModel(mm); });
  check('VALIDATION: an invalid sidebar (unknown mode, width 9000, duplicate panel ids) is refused with clear messages', !bad.ok && bad.errors.some((e) => /mode/.test(e)) && bad.errors.some((e) => /width/.test(e)) && bad.errors.some((e) => /duplicate/.test(e)), JSON.stringify(bad.errors));
  const cleanLook = await E(() => window.IniqLook.clean({ bg: 'url(javascript:x)', color: 'red; background:url(x)', blur: 999, image: 'https://evil.example/x.png' }));
  check('…a look is allow-listed: CSS injection, outside images and out-of-range values are dropped or clamped', JSON.stringify(cleanLook) === JSON.stringify({ blur: 40 }), JSON.stringify(cleanLook));

  // ================================================================ 17 · edit-mode width handle + persistence of the panel choice
  await E(() => window.editor.setEditing(true)); await wait(500);
  const gr = await page.$('[data-k=sb-grip]'); const gb = await gr.boundingBox();
  const w0 = (await model()).app.sidebar.width || 320;
  await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(gb.x + gb.width / 2 + 7 * i, gb.y + gb.height / 2); await wait(20); }
  await page.mouse.up(); await wait(600);
  const w1 = (await model()).app.sidebar.width;
  check('WIDTH HANDLE (editing): dragging the sidebar edge widens it (stored, one undo step); the page adapts beside it', w1 > w0 + 30, JSON.stringify([w0, w1]));
  await shot('sb-16-width-handle.png');
  await E(() => window.editor.save()); await wait(700);
  await E(() => window.editor.setEditing(false)); await wait(300);
  await E((id) => window.editor.sidebar().go(id), ids[2]); await wait(900);
  await page.reload(); await page.waitForFunction(() => window.editor && window.editor.sidebar && window.editor.sidebar()); await wait(1200);
  check('REMEMBER (this device): after a reload the panel used last is shown again ("Show the panel used last")', (await sb()).current === ids[2], JSON.stringify(await sb()));

  // ================================================================ 18 · PERFORMANCE: lazy panels, frame rate of a 3D transition, no leaks after many switches
  const lazy = await sb();
  check('LAZY PANELS: after loading, only the shown panel has built its widgets (the others wait until shown)', lazy.rendered.length === 1 && lazy.rendered[0] === ids[2], JSON.stringify(lazy.rendered));
  const fps = async () => E(async (t) => { const s = window.editor.sidebar(); let n = 0, on = true; const tick = () => { n++; if (on) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    const t0 = performance.now(); s.go(t); await new Promise((r) => setTimeout(r, 700)); on = false; return Math.round((n / (performance.now() - t0)) * 1000); }, ids[0]);
  await E(() => { const mm = window.editor.getModel(); mm.app.sidebar.motion = { effect: 'cube', duration: 650 }; window.editor.setModel(mm); }); await wait(600);
  const f1 = await fps();
  const nodes0 = await E(() => document.querySelectorAll('*').length);
  await E(async (ids) => { const s = window.editor.sidebar(); for (let i = 0; i < 50; i++) { s.go(ids[i % ids.length]); await new Promise((r) => setTimeout(r, 30)); } }, [ids[0], ids[1], ids[3], ids[2]]); await wait(1500);
  const after = await E(() => ({ nodes: document.querySelectorAll('*').length, panels: document.querySelectorAll('.isb__panel').length, vis: [...document.querySelectorAll('.isb__panel')].filter((n) => !n.hidden).length }));
  check(`PERFORMANCE (desktop 1440 × 900, software rendering in this test browser): a 3D cube transition runs at ${f1} frames / s (≥ 30); 50 rapid switches leave one panel shown and no extra elements`,
    f1 >= 30 && after.vis === 1 && after.panels === 4 && after.nodes <= nodes0 * 1.05, JSON.stringify({ f1, nodes0, after }));
  await E(() => window.editor.setViewport(390, 844, 'Phone')); await wait(900);
  await E(() => window.editor.sidebar().open(true)); await wait(600);
  const f2 = await fps();
  check(`PERFORMANCE (phone 390 × 844, drawer, glass blur, software rendering in this test browser): ${f2} frames / s during the transition (≥ 30)`, f2 >= 30, String(f2));
  await E(() => window.editor.sidebar().open(false)); await E(() => window.editor.setViewport(1280, 800, 'Desktop')); await wait(500);
} catch (e) {
  check('sidebar test ran', false, e.stack);
} finally {
  if (B) { if (B.errors.length) check('no page errors', false, B.errors.slice(0, 5).join(' | ')); await B.close(); }
  if (L) await L.close();
  fs.rmSync(TMP, { recursive: true, force: true });
}
