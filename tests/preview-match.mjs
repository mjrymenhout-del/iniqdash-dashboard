/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// The editor's DESKTOP PREVIEW matches the dashboard as it opens in this browser window, through the real editor:
//   1  "Desktop · fit the editor" is as tall as the window (the dashboard's real height here), scaled to fit the stage
//   2  full-screen preview: the dashboard starts at the top of the screen (it was centred, which read as pushed down);
//      the Exit control floats over it and takes no room
import { readFileSync } from 'node:fs';
import { start, check } from './lib/harness.mjs';
const T = await start([], { server: false });
const page = await T.page({ width: 1500, height: 950 }); await page.waitForTimeout(1500);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.evaluate((m) => window.editor.setModel(m), JSON.parse(readFileSync('assets/demo/iniq.json', 'utf8'))); await page.waitForTimeout(1200);
const geo = () => page.evaluate(() => { const f = document.querySelector('.ed-frame'), b = f.getBoundingClientRect(), x = document.querySelector('.ed-fs-exit');
  return { h: parseFloat(f.style.height), top: Math.round(b.top), win: innerHeight, exit: x && x.isConnected ? getComputedStyle(x).position : null }; });
const g1 = await geo();
check('1 · the desktop preview is as tall as this browser window (the dashboard\'s real height here)', g1.h === g1.win, JSON.stringify(g1));
await page.click('[data-k=pv-fs]'); await page.click('[data-k=fs-preview]'); await page.waitForTimeout(900);
const g2 = await geo();
check('2 · full-screen preview: the dashboard starts at the top; Exit floats over it', g2.top === 0 && g2.exit === 'fixed', JSON.stringify(g2));
await page.click('[data-k=fs-exit]'); await page.waitForTimeout(600);
check('no page errors', errors.length === 0, errors.join(' | '));
await T.close?.(); process.exit(0);
