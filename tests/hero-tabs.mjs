/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// The IniqDash HOME HERO (a tabbed container: the events and the room spotlight), through the real dashboard:
//   1  the events show a Room button; it switches to the room spotlight
//   2  the room spotlight shows the way back — the Events button, first in its room row, fully inside the card (it used to sit
//      after the scene buttons, where it wrapped out of sight) — and the row still ends with the "+n" rooms button
//   3  the Events button switches back to the events
import { readFileSync } from 'node:fs';
import { start, check } from './lib/harness.mjs';
const T = await start([], { server: false });
const page = await T.page({ width: 1500, height: 950 }); await page.waitForTimeout(1500);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.evaluate((m) => window.editor.setModel(m), JSON.parse(readFileSync('assets/demo/iniq.json', 'utf8'))); await page.waitForTimeout(1500);
const H = '[data-grid-id="home-hero"]';
const active = () => page.evaluate((h) => document.querySelector(`${h} .mtabs__pane:not([hidden])`)?.dataset.tab, H);
const room = await page.$(`${H} button:has-text("Room")`);
const a0 = await active(); if (room) { await room.evaluate((b) => b.click()); await page.waitForTimeout(700); }
const a1 = await active();
check('1 · the events show a Room button that opens the room spotlight', a0 === 'events' && !!room && a1 === 'room', JSON.stringify({ a0, a1, room: !!room }));
const g = await page.evaluate((h) => { const card = document.querySelector(`${h} .iq-rspot`).getBoundingClientRect(), row = [...document.querySelectorAll(`${h} .iq-rspot__tabs button`)];
  const inside = (b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.left >= card.left && r.right <= card.right - 70 && r.top >= card.top && r.bottom <= card.bottom; };
  return { first: row[0] && row[0].matches('[data-events]'), firstIn: row[0] && inside(row[0]), more: row.some((b) => b.matches('[data-more]') && inside(b)), n: row.length }; }, H);
check('2 · the room spotlight shows the Events button first in its row, inside the card; the "+n" rooms button stays in sight', g.first && g.firstIn && g.more, JSON.stringify(g));
await page.$eval(`${H} .iq-rspot__tabs [data-events]`, (b) => b.click()); await page.waitForTimeout(700);
check('3 · the Events button switches back to the events', (await active()) === 'events');
check('no page errors', errors.length === 0, errors.join(' | '));
await T.close?.(); process.exit(0);
