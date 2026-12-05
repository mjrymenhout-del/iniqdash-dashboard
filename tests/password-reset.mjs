/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// FORGOTTEN PASSWORD (server/PasswordReset.php, login.php?reset): a new password after proving access to the server with an empty file in
// the private folder. Without that file nothing changes; a code works only in the browser that asked for it; starting is rate-limited;
// the new password signs in, the old one no longer does; every other setting (Home Assistant) is kept; the hosted demo has no reset.
import fs from 'node:fs';
import path from 'node:path';
import { live } from './lib/live.mjs';
import { check } from './lib/harness.mjs';

let L;
const form = (c, body) => c.send('POST', '/login.php?reset', { headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: L.base }, body: new URLSearchParams(body) });
const norm = (php) => php.replace(/^\/\/.*\n/m, '').replace(/'hash' => '[^']*'/, '');
const tok = (html) => /name="csrf" value="([^"]+)"/.exec(html)?.[1] || '';
try {
  L = await live();
  const secrets = path.join(L.priv, 'iniqdash-secrets.php');
  const before = fs.readFileSync(secrets, 'utf8');
  const A = L.client();
  const login = await (await A.send('GET', '/login.php')).text();
  check('the sign-in page offers "Forgot your password?"', /data-k="reset-link"/.test(login) && /login\.php\?reset/.test(login));
  let page = await (await A.send('GET', '/login.php?reset')).text();
  check('step 1 explains the method (no e-mail, a file in the private folder) and offers Start', /Forgot your password\?/.test(page) && /private folder/.test(page) && /data-k="reset-start"/.test(page));
  page = await (await form(A, { csrf: tok(page), action: 'reset_start' })).text();
  const name = /data-k="reset-file"><code>([^<]+)</.exec(page)?.[1];
  check('step 2 names the file to create: iniqdash-reset-<10 hex>, and never shows the private folder\'s path', /^iniqdash-reset-[0-9a-f]{10}$/.test(name || '') && !page.includes(L.priv), name);
  // ---- without the file: nothing
  let r = await form(A, { csrf: tok(page), action: 'reset_check' }); page = await r.text();
  check('"I have created the file" without the file: refused, still on step 2', /was not found/.test(page) && /data-k="reset-file"/.test(page));
  const fin0 = await (await form(A, { csrf: tok(page), action: 'reset_finish', password: 'a-new-password-123', password2: 'a-new-password-123' })).text();
  check('a new password cannot be posted before the file exists', /expired|Start again/.test(fin0) && fs.readFileSync(secrets, 'utf8') === before);
  // ---- another browser cannot use A's code, even with the file there
  fs.writeFileSync(path.join(L.priv, name), '');
  const B = L.client();
  let pb = await (await B.send('GET', '/login.php?reset')).text();
  pb = await (await form(B, { csrf: tok(pb), action: 'reset_check' })).text();
  const pbFinish = await (await form(B, { csrf: tok(pb), action: 'reset_finish', password: 'attacker-password-1', password2: 'attacker-password-1' })).text();
  check('ANOTHER browser cannot use the code (it belongs to the browser that asked), even once the file exists', !/Choose a new password/.test(pb) && !/reset-save/.test(pbFinish) && fs.readFileSync(secrets, 'utf8') === before);
  // ---- with the file: step 3, then the new password
  r = await form(A, { csrf: tok(page), action: 'reset_check' }); page = await r.text();
  check('with the file in the private folder: step 3 — the user name is shown, a new password can be chosen', /Choose a new password/.test(page) && /data-k="reset-user">admin</.test(page));
  const short = await (await form(A, { csrf: tok(page), action: 'reset_finish', password: 'short', password2: 'short' })).text();
  const mism = await (await form(A, { csrf: tok(page), action: 'reset_finish', password: 'a-new-password-123', password2: 'a-new-password-124' })).text();
  check('too short and mismatched passwords are refused', /at least 12 characters/.test(short) && /not the same/.test(mism));
  r = await form(A, { csrf: tok(page), action: 'reset_finish', password: 'a-new-password-123', password2: 'a-new-password-123' });
  const after = fs.readFileSync(secrets, 'utf8');
  check('saved: back to sign-in ("Your password has been changed"), the file is deleted, the Home Assistant settings are kept',
    r.status === 303 && /reset=done/.test(r.headers.get('location') || '') && !fs.existsSync(path.join(L.priv, name)) && after !== before
    && /'url'/.test(after) && norm(after) === norm(before), r.status);
  const done = await (await A.send('GET', '/login.php?reset=done')).text();
  check('…the sign-in page confirms it', /Your password has been changed/.test(done));
  const C = L.client();
  const old = await C.login('admin', 'correct horse battery staple');
  const D = L.client();
  const neu = await D.login('admin', 'a-new-password-123');
  check('the OLD password no longer signs in; the NEW one does', old.status === 401 && (neu.status === 303 || neu.status === 302), `${old.status} ${neu.status}`);
  // ---- rate limit: starting a reset again and again from one address
  const E = L.client(); const codes = [];
  for (let i = 0; i < 7; i++) { const pg = await (await E.send('GET', '/login.php?reset')).text(); codes.push((await form(E, { csrf: tok(pg), action: 'reset_start' })).status); }
  check('starting a reset is rate-limited per address (a few per hour, then 429)', codes.includes(429) && codes.filter((x) => x === 200).length >= 4, JSON.stringify(codes));
  // ---- no reset on the hosted demo
  await L.close(); L = await live({ publicDemo: {} });
  const demo = await fetch(`${L.base}/login.php?reset`, { redirect: 'manual', headers: { 'X-Forwarded-Proto': 'https' } });
  check('the hosted public demo has no account and no reset (straight to the demo)', demo.status === 302, demo.status);
} catch (e) {
  check('password reset test ran', false, e.stack || e.message);
} finally {
  if (L) await L.close();
}
console.log('finished');
