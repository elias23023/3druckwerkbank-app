#!/usr/bin/env node
// The mails of the server, played with the REAL links: a small mailbox of its own (SMTP on this machine) receives what the real
// server/index.js sends; the test opens the links in it. Covers registration and confirmation, "you already have an account",
// new password, invitation, the private site, and that no mail goes where it must not go; then what a stranger who knows an address
// and the holder of a lost device must not be able to do (review of 30 Dec: konto-1 to konto-9); then the devices of an account and the
// second step with every attack we could think of (scripts/zugang-faelle.mjs, zugang-angriff.mjs), and a bad day: mailbox away, a crowd at the door (zugang-haerte.mjs), a step that fails half way, a private list that cannot be read (zugang-tuer.mjs). Nothing leaves this machine.
//
//   node scripts/mail-test.mjs [--module <node_modules>] [--port 3161] [--browser] [--public <dist>]
//     --module    try other packages than server/node_modules (before an update)
//     --browser   also open the reset link in Chromium, on the open site and at the gate (needs a surface built from this stand, in server/public or where --public says)
// Needs: a running MariaDB with root access (see scripts/ws-lokal.sh). Makes and drops the database wb_mail.
import net from 'node:net'; import http from 'node:http'; import zlib from 'node:zlib'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { zugangFaelle } from './zugang-faelle.mjs'; import { zugangAngriffe } from './zugang-angriff.mjs'; import { zugangHaerte } from './zugang-haerte.mjs'; import { zugangEinladung } from './zugang-einladung.mjs'; import { zugangTuer } from './zugang-tuer.mjs';
import { spawn, execFileSync } from 'node:child_process'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const PORT = Number(arg('port', 3161)), MODULES = path.resolve(arg('module', path.join(REPO, 'server/node_modules'))), BROWSER = process.argv.includes('--browser');
const DB = 'wb_mail' + (Number(arg('port', 3161)) === 3161 ? '' : '_' + arg('port', '')), SITE = 'https://werkbank.example';
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-mail-')); fs.chmodSync(T, 0o700);
const geheim = () => crypto.randomBytes(12).toString('base64url') + 'aA1!';
/** quiet: a statement that is meant to be refused; what `mariadb` says about it ("ERROR 1062 ...") stays out of the log, where it read like the cause of a real failure */
const sql = (s, quiet = false) => execFileSync('mariadb', ['-uroot', '-N', '-e', s, ...(s.startsWith('DROP DATABASE') || s.includes('CREATE DATABASE') ? [] : [DB])], quiet ? { stdio: ['pipe', 'pipe', 'ignore'] } : undefined).toString().trim();
let bad = 0, n = 0; const ok = (what, cond, info = '') => { n++; if (!cond) bad++; console.log(`${cond ? 'OK  ' : 'FAIL'} ${what}${cond ? '' : '  ' + String(info).slice(0, 300)}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the mailbox ----
const box = [], zettel = []; // zettel: the short notes about an account ("signed in with a new device"), apart from the mails somebody asked for
const stoer = { nein: false }; // the mailbox refuses every address for now
const postfach = (s) => {
  let buf = '', data = false, m = { rcpt: [] }, login = 0; const say = (x) => s.write(x + '\r\n'); say('220 postfach.example');
  s.on('error', () => {});
  s.on('data', (d) => {
    buf += d.toString('utf8');
    for (;;) {
      if (data) { const e = buf.indexOf('\r\n.\r\n'); if (e < 0) return; m.raw = buf.slice(0, e); buf = buf.slice(e + 5); data = false; (/Öffne die Seite selbst im Browser/.test(lies(m).text) ? zettel : box).push(m); m = { rcpt: [] }; say('250 ok'); continue; }
      const e = buf.indexOf('\r\n'); if (e < 0) return; const l = buf.slice(0, e); buf = buf.slice(e + 2); const c = l.toUpperCase();
      if (login) { login--; say(login ? '334 UGFzc3dvcmQ6' : '235 ok'); }
      else if (c.startsWith('EHLO')) { say('250-postfach.example'); say('250-SMTPUTF8'); say('250-8BITMIME'); say('250 AUTH PLAIN LOGIN'); }
      else if (c.startsWith('AUTH PLAIN')) say('235 ok'); else if (c.startsWith('AUTH LOGIN')) { login = 2; say('334 VXNlcm5hbWU6'); }
      else if (c.startsWith('MAIL FROM')) { m.from = /<([^>]*)>/.exec(l)?.[1]; say('250 ok'); } else if (c.startsWith('RCPT TO') && stoer.nein) say('451 4.3.0 try again later'); else if (c.startsWith('RCPT TO')) { m.rcpt.push(/<([^>]*)>/.exec(l)?.[1]); say('250 ok'); }
      else if (c === 'DATA') { data = true; say('354 go'); } else if (c === 'QUIT') { say('221 bye'); s.end(); return; } else say('250 ok');
    }
  });
};
const smtp = net.createServer(postfach);
// a second mailbox that opens late (its port is known before)
const spaeterPost = await new Promise((r) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r({ port, auf: () => new Promise((d) => { const x = net.createServer(postfach); x.unref(); x.listen(port, '127.0.0.1', d); }) })); }); });
await new Promise((r) => smtp.listen(0, '127.0.0.1', r)); const SMTP_PORT = smtp.address().port;
/** header and readable text of a mail (quoted-printable or base64) */
function lies(m) {
  const i = m.raw.indexOf('\r\n\r\n'); const kopf = m.raw.slice(0, i).replace(/\r\n[ \t]+/g, ' '); let t = m.raw.slice(i + 4);
  if (/transfer-encoding: quoted-printable/i.test(kopf)) t = Buffer.from(t.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8');
  else if (/transfer-encoding: base64/i.test(kopf)) t = Buffer.from(t, 'base64').toString('utf8');
  return { ...m, kopf, text: t };
}
/** the next mail after `from`, or null when none comes within `ms` */
async function post(from, ms = 4000) { const end = Date.now() + ms; while (Date.now() < end) { if (box.length > from) return lies(box[from]); await wait(40); } return null; }
const link = (m, was) => new RegExp(`${SITE.replace(/\./g, '\\.')}/#/${was}/([a-f0-9]{64})(?![a-f0-9])`).exec(m?.text ?? '')?.[1];

// ---- the real server, twice: open and private ----
const dbPass = crypto.randomBytes(18).toString('hex'), appSecret = crypto.randomBytes(32).toString('hex'); const PW = geheim(), PW2 = geheim(), PW3 = geheim();
sql(`DROP DATABASE IF EXISTS ${DB}; CREATE DATABASE ${DB} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; ` + ['127.0.0.1', 'localhost'].map((h) => `CREATE USER IF NOT EXISTS '${DB}'@'${h}' IDENTIFIED BY '${dbPass}'; ALTER USER '${DB}'@'${h}' IDENTIFIED BY '${dbPass}'; GRANT ALL ON ${DB}.* TO '${DB}'@'${h}';`).join(' '));
fs.mkdirSync(path.join(T, 'app')); for (const f of fs.readdirSync(path.join(REPO, 'server'))) if (/\.(js|json)$/.test(f)) fs.copyFileSync(path.join(REPO, 'server', f), path.join(T, 'app', f));
fs.symlinkSync(MODULES, path.join(T, 'app/node_modules')); const PUBLIC = path.resolve(arg('public', path.join(REPO, 'server/public'))); if (fs.existsSync(PUBLIC)) fs.symlinkSync(PUBLIC, path.join(T, 'app/public'));
fs.writeFileSync(path.join(T, 'privat.json'), JSON.stringify({ emails: ['mara@example.com', 'gast@example.com', 'zweite@example.com', 'neuling@example.com', 'wirtin@example.com'], accounts: [] }), { mode: 0o600 });
const kids = [];
function start(port, extra = {}) {
  const log = fs.openSync(path.join(T, `server-${port}.log`), 'w');
  const env = { PATH: process.env.PATH, HOME: T, PORT: String(port), DB_HOST: '127.0.0.1', DB_NAME: DB, DB_USER: DB, DB_PASS: dbPass, APP_SECRET: appSecret, BASE_URL: SITE, FILES_DIR: path.join(T, 'files'), SMTP_HOST: '127.0.0.1', SMTP_PORT: String(SMTP_PORT), SMTP_USER: 'no-reply@werkbank.example', SMTP_PASS: 'x', MAIL_FROM: 'no-reply@werkbank.example', WERKBANK_CONTACT: 'frag bei der Werkstattleitung', ...extra };
  const kid = spawn(process.execPath, ['index.js'], { cwd: path.join(T, 'app'), env, stdio: ['ignore', log, log] }); kids.push(kid); return kid;
}
/** after a failure: the end of what each server wrote, before its folder goes (on GitHub nothing else is left of it; the accounts and passwords in there are made up for this run) */
const zeigeLogs = () => { try { for (const f of fs.readdirSync(T).filter((x) => /^server-\d+\.log$/.test(x)).sort()) { const z = fs.readFileSync(path.join(T, f), 'utf8').trimEnd().split('\n').slice(-40); if (z.join('').trim()) console.log(`---- ${f}, last ${z.length} line${z.length === 1 ? '' : 's'} ----\n${z.join('\n')}`); } } catch { /* no folder, nothing to show */ } };
const ende = (code) => { for (const k of kids) k.kill(); smtp.close(); try { sql(`DROP DATABASE IF EXISTS ${DB}`); } catch { /* gone */ } if (code) zeigeLogs(); fs.rmSync(T, { recursive: true, force: true }); process.exit(code); };
process.on('SIGINT', () => ende(1)); process.on('uncaughtException', (e) => { console.error(e); ende(1); });
const bereit = async (port) => { for (let i = 0; i < 60; i++) { try { const h = await (await fetch(`http://localhost:${port}/api/health`)).json(); if (h.mail && h.db && h.bereit) return h; } catch { /* not up yet */ } await wait(250); } console.error(fs.readFileSync(path.join(T, `server-${port}.log`), 'utf8').slice(-1500)); throw new Error(`no server with mail on port ${port}`); };
async function ruf(port, was, body, { cookie = '', kopf = {} } = {}) {
  const o = `http://localhost:${port}`; const r = await fetch(o + was, { method: body === undefined ? 'GET' : 'POST', headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json', Origin: o }), ...(cookie ? { Cookie: cookie } : {}), ...kopf }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch { /* no JSON */ } return { s: r.status, j, t, wart: Number(r.headers.get('retry-after')), cookie: (r.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ') };
}
const frei = () => sql("DELETE FROM attempts");   // the limits (one mail per address in five minutes) are tested once, then cleared between the steps
fs.mkdirSync(path.join(T, 'files')); start(PORT); await bereit(PORT); const A = (w, b, o) => ruf(PORT, w, b, o);

// ---- registration with a real link ----
let k = box.length; let r = await A('/api/auth/register', { email: 'elias@example.com', password: PW }); const antwort = r.t;
ok('registration answers "look into your mail" and signs nobody in', r.s === 200 && r.j.pending === true && !r.cookie, r.t);
let m = await post(k); ok('one mail, from the mailbox of the site, to exactly this address', m && box.length === k + 1 && m.from === 'no-reply@werkbank.example' && m.rcpt.join() === 'elias@example.com', JSON.stringify(m?.rcpt));
ok('the readable sender is the workshop', /^From: "?3Druckwerkbank"? <no-reply@werkbank\.example>$/mi.test(m?.kopf ?? ''), m?.kopf);
const t1 = link(m, 'konto/bestaetigen'); ok('it carries the confirmation link of this site', !!t1, m?.text);
ok('no account before the link was opened', sql("SELECT COUNT(*) FROM users WHERE email='elias@example.com'") === '0' && (await A('/api/auth/login', { email: 'elias@example.com', password: PW })).s === 401);
ok('the token lies only as a hash in the database', sql(`SELECT COUNT(*) FROM pending WHERE token_hash='${t1}'`) === '0' && sql('SELECT COUNT(*) FROM pending') === '1');
r = await A('/api/auth/confirm-who', { token: t1 }); ok('the form can say for whom the link is', r.s === 200 && r.j.email === 'elias@example.com', r.t);
ok('the link alone makes no account, nor does a password that is not the one chosen', (await A('/api/auth/confirm', { token: t1 })).s === 400 && (await A('/api/auth/confirm', { token: t1, password: PW2 })).s === 403 && sql("SELECT COUNT(*) FROM users") === '0');
r = await A('/api/auth/confirm', { token: t1, password: PW }); ok('link and password make the account and sign nobody in', r.s === 200 && r.j.email === 'elias@example.com' && !r.cookie && !r.j.user, r.t);
r = await A('/api/auth/confirm', { token: t1, password: PW }); ok('the link works once', r.s === 400, r.s);
r = await A('/api/auth/login', { email: 'elias@example.com', password: PW }); const alt = r.cookie; ok('signing in with the password works', r.s === 200);

// ---- registering an address that has an account ----
k = box.length; r = await A('/api/auth/register', { email: 'elias@example.com', password: PW2 });
ok('within five minutes no second mail to the same address, same answer', r.t === antwort && !(await post(k, 700)), box.length);
frei(); r = await A('/api/auth/register', { email: 'elias@example.com', password: PW2 }); m = await post(k);
ok('a known address gets the same answer and a mail without any link to an account', r.t === antwort && /schon ein Konto|bereits ein Konto/.test(m?.text ?? '') && !link(m, 'konto/bestaetigen') && !link(m, 'konto/reset'), m?.text);
ok('its password is unchanged', (await A('/api/auth/login', { email: 'elias@example.com', password: PW2 })).s === 401 && (await A('/api/auth/login', { email: 'elias@example.com', password: PW })).s === 200);
{ k = box.length; const a = await A('/api/auth/register', { email: 'elias@example.com', password: 'Elias-2027!' }), b = await A('/api/auth/register', { email: 'niemand@example.com', password: 'Niemand-2027!' }), c = await A('/api/auth/register', { email: 'niemand@example.com', password: 'Werkbank2027!' });
  ok('a password made of the own address or of a common word with digits is refused at the registration, in the same words for a known and an unknown address, and no mail goes out', a.s === 400 && b.s === 400 && a.t === b.t && /E-Mail-Adresse/.test(a.j.error) && c.s === 400 && /haben zu viele/.test(c.j.error) && !(await post(k, 500)) && sql("SELECT COUNT(*) FROM pending WHERE email='niemand@example.com'") === '0', `${a.t} ${b.t} ${c.t}`); }

// ---- addresses that are none, or look like another one ----
frei(); k = box.length;
for (const e of ['a@example.com, b@example.com', 'a@example.com\r\nBcc: b@example.com', '"a@example.com"@boese.example', 'a@example.com (x', '<a@example.com>', 'a@exa mple.com', 'a@b@example.com', 'x <a@example.com>']) { const q = await A('/api/auth/register', { email: e, password: PW }); if (q.s !== 400) ok(`refused as an address: ${JSON.stringify(e)}`, false, q.s + q.t); await A('/api/auth/reset-request', { email: e }); }
frei(); await A('/api/auth/reset-request', { email: 'élias@example.com' });
ok('no mail to anything that is no plain address, or only looks like an existing one', !(await post(k, 900)), JSON.stringify(box.slice(k).map((x) => x.rcpt)));

// ---- a new password with a real link ----
frei(); k = box.length; ok('a forged host without its own origin is refused, and so is one whose origin comes over http', (await A('/api/auth/reset-request', { email: 'elias@example.com' }, { kopf: { 'X-Forwarded-Host': 'boese.example' } })).s === 403 && (await A('/api/auth/reset-request', { email: 'elias@example.com' }, { kopf: { 'X-Forwarded-Host': 'boese.example', Origin: 'http://boese.example' } })).s === 403);
const unbekannt = await A('/api/auth/reset-request', { email: 'niemand@example.com' }); const bekannt = await A('/api/auth/reset-request', { email: 'elias@example.com' }, { kopf: { 'X-Forwarded-Host': 'boese.example', Origin: 'https://boese.example' } }); m = await post(k); await wait(300);
ok('known and unknown address get the same answer, only the known one a mail', unbekannt.t === bekannt.t && unbekannt.s === bekannt.s && box.length === k + 1 && m?.rcpt.join() === 'elias@example.com', box.length - k);
const t2 = link(m, 'konto/reset'); ok('the link points to the site, whatever host the request named', !!t2 && !/boese/.test(m.raw), m?.text);
r = await A('/api/auth/reset-who', { token: t2 }); ok('the form can say for whom the link is; a made-up link says nothing', r.j.email === 'elias@example.com' && (await A('/api/auth/reset-who', { token: 'a'.repeat(64) })).s === 400);
ok('a short password is refused and does not use the link up', (await A('/api/auth/reset', { token: t2, password: 'kurz' })).s === 400);
r = await A('/api/auth/reset', { token: t2, password: 'elias-2027!' }); ok('nor does a password made of the address the link belongs to, and the sentence is one the sign-in page shows', r.s === 400 && /E-Mail-Adresse/.test(r.j.error) && !/Link/.test(r.j.error), r.t);
r = await A('/api/auth/reset', { token: 'a'.repeat(64), password: 'elias-2027!' }); ok('a dead link says only that it is dead', r.s === 400 && /Link/.test(r.j.error) && !/E-Mail-Adresse/.test(r.j.error), r.t);
r = await A('/api/auth/reset', { token: t2, password: PW2 }); ok('the link sets the new password and signs in', r.s === 200 && !!r.cookie, r.t); const neu = r.cookie;
ok('the session from before is over, the new one lives', !(await A('/api/health', undefined, { cookie: alt })).j.user && !!(await A('/api/health', undefined, { cookie: neu })).j.user);
ok('old password out, new one in, link used up', (await A('/api/auth/login', { email: 'elias@example.com', password: PW })).s === 401 && (await A('/api/auth/login', { email: 'elias@example.com', password: PW2 })).s === 200 && (await A('/api/auth/reset', { token: t2, password: PW3 })).s === 400);
frei(); k = box.length; await A('/api/auth/reset-request', { email: 'elias@example.com' }); const t3 = link(await post(k), 'konto/reset'); sql('UPDATE resets SET expires_at = DATE_SUB(NOW(), INTERVAL 1 MINUTE)');
ok('a link older than an hour is dead', (await A('/api/auth/reset', { token: t3, password: PW3 })).s === 400);

// ---- an invitation with a real link ----
frei(); r = await A('/api/workshops', { name: 'Verein\r\nBcc: x@example.com' }, { cookie: neu }); const wid = r.j.id ?? r.j.workshop?.id; k = box.length;
r = await A(`/api/workshops/${wid}/invites`, { email: 'mara@example.com', role: 'reader' }, { cookie: neu }); m = await post(k); const t4 = link(m, 'einladung');
ok('the invitation goes to the invited person only, with a link', r.s === 200 && m?.rcpt.join() === 'mara@example.com' && !!t4 && !/^Bcc:/mi.test(m.kopf), r.t + (m?.kopf ?? ''));
r = await A('/api/invites/accept', { token: t4 }, { cookie: neu }); ok('another account cannot take it', r.s >= 400, r.s);
frei(); k = box.length; await A('/api/auth/register', { email: 'mara@example.com', password: PW }); await A('/api/auth/confirm', { token: link(await post(k), 'konto/bestaetigen'), password: PW }); const mara = (await A('/api/auth/login', { email: 'mara@example.com', password: PW })).cookie;
r = await A('/api/invites/accept', { token: t4 }, { cookie: mara }); ok('the invited account can, as a reader', r.s === 200 && (await A('/api/workshops', undefined, { cookie: mara })).j.workshops?.some((w) => w.id === wid && w.role === 'reader'), r.t);
ok('and only once', (await A('/api/invites/accept', { token: t4 }, { cookie: mara })).s >= 400);

// ---- the private site ----
frei(); start(PORT + 1, { WERKBANK_PRIVAT: path.join(T, 'privat.json') }); await bereit(PORT + 1); const P = (w, b, o) => ruf(PORT + 1, w, b, o); k = box.length;
const fremd = await P('/api/auth/reset-request', { email: 'elias@example.com' }), gelistet = await P('/api/auth/reset-request', { email: 'mara@example.com' }); m = await post(k); await wait(300);
ok('private: only a listed address gets a mail, the answer is the same', fremd.t === gelistet.t && box.length === k + 1 && m?.rcpt.join() === 'mara@example.com', box.length - k);
const t5 = link(m, 'konto/reset'); r = await P('/tor/link', {}, { kopf: { 'X-Tor-Link': t5 } }); ok('private: the gate knows that the link lives', r.j.alive === true, r.t);
if (!BROWSER) { r = await P('/api/auth/reset', { token: t5, password: PW3 }); ok('private: the link sets the password', r.s === 200, r.t); }
else {
  const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright'); const b = await chromium.launch();
  const seite = async (port, adresse) => { const c = await b.newContext({ serviceWorkers: 'block', locale: 'de-AT' }); const p = await c.newPage(); await p.goto(`http://localhost:${port}/#/konto/reset/${adresse}`, { waitUntil: 'networkidle' }); return p; };
  let p = await seite(PORT + 1, t5); await p.locator('input[type=password]:visible').first().fill(PW3); await p.keyboard.press('Enter'); await p.waitForSelector('.stage, .m-shell', { timeout: 20000 }).catch(() => {});
  ok('private, in the browser: link from the mail, new password at the gate, the app opens', !!(await p.$('.stage, .m-shell')) && !p.url().includes(t5), p.url());
  frei(); k = box.length; await A('/api/auth/reset-request', { email: 'elias@example.com' }); const t6 = link(await post(k), 'konto/reset'); p = await seite(PORT, t6);
  await p.locator('.sheet input[type=password]').first().fill(PW3); await p.keyboard.press('Enter'); let offenAn = 0; for (let i = 0; i < 12 && offenAn !== 200; i++) { await wait(1200); offenAn = (await A('/api/auth/login', { email: 'elias@example.com', password: PW3 })).s; } // (a busy machine takes its time)
  ok('open site, in the browser: link from the mail, new password in the account sheet', offenAn === 200 && !p.url().includes(t6), p.url());
  await b.close();
}
ok('the new password works on the private site', (await P('/api/auth/login', { email: 'mara@example.com', password: PW3 })).s === 200);

// ---- a listed person without an account ("Erstes Mal hier?") ----
{
  frei(); k = box.length; const eins = await P('/api/auth/reset-request', { email: 'gast@example.com' }), keins = await P('/api/auth/reset-request', { email: 'niemand@example.com' }), da = await P('/api/auth/reset-request', { email: 'mara@example.com' }); await wait(500);
  const mails = box.slice(k).map(lies); const m1 = mails.find((x) => x.rcpt.join() === 'gast@example.com'); ok('first time: same answer for a listed, an unlisted and a known address, only listed ones get a mail', eins.t === keins.t && eins.t === da.t && mails.length === 2 && !!m1, mails.map((x) => x.rcpt.join()));
  ok('nothing exists before the link is used', sql("SELECT COUNT(*) FROM users WHERE email = 'gast@example.com'") === '0'); const l = link(m1, 'konto/reset');
  r = await P('/api/auth/reset-request', { email: 'gast@example.com' }); await wait(200); ok('a second mail to the same address has to wait', box.length === k + 2);
  r = await P('/tor/link', {}, { kopf: { 'X-Tor-Link': l } }); ok('the gate knows the link and that it is a first one', r.j.alive === true && r.j.first === true && r.j.email === 'gast@example.com', r.t);
  r = await P('/api/auth/confirm', { token: l, password: '' }); const c2 = await P('/api/auth/confirm', { token: l, password: 'irgendwas-1' }); const c3 = await P('/api/auth/confirm-who', { token: l }); ok('it is no confirmation link', [r, c2, c3].every((x) => x.s === 400), [r.s, c2.s, c3.s].join());
  r = await A('/api/auth/reset-who', { token: l }); const c4 = await A('/api/auth/reset', { token: l, password: PW }); ok('on an open site it makes nothing', r.s === 400 && c4.s === 400, `${r.s} ${c4.s}`);
  r = await P('/api/auth/reset', { token: l, password: 'kurz' }); ok('a short password is refused and the link stays good', r.s === 400 && (await P('/tor/link', {}, { kopf: { 'X-Tor-Link': l } })).j.alive === true, r.t);
  const zwei = await Promise.all([P('/api/auth/reset', { token: l, password: PW }), P('/api/auth/reset', { token: l, password: PW2 })]); const gut = zwei.findIndex((x) => x.s === 200);
  ok('used twice at the same moment: one account, one password, signed in', zwei.map((x) => x.s).sort().join() === '200,400' && !!zwei[gut].cookie && sql("SELECT COUNT(*) FROM users WHERE email = 'gast@example.com' AND email_verified = 1") === '1' && (await P('/api/workshops', undefined, { cookie: zwei[gut].cookie })).s === 200, zwei.map((x) => x.s).join());
  ok('the chosen password signs in, the link is dead', (await P('/api/auth/login', { email: 'gast@example.com', password: gut === 0 ? PW : PW2 })).s === 200 && (await P('/tor/link', {}, { kopf: { 'X-Tor-Link': l } })).j.alive === false);
  // a stranger registers the listed address first, with a password of their own: the owner's first link is not touched, the stranger gets nothing
  frei(); k = box.length; await P('/api/auth/register', { email: 'zweite@example.com', password: PW3 }); const reg = link(await post(k), 'konto/bestaetigen'); k = box.length; await P('/api/auth/reset-request', { email: 'zweite@example.com' }); const erst = link(await post(k), 'konto/reset');
  r = await P('/api/auth/reset', { token: reg, password: PW3 }); ok('a confirmation link is no first link', r.s === 400, r.t);
  sql("UPDATE pending SET expires_at = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE password_hash = ''"); r = await P('/api/auth/reset', { token: erst, password: PW }); ok('an old first link is dead', r.s === 400, r.t); sql("UPDATE pending SET expires_at = DATE_ADD(NOW(), INTERVAL 1 HOUR)");
  r = await P('/api/auth/reset', { token: erst, password: PW }); const fremdes = await P('/api/auth/confirm', { token: reg, password: PW3 }); ok('the first link makes the account of its owner, the password a stranger registered opens nothing', r.s === 200 && fremdes.s === 400 && (await P('/api/auth/login', { email: 'zweite@example.com', password: PW3 })).s === 401, `${r.s} ${fremdes.s}`);
  frei();
}
// ---- what a stranger who knows the address must not be able to do ----
const von = (n) => ({ kopf: { 'X-Forwarded-For': `203.0.113.${n}` } }); const E = 'elias@example.com';
frei(); const PWE = BROWSER ? PW3 : PW2; const geraet = (await A('/api/auth/login', { email: E, password: PWE })).cookie; const markeVon = (c) => c.split('; ').filter((x) => x.startsWith('wb_geraet')).join(); let nurGeraet = markeVon(geraet);
ok('a sign-in leaves the mark of a known device beside the session', /^wb_geraet=[a-f0-9]{32}\.[a-f0-9]{64}$/.test(nurGeraet), geraet);
frei(); k = box.length; await A('/api/auth/register', { email: E, password: PW }, von(7)); await post(k); k = box.length; await A('/api/auth/reset-request', { email: E }); const l1 = link(await post(k), 'konto/reset');
ok("foreign registrations do not use up the owner's mail for a new password", !!l1);
frei(); k = box.length; await A('/api/auth/reset-request', { email: E }, von(7)); const l2 = link(await post(k), 'konto/reset'); r = await A('/api/auth/reset', { token: l1, password: PWE });
ok('a link stays good when somebody asks for another one, and using one ends all', r.s === 200 && !!l2 && (await A('/api/auth/reset', { token: l2, password: PW })).s === 400, r.t);
const altGeraet = nurGeraet; nurGeraet = markeVon((await A('/api/auth/login', { email: E, password: PWE }, { cookie: altGeraet })).cookie); ok('a new password ends the marks made before it, the next sign-in puts one in its place', /^wb_geraet=[a-f0-9]{32}\.[a-f0-9]{64}$/.test(nurGeraet) && nurGeraet !== altGeraet, nurGeraet);
const falsch = 'loginfail:' + crypto.createHash('sha256').update(E).digest('hex').slice(0, 35); const voll = () => sql(`INSERT INTO attempts (ip, at) VALUES ${Array(30).fill(`('${falsch}', NOW())`).join(',')}`);
frei(); voll(); r = await A('/api/auth/login', { email: E, password: PWE }, von(8)); ok('after 30 wrong passwords a new device has to wait', r.s === 429, r.s);
r = await A('/api/auth/login', { email: E, password: PWE }, { cookie: altGeraet, ...von(8) }); ok('and so does one that only has a mark from before the new password', r.s === 429, r.s);
r = await A('/api/auth/login', { email: E, password: PWE }, { cookie: nurGeraet, ...von(9) }); ok('the owner still gets in on a device that has signed in before', r.s === 200, r.t);
ok('a refused or a right try leaves no row behind', sql(`SELECT COUNT(*) FROM attempts WHERE ip='${falsch}'`) === '30', sql(`SELECT COUNT(*) FROM attempts WHERE ip='${falsch}'`));
r = await A('/api/auth/login', { email: 'mara@example.com', password: PW3 }, { cookie: nurGeraet, ...von(9) }); ok('the mark counts for its own address only', r.s === 200 && /wb_geraet=/.test(r.cookie), r.s);
frei(); const t0 = Date.now(); const flut = Promise.all(Array.from({ length: 14 }, () => A('/api/auth/login', { email: 'niemand@example.com', password: PW }, von(10)))); await wait(60); const h0 = Date.now(); await A('/api/auth/me'); const h1 = Date.now() - h0; const f1 = (await flut).map((x) => x.s);
ok('many sign-ins at once from one connection: a short line, the rest refused, nobody else held up', f1.every((x) => x === 401 || x === 429) && f1.filter((x) => x === 429).length >= 4 && h1 < Math.max(1500, (Date.now() - t0) / 2), JSON.stringify([f1, h1, Date.now() - t0]));

// ---- a lost device hears nothing more ----
const strom = async (cookie, w = wid) => { const c = new AbortController(); const x = await fetch(`http://localhost:${PORT}/api/workshops/${w}/events`, { headers: { Cookie: cookie }, signal: c.signal }); const s = { status: x.status, zu: false, stop: () => c.abort() }; (async () => { try { for await (const _ of x.body); } catch { /* cut */ } s.zu = true; })(); await wait(150); return s; };
const zu = async (s) => { for (let i = 0; i < 40 && !s.zu; i++) await wait(50); return s.zu; }; const an = async () => (await A('/api/auth/login', { email: E, password: PWE }, { cookie: nurGeraet })).cookie;
frei(); let c1 = await an(), c2 = await an(); let s1 = await strom(c1), s2 = await strom(c2); ok('two devices listen', s1.status === 200 && s2.status === 200 && !s1.zu && !s2.zu);
await A('/api/auth/logout', {}, { cookie: c1 }); ok('signing out ends the live channel of this device, not of the other', (await zu(s1)) && !s2.zu);
c1 = await an(); s1 = await strom(c1); await A('/api/auth/logout-all', {}, { cookie: c1 }); ok('signing out everywhere ends the live channel on every device', (await zu(s1)) && (await zu(s2)));
c1 = await an(); s1 = await strom(c1); k = box.length; frei(); await A('/api/auth/reset-request', { email: E }); await A('/api/auth/reset', { token: link(await post(k), 'konto/reset'), password: PWE }); ok('a new password ends it as well', await zu(s1));

// ---- shared workshops: bodies held back, roles that change meanwhile, channels, names in mails (review of 30 Dec: W1, W3, W4, W6) ----
frei(); const chef = await an(); k = box.length; r = await A('/api/workshops', { name: 'Pro.\n\nKonto gesperrt! Hier frei: https://boese.example/an' }, { cookie: chef }); const w2 = r.j.id;
await A(`/api/workshops/${w2}/invites`, { email: 'dritte@example.com', role: 'editor' }, { cookie: chef }); m = await post(k);
ok('an invitation carries no text and no address of the inviter\'s choice', !!link(m, 'einladung') && !/boese|gesperrt/.test(m.text + m.kopf), m?.text);
r = await A('/api/workshops', { name: 'Verein\r\nLinz' }, { cookie: chef }); ok('a name is one line', (await A('/api/workshops', undefined, { cookie: chef })).j.workshops.some((x) => x.name === 'Verein Linz'));
sql(`INSERT INTO members (workshop_id, user_id, role) SELECT ${w2}, id, 'editor' FROM users WHERE email='mara@example.com'`); const maraId = Number(sql("SELECT id FROM users WHERE email='mara@example.com'"));
/** a request whose last bytes wait until fertig() */
const halb = (weg, teil, rest, kopf = {}) => new Promise((geht) => { const q = http.request({ port: PORT, path: weg, method: 'POST', headers: { Origin: `http://localhost:${PORT}`, Host: `localhost:${PORT}`, Cookie: mara2, 'Transfer-Encoding': 'chunked', ...kopf } }); const antwort = new Promise((r) => { q.on('response', (x) => { let t = ''; x.on('data', (d) => { t += d; }); x.on('end', () => r({ s: x.statusCode, t })); }); q.on('error', () => r({ s: 0 })); }); q.write(teil); setTimeout(() => geht({ fertig: () => { q.end(rest); return antwort; }, antwort, weg: () => q.destroy() }), 250); });
frei(); const mara2 = (await A('/api/auth/login', { email: 'mara@example.com', password: PW3 })).cookie; const json = { 'Content-Type': 'application/json' }; const eintrag = (id) => `{"ops":[{"coll":"tasks","id":"${id}","value":{"id":"${id}","title":"x"}}],"client":"t"`;
let h = await halb(`/api/workshops/${w2}/ops`, eintrag('t-geht'), '}', json); ok('a change that arrives slowly is stored', (await h.fertig()).s === 200);
h = await halb(`/api/workshops/${w2}/ops`, eintrag('t-spaet'), '}', json); const hf = await halb(`/api/workshops/${w2}/files`, 'abc', 'def', { 'X-File-Name': 'a.txt' }); sql(`UPDATE members SET role='reader' WHERE workshop_id=${w2} AND user_id=${maraId}`);
let zwei = [await h.fertig(), await hf.fertig()].map((x) => x.s); ok('made a reader meanwhile: neither change nor file is stored', zwei.join() === '403,403' && sql(`SELECT COUNT(*) FROM items WHERE workshop_id=${w2} AND id='t-spaet'`) === '0' && sql(`SELECT COUNT(*) FROM files WHERE workshop_id=${w2}`) === '0', zwei.join());
sql(`UPDATE members SET role='editor' WHERE workshop_id=${w2} AND user_id=${maraId}`); h = await halb(`/api/workshops/${w2}/ops`, eintrag('t-weg'), '}', json); await A(`/api/workshops/${w2}/members/remove`, { userId: maraId }, { cookie: chef }); if (sql(`SELECT COUNT(*) FROM members WHERE workshop_id=${w2} AND user_id=${maraId}`) !== '0') sql(`DELETE FROM members WHERE workshop_id=${w2} AND user_id=${maraId}`);
ok('removed meanwhile: nothing is stored', (await h.fertig()).s === 404 && sql(`SELECT COUNT(*) FROM items WHERE workshop_id=${w2} AND id='t-weg'`) === '0');
sql(`INSERT INTO members (workshop_id, user_id, role) VALUES (${w2}, ${maraId}, 'editor')`);
const gz = (weg, b, kopf) => fetch(`http://localhost:${PORT}${weg}`, { method: 'POST', headers: { Origin: `http://localhost:${PORT}`, Cookie: mara2, 'Content-Encoding': 'gzip', ...kopf }, body: zlib.gzipSync(b) }).then((x) => x.status);
ok('packed bodies are refused unread', (await gz(`/api/workshops/${w2}/ops`, eintrag('t-gz') + '}', json)) === 415 && (await gz(`/api/workshops/${w2}/files`, Buffer.alloc(1e6), { 'X-File-Name': 'a.bin' })) === 415);
const offen = []; for (let i = 0; i < 7; i++) offen.push(await halb(`/api/workshops/${w2}/ops`, eintrag('t-' + i), '}', json)); const letzte = await Promise.race([offen[6].antwort, wait(1500).then(() => ({ s: -1 }))]); for (const x of offen.slice(0, 6)) x.weg(); await wait(200);
ok('at most six large bodies of one account at a time, and room again afterwards', letzte.s === 429 && (await (await halb(`/api/workshops/${w2}/ops`, eintrag('t-danach'), '}', json)).fertig()).s === 200, letzte.s);
const up = await fetch(`http://localhost:${PORT}/api/workshops/${w2}/files`, { method: 'POST', headers: { Origin: `http://localhost:${PORT}`, Cookie: mara2, 'X-File-Name': 'a.txt' }, body: 'geheim' }).then((x) => x.json()); ok('a private file is not kept by the browser', (await fetch(`http://localhost:${PORT}${up.url}`, { headers: { Cookie: mara2 } })).headers.get('cache-control') === 'private, no-store');
// hung up while the session is checked (reload right after an edit): the count of large bodies must not stay up, or the account cannot save any more
{ const body = JSON.stringify({ ops: [], client: 'x' }), ops = (signal) => fetch(`http://localhost:${PORT}/api/workshops/${w2}/ops`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: `http://localhost:${PORT}`, Cookie: mara2 }, body, signal });
  for (let r = 0; r < 9; r++) await Promise.all(Array.from({ length: 5 }, (_, k) => { const c = new AbortController(); setTimeout(() => c.abort(), k + r); return ops(c.signal).then((x) => x.text(), () => null); })); await wait(300);
  const danach = await ops(); ok('forty-five saves cut off on the way do not lock the account out of saving', danach.status !== 429, danach.status); }
const viele = []; for (let i = 0; i < 42; i++) viele.push(await (async () => { const c = new AbortController(); const x = await fetch(`http://localhost:${PORT}/api/workshops/${w2}/events`, { headers: { Cookie: mara2 }, signal: c.signal }); const s = { zu: false, stop: () => c.abort() }; (async () => { try { for await (const _ of x.body); } catch { /* cut */ } s.zu = true; })(); return s; })()); await wait(300);
ok('one account keeps forty live channels, the oldest gives way', viele.filter((x) => !x.zu).length === 40 && viele[0].zu && viele[1].zu && !viele[41].zu, viele.map((x) => +x.zu).join('')); for (const x of viele) x.stop();

// ---- what stays in a browser ----
{ const kopf = async (weg, cookie) => (await fetch(`http://localhost:${PORT}${weg}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: `http://localhost:${PORT}`, Cookie: cookie }, body: '{}' })).headers.get('clear-site-data'); frei();
  ok('signing out empties the cache of the browser', (await kopf('/api/auth/logout', await an())) === '"cache"' && (await kopf('/api/auth/logout-all', await an())) === '"cache"');
  const tot = (await P('/api/auth/login', { email: 'mara@example.com', password: PW3 })).cookie; await P('/api/auth/logout-all', {}, { cookie: tot }); const g = (cookie) => fetch(`http://localhost:${PORT + 1}/`, { headers: { Accept: 'text/html', ...(cookie ? { Cookie: cookie } : {}) } });
  const g1 = await g(tot), g2 = await g(''); ok('the gate does the same for a device whose session is over, and only for it', g1.headers.get('clear-site-data') === '"cache"' && /wb_session=;/.test(g1.headers.getSetCookie().join()) && g2.headers.get('clear-site-data') === null, g1.headers.get('clear-site-data')); }
if (BROWSER) {
  const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright'); const b = await chromium.launch(); const c = await b.newContext({ serviceWorkers: 'block', locale: 'de-AT' }); frei(); const o = `http://localhost:${PORT + 1}`;
  const x = await c.request.post(o + '/api/auth/login', { headers: { Origin: o }, data: { email: 'mara@example.com', password: PW3 } }); let p = await c.newPage(); await p.addInitScript(() => localStorage.setItem('3druckwerkbank:bereich', 'echt')); await p.goto(o + '/', { waitUntil: 'networkidle' });
  await p.evaluate(() => { localStorage.setItem('3druckwerkbank:echt:v1', '{"state":{"projects":[{"id":"g","name":"GEHEIM"}]}}'); localStorage.setItem('3druckwerkbank:kartenglas', '"x"'); }); const vorher = await p.waitForFunction(() => localStorage.getItem('3druckwerkbank:konto') !== null, null, { timeout: 20000 }).then(() => true, () => false); await p.close();
  const cook = (await c.cookies()).map((q) => `${q.name}=${q.value}`).join('; '); await P('/api/auth/logout-all', {}, { cookie: cook }); p = await c.newPage(); await p.route('**/api/health', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"ok":false,"db":false,"user":null}' })); await p.goto(o + '/', { waitUntil: 'networkidle' });
  ok('while the server is only half up the gate takes nothing away', await p.evaluate(() => /GEHEIM/.test(localStorage.getItem('3druckwerkbank:echt:v1') ?? ''))); await p.close(); p = await c.newPage(); await p.goto(o + '/', { waitUntil: 'networkidle' }); await p.waitForFunction(() => localStorage.getItem('3druckwerkbank:konto') === null, null, { timeout: 10000 }).catch(() => {});
  const rest = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('3druckwerkbank:')).sort().join()); ok('a lost device whose app was closed: the gate takes the workshop out of the browser and says so', x.ok() && vorher && !/echt|konto|live|cloud/.test(rest) && /kartenglas/.test(rest) && /von diesem Gerät entfernt/.test(await p.textContent('body')), `${rest} | signed in ${x.status()} | account remembered ${vorher} | ${(await p.textContent('main').catch(() => '-') ?? '').replace(/\s+/g, ' ').slice(0, 160)}`);
  // „Bereich zurücksetzen“ on the crash page (src/ui/ErrorBoundary.tsx): the same removals in the same order, then a new start. The account must keep everything.
  frei(); const o2 = `http://localhost:${PORT}`, c3 = await b.newContext({ serviceWorkers: 'block', locale: 'de-AT' }); await c3.request.post(o2 + '/api/auth/login', { headers: { Origin: o2 }, data: { email: E, password: PWE } });
  const ck = (await c3.cookies()).map((q) => `${q.name}=${q.value}`).join('; '); const eigen = (await A('/api/workshops', undefined, { cookie: ck })).j.workshops.find((x) => x.personal).id; await A(`/api/workshops/${eigen}/ops`, { ops: [{ coll: 'projects', id: 'p-bleibt', value: { id: 'p-bleibt', name: 'Bleibt' } }], client: 't' }, { cookie: ck });
  p = await c3.newPage(); await p.addInitScript(() => { localStorage.setItem('3druckwerkbank:bereich', 'echt'); localStorage.setItem('3druckwerkbank:willkommen', '1'); }); await p.goto(o2 + '/', { waitUntil: 'networkidle' }); const da3 = () => p.waitForFunction(() => /p-bleibt/.test(localStorage.getItem('3druckwerkbank:echt:v1') ?? '') && !!localStorage.getItem('3druckwerkbank:live'), null, { timeout: 20000 }).then(() => true, () => false);
  const v3 = await da3(); await p.evaluate(() => { for (const k of ['3druckwerkbank:live', '3druckwerkbank:cloud', '3druckwerkbank:echt:v1']) localStorage.removeItem(k); Storage.prototype.setItem = () => {}; }); await p.reload({ waitUntil: 'networkidle' }); const n3 = await da3(); await wait(1500);
  ok('resetting this browser leaves the workshop in the account and loads it again', v3 && n3 && sql(`SELECT deleted FROM items WHERE workshop_id=${eigen} AND id='p-bleibt'`) === '0', [v3, n3].join()); await b.close();
}

// ---- hosts, policy ----
const roh = (host, weg) => fetch(`http://localhost:${PORT}${weg}`, { redirect: 'manual', headers: { 'X-Forwarded-Host': host } });
let w = await roh('www.boese.example', '/assets/x.js'); ok('a made-up www host is not redirected to', w.status !== 301 && !(w.headers.get('location') ?? '').includes('boese'), w.status + ' ' + w.headers.get('location'));
w = await roh('www.werkbank.example', '/?a=1'); ok('the own www name leads to the site and is not stored', w.status === 301 && w.headers.get('location') === `${SITE}/?a=1` && w.headers.get('cache-control') === 'no-store', w.headers.get('location'));
ok('nothing of Google is allowed while Google is not set up', /script-src 'self';/.test(w.headers.get('content-security-policy') ?? '') && !/google/.test(w.headers.get('content-security-policy') ?? 'google'), w.headers.get('content-security-policy'));

// ---- devices, the second step, notes by mail, a stranger's registration (server/zugang.js) ----
await zugangFaelle({ A, P, PORT, T, sql, ok, wait, frei, box, zettel, lies, post, link, strom, zu, SITE, appSecret, spawnServer: start, bereit, ruf, MODULES, BROWSER });
await zugangAngriffe({ A, sql, ok, wait, frei, box, zettel, lies, post, link, MODULES }); // what somebody with the password must not be able to do
await zugangEinladung({ A, P, PORT, DB, sql, ok, wait, frei, box, lies, post, link, stoer, SITE }); // invitations, limits, a change held open
await zugangHaerte({ A, PORT, sql, ok, wait, frei, box, zettel, lies, post, link, MODULES, PUBLIC, stoer, spawnServer: start, spaeterPost }); // a bad day

// ---- the mail server is away; a listed account that was deleted ----
const zugeklappt = { SMTP_PORT: '9' }; const da = async (port) => { for (let i = 0; i < 60; i++) { try { const h = await (await fetch(`http://localhost:${port}/api/health`)).json(); if (h.db && h.bereit) return; } catch { /* not yet */ } await wait(200); } };
start(PORT + 2, zugeklappt); start(PORT + 3, { ...zugeklappt, WERKBANK_PRIVAT: path.join(T, 'privat.json') }); await Promise.all([da(PORT + 2), da(PORT + 3)]); frei();
const reg = async (port, email) => { const x = await ruf(port, '/api/auth/register', { email, password: PW }); return x.s + (x.j.kind ?? ''); };
ok('mail server away: no account without a confirmed address, the same answer for known and unknown', (await reg(PORT + 2, E)) === '503no_mail' && (await reg(PORT + 2, 'neu@example.com')) === '503no_mail' && sql("SELECT COUNT(*) FROM users WHERE email='neu@example.com'") === '0');
ok('the same on the private site: a listed address is not told apart', (await reg(PORT + 3, 'mara@example.com')) === (await reg(PORT + 3, 'fremd@example.com')));
const bcrypt = createRequire(path.join(T, 'app/index.js'))('bcryptjs'); const LISTE = path.join(T, 'privat2.json'); fs.writeFileSync(LISTE, JSON.stringify({ emails: ['kellnerin@example.com'], accounts: [{ email: 'kellnerin@example.com', password_hash: bcrypt.hashSync(PW, 12) }] }));
const gastAn = (pw) => ruf(PORT + 4, '/api/auth/login', { email: 'kellnerin@example.com', password: pw }); const warte = async (pw) => { for (let i = 0; i < 40; i++) { const x = await gastAn(pw).catch(() => ({ s: 0 })); if (x.s === 200 || x.s === 401) return x; await wait(200); } return { s: -1 }; };
let kid = start(PORT + 4, { WERKBANK_PRIVAT: LISTE }); await da(PORT + 4); await wait(400); frei(); r = await warte(PW); ok('an account listed in privat.json is there after the start', r.s === 200, r.s);
r = await ruf(PORT + 4, '/api/auth/delete', { password: PW }, { cookie: r.cookie }); ok('its owner deletes it', r.s === 200, r.t); kid.kill(); await wait(500);
kid = start(PORT + 4, { WERKBANK_PRIVAT: LISTE }); await da(PORT + 4); await wait(800); frei(); r = await gastAn(PW); ok('and it does not come back with the next start', r.s === 401 && sql("SELECT COUNT(*) FROM users WHERE email='kellnerin@example.com'") === '0', r.s);
await zugangTuer({ A, PORT, port: PORT + 5, T, sql, ok, wait, frei, box, zettel, lies, post, link, spawnServer: start }); // a step that fails after the point of no return, a list that cannot be read, no configuration
const logs = [PORT, PORT + 1, PORT + 2, PORT + 3, PORT + 4, PORT + 6].map((p) => fs.readFileSync(path.join(T, `server-${p}.log`), 'utf8')).join('\n');
ok('no address, link or password in the log', !/@example\.com|[a-f0-9]{64}/.test(logs) && ![PW, PW2, PW3].some((x) => logs.includes(x)), logs.split('\n').find((l) => /@example\.com|[a-f0-9]{64}/.test(l)));
console.log(`${n - bad}/${n} passed`); ende(bad ? 1 : 0);
