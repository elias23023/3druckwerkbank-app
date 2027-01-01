// node scripts/passwoerter-test.mjs   server/passwoerter.js: the line for password hashes (who waits, who is turned away, who goes
// first), the thread that computes them, the list of passwords nobody may choose. Neither a server nor a database.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { makeHasher, makeLine, tooCommon, COMMON_COUNT, LINE_MAX } from '../server/passwoerter.js';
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

{
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wb-stumm-')), 'stumm.mjs'); fs.writeFileSync(f, "import { parentPort } from 'node:worker_threads'; parentPort.on('message', () => {});");
  const faults = []; const h2 = makeHasher(pathToFileURL(f), (e) => faults.push(e.message), 400);
  const r = await Promise.race([h2.hash('eins-zwei-drei', 6), new Promise((go) => { setTimeout(() => go('steht'), 4000); })]);
  ok('a thread that never answers: given up, computed here', /^\$2[aby]\$06\$/.test(r) && faults.join() === 'silent' && !h2.threaded(), `${r} ${faults}`); fs.rmSync(path.dirname(f), { recursive: true, force: true });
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

// ---- how the server uses them (read as text: importing it would start it) ----
const src = fs.readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
ok('no password is computed past the line', !/\bbcrypt\.(?:hash|compare)\(/.test(src) && /const hashPw = [^\n]*hashTurn\(/.test(src) && /const checkPw = [^\n]*hashTurn\(/.test(src));
ok('the list is asked where a password is set, never at a sign-in', /const checkNewPassword = [^\n]*tooCommon\(pw\)/.test(src) && [...src.matchAll(/tooCommon\(/g)].length === 1 && [...src.matchAll(/^\s*checkNewPassword\(pw\)/gm)].length === 2);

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
