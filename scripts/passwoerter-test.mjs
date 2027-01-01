// node scripts/passwoerter-test.mjs   server/passwoerter.js: the line for password hashes (who waits, who is turned away, who goes
// first), the thread that computes them, the passwords nobody may choose (the list, a common word with digits, the own address).
// Neither a server nor a database.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { makeHasher, makeLine, tooCommon, nearAddress, COMMON_COUNT, LINE_MAX } from '../server/passwoerter.js';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const tick = () => new Promise((r) => { setImmediate(r); });

// ---- the line ----
class Full extends Error {}
const refuse = () => { throw new Full('voll'); };
{
  const l = makeLine(refuse); const done = []; const gates = []; let running = 0, most = 0; const jobs = []; const turnedAway = [];
  const ask = (name, who) => jobs.push(l.turn(who, async () => { running += 1; most = Math.max(most, running); await new Promise((r) => { gates.push(r); }); running -= 1; done.push(name); }).catch((e) => { if (!(e instanceof Full)) throw e; turnedAway.push(name); }));
  for (let i = 0; i < 60; i += 1) ask(`fremd${i}`, { key: `k${i}` });
  await tick(); ok('strangers get thirty of the forty places', l.size() === 30 && turnedAway.length === 30, `${l.size()} ${turnedAway.length}`);
  ask('besitzer', { key: 'daheim', known: true }); ask('zweiter', { key: 'daheim', known: true }); await tick();
  ok('a known browser still finds a place', l.size() === 32, String(l.size()));
  while (l.size()) { gates.shift()?.(); await tick(); await tick(); }
  await Promise.all(jobs);
  ok('and stands in front: right behind the hash that was under way, in its own order', done.slice(0, 4).join() === 'fremd0,besitzer,zweiter,fremd1', done.slice(0, 5).join());
  ok('never two at a time, and nobody is forgotten', most === 1 && done.length === 32 && running === 0, `${most} ${done.length}`);
}
{
  const l = makeLine(refuse); let no = 0; const hold = []; const ask = (who) => { l.turn(who, () => new Promise((r) => { hold.push(r); })).catch(() => { no += 1; }); };
  for (let i = 0; i < 6; i += 1) ask({ key: 'eins', known: true }); await tick(); ok('four per connection, known or not', no === 2 && l.size() === 4, `${no} ${l.size()}`);
  for (let i = 0; i < 20; i += 1) ask({ key: `v6:${i}`, net: 'v6:netz' }); await tick(); ok('twelve per wider network', no === 10 && l.size() === 16, `${no} ${l.size()}`);
  for (let i = 0; i < 60; i += 1) ask({ key: `b${i}`, known: true }); await tick(); ok('known ones fill it to the last place and no further', l.size() === LINE_MAX, String(l.size()));
}
{
  const l = makeLine(refuse); const r = await l.turn({ key: 'a' }, async () => { throw new Error('kaputt'); }).catch((e) => e.message);
  ok('a hash that fails gives its place back', r === 'kaputt' && l.size() === 0 && await l.turn({ key: 'a' }, async () => 7) === 7);
}

// ---- the thread ----
{
  const faults = []; const h = makeHasher(undefined, (e) => faults.push(e)); const pw = 'Zug-nach-Graz-17'; const hash = await h.hash(pw, 10);
  ok('hash and compare in the thread', h.threaded() && /^\$2[aby]\$10\$/.test(hash) && await h.compare(pw, hash) && !(await h.compare('anders-gewesen', hash)) && !faults.length, String(faults[0] ?? ''));
  // the point of it: while a hash is computed the main thread goes on
  let turns = 0, run = true; const beat = async () => { while (run) { await tick(); turns += 1; } }; // turns of the event loop and not milliseconds: a full machine makes gaps, only a blocked thread makes none
  const b = beat(); await h.hash(pw, 12); run = false; await b; ok('the main thread goes on working while a hash is computed', turns > 100, `${turns} turns`);
}
{
  const faults = []; const h = makeHasher(new URL('./gibt-es-nicht.mjs', import.meta.url), (e) => faults.push(e)); const all = await Promise.all([h.hash('eins-zwei-drei', 8), h.hash('vier-fuenf-sechs', 8)]);
  ok('a thread that cannot start: computed here, nothing is lost', all.every((x) => /^\$2[aby]\$08\$/.test(x)) && faults.length >= 1 && !h.threaded(), `${faults.length}`);
  for (let i = 0; i < 4; i += 1) await h.hash('noch-einmal-bitte', 6); ok('and after three faults it is not tried again', faults.length === 3, String(faults.length));
}

// A thread that was ready and then stops at an input: that input is refused and never computed on the main thread, where it would
// stop the whole server. Stand-ins for the thread: they say `ready` like server/hash-arbeiter.js and answer without bcrypt.
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-faden-')); const thread = (name, body) => { const f = path.join(dir, name); fs.writeFileSync(f, `import { parentPort } from 'node:worker_threads'; ${body}`); return pathToFileURL(f); };
  const rest = async (p) => p.then((x) => `ok ${x}`, (e) => `no ${e.message}`); const soon = (p, ms = 4000) => Promise.race([rest(p), new Promise((go) => { setTimeout(() => go('steht'), ms); })]);
  const HERE = /^ok \$2[aby]\$04\$/; // a real hash: computed by bcrypt on the main thread

  const dies = thread('stirbt.mjs', "parentPort.on('message', ({ n, pw }) => { if (pw === 'gift-gift') process.exit(1); parentPort.postMessage({ n, out: 'faden:' + pw }); }); parentPort.postMessage({ ready: true });");
  let faults = []; let h = makeHasher(dies, (e) => faults.push(e.message));
  ok('a thread that is ready computes', await soon(h.hash('eins-zwei-drei', 4)) === 'ok faden:eins-zwei-drei' && h.threaded() && !faults.length, String(faults));
  let r = await soon(h.hash('gift-gift', 4)); ok('a thread that dies at an input: the input is refused, not computed here', r === 'no hash' && faults.join() === 'exit' && !h.threaded(), `${r} ${faults}`);
  r = await soon(h.hash('vier-fuenf-sechs', 4)); ok('the next one gets a new thread', r === 'ok faden:vier-fuenf-sechs' && h.threaded(), r);
  const both = await Promise.all([soon(h.hash('gift-gift', 4)), soon(h.hash('wartet-dahinter', 4))]); ok('one that only waited behind it is computed here', both[0] === 'no hash' && HERE.test(both[1]), both.join(' | '));
  const again = []; for (let i = 0; i < 5; i += 1) again.push(await soon(h.hash('gift-gift', 4))); r = await soon(h.hash('noch-einmal-bitte', 4));
  ok('however often it comes: never on the main thread, and the thread is tried again', again.every((x) => x === 'no hash') && r === 'ok faden:noch-einmal-bitte' && h.threaded(), `${again} ${r}`);

  faults = []; h = makeHasher(thread('schweigt.mjs', "parentPort.on('message', () => {}); parentPort.postMessage({ ready: true });"), (e) => faults.push(e.message), 400);
  r = await soon(h.hash('eins-zwei-drei', 4)); ok('a thread that was ready and never answers: given up, the input is refused', r === 'no hash' && faults.join() === 'silent' && !h.threaded(), `${r} ${faults}`);

  faults = []; h = makeHasher(thread('stumm.mjs', "parentPort.on('message', () => {});"), (e) => faults.push(e.message), 400);
  r = await soon(h.hash('eins-zwei-drei', 4)); ok('a thread that never got ready: given up, computed here', HERE.test(r) && faults.join() === 'silent' && !h.threaded(), `${r} ${faults}`);
  for (let i = 0; i < 2; i += 1) await soon(h.hash('noch-einmal-bitte', 4)); r = await soon(h.hash('und-noch-einmal', 4), 300);
  ok('and after three such faults it is not tried again', HERE.test(r) && faults.length === 3, `${r} ${faults}`);
  fs.rmSync(dir, { recursive: true, force: true });
}
{
  const ready = /parentPort\?\.postMessage\(\{ ready: true \}\);\s*$/.test(fs.readFileSync(new URL('../server/hash-arbeiter.js', import.meta.url), 'utf8'));
  // ... and by what it does: the real thread, with a listener in front of its own that ends it at one input. Without `ready` that
  // input were computed on the main thread.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-faden-')); const f = path.join(dir, 'echt.mjs');
  fs.writeFileSync(f, `import { parentPort } from 'node:worker_threads'; parentPort.on('message', ({ pw }) => { if (pw === 'gift-gift') process.exit(1); }); await import(${JSON.stringify(new URL('../server/hash-arbeiter.js', import.meta.url).href)});`);
  const faults = []; const h = makeHasher(pathToFileURL(f), (e) => faults.push(e.message)); const first = await h.hash('Zug-nach-Graz-17', 4); const was = h.threaded() && !faults.length;
  const r = await Promise.race([h.hash('gift-gift', 4).then((x) => `ok ${x}`, (e) => `no ${e.message}`), new Promise((go) => { setTimeout(() => go('steht'), 4000); })]);
  ok('the real thread says that it is ready, as its last line: an input it dies at is refused, not computed here', ready && /^\$2[aby]\$04\$/.test(first) && was && r === 'no hash' && faults.join() === 'exit', `${ready} ${was} ${r} ${faults}`);
  fs.rmSync(dir, { recursive: true, force: true });
}

// ---- the price of a refusal at the sign-in: the same work whatever hash stands behind the address ----
{
  const s = fs.readFileSync(new URL('../server/index.js', import.meta.url), 'utf8'); const i = s.indexOf('const dummyAt ='); const j = s.indexOf('\n/**', i); ok('the check of a sign-in is found', i > 0 && j > i);
  if (i > 0) {
    const D = `$2b$12$${'a'.repeat(53)}`; let work = 0, turns = 0, right = ''; const hasher = { compare: async (pw, hash) => { const c = Number(/^\$2[aby]\$(\d\d)\$/.exec(hash)?.[1] ?? 0); if (c) work += 2 ** c; return pw === right; } };
    const check = new Function('DUMMY_HASH', 'BCRYPT_COST', 'hasher', 'hashTurn', 'pwBytes', `${s.slice(i, j)}\nreturn checkSignIn;`)(D, 12, hasher, async (_r, _k, fn) => { turns += 1; return fn(); }, (x) => Buffer.byteLength(x));
    const cost = async (hash) => { work = 0; turns = 0; const got = await check({}, 'falsch', hash, false); return [got, work, turns]; }; const want = JSON.stringify([false, 4096, 1]);
    for (const [name, hash] of [['no account', null], ['cost 12', D], ['cost 10', D.replace('$12$', '$10$')], ['cost 10 from PHP', D.replace('$2b$12$', '$2y$10$')], ['cost 11', D.replace('$12$', '$11$')], ['no readable hash', 'x']]) { const got = JSON.stringify(await cost(hash)); ok(`a refusal costs 2^12 in one turn of the line: ${name}`, got === want, got); }
    right = 'falsch'; ok('the right password is told apart, without a computation more', JSON.stringify(await cost(D.replace('$12$', '$10$'))) === JSON.stringify([true, 1024, 1]));
  }
}

// ---- passwords nobody may choose ----
ok('a small list', COMMON_COUNT > 180 && COMMON_COUNT < 400, String(COMMON_COUNT));
ok('the usual ones, whatever the capitals', ['12345678', 'Passwort123', 'QWERTZUI', 'hallo1234', 'Sommer2026', '3Druckwerkbank', 'aaaaaaaaaaaa', '........'].every(tooCommon));
ok('and nothing else', ['Zug-nach-Graz-17', 'passwort-mit-mehr', 'blaue Leiter 4', 'aaaaaaab', '12345678x', ''].every((x) => !tooCommon(x)));
// a common word with nothing but digits and signs around it: none of these stands in the list
{ const no = ['Werkbank2027!', 'Passwort-99', 'Passwort2027!', 'Hallo-2027', '#admin123', '2027Sommer', 'Frühling!!2031', 'TEST-1234', '3Druckwerkbank2027', 'Willkommen_01'].filter((x) => !tooCommon(x)); ok('a common word with digits and signs in front of it or behind it', !no.length, no.join()); }
{ const no = ['Werkbank im Keller 7', 'Hallo-Welt-2027', 'Sommer in Graz 2027', 'werkbank2027x', 'x-passwort-99', 'Testament-1234', '2027-12-31', '1234-5678', 'Elias-mag-Katzen-7'].filter(tooCommon); ok('only the whole word counts: more letters around it, or none at all, stay free', !no.length, no.join()); }

// ---- the own address as the password ----
{
  const E = 'elias@example.com'; const near = (pw, e = E) => nearAddress(pw, e);
  ok('the address itself, whatever the capitals, and a password that holds it', near(E) && near('Elias@Example.com') && near(`x${E}1`) && near(`  ${E}`));
  ok('the part in front of the @ with digits and signs around it', ['elias2027', 'Elias-2027!', '2027elias', 'ELIAS!!!!', '__elias__99'].every((x) => near(x)));
  ok('one name of an address with several, and the whole of it', ['muster-2027!', 'Eva12345', 'eva.muster99', 'EvaMuster'].map((x) => near(x, 'eva.muster@example.com')).join() === 'true,true,true,true');
  { const no = ['evamuster2027', 'EvaMuster99', 'Eva-Muster-99', 'eva_muster!2027', '#EVA MUSTER#'].filter((x) => !near(x, 'eva.muster@example.com')); ok('the names of an address written together, or with other signs between them', !no.length, no.join()); }
  { const no = ['musterEva2027', 'eva2027muster', 'evamusterin2027', 'Eva-mag-Muster-7', 'Zug-nach-Graz-17'].filter((x) => near(x, 'eva.muster@example.com')); ok('but not in another order, with digits between them or with more letters', !no.length, no.join()); }
  ok('a part in front of the @ without letters is met when the password is nothing else', near('49151234567', '49151234567@example.com') && near('49151234567!', '49151234567@example.com') && near('#4915-1234567', '49151234567@example.com') && near('4915 1234567', '4915.1234567@example.com') && !near('491512345678', '49151234567@example.com') && !near('49151234567x', '49151234567@example.com'));
  ok('digits in the address do not save it', near('elias2027', 'elias99@example.com') && near('elias99!!', 'elias99@example.com'));
  { const no = ['Elias-mag-Katzen-7', 'Zug-nach-Graz-17', 'elias2027x', 'mein-elias-2027', 'example-2027', 'beispiel!2027'].filter((x) => near(x)); ok('only the whole name counts: a password that merely holds it stays free, and the part behind the @ alone says nothing', !no.length, no.join()); }
  ok('names under three letters are not counted', !near('ab123456', 'ab@example.com') && !near('12345678', '12@example.com') && !near('a-b-2027', 'a.b@example.com'));
  ok('without an address nothing is refused here', !nearAddress('elias2027', '') && !nearAddress('elias2027', undefined) && !nearAddress('elias2027', null) && !nearAddress('', E) && !nearAddress('elias2027', 'elias'));
}

// ---- how the server uses them (read as text: importing it would start it) ----
const src = fs.readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
ok('no password is computed past the line', !/\bbcrypt\.(?:hash|compare)\(/.test(src) && /const hashPw = [^\n]*hashTurn\(/.test(src) && /const checkPw = [^\n]*hashTurn\(/.test(src));
const route = (name) => { const i = src.indexOf(`api.post('${name}'`); const j = src.indexOf('\napi.post(', i + 1); return i < 0 || j < 0 ? '' : src.slice(i, j); };
ok('the list and the address are asked where a password is set, never at a sign-in', /const checkNewPassword = [^\n]*tooCommon\(pw\)[^\n]*nearAddress\(pw, email\)/.test(src) && [...src.matchAll(/tooCommon\(/g)].length === 1 && [...src.matchAll(/nearAddress\(/g)].length === 1 && [...src.matchAll(/checkNewPassword\(/g)].length === 2
  && /^\s*checkNewPassword\(pw, email\);/m.test(route('/auth/register')) && /const who = await linkOwner\(token\);\n\s*checkNewPassword\(pw, who\?\.email\);/.test(route('/auth/reset')) && ['/auth/login', '/auth/confirm', '/auth/google'].every((x) => route(x).length > 200 && !/checkNewPassword|tooCommon|nearAddress/.test(route(x))));
// the rule itself, taken out of the file: what it refuses, in which order, and in which words
{
  const i = src.indexOf('const checkNewPassword ='); const j = src.indexOf('\n', i); const said = (pw, email) => { try { new Function('fail', 'pwBytes', 'MAX_PW_BYTES', 'tooCommon', 'nearAddress', `${src.slice(i, j)}\nreturn checkNewPassword;`)((status, text) => { throw Object.assign(new Error(text), { status }); }, (x) => Buffer.byteLength(x), 72, tooCommon, nearAddress)(pw, email); return ''; } catch (e) { return `${e.status} ${e.message}`; } };
  const E = 'elias@example.com'; const all = [said('kurz', E), said('ä'.repeat(40), E), said('Werkbank2027!', E), said('Elias-2027!', E), said(E, E)];
  ok('a good password passes, with and without an address', said('Zug-nach-Graz-17', E) === '' && said('Zug-nach-Graz-17') === '' && said('Elias-mag-Katzen-7', E) === '');
  ok('too short, too long, too common, too near the address: each is a 400 with its sentence', all.every((x) => /^400 /.test(x)) && /8 Zeichen/.test(all[0]) && /72/.test(all[1]) && /haben zu viele/.test(all[2]) && /E-Mail-Adresse/.test(all[3]) && all[3] === all[4] && new Set(all).size === 4, all.join(' | '));
  ok('the address is only asked with an address: a dead link brings none', said('Elias-2027!') === '' && said('Elias-2027!', undefined) === '');
  // the sign-in page of the private site shows the sentence of a 400 as it is, unless it holds the word "Link" (then: "the link is dead")
  const tor = fs.readFileSync(new URL('../server/tor.js', import.meta.url), 'utf8');
  ok('every sentence ends with what to do, names no rule that was hit beyond its kind, and none is taken for a dead link', all.every((x) => !/Link/i.test(x) && x.length < 130) && all.slice(2).every((x) => /Nimm bitte ein anderes\.$/.test(x) && !/elias|werkbank|ziffer/i.test(x)) && /r\.status === 400 && \/Link\/\.test\(/.test(tor) && /was === 'neu' && r\.status === 400 && r\.j\.error \? String\(r\.j\.error\)/.test(tor), all.join(' | '));
}

// ---- the codes of "the line at the database is full", as the installed driver names them ----
const need = createRequire(new URL('../server/index.js', import.meta.url)); let pool = '';
try { pool = fs.readFileSync(need.resolve('mysql2').replace(/index\.js$/, 'lib/base/pool.js'), 'utf8'); } catch { /* server/node_modules is not there */ }
if (pool) {
  const codes = [...new Set([...pool.matchAll(/code\s*=\s*'([A-Z_]+)'/g)].map((m) => m[1]))]; const down = /const DB_DOWN = new Set\(\[([\s\S]*?)\]\)/.exec(src)?.[1] ?? '';
  ok('every refusal of the installed database driver counts as "ask again"', codes.length > 0 && codes.every((c) => down.includes(`'${c}'`)), codes.join());
} else console.log('NOTE server/node_modules fehlt: die Codes des Datenbanktreibers sind nicht verglichen');
// ---- half a character: bcryptjs computes on it for seconds and takes gigabytes ----
{
  const h = makeHasher(); const t = Date.now(); const half = 'abc\ud800defgh';
  const hash = await h.hash(half, 4); const same = await h.compare(half, hash); const other = await h.compare('\udc00', hash);
  ok('a lone surrogate costs no time and the same password still fits', same === true && other === false && Date.now() - t < 2000, `${same} ${other} ${Date.now() - t} ms`);
  const line = fs.readFileSync(new URL('../server/passwoerter.js', import.meta.url), 'utf8'); ok('what the thread could not compute is not repeated on the main thread', !/if \(bad\) here/.test(line));
}
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
