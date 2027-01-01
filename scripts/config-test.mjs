// node scripts/config-test.mjs
//   The reader of werkbank-private/config.php (phpPairs in server/index.js) on its own, without starting the server:
//   comments, double quotes, joined strings, a key given twice. Importing server/index.js would start the server, so the
//   function is taken out of the file as text. In the same way: the operator's contact line (config key, cleaning, where the
//   health answer carries it), the limits (a full limit names the wait that the answer sends as Retry-After) and the line the
//   start writes when the database does not count in UTC.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { stagingDomain, isStaging } from '../server/staging.js';
const src = fs.readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
const a = src.indexOf('function phpPairs'); const b = src.indexOf('\nfunction loadConfig');
if (a < 0 || b < a) { console.error('phpPairs nicht gefunden'); process.exit(1); }
const phpPairs = new Function(src.slice(a, b).replace('function phpPairs', 'return function phpPairs'))();
let bad = 0, all = 0;
const ok = (name, cond, info = '') => { all += 1; console.log(cond ? 'OK  ' : 'FAIL', name, cond ? '' : info); if (!cond) bad += 1; };
const t = (name, php, want) => { const got = phpPairs(php); ok(name, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got)); };
t('einfach', "<?php return ['db_pass' => 'neu', 'db_name' => 'x'];", { db_pass: 'neu', db_name: 'x' });
t('alter Wert als Kommentar', "<?php return [\n // 'db_pass' => 'alt',\n 'db_pass' => 'neu',\n];", { db_pass: 'neu' });
t('Raute und Block', "<?php return [\n # 'a' => '1',\n /* 'a' => '2', */ 'a' => '3' ];", { a: '3' });
t('doppelter Schlüssel: der letzte gilt', "['a' => '1', 'a' => '2']", { a: '2' });
t('doppelte Anführungszeichen', '["a" => "b c"]', { a: 'b c' });
t('Hochkomma und Rückstrich', "['a' => 'x\\'y\\\\z']", { a: "x'y\\z" });
t('zusammengesetzt', "['a' => 'eins' . 'zwei']", { a: 'einszwei' });
t('Adresse mit //', "['base_url' => 'https://example.com/x'] // Ende", { base_url: 'https://example.com/x' });
t("ohne Anführungszeichen: true und false", "<?php return ['privat' => true, 'aus' => FALSE, 'db_name' => 'x'];", { privat: 'true', aus: '', db_name: 'x' });
t('nackte Zahlen und null', "<?php return ['privat' => 1, 'aus' => 0, 'nichts' => null, 'smtp_port' => 587 ];", { privat: '1', aus: '0', nichts: '', smtp_port: '587' });
t('nackt und in Anführungszeichen gemischt: der letzte Wert gilt', "['a' => true, 'a' => 'nein', 'b' => 'x', 'b' => 0]", { a: 'nein', b: '0' });
{ const got = phpPairs("<?php return ['privat' => yes, 'x' => getenv('Y'), 'y' => 0x1, 'z' => ['a' => 'b'], 'db_name' => 'n'];"); ok('ein Wert, den niemand lesen kann: der Schlüssel ist da, der Wert nicht', ['privat', 'x', 'y', 'z'].every((k) => k in got && got[k] === undefined) && got.db_name === 'n' && got.a === 'b', JSON.stringify(Object.entries(got))); }
t('auskommentiertes true zählt nicht', "<?php return ['a' => '1', // 'privat' => true\n];", { a: '1' });
t('array()', "<?php return array('a' => 'b');", { a: 'b' });
// ---- `privat` in config.php: a missing privat.json keeps the site closed ----
{
  const i = src.indexOf('function loadPrivate('); const j = src.indexOf('\nconst env = loadConfig()'); const loadPrivate = new Function('path', 'fs', 'fileURLToPath', 'staging', 'process', 'here0', `${src.slice(i, j).replace('fileURLToPath(import.meta.url)', 'here0')}\nreturn loadPrivate;`)(path, fs, null, null, { env: {} }, '/home/niemand/domains/beispiel.invalid/public_html/index.js');
  // from the line in the file to "closed": the real loadConfig over a file, and the question the start asks
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-config-')); const file = path.join(dir, 'config.php'); const lc = src.slice(src.indexOf('function loadConfig'), src.indexOf('\nconst appFile')).replace('fileURLToPath(import.meta.url)', "'/x/index.js'");
  const must = new Function('env', `return ${/loadPrivate\((!!env[^\n]+)\);/.exec(src)[1]};`); const closes = (line, e = {}) => { fs.writeFileSync(file, `<?php return ['db_name' => 'x', ${line}];`); return must(new Function('fs', 'path', 'os', 'process', 'phpPairs', `${lc}\nreturn loadConfig();`)(fs, path, os, { env: { WERKBANK_CONFIG: file, ...e } }, phpPairs)); };
  for (const v of ['true', 'TRUE', '1', "'1'", "'ja'", 'yes', 'ja()', '2']) ok(`'privat' => ${v}: zu`, closes(`'privat' => ${v}`));
  for (const v of ['false', '0', "''", "'nein'", 'null', '0.0']) ok(`'privat' => ${v}: offen`, !closes(`'privat' => ${v}`));
  ok('ohne die Zeile offen, die Umgebung hat Vorrang', !closes("'a' => 'b'") && !closes("'privat' => yes", { WERKBANK_NUR_PRIVAT: '0' }) && closes("'privat' => false", { WERKBANK_NUR_PRIVAT: '1' })); fs.rmSync(dir, { recursive: true, force: true });
  const open = loadPrivate(false); const shut = loadPrivate(true);
  ok('ohne privat.json: offen wie immer', open.on === false && open.emails.size === 0);
  ok('ohne privat.json, aber privat => true: zu, und niemand steht auf der Liste', shut.on === true && shut.lost === true && shut.emails.size === 0 && shut.accounts.length === 0);
  ok('die erste Zeile im Protokoll sagt, ob die Seite privat ist', /private=\$\{PRIVATE\.on\}/.test(src) && /privat: 'WERKBANK_NUR_PRIVAT'/.test(src));
  // a list that is there but cannot be read, or names nobody: closed, and nobody on it. The server then asks every session to come
  // again instead of calling it signed out (LIST_AWAY; played against the real server in scripts/zugang-tuer.mjs).
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-privat-')); const liste = path.join(dir2, 'privat.json');
  const lies = (text) => { fs.writeFileSync(liste, text); return new Function('path', 'fs', 'fileURLToPath', 'staging', 'process', 'here0', `${src.slice(i, j).replace('fileURLToPath(import.meta.url)', 'here0')}\nreturn loadPrivate;`)(path, fs, null, null, { env: { WERKBANK_PRIVAT: liste } }, '/home/niemand/domains/beispiel.invalid/public_html/index.js')(false); };
  for (const [was, text] of [['ein Komma zu viel', '{ "emails": ["a@example.com",] }'], ['leer', ''], ['keine Liste darin', '{ "emails": "a@example.com" }'], ['niemand genannt', '{ "emails": [] }']]) { const p = lies(text); ok(`privat.json, ${was}: zu, niemand steht auf der Liste`, p.on === true && p.emails.size === 0 && p.accounts.length === 0 && !p.lost); }
  const gut = lies('\uFEFF{ "emails": [" A@Example.com "] }'); ok('privat.json in Ordnung: zu, die Adresse steht klein geschrieben auf der Liste', gut.on === true && gut.emails.size === 1 && gut.emails.has('a@example.com')); fs.rmSync(dir2, { recursive: true, force: true });
  ok('ohne lesbare Adresse gilt keine Sitzung als abgemeldet: der Server fragt wieder, und sagt es beim Start', /const LIST_AWAY = PRIVATE\.on && !PRIVATE\.emails\.size;/.test(src) && /if \(u && LIST_AWAY\) throw Object\.assign\(new ApiError\(503, [^\n]*'db'\)/.test(src) && src.indexOf('if (u && LIST_AWAY) throw') < src.indexOf('return u && allowed(u.email) ? u : null') && /if \(LIST_AWAY\) console\.error\(/.test(src));
}
// Exercise only the path and URL rules. No config, database, mail transport or network.
const rules = src.slice(src.indexOf('const BASE_URL ='), src.indexOf('const SESSION_DAYS ='));
const baseUrl = new Function('stagingDomain', 'onStaging', 'env', rules + '\nreturn BASE_URL;');
const site = 'antiquewhite-falcon-428175.hostingersite.com';
const env = { BASE_URL: 'https://other.invalid' };
for (const [dir, want] of [[site, 'https://' + site], [site + '.invalid', env.BASE_URL], ['example.invalid', env.BASE_URL]]) {
  const got = baseUrl(stagingDomain, isStaging('/home/test/domains/' + dir + '/public_html/server/index.js'), env);
  ok('Mail-Link für ' + dir, got === want, got);
}

// ---- the operator's contact line: from config.php (`contact`) or WERKBANK_CONTACT into the health answer, for members only on a private site ----
const cut = (from, to) => { const i = src.indexOf(from); const j = src.indexOf(to, i + 1); return i < 0 || j < 0 ? '' : src.slice(i, j); };
const contactRule = cut('const CONTACT =', '\n');
const contact = (value) => new Function('env', contactRule + '\nreturn CONTACT;')(value === undefined ? {} : { WERKBANK_CONTACT: value });
ok('Kontakt: Regel gefunden', contactRule.length > 20);
if (contactRule) {
  ok('Kontakt: nichts eingetragen ist leer', contact(undefined) === '' && contact('') === '' && contact('  \n ') === '');
  ok('Kontakt: eine Zeile bleibt, wie sie ist', contact(' Elke Beispiel, post@example.org ') === 'Elke Beispiel, post@example.org');
  ok('Kontakt: Umbrüche und Steuerzeichen werden Leerzeichen', contact('Zeile eins\r\nZeile zwei\u0000\u2028Ende') === 'Zeile eins Zeile zwei Ende', JSON.stringify(contact('Zeile eins\r\nZeile zwei\u0000\u2028Ende')));
  ok('Kontakt: höchstens 200 Zeichen', contact('x'.repeat(500)).length === 200);
}
ok('Kontakt: Schlüssel `contact` der Konfiguration, in der Umgebung WERKBANK_CONTACT', /\bcontact: 'WERKBANK_CONTACT'/.test(cut('function loadConfig', '\nconst appFile')) && !/env\.CONTACT\b/.test(src));
const example = phpPairs(fs.readFileSync(new URL('../docs/werkbank-config.example.php', import.meta.url), 'utf8'));
ok('Kontakt: die Vorlage der Konfiguration nennt den Schlüssel (leer)', example.contact === '' && example.db_name !== undefined, JSON.stringify(Object.keys(example)));
const health = cut("api.get('/health'", "api.get('/auth/me'");
ok('Kontakt: in der Antwort für Mitglieder, nicht in der kurzen für Fremde', /const state = \{[^}]*\bcontact: CONTACT\b[^}]*\}/.test(health) && /const shut = \{[^}]*\}/.test(health) && !/const shut = \{[^}]*contact[^}]*\}/.test(health));

// ---- limits: a full one names the wait (the answer sends it as Retry-After) ----
// The code between the two marks runs here with a database made of a list: `rows` are the ages (seconds) of the attempts in the window.
class Refused extends Error { constructor(status, message, kind, retry) { super(message); this.status = status; this.kind = kind; this.retry = retry ?? 0; } }
const fail = (status, message, kind, retry) => { throw new Refused(status, message, kind, retry); };
const WINDOW = 900; const clock = { t: 1_000_000_000_000, now() { return this.t; } };
const limitCode = cut('const over = new Map()', '\nconst count = async');
const limits = (db) => new Function('fail', 'q', 'one', 'LIMIT_WINDOW', 'LIMIT_S', 'Date', limitCode + '\nreturn { hit, freeIn, tooMany };')(fail, db.q, db.one, 'INTERVAL 15 MINUTE', WINDOW, clock);
const fakeDb = () => {
  const db = { rows: [], asked: [], broken: false,
    q: async (sql) => { db.asked.push(sql); if (sql.startsWith('INSERT INTO attempts')) db.rows.push(0); return {}; },
    one: async (sql) => {
      db.asked.push(sql);
      if (sql.startsWith('SELECT COUNT(*)')) return { n: db.rows.filter((age) => age < WINDOW).length };
      if (db.broken) throw Object.assign(new Error('gone'), { code: 'ECONNRESET' });
      const off = Number(/OFFSET (\d+)$/.exec(sql)?.[1] ?? NaN); const row = db.rows.filter((age) => age < WINDOW).sort((a, b) => a - b)[off]; // newest first
      return row === undefined ? null : { s: WINDOW - row };
    } };
  return db;
};
const refusal = async (run) => { try { await run(); return null; } catch (e) { return e; } };
ok('Grenze: Code gefunden', limitCode.includes('async function hit') && limitCode.includes('async function freeIn'));
if (limitCode) {
  let db = fakeDb(); let L = limits(db);
  db.rows = [600, 500, 400]; // three attempts, 10, 8:20 and 6:40 minutes old
  ok('Grenze: unter der Grenze geht es durch', (await refusal(() => L.hit('k', 4))) === null && db.rows.length === 4);
  let e = await refusal(() => L.hit('k', 4)); // the fifth: over. Room again when two have left (the next attempt writes its row first): the 500 s old one, in 400 s
  ok('Grenze: voll heißt 429 mit der Wartezeit bis zum nächsten freien Platz', e?.status === 429 && e.kind === 'rate' && e.retry === 401, `${e?.status} ${e?.retry}`);
  ok('Grenze: die Frage nennt das Fenster und den Platz', db.asked.some((sql) => /TIMESTAMPDIFF\(SECOND, NOW\(\), DATE_ADD\(at, INTERVAL 15 MINUTE\)\).*ORDER BY at DESC LIMIT 1 OFFSET 3$/.test(sql)), db.asked.at(-1));
  const before = db.asked.length; clock.t += 20_000; e = await refusal(() => L.hit('k', 4));
  ok('Grenze: wer weiterklopft, bekommt die Restzeit aus dem Gedächtnis, ohne Datenbank', e?.status === 429 && e.retry === 381 && db.asked.length === before, `${e?.retry} ${db.asked.length - before}`);
  // a short wait: the memory must not outlast it, or the request is still refused at the time the answer named
  db = fakeDb(); L = limits(db); db.rows = [897, 896, 1]; e = await refusal(() => L.hit('kurz', 3));
  ok('Grenze: kurze Wartezeit wird genannt', e?.retry === 5, String(e?.retry));
  clock.t += 5000; db.rows = [1, 0]; e = await refusal(() => L.hit('kurz', 3));
  ok('Grenze: nach der genannten Zeit fragt der Server wieder die Datenbank', e === null && db.rows.length === 3, `${e?.status} ${e?.retry}`);
  db = fakeDb(); L = limits(db); db.rows = [5, 4, 3]; db.broken = true; e = await refusal(() => L.hit('weg', 2));
  ok('Grenze: lässt sich die Wartezeit nicht lesen, bleibt es bei 429 und dem ganzen Fenster', e?.status === 429 && e.retry === WINDOW, `${e?.status} ${e?.retry} ${e?.code}`);
  db = fakeDb(); L = limits(db); db.rows = Array.from({ length: 30 }, (_, i) => 30 + i * 10); // 30 failed sign-ins, the oldest 320 s old
  ok('Grenze: gezählte Fehlversuche (Anmeldung): frei, wenn der älteste das Fenster verlässt', (await L.freeIn('loginfail', 29)) === WINDOW - 320 + 1, String(await L.freeIn('loginfail', 29)));
  e = await refusal(() => L.tooMany()); ok('Grenze: ohne bekannte Wartezeit keine Angabe', e?.status === 429 && e.retry === 0);
}
const writeCode = cut('const writes = new Map();', '\nconst googleKeys');
ok('Speichern: Code gefunden', writeCode.includes('function writeLimit'));
if (writeCode) {
  const writeLimit = new Function('fail', 'Date', writeCode + '\nreturn writeLimit;')(fail, clock);
  let e = null; for (let i = 0; i < 60 && !e; i++) { e = await refusal(async () => writeLimit(7, 60, 'ops')); clock.t += 500; } // one every half second: the first is 30 s old at the end
  ok('Speichern: 60 in einer Minute gehen durch', e === null);
  e = await refusal(async () => writeLimit(7, 60, 'ops'));
  ok('Speichern: der nächste bekommt 429 und die Sekunden bis zum freien Platz', e?.status === 429 && e.kind === 'rate' && e.retry === 30, `${e?.status} ${e?.retry}`);
  ok('Speichern: ein anderes Konto und eine andere Aktion sind nicht betroffen', (await refusal(async () => writeLimit(8, 60, 'ops'))) === null && (await refusal(async () => writeLimit(7, 60, 'upload'))) === null);
  clock.t += e.retry * 1000; ok('Speichern: nach der genannten Zeit geht es wieder', (await refusal(async () => writeLimit(7, 60, 'ops'))) === null);
}
ok('Antwort: eine bekannte Wartezeit steht als Retry-After im Kopf', /if \(err\.retry > 0\) res\.set\('Retry-After', String\(Math\.ceil\(err\.retry\)\)\)/.test(cut('api.use((err, req, res, _next)', "app.use('/api', api)")) && /constructor\(status, message, kind = 'error', retry = 0\)/.test(src));

// ---- the clock of the database: every limit counts with it, so the start says when it is not UTC ----
const clockCode = cut('const dbClockNote =', '\nasync function startUp');
ok('clock of the database: code found', clockCode.includes('function askDbClock'));
if (clockCode) {
  // the code as it stands, with a database that answers what the test says, and the log as a list
  const server = (answer) => { const o = { asked: [], log: [] }; o.fn = new Function('one', 'console', clockCode + '\nreturn { dbClockNote, askDbClock };')(async (sql) => { o.asked.push(sql); return answer(); }, { error: (x) => o.log.push(x) }); return o; };
  const settle = () => new Promise((r) => { setTimeout(r, 10); });
  const { dbClockNote } = server(() => null).fn;
  ok('clock of the database: in UTC not a word', dbClockNote(0) === '' && dbClockNote(0, 'SYSTEM/UTC') === '' && dbClockNote(NaN) === '' && dbClockNote(undefined) === '');
  ok('clock of the database: otherwise one sentence with the distance, ahead of UTC and behind it', /^note datenbank: rechnet nicht in UTC \(Abstand 120 Minuten, Zone SYSTEM\/CEST\)\. /.test(dbClockNote(120, 'SYSTEM/CEST')) && /Abstand -300 Minuten\)/.test(dbClockNote(-300)) && /Zeitumstellung/.test(dbClockNote(60)), dbClockNote(120, 'SYSTEM/CEST'));
  let s = server(() => ({ m: 60, z: 'Europe/Vienna/CET' })); s.fn.askDbClock(); s.fn.askDbClock(); await settle(); s.fn.askDbClock(); await settle();
  ok('clock of the database: one question that only reads and one line in the log, however many steps the start has', s.asked.length === 1 && /^SELECT /.test(s.asked[0]) && !/\b(?:SET|UPDATE|INSERT|DELETE|ALTER|CREATE|DROP)\b/i.test(s.asked[0]) && s.log.length === 1 && /^\d{4}-\d\d-\d\dT[\d:.]+Z note datenbank: rechnet nicht in UTC \(Abstand 60 Minuten, Zone Europe\/Vienna\/CET\)/.test(s.log[0]), JSON.stringify([s.asked.length, s.log]));
  s = server(() => ({ m: '0', z: 'SYSTEM/UTC' })); s.fn.askDbClock(); await settle(); ok('clock of the database: when it counts in UTC the log stays silent', s.asked.length === 1 && s.log.length === 0, JSON.stringify(s.log));
  s = server(() => ({ m: 120, z: 'SYS\nTEM <b>\u0000 x'.repeat(9) })); s.fn.askDbClock(); await settle(); ok('clock of the database: the name of the zone reaches the log as one clean, short line', s.log.length === 1 && !/[\n<>\u0000 ]{2}|[<>\n\u0000]/.test(s.log[0]) && s.log[0].length < 260, JSON.stringify(s.log));
  // an answer nobody can read, and a database that fails: no line, no fault that anybody has to catch (an unhandled rejection ends the process)
  let loud = 0; const onLoud = () => { loud += 1; }; process.on('unhandledRejection', onLoud);
  for (const answer of [() => null, () => ({ m: null }), () => ({}), () => { throw Object.assign(new Error('gone'), { code: 'ECONNRESET' }); }]) { s = server(answer); s.fn.askDbClock(); await settle(); if (s.log.length) loud += 1; }
  await settle(); process.off('unhandledRejection', onLoud);
  ok('clock of the database: no readable answer, or a query that fails: not a word, and the start never hears of it', loud === 0, String(loud));
  ok('clock of the database: asked in the start, after a step that went through, nowhere else, and never set', /try \{ await steps\[i\]\[1\]\(\); i \+= 1; wait = 2000; tables = true; askDbClock\(\); \}/.test(src) && [...src.matchAll(/askDbClock\(\)/g)].length === 2 && !/SET\s+(?:SESSION\s+|GLOBAL\s+|@@)?time_zone/i.test(src));
}
console.log(bad ? `${bad} FEHLER` : `${all} OK`); process.exit(bad ? 1 : 0);
