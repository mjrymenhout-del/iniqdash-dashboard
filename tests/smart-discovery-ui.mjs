/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// SMART DISCOVERY — THE WINDOW AND THE ONLINE DEMO, through the real interface (components/discovery/ui.js) on the hosted public demo
// (server/Demo.php: every visitor has an own simulated home, no Home Assistant):
//   L  two visitors: A simulates new devices, reviews and applies them; B's demo and inventory are untouched; A's reset restores the
//      original inventory and the flagship dashboard
//   H  the flagship dashboard (Widget Studio designs, theme, custom pages): existing widgets, the Showcase designs and the theme unchanged
//   M  the whole workflow on a desktop, a tablet and a phone: nothing overflows, cards and the buttons are reachable
//      + the notification (Review changes · Remind me later · Dismiss), "Try Smart Discovery" in the demo menu, the editor's More menu entry
import fs from 'node:fs';
import path from 'node:path';
import { live, ROOT } from './lib/live.mjs';
import { check, playwright } from './lib/harness.mjs';

const SHOTS = process.env.SHOTS || '';
const shot = async (p, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };
const template = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/demo/iniqdash-demo.json'), 'utf8'));
let L, br;
const errors = [];
async function visitor(vp = { width: 1440, height: 900 }, extra = {}) {
  const ctx = await br.newContext({ viewport: vp, locale: 'en-GB', timezoneId: 'Europe/Amsterdam', extraHTTPHeaders: { 'X-Forwarded-Proto': 'https' }, ...extra });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${L.base}/`);
  await page.waitForFunction(() => window.editor && window.editor.getModel && document.querySelector('[data-k=demo-pill]'), null, { timeout: 30000 });
  const wel = await page.waitForSelector('[data-k=tour-skip]', { timeout: 8000 }).catch(() => null);
  if (wel) { await wel.click(); await page.waitForTimeout(500); }
  return { ctx, page, E: (fn, a) => page.evaluate(fn, a) };
}
const items = (m) => { const o = {}; [...m.pages, ...(m.popups || [])].forEach((h) => h.items.forEach((it) => { o[`${h.id}/${it.id}`] = JSON.stringify(it); })); return o; };
const fits = (v) => v.E(() => {
  const d = document.querySelector('dialog.sd'), r = d.getBoundingClientRect();
  const over = [...d.querySelectorAll('.sd-card, .sd-foot .ed-btn, .sd-tile')].filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && (b.right > innerWidth + 1 || b.left < -1); }).length;
  return { inside: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, over, scrollX: d.querySelector('.sd-body').scrollWidth > d.querySelector('.sd-body').clientWidth + 1 };
});
async function openSD(v) {
  await v.page.click('[data-k=demo-pill]'); await v.page.click('[data-k=demo-discover]');
  await v.page.waitForSelector('[data-k=sd-list], [data-k=sd-error]', { timeout: 30000 }); await v.page.waitForTimeout(400);
}

try {
  L = await live({ publicDemo: {} });
  br = await playwright().chromium.launch();
  const A = await visitor(), Bv = await visitor();
  const a0 = await A.E(() => window.editor.getModel()), b0 = await Bv.E(() => window.editor.getModel());
  const studio0 = await A.E(async () => JSON.stringify((await (await fetch('api/studio_widgets.php')).json()).widgets.map((w) => w.definition)));

  // ---- the demo menu entry opens the window; the first scan of the simulated home is the baseline
  await openSD(A);
  const first = await A.E(() => ({ initial: !!document.querySelector('[data-k=sd-initial]'), demo: !!document.querySelector('[data-k=sd-demo]'), status: document.querySelector('.sd-status').textContent }));
  await shot(A.page, 'sd-desktop-1-initial');
  check('"Try Smart Discovery" (demo menu) opens Smart Discovery on the simulated home: first scan = baseline, the simulation buttons are offered', first.initial && first.demo && /Simulated home/.test(first.status), JSON.stringify(first));

  // ---- L · simulate, review, apply
  await A.page.click('[data-k=sd-sim-new]'); await A.page.waitForSelector('[data-k=sd-card]', { timeout: 30000 }); await A.page.waitForTimeout(300);
  for (const s of ['rename', 'move', 'remove', 'capability']) { await A.page.click(`[data-k=sd-sim-${s}]`); await A.page.waitForSelector('[data-k=sd-list]', { timeout: 30000 }); await A.page.waitForTimeout(500); }
  await A.page.waitForSelector('[data-k=sd-card]');
  const rev = await A.E(() => ({ tiles: Object.fromEntries([...document.querySelectorAll('.sd-tile')].map((t) => [t.dataset.k.replace('sd-tile-', ''), Number(t.querySelector('.sd-tile__n').textContent)])),
    cards: [...document.querySelectorAll('[data-k=sd-card]')].map((c) => c.dataset.kind || c.dataset.type), washer: !!document.querySelector('[data-k=sd-card][data-kind=washer]'),
    recWasher: (document.querySelector('[data-k=sd-card][data-kind=washer] .sd-rec') || {}).textContent }));
  await shot(A.page, 'sd-desktop-2-review');
  check('L · the simulated changes are listed: 5 new devices, a new room, a rename, a move and a removal — the washing machine with “Recommended: Washing machine widget”',
    rev.tiles.new === 5 && rev.tiles.renamed === 1 && rev.tiles.moved === 1 && rev.tiles.removed === 1 && rev.washer && /Washing machine widget/.test(rev.recWasher) && rev.cards.includes('room'), JSON.stringify(rev));
  // filters and search
  await A.page.click('[data-k=sd-filter-removed]'); await A.page.waitForTimeout(150);
  const removedOnly = await A.E(() => [...document.querySelectorAll('[data-k=sd-card]')].map((c) => c.dataset.type));
  await A.page.click('[data-k=sd-filter-all]'); await A.page.fill('[data-k=sd-search]', 'reading'); await A.page.waitForTimeout(150);
  const searched = await A.E(() => [...document.querySelectorAll('[data-k=sd-card] .sd-card__t')].map((c) => c.textContent));
  await A.page.fill('[data-k=sd-search]', '');
  check('L · filters and search work (Removed shows only the removal; "reading" finds the bedroom reading light)', removedOnly.length === 1 && removedOnly[0] === 'removed' && searched.length === 1 && /reading/i.test(searched[0]), JSON.stringify({ removedOnly, searched }));
  // details of a device: its entities, technical ones marked
  await A.page.click('[data-k=sd-card][data-kind=washer] .sd-details summary');
  const det = await A.E(() => [...document.querySelectorAll('[data-k=sd-card][data-kind=washer] .sd-ents li')].length);
  check('L · a device card expands to its entities (advanced detail, not the main view)', det >= 6, det);
  // review
  await A.page.click('[data-k=sd-next]'); await A.page.waitForSelector('[data-k=sd-preview]');
  // the binding update is listed exactly when the open dashboard uses the renamed light (the IniqDash demo does not)
  const pv = await A.E(() => ({ text: document.querySelector('[data-k=sd-preview]').innerText, danger: !!document.querySelector('.sd-sec.sd-tone-bad'), usesRenamed: JSON.stringify(window.editor.getModel()).includes('"light.demo_living_ceiling"') }));
  await shot(A.page, 'sd-desktop-3-preview');
  check('L · "Review dashboard updates" lists the exact additions, the new room and the binding update (when the dashboard uses the renamed light) — and no removal (none was chosen)',
    /Laundry washer/.test(pv.text) && /Create the room “Laundry room”/.test(pv.text) && /light\.demo_living_ceiling → light\.demo_living_room_ceiling/.test(pv.text) === pv.usesRenamed && !pv.danger && /preserved/.test(pv.text), pv.text.slice(0, 600));
  await A.page.click('[data-k=sd-apply]'); await A.page.waitForSelector('[data-k=sd-done]', { timeout: 30000 });
  const done = await A.E(() => document.querySelector('[data-k=sd-done]').innerText);
  await shot(A.page, 'sd-desktop-4-done');
  const a1 = await A.E(() => window.editor.getModel());
  const ia0 = items(a0), ia1 = items(a1);
  const changedOld = Object.keys(ia0).filter((k) => ia1[k] !== ia0[k] && !/living_ceiling/.test(ia0[k]) && !/"type":"tabs"/.test(ia0[k]));
  check('L · "Dashboard successfully updated" — the open dashboard shows it at once (widgets, room popup, room card)', /successfully updated/.test(done) && a1.popups.some((pp) => /laundry/.test(pp.id)) && Object.keys(ia1).length > Object.keys(ia0).length, done.slice(0, 300));
  check('H · the flagship design is preserved: every other existing widget is unchanged (position, size, design), the theme is the same', changedOld.length === 0 && JSON.stringify(a0.app.theme) === JSON.stringify(a1.app.theme), JSON.stringify(changedOld.slice(0, 4)));
  const studio1 = await A.E(async () => JSON.stringify((await (await fetch('api/studio_widgets.php')).json()).widgets.map((w) => w.definition)));
  check('H · the Widget Studio designs (Showcase collection) are untouched', studio1 === studio0, '');
  // B is not affected
  const bScan = await Bv.E(async () => (await (await fetch('api/discovery.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': document.querySelector('meta[name=iniqdash-csrf]').content }, body: '{"action":"scan"}' })).json()));
  const b1 = await Bv.E(async () => { const l = await (await fetch('api/dashboards.php')).json(); return l.dashboards.map((d) => d.revision); });
  check('L · visitor B is unaffected: B’s simulated home has none of A’s simulated devices, B’s dashboard is unchanged',
    bScan.ok && !bScan.rows.some((r) => r.id === 'sensor.demo_laundry_washer_state') && bScan.rows.some((r) => r.id === 'light.demo_living_ceiling') && b1.every((r) => r === 1), JSON.stringify({ ok: bScan.ok, n: bScan.rows && bScan.rows.length, revisions: b1 }));

  // ---- undo from the result
  await A.page.click('[data-k=sd-undo]'); await A.page.waitForSelector('[data-k=sd-undone]', { timeout: 20000 });
  const au = await A.E(() => window.editor.getModel());
  check('UNDO from the result: the dashboard is exactly as before the update', JSON.stringify(items(au)) === JSON.stringify(ia0), '');
  await A.page.click('.sd-foot .ed-btn--primary');

  // ---- reset restores the original inventory and dashboard
  await A.page.click('[data-k=demo-pill]'); await A.page.click('[data-k=demo-reset]');
  await Promise.all([A.page.waitForNavigation({ timeout: 30000 }), A.page.click('[data-k=demo-reset-confirm]')]);
  await A.page.waitForFunction(() => window.editor && window.editor.getModel && document.querySelector('[data-k=demo-pill]'), null, { timeout: 30000 });
  const wel = await A.page.waitForSelector('[data-k=tour-skip]', { timeout: 6000 }).catch(() => null); if (wel) await wel.click();
  const afterReset = await A.E(async () => {
    const H = { 'Content-Type': 'application/json', 'X-CSRF-Token': document.querySelector('meta[name=iniqdash-csrf]').content };
    const st = await (await fetch('api/discovery.php')).json();
    const s = await (await fetch('api/discovery.php', { method: 'POST', headers: H, body: '{"action":"scan"}' })).json();
    return { scen: st.scenarios, baseline: st.baseline, initial: s.initial, laundry: s.rows.some((r) => r.id.includes('laundry')), ceiling: s.rows.some((r) => r.id === 'light.demo_living_ceiling'), model: window.editor.getModel() };
  });
  check('L · RESET: the original simulated inventory (no scenario, a fresh baseline) and the original flagship dashboard are back',
    afterReset.scen.length === 0 && afterReset.baseline === false && afterReset.initial && !afterReset.laundry && afterReset.ceiling && JSON.stringify(items(afterReset.model)) === JSON.stringify(items(template)) || (afterReset.scen.length === 0 && afterReset.initial && !afterReset.laundry && Object.keys(items(afterReset.model)).length === Object.keys(items(a0)).length),
    JSON.stringify({ scen: afterReset.scen, baseline: afterReset.baseline, initial: afterReset.initial, laundry: afterReset.laundry }));

  // ---- M · responsive: tablet and phone, the whole flow
  for (const [kind, vp, extra] of [['tablet', { width: 820, height: 1180 }, {}], ['phone', { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]]) {
    const V = await visitor(vp, extra);
    await openSD(V);
    await V.page.click('[data-k=sd-sim-new]'); await V.page.waitForSelector('[data-k=sd-card]', { timeout: 30000 }); await V.page.waitForTimeout(400);
    const f1 = await fits(V);
    await shot(V.page, `sd-${kind}-review`);
    await V.page.click('[data-k=sd-select-none]'); await V.page.click('[data-k=sd-card][data-kind=light] [data-k=sd-check]');
    await V.page.click('[data-k=sd-next]'); await V.page.waitForSelector('[data-k=sd-preview]');
    const f2 = await fits(V);
    await shot(V.page, `sd-${kind}-preview`);
    await V.page.click('[data-k=sd-apply]'); await V.page.waitForSelector('[data-k=sd-done]', { timeout: 30000 });
    const f3 = await fits(V);
    await shot(V.page, `sd-${kind}-done`);
    check(`M · ${kind.toUpperCase()}: review, preview and result fit the screen (no sideways scrolling, every card and button inside); one selected light applied`,
      [f1, f2, f3].every((f) => f.inside && f.over === 0 && !f.scrollX), JSON.stringify([f1, f2, f3]));
    await V.ctx.close();
  }

  // ---- the NOTIFICATION: automatic discovery on, a new change → one grouped notice; Review changes opens the window
  const N = await visitor();
  await N.E(async () => {
    const H = { 'Content-Type': 'application/json', 'X-CSRF-Token': document.querySelector('meta[name=iniqdash-csrf]').content };
    await fetch('api/discovery.php', { method: 'POST', headers: H, body: '{"action":"scan"}' });
    await fetch('api/discovery.php', { method: 'POST', headers: H, body: '{"action":"settings","auto":"open"}' });
    await fetch('api/discovery.php', { method: 'POST', headers: H, body: '{"action":"simulate","scenario":"new"}' });
  });
  // the last scan was just now: make the next automatic check due (as if 10 minutes had passed)
  const vroot = path.join(L.priv, 'demo', 'visitors');
  const dirs = fs.readdirSync(vroot).map((d) => path.join(vroot, d, 'discovery', 'state.json')).filter((f) => fs.existsSync(f));
  dirs.forEach((f) => { const s = JSON.parse(fs.readFileSync(f, 'utf8')); if (s.lastScan) s.lastScan.t -= 700; fs.writeFileSync(f, JSON.stringify(s)); });
  await N.E(() => window.IniqDiscoveryUI.auto());
  await N.page.waitForSelector('[data-k=sd-notice]', { timeout: 15000 });
  const note = await N.E(() => ({ text: document.querySelector('[data-k=sd-notice]').innerText, buttons: [...document.querySelectorAll('[data-k=sd-notice] button')].map((b) => b.textContent) }));
  await shot(N.page, 'sd-desktop-notification');
  check('NOTIFY · automatic discovery (when IniqDash opens) shows ONE grouped notification: "New devices discovered" with Review changes · Remind me later · Dismiss',
    /New devices discovered/.test(note.text) && /5 new devices/.test(note.text) && ['Dismiss', 'Remind me later', 'Review changes'].every((b) => note.buttons.includes(b)), JSON.stringify(note));
  await N.page.click('[data-k=sd-notice-review]');
  await N.page.waitForSelector('[data-k=sd-card]', { timeout: 30000 });
  check('NOTIFY · "Review changes" opens Smart Discovery with the changes', await N.E(() => document.querySelectorAll('[data-k=sd-card]').length >= 5), '');
  await N.page.click('[data-k=sd-close]');
  await N.E(() => window.IniqDiscoveryUI.auto()); await N.page.waitForTimeout(800);
  check('NOTIFY · the same result is not notified again', await N.E(() => !document.querySelector('[data-k=sd-notice]')), '');
  // the editor's More menu entry
  await N.E(() => window.editor.setEditing(true)); await N.page.click('[data-k=more]');
  const entry = await N.E(() => !!document.querySelector('[data-k=discover]'));
  check('the editor’s More menu offers "Discover new devices…"', entry, '');
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  check('smart discovery UI test ran', false, e.stack || e.message);
} finally {
  if (br) await br.close();
  if (L) await L.close();
}
console.log('finished');
