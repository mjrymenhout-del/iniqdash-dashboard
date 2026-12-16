/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// WIDGET STUDIO — DETAILS AND POPUPS from a placed copy (the same design opens Home Assistant's more-info and its card popup in the
// Home Assistant edition: ha/tests/bench):
//   an element set to "On tap: Show details" opens Entity Details of ITS entity · "Open the popup" opens the popup chosen for the copy's
//   gestures · the copy's own Tap / Double tap / Long press run popup / details · a press on the element never also runs the card's tap ·
//   the server accepts { open: details | popup } and refuses anything else
import { live, liveBrowser } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const def = {
  schema: 2, meta: { name: 'Open test', collection: 'iniqdash', category: 'time', icon: 'mdi:lightbulb' }, canvas: { w: 240, h: 160 },
  slots: [{ id: 's0000b001', label: 'Light', family: 'light' }],
  components: [
    { id: 'shape-1', name: 'Card', type: 'shape', x: 0, y: 0, w: 240, h: 160, config: { shape: 'rounded', fill: '#2a3550' }, data: {} },
    { id: 'text-1', name: 'Details', type: 'text', x: 16, y: 16, w: 100, h: 40, config: { text: 'Details' }, data: {}, tap: { open: 'details' } },
    { id: 'text-2', name: 'Popup', type: 'text', x: 124, y: 16, w: 100, h: 40, config: { text: 'Popup' }, data: {}, tap: { open: 'popup' } }],
};
const t = (id, text, y) => ({ id, type: 'text', parent: null, config: { variant: 'text', primary: text }, layout: { desktop: { x: 1, y, w: 6, h: 2 } } });

let L, B;
try {
  L = await live();
  const me = L.client(); await me.login();
  // the server: { open } is accepted only as details / popup
  const put = async (d) => (await me.post('/api/studio_widgets.php', { action: 'save', definition: d })).json();
  const ok = await put(def);
  const bad = await put({ ...def, components: def.components.map((c) => (c.id === 'text-1' ? { ...c, tap: { open: 'url' } } : c)) });
  const both = await put({ ...def, components: def.components.map((c) => (c.id === 'text-1' ? { ...c, tap: { open: 'popup', page: 'home' } } : c)) });
  check('server: tap { open: details | popup } saved; { open: url } and { open, page } refused', ok.ok && !bad.ok && !both.ok, JSON.stringify([ok, bad.error, both.error]));
  const wid = (ok.widget || ok.entry || {}).id;
  const item = { id: 'st', type: 'studio', parent: null, config: { definition: wid, entities: { s0000b001: 'light.kitchen' },
    interactions: { longPress: { action: 'popup', popup: 'pop' }, doubleTap: { action: 'details' } } }, layout: { desktop: { x: 1, y: 1, w: 6, h: 4 } } };
  const dash = { version: 3, app: { id: 's', startPage: 'home', navigation: {} }, pages: [{ id: 'home', name: 'Home', nav: true, items: [item] }],
    popups: [{ id: 'pop', name: 'Pop', items: [t('pt', 'In the popup', 1)] }] };
  const created = await (await me.post('/api/dashboards.php', { action: 'create', name: 'Open', dashboard: dash })).json();
  if (!created.ok) throw new Error(JSON.stringify(created));
  const saved = (await (await me.send('GET', `/api/dashboards.php?id=${created.entry.id}`)).json()).dashboard;
  check('the copy keeps its gestures when saved', JSON.stringify(saved.pages[0].items[0].config.interactions) === JSON.stringify(item.config.interactions), JSON.stringify(saved.pages[0].items[0].config));

  B = await liveBrowser(L, { viewport: { width: 1280, height: 800 } });
  const p = B.page, E = (fn, a) => p.evaluate(fn, a), wait = (ms) => p.waitForTimeout(ms);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${L.base}/?d=${created.entry.id}`); await p.waitForFunction(() => window.editor && window.editor.viewing(), null, { timeout: 20000 }); await wait(1500);
  await E(() => { window.__acts = []; document.addEventListener('maison:action', (e) => window.__acts.push(e.detail.action && (e.detail.action.type + (e.detail.action.entity ? ':' + e.detail.action.entity : ''))), true); });
  const popOpen = () => E(() => [...document.querySelectorAll('.ed-screen *, body *')].some((n) => n.textContent === 'In the popup' && n.offsetParent));
  // the open Entity Details surface, and the entity it shows (its title is the entity's name)
  const det = () => E(() => { const d = window.editor.details(); if (!d.current) return null; const t = [...document.querySelectorAll('.mpop__title')].pop(); return (t && t.textContent.trim()) || 'open'; });
  const el = (cid) => p.locator(`[data-grid-id="st"] .stw__c[data-cid="${cid}"]`);
  // 1 · element: Show details
  await el('text-1').click(); await wait(900);
  const d1 = await det(), a1 = await E(() => window.__acts.slice());
  check('element "Show details": Entity Details of its entity (Kitchen); one action only (no card tap)', d1 === 'Kitchen' && a1.join() === 'details:light.kitchen', `${d1} ${a1}`);
  await E(() => window.editor.closeDetails()); await wait(500);
  // 2 · element: Open the popup → the popup chosen for the copy's gestures (long press here)
  await E(() => { window.__acts = []; }); await el('text-2').click(); await wait(900);
  check('element "Open the popup": the copy\'s popup ("Pop") opens', await popOpen() && (await E(() => window.__acts.slice())).join() === 'popup', JSON.stringify(await E(() => window.__acts)));
  await p.keyboard.press('Escape'); await wait(600);
  // 3 · the copy's own gestures: long press → popup · double tap → details
  const box = await p.locator('[data-grid-id="st"]').boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height - 20); await p.mouse.down(); await wait(800); await p.mouse.up(); await wait(900);
  check('the copy\'s Long press → its popup', await popOpen());
  await p.keyboard.press('Escape'); await wait(600);
  await p.mouse.dblclick(box.x + box.width / 2, box.y + box.height - 20); await wait(900);
  check('the copy\'s Double tap → Entity Details of its first entity', (await det()) === 'Kitchen', String(await det()));
  await E(() => window.editor.closeDetails());
  // 4 · no popup chosen: "Open the popup" shows details instead
  const m = structuredClone(saved); m.pages[0].items[0].config.interactions = {};
  const cur = await (await me.send('GET', `/api/dashboards.php?id=${created.entry.id}`)).json();
  await me.post('/api/dashboards.php', { action: 'save', id: created.entry.id, revision: cur.revision, dashboard: m });
  await p.reload(); await p.waitForFunction(() => window.editor && window.editor.viewing(), null, { timeout: 20000 }); await wait(1500);
  await el('text-2').click(); await wait(900);
  check('no popup chosen: "Open the popup" shows Entity Details instead', (await det()) === 'Kitchen', String(await det()));
  check('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) { check('studio-open ran', false, String(e && e.stack || e)); }
finally { if (B) await B.close(); if (L) await L.close(); }
console.log('finished');
