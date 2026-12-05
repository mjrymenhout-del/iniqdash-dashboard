/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// WIDGET STUDIO — ANIMATIONS, through the real UI and server:
//   A  Add element lists every animation as its own card (live miniature) in "Animations" — the 56 showcase + 23 simple ones (the simple
//      set's repeated drawings once), and "Upload your own SVG animation"; search finds an animation by any device it covers
//   B  a click adds an Animation element with that SVG — drawn in its own shadow root, animating
//   C  it STARTS / STOPS: "while its Running property is on" plays when on and pauses (or hides) when off; a tap toggles when chosen;
//      the speed sets the playback rate
//   D  your own SVG: uploaded through the gallery, CLEANED by the server (no script / handler / outside link), added and listed as yours;
//      a file with a DOCTYPE is refused
//   E  no page errors
import fs from 'node:fs';
import path from 'node:path';
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

let L, B;
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'iq-anim-'));
try {
  L = await live();
  B = await liveBrowser(L, { viewport: { width: 1440, height: 900 } }); const page = B.page;
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const E = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms = 250) => page.waitForTimeout(ms);
  const S = 'dialog.wst[open]';
  const state = () => E((S) => document.querySelector(S).studio.state(), S);
  await wait(900);
  await E(() => window.IniqAnimation.ready);
  await E(() => window.editor.setEditing(true)); await wait(300);
  await page.click('[data-k=studio]'); await page.waitForSelector(S); await wait(700);

  // ---------------------------------------------------------------- A · the gallery
  await page.click(`${S} [data-k=wst-add-open]`); await page.waitForSelector(`${S} [data-k=wst-gallery]`); await wait(900);
  const cards = await E((S) => [...document.querySelectorAll(`${S} [data-k=wst-add][data-type=animation]`)].map((c) => c.dataset.preset), S);
  const man = JSON.parse(fs.readFileSync('assets/animations/animations.json', 'utf8')).items;
  check('A1 every animation is its own card in Add element (56 showcase + 23 simple), plus "Upload your own"',
    cards.filter((p) => p.startsWith('showcase/')).length === 56 && cards.filter((p) => p.startsWith('simple/')).length === 23 && cards.includes('__upload') && man.length === 79, JSON.stringify({ n: cards.length }));
  const simpleSrc = man.filter((x) => x.set === 'simple').map((x) => fs.readFileSync(x.src, 'utf8').replace(/<title>.*?<\/title>|\s(aria-label|data-effect|data-state)="[^"]*"/gs, ''));
  check('A2 no drawing of the simple set twice', new Set(simpleSrc).size === simpleSrc.length);
  await page.fill(`${S} [data-k=wst-gallery-search]`, 'kettle'); await wait(300);
  const found = await E((S) => [...document.querySelectorAll(`${S} [data-k=wst-add][data-type=animation]`)].filter((c) => c.offsetParent).map((c) => c.dataset.preset), S);
  check('A3 search by a device the shared drawing covers ("kettle" → the kettle and the water-drop effect)', found.includes('showcase/kettle') && found.includes('simple/water-drops'), JSON.stringify(found));
  const thumbs = await E((S) => [...document.querySelectorAll(`${S} [data-k=wst-add][data-preset="showcase/kettle"] .iqan-host`)].map((h) => !!h.shadowRoot.querySelector('svg')), S);
  check('A4 the card shows the animation itself (a live miniature)', thumbs.length > 0 && thumbs.every(Boolean), JSON.stringify(thumbs));

  // ---------------------------------------------------------------- B · add one
  await page.click(`${S} [data-k=wst-add][data-preset="showcase/kettle"]`); await wait(1200);
  let st = await state();
  const a = st.def.components.find((c) => c.type === 'animation');
  check('B1 a click adds an Animation element with that SVG and selects it', a && a.config.src === 'assets/animations/showcase/kettle.svg' && st.sel === a.id, JSON.stringify(a));
  const drawn = await E((S) => { const h = document.querySelector(`${S} .iqan-host`); const svg = h && h.shadowRoot.querySelector('svg'); return svg ? { anims: svg.getAnimations({ subtree: true }).length, playing: h.dataset.playing } : null; }, S);
  check('B2 drawn in its own shadow root, animating', drawn && drawn.anims > 0 && drawn.playing === 'true', JSON.stringify(drawn));

  // ---------------------------------------------------------------- C · start / stop (the element itself)
  const run = await E(async () => {
    const A = window.IniqAnimation, host = A.render({ src: 'assets/animations/simple/fan.svg', run: 'on' }, { active: false });
    document.body.append(host); await new Promise((r) => setTimeout(r, 700));
    const svg = () => host.shadowRoot.querySelector('svg');
    const st = () => { const an = svg().getAnimations({ subtree: true }); return { playing: host.dataset.playing, paused: an.length > 0 && an.every((x) => x.playState === 'paused'), running: an.some((x) => x.playState === 'running'), rate: an[0] && an[0].playbackRate }; };
    const off = st();
    A.update(host, { src: 'assets/animations/simple/fan.svg', run: 'on', speed: 200 }, { active: true }); await new Promise((r) => setTimeout(r, 200)); const on = st();
    A.update(host, { src: 'assets/animations/simple/fan.svg', run: 'on', stopped: 'hide' }, { active: false }); await new Promise((r) => setTimeout(r, 200));
    const hidden = getComputedStyle(host.shadowRoot.querySelector('.iqan')).visibility;
    A.update(host, { src: 'assets/animations/simple/fan.svg', run: 'on', tapToggle: true }, { active: false }); host.click(); await new Promise((r) => setTimeout(r, 200)); const tapped = st();
    host.remove();
    return { off, on, hidden, tapped };
  });
  check('C1 "while Running is on": paused while off, plays while on', run.off.playing === 'false' && run.off.paused && run.on.playing === 'true' && run.on.running, JSON.stringify(run));
  check('C2 the speed sets the playback rate (200 % → 2×)', run.on.rate === 2, JSON.stringify(run.on));
  check('C3 "When stopped: hide" hides it; a tap starts it when "a tap starts / stops it" is chosen', run.hidden === 'hidden' && run.tapped.playing === 'true', JSON.stringify(run));

  // ---------------------------------------------------------------- D · your own SVG
  const evil = path.join(TMP, 'mine.svg');
  fs.writeFileSync(evil, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="window.__pwn=1"><script>window.__pwn=2</script><style>@keyframes s{to{transform:rotate(360deg)}} rect{animation:s 1s linear infinite;transform-origin:center} .x{fill:url(http://evil.example/x)}</style><rect width="5" height="5" fill="orange" onclick="window.__pwn=3"/><image href="https://evil.example/p.png"/></svg>');
  await page.click(`${S} [data-k=wst-add-open]`); await page.waitForSelector(`${S} [data-k=wst-gallery]`); await wait(500);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click(`${S} [data-k=wst-add][data-preset="__upload"]`)]);
  await fc.setFiles(evil); await wait(2000);
  st = await state();
  const mine = st.def.components.filter((c) => c.type === 'animation').pop();
  check('D1 the upload is added as an Animation element (stored as one of your animations)', mine && /^api\/animations\.php\?id=[0-9a-f]{32}&svg=1$/.test(mine.config.src), JSON.stringify(mine && mine.config));
  const stored = mine ? await E(async (u) => (await fetch(u)).text(), mine.config.src) : '';
  check('D2 the server stored it CLEANED: no script, no event handler, no outside link or url()', stored.includes('<rect') && !/script|onload|onclick|evil\.example/i.test(stored), stored.slice(0, 300));
  check('D3 nothing of it ran', (await E(() => window.__pwn)) === undefined);
  await page.click(`${S} [data-k=wst-add-open]`); await page.waitForSelector(`${S} [data-k=wst-gallery]`); await wait(700);
  const yours = await E((S) => [...document.querySelectorAll(`${S} [data-k=wst-add][data-type=animation]`)].filter((c) => /^mine\//.test(c.dataset.preset)).length, S);
  check('D4 it is listed with your animations in the gallery', yours === 1, String(yours));
  await page.keyboard.press('Escape'); await wait(200);
  const refused = await E(async () => { const fd = new FormData(); fd.append('file', new Blob(['<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "b">]><svg xmlns="http://www.w3.org/2000/svg">&a;</svg>'], { type: 'image/svg+xml' }), 'upload');
    const r = await fetch('api/asset_upload.php', { method: 'POST', body: fd, credentials: 'same-origin', headers: { 'X-CSRF-Token': document.querySelector('meta[name="iniqdash-csrf"]').content } }); return [r.status, (await r.json()).error]; });
  check('D5 an SVG with a DOCTYPE / entity is refused', refused[0] === 415 && refused[1] === 'unsupported_type', JSON.stringify(refused));

  check('E no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  console.error(e); check('the test ran to the end', false, String(e));
} finally {
  if (B) await B.close(); if (L) await L.close();
  fs.rmSync(TMP, { recursive: true, force: true });
}
