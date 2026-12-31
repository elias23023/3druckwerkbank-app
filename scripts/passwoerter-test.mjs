// node scripts/passwoerter-test.mjs   server/passwoerter.js: the line for password hashes (who waits, who is turned away, who goes
// first), the thread that computes them, the list of passwords nobody may choose. Neither a server nor a database.
import fs from 'node:fs';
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
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
