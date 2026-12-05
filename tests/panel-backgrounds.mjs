/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// TRANSPARENT / CUSTOM BACKGROUNDS for Widget Studio PANELS and dashboard CONTAINERS (the shared IniqLook), real server:
//   P1  a Panel with a transparent background paints nothing — its title stays fully visible
//   P2  a custom colour at 40 % background opacity: only the background is translucent (alpha), never the panel or its title
//   P3  border, corner radius, shadow and backdrop blur reach the panel
//   P4  an OLDER panel's opacity (50 %) now fades only its background (the element itself stays at opacity 1)
//   C1  a dashboard Container with a glass background + border: saved on the server, reloaded, still painted; its child widget not faded
//   C2  the same on tablet and phone widths; the configuration validates; light and dark themes paint it
//   E   no page errors
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

let L, B;
try {
  L = await live({ configureHa: false });
  B = await liveBrowser(L, { viewport: { width: 1400, height: 900 } }); const page = B.page;
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const E = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms = 300) => page.waitForTimeout(ms);
  await wait(800);

  // ---------------------------------------------------------------- the Studio PANEL (the element itself, through its registered renderer)
  const panel = await E(() => {
    const C = window.IniqComponents.get('panel').compose, mk = (c) => { const el = C.render({ ...C.initial(), title: 'Living', ...c }, {}, { box: { w: 200, h: 140 } }); el.style.width = '200px'; el.style.height = '140px'; document.body.append(el); return el; };
    const info = (el) => { const p = el.querySelector(':scope > .iq-look__paint'), cs = getComputedStyle(el), be = getComputedStyle(el, '::before'); return { opacity: cs.opacity, bg: cs.backgroundColor, beforeOp: be.opacity, beforeBg: be.backgroundImage !== 'none' ? be.backgroundImage : be.backgroundColor, paintBg: p ? getComputedStyle(p).backgroundColor : null, paintOp: p ? getComputedStyle(p).opacity : null,
      title: getComputedStyle(el.querySelector('.iqel-panel__t')).opacity, border: getComputedStyle(el, '::after').borderTopWidth, radius: cs.borderTopLeftRadius, shadow: cs.boxShadow, blur: p ? getComputedStyle(el.querySelector(':scope > .iq-look__glass')).backdropFilter : null }; };
    const t = mk({ look: { bg: 'transparent' } }), s = mk({ look: { bg: 'solid', color: '#ff0000', opacity: 40, borderWidth: 2, borderColor: '#00ff00', radius: 24, blur: 10, shadows: [{ x: 0, y: 4, blur: 12, spread: 0, color: '#000000', opacity: 50 }] } }), o = mk({ opacity: 50 });
    const out = { t: info(t), s: info(s), o: info(o) }; [t, s, o].forEach((x) => x.remove()); return out;
  });
  check('P1 a transparent panel paints no background; its title stays fully visible', panel.t.paintOp === '0' && panel.t.bg === 'rgba(0, 0, 0, 0)' && panel.t.opacity === '1' && panel.t.title === '1', JSON.stringify(panel.t));
  check('P2 a custom colour at 40 %: the background layer is red at opacity .4 — the panel and its title stay at 1', panel.s.paintBg === 'rgb(255, 0, 0)' && panel.s.paintOp === '0.4' && panel.s.opacity === '1' && panel.s.title === '1', JSON.stringify(panel.s));
  check('P3 border (2 px), corner radius (24 px), shadow and backdrop blur reach the panel', panel.s.border === '2px' && panel.s.radius === '24px' && panel.s.shadow !== 'none' && /blur\(10px\)/.test(panel.s.blur || ''), JSON.stringify(panel.s));
  check('P4 an older panel\'s opacity 50 % fades only its background (alpha), not the element', panel.o.opacity === '1' && panel.o.title === '1' && panel.o.beforeOp === '0.5' && panel.o.beforeBg && panel.o.beforeBg !== 'rgba(0, 0, 0, 0)', JSON.stringify(panel.o));
  const fields = await E(() => window.IniqComponents.get('panel').compose.fields().map((f) => f.key));
  check('P5 the panel\'s properties offer the background type, colour, opacity, border, radius, shadow and blur', ['look.bg', 'look.color', 'look.opacity', 'look.borderWidth', 'look.borderColor', 'look.radius', 'look.shadows', 'look.blur'].every((k) => fields.includes(k)), JSON.stringify(fields));

  // ---------------------------------------------------------------- a dashboard CONTAINER (saved, reloaded)
  const look = { bg: 'glass', color: '#3366ff', opacity: 30, borderWidth: 1, borderColor: '#ffffff', borderAlpha: 40, radius: 20, blur: 14 };
  const res = await E(async (look) => {
    const m = window.editor.getModel();
    m.pages[0].items = [{ id: 'box', type: 'container', parent: null, config: { title: 'Glass', variant: 'primary', look }, layout: { desktop: { x: 1, y: 1, w: 12, h: 10 }, tablet: { x: 1, y: 1, w: 8, h: 10 }, mobile: { w: 4, h: 10 } } },
      { id: 'kid', type: 'text', parent: 'box', config: { variant: 'heading', primary: 'Inside' }, layout: { desktop: { x: 1, y: 1, w: 6, h: 2 }, tablet: { x: 1, y: 1, w: 4, h: 2 }, mobile: { w: 4, h: 2 } } }];
    const r = window.editor.setModel(m); if (!r.ok) return { err: r };
    return { valid: window.MaisonRegistry.validateConfig('container', window.MaisonRegistry.fullConfig('container', m.pages[0].items[0].config)) };
  }, look);
  check('C0 the container configuration (with its look) validates', res.valid && res.valid.length === 0, JSON.stringify(res));
  await E(() => window.editor.save()); await wait(1500);
  await page.reload(); await page.waitForFunction(() => window.editor && window.editor.viewing && window.editor.getModel().pages[0].items.length, null, { timeout: 20000 }); await wait(1500);
  const probe = () => E(() => {
    const it = window.editor.getModel().pages[0].items.find((x) => x.id === 'box'), mc = document.querySelector('[data-grid-id="box"] .mc');
    const p = mc && mc.querySelector(':scope > .iq-look__paint'), g = mc && mc.querySelector(':scope > .iq-look__glass'), kid = document.querySelector('[data-grid-id="kid"]');
    return { saved: it && it.config.look, painted: !!(mc && mc.dataset.look !== undefined && p), paintOp: p && getComputedStyle(p).opacity, blur: g && getComputedStyle(g).backdropFilter, mcOpacity: mc && getComputedStyle(mc).opacity, kidOpacity: kid && getComputedStyle(kid).opacity, w: mc && mc.getBoundingClientRect().width };
  });
  const after = await probe();
  check('C1 the container\'s background is saved, reloaded and painted (glass 30 %, blur) — the container and its child stay at opacity 1',
    after.saved && after.saved.bg === 'glass' && after.saved.opacity === 30 && after.painted && after.paintOp === '0.3' && /blur\(14px\)/.test(after.blur || '') && after.mcOpacity === '1' && after.kidOpacity === '1', JSON.stringify(after));
  const sizes = [];
  for (const w of [900, 420]) { await page.setViewportSize({ width: w, height: 900 }); await wait(900); sizes.push(await probe()); }
  check('C2 tablet and phone widths: still painted', sizes.every((x) => x.painted && x.paintOp === '0.3' && x.w > 100), JSON.stringify(sizes.map((x) => [x.painted, x.paintOp, x.w])));
  await page.setViewportSize({ width: 1400, height: 900 }); await wait(400);
  const themes = [];
  for (const tone of ['light', 'dark']) {
    await E((tone) => { const m = window.editor.getModel(); const T = (window.MaisonTheme && window.MaisonTheme.BUILTINS || []).find((t) => (tone === 'light' ? /day|light/ : /night|dark/).test(t.id)); if (T) { m.app.theme = structuredClone(T); window.editor.setModel(m); } }, tone);
    await wait(900); themes.push(await probe());
  }
  check('C3 light and dark themes both paint it', themes.every((x) => x.painted && x.paintOp === '0.3'), JSON.stringify(themes.map((x) => [x.painted, x.paintOp])));
  check('E no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  console.error(e); check('the test ran to the end', false, String(e));
} finally {
  if (B) await B.close(); if (L) await L.close();
}
