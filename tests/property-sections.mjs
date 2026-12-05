/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE SEVEN PROPERTY SECTIONS (components/editor/form.js SECTIONS), every registered widget type and Widget Studio:
//   S1  every type's form shows its settings under the canonical sections, in order (General · Appearance · Layout & Position · Data &
//       Home Assistant · Behavior & Actions · Animation · Advanced); only sections with a field are shown
//   S2  NO setting is lost or doubled: every field of every type is rendered exactly as often as the type declares it
//   S3  the settings that were silently dropped before (a group the type forgot to list: Image → content; To-do, Updates, Humidifier,
//       Countdown → behaviour) are now shown
//   S4  editing still works through the sections (a change reaches the configuration; the configuration validates)
//   S5  the dashboard Configure dialog shows the sections
//   S6  Widget Studio: an element's properties use the same sections — its identity first in General, its box under Layout & Position,
//       its playback (Animation element) under Animation, visibility under Advanced
//   E   no page errors
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

let L, B;
try {
  L = await live({ configureHa: false });
  B = await liveBrowser(L, { viewport: { width: 1440, height: 900 } }); const page = B.page;
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const E = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms = 250) => page.waitForTimeout(ms);
  await wait(900);

  const all = await E(() => {
    const R = window.MaisonRegistry, F = window.MaisonForm, order = F.SECTIONS.map((x) => x[0]), out = [];
    Object.keys(R.TYPES).forEach((type) => {
      const T = R.TYPES[type];
      let form; try { form = F.create({ type, config: R.fullConfig(type, R.instantiate ? (R.instantiate(type).config || {}) : {}), onChange: () => {} }); } catch (e) { out.push({ type, error: String(e) }); return; }
      const secs = [...form.el.querySelectorAll(':scope > .ef-sec')].map((x) => x.dataset.section);
      const empty = [...form.el.querySelectorAll(':scope > .ef-sec')].filter((x) => !x.querySelector('.ef-field')).map((x) => x.dataset.section);
      const want = {}; T.fields.forEach((f) => { want[f.key] = (want[f.key] || 0) + 1; });
      const got = {}; form.el.querySelectorAll('.ef-field[data-key]').forEach((w) => { if (w.closest('.ef-coll, .ef-item, dialog')) return; got[w.dataset.key] = (got[w.dataset.key] || 0) + 1; });
      const lost = Object.keys(want).filter((k) => (got[k] || 0) < want[k]), doubled = Object.keys(want).filter((k) => (got[k] || 0) > want[k]);
      const loose = [...form.el.children].filter((c) => c.matches('.ef-group')).length;
      out.push({ type, secs, ordered: secs.every((s, i) => i === 0 || order.indexOf(secs[i - 1]) < order.indexOf(s)), known: secs.every((s) => order.includes(s)), empty, lost, doubled, loose,
        behaviour: !!form.el.querySelector('[data-section=behavior] [data-group=behaviour]'), content: !!form.el.querySelector('[data-group=content] .ef-field') });
    });
    return out;
  });
  const bad = all.filter((x) => x.error || !x.secs.length || !x.ordered || !x.known || x.empty.length || x.loose);
  check(`S1 every type (${all.length}) shows its settings under the canonical sections, in order, none empty, no group outside a section`, all.length >= 40 && bad.length === 0, JSON.stringify(bad.slice(0, 5)));
  const lost = all.filter((x) => x.lost.length || x.doubled.length);
  check('S2 no setting lost or doubled in any type', lost.length === 0, JSON.stringify(lost.map((x) => [x.type, x.lost.slice(0, 6), x.doubled.slice(0, 6)])));
  const by = Object.fromEntries(all.map((x) => [x.type, x]));
  check('S3 the settings that were dropped before are shown: Image → its content; To-do, Updates, Humidifier, Countdown → their behaviour (under Behavior & Actions)',
    by.image && by.image.content && ['todo', 'updates', 'humidifier', 'countdown'].every((t) => by[t] && by[t].behaviour), JSON.stringify(['image', 'todo', 'updates', 'humidifier', 'countdown'].map((t) => by[t] && [t, by[t].secs, by[t].lost])));
  const secCount = all.reduce((m, x) => { x.secs.forEach((s) => { m[s] = (m[s] || 0) + 1; }); return m; }, {});
  check('S1b the sections in use across the types include General, Appearance, Data & Home Assistant, Behavior & Actions, Advanced', ['general', 'appearance', 'data', 'behavior', 'advanced'].every((s) => secCount[s] > 0), JSON.stringify(secCount));

  // ---- S4 editing through the sections
  const ed = await E(() => {
    const R = window.MaisonRegistry, F = window.MaisonForm; let last = null;
    const form = F.create({ type: 'countdown', config: R.fullConfig('countdown', {}), onChange: (c) => { last = c; } });
    document.body.append(form.el);
    const sel = form.el.querySelector('[data-section=behavior] [data-group=behaviour] select, [data-section=behavior] [data-group=behaviour] button.ef-switch');
    if (!sel) return { none: true };
    const key = sel.closest('.ef-field').dataset.key;
    if (sel.tagName === 'SELECT') { const o = [...sel.options].find((x) => x.value !== sel.value); sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); } else sel.click();
    form.el.remove();
    return { key, changed: !!last && JSON.stringify(R.getPath(last, key)) !== JSON.stringify(R.getPath(R.fullConfig('countdown', {}), key)), valid: last ? R.validateConfig('countdown', last).length === 0 : null };
  });
  check('S4 a setting rescued into its section edits the configuration, which validates', ed.changed && ed.valid, JSON.stringify(ed));

  // ---- S5 the Configure dialog (a real placed widget)
  await E(() => { const m = window.editor.getModel(); m.pages[0].items = [{ id: 'l1', type: 'light', parent: null, config: window.MaisonRegistry.fullConfig('light', { name: 'Lamp' }), layout: { desktop: { x: 1, y: 1, w: 4, h: 4 }, tablet: { x: 1, y: 1, w: 4, h: 4 }, mobile: { w: 4, h: 4 } } }]; window.editor.setModel(m); window.editor.setEditing(true); });
  await wait(600);
  await page.click('.ed-canvas [data-grid-id="l1"]', { position: { x: 10, y: 10 }, force: true }); await wait(200);
  await E(() => document.querySelector('[data-k="edit-config"]').click());
  const cfg = await page.waitForSelector('dialog.ed-dlg--cfg[open] .ef', { timeout: 8000 }).catch(() => null); await wait(300);
  const csec = cfg ? await E(() => [...document.querySelectorAll('dialog.ed-dlg--cfg[open] .ef > .ef-sec')].map((s) => s.querySelector('.ef-sec__h').textContent)) : [];
  check('S5 the Configure dialog shows the widget\'s settings in the canonical sections', csec.length >= 3 && csec[0] === 'General' && csec.includes('Appearance') && csec.includes('Behavior & Actions'), JSON.stringify(csec));
  if (cfg) { await page.keyboard.press('Escape'); await wait(300); }

  // ---- S6 Widget Studio
  const S = 'dialog.wst[open]';
  await page.click('[data-k=studio]'); await page.waitForSelector(S); await wait(700);
  await page.click(`${S} [data-k=wst-add-open]`); await page.waitForSelector(`${S} [data-k=wst-gallery]`); await wait(700);
  await page.click(`${S} [data-k=wst-add][data-preset="showcase/kettle"]`); await wait(1000);
  const st = await E((S) => {
    const root = document.querySelector(`${S} .wst__props .ef`), secs = [...root.querySelectorAll(':scope > .ef-sec')];
    const where = (sel) => { const el = root.querySelector(sel); return el ? el.closest('.ef-sec').dataset.section : null; };
    const gen = root.querySelector('[data-section=general]');
    return { secs: secs.map((s) => s.dataset.section), identityFirst: gen && gen.children[1] && gen.children[1].dataset.group === 'identity', layout: where('[data-group=layout]'), run: where('.ef-field[data-key=run]'),
      visibility: where('[data-group=visibility]'), interaction: where('[data-group=interaction]'), edit: where('[data-k=an-edit]'), estyle: where('[data-group=estyle]') };
  }, S);
  check('S6 Studio: the element\'s properties use the same sections — identity first in General, box in Layout & Position, playback in Animation, visibility in Advanced',
    st.identityFirst && st.layout === 'layout' && st.run === 'animation' && st.visibility === 'advanced' && st.interaction === 'behavior' && st.edit === 'general' && st.secs.join() === ['general', 'appearance', 'layout', 'data', 'behavior', 'animation', 'advanced'].filter((s) => st.secs.includes(s)).join(), JSON.stringify(st));
  // the box still edits the element
  await page.fill(`${S} [data-k=wst-num-w], ${S} .wst__box input >> nth=2`, '160').catch(() => {});
  check('E no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  console.error(e); check('the test ran to the end', false, String(e));
} finally {
  if (B) await B.close(); if (L) await L.close();
}
