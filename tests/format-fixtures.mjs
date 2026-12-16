/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// FROZEN FORMATS, Standalone end to end: the saved files of earlier releases (tests/fixtures/formats/, never edited) still load —
//   F1 every Studio widget file (iniqdash-studio-widgets v1) imports through Widget Studio's own import (IniqStudioLibrary.importFile)
//   F2 every design package (v2 ZIP) installs through the server
//   F3 every imported / installed widget is drawn on a dashboard (a Studio widget, no error, no empty card)
// The Home Assistant side of the same files: ha/tests/format_fixtures.py (server checks) and ha/tests/bench/popups.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const FIX = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'formats');
const files = (dir, re) => fs.readdirSync(path.join(FIX, dir)).filter((f) => re.test(f)).sort().map((f) => path.join(FIX, dir, f));
let L, B;
try {
  L = await live();
  const c = L.client(); await c.login();
  B = await liveBrowser(L, { viewport: { width: 1600, height: 1000 } }); const page = B.page;
  await page.waitForFunction(() => window.IniqStudioLibrary, null, { timeout: 20000 });

  // F1 the widget files, through the import Widget Studio uses
  const ids = [], f1 = [];
  for (const f of files('studio-widgets-v1', /\.json$/)) {
    const data = JSON.parse(fs.readFileSync(f, 'utf8'));
    const r = await page.evaluate(async (d) => window.IniqStudioLibrary.importFile(d), data);
    f1.push({ file: path.basename(f), want: data.widgets.length, imported: r.imported.length, failed: r.failed });
    ids.push(...r.imported.map((x) => x.id));
  }
  check('F1 every Studio widget file (v1) imports: every widget saved, none refused', f1.length >= 2 && f1.every((x) => x.imported === x.want && !x.failed.length), JSON.stringify(f1));

  // F2 the design packages, installed by the server
  const f2 = [];
  for (const f of files('design-package-v2', /\.zip$/)) {
    const fd = new FormData(); fd.append('action', 'install_package'); fd.append('package', new Blob([fs.readFileSync(f)], { type: 'application/zip' }), path.basename(f));
    const r = await (await c.send('POST', '/api/studio_widgets.php', { headers: { Origin: L.base, 'X-CSRF-Token': c.csrf }, body: fd })).json();
    f2.push({ file: path.basename(f), ok: !!r.ok, error: r.error || r.detail || null, widgets: (r.widgets || []).length });
    ids.push(...(r.widgets || []).map((w) => w.id));
  }
  check('F2 every design package (v2 ZIP) installs', f2.length >= 2 && f2.every((x) => x.ok && x.widgets > 0), JSON.stringify(f2));

  // F3 every widget drawn on a dashboard, with its slots' preview entities
  const lib = await (await c.send('GET', '/api/studio_widgets.php')).json();
  const byId = new Map((lib.widgets || []).map((w) => [w.id, w.definition]));
  const items = ids.filter((id) => byId.has(id)).map((id, i) => ({ id: `f${i}`, type: 'studio', parent: null,
    config: { definition: id, entities: Object.fromEntries((byId.get(id).slots || []).filter((s) => s.preview).map((s) => [s.id, s.preview])) },
    layout: { desktop: { x: 1 + (i % 4) * 3, y: 1 + Math.floor(i / 4) * 10, w: 3, h: 10 } } }));
  const dash = { version: 3, app: { id: 'formats', startPage: 'p', navigation: {} }, pages: [{ id: 'p', name: 'Formats', nav: true, items }] };
  const cr = await (await c.post('/api/dashboards.php', { action: 'create', name: 'Format fixtures', dashboard: dash })).json();
  await page.goto(`${L.base}/?d=${cr.entry && cr.entry.id}`);
  await page.waitForFunction(() => window.editor && window.editor.viewing(), null, { timeout: 25000 }); await page.waitForTimeout(3000);
  const drawn = await page.evaluate((n) => Array.from({ length: n }, (_, i) => {
    const el = document.querySelector(`[data-grid-id="f${i}"]`), w = el && el.querySelector('.stw');
    return w && w.querySelectorAll('.stw__c').length > 0 && !el.querySelector('.ed-error, .stw--error') ? null : `f${i}`;
  }).filter(Boolean), items.length);
  check(`F3 every imported / installed widget (${items.length}) is drawn on a dashboard`, cr.ok && items.length === ids.length && items.length >= 38 && !drawn.length, JSON.stringify({ missing: drawn.slice(0, 8), items: items.length, ids: ids.length }));
  check('F no page errors', B.errors.length === 0, JSON.stringify(B.errors.slice(0, 3)));
} catch (e) {
  check(`format fixtures test ran ${e.message}`, false);
} finally {
  if (B) await B.close();
  if (L) await L.close();
}
