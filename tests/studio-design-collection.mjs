/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE "STUDIO DESIGN" COLLECTION: every Widget Studio library starts with it — created once, EMPTY, the first time the library is read;
// it is an ordinary user collection (rename / delete work), and a user who deletes it never gets it back unasked. A visitor of the hosted
// public demo gets it in their own demo library too.
import { live } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

let L;
try {
  L = await live();
  const c = L.client(); await c.login();
  const lib = async (cl = c) => (await (await cl.send('GET', '/api/studio_widgets.php')).json());
  const a = await lib();
  const sd = (a.collections || []).filter((x) => x.name === 'Studio Design');
  check('a library starts with ONE "Studio Design" collection', a.ok && sd.length === 1, JSON.stringify(a.collections));
  check('…and it is empty (no widget in it)', (a.widgets || []).filter((w) => w.definition.meta.collection === sd[0]?.id).length === 0, JSON.stringify((a.widgets || []).length));
  const b = await lib();
  check('reading the library again does not create a second one', (b.collections || []).filter((x) => x.name === 'Studio Design').length === 1 && b.collections.find((x) => x.name === 'Studio Design').id === sd[0].id,
    JSON.stringify(b.collections));
  const del = await (await c.post('/api/studio_widgets.php', { action: 'delete_collection', id: sd[0].id, mode: 'widgets' })).json();
  const after = await lib();
  check('it is an ordinary collection: deleted by the user, it is NOT created again', del.ok && !(after.collections || []).some((x) => x.name === 'Studio Design'), JSON.stringify({ del, cols: after.collections }));
  await L.close(); L = null;

  // the hosted public demo: a new visitor's own library has it too (next to "My widgets")
  L = await live({ publicDemo: {} });
  const v = L.client();
  let url = '/', r, hops = 0;
  do { r = await v.send('GET', url); url = r.headers.get('location'); hops++; } while (url && hops < 6);
  await r.text();
  const d = await lib(v);
  check('PUBLIC DEMO: a new visitor\'s library holds the empty "Studio Design" collection (beside "My widgets")',
    d.ok && (d.collections || []).some((x) => x.name === 'Studio Design') && (d.collections || []).some((x) => x.name === 'My widgets')
      && (d.widgets || []).filter((w) => w.definition.meta.collection === d.collections.find((x) => x.name === 'Studio Design').id).length === 0, JSON.stringify(d.collections));
} catch (e) {
  check('studio-design-collection test ran', false, e.stack);
} finally {
  if (L) await L.close();
}
console.log('finished');
