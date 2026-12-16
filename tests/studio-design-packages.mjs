/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// WIDGET STUDIO DESIGN PACKAGES (server/StudioPackages.php, api/studio_widgets.php): a design as ONE ZIP — install, reinstall, update in
// place (same widget id: dashboards follow), downgrade refused, engine requirement, bundled pictures, refused packages (code, traversal,
// invalid definitions — nothing half-written), safe removal (refused while placed; unrelated widgets untouched), export → install again,
// and the hosted demo refusing installs. Uses a real design package (tests/lib/design.mjs: the example Climate Card, or IQ_DESIGN).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { live } from './lib/live.mjs';
import { check } from './lib/harness.mjs';
import { designPackage } from './lib/design.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'iq-designpkg-'));
const D = designPackage(ROOT, TMP), DD = D.def;
const THERMO = D.zip;
const manifest0 = JSON.parse(execFileSync('unzip', ['-p', THERMO, 'iniqdash-design.json'], { encoding: 'utf8' }));
// a tiny valid PNG (1 × 1)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/** a package ZIP from { 'name': string | Buffer } */
let n = 0;
function zipOf(files) {
  const d = fs.mkdtempSync(path.join(TMP, 'z')), out = path.join(TMP, `p${++n}.zip`);
  for (const [f, v] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), v); }
  execFileSync('zip', ['-X', '-q', '-r', out, '.'], { cwd: d });
  return out;
}
const man = (pkg, widgets, extra = {}) => JSON.stringify({ format: 'iniqdash-studio-widgets', version: 2, package: { id: 'test.design', name: 'Test design', version: '1.0.0', requires: { studioEngine: 2 }, ...pkg },
  collection: 'Studio Design', widgets, ...extra });
const thermoDef = (title) => { const d = structuredClone(manifest0.widgets[0].definition); if (title) d.components.find((c) => c.name === 'Title').config.text = title; return d; };

let L;
try {
  L = await live();
  const c = L.client(); await c.login();
  const lib = async () => (await (await c.send('GET', '/api/studio_widgets.php?usage=1')).json());
  const install = async (file, { reinstall = false, token = c.csrf } = {}) => {
    const fd = new FormData();
    fd.append('action', 'install_package'); if (reinstall) fd.append('reinstall', '1');
    fd.append('package', new Blob([fs.readFileSync(file)], { type: 'application/zip' }), path.basename(file));
    const r = await c.send('POST', '/api/studio_widgets.php', { headers: { Origin: L.base, ...(token ? { 'X-CSRF-Token': token } : {}) }, body: fd });
    return { status: r.status, ...(await r.json().catch(() => ({}))) };
  };
  const api = async (body) => { const r = await c.post('/api/studio_widgets.php', body); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };

  const a = await lib();
  check('the library reports the Widget Studio engine (4) and that packages can be installed', a.engine === 4 && a.packages_available === true && Array.isArray(a.packages) && a.packages.length === 0, JSON.stringify({ e: a.engine, p: a.packages }));

  // ---- an UNRELATED widget of the user, which nothing below may touch
  const mine = thermoDef(); mine.meta = { ...mine.meta, name: 'My own widget', collection: a.collections.find((x) => x.name === 'Studio Design').id };
  const own = (await api({ action: 'save', id: null, definition: mine })).widget;

  // ---- INSTALL
  const noCsrf = await install(THERMO, { token: '' });
  check('an install without the CSRF token is refused', noCsrf.status === 403 && !(await lib()).packages.length, JSON.stringify(noCsrf));
  const i1 = await install(THERMO);
  const b = await lib();
  const th = b.widgets.find((w) => w.id === i1.widgets?.[0]?.id);
  const sd = b.collections.find((x) => x.name === 'Studio Design');
  check(`INSTALL: the ${D.name} package installs one widget`, i1.ok && i1.action === 'installed' && i1.package.id === D.id && i1.package.version === D.version && i1.widgets.length === 1, JSON.stringify(i1));
  check('…an ordinary, editable Studio widget in the "Studio Design" collection (no second collection made)', th && th.definition.meta.collection === sd.id && b.collections.filter((x) => x.name === 'Studio Design').length === 1, JSON.stringify(th && th.definition.meta));
  check(`…with the whole design: ${D.components} elements, its entity slot, properties, copy settings and smallest size`, th && th.definition.components.length === D.components && th.definition.slots.length === DD.slots.length && th.definition.properties.length === DD.properties.length
    && th.definition.settings.length === DD.settings.length && th.definition.canvas.minScale === DD.canvas.minScale && th.definition.canvas.w === DD.canvas.w, JSON.stringify(th && th.definition.canvas));
  check('…and the package is listed with its version, engine requirement and widget', b.packages.length === 1 && b.packages[0].version === D.version && b.packages[0].requires.studioEngine === 2 && b.packages[0].widgets[0].key === D.key && b.packages[0].widgets[0].id === th.id,
    JSON.stringify(b.packages));

  // ---- the same version again: asked, then reinstalled IN PLACE
  const again = await install(THERMO);
  check('the same version again is refused unless asked (409 already_installed)', again.status === 409 && again.error === 'already_installed' && again.installed === D.version, JSON.stringify(again));
  const re = await install(THERMO, { reinstall: true });
  check('…and reinstalled on request: the SAME widget id', re.ok && re.action === 'reinstalled' && re.widgets[0].id === th.id && (await lib()).widgets.length === b.widgets.length, JSON.stringify(re));

  // ---- place it on a dashboard (and the user's own widget too)
  const item = (id, wid) => ({ id, type: 'studio', config: { definition: wid, entities: {} }, layout: { desktop: { x: 1, y: 1, w: 4, h: 11 }, tablet: { x: 1, y: 1, w: 4, h: 11 }, mobile: { w: 4, h: 11 } } });
  const dash = { version: 3, app: { id: 'u', startPage: 'p', navigation: {} }, pages: [{ id: 'p', name: 'P', nav: true, items: [item('t1', th.id), item('o1', own.id)] }] };
  const dc = await (await c.post('/api/dashboards.php', { action: 'create', name: 'Climate', dashboard: dash })).json();
  check(`a dashboard places the installed ${D.name}`, dc.ok, JSON.stringify(dc).slice(0, 200));

  // ---- UPDATE to the next minor version: in place, dashboards follow
  const NEXT = D.version.replace(/^(\d+)\.(\d+)\.\d+$/, (_, a, b) => `${a}.${Number(b) + 1}.0`);
  const v11 = zipOf({ 'iniqdash-design.json': JSON.stringify({ ...manifest0, package: { ...manifest0.package, version: NEXT }, widgets: [{ key: D.key, definition: thermoDef('Climate') }] }) });
  const up = await install(v11);
  const c2 = await lib();
  const th2 = c2.widgets.find((w) => w.id === th.id);
  check(`UPDATE ${D.version} → ${NEXT}: updated in place (same widget id, a new revision, the new design)`, up.ok && up.action === 'updated' && up.from === D.version && th2 && th2.revision > th.revision
    && th2.definition.components.find((x) => x.name === 'Title').config.text === 'Climate' && c2.packages[0].version === NEXT, JSON.stringify(up));
  check('…the dashboard still places it (usage unchanged), and the user\'s own widget is untouched', (c2.usage[th.id] || []).length === 1 && c2.widgets.find((w) => w.id === own.id).revision === own.revision, JSON.stringify(c2.usage));
  const down = await install(THERMO);
  check(`DOWNGRADE ${NEXT} → ${D.version} is refused (409 downgrade)`, down.status === 409 && down.error === 'downgrade' && down.installed === NEXT, JSON.stringify(down));
  const eng = await install(zipOf({ 'iniqdash-design.json': JSON.stringify({ ...manifest0, package: { ...manifest0.package, version: '2.0.0', requires: { studioEngine: 5 } } }) }));
  check('a package needing a NEWER engine is refused (engine_too_old, required 5, current 4)', eng.status === 409 && eng.error === 'engine_too_old' && eng.required === 5 && eng.current === 4, JSON.stringify(eng));

  // ---- REFUSED PACKAGES: nothing is written
  const count0 = (await lib()).widgets.length;
  const bad = {
    'a PHP file (code is never accepted)': zipOf({ 'iniqdash-design.json': man({}, [{ key: 'x', definition: thermoDef() }]), 'evil.php': '<?php echo 1;' }),
    'a script under assets/': zipOf({ 'iniqdash-design.json': man({}, [{ key: 'x', definition: thermoDef() }]), 'assets/x.js': 'alert(1)' }),
    'no manifest': zipOf({ 'README.md': 'hello' }),
    'a wrong format': zipOf({ 'iniqdash-design.json': JSON.stringify({ format: 'something', version: 2 }) }),
    'a bad version string': zipOf({ 'iniqdash-design.json': man({ version: '1.0' }, [{ key: 'x', definition: thermoDef() }]) }),
    'an invalid definition': zipOf({ 'iniqdash-design.json': man({}, [{ key: 'x', definition: { ...thermoDef(), canvas: { w: 5, h: 5 } } }]) }),
    'a picture that is not a picture': zipOf({ 'iniqdash-design.json': man({}, [{ key: 'x', definition: thermoDef() }]), 'assets/fake.png': '<?php system($_GET[1]);' }),
    'a picture the package does not contain': zipOf({ 'iniqdash-design.json': man({}, [{ key: 'x', definition: { ...thermoDef(), components: [...thermoDef().components, { id: 'img-1', name: 'Pic', type: 'image-overlay', x: 0, y: 0, w: 50, h: 50, config: { image: 'package:assets/missing.png' }, data: {} }] } }]) }),
  };
  for (const [what, f] of Object.entries(bad)) {
    const r = await install(f);
    check(`REFUSED: ${what} (${r.error})`, !r.ok && r.status >= 400 && r.status < 500, JSON.stringify(r));
  }
  const notZip = path.join(TMP, 'not.zip'); fs.writeFileSync(notZip, 'just text, not a zip file at all');
  const nz = await install(notZip);
  check('REFUSED: a file that is not a ZIP', nz.status === 400 && nz.error === 'not_a_package', JSON.stringify(nz));
  // a traversal entry name, written by hand (zip tools refuse to make one)
  const trav = path.join(TMP, 'trav.zip');
  execFileSync('python3', ['-I', '-c', `import zipfile,sys\nz=zipfile.ZipFile(sys.argv[1],'w')\nz.writestr('iniqdash-design.json', sys.argv[2])\nz.writestr('assets/../../../evil.png', 'x')\nz.close()`, trav, man({}, [{ key: 'x', definition: thermoDef() }])]);
  const tr = await install(trav);
  const after = await lib();
  check('REFUSED: a path-traversal entry (assets/../../../evil.png)', tr.status === 400 && tr.error === 'not_a_package', JSON.stringify(tr));
  check('…and none of the refused packages wrote a widget or a registry entry', after.widgets.length === count0 && after.packages.length === 1, JSON.stringify({ n: after.widgets.length, count0, p: after.packages.map((p) => p.id) }));

  // ---- BUNDLED PICTURES: stored like uploads, referenced through the asset endpoint
  const picDef = thermoDef(); picDef.meta = { ...picDef.meta, name: 'Picture card' };
  picDef.components = [{ id: 'image-overlay-1', name: 'Photo', type: 'image-overlay', x: 0, y: 0, w: 298, h: 200, config: { image: 'package:assets/photo.png', fit: 'cover' }, data: {} }, ...picDef.components];
  const pk = await install(zipOf({ 'iniqdash-design.json': man({ id: 'test.picture', name: 'Picture card' }, [{ key: 'card', definition: picDef }]), 'assets/photo.png': PNG, 'README.md': '# Picture card' }));
  const d = await lib();
  const pw = d.widgets.find((w) => w.id === pk.widgets?.[0]?.id);
  const ref = pw && pw.definition.components[0].config.image;
  const img = ref ? await c.send('GET', `/${ref}`) : null;
  check('BUNDLED PICTURE: installed and pointed at the stored picture (api/asset.php?id=…), served as an image', pk.ok && /^api\/asset\.php\?id=[0-9a-f]{32}$/.test(ref || '') && img && img.status === 200 && /^image\/png/.test(img.headers.get('content-type') || ''),
    JSON.stringify({ pk, ref, s: img && img.status }));

  // ---- EXPORT → a package ZIP with its picture; the exported design installs again elsewhere
  const ex = await c.post('/api/studio_widgets.php', { action: 'export_package', ids: [pw.id] });
  const exZip = path.join(TMP, 'export-pic.zip'); fs.writeFileSync(exZip, Buffer.from(await ex.arrayBuffer()));
  const exList = execFileSync('unzip', ['-Z1', exZip], { encoding: 'utf8' }).trim().split('\n');
  const exMan = JSON.parse(execFileSync('unzip', ['-p', exZip, 'iniqdash-design.json'], { encoding: 'utf8' }));
  check('EXPORT: a ZIP (application/zip) named <id>-<version>, with the manifest and the picture', ex.status === 200 && /application\/zip/.test(ex.headers.get('content-type')) && /test\.picture-1\.0\.0\.iniqdash-design\.zip/.test(ex.headers.get('content-disposition'))
    && exList.includes('iniqdash-design.json') && exList.some((f) => /^assets\/[0-9a-f]{32}\.png$/.test(f)), JSON.stringify(exList));
  check('…its manifest names the package, the engine and the picture as package:assets/…', exMan.version === 2 && exMan.package.id === 'test.picture' && exMan.package.requires.studioEngine === 4
    && /^package:assets\/[0-9a-f]{32}\.png$/.test(exMan.widgets[0].definition.components[0].config.image), JSON.stringify(exMan.package));
  const exT = await c.post('/api/studio_widgets.php', { action: 'export_package', ids: [th.id] });
  const exThermo = path.join(TMP, 'export-thermo.zip'); fs.writeFileSync(exThermo, Buffer.from(await exT.arrayBuffer()));
  const exTMan = JSON.parse(execFileSync('unzip', ['-p', exThermo, 'iniqdash-design.json'], { encoding: 'utf8' }));
  check(`EXPORT of the installed design keeps its package identity and version (${D.id} ${NEXT}, key "${D.key}")`, exTMan.package.id === D.id && exTMan.package.version === NEXT && exTMan.widgets[0].key === D.key
    && exTMan.widgets[0].definition.components.length === D.components, JSON.stringify(exTMan.package));

  // ---- SAFE REMOVAL
  const r1 = await api({ action: 'remove_package', id: D.id });
  const e1 = await lib();
  check('REMOVE while a dashboard places it: refused (409 in_use, the dashboard named) and nothing removed', r1.status === 409 && r1.error === 'in_use' && r1.widgets[0].dashboards[0].name === 'Climate'
    && e1.widgets.some((w) => w.id === th.id) && e1.packages.some((p) => p.id === D.id), JSON.stringify(r1));
  // the dashboard drops the design (keeps the user's own widget)
  const de = await (await c.send('GET', `/api/dashboards.php?id=${dc.entry.id}`)).json();
  const dd = de.dashboard; dd.pages[0].items = dd.pages[0].items.filter((x) => x.id !== 't1');
  const ds = await (await c.post('/api/dashboards.php', { action: 'save', id: dc.entry.id, revision: de.revision, dashboard: dd })).json();
  const r2 = await api({ action: 'remove_package', id: D.id });
  const e2 = await lib();
  check('REMOVE once no dashboard places it: its widget is deleted, the package unlisted', ds.ok && r2.ok && r2.deleted.includes(th.id) && !e2.widgets.some((w) => w.id === th.id) && !e2.packages.some((p) => p.id === D.id), JSON.stringify(r2));
  check('…UNRELATED widgets are untouched: the user\'s own widget, the other package, the collection', e2.widgets.some((w) => w.id === own.id && w.revision === own.revision) && e2.widgets.some((w) => w.id === pw.id)
    && e2.collections.some((x) => x.id === sd.id), JSON.stringify(e2.widgets.map((w) => w.definition.meta.name)));
  const r3 = await api({ action: 'remove_package', id: 'test.picture' });
  const img2 = await c.send('GET', `/${ref}`);
  check('REMOVE of a package with a picture also removes its picture (no longer served)', r3.ok && r3.assets.length === 1 && img2.status === 404, JSON.stringify({ r3, s: img2.status }));
  const r4 = await api({ action: 'remove_package', id: D.id });
  check('removing a package that is not installed: 404 not_found', r4.status === 404 && r4.error === 'not_found', JSON.stringify(r4));

  // ---- RE-INSTALL from the exported ZIP (the round trip)
  const ri = await install(exThermo);
  const f = await lib();
  check(`RE-INSTALL from the exported ZIP: ${D.id} ${NEXT} installed again, the full design`, ri.ok && ri.action === 'installed' && ri.package.version === NEXT && f.widgets.find((w) => w.id === ri.widgets[0].id).definition.components.length === D.components,
    JSON.stringify(ri));
  // ---- BOTH EDITIONS: the Home Assistant edition reads and writes packages in the browser (ha/frontend/src/packages.js) — it reads
  // this edition's ZIP, and a package it writes installs here unchanged. The public standalone repository has no ha/ folder (the
  // Home Assistant edition is published on its own), so this cross-check runs where both editions are present.
  if (!fs.existsSync(path.join(ROOT, 'ha/frontend/src/packages.js'))) console.log('skip HA edition cross-check: no ha/ folder in this repository');
  else {
    const HP = await import(path.join(ROOT, 'ha/frontend/src/packages.js'));
    const rd = await HP.readPackage(new Blob([fs.readFileSync(THERMO)]));
    check('HA edition: reads this edition\'s design package (manifest, widgets)', rd.ok && rd.manifest.package.id === D.id && rd.manifest.widgets.length === 1, JSON.stringify({ ok: rd.ok, e: rd.error }));
    const { manifest, filename } = HP.packageManifest([{ id: 'w0000000000000001', definition: thermoDef('From Home Assistant') }], { pkg: { id: 'ha.export-test', name: 'From HA', version: '1.0.0' }, colName: 'HA designs' });
    const hz = path.join(TMP, filename);
    fs.writeFileSync(hz, Buffer.from(await HP.buildZip([[HP.MANIFEST, `${JSON.stringify(manifest, null, 4)}\n`]]).arrayBuffer()));
    const hi = await install(hz);
    check('HA edition: a package it exports installs in the standalone edition', hi.ok && hi.action === 'installed' && hi.package.id === 'ha.export-test' && hi.widgets.length === 1, JSON.stringify(hi).slice(0, 300));
    const back = await HP.readPackage(new Blob([fs.readFileSync(hz)]));
    check('HA edition: reads back the package it wrote', back.ok && back.manifest.widgets[0].definition.meta.name === manifest.widgets[0].definition.meta.name, JSON.stringify({ ok: back.ok }));
    await api({ action: 'remove_package', id: 'ha.export-test' });
  }


  await L.close(); L = null;

  // ---- the hosted public demo: installing packages is refused
  L = await live({ publicDemo: {} });
  const v = L.client();
  let url = '/', r, hops = 0;
  do { r = await v.send('GET', url); url = r.headers.get('location'); hops++; } while (url && hops < 6);
  const page = await r.text();
  const tok = /name="iniqdash-csrf" content="([^"]+)"/.exec(page)?.[1] || '';
  const dl = await (await v.send('GET', '/api/studio_widgets.php')).json();
  const fd = new FormData(); fd.append('action', 'install_package'); fd.append('package', new Blob([fs.readFileSync(THERMO)]), 'x.zip');
  const dr = await v.send('POST', '/api/studio_widgets.php', { headers: { Origin: L.base, 'X-CSRF-Token': tok }, body: fd });
  check('PUBLIC DEMO: packages are not offered and an install is refused (403)', dl.packages_available === false && dr.status === 403, JSON.stringify({ a: dl.packages_available, s: dr.status }));
} catch (e) {
  check('studio-design-packages test ran', false, e.stack);
} finally {
  if (L) await L.close();
  fs.rmSync(TMP, { recursive: true, force: true });
}
console.log('finished');
