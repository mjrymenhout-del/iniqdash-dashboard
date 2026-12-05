/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// SIMPLICITY — SIZES AND STATES of every standard widget type: each type is drawn at a small, a recommended, a large and a narrow (phone)
// box, linked (simulated home) and UNAVAILABLE (an entity that does not exist), once in the standard design and once in Simplicity.
// Simplicity is paint and type only, so it must never add an overflow (an element leaving its widget's box) the standard design does
// not have, and never throw. The result (types × sizes × states) is written to SIMPLICITY_SIZES=<file> when given (the coverage matrix).
import fs from 'node:fs';
import path from 'node:path';
import { live, liveBrowser, ROOT } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const SHOW = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/demo/simplicity-showcase.json'), 'utf8'));
let L, B;
try {
  L = await live({ configureHa: false }); const c = L.client(); await c.login();
  const r = await (await c.post('/api/dashboards.php', { action: 'create', name: 'Simplicity', dashboard: SHOW })).json();
  B = await liveBrowser(L, { viewport: { width: 1440, height: 900 } }); const p = B.page;
  await p.goto(`${L.base}/?d=${r.entry.id}`);
  await p.waitForFunction(() => window.editor && window.editor.viewing() && window.IniqHA.simulated(), null, { timeout: 25000 });
  await p.waitForTimeout(1500);
  // the configs of the showcase's coverage page (real entities of the simulated home), one per type
  const configs = {};
  SHOW.pages.forEach((pg) => pg.items.forEach((it) => { if (!configs[it.type]) { const cfg = structuredClone(it.config); delete cfg.design; configs[it.type] = cfg; } }));
  const res = await p.evaluate(async (configs) => {
    const R = window.MaisonRegistry, SIZES = { small: [190, 150], normal: [330, 300], large: [560, 460], phone: [350, 420] };
    const stage = document.createElement('div'); stage.style.cssText = 'position:absolute;left:0;top:0;z-index:99;';
    document.querySelector('.ed-frame').append(stage);              // inside the themed dashboard surface
    const out = {};
    const types = Object.entries(R.TYPES).filter(([, T]) => !T.custom && !T.hidden && T.common && T.common.surface !== false).map(([k]) => k);
    for (const k of types) {
      out[k] = {};
      const base = configs[k] || {};
      const entityField = (R.schemaOf(k).fields || []).find((f) => f.type === 'entity' && f.key === 'entity');
      const states = { live: base, unavailable: entityField ? { ...base, entity: `${(entityField.domains || ['sensor'])[0]}.does_not_exist` } : null };
      for (const [st, cfg] of Object.entries(states)) {
        if (!cfg) continue;
        for (const [sz, [w, h]] of Object.entries(SIZES)) {
          const row = {};
          // a warm-up copy first: data a widget loads once (calendar events, history) is there for both measured copies alike
          if (sz === 'small') { const wb = document.createElement('div'); wb.style.cssText = `position:absolute;width:${w}px;height:${h}px;`; stage.replaceChildren(wb); try { wb.append(R.build(k, cfg)); } catch (e) { /* measured below */ } await new Promise((res) => setTimeout(res, 700)); }
          for (const d of ['standard', 'simplicity']) {
            const box = document.createElement('div'); box.className = 'mg__item'; box.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px;display:grid;`;
            stage.replaceChildren(box);
            let err = null;
            try { const el = R.build(k, d === 'simplicity' ? { ...cfg, design: 'simplicity' } : cfg); box.append(el); } catch (e) { err = e.message; }
            await new Promise((res) => setTimeout(res, 450));
            const b = box.getBoundingClientRect(); let over = 0;
            box.querySelectorAll('*').forEach((n) => { const q = n.getBoundingClientRect(); if (q.width > 1 && q.height > 1 && getComputedStyle(n).visibility !== 'hidden' && (q.right > b.right + 2 || q.bottom > b.bottom + 2 || q.left < b.left - 2 || q.top < b.top - 2)) over++; });
            row[d] = err ? `ERR ${err}` : over;
          }
          out[k][`${st}/${sz}`] = row;
        }
      }
    }
    stage.remove();
    return out;
  }, configs);
  if (process.env.SIMPLICITY_SIZES) fs.writeFileSync(process.env.SIMPLICITY_SIZES, JSON.stringify(res, null, 1));
  const types = Object.keys(res), errs = [], worse = [];
  types.forEach((k) => Object.entries(res[k]).forEach(([cell, v]) => {
    if (typeof v.simplicity === 'string') errs.push(`${k} ${cell}: ${v.simplicity}`);
    else if (typeof v.standard === 'number' && v.simplicity > v.standard) worse.push(`${k} ${cell}: ${v.standard} → ${v.simplicity}`);
  }));
  const cells = types.reduce((n, k) => n + Object.keys(res[k]).length, 0);
  check(`every standard widget type (${types.length}) is drawn in Simplicity at 4 sizes, linked and unavailable (${cells} cases) without an error`, types.length >= 44 && !errs.length, errs.slice(0, 5).join(' | '));
  check('Simplicity never adds an overflow the standard design does not have (paint and type only — the sizes stay the widget\'s own)', !worse.length, worse.slice(0, 8).join(' | '));
  check('no page errors', B.errors.length === 0, B.errors.slice(0, 3).join(' | '));
} catch (e) {
  check('simplicity sizes test ran', false, e.stack);
} finally {
  if (B) await B.close();
  if (L) await L.close();
}
