// node scripts/zugang-test.mjs   the parts of server/zugang.js that need neither a server nor a database: the name of a device, codes
// after RFC 6238, the key as text, the seal. (Everything with a server: scripts/mail-test.mjs, cases in scripts/zugang-faelle.mjs.)
import fs from 'node:fs';
import { deviceLabel, NO_LABEL, codeAt, stepOf, stepAt, base32, otpauth, readCode, makeSeal } from '../server/zugang.js';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };

// ---- devices ----
const W = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', KIT = 'AppleWebKit/537.36 (KHTML, like Gecko)', IOS = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';
for (const [ua, want] of [
  [`${W} ${KIT} Chrome/131.0.0.0 Safari/537.36`, 'Chrome auf Windows'], [`${W} ${KIT} Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0`, 'Edge auf Windows'], [`${W} ${KIT} Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0`, 'Opera auf Windows'],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0', 'Firefox auf Windows'], [`${MAC} ${IOS} Version/18.1 Safari/605.1.15`, 'Safari auf dem Mac'], [`${MAC} ${KIT} Chrome/131.0.0.0 Safari/537.36`, 'Chrome auf dem Mac'],
  [`Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) ${IOS} Version/18.1 Mobile/15E148 Safari/604.1`, 'Safari auf dem iPhone'], [`Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) ${IOS} CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1`, 'Chrome auf dem iPhone'], [`Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) ${IOS} FxiOS/133.0 Mobile/15E148 Safari/605.1.15`, 'Firefox auf dem iPhone'],
  [`Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) ${IOS} Mobile/15E148`, 'Browser auf dem iPhone'], [`Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) ${IOS} Version/12.1 Mobile/15E148 Safari/604.1`, 'Safari auf dem iPad'],
  [`Mozilla/5.0 (Linux; Android 10; K) ${KIT} Chrome/131.0.0.0 Mobile Safari/537.36`, 'Chrome auf Android'], [`Mozilla/5.0 (Linux; Android 14; SM-S918B) ${KIT} SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36`, 'Samsung Internet auf Android'], [`Mozilla/5.0 (Linux; Android 10; K) ${KIT} Chrome/131.0.0.0 Mobile Safari/537.36 EdgA/131.0.0.0`, 'Edge auf Android'],
  ['Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0', 'Firefox auf Linux'], [`Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) ${KIT} Chrome/131.0.0.0 Safari/537.36`, 'Chrome auf dem Chromebook'],
  ['curl/8.5.0', NO_LABEL], ['', NO_LABEL], [undefined, NO_LABEL], [['Chrome/1'], NO_LABEL], ['<script>alert(1)</script> Chrome/1 Windows', 'Chrome auf Windows'], ['node', NO_LABEL],
]) ok(`${want}`, deviceLabel(ua) === want, deviceLabel(ua));
ok('a very long user agent is no trouble', deviceLabel('Version/1 '.repeat(200_000)) === NO_LABEL);

// ---- RFC 6238, appendix B (SHA-1, eight digits), and the last six of them ----
const KEY = Buffer.from('12345678901234567890');
for (const [s, want] of [[59, '94287082'], [1111111109, '07081804'], [1111111111, '14050471'], [1234567890, '89005924'], [2000000000, '69279037'], [20000000000, '65353130']]) ok(`RFC 6238 at ${s} s`, codeAt(KEY, stepAt(s * 1000), 8) === want && codeAt(KEY, stepAt(s * 1000)) === want.slice(2), codeAt(KEY, stepAt(s * 1000), 8));
const now = 1_800_000_015_000, st = stepAt(now); ok('one step of drift each way, not two', [-1, 0, 1].every((d) => stepOf(KEY, codeAt(KEY, st + d), now) === st + d) && [-2, 2, 60].every((d) => stepOf(KEY, codeAt(KEY, st + d), now) === null));
ok('RFC 4648', [['', ''], ['f', 'MY'], ['fo', 'MZXQ'], ['foo', 'MZXW6'], ['foob', 'MZXW6YQ'], ['fooba', 'MZXW6YTB'], ['foobar', 'MZXW6YTBOI']].every(([a, b]) => base32(Buffer.from(a)) === b) && base32(KEY) === 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
ok('the link for the app: name and address cannot break out of it', otpauth('a&secret=X?#@example.com', 'ABC') === 'otpauth://totp/3Druckwerkbank:a%26secret%3DX%3F%23%40example.com?secret=ABC&issuer=3Druckwerkbank');
ok('what counts as a code', JSON.stringify([readCode('123 456'), readCode('1234 5678-9012'), readCode('12345'), readCode('１２３４５６'), readCode(123456), readCode(null), readCode('123456\n'), readCode('12345a')]) === JSON.stringify([{ kind: 'app', code: '123456' }, { kind: 'recovery', code: '123456789012' }, null, null, null, null, { kind: 'app', code: '123456' }, null]));

// ---- the seal ----
const a = makeSeal('geheim'), b = makeSeal('anders'); const sealed = a.seal(7, KEY); const opens = (box, uid, s) => { try { return box.open(uid, s).equals(KEY); } catch { return false; } };
ok('opens for this account and this secret only', opens(a, 7, sealed) && opens(a, '7', sealed) && !opens(a, 8, sealed) && !opens(b, 7, sealed) && a.seal(7, KEY) !== sealed && sealed.length < 255);
const parts = sealed.split('.'); ok('changed, or with a shortened tag, it does not open', !opens(a, 7, [parts[0], parts[1], Buffer.from('x'.repeat(20)).toString('base64')].join('.')) && !opens(a, 7, [parts[0], Buffer.from(parts[1], 'base64').subarray(0, 4).toString('base64'), parts[2]].join('.')) && !opens(a, 7, '') && !opens(a, 7, null));
ok('a recovery code is hashed per account and secret', a.hash(1, '123456789012') !== a.hash(2, '123456789012') && a.hash(1, '123456789012') !== b.hash(1, '123456789012') && a.hash(1, '1') === a.hash('1', '1'));

// ---- the words of the account sheet (src/lib/geraete.ts) ----
const { bleibtSatz, tagWort, geraetZeile, schrittSatz, codeGanz, codeDatei, codesFertig, CODES_RUHE, restSatz } = await import('../src/lib/geraete.ts'); const T0 = new Date(2026, 11, 30, 0, 20).getTime(), vor = (h) => new Date(T0 - h * 3_600_000).toISOString();
ok('what signing out everywhere does not end is said, and only when there is something', bleibtSatz(undefined) === '' && bleibtSatz({ members: 0, invites: 0 }) === '' && bleibtSatz({ members: 1, invites: 0 }) === '1 Mitglied deiner Werkstätten bleibt davon unberührt.' && bleibtSatz({ members: 2, invites: 1 }) === '2 Mitglieder deiner Werkstätten und 1 offene Einladung bleiben davon unberührt.');
ok('days count by the calendar', tagWort(vor(0.2), T0) === 'heute' && tagWort(vor(1), T0) === 'gestern' && tagWort(vor(25), T0) === '28. Dez.' && /2025$/.test(tagWort(vor(24 * 400), T0)) && tagWort('x', T0) === 'unbekannt', tagWort(vor(25), T0));
ok('a device in one line', geraetZeile({ here: false, since: vor(24 * 12), seen: vor(1) }, T0) === 'zuletzt gestern · angemeldet 18. Dez.' && geraetZeile({ here: false, since: vor(0), seen: vor(0) }, T0) === 'angemeldet heute' && geraetZeile({ here: true, since: vor(24 * 12), seen: vor(0) }, T0) === 'angemeldet seit 18. Dez.', geraetZeile({ here: false, since: vor(24 * 12), seen: vor(1) }, T0));
ok('the state of the second step', /^Aus\./.test(schrittSatz({ available: true, on: false }, T0)) && schrittSatz({ on: true, since: vor(0), codesLeft: 8 }, T0) === 'Ein, seit heute. 8 Wiederherstellungscodes sind noch übrig.' && /verbraucht\. Neue/.test(schrittSatz({ on: true, codesLeft: 0 }, T0)) && /^Ein\. Ein Wiederherst/.test(schrittSatz({ on: true, codesLeft: 1 }, T0)));
ok('browser and server agree on what a whole code is', ['123456', '123 456', '1234 5678 9012', '12345', '1234567', 'abcdef', ''].every((v) => codeGanz(v) === !!readCode(v)) && codeDatei(['1', '2'], 'a@b.at', 'https://x').includes('\n1\n2\n'));
ok('„Codes sind gesichert“: not the second half of a double click, not before the codes are drawn; asks while nothing was saved', ['warten', 'warten', 'warten', 'fragen', 'weiter'].join() === [codesFertig(-Infinity, true), codesFertig(120, true), codesFertig(CODES_RUHE - 1, false), codesFertig(CODES_RUHE, false), codesFertig(CODES_RUHE, true)].join() && CODES_RUHE >= 500);
ok('how many recovery codes are left', /letzter/.test(restSatz(0)) && /noch einen /.test(restSatz(1)) && /noch 2 /.test(restSatz(2)));

// ---- one door: nothing in the server makes a session past the second step ----
const src = fs.readFileSync(new URL('../server/index.js', import.meta.url), 'utf8'); const calls = [...src.matchAll(/await setSession\(/g)].length;
ok('in index.js only the direct registration makes a session itself; password, Google, reset and first link go through signIn', calls === 1 && /INSERT INTO users[^\n]*\n\s*await setSession\(req, res, r\.insertId\)/.test(src) && [...src.matchAll(/await access\.signIn\(/g)].length === 4, `${calls}`);
ok('and only setSession writes one', [src, fs.readFileSync(new URL('../server/zugang.js', import.meta.url), 'utf8'), fs.readFileSync(new URL('../server/workshops.js', import.meta.url), 'utf8')].join('\n').match(/INSERT INTO sessions/g).length === 1);

// ---- the order of the steps where a failure half way must not leave something open (played with a real fault: scripts/zugang-tuer.mjs) ----
const zug = fs.readFileSync(new URL('../server/zugang.js', import.meta.url), 'utf8'); const route = (text, name) => { const i = text.indexOf(`api.post('${name}'`); return i < 0 ? '' : text.slice(i, text.indexOf('\napi.', i + 1) > 0 ? text.indexOf('\napi.', i + 1) : undefined); };
const inOrder = (text, ...parts) => parts.reduce((at, p) => (at < 0 ? -1 : text.indexOf(p, at) < 0 ? -1 : text.indexOf(p, at) + p.length), 0) >= 0;
ok('whoever ends sessions hangs up their live channels before the next step that can fail', inOrder(route(src, '/auth/logout-all'), "DELETE FROM sessions WHERE user_id = ?', [u.id]); ws.hangUpUser(u.id);", 'access.dropTickets(') && inOrder(route(src, '/auth/delete'), 'DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', 'ws.hangUpUser(u.id)', 'await ws.removeAccount(u.id)', 'DELETE FROM users WHERE id = ?', 'ws.hangUpUser(u.id)'));
{ const r = route(src, '/auth/reset'); const after = r.slice(r.lastIndexOf('await inTransaction(')); const done = after.indexOf('\n  });');
  ok('a new password: the mail about it goes right after the commit, and what follows cannot keep it back', done > 0 && inOrder(after.slice(done), 'ws.hangUpUser(r.user_id); notice(req, email, \'password\');', 'await access.codesAgain(r.user_id).catch(') && !/await/.test(after.slice(done, after.indexOf("notice(req, email, 'password')"))) && inOrder(r, "const email = r ? (await one('SELECT email FROM users WHERE id = ?'", 'await inTransaction(')); }
{ const i = zug.indexOf("api.post('/auth/second/on'"); const r = zug.slice(i, zug.indexOf("api.post('/auth/second/off'")); const after = r.slice(r.indexOf("if (!done) fail(409"));
  ok('the second step switched on: nothing after the commit keeps the recovery codes back', i > 0 && inOrder(after, 'markDevice(req, res, u.email)', ".catch((e) => logError('second-known', e, req))", 'res.json({ ok: true, codes:', "notice(req, u.email, 'on')") && [...after.matchAll(/await /g)].length === 2); }
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
