/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// IMAGE FRAMING — the owner's control over how a widget draws its picture (registry F.imageFrame → config.imageFrame), through the
// real configuration dialog and its live preview:
//   F1  Light (Standard, the fixture lamp): Picture size / focus / move are offered once a picture is chosen, not with None
//   F2  Picture size 160 %: the lamp's stage (glow included) grows in the live preview — from the top
//   F3  Move: the lamp shifts; Apply stores only the chosen keys
//   F4  Light Artwork (the photo variant): fit "Show it whole" + focus reach the photo
//   F5  other widgets: Room tile and Device tile offer the same set; a background picture follows fit / focus / size
//   F6  Studio Image element: size below 100 % (shrinks), move, Stretch
//   F7  normalize: out-of-range / unknown keys are dropped, an empty frame is removed
//   E   no page errors
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const PEND = 'widgets/default/light/assets/pendant-dome.png', SCENE = 'widgets/default/light/assets/artwork-pendant.svg';
let L, B;
try {
  L = await live();
  L.setEntity('light.a', 'on', { name: 'Ceiling', f: 0, scm: ['brightness'], br: 184, cm: 'brightness' });
  B = await liveBrowser(L, { viewport: { width: 1500, height: 1100 } }); const page = B.page;
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.waitForTimeout(800);
  const E = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms = 250) => page.waitForTimeout(ms);
  const open = async (type, cfg, size = { w: 4, h: 6 }) => {
    await E(({ type, cfg, size }) => { document.querySelectorAll('dialog').forEach((d) => d.remove()); window.__applied = null;
      window.MaisonConfigure.open({ mount: document.body, mode: 'edit', type, config: window.MaisonRegistry.fullConfig(type, cfg), size, onApply: (x) => { window.__applied = x.config; }, onCancel: () => {} }); }, { type, cfg, size });
    await wait(700);
    await E(() => document.querySelectorAll('dialog[open] details').forEach((d) => { d.open = true; }));
  };
  const field = (k) => `dialog[open] .ef-field[data-key="${k}"]`;
  const shown = (k) => E((s) => { const x = document.querySelector(s); return !!x && !x.hidden && !!x.offsetParent; }, field(k));
  const num = async (k, v) => { await E(([s, v]) => { const n = document.querySelector(`${s} input[type=number]`); n.value = String(v); n.dispatchEvent(new Event('input', { bubbles: true })); n.dispatchEvent(new Event('change', { bubbles: true })); }, [field(k), v]); await wait(350); };
  const pv = (sel) => E((sel) => { const x = document.querySelector(`dialog[open] .ecfg-pv__box ${sel}`); if (!x) return null; const r = x.getBoundingClientRect(), cs = getComputedStyle(x);
    return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), left: Math.round(r.left), scale: cs.scale, translate: cs.translate, fit: cs.objectFit, pos: cs.objectPosition, origin: cs.transformOrigin, bgSize: cs.backgroundSize, bgPos: cs.backgroundPosition }; }, sel);
  const KEYS = ['imageFrame.fit', 'imageFrame.zoom', 'imageFrame.x', 'imageFrame.y', 'imageFrame.dx', 'imageFrame.dy'];

  // ---- F1 Light, Standard: offered with a picture, not with None
  await open('light', { name: 'Dining', entity: 'light.a' , image: 'none' });
  const noneShown = await Promise.all(KEYS.map(shown));
  await open('light', { name: 'Dining', entity: 'light.a', image: PEND });
  const picShown = await Promise.all(KEYS.map(shown));
  check('F1 Light: fit · size · focus · move are offered with a picture — none of them with None', picShown.every(Boolean) && !noneShown.some(Boolean), JSON.stringify({ picShown, noneShown }));
  // ---- F2 size
  const before = await pv('.lw__stage');
  await num('imageFrame.zoom', 160);
  const after = await pv('.lw__stage');
  check('F2 Picture size 160 %: the lamp (its stage, glow included) is drawn 1.6× as large, growing from the top', after && Math.abs(after.w / before.w - 1.6) < 0.05 && Math.abs(after.top - before.top) <= 2,
    JSON.stringify({ before, after }));
  // ---- F3 move + Apply
  await num('imageFrame.dx', -20);
  const moved = await pv('.lw__stage');
  check('F3 Move left: the lamp shifts left', moved.left < after.left - 5, JSON.stringify({ after, moved }));
  await page.click('dialog[open] .ecfg-foot button:has-text("Apply")'); await wait(300);
  const applied = await E(() => window.__applied && window.__applied.imageFrame);
  check('F3 Apply stores only what was chosen: { zoom: 160, dx: -20 }', JSON.stringify(applied) === JSON.stringify({ zoom: 160, dx: -20 }), JSON.stringify(applied));
  // ---- F4 Light Artwork (photo)
  await open('light', { name: 'Dining', entity: 'light.a', variant: 'image', image: SCENE }, { w: 8, h: 7 });
  await page.selectOption(`${field('imageFrame.fit')} select`, 'contain'); await wait(300);
  await num('imageFrame.y', 20);
  const ph = await pv('.lw__photo');
  check('F4 Light Artwork: "Show it whole" and the focus reach the photo', ph && ph.fit === 'contain' && /20%/.test(ph.pos), JSON.stringify(ph));
  // ---- F5 other widgets
  await open('roomtile', { name: 'Living', image: 'assets/img/media/artwork-dusk.jpg' });
  const rtShown = (await Promise.all(KEYS.map(shown))).every(Boolean);
  await num('imageFrame.zoom', 140); await num('imageFrame.x', 10);
  const rt = await pv('.iq-rt__pic');
  check('F5 Room tile: the same set; its background picture follows size and focus', rtShown && rt && rt.scale === '1.4' && /^10%/.test(rt.bgPos), JSON.stringify({ rtShown, rt }));
  await open('devicetile', { name: 'Dishwasher', image: 'assets/img/library/appliances/dishwasher.webp' });
  check('F5 Device tile: the same set is offered', (await Promise.all(KEYS.map(shown))).every(Boolean));
  // ---- F6 Studio image element: below 100 %, move, stretch (IniqArtwork.render)
  const art = await E(() => { const el = window.IniqArtwork.render({ image: 'assets/img/media/artwork-dusk.jpg', fit: 'fill', zoom: 50, moveX: 10, moveY: -5 }); document.body.append(el);
    const img = el.querySelector('img'), out = { fit: getComputedStyle(img).objectFit, transform: img.style.transform }; el.remove(); return out; });
  check('F6 Studio Image: size 50 % shrinks it, Move shifts it, Stretch fills the frame', art.fit === 'fill' && art.transform === 'translate(10%, -5%) scale(0.5)', JSON.stringify(art));
  const flds = await E(() => (window.IniqComponents.editor('image') || (() => []))({}).map((f) => f.key));
  check('F6 the Studio Image properties offer Picture size and Move', ['zoom', 'moveX', 'moveY'].every((k) => flds.includes(k)), JSON.stringify(flds));
  // ---- F7 normalize
  const norm = await E(() => [window.MaisonRegistry.fullConfig('light', { image: 'none', imageFrame: { zoom: 900, x: -4, fit: 'odd', junk: 1 } }).imageFrame,
    window.MaisonRegistry.fullConfig('light', { image: 'none', imageFrame: { fit: 'nope' } }).imageFrame]);
  check('F7 normalize: values clamped, unknown keys dropped, an empty frame removed', JSON.stringify(norm[0]) === JSON.stringify({ zoom: 400, x: 0 }) && norm[1] === undefined, JSON.stringify(norm));
  check('E no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  console.error(e); check('the test ran to the end', false, String(e));
} finally {
  if (B) await B.close(); if (L) await L.close();
}
