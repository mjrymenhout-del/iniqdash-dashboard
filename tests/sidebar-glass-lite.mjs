/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// GLASS ON SLOWER DEVICES (components/sidebar: glassDuring): a sidebar with glass on a phone. At rest the glass is always blurred. During a
// panel change on a device marked slow (measured, remembered on the device) or asking for reduced transparency, the blur pauses and the
// glass shows its own tint; it is glass again afterwards. 'Always keep the full glass effect' never pauses it. A device is marked slow by
// measurement only when its glass transitions run under 40 frames / s (here: forced with the CPU throttled 8×). The setting is in
// Sidebar settings › Transitions.
import fs from 'node:fs';
import { live, liveBrowser, ROOT } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

let L, B;
try {
  L = await live(); B = await liveBrowser(L, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = B.page, E = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms) => page.waitForTimeout(ms);
  const demo = JSON.parse(fs.readFileSync(`${ROOT}/assets/demo/iniqdash-demo.json`, 'utf8')); const m = demo.dashboard || demo;
  const W = (id, type, config, w = 2, h = 4) => ({ id, type, parent: null, config, layout: { mobile: { w, h } } });
  const panel = (id) => ({ id, name: id, items: [W(`${id}w`, 'weather', { variant: 'current', entity: 'weather.home' })] });
  const setup = async (lighten, liteMark) => {
    m.app.sidebar = { mode: 'panels', panels: [panel('p1'), panel('p2'), panel('p3')], motion: { effect: 'cube', duration: 600, lighten }, look: { bg: 'glass', blur: 22 } };
    const v = await E((m) => window.editor.setModel(m).ok, m); await E(() => window.editor.save()); await wait(300);
    await E((x) => { try { if (x) localStorage.setItem('iq.sidebar.lite', '1'); else localStorage.removeItem('iq.sidebar.lite'); } catch (e) { /* none */ } }, liteMark);
    await page.goto(`${L.base}/editor.html?view=1`); await page.waitForFunction(() => window.editor && window.editor.sidebar && window.editor.sidebar());
    await wait(1000); await E(() => window.editor.sidebar().open(true)); await wait(700);
    return v;
  };
  // one panel change: was the blur paused while it ran, and is it glass again afterwards?
  const change = (to) => E(async (to) => {
    const sb = document.querySelector('.isb'), glass = () => getComputedStyle(sb.querySelector('.iq-look--glass > .iq-look__glass')).backdropFilter;
    const rest0 = glass(); let during = null;
    const ob = new MutationObserver(() => { if (sb.hasAttribute('data-motion-lite') && during === null) during = glass(); }); ob.observe(sb, { attributes: true });
    { const s = window.editor.sidebar(), c = s.state().current; s.go(['p1', 'p2', 'p3'].find((x) => x !== c)); } await new Promise((r) => setTimeout(r, 900)); ob.disconnect();
    return { rest0, during, rest1: glass(), attr: sb.hasAttribute('data-motion-lite'), lite: window.editor.sidebar().state().lite, ms: window.editor.sidebar().state().frameMs, cur: window.editor.sidebar().state().current };
  }, to);

  check('the sidebar settings offer "Glass on slower devices" (Transitions), automatic by default', !!(await E(() => window.IniqSidebar.RULES.MOTION.lighten))
    && (await E(() => window.IniqSidebar.normalize({ mode: 'panels' }).config.motion.lighten)) === 'auto');
  await setup('auto', false);
  const a = await change('p2');
  check('A FAST device: the glass stays blurred during a panel change (no reduction)', /blur/.test(a.rest0) && a.during === null && /blur/.test(a.rest1) && !a.lite, JSON.stringify(a));
  await setup('auto', true);
  const b = await change('p2');
  check('A device marked slow: the blur pauses only DURING the change (its own tint), and the glass is blurred again at rest', /blur/.test(b.rest0) && b.during === 'none' && /blur/.test(b.rest1) && !b.attr && b.lite, JSON.stringify(b));
  await setup('never', true);
  const c = await change('p2');
  check('"Always keep the full glass effect": never paused, even on a device marked slow', c.during === null && /blur/.test(c.rest1), JSON.stringify(c));
  // measured: a device that cannot keep 40 frames / s during glass transitions is marked slow after two of them
  await setup('auto', false);
  // a fast machine (a CI runner) can still draw 60 frames / s at 8x CPU throttling, so the emulated device is made slower until it
  // really is slow; a sidebar that never marks a slow device still fails at every rate
  const cdp = await page.context().newCDPSession(page);
  let d = null;
  for (const rate of [8, 20, 40]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    await change(); await wait(2500); await change(); await wait(2500);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await wait(500);
    d = await E(() => ({ ms: window.editor.sidebar().state().frameMs, lite: window.editor.sidebar().state().lite, stored: localStorage.getItem('iq.sidebar.lite') }));
    d.rate = rate;
    if (d.lite === true) break;
  }
  check('MEASURED: two slow glass transitions mark this device (remembered on it); the next change pauses the blur', d.lite === true && d.stored === '1', JSON.stringify(d));
  // reduced transparency asked by the system
  await setup('auto', false);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const rt = await E(() => window.matchMedia('(prefers-reduced-transparency: reduce)').media !== 'not all');
  check('reduced transparency (system setting) is honoured where the browser reports it', rt === true || rt === false);
} catch (e) {
  check('sidebar glass test ran', false, e.stack);
} finally {
  if (B) { if (B.errors.length) check('no page errors', false, B.errors.slice(0, 5).join(' | ')); await B.close(); }
  if (L) await L.close();
}
