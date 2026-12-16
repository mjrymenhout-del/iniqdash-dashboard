/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE HOSTED PUBLIC DEMO (server/Demo.php) through the REAL server, as anonymous visitors would use it — no browser needed here
// (tests/public-demo-ui.mjs drives the real interface). A fake Home Assistant records every request it receives (none expected); a demo
// pointed at another installation's private folder (an account + a Home Assistant token in it) must refuse to run.
//   A  isolation: visitor A changes dashboards, Widget Studio, devices, an image, settings → visitor B sees the untouched demo; B cannot
//      reach A's dashboard, image or widget by naming its id
//   B  persistence: A's work is there on the next request and after a new page load
//   C  extension: + extend each time, never past the maximum; the work is unchanged
//   D  reset: a fresh demo (new session, new data), the old one gone, its token refused; another visitor unchanged
//   E  expiry: refused on every request, the "ended" page, never silently revived, a new demo on request
//   F  cleanup: removes ended demos only (re-checked under the lock), also while another demo is extended and saved
//   G  security: cookies required, session fixation, invalid ids, traversal, CSRF, Home Assistant settings, uploads, limits, rate limits,
//      busy, open redirects, the cron URL, the template never changes
//   I  a normal installation: login, no demo endpoint, nothing anonymous
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { live, ROOT } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const TEMPLATE = path.join(ROOT, 'assets/demo/iniq.json');
const templateHash = sha(TEMPLATE);
const appFiles = () => execFileSync('git', ['-C', ROOT, 'status', '--porcelain', '--untracked-files=all', '--', 'assets', 'widgets', 'server', 'api', 'components'], { encoding: 'utf8' });
const appBefore = appFiles();

/** a new anonymous visitor: the first page load (cookie check → a new demo → the app) */
async function visit(L, { headers = {} } = {}) {
  const c = L.client({ headers });
  let url = '/', r, hops = 0;
  do { r = await c.send('GET', url); url = r.headers.get('location'); hops++; } while (url && hops < 6);
  const html = await r.text();
  const csrf = /name="iniqdash-csrf" content="([^"]+)"/.exec(html)?.[1] || '';
  const post = (u, body, extra = {}) => c.send('POST', u, { headers: { 'Content-Type': 'application/json', Origin: L.base, 'X-CSRF-Token': csrf, ...extra }, body: JSON.stringify(body) });
  const get = async (u) => { const x = await c.send('GET', u); return { status: x.status, demo: x.headers.get('x-iniqdash-demo'), json: await x.json().catch(() => null) }; };
  return { c, r, html, csrf, post, get, status: r.status };
}
const visitors = (L) => (fs.existsSync(path.join(L.priv, 'demo/visitors')) ? fs.readdirSync(path.join(L.priv, 'demo/visitors')) : []);
const cleanupCli = (L, cfg, cmd = 'cleanup') => JSON.parse(execFileSync('php', [path.join(ROOT, 'server/demo-cleanup.php'), cmd],
  { encoding: 'utf8', env: { ...process.env, INIQDASH_PRIVATE: L.priv, INIQDASH_PUBLIC_DEMO: JSON.stringify({ ...cfg, enabled: true }) } }));

let L;
try {
  /* ================================================================ A · B · G (most) on a demo with ordinary settings */
  const CFG = { upload_max_kb: 64, max_uploads: 2, max_dashboards: 4, max_studio_widgets: 10 };   // (7 of them: the Showcase's bundled widgets)
  L = await live({ publicDemo: CFG });

  // ---- G: cookies are needed; a client without them never gets a demo
  {
    const raw = await fetch(`${L.base}/`, { redirect: 'manual', headers: { 'X-Forwarded-Proto': 'https' } });
    const again = await fetch(`${L.base}/?c=1`, { redirect: 'manual', headers: { 'X-Forwarded-Proto': 'https' } });
    const page = await again.text();
    check('G · a client WITHOUT cookies (a crawler, a link preview) is sent through the cookie check and gets a "cookies needed" page — no demo is created',
      raw.status === 302 && /\?c=1$/.test(raw.headers.get('location')) && /data-kind="cookies"/.test(page) && visitors(L).length === 0, `${raw.status} ${visitors(L).length}`);
    const robots = await (await fetch(`${L.base}/robots.txt`, { headers: { 'X-Forwarded-Proto': 'https' } })).text();
    check('G · robots.txt asks crawlers to stay out of the demo', /Disallow: \//.test(robots), robots);
  }

  // ---- the first visit
  const t0 = Date.now();
  const A = await visit(L);
  const createdMs = Date.now() - t0;
  const dashA = (await A.get('/api/dashboards.php')).json;
  check('a first visit opens the app straight away — no login, no wizard: the official demo is the default dashboard (Home … Security)',
    A.status === 200 && /iniqdash-demo-session/.test(A.html) && !/login/.test(A.r.url) && dashA.dashboards.length === 1 && dashA.settings.default === dashA.dashboards[0].id,
    JSON.stringify({ s: A.status, d: dashA && dashA.dashboards }));
  const fullA = (await A.get(`/api/dashboards.php?id=${dashA.settings.default}`)).json;
  const template = JSON.parse(fs.readFileSync(TEMPLATE, 'utf8'));
  // (the Showcase's copies point at the visitor's own installed Studio widgets instead of the template's bundle keys)
  const noDefs = (d) => JSON.stringify(d, (k, v) => (k === 'definition' && typeof v === 'string' ? 'W' : v));
  const studioA0 = (await A.get('/api/studio_widgets.php')).json;
  check('…its pages are the IniqDash demo\'s: Home, Lights, Climate, Rooms, Meters, Security and the Showcase (a copy of the template), its seven appliance widgets in the visitor\'s own Widget Studio',
    JSON.stringify(fullA.dashboard.pages.map((p) => p.id)) === JSON.stringify(['home', 'lights', 'climate', 'rooms', 'meters', 'security', 'security-alerts', 'showcase'])
    && noDefs(fullA.dashboard) === noDefs(template) && studioA0.widgets.length === 7
    && fullA.dashboard.pages.find((p) => p.id === 'showcase').items.filter((i) => i.type === 'studio').every((i) => studioA0.widgets.some((w) => w.id === i.config.definition)),
    `${fullA.dashboard.pages.map((p) => p.id).join()} · ${studioA0.widgets.length} widgets`);
  const metaTag = JSON.parse(/name="iniqdash-demo-session" content="([^"]+)"/.exec(A.html)[1].replace(/&quot;/g, '"'));
  check('the page carries the session\'s times as the SERVER counts them: 60 minutes now, at most 4 hours in total',
    metaTag.active && metaTag.expires - metaTag.now <= 3600 && metaTag.expires - metaTag.now >= 3598 && metaTag.maxEnd - metaTag.created === 4 * 3600 && metaTag.canExtend, JSON.stringify(metaTag));

  const B = await visit(L);
  check('A and B: two visitors, two separate demo folders, two different sessions', visitors(L).length === 2 && A.c.jar['__Host-iniqdash'] !== B.c.jar['__Host-iniqdash'], visitors(L).join());

  // ---- A changes everything a visitor can change
  const m = structuredClone(fullA.dashboard);
  const home = m.pages.find((p) => p.id === 'home');
  const removed = home.items.splice(0, 2).map((i) => i.id);
  m.app.theme = { ...(m.app.theme || {}), tokens: { ...((m.app.theme || {}).tokens || {}), accent: '#00ff88' } };
  let r = await A.post('/api/dashboards.php', { action: 'save', id: fullA.id, revision: fullA.revision, dashboard: m });
  const savedA = await r.json();
  r = await A.post('/api/dashboards.php', { action: 'create', name: 'My own page', dashboard: m });
  const secondA = await r.json();
  r = await A.post('/api/dashboards.php', { action: 'settings', editButton: 'always' });
  // a real Widget Studio definition (the room card of the test fixtures), named for visitor A, in IniqDash's own collection
  const def = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/maison-demo.widgets.json'), 'utf8')).widgets[0].definition;
  def.meta = { ...def.meta, name: 'Visitor A design', collection: 'iniqdash' };
  r = await A.post('/api/studio_widgets.php', { action: 'save', id: null, definition: def });
  const studioA = await r.json();
  r = await A.post('/api/ha_call.php', { entity: 'light.demo_kitchen_main', action: 'toggle' });
  const stA = (await A.get('/api/ha_states.php?ids=light.demo_kitchen_main')).json;
  const png = execFileSync('php', ['-r', '$i=imagecreatetruecolor(8,8);imagefill($i,0,0,imagecolorallocate($i,9,200,90));imagepng($i);']);
  const fd = new FormData(); fd.append('file', new Blob([png], { type: 'image/png' }), 'a.png');
  r = await A.c.send('POST', '/api/asset_upload.php', { headers: { Origin: L.base, 'X-CSRF-Token': A.csrf }, body: fd });
  const upA = await r.json();
  check('A changes a dashboard (2 widgets deleted, the theme), adds a dashboard, a setting, a Widget Studio design, switches a simulated light and uploads an image',
    savedA.ok && secondA.ok && studioA.ok && upA.ok && stA.states['light.demo_kitchen_main'].state === 'on', JSON.stringify({ savedA: savedA.ok, secondA: secondA.ok, studioA, upA, st: stA.states['light.demo_kitchen_main'].state }));

  // ---- B sees the untouched demo
  const dashB = (await B.get('/api/dashboards.php')).json;
  const fullB = (await B.get(`/api/dashboards.php?id=${dashB.settings.default}`)).json;
  const studioB = (await B.get('/api/studio_widgets.php')).json;
  const stB = (await B.get('/api/ha_states.php?ids=light.demo_kitchen_main')).json;
  check('A · ISOLATION: B sees the original demo — one dashboard, identical to the template (A\'s deleted widgets are there, no theme change), default settings',
    dashB.dashboards.length === 1 && noDefs(fullB.dashboard) === noDefs(template) && removed.every((id) => fullB.dashboard.pages[0].items.some((i) => i.id === id))
    && dashB.settings.editButton === 'corner', JSON.stringify({ n: dashB.dashboards.length, s: dashB.settings }));
  check('A · ISOLATION: B has no Widget Studio design of A (only its own seven Showcase widgets), and B\'s simulated light is still off', studioB.widgets.length === 7 && !studioB.widgets.some((w) => w.id === studioA.widget.id) && stB.states['light.demo_kitchen_main'].state === 'off',
    JSON.stringify({ w: studioB.widgets.length, st: stB.states['light.demo_kitchen_main'].state }));
  // ---- B names A's resources directly
  const tryA = [
    (await B.get(`/api/dashboards.php?id=${fullA.id}`)).status,
    (await B.get(`/api/dashboards.php?id=${secondA.entry.id}`)).status,
    (await B.c.send('GET', `/${upA.ref}`)).status,
    (await (await B.post('/api/dashboards.php', { action: 'delete', id: fullA.id })).json()).error,
    (await (await B.post('/api/studio_widgets.php', { action: 'save', id: studioA.widget.id, revision: studioA.widget.revision, definition: def })).json()).error,
    (await (await B.post('/api/dashboards.php', { action: 'save', id: fullA.id, revision: savedA.entry.revision, dashboard: template })).json()).error,
  ];
  check('A · ISOLATION: B cannot read, change or delete A\'s dashboards, image or Widget Studio design by naming their ids (not found)',
    tryA[0] === 404 && tryA[1] === 404 && tryA[2] === 404 && tryA[3] === 'not_found' && tryA[4] === 'not_found' && tryA[5] === 'not_found', JSON.stringify(tryA));
  const stillA = (await A.get(`/api/dashboards.php?id=${fullA.id}`)).json;
  check('…and A\'s dashboard is unchanged by B\'s attempts', stillA.ok && stillA.revision === savedA.entry.revision && stillA.dashboard.pages[0].items.length === home.items.length);

  // ---- B: persistence of A's work across requests and a new page load
  const again = await A.c.send('GET', '/'); const againHtml = await again.text();
  const listA = (await A.get('/api/dashboards.php')).json;
  const studioA2 = (await A.get('/api/studio_widgets.php')).json;
  const stA2 = (await A.get('/api/ha_states.php?ids=light.demo_kitchen_main')).json;
  check('B · PERSISTENCE: a new page load opens the SAME demo (no new session, no reset of the time) with all of A\'s work',
    again.status === 200 && /iniqdash-demo-session/.test(againHtml) && visitors(L).length === 2 && listA.dashboards.length === 2 && studioA2.widgets.length === 8
    && stA2.states['light.demo_kitchen_main'].state === 'on' && listA.settings.editButton === 'always', JSON.stringify({ s: again.status, v: visitors(L).length, d: listA.dashboards.length }));

  // ---- G: security
  {
    const planted = 'a'.repeat(48);
    const v = L.client(); v.jar['__Host-iniqdash'] = planted;
    let x = await v.send('GET', '/'); let hops = 0;
    // (each page is READ: an unread page is cut off when the connection closes — the demo page carries the whole dashboard)
    while (x.headers.get('location') && hops++ < 5) { await x.text().catch(() => ''); x = await v.send('GET', x.headers.get('location')); }
    await x.text().catch(() => '');
    check('G · SESSION FIXATION: a session id chosen by an attacker is never used — the demo gets a new, server-chosen id', x.status === 200 && v.jar['__Host-iniqdash'] !== planted && v.jar['__Host-iniqdash'].length >= 40, v.jar['__Host-iniqdash']);
    const bogus = L.client(); bogus.jar['__Host-iniqdash'] = 'b'.repeat(48);
    const apiBogus = await bogus.send('GET', '/api/dashboards.php');
    check('G · INVALID SESSION: an API request with an unknown session is refused (401, "ended") and gets no data', apiBogus.status === 401 && apiBogus.headers.get('x-iniqdash-demo') === 'ended');
    const trav = [];
    for (const u of ['/server/Demo.php', '/server/demo-cleanup.php', '/api/../server/Demo.php', '/%2e%2e/%2e%2e/etc/passwd', '/demo/visitors/', '/api/dashboards.php?id=../../demo/meta',
      '/api/asset.php?id=../../demo/stats', '/.htaccess', '/server/local.php']) trav.push((await A.c.send('GET', u)).status);
    const travJson = await (await A.c.send('GET', '/api/dashboards.php?id=../../demo/meta')).json();
    check('G · TRAVERSAL: server code, settings, other folders and ../ paths are never served (404 / not found)', trav.every((s) => s === 404 || s === 400) && travJson.error === 'not_found', trav.join());
    const noToken = await A.c.send('POST', '/api/dashboards.php', { headers: { 'Content-Type': 'application/json', Origin: L.base }, body: JSON.stringify({ action: 'delete', id: fullA.id }) });
    const crossSite = await A.post('/api/dashboards.php', { action: 'delete', id: fullA.id }, { Origin: 'https://evil.example' });
    check('G · CSRF: a change without the page\'s token, or from another site, is refused (403) — the dashboard is kept',
      noToken.status === 403 && crossSite.status === 403 && (await A.get(`/api/dashboards.php?id=${fullA.id}`)).status === 200, `${noToken.status} ${crossSite.status}`);
    const haGet = (await A.get('/api/ha_settings.php')).json;
    const haPost = await A.post('/api/ha_settings.php', { action: 'save', url: 'http://192.168.1.10:8123', token: 'x'.repeat(40) });
    const haTest = await A.post('/api/ha_settings.php', { action: 'test', url: 'http://169.254.169.254/', token: 'x' });
    check('G · HOME ASSISTANT: no address or token is ever shown, and connecting to one (save / test, e.g. an internal address) is refused server-side (403)',
      haGet.configured === false && haGet.url === '' && haGet.tokenConfigured === false && haPost.status === 403 && haTest.status === 403, JSON.stringify(haGet));
    const setupPost = await A.post('/api/setup.php', { action: 'demo' });
    check('G · the first-run wizard does not exist in the demo (refused)', setupPost.status === 409);
    // uploads: too large, too many
    const big = Buffer.alloc(70 * 1024, 1);
    const fd2 = new FormData(); fd2.append('file', new Blob([big], { type: 'image/png' }), 'big.png');
    const tooBig = await A.c.send('POST', '/api/asset_upload.php', { headers: { Origin: L.base, 'X-CSRF-Token': A.csrf }, body: fd2 });
    const up2 = await A.c.send('POST', '/api/asset_upload.php', { headers: { Origin: L.base, 'X-CSRF-Token': A.csrf }, body: (() => { const f = new FormData(); f.append('file', new Blob([png], { type: 'image/png' }), 'b.png'); return f; })() });
    const up3 = await A.c.send('POST', '/api/asset_upload.php', { headers: { Origin: L.base, 'X-CSRF-Token': A.csrf }, body: (() => { const f = new FormData(); f.append('file', new Blob([png], { type: 'image/png' }), 'c.png'); return f; })() });
    check('G · UPLOADS: an image over the demo\'s size limit is refused (413); the third image over the count limit is refused (409)', tooBig.status === 413 && up2.status === 200 && up3.status === 409, `${tooBig.status} ${up2.status} ${up3.status}`);
    // limits: dashboards, Widget Studio designs, widgets per dashboard
    const more = [];
    for (let i = 0; i < 3; i++) more.push((await A.post('/api/dashboards.php', { action: 'create', name: `Extra ${i}`, dashboard: m })).status);
    const sw = [];
    for (let i = 0; i < 3; i++) sw.push((await A.post('/api/studio_widgets.php', { action: 'save', id: null, definition: { ...def, meta: { ...def.meta, name: `D${i}` } } })).status);
    const huge = structuredClone(m); const it0 = huge.pages[0].items[0];
    for (let i = 0; i < 700; i++) huge.pages[0].items.push({ ...structuredClone(it0), id: `x${i}` });
    const tooMany = await A.post('/api/dashboards.php', { action: 'save', id: fullA.id, revision: savedA.entry.revision, dashboard: huge });
    check('G · LIMITS: at most 4 dashboards, 10 Widget Studio designs (the Showcase\'s seven among them) and 600 widgets per dashboard (refused beyond, with a reason)',
      JSON.stringify(more) === '[200,200,409]' && JSON.stringify(sw) === '[200,200,409]' && tooMany.status === 400, JSON.stringify({ more, sw, tooMany: tooMany.status }));
    // XSS / injection: markup and script in dashboard text and in a Widget Studio definition are refused by the server
    const xss = structuredClone(m); xss.pages[0].name = '<script>alert(1)</script>';
    const xss2 = structuredClone(m); xss2.pages[0].items[0].config = { ...(xss2.pages[0].items[0].config || {}), title: 'x <img src=x onerror=alert(1)>' };
    const xr = [(await A.post('/api/dashboards.php', { action: 'save', id: fullA.id, revision: savedA.entry.revision, dashboard: xss })).status,
      (await A.post('/api/dashboards.php', { action: 'save', id: fullA.id, revision: savedA.entry.revision, dashboard: xss2 })).status];
    const bad = structuredClone(def); bad.meta = { ...bad.meta, name: 'svg', description: '<svg onload=alert(1)>' };
    const bad2 = structuredClone(def); bad2.meta = { ...bad2.meta, name: 'js', description: 'javascript:alert(1)' };
    const bad3 = structuredClone(def); bad3.settings = { ...(bad3.settings || {}), api_key: 'x' };
    xr.push((await A.post('/api/studio_widgets.php', { action: 'save', id: null, definition: bad })).status,
      (await A.post('/api/studio_widgets.php', { action: 'save', id: null, definition: bad2 })).status,
      (await A.post('/api/studio_widgets.php', { action: 'save', id: null, definition: bad3 })).status);
    check('G · XSS / UNSAFE CONFIGURATION: markup in dashboard text, an inline event handler, SVG / javascript: in a Widget Studio design and a credential-like key are refused (400)',
      xr.every((c) => c === 400 || c === 409), JSON.stringify(xr));
    const go = await A.c.send('GET', '/go/download'); const gh = await A.c.send('GET', '/go/github'); const evil = await A.c.send('GET', '/go/https://evil.example');
    check('G · Download / GitHub links go to the configured addresses only (no open redirect)', go.headers.get('location') === 'https://github.com/mjrymenhout-del/iniqdash-dashboard/releases'
      && gh.headers.get('location') === 'https://github.com/mjrymenhout-del/iniqdash-dashboard' && evil.status === 404, `${go.headers.get('location')} ${evil.status}`);
    const cron = await fetch(`${L.base}/demo-cron.php?key=${'k'.repeat(40)}`, { headers: { 'X-Forwarded-Proto': 'https' } });
    check('G · the cleanup URL does not exist without a configured key (404)', cron.status === 404);
    const st = await fetch(`${L.base}/demo-stats.php?key=${'k'.repeat(40)}`, { headers: { 'X-Forwarded-Proto': 'https' } });
    check('G · the statistics page does not exist without a configured key (404)', st.status === 404);
    const dev = await A.c.send('GET', '/dev/index.html');
    check('G · the developer showroom is not served', dev.status === 404);
    const hres = await A.c.send('GET', '/'); const hdr = hres.headers; await hres.text().catch(() => '');
    check('G · pages keep the strict Content-Security-Policy (no inline script, no other host)', /script-src 'self'/.test(hdr.get('content-security-policy') || '') && /connect-src 'self'/.test(hdr.get('content-security-policy') || ''));
  }
  check('G · NO OUTBOUND REQUEST: no Home Assistant was contacted (every device request was answered by the simulated home)', L.haCalls.length === 0, JSON.stringify(L.haCalls.slice(0, 3)));
  await L.close(); L = null;

  /* ================================================================ G · never inside another installation's private folder */
  L = await live({ publicDemo: {}, publicDemoForeign: true });
  {
    const before = fs.readdirSync(L.priv).sort().join();
    const v = await visit(L);
    const api = await v.c.send('GET', '/api/ha_settings.php');
    const after = fs.readdirSync(L.priv).sort().join();
    check('G · the demo REFUSES to run in a private folder that holds an account or a Home Assistant connection (a normal installation\'s): a "not available" page, nothing read, created or contacted',
      v.status === 503 && /data-kind="storage"/.test(v.html) && api.status === 503 && before === 'iniqdash-secrets.php' && after === before && L.haCalls.length === 0 && !v.html.includes('fake-token'),
      JSON.stringify({ s: v.status, api: api.status, after }));
  }
  await L.close(); L = null;

  /* ================================================================ C · D · E · F with short lifetimes (seconds) */
  const SHORT = { initial_seconds: 8, extend_seconds: 6, warning_seconds: 5, max_seconds: 23, cron_key: 'c'.repeat(40), stats_key: 's'.repeat(40) };
  L = await live({ publicDemo: SHORT });
  const X = await visit(L);
  const Y = await visit(L);
  const xd = (await X.get('/api/dashboards.php')).json;
  const xm = (await X.get(`/api/dashboards.php?id=${xd.settings.default}`)).json;
  const mod = structuredClone(xm.dashboard); mod.pages[0].items.splice(0, 1);
  const xs = await (await X.post('/api/dashboards.php', { action: 'save', id: xm.id, revision: xm.revision, dashboard: mod })).json();
  // ---- C: extension
  const s0 = (await X.get('/api/demo.php')).json.demo;
  const e1 = await (await X.post('/api/demo.php', { action: 'extend' })).json();
  const e2 = await (await X.post('/api/demo.php', { action: 'extend' })).json();
  const e3r = await X.post('/api/demo.php', { action: 'extend' }); const e3 = await e3r.json();
  const after = (await X.get(`/api/dashboards.php?id=${xm.id}`)).json;
  check('C · EXTEND: each extension adds its time to the SERVER\'s end time (8 s → +6 → +6)', e1.ok && e1.demo.expires === s0.expires + 6 && e2.ok && e2.demo.expires === s0.expires + 12, JSON.stringify({ s0: s0.expires, e1: e1.demo.expires, e2: e2.demo.expires }));
  check('C · …never past the maximum total lifetime: the third extension is capped at created + 23 s, the fourth is refused ("max_reached")',
    e3r.status === 200 && e3.demo.expires === s0.created + 23 && !e3.demo.canExtend && (await X.post('/api/demo.php', { action: 'extend' })).status === 409, JSON.stringify(e3.demo));
  check('C · …and the work is exactly as it was (revision and content unchanged)', after.revision === xs.entry.revision && after.dashboard.pages[0].items.length === mod.pages[0].items.length);
  // ---- D: reset (Y stays as it is)
  const yBefore = (await Y.get('/api/dashboards.php')).json;
  const oldSid = X.c.jar['__Host-iniqdash'];
  const rs = await (await X.post('/api/demo.php', { action: 'reset' })).json();
  const xAfter = (await X.get('/api/dashboards.php')).json;
  const fresh = (await X.get(`/api/dashboards.php?id=${xAfter.settings.default}`)).json;
  check('D · RESET: a fresh demo — a new session id, the demo’s dashboard back (one, identical to the template), the old one gone',
    rs.ok && X.c.jar['__Host-iniqdash'] !== oldSid && xAfter.dashboards.length === 1 && noDefs(fresh.dashboard) === noDefs(template)
    && (await X.get(`/api/dashboards.php?id=${xm.id}`)).status === 404, JSON.stringify({ rs, n: xAfter.dashboards.length }));
  const st2 = (await X.get('/api/demo.php')).json.demo;
  check('D · …with a fresh countdown (subject to the creation limits)', st2.expires - st2.now >= 7 && st2.canExtend, JSON.stringify(st2));
  const oldTab = await X.post('/api/dashboards.php', { action: 'create', name: 'from an old tab', dashboard: mod });
  check('D · …and a tab of the OLD demo (its token) cannot write into the new one (403 "stale")', oldTab.status === 403 && oldTab.headers.get('x-iniqdash-demo') === 'stale', `${oldTab.status}`);
  // a reset while another request of the old demo is still running (its lock held — here by a helper process for 4 s)
  const beforeZ = visitors(L);
  const Z = await visit(L);
  const zOld = visitors(L).filter((v) => !beforeZ.includes(v))[0];
  const { spawn } = await import('node:child_process');
  const holder = spawn('php', ['-r', '$h=fopen($argv[1],"c");flock($h,LOCK_SH);echo "locked\n";sleep(4);', path.join(L.priv, 'demo/visitors', zOld, '.lock')]);
  await new Promise((res) => holder.stdout.once('data', res));
  const zr = await (await Z.post('/api/demo.php', { action: 'reset' })).json();
  const zMeta = JSON.parse(fs.readFileSync(path.join(L.priv, 'demo/visitors', zOld, 'meta.json'), 'utf8'));
  await new Promise((res) => holder.on('exit', res));
  const zClean = cleanupCli(L, SHORT);
  check('D · a reset while a request of the old demo is still running: the new demo starts, the old one is marked ended at once (refused) and removed by the next cleanup',
    zr.ok && zMeta.ended === true && !visitors(L).includes(zOld) && zClean.removed >= 1, JSON.stringify({ zr, ended: zMeta.ended, zClean }));
  const yAfter = (await Y.get('/api/dashboards.php')).json;
  check('D · another visitor\'s demo is not affected by the reset', JSON.stringify(yAfter.dashboards) === JSON.stringify(yBefore.dashboards));
  // ---- E: expiry (Y: never extended)
  await sleep(9000);
  const yApi = await Y.c.send('GET', '/api/dashboards.php');
  const yWrite = await Y.post('/api/dashboards.php', { action: 'create', name: 'too late', dashboard: mod });
  const yPage = await Y.c.send('GET', '/'); const yHtml = await yPage.text();
  const yPage2 = await (await Y.c.send('GET', '/')).text();
  check('E · EXPIRY: every request of the ended demo is refused (401, "ended") — reads and writes', yApi.status === 401 && yApi.headers.get('x-iniqdash-demo') === 'ended' && yWrite.status === 401, `${yApi.status} ${yWrite.status}`);
  check('E · …the page shows "Your INIQDASH demo session has ended" (Start a new demo · Download · GitHub) — not a login, not an error, and not a silent new demo',
    yPage.status === 200 && /data-kind="ended"/.test(yHtml) && /Start a new demo/.test(yHtml) && /go\/download/.test(yHtml) && /go\/github/.test(yHtml) && /data-kind="ended"/.test(yPage2));
  const yNew = L.client(); Object.assign(yNew.jar, Y.c.jar);
  let yn = await yNew.send('GET', '/?start=1'); let hops = 0;
  while (yn.headers.get('location') && hops++ < 5) yn = await yNew.send('GET', yn.headers.get('location'));
  const ynHtml = await yn.text();
  check('E · "Start a new demo" gives a NEW demo (the demo’s dashboard, a new session)', yn.status === 200 && /iniqdash-demo-session/.test(ynHtml) && yNew.jar['__Host-iniqdash'] !== Y.c.jar['__Host-iniqdash']);
  // ---- F: cleanup — several demos with different end times
  const F1 = await visit(L), F2 = await visit(L), F3 = await visit(L);
  await F2.post('/api/demo.php', { action: 'extend' }); await F2.post('/api/demo.php', { action: 'extend' });
  await sleep(9000);                                                         // F1, F3 (and others) ended; F2 extended to +20 s
  const before = visitors(L).length;
  // while the cleanup runs, F2 keeps extending and saving
  const f2d = (await F2.get('/api/dashboards.php')).json; let f2m = (await F2.get(`/api/dashboards.php?id=${f2d.settings.default}`)).json;
  let busyErrors = 0, saves = 0;
  const work = (async () => { for (let i = 0; i < 12; i++) { const r = await F2.post('/api/dashboards.php', { action: 'save', id: f2m.id, revision: f2m.revision, dashboard: f2m.dashboard }); const j = await r.json(); if (j.ok) { f2m = { ...f2m, revision: j.entry.revision }; saves++; } else busyErrors++; } })();
  const cl = cleanupCli(L, SHORT);
  await work;
  const left = visitors(L);
  const f2ok = (await F2.get(`/api/dashboards.php?id=${f2m.id}`)).json;
  check('F · CLEANUP removes the ended demos only: the extended one (still active, saving during the cleanup) is kept, intact',
    cl.removed >= 2 && left.length === cl.active && f2ok.ok && f2ok.revision === f2m.revision && busyErrors === 0 && saves === 12, JSON.stringify({ before, cl, left: left.length, busyErrors, saves }));
  check('F · …nothing is left behind in the trash folder, and the ended visitors\' requests are refused', fs.readdirSync(path.join(L.priv, 'demo/trash')).length === 0
    && (await F1.c.send('GET', '/api/dashboards.php')).status === 401 && (await F3.c.send('GET', '/api/demo.php')).status === 401);
  const cron = await fetch(`${L.base}/demo-cron.php?key=${'c'.repeat(40)}`, { headers: { 'X-Forwarded-Proto': 'https' } });
  const cronBad = await fetch(`${L.base}/demo-cron.php?key=${'d'.repeat(40)}`, { headers: { 'X-Forwarded-Proto': 'https' } });
  check('F · the cleanup URL works with the configured key and is "not found" with any other', cron.status === 200 && (await cron.json()).ok && cronBad.status === 404, `${cron.status} ${cronBad.status}`);
  const stats = cleanupCli(L, SHORT, 'stats');
  check('statistics (command line only): created, extensions, resets, expired — counts only, no visitor content or address',
    stats.created >= 6 && stats.extensions >= 4 && stats.resets === 2 && stats.expired >= 2 && stats.peak_concurrent >= 2 && !JSON.stringify(stats).includes('127.0.0.1'), JSON.stringify(stats));
  // ---- the owner's statistics page: different visitors per day (a one-day salted code, never the address), key-protected
  {
    const page = (q = '') => fetch(`${L.base}/demo-stats.php?key=${'s'.repeat(40)}${q}`, { headers: { 'X-Forwarded-Proto': 'https' } });
    const j0 = await (await page('&format=json')).json();
    await visit(L, { headers: { 'User-Agent': 'TestBrowser/1 (visitor one)' } });
    await visit(L, { headers: { 'User-Agent': 'TestBrowser/1 (visitor one)' } });
    await visit(L, { headers: { 'User-Agent': 'TestBrowser/2 (visitor two)' } });
    const j1 = await (await page('&format=json')).json();
    const today = new Date().toISOString().slice(0, 10);
    check('STATS · different visitors: two new browsers add 2 to today\'s visitors (the same browser twice counts once), every demo adds 1 to today\'s demos',
      j1.visitors_today === j0.visitors_today + 2 && j1.demos_today === j0.demos_today + 3 && j1.days[today].unique === j1.visitors_today && j1.visitors_30_days >= j1.visitors_today,
      JSON.stringify({ j0: [j0.visitors_today, j0.demos_today], j1: [j1.visitors_today, j1.demos_today] }));
    const html = await (await page()).text();
    const r = await page();
    const bad = await fetch(`${L.base}/demo-stats.php?key=${'t'.repeat(40)}`, { headers: { 'X-Forwarded-Proto': 'https' } });
    const none = await fetch(`${L.base}/demo-stats.php`, { headers: { 'X-Forwarded-Proto': 'https' } });
    check('STATS · the page shows the counts (visitors today, active, 30-day chart), is not indexed or cached, and is "not found" with a wrong or missing key',
      r.status === 200 && /data-k="demo-stats"/.test(html) && html.includes('Different visitors today') && /data-k="demo-stats-bars"/.test(html) && !/<script/i.test(html)
      && /noindex/.test(r.headers.get('x-robots-tag') || '') && /no-store/.test(r.headers.get('cache-control') || '') && bad.status === 404 && none.status === 404, `${r.status} ${bad.status} ${none.status}`);
    const t = fs.readFileSync(path.join(L.priv, 'demo/today.json'), 'utf8');
    const all = t + fs.readFileSync(path.join(L.priv, 'demo/stats.json'), 'utf8') + html;
    check('STATS · nothing identifying is stored or shown: no address, no browser name — only short one-way codes for today, with today\'s random salt',
      !all.includes('127.0.0.1') && !all.includes('TestBrowser') && JSON.parse(t).date === today && JSON.parse(t).seen.every((x) => /^[0-9a-f]{20}$/.test(x)));
  }
  await L.close(); L = null;

  /* ================================================================ G · abuse: creation per address, concurrent demos, request rate */
  L = await live({ publicDemo: { create_per_ip: 3, max_sessions: 50, requests_per_minute: 40 } });
  const made = [];
  for (let i = 0; i < 4; i++) { const v = await visit(L); made.push(v.status === 200 ? 'ok' : /data-kind="(\w+)"/.exec(v.html)?.[1] || v.status); }
  check('G · CREATION LIMIT: the 4th new demo from one address within the window gets "too many demos from your network" (429), not a demo', JSON.stringify(made) === '["ok","ok","ok","limited"]', JSON.stringify(made));
  await L.close();
  L = await live({ publicDemo: { max_sessions: 2, requests_per_minute: 30 } });
  const P1 = await visit(L, { headers: { 'X-Forwarded-For': '203.0.113.1' } }), P2 = await visit(L, { headers: { 'X-Forwarded-For': '203.0.113.2' } }), P3 = await visit(L, { headers: { 'X-Forwarded-For': '203.0.113.3' } });
  check('G · BUSY: with the maximum number of demos running, a new visitor sees "Our demo is currently busy" (503, GitHub and download links) — the others keep working',
    P1.status === 200 && P2.status === 200 && P3.status === 503 && /data-kind="busy"/.test(P3.html) && /go\/github/.test(P3.html) && (await P1.get('/api/demo.php')).status === 200, `${P1.status} ${P2.status} ${P3.status}`);
  const codes = [];
  for (let i = 0; i < 34; i++) codes.push((await P1.c.send('GET', '/api/demo.php')).status);
  check('G · REQUEST RATE: over the demo\'s requests per minute the server answers 429 (Retry-After) instead of working', codes.includes(429) && codes.slice(0, 20).every((c) => c === 200), codes.join(','));
  await L.close(); L = null;

  /* ================================================================ G · the disk quota of one demo */
  L = await live({ publicDemo: { quota_mb: 1, max_dashboards: 30 } });
  const Q = await visit(L);
  const qd = (await Q.get('/api/dashboards.php')).json; const qm = (await Q.get(`/api/dashboards.php?id=${qd.settings.default}`)).json;
  const qs = []; let lastId = null;
  for (let i = 0; i < 14; i++) { const x = await Q.post('/api/dashboards.php', { action: 'create', name: `Copy ${i}`, dashboard: qm.dashboard }); qs.push(x.status); if (x.status === 200) lastId = (await x.json()).entry.id; }
  const del = await Q.post('/api/dashboards.php', { action: 'delete', id: lastId });
  check('G · QUOTA: when a demo\'s folder is full (1 MB here) further writes are refused (507) — deleting still works', qs.includes(507) && qs.indexOf(507) > 3 && del.status === 200, qs.join(','));
  await L.close(); L = null;

  /* ================================================================ I · a normal installation is unchanged */
  L = await live({});
  const n1 = await fetch(`${L.base}/`, { redirect: 'manual', headers: { 'X-Forwarded-Proto': 'https' } });
  const n2 = await fetch(`${L.base}/api/demo.php`, { headers: { 'X-Forwarded-Proto': 'https' } });
  const n3 = await fetch(`${L.base}/api/dashboards.php`, { headers: { 'X-Forwarded-Proto': 'https' } });
  const N = L.client(); await N.login();
  const n4 = await N.send('GET', '/api/demo.php');
  const n5 = await (await N.send('GET', '/')).text();
  check('I · NORMAL INSTALLATION: the root asks to sign in (login page), nothing is anonymous (401), the demo API does not exist even signed in (404), no demo controls',
    n1.status === 302 && /login\.php/.test(n1.headers.get('location')) && n2.status === 401 && n3.status === 401 && n4.status === 404 && !/demo-session/.test(n5) && !fs.existsSync(path.join(L.priv, 'demo')),
    `${n1.status} ${n2.status} ${n3.status} ${n4.status}`);
  const ha = await (await N.send('GET', '/api/ha_settings.php')).json();
  check('I · …and its Home Assistant connection is still read as configured', ha.configured === true && ha.tokenConfigured === true);
  await L.close(); L = null;

  check('the demo TEMPLATE (assets/demo/iniqdash-demo.json) is byte-for-byte unchanged, and no file in the application folder was added or changed', sha(TEMPLATE) === templateHash && appFiles() === appBefore, appFiles());
  console.log(`(first visit to a usable demo: ${createdMs} ms)`);
} catch (e) {
  check('public demo test ran', false, e.stack || e.message);
} finally {
  if (L) await L.close();
}
console.log('finished');
