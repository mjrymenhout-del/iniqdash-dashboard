/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// SMART DISCOVERY — RECOMMENDATIONS, on the hosted demo's SIMULATED home (no real Home Assistant; server/ha/SimDiscovery.php):
//   R1  new devices get a fitting standard widget: the washing machine → the Washing machine widget, a light → Light, a temperature
//       sensor → a temperature / climate reading
//   R2  each card shows a PREVIEW of the proposed widget (its real renderer) and, per entity, the integration, device class, features
//   R3  more than one widget is offered where several fit (the Widget choice)
//   R4  CUSTOMIZE opens the standard widget settings on the proposed widget; what is applied is kept for the placement
//   R5  LATER hides the suggestion without accepting it (stored with an end time); the change stays pending
//   R6  IGNORE remembers the device with a fingerprint: it stays hidden while unchanged, and is suggested again when it changes materially
//   R7  nothing is placed without approval: the dashboard is unchanged by all of the above; no page errors
import { live } from './lib/live.mjs';
import { check, playwright } from './lib/harness.mjs';

let L, br;
try {
  L = await live({ publicDemo: {} });
  br = await playwright().chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 }, extraHTTPHeaders: { 'X-Forwarded-Proto': 'https' } });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const E = (fn, a) => page.evaluate(fn, a), wait = (ms = 300) => page.waitForTimeout(ms);
  await page.goto(`${L.base}/`); await page.waitForFunction(() => window.editor && document.querySelector('[data-k=demo-pill]'), null, { timeout: 30000 });
  const wel = await page.waitForSelector('[data-k=tour-skip]', { timeout: 8000 }).catch(() => null); if (wel) { await wel.click(); await wait(500); }
  const model0 = await E(() => JSON.stringify(window.editor.getModel().pages));
  const open = async () => { await page.click('[data-k=demo-pill]'); await page.click('[data-k=demo-discover]'); await page.waitForSelector('[data-k=sd-list], [data-k=sd-error]', { timeout: 30000 }); await wait(500); };
  const close = async () => { await page.keyboard.press('Escape'); await wait(400); };
  await open();
  await page.click('[data-k=sd-sim-new]'); await page.waitForSelector('[data-k=sd-card]', { timeout: 30000 }); await wait(900);
  const cards = () => E(() => [...document.querySelectorAll('[data-k=sd-card]')].map((c) => ({ device: c.dataset.device, kind: c.dataset.kind, name: c.querySelector('.sd-card__t')?.textContent,
    rec: c.querySelector('.sd-rec b')?.textContent || '', options: [...(c.querySelector('[data-k=sd-widget]')?.options || [])].map((o) => o.textContent),
    preview: !!c.querySelector('[data-k=sd-preview-widget] [data-widget], [data-k=sd-preview-widget] .sd-pv__w > *'), meta: [...c.querySelectorAll('[data-k=sd-ent-meta]')].map((m) => m.textContent) })));
  let cs = await cards();
  const find = (re) => cs.find((c) => re.test(c.name || ''));
  const washer = find(/washer/i), light = find(/laundry ceiling|reading light/i), temp = find(/climate sensor/i);
  check('R1 fitting widgets: washing machine → Washing machine widget, light → Light, temperature sensor → a temperature reading',
    washer && /washing machine/i.test(washer.rec) && light && /light/i.test(light.rec) && temp && /temperature|climate|sensor/i.test(temp.rec), JSON.stringify(cs.map((c) => [c.name, c.rec])));
  check('R2 every device card previews its proposed widget (real renderer) and lists integration and device class per entity',
    cs.filter((c) => c.kind).every((c) => c.preview) && cs.some((c) => c.meta.some((m) => /Integration: /.test(m))) && cs.some((c) => c.meta.some((m) => /Device class: /.test(m))), JSON.stringify(cs.map((c) => [c.name, c.preview, c.meta[0]])));
  check('R3 where several widgets fit, more than one is offered', cs.some((c) => c.options.length > 1), JSON.stringify(cs.map((c) => [c.name, c.options])));

  // ---- R4 customize the washing machine's widget
  await page.click(`[data-k=sd-card][data-device="${washer.device}"] [data-k=sd-customize]`);
  await page.waitForSelector('dialog.ed-dlg--cfg[open]', { timeout: 10000 }); await wait(500);
  const surface = await E(() => { const d = document.querySelector('dialog.ed-dlg--cfg[open]'); return getComputedStyle(d).backgroundColor; });
  check('R4a the Customize dialog has its own opaque surface (the discovery window never shows through)', !/rgba\(0, 0, 0, 0\)|transparent/.test(surface), surface);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/sd-customize.png` });
  const nameField = await page.$('dialog.ed-dlg--cfg[open] [data-key="name"] input');
  if (nameField) { await nameField.fill('Laundry machine'); await wait(200); }
  await page.click('dialog.ed-dlg--cfg[open] .ecfg-foot .ed-btn--primary'); await wait(600);
  const cust = await E((d) => document.querySelector(`[data-k=sd-card][data-device="${d}"] [data-k=sd-customize]`)?.textContent || '', washer.device);
  check('R4 Customize opens the standard widget settings on the proposed widget; the card says it is customized', !!nameField && /Customized/.test(cust), cust);

  // ---- R5 later
  const lightDev = light.device;
  await page.click(`[data-k=sd-card][data-device="${lightDev}"] [data-k=sd-later]`); await wait(900);
  const gone = await E((d) => !document.querySelector(`[data-k=sd-card][data-device="${d}"]`), lightDev);
  const st = await E(async () => (await (await fetch('api/discovery.php?action=state', { cache: 'no-store' })).json()));
  const later = (st.ignored || []).find((i) => i.key === lightDev);
  check('R5 Later hides it until a set time (stored with an end time and a fingerprint); its change is not accepted', gone && later && later.until && later.fp && Date.parse(later.until) > Date.now(), JSON.stringify(later));
  await close(); await open();
  const stillHidden = await E((d) => !document.querySelector(`[data-k=sd-card][data-device="${d}"]`), lightDev);
  const pending = await E(() => document.querySelectorAll('[data-k=sd-card]').length);
  check('…after reopening it is still hidden, the other suggestions are still pending', stillHidden && pending > 0, String(pending));

  // ---- R6 ignore (fingerprint): a device NOT on the dashboard, ignored through the card's menu
  await page.click('[data-k=sd-filter-unshown], [data-filter=unshown]').catch(() => {}); await wait(400);
  const target = await E(() => { const c = [...document.querySelectorAll('[data-k=sd-card]')].find((x) => x.querySelector('[data-k=sd-ignore] option[value=device]')); return c ? c.dataset.device : null; });
  await page.selectOption(`[data-k=sd-card][data-device="${target}"] [data-k=sd-ignore]`, 'device'); await wait(900);
  const ign = (await E(async () => (await (await fetch('api/discovery.php?action=state', { cache: 'no-store' })).json()))).ignored.find((i) => i.key === target);
  await close(); await open(); await page.click('[data-k=sd-filter-unshown], [data-filter=unshown]').catch(() => {}); await wait(400);
  const hiddenWhileSame = await E((d) => !document.querySelector(`[data-k=sd-card][data-device="${d}"]`), target);
  // a MATERIAL change: the stored fingerprint no longer matches what the device offers now (simulated by storing an older one)
  await E(async ({ t, name }) => { const csrf = document.querySelector('meta[name="iniqdash-csrf"]').content;
    await fetch('api/discovery.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ action: 'resolve', items: [{ decision: 'ignore', type: 'device', key: t, name, fp: 'olderfp1' }] }) }); }, { t: target, name: ign && ign.name });
  await close(); await open(); await page.click('[data-k=sd-filter-unshown], [data-filter=unshown]').catch(() => {}); await wait(400);
  const back = await E((d) => !!document.querySelector(`[data-k=sd-card][data-device="${d}"]`), target);
  check('R6 an ignored device keeps its fingerprint and stays hidden while unchanged; it is suggested again after a material change', !!target && ign && ign.fp && hiddenWhileSame && back, JSON.stringify({ target, ign, hiddenWhileSame, back }));
  await close();

  const model1 = await E(() => JSON.stringify(window.editor.getModel().pages));
  check('R7 nothing was placed without approval: the dashboard is unchanged', model0 === model1);
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  console.error(e); check('the test ran to the end', false, String(e));
} finally {
  if (br) await br.close(); if (L) await L.close();
}
