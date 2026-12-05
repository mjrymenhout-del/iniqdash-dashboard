/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// SIMPLICITY — THE FRAMED APP SCROLLS: a page taller than the window scrolls INSIDE the app frame (the wheel over the page moves it), in
// view mode and in edit mode; the sidebar stays where it is.
import fs from 'node:fs';
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

let L, B;
try {
  L = await live({ configureHa: false }); const c = L.client(); await c.login();
  B = await liveBrowser(L, { viewport: { width: 1400, height: 650 } }); const p = B.page;
  const errors = []; p.on('pageerror', (e) => errors.push(String(e)));
  const model = JSON.parse(fs.readFileSync('assets/demo/simplicity-showcase.json', 'utf8'));
  const r = await (await c.post('/api/dashboards.php', { action: 'create', name: 'Scroll', dashboard: model })).json();
  await p.goto(`${L.base}/?d=${r.entry.id}`); await p.waitForFunction(() => window.editor && window.editor.viewing(), null, { timeout: 25000 }); await p.waitForTimeout(2500);
  for (const mode of ['view', 'edit']) {
    if (mode === 'edit') { await p.evaluate(() => window.editor.setEditing(true)); await p.waitForTimeout(1500); }
    const cv = await p.evaluate(() => { const c = document.querySelector('.ed-canvas'); c.scrollTop = 0; return { h: c.clientHeight, sh: c.scrollHeight }; });
    const side0 = await p.evaluate(() => document.querySelector('.isb').getBoundingClientRect().top);
    await p.mouse.move(800, 400); await p.mouse.wheel(0, 500); await p.waitForTimeout(500);
    const after = await p.evaluate(() => ({ top: document.querySelector('.ed-canvas').scrollTop, side: document.querySelector('.isb').getBoundingClientRect().top }));
    check(`${mode}: a page taller than the frame scrolls inside it with the wheel; the sidebar stays`, cv.sh > cv.h && after.top > 100 && Math.abs(after.side - side0) < 1, JSON.stringify({ cv, after, side0 }));
  }
  // ---- EDITING a page that scrolls inside its canvas: the selection box follows the scroll, and a drag after scrolling moves the item
  await p.evaluate(() => { document.querySelector('.ed-canvas').scrollTop = 0; }); await p.waitForTimeout(300);
  const pick = () => p.evaluate(() => { const ids = window.editor.getModel().pages[0].items.filter((i) => !i.parent).map((i) => i.id);
    return ids.find((x) => { const n = document.querySelector(`.ed-canvas [data-grid-id="${x}"]`); if (!n) return false; const r = n.getBoundingClientRect(); return r.height > 60 && r.top > 160 && r.top < 420; }); });
  let id = await pick();
  let r0 = await p.evaluate((id) => { const b = document.querySelector(`.ed-canvas [data-grid-id="${id}"]`).getBoundingClientRect(); return [b.x, b.y]; }, id);
  await p.mouse.click(r0[0] + 20, r0[1] + 20); await p.waitForTimeout(400);
  await p.evaluate(() => { document.querySelector('.ed-canvas').scrollTop += 120; }); await p.waitForTimeout(500);
  const follow = await p.evaluate((id) => { const a = document.querySelector(`.ed-canvas [data-grid-id="${id}"]`).getBoundingClientRect(), b = document.querySelector('.ed-sel').getBoundingClientRect(); return { item: Math.round(a.top), sel: Math.round(b.top) }; }, id);
  check('edit: with an item selected, scrolling the page moves its selection box with it (handles stay on the item)', Math.abs(follow.item - follow.sel) <= 2, JSON.stringify(follow));
  id = await pick();
  const lay = () => p.evaluate((id) => JSON.stringify(window.editor.getModel().pages[0].items.find((x) => x.id === id).layout), id);
  const l0 = await lay();
  r0 = await p.evaluate((id) => { const b = document.querySelector(`.ed-canvas [data-grid-id="${id}"]`).getBoundingClientRect(); return [b.x, b.y]; }, id);
  await p.mouse.click(r0[0] + 30, r0[1] + 30); await p.waitForTimeout(300);
  await p.mouse.move(r0[0] + 30, r0[1] + 30); await p.mouse.down(); await p.waitForTimeout(250);
  await p.mouse.move(r0[0] + 80, r0[1] + 50, { steps: 10 }); await p.mouse.move(r0[0] + 320, r0[1] + 90, { steps: 10 }); await p.waitForTimeout(500); await p.mouse.up(); await p.waitForTimeout(800);
  const l1 = await lay();
  check('edit: after scrolling, dragging an item moves it (the drop lands where the pointer is)', l1 !== l0, `${id}: ${l0} → ${l1}`);
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  console.error(e); check('the test ran to the end', false, String(e));
} finally {
  if (B) await B.close(); if (L) await L.close();
}
