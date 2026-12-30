// node scripts/kontoloeschen-test.mjs   every answer of POST /api/auth/delete has its own plain sentence, and the red button stays
// locked until the password is typed (src/lib/kontoLoeschen.ts), without a browser. The sentences of the server are read from
// server/index.js, so a changed wording there is noticed here.
import fs from 'node:fs';
const { loeschSatz, werkstattAus, kannLoeschen } = await import('../src/lib/kontoLoeschen.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);
const nichts = 'Es wurde nichts gelöscht.';

// ---- the contract, one sentence each ----
let s = loeschSatz({ status: 403, kind: 'credentials', message: 'Das Passwort stimmt nicht.' });
ok('403 credentials: wrong password', s.art === 'passwort' && s.text === `Das Passwort stimmt nicht. ${nichts}`, J(s));
s = loeschSatz({ status: 403, kind: 'fresh', message: 'Dieses Konto hat kein Passwort. Melde dich bitte ab und wieder an. Danach kannst du es zehn Minuten lang löschen.' });
ok('403 fresh: sign out and in again, then ten minutes', s.art === 'frisch' && /ab und wieder an/.test(s.text) && /zehn Minuten/.test(s.text), J(s));
s = loeschSatz({ status: 401, kind: 'auth', message: 'Nicht angemeldet.' });
ok('401: not signed in any more', s.art === 'abgemeldet' && /nicht mehr angemeldet/.test(s.text) && s.text.endsWith(nichts), J(s));
s = loeschSatz({ status: 401, kind: '' });
ok('401 without a kind (the gate of a private site) reads the same', s.art === 'abgemeldet', J(s));
s = loeschSatz({ status: 429, kind: 'rate', message: 'Zu viele Versuche. Bitte in einigen Minuten noch einmal.' });
ok('429: too many tries, the window of the server is a quarter of an hour', s.art === 'zuviel' && /Viertelstunde/.test(s.text) && s.text.endsWith(nichts), J(s));

// ---- 409: the workshop is named ----
const owner = (list) => `Dir gehört noch eine Werkstatt mit anderen Mitgliedern: „${list[0]}“${list.length > 1 ? ` und ${list.length - 1} weitere` : ''}. Entferne zuerst die Mitglieder oder lösche die Werkstatt.`;
s = loeschSatz({ status: 409, kind: 'owner', message: owner(['Vereinswerkstatt']) });
ok('409 owner: one workshop, by name', s.art === 'eigentuemer' && s.text === `Dir gehört noch die Werkstatt „Vereinswerkstatt“, in der andere mitarbeiten. Entferne dort zuerst die Mitglieder oder lösche die Werkstatt. ${nichts}`, J(s));
s = loeschSatz({ status: 409, kind: 'owner', message: owner(['Keller', 'Schule']) });
ok('409 owner: two workshops', /^Dir gehören noch „Keller“ und eine weitere Werkstatt, in denen andere mitarbeiten\./.test(s.text), J(s));
s = loeschSatz({ status: 409, kind: 'owner', message: owner(['Keller', 'Schule', 'Verein', 'Büro']) });
ok('409 owner: four workshops', /^Dir gehören noch „Keller“ und 3 weitere Werkstätten, in denen andere mitarbeiten\./.test(s.text), J(s));
s = loeschSatz({ status: 409, kind: 'owner', message: owner(['Die „gute“ Stube. Und mehr']) });
ok('409 owner: a name with quotation marks and a full stop stays whole', s.text.startsWith('Dir gehört noch die Werkstatt „Die „gute“ Stube. Und mehr“, in der'), J(s));
ok('the name alone', J(werkstattAus(owner(['A und 2 weitere']))) === J({ name: 'A und 2 weitere', weitere: 0 }) && J(werkstattAus(owner(['A', 'B', 'C']))) === J({ name: 'A', weitere: 2 }) && werkstattAus('') === null && werkstattAus(undefined) === null);
s = loeschSatz({ status: 409, kind: 'owner', message: 'etwas anderes' });
ok('409 owner without a name: still a whole sentence', s.art === 'eigentuemer' && s.text.startsWith('Dir gehört noch eine Werkstatt, in der andere mitarbeiten.'), J(s));

// ---- what the contract does not list ----
s = loeschSatz({ status: 503, kind: 'db', message: 'Datenbank nicht erreichbar.' });
ok('503 db: try again, never "signed out"', s.art === 'pause' && !/abgemeldet/.test(s.text), J(s));
s = loeschSatz(new TypeError('Failed to fetch'));
ok('no answer (offline): the network', s.art === 'netz', J(s));
s = loeschSatz({ status: 200, kind: 'no_api', message: 'Konto-Dienst nicht erreichbar.' });
ok('an answer that is not the server\'s (static page): the network', s.art === 'netz', J(s));
s = loeschSatz({ status: 500, kind: 'error', message: 'Serverfehler.' });
ok('500: it stopped half way and does NOT say "nothing was deleted"', s.art === 'fehler' && !s.text.includes(nichts) && /noch einmal/.test(s.text), J(s));
s = loeschSatz({ status: 403, kind: 'error', message: 'Falsche Herkunft.' });
ok('another 403 (wrong origin) is not "wrong password"', s.art === 'abgelehnt' && s.text.endsWith(nichts), J(s));
s = loeschSatz({ status: 409, kind: 'conflict' });
ok('another 409 is not "owner"', s.art === 'abgelehnt', J(s));
ok('nothing at all', loeschSatz(null).art === 'netz' && loeschSatz(undefined).art === 'netz');

const alle = [{ status: 401, kind: 'auth' }, { status: 403, kind: 'credentials' }, { status: 403, kind: 'fresh' }, { status: 409, kind: 'owner', message: owner(['X']) }, { status: 429, kind: 'rate' }, { status: 503, kind: 'db' }, {}, { status: 500 }, { status: 400 }].map(loeschSatz);
ok('every answer has its own sentence and its own kind', new Set(alle.map((x) => x.text)).size === alle.length && new Set(alle.map((x) => x.art)).size === alle.length, J(alle.map((x) => x.art)));
ok('plain German: no exclamation mark, no English, ends with a full stop', alle.every((x) => !x.text.includes('!') && !/\b(error|password|server error|failed)\b/i.test(x.text) && x.text.endsWith('.')), J(alle.map((x) => x.text)));

// ---- the red button ----
ok('locked without a password', !kannLoeschen({ hatPasswort: true, passwort: '', laeuft: false }));
ok('free with a password', kannLoeschen({ hatPasswort: true, passwort: 'x', laeuft: false }));
ok('a blank counts as typed (the server decides)', kannLoeschen({ hatPasswort: true, passwort: ' ', laeuft: false }));
ok('locked while the request runs', !kannLoeschen({ hatPasswort: true, passwort: 'geheim', laeuft: true }) && !kannLoeschen({ hatPasswort: false, passwort: '', laeuft: true }));
ok('an account without a password has nothing to type', kannLoeschen({ hatPasswort: false, passwort: '', laeuft: false }));

// ---- the server still speaks the contract this file was written for ----
const server = fs.readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
const route = server.slice(server.indexOf('async function reauth('), server.indexOf("api.use((_req, _res, next) => next(new ApiError(404"));
ok('the route is there', route.length > 200);
ok('server: 403 credentials', /fail\(403, 'Das Passwort stimmt nicht\.', 'credentials'\)/.test(route));
ok('server: 403 fresh', /fail\(403, [^)]*'fresh'\)/.test(route));
ok('server: 409 owner, in the wording `werkstattAus` reads', route.includes("fail(409, `Dir gehört noch eine Werkstatt mit anderen Mitgliedern: „${shared[0]}“${shared.length > 1 ? ` und ${shared.length - 1} weitere` : ''}. Entferne zuerst die Mitglieder oder lösche die Werkstatt.`, 'owner')"));
ok('server: 401 auth, 429 through throttle and guess', /fail\(401, 'Nicht angemeldet\.', 'auth'\)/.test(route) && /throttle\(req, 'accdel'/.test(route) && /guess\(keyOf\('accdelfail', u\.id\), 10,/.test(route) && /await reauth\(req, u, /.test(route));
ok('server: the answer names `private`', /res\.json\(\{ ok: true, private: PRIVATE\.on \}\)/.test(route));
ok('server: the window of the limits is 15 minutes', /const LIMIT_WINDOW = 'INTERVAL 15 MINUTE'/.test(server));

console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
