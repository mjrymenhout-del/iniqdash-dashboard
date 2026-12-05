/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE CLIMATE CARD DESIGN PACKAGE (the public example, studio-designs/climate-card), END TO END THROUGH THE UI on a clean installation:
// install the ZIP (Widget Studio → Widgets → Install design package…, the file chooser) → it opens in Studio, in the Studio Design
// collection → place it on a dashboard from the gallery (Add → its tile → its climate entity) → live: the entity's target and its
// heat / cool switch (a tap = climate.set_hvac_mode for THAT entity) → resize it with the editor's grips (never below its smallest size,
// nothing outside the cell, no text overlapping) → removal refused while placed → removed → installed again from the same ZIP and placed
// again (nothing broken, the user's own widget untouched).
//   SHOTS=<dir> node tests/studio-climate-card-dashboard.mjs   → screenshots of each step
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { live, liveBrowser, ENTITIES } from './lib/live.mjs';
import { check } from './lib/harness.mjs';
import { designPackage } from './lib/design.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'iq-ccdash-'));
process.env.IQ_DESIGN = 'climate-card';
const D = designPackage(ROOT, TMP), ZIP = D.zip, CW = D.def.canvas.w, CH = D.def.canvas.h, MIN = (D.def.canvas.minScale || 60) / 100;
const SHOTS = process.env.SHOTS || '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
Object.assign(ENTITIES, {
  'climate.demo_living': ['heat', { name: 'Living room', f: 1, cur: 21.5, target: 22, min: 7, max: 30, step: 0.5, modes: ['heat', 'cool', 'off'], action: 'heating' }],
});

let L, B;
try {
  L = await live();
  B = await liveBrowser(L, { viewport: { width: 1600, height: 1900 } }); const page = B.page;
  await page.waitForTimeout(900);
  const E = (fn, ...a) => page.evaluate(fn, ...a);
  const wait = (ms = 250) => page.waitForTimeout(ms);
  const S = 'dialog.wst[open]', P = `${S} .wst__props`;
  const shot = async (name, sel) => { if (SHOTS) await (sel ? (await page.$(sel)).screenshot({ path: path.join(SHOTS, name) }) : page.screenshot({ path: path.join(SHOTS, name) })); };
  const lib = () => E(async () => (await (await fetch('api/studio_widgets.php?usage=1', { credentials: 'same-origin' })).json()));
  const a0 = await lib();
  check('a CLEAN installation: no design package installed, packages can be installed (engine 4)', a0.packages_available === true && a0.engine === 4 && a0.packages.length === 0
    && !a0.widgets.some((w) => w.definition.meta.name === D.name), JSON.stringify({ p: a0.packages, e: a0.engine }));

  // ---- an unrelated widget of the user (it must survive everything below)
  const own = await E(async () => {
    const r = await window.IniqStudioLibrary.save(null, null, { schema: 2, meta: { name: 'Unrelated widget', collection: 'iniqdash', category: 'time', icon: 'mdi:star' }, canvas: { w: 200, h: 120 },
      components: [{ id: 'text-1', name: 'Hello', type: 'text', x: 10, y: 10, w: 180, h: 40, config: { text: 'Hello' }, data: {} }] });
    return r.ok ? r.entry.id : null;
  });

  // ---- 1 · INSTALL through Widget Studio's file chooser
  await E(() => window.editor.setEditing(true)); await wait(400);
  await page.click('[data-k=studio]'); await page.waitForSelector(S); await wait(300);
  await page.click(`${S} [data-k=wst-widget-open]`); await page.waitForSelector(`${S} [data-k=wst-wgallery]`);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click(`${S} [data-k=wst-wg-install]`)]);
  await chooser.setFiles(ZIP); await wait(1500);
  const note = await page.textContent(`${S} [data-k=wst-status]`).catch(() => '');
  const a = await lib();
  const cc = a.widgets.find((w) => w.definition.meta.name === D.name);
  const st0 = await E((S) => document.querySelector(S).studio.state(), S);
  check(`INSTALL (Widget Studio → Widgets → Install design package…): "${D.name} ${D.version} installed" and it opens in Studio`, new RegExp(`${D.name} ${D.version.replace(/\./g, '\\.')} installed`).test(note) && cc && st0.defId === cc.id,
    JSON.stringify({ note, open: st0.defId }));
  check(`…in the Studio Design collection (category Climate), all ${D.components} elements on the canvas`, cc && a.collections.find((c) => c.id === cc.definition.meta.collection)?.name === 'Studio Design'
    && cc.definition.meta.category === 'climate' && (await page.$$(`${S} [data-k=wst-board] .stw__c`)).length === D.components, String(cc && cc.definition.meta.collection));
  check('…the package is listed with its id and version', a.packages.length === 1 && a.packages[0].id === D.id && a.packages[0].version === D.version, JSON.stringify(a.packages));
  await page.click(`${S} [data-k=wst-settings]`); await wait(400);
  check('…and its Widget settings say where it came from (package name and version)', new RegExp(`From the design package “${D.name}” ${D.version.replace(/\./g, '\\.')}`).test(await page.textContent(`${S} [data-k=wst-pkg-from]`).catch(() => '')));
  await page.click(`${S} [data-k=wst-settings-close]`); await wait(300);
  await shot('1-installed-in-studio.png', S);
  await page.click(`${S} [data-k=wst-close]`); await wait(500);

  // ---- 2 · PLACE it on a dashboard from the gallery: its tile is in the Studio Design collection
  const place = async () => {
    const ids0 = await E(() => window.editor.getModel().pages.flatMap((p) => p.items).map((i) => i.id));
    await E(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Add').click());
    const w = (await lib()).widgets.find((x) => x.definition.meta.name === D.name);
    const tile = `.ecfg-tile[data-type="my:${w.id}"]`;
    await page.waitForSelector(tile);
    // the gallery's Collection filter → "Studio Design (n)"
    const coll = await E(() => { const s = document.querySelector('dialog[open] select[data-filter="collection"]'); const o = s && [...s.options].find((x) => /^Studio Design \(\d+\)$/.test(x.text)); return o ? o.value : null; });
    if (coll) await page.selectOption('dialog[open] select[data-filter="collection"]', coll);
    await wait(500);
    const inColl = coll && await page.$(tile) && await page.isVisible(tile);
    await page.click(tile); await wait(500);
    await page.click('dialog[open] .ecfg-foot button:has-text("Next")'); await wait(400);
    await page.click('dialog[open] [data-k=iqp-choose]'); await wait(250); await page.fill('dialog[open] .iqp__search', 'climate.demo_living'); await wait(250);
    await page.click('dialog[open] .iqp__item[data-entity="climate.demo_living"]'); await wait(600);
    await shot('2a-configure.png');
    await page.click('dialog[open] .ecfg-foot button:has-text("Next")'); await wait(400);
    await page.click('dialog[open] .ecfg-add'); await wait(900);
    return { w, inColl, item: (await E(() => window.editor.getModel().pages.flatMap((p) => p.items))).find((i) => !ids0.includes(i.id)) };
  };
  const { inColl, item } = await place();
  check('PLACE: Add → Collection "Studio Design" shows its tile → its climate entity → a copy on the dashboard', inColl && !!item && item.type === 'studio' && item.config.definition === cc.id
    && Object.values(item.config.entities || {}).includes('climate.demo_living'), JSON.stringify({ inColl, cfg: item && item.config }));
  const lay = async () => (await E((id) => window.editor.getModel().pages.flatMap((p) => p.items).find((i) => i.id === id).layout.desktop, item.id));
  const cell = `[data-grid-id="${item.id}"]`;
  /** the copy's elements stay inside its cell, and no two text elements overlap */
  const fits = () => E((cell) => {
    const host = document.querySelector(cell), hb = host.getBoundingClientRect();
    const els = [...host.querySelectorAll('.stw__c')].map((n) => ({ n, r: n.getBoundingClientRect() })).filter((x) => x.r.width > 0);
    const out = els.filter((x) => x.r.left < hb.left - 1 || x.r.top < hb.top - 1 || x.r.right > hb.right + 1 || x.r.bottom > hb.bottom + 1).length;
    const texts = els.filter((x) => x.n.querySelector('.iqtx'));
    let overlap = 0;
    for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i].n.querySelector('.iqtx').getBoundingClientRect(), b = texts[j].n.querySelector('.iqtx').getBoundingClientRect();
      if (a.width && b.width && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlap++;
    }
    return { out, overlap, n: els.length, w: Math.round(hb.width), h: Math.round(hb.height) };
  }, cell);
  await E(() => window.editor.save && window.editor.save()); await wait(700);
  const l0 = await lay(), f0 = await fits();
  const rec = await E((c) => window.MaisonStudioWidget.sizeFor({ canvas: c }), { w: CW, h: CH });
  check(`…a new copy starts at its recommended size (${rec.w} × ${rec.h} grid units), not at its minimum`, l0.w === rec.w && l0.h === rec.h, JSON.stringify({ rec, l0 }));
  check(`…placed at its size: all ${D.components} elements inside the cell, no text overlapping`, f0.n === D.components && f0.out === 0 && f0.overlap === 0, JSON.stringify({ l0, f0 }));
  await shot('2-on-dashboard.png', cell);

  // ---- 3 · BINDINGS: live values of THIS copy's entity; the heat / cool switch calls Home Assistant for that entity
  const live0 = await E((cell) => [...document.querySelectorAll(`${cell} .iqtx`)].map((t) => t.textContent.trim()), cell);
  check('LIVE: the copy shows its entity — target 22° on the gauge, the room temperature 21.5° in its tile, heat selected in the switch',
    live0.some((t) => /^22(\.0)?°$/.test(t)) && live0.some((t) => /^21\.5°$/.test(t)) && await E((cell) => !!document.querySelector(`${cell} [aria-checked="true"], ${cell} [aria-pressed="true"]`), cell), JSON.stringify(live0));
  await E(() => window.editor.setEditing(false)); await wait(800);
  const calls0 = L.haCalls.length;
  await E((cell) => { const b = [...document.querySelectorAll(`${cell} [role=radio]`)].find((x) => x.getAttribute('aria-checked') !== 'true'); b.click(); }, cell); await wait(1200);
  const hv = L.haCalls.slice(calls0).filter((c) => /climate\/set_hvac_mode/.test(c.url));
  const body0 = hv[0] ? JSON.parse(hv[0].body || '{}') : {};
  check('CONTROL: tapping Cool in the switch sends ONE climate.set_hvac_mode cool for climate.demo_living', hv.length === 1 && body0.hvac_mode === 'cool' && body0.entity_id === 'climate.demo_living',
    JSON.stringify(L.haCalls.slice(calls0).map((c) => `${c.url} ${c.body}`)));
  await E(() => window.editor.setEditing(true)); await wait(800);

  // ---- 4 · RESIZE with the grips
  const grip = async (dir, dx, dy) => {
    await page.$eval(cell, (n) => n.scrollIntoView({ block: 'center' })); await wait(200);
    await page.click(cell, { force: true }); await wait(200);
    const hb = await (await page.$(`.ed-sel__h--${dir}`)).boundingBox();
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.mouse.down();
    await page.mouse.move(hb.x + hb.width / 2 + dx, hb.y + hb.height / 2 + dy, { steps: 8 }); await page.mouse.up(); await wait(700);
    return lay();
  };
  const small = await grip('se', -60, -420);
  const fs1 = await fits();
  const minRows = Math.ceil((CH * MIN + 12) / 52);
  check(`RESIZE smaller (bottom-right grip dragged up, past the minimum): stops at its smallest size — ${minRows} rows high (${MIN * 100} % of the design)`, small.h === minRows && small.w >= 2, JSON.stringify(small));
  check(`…at that smallest size (${fs1.w} × ${fs1.h} px) every element is still inside the cell and nothing overlaps`, fs1.out === 0 && fs1.overlap === 0, JSON.stringify(fs1));
  await shot('3-resized-smallest.png', cell);
  const wide = await grip('e', 420, 0);
  const fs2 = await fits();
  check(`RESIZE wider (right grip): ${wide.w} columns — elements inside, no overlap`, wide.w > small.w && fs2.out === 0 && fs2.overlap === 0, JSON.stringify({ wide, fs2 }));
  await shot('4-resized-wide.png', cell);
  const tall = await grip('s', 0, 420);
  const fs3 = await fits();
  check(`RESIZE taller (bottom grip): ${tall.h} rows — elements inside, no overlap`, tall.h > wide.h && fs3.out === 0 && fs3.overlap === 0, JSON.stringify({ tall, fs3 }));
  await shot('5-resized-tall.png', cell);
  await E(() => window.editor.save && window.editor.save()); await wait(800);
  await page.reload(); await page.waitForFunction(() => window.editor); await wait(1500);
  const kept = await lay();
  check('…the resized size is saved (kept after a reload)', kept.w === tall.w && kept.h === tall.h, JSON.stringify({ kept, tall }));
  await E(() => window.editor.setEditing(true)); await wait(500);

  // ---- 5 · REMOVE (Manage widgets): refused while placed, then removed — nothing else touched
  const openManager = async () => { await page.click('[data-k=studio]'); await page.waitForSelector(S); await wait(300); await page.click(`${S} [data-k=wst-settings]`); await wait(300); await page.click(`${S} [data-k=wst-manage]`); await page.waitForSelector('[data-k=wm-packages]'); await wait(800); };
  page.on('dialog', (d) => d.accept());
  await openManager();
  const row = `[data-k=wm-packages] [data-pkg="${D.id}"]`;
  check('MANAGE WIDGETS lists the package with its version and engine requirement', new RegExp(`version ${D.version.replace(/\./g, '\\.')} · 1 widget · needs engine 2`).test(await page.textContent(`${row} [data-k=wm-pkg-version]`)));
  await page.click(`${row} [data-k=wm-pkg-remove]`); await wait(900);
  const refused = await page.textContent('[data-k=wm-status]');
  check('REMOVE while placed: refused, the dashboard named, the widget kept', /Not removed: placed on/.test(refused) && (await lib()).widgets.some((w) => w.id === cc.id), refused);
  await shot('6-remove-refused.png', 'dialog[open].iq-wm');
  await page.click('[data-k=wm-close]'); await wait(300); await page.click(`${S} [data-k=wst-close]`); await wait(400);
  await page.$eval(cell, (n) => n.scrollIntoView({ block: 'center' })); await page.click(cell, { force: true }); await wait(300);
  await page.click('[data-k=remove]:visible'); await wait(300);
  await page.click('[data-k=remove]:visible'); await wait(500);   // "Confirm remove"
  await E(() => window.editor.save && window.editor.save()); await wait(900);
  await openManager();
  await page.click(`${row} [data-k=wm-pkg-remove]`); await wait(900);
  const removed = await page.textContent('[data-k=wm-status]');
  const z = await lib();
  check(`REMOVE once no dashboard places it: "Removed ${D.name} ${D.version}: 1 widget" — the widget and the package gone`, new RegExp(`Removed ${D.name} ${D.version.replace(/\./g, '\\.')}: 1 widget`).test(removed) && !z.widgets.some((w) => w.id === cc.id) && !z.packages.length, removed);
  check('…nothing else touched: the unrelated widget and the Studio Design collection remain', z.widgets.some((w) => w.id === own) && z.collections.some((c) => c.name === 'Studio Design'), JSON.stringify(z.widgets.map((w) => w.definition.meta.name)));

  // ---- 6 · REINSTALL the same ZIP (Manage widgets → Install package…) and place it again: nothing broken
  const [ch2] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-k=wm-pkg-install]')]);
  await ch2.setFiles(ZIP); await wait(1500);
  const re = await lib();
  const cc2 = re.widgets.find((w) => w.definition.meta.name === D.name);
  check(`REINSTALL: ${D.name} ${D.version} installed again — one package, the full design`, re.packages.length === 1 && re.packages[0].version === D.version && cc2 && cc2.definition.components.length === D.components,
    await page.textContent('[data-k=wm-status]'));
  await page.click('[data-k=wm-close]'); await wait(300); await page.click(`${S} [data-k=wst-close]`); await wait(400);
  const again = await place();
  await E(() => window.editor.save && window.editor.save()); await wait(700);
  const live1 = again.item && await E((c) => [...document.querySelectorAll(`${c} .iqtx`)].map((t) => t.textContent.trim()), `[data-grid-id="${again.item.id}"]`);
  check('…placed again from the gallery: a working copy (its entity\'s values shown)', again.inColl && again.item && again.item.config.definition === cc2.id && live1.some((t) => /^21\.5°$/.test(t)), JSON.stringify(live1));
  check('no page errors', B.errors.length === 0, B.errors.slice(0, 3).join(' | '));
} catch (e) {
  check('studio-climate-card-dashboard test ran', false, e.stack);
} finally {
  if (B) await B.close();
  if (L) await L.close();
  fs.rmSync(TMP, { recursive: true, force: true });
}
console.log('finished');
