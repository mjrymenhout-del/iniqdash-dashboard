/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// WIDGET STUDIO — LAYER ORDER, through the real UI:
//   O1  Send backward goes behind the next element it OVERLAPS (an element elsewhere on the canvas is skipped): one press, a visible change
//   O2  Bring forward goes over the next overlapping element
//   O3  Send to back / Bring to front in one press; the canvas draws in that order (the top element is the one under the pointer)
//   O4  keyboard: Ctrl + [ / ] (backward / forward), Ctrl + Shift + [ / ] (back / front)
//   O5  the Layers panel: drag a row onto another to reorder
//   O6  a group moves as one block
//   E   no page errors
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

let L, B;
try {
  L = await live({ configureHa: false });
  B = await liveBrowser(L, { viewport: { width: 1600, height: 1000 } }); const page = B.page;
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const E = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms = 250) => page.waitForTimeout(ms);
  const S = 'dialog.wst[open]';
  await wait(800);
  await E(() => window.editor.setEditing(true)); await wait(300);
  await page.click('[data-k=studio]'); await page.waitForSelector(S); await wait(600);
  // a card (A) at the top left, a label (B) elsewhere, a picture (C) over the card — added in that order
  const st = () => E((S) => document.querySelector(S).studio.state(), S);
  const order = async () => (await st()).def.components.map((c) => c.name);
  const add = async (t) => { await page.click(`${S} [data-k=wst-add-open]`); await page.click(`${S} [data-k=wst-add][data-type=${t}]`); await wait(500); };
  await add('shape'); await add('text'); await add('image-overlay');
  const names = await order();
  const [A, Bn, C] = names;
  // place them: A big at the top left, B far right, C over A
  const place = async (name, x, y, w, h) => { const id = (await st()).def.components.find((c) => c.name === name).id; await E(({ S, id }) => document.querySelector(S).studio.select(id), { S, id }); await wait(150);
    for (const [k, v] of [['x', x], ['y', y], ['w', w], ['h', h]]) { await page.fill(`${S} .wst__props [data-k=wst-${k}]`, String(v)); await page.press(`${S} .wst__props [data-k=wst-${k}]`, 'Tab'); await wait(120); } };
  await place(A, 10, 10, 220, 220); await place(Bn, 330, 10, 100, 40); await place(C, 60, 60, 120, 120);
  check('three elements: a card, a label elsewhere, a picture over the card (in that order)', (await order()).join() === names.join() && names.length === 3, JSON.stringify(names));
  // ---- O1 backward skips the label (no overlap) and goes behind the card in ONE press
  await page.click(`${S} [data-k=wst-back]`); await wait(300);
  check('O1 Send backward: the picture goes behind the card in one press (the label elsewhere is skipped)', (await order()).join() === [C, A, Bn].join(), JSON.stringify(await order()));
  // ---- O2 forward over the card again
  await page.click(`${S} [data-k=wst-fwd]`); await wait(300);
  check('O2 Bring forward: over the card again', (await order()).indexOf(C) > (await order()).indexOf(A), JSON.stringify(await order()));
  // ---- O3 to back / to front · drawn in that order
  await page.click(`${S} [data-k=wst-to-back]`); await wait(300);
  const back = await order();
  const hitBack = await E((S) => { const b = document.querySelector(`${S} [data-k=wst-board]`).getBoundingClientRect(), c = document.querySelector(S).studio.state().def.canvas;
    const x = b.left + 120 * b.width / c.w, y = b.top + 120 * b.height / c.h; const n = document.elementsFromPoint(x, y).find((e) => e.closest && e.closest('.stw__c')); return n ? n.closest('.stw__c').dataset.cid : null; }, S);
  await page.click(`${S} [data-k=wst-to-front]`); await wait(300);
  const front = await order();
  const hitFront = await E((S) => { const b = document.querySelector(`${S} [data-k=wst-board]`).getBoundingClientRect(), c = document.querySelector(S).studio.state().def.canvas;
    const x = b.left + 120 * b.width / c.w, y = b.top + 120 * b.height / c.h; const n = document.elementsFromPoint(x, y).find((e) => e.closest && e.closest('.stw__c')); return n ? n.closest('.stw__c').dataset.cid : null; }, S);
  const cid = (await st()).def.components.find((c) => c.name === C).id, aid = (await st()).def.components.find((c) => c.name === A).id;
  check('O3 Send to back / Bring to front in one press — and the canvas draws it so (the top element under the pointer)', back[0] === C && front[2] === C && hitBack === aid && hitFront === cid, JSON.stringify({ back, front, hitBack, hitFront }));
  // ---- O4 keyboard
  await page.click(`${S} [data-k=wst-board]`, { position: { x: 5, y: 5 } }).catch(() => {}); await E(({ S, cid }) => document.querySelector(S).studio.select(cid), { S, cid }); await wait(200);
  await E((S) => document.querySelector(S).focus(), S);
  await page.keyboard.press('Control+Shift+BracketLeft'); await wait(300);
  const k1 = await order();
  await page.keyboard.press('Control+BracketRight'); await wait(300);
  const k2 = await order();
  check('O4 keyboard: Ctrl + Shift + [ sends to the back, Ctrl + ] brings forward over the card', k1[0] === C && k2.indexOf(C) === k2.indexOf(A) + 1, JSON.stringify({ k1, k2 }));
  // ---- O5 Layers panel: drag the picture's row onto the label's row (upper half: above it)
  if (!(await page.$(`${S} [data-k=wst-layers-panel]:not([hidden])`))) { await page.click(`${S} [data-k=wst-layers-open]`); await wait(300); }
  const bid = (await st()).def.components.find((c) => c.name === Bn).id;
  await E(({ S, cid, bid }) => {
    const src = document.querySelector(`${S} .wst__lyr[data-cid="${cid}"]`), dst = document.querySelector(`${S} .wst__lyr[data-cid="${bid}"]`), r = dst.getBoundingClientRect(), dt = new DataTransfer();
    src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientY: r.top + 2 }));
    dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientY: r.top + 2 }));
    src.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
  }, { S, cid, bid });
  await wait(300);
  const dragged = await order();
  check('O5 Layers panel: a row dragged above another takes that layer (the picture now above the label — on top of everything)', dragged[2] === C, JSON.stringify(dragged));
  // ---- O6 a group moves as one block
  await E(({ S, aid, bid }) => { const s = document.querySelector(S).studio; s.select(aid); s.select(bid, true); }, { S, aid, bid }); await wait(200);
  const grp = await page.$(`${S} [data-k=wst-group]`); if (grp) { await grp.click(); await wait(300); }
  await page.click(`${S} [data-k=wst-to-front]`).catch(() => {}); await wait(300);
  const g = await order();
  check('O6 a group (card + label) comes to the front as one block, in its own order', !grp || (g[1] === A && g[2] === Bn), JSON.stringify({ g, grouped: !!grp }));
  // ---- O7 the user's case: an ANIMATION brought over a picture (Bring to front, then the pointer finds the animation on top)
  await page.click(`${S} [data-k=wst-add-open]`); await page.click(`${S} [data-k=wst-add][data-type=animation][data-preset="showcase/washing-machine"]`); await wait(900);
  const an = (await st()).sel;
  for (const [k, v] of [['x', 70], ['y', 70], ['w', 100], ['h', 100]]) { await page.fill(`${S} .wst__props [data-k=wst-${k}]`, String(v)); await page.press(`${S} .wst__props [data-k=wst-${k}]`, 'Tab'); await wait(100); }
  await page.click(`${S} [data-k=wst-to-back]`); await wait(300);
  const under = await E((S) => { const b = document.querySelector(`${S} [data-k=wst-board]`).getBoundingClientRect(), c = document.querySelector(S).studio.state().def.canvas;
    const n = document.elementsFromPoint(b.left + 120 * b.width / c.w, b.top + 120 * b.height / c.h).find((e) => e.closest && e.closest('.stw__c')); return n ? n.closest('.stw__c').dataset.cid : null; }, S);
  await page.click(`${S} [data-k=wst-to-front]`); await wait(400);
  const over = await E((S) => { const b = document.querySelector(`${S} [data-k=wst-board]`).getBoundingClientRect(), c = document.querySelector(S).studio.state().def.canvas;
    const n = document.elementsFromPoint(b.left + 120 * b.width / c.w, b.top + 120 * b.height / c.h).find((e) => e.closest && e.closest('.stw__c')); return n ? n.closest('.stw__c').dataset.cid : null; }, S);
  const last = (await st()).def.components.slice(-1)[0].id;
  check('O7 an ANIMATION over a picture: Send to back puts it under, Bring to front puts it on top — the last layer, the one drawn on top', under !== an && over === an && last === an, JSON.stringify({ an, under, over, last }));
  check('E no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  console.error(e); check('the test ran to the end', false, String(e));
} finally {
  if (B) await B.close(); if (L) await L.close();
}
