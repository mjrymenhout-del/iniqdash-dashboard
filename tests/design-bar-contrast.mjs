/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// The bar above a SIDEBAR being designed ("Back to …", "Sidebar settings") is readable in both editor appearances: every button's text
// has a contrast of at least 4.5 : 1 against the button (it was white on a light button in the light appearance).
import { readFileSync } from 'node:fs';
import { start, check } from './lib/harness.mjs';
const T = await start([], { server: false });
const page = await T.page({ width: 1500, height: 950 }); await page.waitForTimeout(1500);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.evaluate((m) => window.editor.setModel(m), JSON.parse(readFileSync('assets/demo/iniq.json', 'utf8'))); await page.waitForTimeout(1200);
const contrast = () => page.evaluate(() => {
  const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c[3] ?? 1) > 0.5) return c; } return [0, 0, 0]; };
  return [...document.querySelectorAll('.ed-designbar .ed-btn')].map((b) => { const a = L(rgb(getComputedStyle(b).color)), c = L(bgOf(b)); return { t: b.textContent.trim(), ratio: +((Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05)).toFixed(2) }; });
});
for (const ui of ['light', 'dark']) {
  await page.evaluate((u) => { localStorage.setItem('iq.editor.ui', u); document.documentElement.dataset.ui = u; }, ui);
  await page.evaluate(() => window.editor.setEditing(true)); await page.waitForTimeout(300);
  await page.click('.isb .mg__item'); await page.waitForSelector('.ed-designbar:not([hidden]) [data-k=sb-design-settings]'); await page.waitForTimeout(300);
  const c = await contrast();
  check(`${ui} appearance: "Back to …" and "Sidebar settings" are readable (contrast ≥ 4.5)`, c.length >= 2 && c.every((x) => x.ratio >= 4.5), JSON.stringify(c));
  await page.click('[data-k=back-to-page]'); await page.waitForTimeout(300); await page.evaluate(() => window.editor.setEditing(false)); await page.waitForTimeout(200);
}
check('no page errors', errors.length === 0, errors.join(' | '));
await T.close?.(); process.exit(0);
