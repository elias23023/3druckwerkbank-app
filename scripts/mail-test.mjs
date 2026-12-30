#!/usr/bin/env node
// The mails of the server, played with the REAL links: a small mailbox of its own (SMTP on this machine) receives what the real
// server/index.js sends; the test opens the links in it. Covers registration and confirmation, "you already have an account",
// new password, invitation, the private site, and that no mail goes where it must not go. Nothing leaves this machine.
//
//   node scripts/mail-test.mjs [--module <node_modules>] [--port 3161] [--browser]
//     --module    try other packages than server/node_modules (before an update)
//     --browser   also open the reset link in Chromium, on the open site and at the gate (needs a built surface in server/public)
// Needs: a running MariaDB with root access (see scripts/ws-lokal.sh). Makes and drops the database wb_mail.
import net from 'node:net'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const PORT = Number(arg('port', 3161)), MODULES = path.resolve(arg('module', path.join(REPO, 'server/node_modules'))), BROWSER = process.argv.includes('--browser');
const DB = 'wb_mail' + (Number(arg('port', 3161)) === 3161 ? '' : '_' + arg('port', '')), SITE = 'https://werkbank.example';
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-mail-')); fs.chmodSync(T, 0o700);
const geheim = () => crypto.randomBytes(12).toString('base64url') + 'aA1!';
const sql = (s) => execFileSync('mariadb', ['-uroot', '-N', '-e', s, ...(s.startsWith('DROP DATABASE') || s.includes('CREATE DATABASE') ? [] : [DB])]).toString().trim();
let bad = 0, n = 0; const ok = (what, cond, info = '') => { n++; if (!cond) bad++; console.log(`${cond ? 'OK  ' : 'FAIL'} ${what}${cond ? '' : '  ' + String(info).slice(0, 300)}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the mailbox ----
const box = [];
const smtp = net.createServer((s) => {
  let buf = '', data = false, m = { rcpt: [] }, login = 0; const say = (x) => s.write(x + '\r\n'); say('220 postfach.example');
  s.on('error', () => {});
  s.on('data', (d) => {
    buf += d.toString('utf8');
    for (;;) {
      if (data) { const e = buf.indexOf('\r\n.\r\n'); if (e < 0) return; m.raw = buf.slice(0, e); buf = buf.slice(e + 5); data = false; box.push(m); m = { rcpt: [] }; say('250 ok'); continue; }
      const e = buf.indexOf('\r\n'); if (e < 0) return; const l = buf.slice(0, e); buf = buf.slice(e + 2); const c = l.toUpperCase();
      if (login) { login--; say(login ? '334 UGFzc3dvcmQ6' : '235 ok'); }
      else if (c.startsWith('EHLO')) { say('250-postfach.example'); say('250-SMTPUTF8'); say('250-8BITMIME'); say('250 AUTH PLAIN LOGIN'); }
      else if (c.startsWith('AUTH PLAIN')) say('235 ok'); else if (c.startsWith('AUTH LOGIN')) { login = 2; say('334 VXNlcm5hbWU6'); }
      else if (c.startsWith('MAIL FROM')) { m.from = /<([^>]*)>/.exec(l)?.[1]; say('250 ok'); } else if (c.startsWith('RCPT TO')) { m.rcpt.push(/<([^>]*)>/.exec(l)?.[1]); say('250 ok'); }
      else if (c === 'DATA') { data = true; say('354 go'); } else if (c === 'QUIT') { say('221 bye'); s.end(); return; } else say('250 ok');
    }
  });
});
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
fs.symlinkSync(MODULES, path.join(T, 'app/node_modules')); if (fs.existsSync(path.join(REPO, 'server/public'))) fs.symlinkSync(path.join(REPO, 'server/public'), path.join(T, 'app/public'));
fs.writeFileSync(path.join(T, 'privat.json'), JSON.stringify({ emails: ['mara@example.com'], accounts: [] }), { mode: 0o600 });
const kids = [];
function start(port, extra = {}) {
  const log = fs.openSync(path.join(T, `server-${port}.log`), 'w');
  const env = { PATH: process.env.PATH, HOME: T, PORT: String(port), DB_HOST: '127.0.0.1', DB_NAME: DB, DB_USER: DB, DB_PASS: dbPass, APP_SECRET: appSecret, BASE_URL: SITE, FILES_DIR: path.join(T, 'files'), SMTP_HOST: '127.0.0.1', SMTP_PORT: String(SMTP_PORT), SMTP_USER: 'no-reply@werkbank.example', SMTP_PASS: 'x', MAIL_FROM: 'no-reply@werkbank.example', ...extra };
  kids.push(spawn(process.execPath, ['index.js'], { cwd: path.join(T, 'app'), env, stdio: ['ignore', log, log] }));
}
const ende = (code) => { for (const k of kids) k.kill(); smtp.close(); try { sql(`DROP DATABASE IF EXISTS ${DB}`); } catch { /* gone */ } fs.rmSync(T, { recursive: true, force: true }); process.exit(code); };
process.on('SIGINT', () => ende(1)); process.on('uncaughtException', (e) => { console.error(e); ende(1); });
const bereit = async (port) => { for (let i = 0; i < 60; i++) { try { const h = await (await fetch(`http://localhost:${port}/api/health`)).json(); if (h.mail && h.db && (h.started || h.private)) return h; } catch { /* not up yet */ } await wait(250); } console.error(fs.readFileSync(path.join(T, `server-${port}.log`), 'utf8').slice(-1500)); throw new Error(`no server with mail on port ${port}`); };
async function ruf(port, was, body, { cookie = '', kopf = {} } = {}) {
  const o = `http://localhost:${port}`; const r = await fetch(o + was, { method: body === undefined ? 'GET' : 'POST', headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json', Origin: o }), ...(cookie ? { Cookie: cookie } : {}), ...kopf }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch { /* no JSON */ } return { s: r.status, j, t, cookie: (r.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ') };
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
r = await A('/api/auth/confirm', { token: t1 }); ok('the link makes the account and signs in', r.s === 200 && r.j.user?.email === 'elias@example.com' && !!r.cookie, r.t); const alt = r.cookie;
r = await A('/api/auth/confirm', { token: t1 }); ok('the link works once', r.s === 400, r.s);
ok('signing in with the password works', (await A('/api/auth/login', { email: 'elias@example.com', password: PW })).s === 200);

// ---- registering an address that has an account ----
k = box.length; r = await A('/api/auth/register', { email: 'elias@example.com', password: PW2 });
ok('within five minutes no second mail to the same address, same answer', r.t === antwort && !(await post(k, 700)), box.length);
frei(); r = await A('/api/auth/register', { email: 'elias@example.com', password: PW2 }); m = await post(k);
ok('a known address gets the same answer and a mail without any link to an account', r.t === antwort && /schon ein Konto|bereits ein Konto/.test(m?.text ?? '') && !link(m, 'konto/bestaetigen') && !link(m, 'konto/reset'), m?.text);
ok('its password is unchanged', (await A('/api/auth/login', { email: 'elias@example.com', password: PW2 })).s === 401 && (await A('/api/auth/login', { email: 'elias@example.com', password: PW })).s === 200);

// ---- addresses that are none, or look like another one ----
frei(); k = box.length;
for (const e of ['a@example.com, b@example.com', 'a@example.com\r\nBcc: b@example.com', '"a@example.com"@boese.example', 'a@example.com (x', '<a@example.com>', 'a@exa mple.com', 'a@b@example.com', 'x <a@example.com>']) { const q = await A('/api/auth/register', { email: e, password: PW }); if (q.s !== 400) ok(`refused as an address: ${JSON.stringify(e)}`, false, q.s + q.t); await A('/api/auth/reset-request', { email: e }); }
frei(); await A('/api/auth/reset-request', { email: 'élias@example.com' }); await A('/api/auth/register', { email: 'élias@example.com', password: PW });
ok('no mail to anything that is no plain address, or only looks like an existing one', !(await post(k, 900)), JSON.stringify(box.slice(k).map((x) => x.rcpt)));

// ---- a new password with a real link ----
frei(); k = box.length; ok('a forged host without its own origin is refused', (await A('/api/auth/reset-request', { email: 'elias@example.com' }, { kopf: { 'X-Forwarded-Host': 'boese.example' } })).s === 403);
const unbekannt = await A('/api/auth/reset-request', { email: 'niemand@example.com' }); const bekannt = await A('/api/auth/reset-request', { email: 'elias@example.com' }, { kopf: { 'X-Forwarded-Host': 'boese.example', Origin: 'http://boese.example' } }); m = await post(k); await wait(300);
ok('known and unknown address get the same answer, only the known one a mail', unbekannt.t === bekannt.t && unbekannt.s === bekannt.s && box.length === k + 1 && m?.rcpt.join() === 'elias@example.com', box.length - k);
const t2 = link(m, 'konto/reset'); ok('the link points to the site, whatever host the request named', !!t2 && !/boese/.test(m.raw), m?.text);
ok('a short password is refused and does not use the link up', (await A('/api/auth/reset', { token: t2, password: 'kurz' })).s === 400);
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
frei(); k = box.length; await A('/api/auth/register', { email: 'mara@example.com', password: PW }); r = await A('/api/auth/confirm', { token: link(await post(k), 'konto/bestaetigen') }); const mara = r.cookie;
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
  await p.locator('.sheet input[type=password]').first().fill(PW3); await p.keyboard.press('Enter'); await wait(1500);
  ok('open site, in the browser: link from the mail, new password in the account sheet', (await A('/api/auth/login', { email: 'elias@example.com', password: PW3 })).s === 200 && !p.url().includes(t6), p.url());
  await b.close();
}
ok('the new password works on the private site', (await P('/api/auth/login', { email: 'mara@example.com', password: PW3 })).s === 200);
const logs = [PORT, PORT + 1].map((p) => fs.readFileSync(path.join(T, `server-${p}.log`), 'utf8')).join('\n');
ok('no address, link or password in the log', !/@example\.com|[a-f0-9]{64}/.test(logs) && ![PW, PW2, PW3].some((x) => logs.includes(x)), logs.split('\n').find((l) => /@example\.com|[a-f0-9]{64}/.test(l)));
console.log(`${n - bad}/${n} passed`); ende(bad ? 1 : 0);
