/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// SIMPLICITY screenshots (docs/screenshots/simplicity/): the showcase (assets/demo/simplicity-showcase.json) on the real application with
// the simulated home — Home, Lights, Climate and Energy on a desktop, and Home on a phone — each under the dark built-in theme
// (Simplicity Night) and the light one (Simplicity Day). The theme is set on the dashboard (app.theme) and checked on screen
// (data-theme-tone) before every picture. "Light" is the THEME, not the Lights page.
//   node tools/simplicity-screenshots.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { live, liveBrowser } from '../tests/lib/live.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'docs', 'screenshots', 'simplicity');
fs.mkdirSync(OUT, { recursive: true });
const THEMES = createRequire(import.meta.url)(path.join(ROOT, 'components/theme/theme.js')).BUILTINS;
const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/demo/simplicity-showcase.json'), 'utf8'));
const SHOTS = [['home', 'desktop'], ['lights', 'desktop'], ['climate', 'desktop'], ['energy', 'desktop'], ['home', 'mobile']];
const SIZE = { desktop: [1440, 900], mobile: [390, 844] };

const L = await live({ configureHa: false }); const c = L.client(); await c.login();
const B = await liveBrowser(L, { viewport: { width: 1440, height: 900 } });
const made = [];
try {
  for (const [tone, themeId] of [['dark', 'simplicity-night'], ['light', 'simplicity-day']]) {
    const model = structuredClone(base); model.app.theme = structuredClone(THEMES.find((t) => t.id === themeId));
    const r = await (await c.post('/api/dashboards.php', { action: 'create', name: `Simplicity ${tone}`, dashboard: model })).json();
    if (!r.ok) throw new Error(JSON.stringify(r));
    for (const [pg, dev] of SHOTS) {
      const [w, h] = SIZE[dev];
      // a fresh context per size (a phone is a touch device with its own pixel ratio), signed in with the same session
      const ctx = await B.browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dev === 'mobile' ? 3 : 1, locale: 'en-GB', timezoneId: 'Europe/Amsterdam',
        extraHTTPHeaders: { 'X-Forwarded-Proto': 'https' }, ...(dev === 'mobile' ? { isMobile: true, hasTouch: true } : {}) });
      await ctx.addCookies(await B.ctx.cookies());
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
      await p.goto(`${L.base}/?d=${r.entry.id}`);
      await p.waitForFunction(() => window.editor && window.editor.viewing() && window.IniqHA.simulated(), null, { timeout: 25000 });
      await p.evaluate((x) => window.editor.go(x), pg); await p.waitForTimeout(3200);
      const seen = await p.evaluate(() => document.querySelector('[data-theme-tone]')?.dataset.themeTone);
      if (seen !== tone) throw new Error(`${pg} ${dev}: the theme on screen is "${seen}", not ${tone}`);
      if (dev === 'desktop') {   // the whole page: the window as tall as the page
        const H = await p.evaluate(() => document.querySelector('.ed-frame').scrollHeight);
        if (H > h + 4) { await p.setViewportSize({ width: w, height: Math.min(H, 3000) }); await p.waitForTimeout(1500); }
      }
      const file = `simplicity-${pg}-${tone}-${dev}.png`;
      await p.screenshot({ path: path.join(OUT, file) });
      made.push(file);
      if (errs.length) throw new Error(`${file}: page errors ${errs.slice(0, 2).join(' | ')}`);
      await ctx.close();
    }
  }
  console.log(`${made.length} screenshots in ${path.relative(ROOT, OUT)}: ${made.join(', ')}`);
} finally { await B.close(); await L.close(); }
