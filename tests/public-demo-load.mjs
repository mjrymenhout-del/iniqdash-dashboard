/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE HOSTED PUBLIC DEMO under CONCURRENT visitors (test H) — PHP's built-in server with several workers on this machine, NOT the real
// hosting: the numbers show how the demo behaves and what one demo costs, they do not establish a shared host's capacity.
//   VISITORS=n (default 40) start at once from different addresses; each opens the app, loads its dashboard, Widget Studio library and
//   device states, switches a device, saves its dashboard and polls like an open page does. Then they expire and one cleanup removes all.
//   Measured: demo creation time, request time (p50 / p95 / max), errors, disk per demo, cleanup time, one browser visit's transfer size.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { live, ROOT } from './lib/live.mjs';
import { check, playwright } from './lib/harness.mjs';

const N = Number(process.env.VISITORS || 40);
const WORKERS = Number(process.env.WORKERS || 4);
process.env.PHP_CLI_SERVER_WORKERS = String(WORKERS);
const CFG = { initial_seconds: 75, max_sessions: 1000, create_per_ip: 1000 };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
const lat = [], create = [];
let errors = 0;
const timed = async (fn) => { const t = performance.now(); const r = await fn(); lat.push(performance.now() - t); if (r.status >= 400) errors++; return r; };

async function visitor(L, i) {
  const c = L.client({ headers: { 'X-Forwarded-For': `198.51.100.${(i % 250) + 1}` } });
  const t0 = performance.now();
  let url = '/', r, hops = 0;
  do { r = await c.send('GET', url); url = r.headers.get('location'); hops++; } while (url && hops < 6);
  const html = await r.text();
  create.push(performance.now() - t0);
  if (r.status !== 200) { errors++; return; }
  const csrf = /name="iniqdash-csrf" content="([^"]+)"/.exec(html)?.[1];
  const post = (u, b) => timed(() => c.send('POST', u, { headers: { 'Content-Type': 'application/json', Origin: L.base, 'X-CSRF-Token': csrf }, body: JSON.stringify(b) }));
  const list = await (await timed(() => c.send('GET', '/api/dashboards.php'))).json();
  const d = await (await timed(() => c.send('GET', `/api/dashboards.php?id=${list.settings.default}`))).json();
  await timed(() => c.send('GET', '/api/studio_widgets.php'));
  await timed(() => c.send('GET', '/api/ha_states.php?ids=light.demo_kitchen_main,light.demo_hall,climate.demo_living,sensor.demo_solar_power'));
  await post('/api/ha_call.php', { entity: 'light.demo_kitchen_main', action: 'toggle' });
  const m = d.dashboard; m.pages[0].items.pop();
  await post('/api/dashboards.php', { action: 'save', id: d.id, revision: d.revision, dashboard: m });
  for (let k = 0; k < 5; k++) {
    await timed(() => c.send('GET', `/api/dashboards.php?rev=${d.id}`));
    await timed(() => c.send('GET', '/api/ha_states.php?ids=light.demo_kitchen_main,climate.demo_living'));
  }
  await timed(() => c.send('GET', '/api/demo.php'));
}

let L;
try {
  L = await live({ publicDemo: CFG });
  const t0 = performance.now();
  await Promise.all(Array.from({ length: N }, (_, i) => visitor(L, i)));
  const wall = performance.now() - t0;
  const dirs = fs.readdirSync(path.join(L.priv, 'demo/visitors'));
  const bytes = dirs.map((v) => Number(execFileSync('du', ['-sb', path.join(L.priv, 'demo/visitors', v)], { encoding: 'utf8' }).split('\t')[0]));
  const perDemo = bytes.reduce((a, b) => a + b, 0) / Math.max(1, bytes.length);
  // one real browser visit: what a visitor downloads (the application's files are the same for everyone and cached afterwards)
  const br = await playwright().chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 }, extraHTTPHeaders: { 'X-Forwarded-Proto': 'https', 'X-Forwarded-For': '192.0.2.200' } });
  const pg = await ctx.newPage();
  const tb = performance.now();
  await pg.goto(`${L.base}/`); await pg.waitForFunction(() => window.editor && document.querySelector('[data-k=demo-pill]'), null, { timeout: 30000 });
  const browserMs = performance.now() - tb;
  await pg.waitForTimeout(3000);
  // the browser's own resource timings: every file's uncompressed size (the hosting's compression makes the real transfer smaller)
  const transfer = await pg.evaluate(() => [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')].reduce((a, e) => a + (e.decodedBodySize || 0), 0));
  await br.close();
  // expiry + one cleanup of everything
  await new Promise((r) => setTimeout(r, Math.max(0, CFG.initial_seconds * 1000 - (performance.now() - tb)) + 2000));   // after the LAST demo (the browser's) ended
  const cl = JSON.parse(execFileSync('php', [path.join(ROOT, 'server/demo-cleanup.php')], { encoding: 'utf8', env: { ...process.env, INIQDASH_PRIVATE: L.priv, INIQDASH_PUBLIC_DEMO: JSON.stringify({ ...CFG, enabled: true }) } }));
  const left = fs.readdirSync(path.join(L.priv, 'demo/visitors')).length;
  const report = {
    visitors: N, phpWorkers: WORKERS, wallSeconds: +(wall / 1000).toFixed(1), apiRequests: lat.length, errors,
    createMs: { p50: Math.round(pct(create, 0.5)), p95: Math.round(pct(create, 0.95)), max: Math.round(Math.max(...create)) },
    requestMs: { p50: Math.round(pct(lat, 0.5)), p95: Math.round(pct(lat, 0.95)), max: Math.round(Math.max(...lat)) },
    diskPerDemoKB: Math.round(perDemo / 1024), diskFor100DemosMB: +((perDemo * 100) / 1048576).toFixed(1),
    browserFirstVisit: { ms: Math.round(browserMs), uncompressedMB: +(transfer / 1048576).toFixed(2) },
    cleanup: { removed: cl.removed, ms: cl.ms, left },
  };
  console.log(JSON.stringify(report, null, 1));
  if (process.env.REPORT) fs.writeFileSync(process.env.REPORT, JSON.stringify(report, null, 1));
  check(`H · ${N} visitors at once: every demo created and every request answered (0 errors)`, errors === 0 && dirs.length === N + 0 && create.length === N, JSON.stringify({ errors, dirs: dirs.length }));
  check('H · one cleanup run removes every ended demo', cl.removed >= N + 1 && left === 0, JSON.stringify(cl));
} catch (e) {
  check('public demo load test ran', false, e.stack || e.message);
} finally {
  if (L) await L.close();
}
console.log('finished');
