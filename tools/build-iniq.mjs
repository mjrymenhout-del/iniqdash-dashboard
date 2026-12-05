#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   The INIQDASH DEMO (assets/demo/iniq.json): the dashboard generator's IniqDash design (components/editor/generate-iniq.js) run on the
   SIMULATED HOME's house (server/ha/SimHome.php, read the way the generator reads Home Assistant: tools/sim-discover.php), marked
   simulated — so the demo and a generated dashboard are the same pages, the same cards, the same code.
   Run: node tools/build-iniq.mjs
   ========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'assets', 'demo', 'iniq.json');
const discovered = JSON.parse(execFileSync('php', [path.join(ROOT, 'tools', 'sim-discover.php')], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }));
// the generator's own code, in a sandbox standing in for the browser's window
const win = {};
win.window = win;
const ctx = vm.createContext(win);
for (const f of ['generate-demo.js', 'generate-iniq.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'components', 'editor', f), 'utf8'), ctx, { filename: f });
// the house of the simulated home (its other rooms belong to the older demo); its people and calendars
const AREAS = ['dining_room', 'living_room', 'kitchen', 'bathroom', 'bedroom', 'kids_room', 'study', 'garden', 'terrace', 'cellar', 'roof', 'outside'];
const { dashboard: d, summary } = win.IniqGenerateIniq.build(discovered, null, {
  areas: AREAS, ignore: /\.demo_/, people: ['person.alex', 'person.kim', 'person.robin', 'person.sam'], calendars: ['calendar.waste_collection', 'calendar.family'], owner: 'Alex' });
const dash = JSON.parse(JSON.stringify(d));   // out of the sandbox
dash.app.simulated = true;

// ---- THE SHOWCASE: the appliance designs of Widget Studio (studio-designs/*), each a placed copy driven live by a simulated appliance (its
// own 12-minute cycle: server/ha/SimHome.php). The designs travel with the demo as its BUNDLE (assets/demo/iniq.widgets.json): adding the demo
// installs them into a "Appliance showcase" collection of Widget Studio and points the copies at them (the keys below are replaced).
const SHOW = ['washing-machine', 'robot-vacuum', 'ceiling-fan', 'tumble-dryer', 'air-fryer', 'dishwasher', 'coffee-machine'];
const keyOf = (i) => `w5c0a0000000000${String(i + 1).padStart(2, '0')}`;
const bundle = { collection: 'Appliance showcase', widgets: SHOW.map((k, i) => ({ key: keyOf(i), definition: JSON.parse(fs.readFileSync(path.join(ROOT, 'studio-designs', k, 'design.json'), 'utf8')) })) };
const L = (d, t, m) => ({ desktop: { x: d[0], y: d[1], w: d[2], h: d[3] }, tablet: { x: t[0], y: t[1], w: t[2], h: t[3] }, mobile: { w: m[0], h: m[1] } });
const cards = SHOW.map((k, i) => {
  const def = bundle.widgets[i].definition;
  return { id: `showcase-${k}`, type: 'studio', column: { id: 'sc', card: true }, layout: L([1 + (i % 4) * 6, 7 + Math.floor(i / 4) * 34, 6, 34], [1 + (i % 2) * 8, 7 + Math.floor(i / 2) * 34, 8, 34], [4, 56]),
    config: { definition: keyOf(i), entities: Object.fromEntries(def.slots.filter((x) => x.preview).map((x) => [x.id, x.preview])) } };
});
const head = { id: 'showcase-head', type: 'text', column: { id: 'sc', h: 57, mb: 6 }, layout: L([1, 1, 24, 6], [1, 1, 16, 6], [4, 6]),
  config: { variant: 'heading', primary: 'Appliance showcase', secondary: 'Widget Studio animations, driven live by each appliance', badge: 'live', align: 'left', surface: false, design: 'iniq' } };
const CARDS = cards.map((x) => ({ id: x.id, h: 'card' }));
const CARD = { min: 240, gap: 16, ratio: 0.72 };
dash.pages.push({ id: 'showcase', name: 'Showcase', icon: 'bi:stars', nav: true, header: false, items: [head, ...cards],
  columns: { pad: [21, 12, 21, 0], list: [{ id: 'sc', share: 1, pad: [22, 24, 22, 24], gap: 16, surface: 'panel', radius: [22, 22, 22, 22], scroll: true, cards: CARD }],
    tablet: { pad: [21, 25, 21, 0], gap: 16, bands: [{ cols: [{ surface: 'panel', radius: [22, 22, 22, 22], pad: [22, 24, 22, 24], gap: 16, cards: { ...CARD, min: 220 }, items: [{ id: 'showcase-head', h: 57, mb: 6 }, ...CARDS] }] }] },
    mobile: { pad: [12, 12, 96, 12], gap: 12, bands: [{ cols: [{ surface: 'panel', radius: [18, 18, 18, 18], pad: [18, 16, 18, 16], gap: 14, cards: { ...CARD, min: 260 }, items: [{ id: 'showcase-head', h: 57, mb: 6 }, ...CARDS] }] }] } } });
fs.writeFileSync(path.join(ROOT, 'assets', 'demo', 'iniq.widgets.json'), `${JSON.stringify(bundle, null, 1)}\n`);
fs.writeFileSync(OUT, `${JSON.stringify(dash, null, 1)}\n`);
console.log(`${path.relative(ROOT, OUT)}: ${summary.pages.map((p) => `${p.name} (${p.widgets})`).join(' · ')} · Showcase (${SHOW.length} appliances, bundled); ${summary.popups} room popups; ${summary.widgets} widgets`);
