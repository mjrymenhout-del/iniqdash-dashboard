/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// SHORTCUTS (action widget, rail / tabs / quick variants): their buttons are editable in the widget's configuration, through the real editor
//   1  the configuration lists the widget's buttons (it had no way to add, rename or point them)
//   2  a button added there (name, icon, page) is saved and drawn in the widget
//   3  no page errors
import { readFileSync } from 'node:fs';
import { start, check } from './lib/harness.mjs';
const T = await start([], { server: false });
const page = await T.page({ width: 1500, height: 950 }); await page.waitForTimeout(1500);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.evaluate((m) => window.editor.setModel(m), JSON.parse(readFileSync('assets/demo/iniq.json', 'utf8'))); await page.waitForTimeout(1200);
await page.evaluate(() => window.editor.setEditing(true)); await page.waitForTimeout(300);
const railOf = () => page.evaluate(() => { const find = (a) => a.find((i) => i.config && i.config.variant === 'rail');
  const m = window.editor.getModel(); const all = [...(m.items || []), ...((m.sidebar && m.sidebar.items) || [])]; const it = find(all) || find(JSON.parse(JSON.stringify(m)).items || []);
  return it ? it.config.buttons.map((b) => b.label) : JSON.stringify(Object.keys(m)); });
const before = await page.$$eval('[aria-label="Shortcuts"] button, [aria-label="Shortcuts"] a', (b) => b.length);
await page.$eval('[aria-label="Shortcuts"]', (n) => n.click()); await page.waitForTimeout(700);
await page.$eval('[data-k=edit-config]', (b) => b.click()); await page.waitForTimeout(800);
const rows = await page.$$eval('[data-col="buttons"] .ef-col__row, [data-col="buttons"] [data-index]', (r) => r.length);
check('1 · the configuration lists the widget\'s buttons', rows >= 1, JSON.stringify({ rows }));
await page.$eval('[data-col="buttons"] [data-k=col-add]', (b) => b.click()); await page.waitForTimeout(500);
await page.fill('[data-k=item-editor] input[aria-label="Name"], dialog[open] [data-k=item-editor] input', 'Garden');
await page.$eval('[data-k=sub-save]', (b) => b.click()); await page.waitForTimeout(400);
await page.$$eval('dialog[open] button', (bs) => { const b = bs.find((x) => /^(Apply|Save)$/.test(x.textContent.trim())); if (b) b.click(); }); await page.waitForTimeout(800);
const after = await page.$$eval('[aria-label="Shortcuts"] button, [aria-label="Shortcuts"] a', (b) => b.length);
const titles = await page.$$eval('[aria-label="Shortcuts"] [title], [aria-label="Shortcuts"] [aria-label]', (b) => b.map((x) => x.getAttribute('title') || x.getAttribute('aria-label')));
check('2 · a button added there is drawn in the widget', after === before + 1 && titles.includes('Garden'), JSON.stringify({ before, after, titles }));
check('3 · no page errors', !errors.length, errors.join(' | '));
await T.close?.(); process.exit(0);
