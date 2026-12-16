/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// PAGE ICONS in the menu of an IniqDash dashboard (sidebar navigation, "bi:" icons), through the real editor:
//   1  the page settings show the page's own icon (not "No icon"), and applying the settings unchanged keeps it in the menu
//   2  an icon picked from the list is drawn in the menu at the menu's icon size (it had no size and filled the whole sidebar)
//   3  the same in the finished dashboard (view mode)
//   4  a page added in the editor: every menu item keeps the menu's size (its SVG icon filled the sidebar and broke the menu in Chrome)
import { readFileSync } from 'node:fs';
import { start, check } from './lib/harness.mjs';
const T = await start([], { server: false });
const page = await T.page({ width: 1500, height: 1000 }); await page.waitForTimeout(1500);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const r = await page.evaluate((m) => window.editor.setModel(m).ok, JSON.parse(readFileSync('assets/demo/iniq.json', 'utf8'))); await page.waitForTimeout(1200);
const cur = () => page.evaluate(() => { const id = window.editor.getPage().id; return window.editor.getModel().pages.find((p) => p.id === id).icon; });
const first = () => page.evaluate(() => { const i = document.querySelector('.mnav__b[aria-current="page"] .mnav__icon'), g = i && i.firstElementChild, b = g && g.getBoundingClientRect();
  return g ? { tag: g.tagName.toLowerCase(), cls: g.getAttribute('class') || '', w: Math.round(b.width), h: Math.round(b.height) } : null; });
const openS = async () => { await page.click('button[aria-label="Dashboard settings"]'); await page.waitForSelector('dialog[open] [data-k=page-name]'); };
await page.evaluate(() => window.editor.setEditing(true)); await page.waitForTimeout(300);
await openS();
const shown = await page.$eval('dialog[open] select[aria-label="Page icon"]', (s) => s.value);
await page.click('[data-k=apply-settings]'); await page.waitForTimeout(400);
const kept = await cur(), k1 = await first();
check('1 · the page settings show the page\'s own icon; applying them unchanged keeps it in the menu', r && shown === 'bi:house-door-fill' && kept === 'bi:house-door-fill' && k1 && /bi-house-door-fill/.test(k1.cls), JSON.stringify({ r, shown, kept, k1 }));
await openS();
const pick = await page.$eval('dialog[open] select[aria-label="Page icon"]', (s) => [...s.options].map((o) => o.value).find((v) => v && !v.startsWith('bi:')));
await page.selectOption('dialog[open] select[aria-label="Page icon"]', pick); await page.click('[data-k=apply-settings]'); await page.waitForTimeout(500);
const k2 = await first(), ic = await cur();
check('2 · an icon picked from the list shows in the menu at the menu\'s icon size', ic === pick && k2 && k2.tag === 'svg' && k2.w >= 14 && k2.w <= 28 && k2.h >= 14 && k2.h <= 28, JSON.stringify({ pick, ic, k2 }));
await page.evaluate(() => window.editor.setEditing(false)); await page.waitForTimeout(500);
const k3 = await first();
check('3 · the same in the finished dashboard (view mode)', k3 && k3.tag === 'svg' && k3.w >= 14 && k3.w <= 28, JSON.stringify(k3));
await page.evaluate(() => window.editor.setEditing(true)); await page.waitForTimeout(300);
await page.click('[data-k=pages]').catch(() => {}); await page.waitForTimeout(300);
await page.click('[data-k=pages-add]'); await page.waitForTimeout(600);
await page.keyboard.press('Escape'); await page.waitForTimeout(300);
const items = await page.evaluate(() => [...document.querySelectorAll('.isb .mnav__b')].map((b) => { const r = b.getBoundingClientRect(), i = b.querySelector('.mnav__icon > *'), ir = i && i.getBoundingClientRect(); return { t: b.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height), iw: ir ? Math.round(ir.width) : 0 }; }));
check('4 · after adding a page every menu item keeps the menu size (icons 14–28 px, items under 80 px)', items.length >= 8 && items.every((x) => x.iw >= 14 && x.iw <= 28 && x.h < 80 && x.w < 80), JSON.stringify(items));
check('no page errors', errors.length === 0, errors.join(' | '));
await T.close?.(); process.exit(0);
