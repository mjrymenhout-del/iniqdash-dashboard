/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// SIMPLICITY — the VISUAL CHECKPOINT screenshots (docs/screenshots/simplicity/), from the running application with the simulated home:
// the Rooms page (image-led room cards, the washing machine, the floor lamp, the house-centred Energy Flow) in the dark and the light
// theme, and the Dining room's popup → Heating (the pellet stove switched to Heat and its target raised with its own controls).
//   node tools/simplicity-checkpoint-shots.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { live, liveBrowser } from '../tests/lib/live.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'docs', 'screenshots', 'simplicity');
fs.mkdirSync(OUT, { recursive: true });
const THEMES = createRequire(import.meta.url)(path.join(ROOT, 'components/theme/theme.js')).BUILTINS;
const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/demo/simplicity-showcase.json'), 'utf8'));
const L = await live({ configureHa: false }); const c = L.client(); await c.login();
const B = await liveBrowser(L, { viewport: { width: 1440, height: 1060 } });
const made = [];
try {
  for (const [tone, themeId] of [['dark', 'simplicity-night'], ['light', 'simplicity-day']]) {
    const m = structuredClone(base); m.app.theme = structuredClone(THEMES.find((t) => t.id === themeId));
    const r = await (await c.post('/api/dashboards.php', { action: 'create', name: `Simplicity checkpoint ${tone}`, dashboard: m })).json();
    if (!r.ok) throw new Error(JSON.stringify(r));
    const p = B.page; const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`${L.base}/?d=${r.entry.id}`);
    await p.waitForFunction(() => window.editor && window.editor.viewing() && window.IniqHA.simulated(), null, { timeout: 25000 });
    await p.evaluate(() => window.editor.go('rooms')); await p.waitForTimeout(3000);
    if (await p.evaluate(() => document.querySelector('[data-theme-tone]')?.dataset.themeTone) !== tone) throw new Error(`theme on screen is not ${tone}`);
    await p.screenshot({ path: path.join(OUT, `simplicity-checkpoint-rooms-${tone}.png`) }); made.push(`rooms-${tone}`);
    // the Dining room → its popup → Heating; the stove to Heat and its target up, with the card's own controls (real service calls)
    await p.click('[data-grid-id="r-dining"] .iq-rt'); await p.waitForTimeout(1500);
    await p.locator('[role="tab"]', { hasText: 'Heating' }).first().click(); await p.waitForTimeout(1500);
    const heat = p.locator('.cw .iqc-seg__o[data-id="heat"]').first();
    if (await heat.getAttribute('aria-checked') !== 'true') { await heat.click(); await p.waitForTimeout(2500); }
    // the + button is busy while Home Assistant confirms each step: one step at a time
    for (let i = 0; i < 5; i++) {
      await p.waitForFunction(() => { const b = document.querySelector('.cw .cw__btn[data-k="plus"]'); return b && !b.disabled; }, null, { timeout: 15000 });
      await p.locator('.cw .cw__btn[data-k="plus"]').first().click(); await p.waitForTimeout(250);
    }
    await p.waitForTimeout(4000);
    await p.screenshot({ path: path.join(OUT, `simplicity-checkpoint-heating-${tone}.png`) }); made.push(`heating-${tone}`);
    if (errs.length) throw new Error(errs.join(' | '));
  }
  console.log(`checkpoint screenshots: ${made.join(', ')}`);
} finally { await B.close(); await L.close(); }
