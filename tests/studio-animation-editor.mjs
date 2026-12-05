/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE ANIMATION EDITOR (components/animation/editor.js + api/animations.php), through the real UI and server:
//   M   the visual edits are non-destructive: applying and taking them off gives back exactly the original; reopening restores the controls
//   G   Add element → "Create or edit an animation" opens the editor on a new animation (Visual mode, live preview)
//   V   Visual: speed (durations scale), duration, reverse, rotation, opacity, colour replacement, layer visibility, width/height/viewBox;
//       play / pause, preview as running / stopped (still / hidden), checkerboard / light / dark
//   AD  Advanced: highlighted source, live validation (an invalid edit keeps the last valid preview), undo / redo, the animation CSS
//   S   Save → stored on the server (cleaned) → "Use this animation" adds it to the widget; reopen from the element's properties restores
//       the controls; Rename, Duplicate, Revert to saved, Previous version; Delete refuses while a saved Studio widget uses it
//   SEC sanitization cannot be bypassed through the editor's save (script, handlers, foreignObject, outside links, javascript:, DOCTYPE),
//       size / complexity limits, the SVG is served sandboxed; a bundled animation is never changed (editing saves a copy)
//   L   an SVG uploaded before the editor (the asset library) still works and opens read-only
//   E   no page errors
import fs from 'node:fs';
import crypto from 'node:crypto';
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

let L, B;
try {
  L = await live();
  B = await liveBrowser(L, { viewport: { width: 1440, height: 900 } }); const page = B.page;
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const E = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms = 250) => page.waitForTimeout(ms);
  const S = 'dialog.wst[open]', D = 'dialog.iqae[open]';
  const state = () => E((S) => document.querySelector(S).studio.state(), S);
  const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  const kettle0 = sha('assets/animations/showcase/kettle.svg');
  await wait(900);
  await E(() => window.IniqAnimation.ready);

  // ---------------------------------------------------------------- M · the model (non-destructive visual edits)
  const m = await E(() => {
    const X = window.IniqAnimationEditor._model, base = X.parse(X.BLANK).doc, before = new XMLSerializer().serializeToString(base);
    const params = { ...X.normParams({}), speed: 200, reverse: true, rotate: 30, mirror: true, opacity: 60, colors: { '#4f8cff': '#ff0000' }, hidden: ['1'] };
    const out = X.applyParams(base, params), again = X.unmanage(X.parse(out).doc);
    const twice = X.applyParams(again.doc, again.params);
    return { same: new XMLSerializer().serializeToString(again.doc) === before, params: again.params, idem: twice === out, out,
      untouched: new XMLSerializer().serializeToString(base) === before };
  });
  check('M1 visual edits come off exactly (the original back, byte for byte) and reopen with the same controls; nothing is applied twice',
    m.same && m.idem && m.untouched && m.params.speed === 200 && m.params.rotate === 30 && m.params.colors['#4f8cff'] === '#ff0000' && m.params.hidden[0] === '1', JSON.stringify(m).slice(0, 600));
  check('M2 …and the saved source carries them: 2s → 1s, #4f8cff → #ff0000, a rotate wrapper, a reverse rule, the hidden layer',
    /animation: spin 1s/.test(m.out) && /#ff0000/.test(m.out) && /data-iq-wrap[^>]*rotate\(30 50 50\)/.test(m.out) && /animation-direction:reverse/.test(m.out) && /display="none"/.test(m.out), m.out.slice(0, 700));

  // ---------------------------------------------------------------- G · open from Add element
  await E(() => window.editor.setEditing(true)); await wait(300);
  await page.click('[data-k=studio]'); await page.waitForSelector(S); await wait(700);
  await page.click(`${S} [data-k=wst-add-open]`); await page.waitForSelector(`${S} [data-k=wst-gallery]`); await wait(700);
  await page.click(`${S} [data-k=wst-add][data-preset="__create"]`);
  await page.waitForSelector(D, { timeout: 10000 }); await wait(800);
  const g = await E((D) => { const d = document.querySelector(D), st = d.querySelector('[data-k=ae-stage]'); return { visual: !d.querySelector('[data-k=ae-visual]').hidden, svg: !!st.shadowRoot.querySelector('svg'),
    anims: st.shadowRoot.querySelector('svg') ? st.shadowRoot.querySelector('svg').getAnimations({ subtree: true }).length : 0, name: d.querySelector('[data-k=ae-name]').value, layers: d.querySelectorAll('[data-k=ae-layer]').length, colors: [...d.querySelectorAll('[data-k=ae-color]')].map((c) => c.dataset.color) }; }, D);
  check('G1 "Create or edit an animation" opens the editor: Visual mode, a live animating preview, its layers and colours listed', g.visual && g.svg && g.anims > 0 && g.layers >= 2 && g.colors.includes('#4f8cff'), JSON.stringify(g));

  // ---------------------------------------------------------------- V · visual controls
  const setRange = (k, v) => E(({ D, k, v }) => { const r = document.querySelector(`${D} [data-k=ae-${k}]`); r.value = String(v); r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); }, { D, k, v });
  const src = () => E((D) => document.querySelector(D).querySelector('[data-k=ae-source]').value, D);
  await setRange('speed', 200); await wait(300);
  let s1 = await src();
  const dur = await E((D) => document.querySelector(`${D} [data-k=ae-duration]`).value, D);
  check('V1 Speed 200 %: the durations in the SVG halve (2s → 1s, 1.2s → 0.6s); the Duration control shows the longest cycle (1 s)', /animation: spin 1s/.test(s1) && /pulse 0\.6s/.test(s1) && Number(dur) === 1, `${dur} ${s1.slice(0, 400)}`);
  await page.fill(`${D} [data-k=ae-duration]`, '4'); await page.dispatchEvent(`${D} [data-k=ae-duration]`, 'change'); await wait(300);
  s1 = await src();
  check('V2 Duration 4 s sets the speed so the longest cycle lasts 4 s', /animation: spin 4s/.test(s1) && (await E((D) => document.querySelector(`${D} [data-k=ae-speed]`).value, D)) === '50', s1.slice(0, 300));
  await page.check(`${D} [data-k=ae-reverse]`); await setRange('rotate', 45); await setRange('opacity', 70); await wait(300);
  await E((D) => { const c = document.querySelector(`${D} [data-k=ae-color][data-color="#ffb020"]`); c.value = '#00aa00'; c.dispatchEvent(new Event('input', { bubbles: true })); c.dispatchEvent(new Event('change', { bubbles: true })); }, D); await wait(300);
  await E((D) => { const c = document.querySelector(`${D} [data-k=ae-layer][data-path="1"]`); c.click(); }, D); await wait(300);
  const v = await E((D) => { const d = document.querySelector(D), sv = d.querySelector('[data-k=ae-stage]').shadowRoot.querySelector('svg'), wrap = sv.querySelector('[data-iq-wrap]');
    return { wrap: wrap && wrap.getAttribute('transform'), op: wrap && wrap.getAttribute('opacity'), green: !!sv.querySelector('[fill="#00aa00"]'), hidden: [...sv.querySelectorAll('[display="none"]')].map((x) => x.id) }; }, D);
  check('V3 reverse, rotation 45°, opacity 70 %, a replaced colour and a hidden layer reach the live preview', v.wrap && /rotate\(45/.test(v.wrap) && v.op === '0.7' && v.green && v.hidden.length === 1, JSON.stringify(v));
  await page.fill(`${D} [data-k=ae-viewBox]`, '0 0 120 100'); await page.dispatchEvent(`${D} [data-k=ae-viewBox]`, 'change'); await wait(300);
  await page.fill(`${D} [data-k=ae-width]`, '240'); await page.dispatchEvent(`${D} [data-k=ae-width]`, 'change'); await wait(300);
  s1 = await src();
  const info = await E((D) => document.querySelector(`${D} [data-k=ae-size-info]`).textContent, D);
  check('V4 width / height / viewBox: edited, shown (drawing area, aspect, elements, size)', /viewBox="0 0 120 100"/.test(s1) && /width="240"/.test(s1) && /120 × 100/.test(info), info);
  await page.click(`${D} [data-k=ae-play]`); await wait(250);
  const paused = await E((D) => { const st = document.querySelector(`${D} [data-k=ae-stage]`), a = st.shadowRoot.querySelector('svg').getAnimations({ subtree: true }); return { on: st.dataset.on, paused: a.length > 0 && a.every((x) => x.playState === 'paused') }; }, D);
  await page.click(`${D} [data-k=ae-play]`); await page.selectOption(`${D} [data-k=ae-as]`, 'hidden'); await wait(250);
  const hid = await E((D) => getComputedStyle(document.querySelector(`${D} [data-k=ae-stage]`).shadowRoot.querySelector('.w')).visibility, D);
  await page.selectOption(`${D} [data-k=ae-as]`, 'running');
  const bgs = [];
  for (const b of ['light', 'dark', 'checker']) { await page.click(`${D} [data-k=ae-bg-${b}]`); bgs.push(await E((D) => getComputedStyle(document.querySelector(`${D} [data-k=ae-stage]`)).backgroundImage + '|' + getComputedStyle(document.querySelector(`${D} [data-k=ae-stage]`)).backgroundColor, D)); }
  check('V5 Pause pauses every animation; "Stopped — hidden" hides it; light / dark / checkerboard backgrounds', paused.on === 'false' && paused.paused && hid === 'hidden' && new Set(bgs).size === 3 && /conic/.test(bgs[2]), JSON.stringify({ paused, hid, bgs }));

  // ---------------------------------------------------------------- AD · advanced
  await page.click(`${D} [data-k=ae-mode-advanced]`); await wait(300);
  const hl = await E((D) => document.querySelector(`${D} .iqae-hl`).querySelectorAll('.iqae-hl-tag, .iqae-hl-a, .iqae-hl-s').length, D);
  const good = await src();
  await page.fill(`${D} [data-k=ae-source]`, good.replace('</svg>', '<g><circle r="3"></svg>')); await wait(400);
  const bad = await E((D) => ({ err: document.querySelector(`${D} [data-k=ae-error]`)?.textContent || '', stale: document.querySelector(`${D} [data-k=ae-stage]`).hasAttribute('data-stale'), svg: !!document.querySelector(`${D} [data-k=ae-stage]`).shadowRoot.querySelector('svg'), save: document.querySelector(`${D} [data-k=ae-save]`).disabled }), D);
  check('AD1 the source is highlighted; an invalid edit is reported live, the last valid preview stays, saving is blocked', hl > 10 && /Not valid SVG/.test(bad.err) && bad.stale && bad.svg && bad.save, JSON.stringify({ hl, bad }));
  await page.click(`${D} [data-k=ae-undo]`); await wait(300);
  const undone = await src();
  await page.click(`${D} [data-k=ae-redo]`); await wait(200); const redone = await src();
  await page.click(`${D} [data-k=ae-undo]`); await wait(200);
  check('AD2 undo brings the valid source back, redo the broken one again', undone === good && redone !== good && (await src()) === good, `${undone.length} ${redone.length}`);
  const cssNow = await E((D) => document.querySelector(`${D} [data-k=ae-css]`).value, D);
  await page.fill(`${D} [data-k=ae-css]`, cssNow.replace('rotate(360deg)', 'rotate(-360deg)')); await wait(400);
  s1 = await src();
  check('AD3 the animation CSS pane edits the SVG\'s style (and the visual changes stay applied on top)', /rotate\(-360deg\)/.test(s1) && /animation: spin 4s/.test(s1) && /data-iq-wrap/.test(s1), cssNow.slice(0, 200));
  const live1 = await E((D) => !!document.querySelector(`${D} [data-k=ae-valid]`), D);
  check('AD4 a valid source says so', live1);

  // ---------------------------------------------------------------- S · save, use, reopen, manage
  await page.fill(`${D} [data-k=ae-name]`, 'Spinner test');
  await page.click(`${D} [data-k=ae-save]`); await wait(1500);
  const saved = await E((D) => ({ status: document.querySelector(`${D} [data-k=ae-status]`).textContent, ro: document.querySelector(`${D} [data-k=ae-readonly]`).hidden, save: document.querySelector(`${D} [data-k=ae-save]`).textContent }), D);
  const list1 = await E(async () => (await (await fetch('api/animations.php', { cache: 'no-store' })).json()));
  const it = list1.items.find((x) => x.name === 'Spinner test');
  check('S1 Save stores it on the server as one of your animations', /Saved/.test(saved.status) && it && /^api\/animations\.php\?id=[0-9a-f]{32}&svg=1$/.test(it.ref), JSON.stringify({ saved, list1 }).slice(0, 400));
  await page.click(`${D} [data-k=ae-use]`); await wait(1200);
  let st = await state();
  const el = st.def.components.filter((c) => c.type === 'animation').pop();
  const drawn = await E((S) => { const h = [...document.querySelectorAll(`${S} .iqan-host`)].pop(); const s = h && h.shadowRoot.querySelector('svg'); return s ? { wrap: !!s.querySelector('[data-iq-wrap]'), anims: s.getAnimations({ subtree: true }).length } : null; }, S);
  check('S2 "Use this animation" adds an Animation element with it; the element draws it, animating', el && it && el.config.src === it.ref && drawn && drawn.wrap && drawn.anims > 0, JSON.stringify({ el, drawn }));
  // reopen from the element's properties
  await page.click(`${S} [data-k=an-edit]`); await page.waitForSelector(D); await wait(1000);
  const re = await E((D) => ({ name: document.querySelector(`${D} [data-k=ae-name]`).value, speed: document.querySelector(`${D} [data-k=ae-speed]`).value, rotate: document.querySelector(`${D} [data-k=ae-rotate]`).value, rev: document.querySelector(`${D} [data-k=ae-reverse]`).checked,
    hidden: [...document.querySelectorAll(`${D} [data-k=ae-layer]`)].filter((c) => !c.checked).map((c) => c.dataset.path), ro: document.querySelector(`${D} [data-k=ae-readonly]`).hidden }), D);
  check('S3 "Edit this animation…" in its properties reopens it with the same controls (speed, rotation, reverse, hidden layer)', re.name === 'Spinner test' && re.speed === '50' && re.rotate === '45' && re.rev && re.hidden.join() === '1' && re.ro, JSON.stringify(re));
  // an edit + save → the element on the canvas follows; Previous version goes back
  await setRange('rotate', 90); await wait(300);
  await page.click(`${D} [data-k=ae-save]`); await wait(1500);
  const after = await E((S) => [...document.querySelectorAll(`${S} .iqan-host`)].pop().shadowRoot.querySelector('[data-iq-wrap]')?.getAttribute('transform') || '', S);
  check('S4 saving again updates the element already on the canvas', /rotate\(90/.test(after), after);
  await page.click(`${D} [data-k=ae-previous]`); await wait(200); await page.click(`${D} [data-k=ae-confirm-yes]`); await wait(1500);
  const prev = await E((D) => document.querySelector(`${D} [data-k=ae-rotate]`).value, D);
  await setRange('rotate', 10); await wait(200);
  await page.click(`${D} [data-k=ae-revert]`); await wait(300);
  const rev = await E((D) => document.querySelector(`${D} [data-k=ae-rotate]`).value, D);
  check('S5 Previous version goes back to the earlier save (45°); Revert to saved drops unsaved changes', prev === '45' && rev === '45', `${prev} ${rev}`);
  await page.fill(`${D} [data-k=ae-name]`, 'Spinner renamed'); await page.click(`${D} [data-k=ae-rename]`); await wait(800);
  await page.click(`${D} [data-k=ae-duplicate]`); await wait(1500);
  const list2 = await E(async () => (await (await fetch('api/animations.php', { cache: 'no-store' })).json()));
  const nowName = await E((D) => document.querySelector(`${D} [data-k=ae-name]`).value, D);
  check('S6 Rename and Duplicate (the editor continues on the copy)', list2.items.some((x) => x.name === 'Spinner renamed') && list2.items.some((x) => x.name === 'Spinner renamed (copy)') && nowName === 'Spinner renamed (copy)', JSON.stringify(list2.items.map((x) => x.name)));
  // the copy is not used: Delete works at once
  await page.click(`${D} [data-k=ae-delete]`); await page.click(`${D} [data-k=ae-confirm-yes]`); await wait(1200);
  const list3 = await E(async () => (await (await fetch('api/animations.php', { cache: 'no-store' })).json()));
  check('S7 Delete removes an unused animation', !list3.items.some((x) => x.name === 'Spinner renamed (copy)'), JSON.stringify(list3.items.map((x) => x.name)));
  await page.click(`${D} [data-k=ae-close]`); await wait(300); if (await page.$(`${D} [data-k=ae-confirm-yes]`)) { await page.click(`${D} [data-k=ae-confirm-yes]`); await wait(300); }
  // the Studio widget is SAVED with the animation in it → Delete refuses (in use), until confirmed
  await page.fill(`${S} [data-k=wst-name]`, 'Animation editor test'); await page.click(`${S} [data-k=wst-save]`); await wait(1800);
  const inUse = await E(async (id) => { const csrf = document.querySelector('meta[name="iniqdash-csrf"]').content;
    const r = await fetch('api/animations.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ action: 'delete', id }) }); return [r.status, await r.json()]; }, it.id);
  check('S8 Delete is refused while a saved Studio widget uses it, naming where', inUse[0] === 409 && inUse[1].error === 'in_use' && inUse[1].where.some((w) => /Animation editor test/.test(w)), JSON.stringify(inUse));

  // ---------------------------------------------------------------- SEC · the editor's save cannot bypass the cleaning
  const sec = await E(async () => {
    const csrf = document.querySelector('meta[name="iniqdash-csrf"]').content;
    const post = async (b) => { const r = await fetch('api/animations.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify(b) }); return [r.status, await r.json().catch(() => null)]; };
    const evil = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10" onload="window.__pwn=1"><script>window.__pwn=2</script>'
      + '<foreignObject><iframe xmlns="http://www.w3.org/1999/xhtml" src="https://evil.example/"></iframe></foreignObject><style>@import url(https://evil.example/x.css); rect{fill:url(https://evil.example/f)}</style>'
      + '<a href="javascript:window.__pwn=3"><rect width="5" height="5" onclick="window.__pwn=4"/></a><use xlink:href="https://evil.example/s.svg#a"/><image href="https://evil.example/p.png"/>'
      + '<set attributeName="href" to="javascript:alert(1)"/><animate attributeName="xlink:href" values="javascript:alert(1)"/></svg>';
    const [s1, d1] = await post({ action: 'save', name: 'Evil', svg: evil });
    const stored = d1 && d1.ok ? await (await fetch(d1.ref, { cache: 'no-store' })).text() : '';
    const head = d1 && d1.ok ? await fetch(d1.ref, { cache: 'no-store' }) : null;
    const doctype = await post({ action: 'save', name: 'X', svg: '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "b">]><svg xmlns="http://www.w3.org/2000/svg">&a;</svg>' });
    const notSvg = await post({ action: 'save', name: 'X', svg: '<html><body>hi</body></html>' });
    const big = await post({ action: 'save', name: 'X', svg: `<svg xmlns="http://www.w3.org/2000/svg"><desc>${'a'.repeat(2.2 * 1024 * 1024)}</desc></svg>` });
    const many = await post({ action: 'save', name: 'X', svg: `<svg xmlns="http://www.w3.org/2000/svg">${'<rect/>'.repeat(7000)}</svg>` });
    const deep = await post({ action: 'save', name: 'X', svg: `<svg xmlns="http://www.w3.org/2000/svg">${'<g>'.repeat(60)}${'</g>'.repeat(60)}</svg>` });
    const update = d1 && d1.ok ? await post({ action: 'save', id: d1.item.id, name: 'Evil', svg: evil.replace('viewBox="0 0 10 10"', 'viewBox="0 0 12 12"') }) : null;
    const stored2 = d1 && d1.ok ? await (await fetch(d1.ref, { cache: 'no-store' })).text() : '';
    const noCsrf = await (await fetch('api/animations.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'save', name: 'X', svg: '<svg xmlns="http://www.w3.org/2000/svg"/>' }) })).status;
    return { s1, ok: d1 && d1.ok, removed: d1 && d1.removed, stored, csp: head && head.headers.get('content-security-policy'), type: head && head.headers.get('content-type'), doctype, notSvg, big: big[0] + ':' + (big[1] && big[1].error), many: many[1] && many[1].error, deep: deep[1] && deep[1].error, update: update && update[1].ok, stored2, noCsrf, pwn: window.__pwn };
  });
  check('SEC1 an SVG with script, handlers, foreignObject, outside links, javascript: and @import is stored CLEANED (the editor\'s save goes through the same server cleaning)',
    sec.ok && sec.stored.includes('<rect') && !/script|onload|onclick|foreignobject|iframe|evil\.example|javascript:|@import/i.test(sec.stored), sec.stored.slice(0, 500));
  check('SEC2 …also when saved as a NEW VERSION of an existing animation', sec.update && sec.stored2.includes('0 0 12 12') && !/script|onload|onclick|evil\.example|javascript:/i.test(sec.stored2), sec.stored2.slice(0, 300));
  check('SEC3 DOCTYPE / entity and non-SVG are refused; over 2 MB, too many elements and too deep are refused', sec.doctype[0] === 415 && sec.doctype[1].error === 'not_svg' && sec.notSvg[1].error === 'not_svg' && /^413:too_large$/.test(sec.big) && sec.many === 'too_complex' && sec.deep === 'too_complex', JSON.stringify({ d: sec.doctype, n: sec.notSvg, big: sec.big, many: sec.many, deep: sec.deep }));
  check('SEC4 the stored SVG is served as image/svg+xml with a sandbox CSP (no script can run even if opened directly)', /image\/svg\+xml/.test(sec.type || '') && /sandbox/.test(sec.csp || '') && /default-src 'none'/.test(sec.csp || ''), `${sec.type} ${sec.csp}`);
  check('SEC5 a write without the CSRF token is refused; nothing ran', sec.noCsrf === 403 && sec.pwn === undefined, String(sec.noCsrf));

  // ---------------------------------------------------------------- bundled: read-only, saved as a copy
  await page.click(`${S} [data-k=wst-add-open]`); await page.waitForSelector(`${S} [data-k=wst-gallery]`); await wait(500);
  await page.click(`${S} [data-k=wst-add][data-preset="showcase/kettle"]`); await wait(1000);
  await page.click(`${S} [data-k=an-edit]`); await page.waitForSelector(D); await wait(1000);
  const b0 = await E((D) => ({ ro: !document.querySelector(`${D} [data-k=ae-readonly]`).hidden, name: document.querySelector(`${D} [data-k=ae-name]`).value, del: document.querySelector(`${D} [data-k=ae-delete]`).hidden }), D);
  await setRange('speed', 150); await wait(300);
  await page.click(`${D} [data-k=ae-save]`); await wait(1500);
  const b1 = await E((D) => ({ ro: document.querySelector(`${D} [data-k=ae-readonly]`).hidden }), D);
  await page.click(`${D} [data-k=ae-use]`); await wait(1000);
  st = await state();
  const kettleEl = st.def.components.filter((c) => c.type === 'animation').pop();
  check('B1 a bundled animation opens read-only ("my copy"); saving creates your own copy, the element uses the copy, the bundled file is unchanged',
    b0.ro && /my copy/.test(b0.name) && b0.del && b1.ro && /^api\/animations\.php/.test(kettleEl.config.src) && sha('assets/animations/showcase/kettle.svg') === kettle0, JSON.stringify({ b0, b1, src: kettleEl.config.src }));

  // ---------------------------------------------------------------- L · an SVG uploaded before the editor (the asset library)
  const legacy = await E(async () => {
    const fd = new FormData(); fd.append('file', new Blob(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><style>@keyframes s{to{opacity:.2}} rect{animation:s 1s infinite alternate}</style><rect width="10" height="10" fill="#123456"/></svg>'], { type: 'image/svg+xml' }), 'upload');
    fd.append('scope', 'studio-animation');
    const r = await fetch('api/asset_upload.php', { method: 'POST', body: fd, credentials: 'same-origin', headers: { 'X-CSRF-Token': document.querySelector('meta[name="iniqdash-csrf"]').content } }); const d = await r.json();
    await window.IniqAnimation.loadMine();
    const item = window.IniqAnimation.items().find((x) => x.src === d.ref);
    const host = window.IniqAnimation.render({ src: d.ref }, {}); document.body.append(host); await new Promise((res) => setTimeout(res, 700));
    const ok = !!host.shadowRoot.querySelector('rect[fill="#123456"]'); host.remove();
    return { ref: d.ref, listed: !!(item && item.legacy), drawn: ok };
  });
  await page.click(`${D} [data-k=ae-close]`).catch(() => {}); await wait(300);
  await E((ref) => { window.__aeOpen = window.IniqAnimationEditor.open({ src: ref }); }, legacy.ref); await page.waitForSelector(D); await wait(900);
  const lro = await E((D) => !document.querySelector(`${D} [data-k=ae-readonly]`).hidden && document.querySelector(`${D} [data-k=ae-source]`).value.includes('#123456'), D);
  check('L1 an SVG uploaded before the editor still draws, is listed with your animations, and opens read-only (saved as a copy)', /^api\/asset\.php\?id=/.test(legacy.ref) && legacy.listed && legacy.drawn && lro, JSON.stringify({ legacy, lro }));
  await page.click(`${D} [data-k=ae-close]`); await wait(300);

  check('E no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  console.error(e); check('the test ran to the end', false, String(e));
} finally {
  if (B) await B.close(); if (L) await L.close();
}
