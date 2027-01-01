/**
 * 3Druckwerkbank – Node.js server on Hostinger. Serves the built React app (./public) and the API under /api.
 * Step 1 of the move away from PHP: same MySQL database, same tables, same cookie and password format as public/api/*.php,
 * so existing accounts and saved workshops keep working. Configuration: environment variables first, otherwise
 * werkbank-private/config.php (see loadConfig); never from the repository.
 */
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import express from 'express';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { makeHasher, makeLine, tooCommon, nearAddress } from './passwoerter.js';
import nodemailer from 'nodemailer';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { migrateWorkshops, mountWorkshops } from './workshops.js';
import { migrateFiles, mountFiles } from './files.js';
import { migrateBambu, mountBambu } from './bambu.js';
import { makeGate } from './tor.js';
import { migrateAccess, mountAccess } from './zugang.js';
import { oneLine } from './text.js';
import { inTransaction } from './tx.js';
import { migrateBackup, mountBackup } from './sicherung.js';

import os from 'node:os';
import { stagingDomain, isStaging, checkStagingDb, checkStagingStorage, stagingPaths, startupSteps, schemaCheck } from './staging.js';

/**
 * Configuration: environment variables win; otherwise the existing config of the PHP layer is read (same file, outside the web root:
 * ~/domains/3druckwerkbank.com/werkbank-private/config.php), so the secrets live in exactly one place and never in the repository.
 */
/**
 * The 'key' => 'value' pairs of a PHP array file, read the way PHP reads it: comments outside strings are skipped (an old
 * password left as a comment above the new one must not win), strings in single or double quotes count, joined strings
 * ('a' . 'b') are joined, bare true, false, null and numbers count, and a key given twice takes its last value. Variables and
 * functions are not evaluated: such a key is there with the value `undefined` (loadConfig looks for it, see `privat`).
 */
function phpPairs(php) {
  let bare = ''; const strs = []; let i = 0;
  while (i < php.length) {
    const c = php[i]; const d = php[i + 1];
    if (c === "'" || c === '"') {
      let j = i + 1; let v = '';
      while (j < php.length && php[j] !== c) { if (php[j] === '\\' && j + 1 < php.length) { const n = php[j + 1]; v += n === c || n === '\\' || (c === '"' && n === '$') ? n : '\\' + n; j += 2; } else v += php[j++]; }
      strs.push(v); bare += `\u0000${strs.length - 1}\u0000`; i = j + 1;
    } else if ((c === '/' && d === '/') || c === '#') { while (i < php.length && php[i] !== '\n') i++; }
    else if (c === '/' && d === '*') { const e = php.indexOf('*/', i + 2); i = e < 0 ? php.length : e + 2; }
    else bare += php[i++];
  }
  const out = {};
  for (const m of bare.matchAll(/\u0000(\d+)\u0000\s*=>\s*(?:((?:\u0000\d+\u0000\s*\.\s*)*\u0000\d+\u0000)|(true|false|null)\b|(-?\d+(?:\.\d+)?)(?![\w.]))?/gi)) {
    const [, key, text, word, number] = m;
    out[strs[+key]] = text ? [...text.matchAll(/\u0000(\d+)\u0000/g)].map((x) => strs[+x[1]]).join('') : word ? (word.toLowerCase() === 'true' ? 'true' : '') : number; // 'privat' => true, 'smtp_port' => 465
  }
  return out;
}
function loadConfig() {
  const e = process.env; const out = { ...e };
  if (!out.DB_PASS && out.DB_PASSWORD) out.DB_PASS = out.DB_PASSWORD; // name used by Hostinger's database setup
  // a database from the environment is used as a whole: never mix its name with the password of another database from the file
  const ownDb = !!(out.DB_NAME || out.DB_USER || out.DB_PASS);
  // the app directory lies below .../domains/<domain>/; the PHP config belongs to the main domain next to its public_html
  const here = path.dirname(fileURLToPath(import.meta.url)); const cut = here.indexOf('/domains/');
  const rel = ['3druckwerkbank.com', 'werkbank-private', 'config.php'];
  const candidates = [e.WERKBANK_CONFIG, cut >= 0 ? path.join(here.slice(0, cut), 'domains', ...rel) : null, path.join(os.homedir(), 'domains', ...rel), path.join(here, '..', 'werkbank-private', 'config.php')].filter(Boolean);
  try {
    const file = candidates.find((c) => fs.existsSync(c)); if (!file) throw new Error('none');
    const php = fs.readFileSync(file, 'utf8'); const map = { db_name: 'DB_NAME', db_user: 'DB_USER', db_pass: 'DB_PASS', google_client_id: 'GOOGLE_CLIENT_ID', mail_from: 'MAIL_FROM', base_url: 'BASE_URL', smtp_host: 'SMTP_HOST', smtp_port: 'SMTP_PORT', smtp_user: 'SMTP_USER', smtp_pass: 'SMTP_PASS', app_secret: 'APP_SECRET', contact: 'WERKBANK_CONTACT', privat: 'WERKBANK_NUR_PRIVAT' };
    const pairs = phpPairs(php);
    for (const [name, value] of Object.entries(pairs)) { const k = map[name]; if (k && value !== undefined && !out[k] && !(ownDb && k.startsWith('DB_'))) out[k] = value; }
    // the line is there so that the site cannot open by accident: with a value nobody can read (`yes`, a function) it closes the site
    if ('privat' in pairs && pairs.privat === undefined && !out.WERKBANK_NUR_PRIVAT) out.WERKBANK_NUR_PRIVAT = 'unklar';
  } catch { /* no PHP config here: environment only */ }
  return out;
}
const appFile = fileURLToPath(import.meta.url);
const { werkbankTarget, werkbankSchema = process.env.WERKBANK_SCHEMA } = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const onStaging = isStaging(appFile, werkbankTarget);
const staging = onStaging ? stagingPaths(appFile, process.env) : null;
if (onStaging) checkStagingDb(process.env);
if (staging) checkStagingStorage(staging);

/**
 * Private mode: with a file werkbank-private/privat.json next to this site's public_html (or WERKBANK_PRIVAT) the whole site is
 * closed. Only the listed addresses can sign in, everybody else gets nothing but the sign-in page. The file is not in the repository:
 *   { "emails": ["me@example.org", "friend@example.org"], "accounts": [{ "email": "friend@example.org", "password_hash": "$2b$12$..." }] }
 * "accounts" are created at start when they do not exist yet (a test account without a mailbox). Remove the file and restart to open the site again.
 * must: config.php says 'privat' => true. Then a missing file keeps the site closed (nobody is listed, so nobody gets in) instead of
 * opening it to everybody: a file lost at a restore or behind a changed folder made no sound. To open the site that line goes as well.
 */
function loadPrivate(must) {
  const here = path.dirname(fileURLToPath(import.meta.url)); const cut = here.indexOf('/domains/');
  const own = cut >= 0 ? path.join(here.slice(0, cut), 'domains', here.slice(cut + 9).split('/')[0], 'werkbank-private', 'privat.json') : null;
  for (const file of (staging ? [staging.access] : [process.env.WERKBANK_PRIVAT, own].filter(Boolean))) {
    try {
      if (!fs.existsSync(file)) continue;
      const j = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); // (some editors put an invisible mark in front)
      const emails = new Set((Array.isArray(j.emails) ? j.emails : []).filter((e) => typeof e === 'string').map((e) => e.trim().toLowerCase()).filter(Boolean));
      const accounts = (Array.isArray(j.accounts) ? j.accounts : []).filter((a) => a && typeof a.email === 'string' && /^\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}$/.test(a.password_hash ?? '')).map((a) => ({ email: a.email.trim().toLowerCase(), hash: a.password_hash }));
      // a file that is there but unreadable or empty still closes the site: never open by accident
      return { on: true, emails, accounts: accounts.filter((a) => emails.has(a.email)) };
    } catch { return { on: true, emails: new Set(), accounts: [] }; }
  }
  return { on: must, lost: must, emails: new Set(), accounts: [] };
}
const env = loadConfig();
if (env.WERKBANK_NUR_PRIVAT === 'unklar') console.error(`${new Date().toISOString()} note config.php: der Wert von 'privat' ist nicht lesbar und gilt als true`);
const PRIVATE = loadPrivate(!!env.WERKBANK_NUR_PRIVAT && !/^(?:-?0(?:\.0+)?|false|nein|no|off)$/i.test(env.WERKBANK_NUR_PRIVAT));
if (onStaging && (!PRIVATE.on || !PRIVATE.emails.size)) {
  throw new Error('Die Baustelle benötigt eine eigene gültige private Anmeldeliste.');
}
const allowed = (email) => !PRIVATE.on || PRIVATE.emails.has(String(email ?? '').toLowerCase());
// The private site without one readable address (privat.json broken, empty or lost): the site stays closed, but nobody can be told
// apart. A session then is never "signed out" (see currentUser): that answer took the cookie, and the sign-in page then took the
// workshop out of the browser with everything that was not sent yet, on every device, for a comma too many in the file.
const LIST_AWAY = PRIVATE.on && !PRIVATE.emails.size;
const LIST_AWAY_LINE = 'Die Seite ist gerade geschlossen. Sag bitte dem Betreiber der Seite Bescheid.';
if (LIST_AWAY) console.error(`${new Date().toISOString()} note privat.json: keine freigegebene Adresse lesbar (Datei fehlt, ist kaputt oder leer). Die Seite bleibt zu, niemand kommt hinein, bestehende Sitzungen warten.`);

// Whom to ask about one's data: one line of the operator (`contact` in config.php, or WERKBANK_CONTACT), shown on the privacy page.
// The long name on purpose: the environment is taken over as a whole, and a bare CONTACT set for another reason must not be published.
const CONTACT = String(env.WERKBANK_CONTACT ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').trim().slice(0, 200);
// Mail links from the staging app must not send users to production.
const BASE_URL = onStaging ? 'https://' + stagingDomain : /^https:\/\/[a-z0-9.-]+$/i.test(env.BASE_URL ?? '') ? env.BASE_URL : 'https://3druckwerkbank.com';
const SESSION_DAYS = 30; // sliding: extended while the account is in use
const BCRYPT_COST = 12;
const MAX_PW_BYTES = 72; // bcrypt only looks at the first 72 bytes
const configured = !!(env.DB_NAME && env.DB_USER && env.DB_PASS);

// queueLimit: with a database that does not answer, requests are turned away instead of piling up (200, not 50: one sign-in
// asks half a dozen times, so seventy people at the door in the same moment filled it and everybody else read "Datenbank nicht erreichbar"; no
// query waits longer than QUERY_MS in it); connectTimeout: a new connection gives up after 5 s
const pool = configured ? mysql.createPool({ host: '127.0.0.1', port: 3306, database: env.DB_NAME, user: env.DB_USER, password: env.DB_PASS, charset: 'utf8mb4', connectionLimit: 5, queueLimit: 200, connectTimeout: 5000, timezone: 'Z', dateStrings: true }) : null;
const QUERY_MS = 10_000; // an ordinary query, the wait for a free connection included
const POOL_CODES = { 'Queue limit reached.': 'POOL_QUEUE_FULL', 'No connections available.': 'POOL_QUEUE_FULL', 'Pool is closed.': 'POOL_CLOSED' }; // the pool's own refusals, for a driver that gives them no code (the installed one says POOL_ENQUEUELIMIT and POOL_CONNLIMIT, see DB_DOWN)
const q = (sql, params = []) => new Promise((resolve, reject) => {
  // the limit of the driver only covers the answer to the statement; this one also covers the wait for a connection and the preparing
  const late = setTimeout(() => reject(Object.assign(new Error('query timeout'), { code: 'PROTOCOL_SEQUENCE_TIMEOUT' })), QUERY_MS + 500);
  pool.execute({ sql, timeout: QUERY_MS }, params).then(([rows]) => { clearTimeout(late); resolve(rows); }, (e) => { clearTimeout(late); if (e && !e.code && POOL_CODES[e.message]) e.code = POOL_CODES[e.message]; reject(e); });
});
const one = async (sql, params = []) => (await q(sql, params))[0] ?? null;

// retry: seconds after which the same request can succeed (a limit that is full); the answer then carries Retry-After
class ApiError extends Error { constructor(status, message, kind = 'error', retry = 0) { super(message); this.status = status; this.kind = kind; this.retry = retry; } }
const fail = (status, message, kind, retry) => { throw new ApiError(status, message, kind, retry); };
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
/**
 * Errors that mean "the database is away or overloaded" (answer 503, the app asks again), as opposed to a fault in a statement.
 * Shared hosting adds its own: too many connections for the server or for the account, a connection cut while idle.
 */
const DB_DOWN = new Set(['ECONNREFUSED', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH', 'ENOTFOUND', 'EAI_AGAIN', 'PROTOCOL_CONNECTION_LOST', 'PROTOCOL_SEQUENCE_TIMEOUT', 'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR', 'PROTOCOL_ENQUEUE_AFTER_QUIT',
  'POOL_QUEUE_FULL', 'POOL_ENQUEUELIMIT', 'POOL_CONNLIMIT', 'POOL_CLOSED', 'ER_ACCESS_DENIED_ERROR', 'ER_DBACCESS_DENIED_ERROR', 'ER_ACCOUNT_HAS_BEEN_LOCKED', 'ER_CON_COUNT_ERROR', 'ER_TOO_MANY_USER_CONNECTIONS', 'ER_USER_LIMIT_REACHED', 'ER_OUT_OF_RESOURCES', 'ER_SERVER_SHUTDOWN', 'ER_NORMAL_SHUTDOWN', 'ER_CONNECTION_KILLED', 'ER_QUERY_INTERRUPTED', 'ER_STATEMENT_TIMEOUT']);
// fatal: the driver lost or never got the connection; 4151: MariaDB's "account is locked", which the driver knows under another name
const dbDown = (err) => !!err && !(err instanceof ApiError) && (DB_DOWN.has(err.code) || err.fatal === true || err.errno === 4151);
const DB_AWAY = 'Datenbank nicht erreichbar.'; const RETRY_S = '10'; // Retry-After of every "database away" answer
/**
 * The one way errors reach the log: ISO time, what failed, then (for a request) method, route pattern, status and duration, and the
 * error code. Never the address asked for, a name, a mail address or an IP: the pattern is `/workshops/:id/ops`, not the path.
 */
const codeOf = (err) => String(err?.code ?? err?.name ?? 'error').replace(/[^\w.-]/g, '').slice(0, 40) || 'error';
function logError(what, err, req = null, status = 0) {
  const parts = [new Date().toISOString(), 'error', what];
  if (req) parts.push(String(req.method).replace(/[^A-Z]/g, '').slice(0, 8), req.route?.path && typeof req.route.path === 'string' ? `${req.baseUrl ?? ''}${req.route.path}` : '-', String(status), `${req.wbAt ? Date.now() - req.wbAt : 0}ms`);
  parts.push(codeOf(err));
  console.error(parts.join(' '));
}
// One mailbox, written plainly: no control characters and none of the characters the mail library reads as address syntax. With them the
// mail went to another mailbox than the text names (`a<x@example.org>`, `b<x@example.org>`, `c,x@example.org`, `"x"@example.org`, `x(c)@…`),
// each spelling with its own limit of mails per address, so one mailbox could be flooded and got accounts under a spelled-out name.
// Nor characters nobody sees or that turn the reading direction: an address is shown to others (invitation, list of members).
const ADDR = '[^\\s@<>()\\[\\]\\\\,;:"\\u0000-\\u001f\\u007f-\\u009f\\u00ad\\u061c\\u200b-\\u200f\\u202a-\\u202e\\u2060-\\u206f\\ufeff]';
const EMAIL = new RegExp(`^${ADDR}+@${ADDR}+\\.${ADDR}{2,}$`);
const validEmail = (e) => typeof e === 'string' && e.length <= 190 && EMAIL.test(e);
const str = (v, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '');
/**
 * The address column used to compare without regard to case and accents: `WHERE email = ?` with `é` also found `e` (see exactEmails).
 * A look-alike address (victim@exámple.com) must never count as the account of victim@example.com, or its owner gets that account's
 * password mail. A row found by address only counts when the stored address is exactly the one asked for (both in lower case).
 */
const sameEmail = (row, email) => (row && String(row.email ?? '').toLowerCase() === email ? row : null);

/** Tables as created by the PHP layer; every step is repeatable. Called with a stand-in for `q` it only tells what is missing (staging.js): questions as SELECT, nothing else reads. */
async function migrate(q) {
  await q(`CREATE TABLE IF NOT EXISTS users (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, email VARCHAR(190) NOT NULL UNIQUE, password_hash VARCHAR(255) NULL, google_sub VARCHAR(64) NULL UNIQUE, name VARCHAR(120) NULL, avatar_url VARCHAR(500) NULL, email_verified TINYINT(1) NOT NULL DEFAULT 0, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, last_login_at DATETIME NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await q(`CREATE TABLE IF NOT EXISTS sessions (token_hash CHAR(64) PRIMARY KEY, user_id INT UNSIGNED NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, expires_at DATETIME NOT NULL, INDEX (user_id), INDEX (expires_at), FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await q(`CREATE TABLE IF NOT EXISTS werkstatt (user_id INT UNSIGNED PRIMARY KEY, state LONGTEXT NOT NULL, updated_at DATETIME(3) NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await q(`CREATE TABLE IF NOT EXISTS resets (token_hash CHAR(64) PRIMARY KEY, user_id INT UNSIGNED NOT NULL, expires_at DATETIME NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  // registrations waiting for the confirmation link from the mail
  await q(`CREATE TABLE IF NOT EXISTS pending (token_hash CHAR(64) PRIMARY KEY, email VARCHAR(190) NOT NULL, password_hash VARCHAR(255) NOT NULL, expires_at DATETIME NOT NULL, INDEX (email), INDEX (expires_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await exactEmails(q);
  await q(`CREATE TABLE IF NOT EXISTS attempts (ip VARBINARY(45) NOT NULL, at DATETIME NOT NULL, INDEX (ip, at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await q('CREATE TABLE IF NOT EXISTS dropped (hash CHAR(64) PRIMARY KEY) ENGINE=InnoDB DEFAULT CHARSET=ascii'); // accounts of privat.json their owner deleted (see ensurePrivateAccounts)
  await migrateAccess(q);
  await migrateWorkshops(q);
  await migrateFiles(q);
  await migrateBambu(q);
  await migrateBackup(q);
}

/**
 * Addresses compare letter by letter (utf8mb4_bin): with the collation the tables were made with, `é` counted as `e`, so the owner of
 * a look-alike address could not have an account of their own, and one registration touched the other's. Done once per table; two
 * addresses the old index told apart stay apart under the stricter one, so no row can stand in the way. Capitals (no code writes
 * any) are made small first, or their account would not be found any more. Waits 5 s at most for the table, then the start chain
 * tries again. `sameEmail` stays: it costs nothing and holds should a table be made anew by hand.
 */
async function exactEmails(q) {
  for (const table of ['users', 'pending']) {
    const [c] = await q("SELECT COLLATION_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'email'", [table]);
    if (c?.c === 'utf8mb4_bin') continue;
    await q(`UPDATE ${table} SET email = LOWER(email) WHERE BINARY email <> BINARY LOWER(email)`);
    await q(`ALTER TABLE ${table} WAIT 5 MODIFY email VARCHAR(190) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL`);
  }
}

// ---- helpers shared by the routes ----
// hasPassword: whether deleting the account asks for the password (an account made with Google alone has none)
const userOut = (u) => ({ id: Number(u.id), email: u.email, name: u.name, avatar: u.avatar_url, provider: u.google_sub ? 'google' : 'email', hasPassword: !!Number(u.has_pw) });
const userById = async (id) => (await one('SELECT id, email, name, avatar_url, google_sub, (password_hash IS NOT NULL) AS has_pw FROM users WHERE id = ?', [id])) ?? fail(500, 'Nutzer nicht gefunden.');
const isLocal = (req) => ['localhost', '127.0.0.1'].includes(req.hostname);
// __Host- pins the cookie to this exact host over HTTPS (no Domain attribute, path /); plain name only for local development
const cookieName = (req) => (isLocal(req) ? 'wb_session' : '__Host-wb_session');
const cookieOpts = (req) => ({ path: '/', secure: !isLocal(req), httpOnly: true, sameSite: 'lax' });
const cookieOf = (req) => { const m = new RegExp(`(?:^|;\\s*)${cookieName(req)}=([a-f0-9]{64})`).exec(req.headers.cookie ?? ''); return m ? m[1] : ''; };
async function currentUser(req) {
  const t = cookieOf(req); if (!t) return null;
  // A lookup that fails is never "signed out": the caller gets 503 "db" and asks again. Answering "no session" here made the app
  // drop its stored pictures, and in private mode the installed app lost its worker and landed on the sign-in page.
  let u; try { u = await one('SELECT u.id, u.email, u.name, u.avatar_url, u.google_sub, (u.password_hash IS NOT NULL) AS has_pw, s.label, (s.seen_at IS NULL OR s.seen_at < NOW() - INTERVAL 1 HOUR) AS unseen FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > NOW()', [sha256(t)]); }
  catch (e) { throw Object.assign(new ApiError(503, DB_AWAY, 'db'), { cause: e }); }
  // The list of the private site cannot be read: whether this session's address is on it, nobody knows. 503 "ask again" like a database
  // that is away, for the page, /sw.js, /api/health and every call; without a session it is the sign-in page as ever.
  if (u && LIST_AWAY) throw Object.assign(new ApiError(503, LIST_AWAY_LINE, 'db'), { list: true });
  // when the device was last here, for the list in the account sheet: written at most once an hour, and nobody waits for it. A session
  // from before the list gets its name now.
  if (u && Number(u.unseen)) {
    // Such a session is also older than the marks (see markDevice): without one the next sign-in on this very browser would be announced
    // to its owner as a new one. Given once, and the number comes from the session: whoever stole a session gets one mark at most.
    if (u.label === null && allowed(u.email) && req.res && !req.res.headersSent) await markDevice(req, req.res, u.email, sha256(`marke:${sha256(t)}`).slice(0, 32)).catch(() => {}); // without it there is one mail too many, nothing more
    q('UPDATE sessions SET seen_at = NOW(), label = COALESCE(label, ?) WHERE token_hash = ? AND (seen_at IS NULL OR seen_at < NOW() - INTERVAL 1 HOUR)', [access.label(req), sha256(t)]).catch(() => {});
  }
  return u && allowed(u.email) ? u : null; // private mode: a session of an address that is not on the list counts as signed out
}
/** Sliding session: at most once a day the expiry moves forward and the cookie is sent again. Unused sessions end after SESSION_DAYS. */
async function refreshSession(req, res) {
  const t = cookieOf(req); if (!t) return;
  const r = await q(`UPDATE sessions SET expires_at = DATE_ADD(NOW(), INTERVAL ${SESSION_DAYS} DAY) WHERE token_hash = ? AND expires_at > NOW() AND expires_at < DATE_ADD(NOW(), INTERVAL ${SESSION_DAYS - 1} DAY)`, [sha256(t)]);
  if (r.affectedRows) res.cookie(cookieName(req), t, { ...cookieOpts(req), maxAge: SESSION_DAYS * 86400_000 });
}
const requireUser = async (req) => (await currentUser(req)) ?? fail(401, 'Nicht angemeldet.', 'auth');
/**
 * "Überall abmelden" also ends a sign-in that is under way: checking a password takes a third of a second, and a session written after
 * the others were deleted stayed. The moment is noted before the sessions go and looked at after a session (or a ticket, zugang.js) was
 * written, so one of the two always sees the other. In memory: there is one process, and a sign-in is over within the two minutes.
 */
const ended = new Map(); const ENDED_MS = 2 * 60_000; // account -> when
function endedNow(uid) { const now = Date.now(); for (const [k, at] of ended) if (now - at > ENDED_MS) ended.delete(k); ended.set(Number(uid), now); }
const endedSince = (req, uid) => (ended.get(Number(uid)) ?? 0) >= req.wbAt;
/**
 * A new session; answers the number of this browser's mark (see below), or null when none was made. Only `signIn` (zugang.js), the
 * second half of a sign-in there and the direct registration call it.
 *  - quiet: no mail about a new browser, this way of signing in sends its own.
 *  - proof: the password hash that was compared. The session is only written while it is still the stored one: checking a password
 *    takes a while, and a new password set meanwhile must not leave a session of the old one behind. The lock makes the row wait for
 *    a reset that is under way (one transaction, /auth/reset); undefined: nothing to compare (Google, a new account).
 */
async function setSession(req, res, userId, { quiet = false, proof } = {}) {
  const { email, last_login_at: before } = (await one('SELECT email, last_login_at FROM users WHERE id = ?', [userId])) ?? {};
  if (PRIVATE.on && !allowed(email)) fail(403, 'Diese Seite ist zurzeit privat.', 'private');
  const token = crypto.randomBytes(32).toString('hex');
  const made = await q(`INSERT INTO sessions (token_hash, user_id, expires_at, label, seen_at) SELECT ?, id, DATE_ADD(NOW(), INTERVAL ${SESSION_DAYS} DAY), ?, NOW() FROM users WHERE id = ?${proof === undefined ? '' : ' AND password_hash <=> ?'} LOCK IN SHARE MODE`, [sha256(token), access.label(req), userId, ...(proof === undefined ? [] : [proof])]);
  if (made.affectedRows !== 1) return null;
  if (endedSince(req, userId)) { await q('DELETE FROM sessions WHERE token_hash = ?', [sha256(token)]); fail(409, 'Gerade wurden alle Geräte abgemeldet. Bitte melde dich noch einmal an.', 'ended'); }
  await q('DELETE FROM sessions WHERE expires_at < NOW()');
  await q('UPDATE users SET last_login_at = NOW() WHERE id = ?', [userId]);
  res.cookie(cookieName(req), token, { ...cookieOpts(req), maxAge: SESSION_DAYS * 86400_000 });
  // a browser without a mark for this account: its owner gets a line. Not at the very first sign-in of an account (it was made a moment ago).
  if (before && !quiet && env.APP_SECRET && !(await knownDevice(req, email))) notice(req, email, 'newdevice');
  return markDevice(req, res, email);
}
/**
 * "This browser has signed in to this address before": a random number, signed together with the address. It opens nothing. It only gives
 * the browser its own count of wrong passwords, so that a stranger who types wrong ones for the address cannot lock its owner out.
 * It outlives signing out (that is its use), ends with a new password (whoever knew the old one may hold marks too) and goes when
 * the account is deleted. One cookie holds the marks of up to five accounts, the newest first: with room for one only, two people at
 * one computer were each "a new browser" at every change.
 */
const DEVICE_MARKS = 5;
const deviceName = (req) => cookieName(req).replace('wb_session', 'wb_geraet');
const hmac = (text) => crypto.createHmac('sha256', String(env.APP_SECRET)).update(text).digest('hex').slice(0, 32);
// two halves: whose mark it is (that stays readable, so an old one can be cleared away), and that it belongs to the password of today
const deviceSign = (email, n, hash) => { const e = String(email).toLowerCase(); return hmac(`geraet:${e}:${n}`) + hmac(`geraet:${e}:${n}:${hash ?? ''}`); };
function marksOf(req) {
  if (req.newMarks) return req.newMarks; // written by this very answer
  const m = new RegExp(`(?:^|;\\s*)${deviceName(req)}=([a-f0-9.-]{97,600})(?:;|$)`).exec(req.headers.cookie ?? '');
  return m ? m[1].split('-').filter((x) => /^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(x)).slice(0, DEVICE_MARKS) : [];
}
const isMark = (email, mark) => crypto.timingSafeEqual(Buffer.from(mark.slice(33, 65)), Buffer.from(deviceSign(email, mark.slice(0, 32)).slice(0, 32)));
const hashOf = async (email) => (await one('SELECT password_hash AS h FROM users WHERE email = ?', [String(email).toLowerCase()]))?.h ?? null;
/** The number of this browser's mark for the address, or null. The account is only looked up for a browser that brings one. */
async function knownDevice(req, email) {
  const mine = env.APP_SECRET ? marksOf(req).filter((x) => isMark(email, x)) : []; if (!mine.length) return null;
  const hash = await hashOf(email);
  return mine.find((x) => crypto.timingSafeEqual(Buffer.from(x.slice(33)), Buffer.from(deviceSign(email, x.slice(0, 32), hash))))?.slice(0, 32) ?? null;
}
const setMarks = (req, res, marks) => ((req.newMarks = marks.slice(0, DEVICE_MARKS)).length ? res.cookie(deviceName(req), marks.slice(0, DEVICE_MARKS).join('-'), { ...cookieOpts(req), maxAge: 365 * 86400_000 }) : res.clearCookie(deviceName(req), cookieOpts(req)));
/**
 * The number of this browser's mark for the address; a browser without one gets it ('' without app_secret: no marks at all). Only for
 * somebody who has just proved who they are, never for a session alone: marks made from a stolen session were as many as one liked,
 * outlived "Überall abmelden", and each brought its own count of wrong passwords. (`n`: see currentUser.)
 */
async function markDevice(req, res, email, n = crypto.randomBytes(16).toString('hex')) {
  if (!env.APP_SECRET) return '';
  const have = await knownDevice(req, email); if (have) return have;
  setMarks(req, res, [`${n}.${deviceSign(email, n, await hashOf(email))}`, ...marksOf(req).filter((x) => !isMark(email, x))]); return n;
}
async function clearSession(req, res) {
  const t = cookieOf(req); if (t) { await q('DELETE FROM sessions WHERE token_hash = ?', [sha256(t)]); ws.hangUpSession(sha256(t)); } // its live channel ends with it
  res.clearCookie(cookieName(req), cookieOpts(req));
}
/** Throttle key: IPv4 as is, IPv6 as /64 network. */
function ipKey(req) {
  const ip = String(req.ip ?? '0.0.0.0').replace(/^::ffff:/, '');
  if (!ip.includes(':')) return ip.slice(0, 45);
  const [head, tail = ''] = ip.split('::'); const h = head.split(':').filter(Boolean); const t = tail.split(':').filter(Boolean);
  const full = [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t].map((x) => x.padStart(4, '0'));
  return `v6:${full.slice(0, 4).join('')}`;
}
/**
 * Limits in a 15 minute window, counted per action so one action cannot be used to block another:
 * every call counts for the connection; `hit` counts for an extra key (e-mail address) and is called separately, e.g. only for failed logins.
 * The attempt is written first and counted afterwards, so parallel requests cannot slip past the limit.
 */
const LIMIT_WINDOW = 'INTERVAL 15 MINUTE';
const LIMIT_S = 15 * 60; // the same window in seconds: the longest wait an answer ever names
// The key has to fit the column `attempts.ip` (45 bytes). A longer one (`loginfail:`, `resetreq:`, `confirm:` with 38 characters of the
// hash) is refused by a strict database, so the request fails, or silently cut by a lenient one, so the count never finds it again.
const KEY_BYTES = 45;
const keyOf = (action, value) => `${action}:${sha256(String(value).toLowerCase()).slice(0, Math.min(38, KEY_BYTES - 1 - action.length))}`;
/**
 * Keys that are known to be over their limit, remembered in memory for half a minute (one process). Whoever keeps knocking is turned away
 * from here: every such request used to write one more row and count again, so a single sender could fill the table without end.
 */
const over = new Map(); const OVER_MS = 30_000; // key -> { until: remembered that long, free: when the limit has room again }
const overOf = (key) => { const o = over.get(key); if (!o) return null; if (o.until > Date.now()) return o; over.delete(key); return null; };
const waitOf = (o) => Math.max(1, Math.ceil((o.free - Date.now()) / 1000));
// wait: seconds until the limit has room again. Sent as Retry-After, so a page can say "wait 7 minutes" instead of "some minutes".
const tooMany = (wait = 0, text = 'Zu viele Versuche. Bitte in einigen Minuten noch einmal.') => fail(429, text, 'rate', wait);
/**
 * Seconds until at most `room` attempts of the key are left in the window, that is until the next one is let through. Asked only
 * when a limit is full. The wait is a courtesy: if it cannot be read, the answer names the whole window (`most` seconds) instead of failing.
 */
async function freeIn(key, room, window = LIMIT_WINDOW, most = LIMIT_S) {
  try {
    // newest first: once the row after the `room` newest ones has left the window, `room` are left at most
    const r = await one(`SELECT TIMESTAMPDIFF(SECOND, NOW(), DATE_ADD(at, ${window})) AS s FROM attempts WHERE ip = ? AND at > (NOW() - ${window}) ORDER BY at DESC LIMIT 1 OFFSET ${Math.max(0, Math.floor(room))}`, [key]);
    return Math.min(most, Math.max(1, Number(r?.s ?? 0) + 1)); // one more: both times are whole seconds
  } catch { return most; }
}
async function hit(key, max) {
  const known = overOf(key); if (known) tooMany(waitOf(known));
  await q('INSERT INTO attempts (ip, at) VALUES (?, NOW())', [key]);
  const r = await one(`SELECT COUNT(*) AS n FROM attempts WHERE ip = ? AND at > (NOW() - ${LIMIT_WINDOW})`, [key]);
  if (Number(r.n) > max) {
    const wait = await freeIn(key, max - 1); const now = Date.now(); // the next attempt writes its row first: max - 1 may be left
    // remembered no longer than the wait itself, or the memory would still refuse at the time the answer named
    over.set(key, { until: now + Math.min(OVER_MS, wait * 1000), free: now + wait * 1000 });
    if (over.size > 10_000) { for (const [k, o] of over) if (o.until <= now) over.delete(k); if (over.size > 20_000) over.clear(); }
    tooMany(wait);
  }
}
const count = async (key, window = LIMIT_WINDOW) => Number((await one(`SELECT COUNT(*) AS n FROM attempts WHERE ip = ? AND at > (NOW() - ${window})`, [key])).n);
async function throttle(req, action, max = 20) {
  const key = keyOf(action, ipKey(req));
  const known = overOf(key); if (known) tooMany(waitOf(known)); // before the clean-up below, which reads the whole table
  if (Math.random() < 0.05) await q('DELETE FROM attempts WHERE at < (NOW() - INTERVAL 1 DAY)');
  await hit(key, max);
}
const pwBytes = (pw) => Buffer.byteLength(pw, 'utf8');
// Only where a password is SET (registration, first access, a new one by link), never at a sign-in: whoever has such a password today
// still gets in. email: the address the password is for; without one (a dead link) only the rules that need none are asked. No text
// here may hold the word "Link": the sign-in page of the private site reads a 400 with it as a dead link (server/tor.js).
const checkNewPassword = (pw, email) => { if (pw.length < 8) fail(400, 'Das Passwort braucht mindestens 8 Zeichen.'); if (pwBytes(pw) > MAX_PW_BYTES) fail(400, 'Das Passwort darf höchstens 72 Zeichen lang sein.'); if (tooCommon(pw)) fail(400, 'Dieses Passwort haben zu viele, es ist schnell erraten. Nimm bitte ein anderes.'); if (nearAddress(pw, email)) fail(400, 'Dieses Passwort gleicht deiner E-Mail-Adresse, es ist schnell erraten. Nimm bitte ein anderes.'); };
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), BCRYPT_COST);
/**
 * Password hashes: one at a time, in a thread of their own, with a line in front (server/passwoerter.js). known: this browser has signed
 * in to the address before, or the request already belongs to an account; the last places and the front of the line are kept for those.
 */
const hasher = makeHasher(undefined, (e) => logError('hash-thread', e));
const hashLine = makeLine(() => fail(429, 'Gerade melden sich viele gleichzeitig an. Bitte in ein paar Sekunden noch einmal.', 'rate', 5));
const hashTurn = (req, known, fn) => { const key = ipKey(req); return hashLine.turn({ key, net: key.startsWith('v6:') ? key.slice(0, 15) : key, known }, fn); }; // v6: + 12 hex digits = the /48
const hashPw = (req, pw, known = false) => hashTurn(req, known, () => hasher.hash(pw, BCRYPT_COST));
const checkPw = (req, pw, hash, known = false) => (pwBytes(pw) > 1000 ? Promise.resolve(false) : hashTurn(req, known, () => hasher.compare(pw, hash)));
/**
 * The password of a sign-in. A refusal costs the same work whatever stands behind the address: none, a hash of today, or one of the PHP
 * time with a lower cost, which was answered faster and told that the account exists. Each step of the cost doubles the work, so
 * after one of cost 10 there is another of 10 and one of 11 to go: 2^10 + 2^10 + 2^11 = 2^12. In one turn of the line.
 */
const dummyAt = (cost) => DUMMY_HASH.replace(/^(\$2[aby]\$)\d\d/, `$1${String(cost).padStart(2, '0')}`);
const checkSignIn = (req, pw, hash, known) => (pwBytes(pw) > 1000 ? Promise.resolve(false) : hashTurn(req, known, async () => {
  if (hash && await hasher.compare(pw, hash)) return true;
  const cost = hash ? Number(/^\$2[aby]\$(\d\d)\$/.exec(hash)?.[1] ?? 0) : 0; // 0: nothing was computed yet
  if (!cost) await hasher.compare(pw, DUMMY_HASH); else for (let c = cost; c < BCRYPT_COST; c += 1) await hasher.compare(pw, dummyAt(c));
  return false;
}));
/**
 * A guess at a password: `ok()` says whether it was right. Only wrong guesses count, `max` of them per key in the window. The row is
 * written first and counted afterwards, so guesses sent at the same time cannot all pass; it is taken back when the guess was right
 * and when it was refused (or every refused try would lengthen the wait).
 */
async function guess(key, max, ok) {
  const back = () => q('DELETE FROM attempts WHERE ip = ? ORDER BY at DESC LIMIT 1', [key]);
  await q('INSERT INTO attempts (ip, at) VALUES (?, NOW())', [key]);
  if (await count(key) > max) { await back(); tooMany(await freeIn(key, max - 1)); }
  let right; try { right = await ok(); } catch (e) { await back(); throw e; }
  if (right) await back();
  return right;
}
const needsRehash = (hash) => { const m = /^\$2[aby]\$(\d\d)\$/.exec(hash ?? ''); return !m || Number(m[1]) < BCRYPT_COST; };
/** Writes per account, action and minute, kept in memory (one process); per action, so uploads do not use up the saves. */
const writes = new Map();
function writeLimit(userId, max = 30, action = 'write') {
  const k = `${action}:${userId}`; const now = Date.now(); const list = (writes.get(k) ?? []).filter((t) => now - t < 60_000);
  // the list is full: room again when its oldest entry is a minute old
  if (list.length >= max) fail(429, 'Zu viele Speichervorgänge. Bitte kurz warten.', 'rate', Math.max(1, Math.ceil((list[0] + 60_000 - now) / 1000)));
  list.push(now); writes.set(k, list);
  if (writes.size > 5000) for (const [k, v] of writes) if (!v.some((t) => now - t < 60_000)) writes.delete(k);
}
const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
// Mail goes out through the mailbox of the domain (SMTP). Without it nothing is sent and registration works without confirmation.
const mailer = env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS ? nodemailer.createTransport({ host: env.SMTP_HOST, port: Number(env.SMTP_PORT) || 465, secure: (Number(env.SMTP_PORT) || 465) === 465,
  requireTLS: !/^(127\.|localhost$|::1$)/.test(env.SMTP_HOST), // another port than 465 starts in the clear: no password before TLS is up (a mail server on this machine excepted)
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS }, connectionTimeout: 10_000, socketTimeout: 15_000 }) : null;
let mailReady = false;
/**
 * Whether the mailbox takes mail: asked at the start, then every half an hour. After a "no" much sooner: one bad moment at the start
 * used to switch off links for a new password and invitations for half an hour.
 */
const MAIL_AGAIN = [30, 60, 120, 300]; const MAIL_CALM = 30 * 60; let mailTries = 0; let mailTimer = null;
function checkMail() {
  if (!mailer) return;
  clearTimeout(mailTimer);
  const again = (s) => { clearTimeout(mailTimer); mailTimer = setTimeout(checkMail, s * 1000).unref(); };
  mailer.verify().then(() => { mailReady = true; mailTries = 0; again(MAIL_CALM); }, (e) => { mailReady = false; logError('mail-check', e); again(MAIL_AGAIN[Math.min(mailTries, MAIL_AGAIN.length - 1)]); mailTries += 1; });
}
checkMail();
const mailFrom = () => `3Druckwerkbank <${validEmail(env.MAIL_FROM) ? env.MAIL_FROM : env.SMTP_USER}>`;
/**
 * One mail per address in 5 minutes and three per hour, whoever asks. The link for a new password has a budget of its own ('mailreset'):
 * otherwise a stranger who registers somebody's address again and again would keep that person from getting it. Written first and counted afterwards (as in
 * `hit`), so parallel requests cannot both pass; a refused request takes its row back, or every retry would lengthen the wait.
 * daily: one in a day instead.
 */
async function mayMail(email, purpose = 'mail', daily = false) {
  const key = keyOf(purpose, email);
  await q('INSERT INTO attempts (ip, at) VALUES (?, NOW())', [key]);
  if (await count(key, daily ? 'INTERVAL 1 DAY' : 'INTERVAL 5 MINUTE') > 1 || await count(key, 'INTERVAL 1 HOUR') > 3) { await q('DELETE FROM attempts WHERE ip = ? ORDER BY at DESC LIMIT 1', [key]); return false; }
  return true;
}
/** One mail out. It also shows how the mailbox is: one that went out says "ready", one that failed has it asked again at once. */
const sendMail = (to, subject, text) => mailer.sendMail({ from: mailFrom(), to, subject, text }).then((r) => { mailReady = true; return r; }, (e) => { checkMail(); throw e; });
/**
 * Allowance and sending together. False: the allowance is used up, nothing went out. A mail that fails gives its place back and
 * throws: kept, the place made the person's next try a mail that never came, while the page said one was on its way. The row of a
 * link stays: a mail reported as failed can have arrived all the same, and a link nobody got opens nothing and ends within the hour.
 */
async function mailWithin(email, purpose, { subject, text, daily = false, before = null }) {
  if (!(await inTurn(() => mayMail(email, purpose, daily)))) return false;
  try { await before?.(); await sendMail(email, subject, text); return true; }
  catch (e) { await mailBack(email, purpose); throw e; }
}
/**
 * Invitations: one in 5 minutes per workshop and address, three in an hour per inviting account and address, twelve in an hour per
 * address whoever asks. Counted per address alone, any account could keep the invitations of everybody else away from a person by
 * inviting that person again and again. Written first and counted afterwards, all taken back when one is full (see mayMail).
 */
const inviteKeys = (uid, wid, email) => [[keyOf('einlw', `${wid} ${email}`), 'INTERVAL 5 MINUTE', 1], [keyOf('einlk', `${uid} ${email}`), 'INTERVAL 1 HOUR', 3], [keyOf('einla', email), 'INTERVAL 1 HOUR', 12]];
const inviteBack = async (uid, wid, email) => { for (const [key] of inviteKeys(uid, wid, email)) await q('DELETE FROM attempts WHERE ip = ? ORDER BY at DESC LIMIT 1', [key]).catch(() => {}); };
async function mayInvite(uid, wid, email) {
  const keys = inviteKeys(uid, wid, email); let room = true;
  for (const [key] of keys) await q('INSERT INTO attempts (ip, at) VALUES (?, NOW())', [key]);
  for (const [key, window, max] of keys) if (await count(key, window) > max) room = false;
  if (!room) await inviteBack(uid, wid, email);
  return room;
}
const mailBack = (email, purpose = 'mail') => q('DELETE FROM attempts WHERE ip = ? ORDER BY at DESC LIMIT 1', [keyOf(purpose, email)]).catch(() => {});
/**
 * Something important changed on an account: a line to its own address, after the answer has gone out; nobody waits for it and a
 * failure only reaches the log. No link except the plain address of the site (a mail with a "secure your account" button is what a
 * phisher sends), no text anybody else chose: the device is a name from the fixed list in zugang.js. Each kind has its own
 * allowance (see mayMail), so an unimportant one sent first can never keep back an important one.
 */
const NOT_ME = 'Wenn du das nicht warst: Öffne die Seite selbst im Browser und setze über „Passwort vergessen“ ein neues Passwort. Damit sind alle Geräte abgemeldet.';
/** How long ago: a note that had to wait must not say "just now". No time of day: nobody knows in which time zone the mail is read. */
const ago = (at) => { const min = Math.round((Date.now() - at) / 60_000); return min < 2 ? 'gerade eben' : min < 55 ? `vor etwa ${min} Minuten` : min < 90 ? 'vor etwa einer Stunde' : `vor etwa ${Math.round(min / 60)} Stunden`; };
/** For the notes that name each time on its own line: [{ at, device, ... }] -> "vor etwa 5 Minuten mit: Chrome auf Windows". One that goes out at once (`fresh`) keeps its plain sentence. */
const fresh = (list) => list.length === 1 && Date.now() - list[0].at < 90_000;
const lines = (list) => list.map((x) => `- ${ago(x.at)} mit: ${x.device}`).join('\n');
/** "Chrome auf Windows (3-mal), Firefox auf Linux" */
const countNames = (names) => [...new Set(names)].map((x) => { const n = names.filter((y) => y === x).length; return n > 1 ? `${x} (${n}-mal)` : x; }).join(', ');
const codesLeft = (n) => (n === 1 ? 'Ein Code ist' : `${n} Codes sind`);
const NOTICES = {
  password: { key: 'mailpw', subject: 'Dein Passwort wurde geändert', text: ({ list }) => `${fresh(list) ? `für dein Konto gilt seit gerade eben ein neues Passwort (gesetzt mit: ${list[0].device}). ` : `für dein Konto wurde ein neues Passwort gesetzt:\n${lines(list)}\n\n`}Alle anderen Geräte sind abgemeldet.\n\nWarst du das, ist nichts zu tun.` },
  // its own last paragraph: a new password alone does not get the owner back in when a stranger switched it on (that is the point of it)
  on: { key: 'mail2an', notMe: `Wenn du das nicht warst, kennt jemand dein Passwort. Tu bitte beides:\n1. Öffne die Seite selbst im Browser und setze über „Passwort vergessen“ ein neues Passwort. Damit sind alle Geräte abgemeldet, auch deine.\n2. Schreib dem Betreiber der Seite${CONTACT ? ` (${CONTACT})` : ''}. Die Seite fragt auch nach dem neuen Passwort nach einem Code, den du nicht hast. Nur der Betreiber kann den zweiten Schritt dann ausschalten.`, subject: 'Zweiter Schritt eingeschaltet', text: ({ list }) => `${fresh(list) ? `beim Anmelden fragt dein Konto jetzt zusätzlich nach einem Code aus deiner Authenticator-App (eingeschaltet mit: ${list[0].device}).` : `für dein Konto wurde der zweite Schritt eingeschaltet. Das Anmelden fragt dann zusätzlich nach einem Code aus deiner Authenticator-App:\n${lines(list)}`}\n\nBewahre die Wiederherstellungscodes gut auf. Mit ihnen kommst du hinein, wenn das Handy fehlt.` },
  off: { key: 'mail2aus', subject: 'Zweiter Schritt ausgeschaltet', text: ({ list }) => `${fresh(list) ? `beim Anmelden genügt ab jetzt wieder das Passwort. Der Code aus der Authenticator-App wird nicht mehr verlangt (ausgeschaltet mit: ${list[0].device}).` : `für dein Konto wurde der zweite Schritt ausgeschaltet. Zum Anmelden genügt dann das Passwort:\n${lines(list)}`}\n\nWarst du das, ist nichts zu tun.` },
  newdevice: { key: 'mailneu', subject: 'Anmeldung mit einem neuen Gerät', text: ({ devices }) => `${devices.length === 1 ? `mit deinem Konto hat sich ein Browser angemeldet, den wir dafür nicht wiedererkennen: ${devices[0]}.` : `mit deinem Konto haben sich ${devices.length} Browser angemeldet, die wir dafür nicht wiedererkennen: ${countNames(devices)}.`}\n\nWarst du das, ist nichts zu tun. Auch dein eigener Browser zählt als neu, wenn seine Cookies gelöscht wurden oder du inzwischen ein neues Passwort hast. Alle angemeldeten Geräte siehst du im Konto unter „Sicherheit“.` },
  recovery: { key: 'mailrec', subject: 'Wiederherstellungscode benutzt', text: ({ list }) => `${fresh(list) ? `gerade hat sich jemand mit einem Wiederherstellungscode angemeldet: ${list[0].device}. ${codesLeft(list[0].left)} noch übrig.` : `jemand hat sich mit einem Wiederherstellungscode angemeldet:\n${lines(list)}\n\n${codesLeft(Math.min(...list.map((x) => x.left)))} noch übrig.`}\n\nWarst du das, ist nichts zu tun. Neue Codes bekommst du, wenn du den zweiten Schritt aus- und wieder einschaltest.` },
  // the three things a stolen session could do for good without the password, or that outlive "Überall abmelden". Names of workshops only through `asName`.
  member: { key: 'mailmit', notMe: 'Hast du diese Person nicht eingeladen: Öffne die Seite selbst im Browser und setze über „Passwort vergessen“ ein neues Passwort. Entferne die Person danach in deiner Werkstatt unter „Mitglieder“. Das neue Passwort allein nimmt sie nicht heraus.', subject: 'Einladung angenommen', text: ({ list }) => `${list.length === 1 ? `deine Einladung wurde angenommen: ${list[0]}.` : `deine Einladungen wurden angenommen:\n${list.map((x) => `- ${x}`).join('\n')}`}\n\nHast du eingeladen, ist nichts zu tun.` },
  gone: { key: 'mailweg', subject: 'Werkstatt gelöscht', text: ({ list }) => `${list.length === 1 ? `eine deiner Werkstätten wurde gerade gelöscht, mit allen Einträgen, Bildern und Dateien: ${list[0]}.` : `${list.length} deiner Werkstätten wurden gerade gelöscht, mit allen Einträgen, Bildern und Dateien:\n${list.map((x) => `- ${x}`).join('\n')}`}\n\nWarst du das, ist nichts zu tun.` },
  backup: { key: 'mailsich', subject: 'Sicherung heruntergeladen', text: ({ list }) => `gerade wurde eine vollständige Sicherung heruntergeladen, mit allen Einträgen, Bildern und Dateien: ${[...new Set(list)].join(', ')}.\n\nWarst du das, ist nichts zu tun.` },
  // the account is gone when this goes out: a new password helps no more, so it has a last paragraph of its own
  deleted: { key: 'mailkonto', notMe: `Wenn du das nicht warst, kennt jemand dein Passwort. Schreib dem Betreiber der Seite${CONTACT ? ` (${CONTACT})` : ''}. Nutzt du dieses Passwort auch woanders, ändere es dort.`, subject: 'Dein Konto wurde gelöscht', text: ({ list }) => `${fresh(list) ? `dein Konto wurde gerade gelöscht, mit deinen Werkstätten und allem, was darin war (mit: ${list[0].device}).` : `dein Konto wurde gelöscht, mit deinen Werkstätten und allem, was darin war:\n${lines(list)}`}\n\nWarst du das, ist nichts zu tun. Weitere Nachrichten kommen nicht.` },
  wrongcodes: { key: 'mailfalsch', daily: true, subject: 'Falsche Codes beim Anmelden', text: ({ list }) => `seit gestern um diese Zeit wurden für dein Konto mindestens ${Math.max(...list.map((x) => x.n))} falsche Codes für den zweiten Schritt eingegeben (zuletzt: ${list.at(-1).device}). Dafür muss man dein Passwort kennen. Hineingekommen ist damit niemand.\n\nHast du dich selbst vertippt, ist nichts zu tun.` },
};
const LOCAL_MAIL = /^(127\.|localhost$|::1$)/.test(env.SMTP_HOST ?? '');
// One after the other: of two notes of one kind asked for in the same moment each would count the other's row, and neither would go out.
let noticeLine = Promise.resolve();
const inTurn = (fn) => { const p = noticeLine.then(fn); noticeLine = p.catch(() => {}); return p; };
function notice(req, email, kind, more = {}) {
  if (!mailer || !validEmail(email)) return;
  if (!LOCAL_MAIL && /@example\.(com|org|net)$/i.test(email)) return; // made-up test accounts
  if (onStaging && PRIVATE.accounts.some((a) => a.email === email.toLowerCase())) return; // the test accounts of the staging site have no mailbox
  const device = access.label(req);
  gather(kind, email, [kind === 'newdevice' ? device : kind === 'member' ? more.what : kind === 'gone' || kind === 'backup' ? `${more.what} (mit: ${device})` : { ...more, device, at: Date.now() }]); tellGathered();
}
/** true: it went out; false: the allowance holds it back; null: the mailbox refused it. */
async function sendNotice(email, kind, more) {
  const n = NOTICES[kind];
  try {
    return await mailWithin(email, n.key, { daily: n.daily, subject: `3Druckwerkbank: ${n.subject}`, text: `Hallo,\n\n${n.text(more)}\n\n${n.notMe ?? NOT_ME}\n\n${BASE_URL}\n` });
  } catch (e) { logError('notice-mail', e); return null; }
}
/**
 * Notes whose mail the allowance holds back (a second new browser within five minutes, two workshops deleted one after the other): they
 * wait here and go out together in the next mail, asked for again every quarter of a minute. Dropped, the stranger who signs in right
 * after the owner's new phone was never mentioned. The same for a mailbox that is away or refuses for now ("451, try again later" is an
 * ordinary answer): asked again after one, five, fifteen and thirty minutes, given up after an hour. In memory: a restart within that
 * time loses them (the list of devices in the account still shows the browsers). Every kind waits here; those about the password and the
 * second step used to be sent once and forgotten, and they are the ones that tell somebody the account is being taken over.
 */
const NOTICE_AGAIN = [60, 300, 900, 1800].map((s) => s * 1000); const NOTICE_MS = 60 * 60_000;
const gathered = new Map(); let gatherTimer = null; // "kind address" -> { kind, email, list, tries: refused so often, after: not before, until: given up then }
function gather(kind, email, more, back = null) {
  const k = `${kind} ${email}`; const have = gathered.get(k); const o = back ?? have ?? { tries: 0, after: 0, until: Date.now() + NOTICE_MS };
  gathered.set(k, { ...o, kind, email, list: [...(back ? more : have?.list ?? []), ...(back ? have?.list ?? [] : more)].slice(0, 50) });
}
function tellGathered() {
  const now = Date.now(); const again = () => { gatherTimer ??= setTimeout(() => { gatherTimer = null; tellGathered(); }, 15_000).unref(); };
  for (const [k, g] of gathered) {
    if (now > g.until) { gathered.delete(k); logError('notice-lost', { code: g.kind }); continue; }
    if (!mailReady || g.after > now) { again(); continue; }
    const { kind, email, list } = g; gathered.delete(k); // taken out while it is tried; one that arrives meanwhile starts a list of its own
    // an account deleted meanwhile hears nothing more, except that it was deleted
    void (kind === 'deleted' ? Promise.resolve(true) : one('SELECT 1 AS x FROM users WHERE email = ?', [email])).then((there) => !there || sendNotice(email, kind, { devices: list, list }), () => false).then((done) => {
      if (done || (done === false && NOTICES[kind].daily)) return; // (one a day is enough of those, a second one is not kept for later)
      const no = done === null; // held back by the allowance it costs nothing, that one is sure to open again
      gather(kind, email, list, no ? { tries: g.tries + 1, after: Date.now() + (NOTICE_AGAIN[g.tries] ?? NOTICE_MS), until: g.until } : { ...g, until: Date.now() + NOTICE_MS });
      again();
    });
  }
}

// ---- app ----
const app = express();
app.set('trust proxy', Number(env.TRUST_PROXY ?? 1)); // number of proxies in front of the app (CDN, web server); see docs
app.set('query parser', 'simple');
app.disable('x-powered-by');
// Content-Security-Policy as a second line of defence: only our own scripts plus the one of Google sign-in (that file, not the host, and only where Google is set up); pictures only from here (the one exception: the photo of a Google account), so no text of anybody can make a browser call another address.
// Styles: rules only from our own files (or Google's button), `style` on an element stays open (React and the look write it all the time).
const G = (part) => (env.GOOGLE_CLIENT_ID ? ` https://accounts.google.com/gsi/${part}` : ''); // (the paths as Google's guide names them; try the button once when a client id is set)
const CSP = ["default-src 'self'", `script-src 'self'${G('client')}`, env.GOOGLE_CLIENT_ID ? `style-src 'self' 'unsafe-inline'${G('style')}` : "style-src 'self'; style-src-attr 'unsafe-inline'", `img-src 'self' data: blob:${env.GOOGLE_CLIENT_ID ? ' https://*.googleusercontent.com' : ''}`, "font-src 'self' data:",
  "connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com" + G(''), `frame-src ${G('').trim() || "'none'"}`, "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'"].join('; ');
app.use((req, res, next) => { req.wbAt = Date.now(); res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Strict-Transport-Security': 'max-age=15552000', 'Content-Security-Policy': CSP,
  'Permissions-Policy': 'geolocation=(self), camera=(), microphone=(), payment=(), usb=()', 'Cross-Origin-Opener-Policy': 'same-origin-allow-popups', 'Cross-Origin-Resource-Policy': 'same-origin' }); next(); });
// www.<domain> is the same site, but for a browser another origin (own storage, own session): send it to the bare domain. Only our own
// name, taken from the configuration: the host of a request can be made up (X-Forwarded-Host), and a cache in front could keep the answer.
const WWW = `www.${new URL(BASE_URL).hostname}`;
app.use((req, res, next) => (req.hostname === WWW && (req.method === 'GET' || req.method === 'HEAD') ? res.set('Cache-Control', 'no-store').redirect(301, BASE_URL + (req.originalUrl.startsWith('/') ? req.originalUrl : '/')) : next()));

// ---- text goes out packed ----
// Pages, scripts, styles, JSON, SVG, the manifest and plain text: Brotli where the browser takes it, otherwise gzip (a first visit
// carried about 1.2 MB of text unpacked). Never pictures, films and fonts (they are packed already), never the live channel (its
// lines must leave at once), and nothing under PACK_MIN (the gain would be smaller than the extra header).
const PACK_TYPE = /^(?:text\/(?!event-stream)|application\/(?:json|javascript|manifest\+json|xml)(?![\w+.-])|image\/svg\+xml)/i;
const PACK_EXT = /\.(?:html|js|mjs|css|json|svg|webmanifest|txt|xml)$/i;
const PACK_MIN = 1024; const PACK_MAX = 8 * 1024 * 1024;
/** The coding a request takes, from its Accept-Encoding: 'br', 'gzip' or null. A coding named with q=0 is refused, `*` stands for the ones not named. */
function codingOf(req) {
  const want = new Map();
  for (const part of String(req.headers['accept-encoding'] ?? '').toLowerCase().split(',')) {
    const [name, ...params] = part.split(';').map((x) => x.trim()); if (!name) continue;
    const q = params.map((p) => /^q=(\d(?:\.\d*)?)$/.exec(p)).find(Boolean);
    want.set(name, q ? Number(q[1]) : 1);
  }
  const takes = (c) => (want.has(c) ? want.get(c) : want.get('*') ?? 0) > 0;
  return takes('br') ? 'br' : takes('gzip') ? 'gzip' : null;
}
/** best: as small as it gets, for a file that is packed once and kept (about 1 s for the largest script); otherwise quick, for an answer made on the spot. Runs off the main thread. */
const pack = (raw, coding, best) => new Promise((resolve, reject) => {
  const done = (e, out) => (e ? reject(e) : resolve(out));
  if (coding === 'br') zlib.brotliCompress(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: best ? 11 : 4, [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }, done);
  else zlib.gzip(raw, { level: best ? 9 : 6 }, done);
});
/** "Not changed": no body, so nothing that describes one. */
const notModified = (res) => { for (const h of ['Content-Encoding', 'Content-Type', 'Content-Length']) res.removeHeader(h); res.status(304).end(); };
// Answers made on the spot (the JSON of the API, the sign-in page) all leave through res.send: there they are packed. The live channel
// and stored files write to the connection themselves and never pass here; express.static has its own step further down.
app.use((req, res, next) => {
  const send = res.send;
  res.send = function packedSend(body) {
    if (typeof body === 'string' && !res.get('Content-Type')) res.type('html'); // what Express does with a string, done before the type is looked at
    if ((typeof body !== 'string' && !Buffer.isBuffer(body)) || res.get('Content-Encoding') || res.statusCode === 204 || res.statusCode === 304
      || !PACK_TYPE.test(String(res.get('Content-Type') ?? '')) || /no-transform/i.test(String(res.get('Cache-Control') ?? ''))) return send.call(res, body);
    const raw = Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8');
    if (raw.length < PACK_MIN) return send.call(res, body);
    res.vary('Accept-Encoding'); // the plain answer says it too: a store in between must not hand it to a browser that asked for the packed one, or the other way round
    const coding = codingOf(req); if (!coding || req.headers.range) return send.call(res, body);
    // The answer leaves a moment later. If the request was answered another way meanwhile (an error after res.json), this one is dropped;
    // nothing may throw from here: an unhandled rejection ends the process.
    pack(raw, coding, false).then((out) => {
      if (res.headersSent || res.writableEnded || res.destroyed) return;
      if (out.length >= raw.length) return void send.call(res, body);
      const etag = req.app.get('etag fn'); if (etag && !res.get('ETag')) res.set('ETag', etag(out)); // of the packed bytes: the two codings are two answers
      res.set('Content-Encoding', coding);
      if (req.fresh) notModified(res); else send.call(res, out);
    }, () => { if (!res.headersSent && !res.destroyed) send.call(res, body); }).catch((e) => { logError('pack', e, req, 500); res.destroy(); });
    return res;
  };
  next();
});
/** The packed bytes of static files: made once per file and coding, kept while the file is the same (path, time, size). */
const packs = new Map();
async function packedFile(file, coding) {
  const st = await fs.promises.stat(file).catch(() => null);
  if (!st || !st.isFile() || st.size < PACK_MIN || st.size > PACK_MAX) return null;
  let e = packs.get(file);
  if (!e || e.mtimeMs !== st.mtimeMs || e.size !== st.size) { e = { mtimeMs: st.mtimeMs, size: st.size }; packs.set(file, e); }
  // the promise is kept, so requests that come while the file is being packed wait for the same work
  e[coding] ??= fs.promises.readFile(file).then((raw) => pack(raw, coding, true)).then((out) => (out.length < st.size ? out : null), (err) => { delete e[coding]; throw err; });
  const body = await e[coding];
  return body ? { body, st } : null;
}
/**
 * Sends a static text file packed, with the headers express.static gives the plain file (type, Last-Modified, a weak ETag that also
 * names the coding). Resolves to false when the plain file has to go out instead: no coding asked for, a range (ranges count in the
 * plain bytes), a small or missing file.
 */
async function sendPacked(req, res, file, cache) {
  const coding = codingOf(req);
  if (!coding || req.headers.range || (req.method !== 'GET' && req.method !== 'HEAD')) return false;
  const p = await packedFile(file, coding); if (!p) return false;
  res.set({ 'Cache-Control': cache, 'Last-Modified': p.st.mtime.toUTCString(), ETag: `W/"${p.st.size.toString(16)}-${p.st.mtime.getTime().toString(16)}-${coding}"`, 'Content-Encoding': coding });
  res.vary('Accept-Encoding'); res.type(path.extname(file));
  if (req.fresh) notModified(res); else res.send(p.body); // (res.send leaves an answer that names its coding alone, and knows HEAD)
  return true;
}

const api = express.Router();
api.use((req, res, next) => { res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'same-origin' }); next(); });
/** Only calls from our own pages (in addition to SameSite cookies). */
api.use((req, res, next) => {
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none' && req.method !== 'GET') return next(new ApiError(403, 'Falsche Herkunft.'));
  const origin = req.headers.origin;
  // a browser always sends Origin or Sec-Fetch-Site with a writing request; without either the call is refused
  if (!origin) return req.method === 'GET' || site ? next() : next(new ApiError(403, 'Falsche Herkunft.'));
  // Our own origin: the name this request came to, and on a real site also https on its standard port. A page over http, or another
  // service on another port of the same name, is a stranger: a browser that sends no Sec-Fetch-Site (Safari before 16.4) had only the
  // name to tell them apart. "A real site" is every name but localhost and 127.0.0.1 (isLocal): there any scheme and port stay good,
  // development and the tests come through a port of their own. Read from the Origin header alone, as the browser wrote it: what the
  // proxy in front says about scheme and port (X-Forwarded-Proto, X-Forwarded-Port) plays no part.
  let o = null; try { o = new URL(origin); } catch { /* invalid origin */ }
  const own = !!o && !!o.hostname && o.hostname.toLowerCase() === String(req.hostname).toLowerCase() && (isLocal(req) || (o.protocol === 'https:' && o.port === ''));
  return own ? next() : next(new ApiError(403, 'Falsche Herkunft.'));
});
// small bodies everywhere; the large one only for the entries of a workshop and only after session and role have been checked (see `gate` in workshops.js)
const smallBody = express.json({ limit: '10kb' });
// inflate off: no browser packs what it sends, and a packed body of a few kB unpacks to the whole limit in memory
const bigBody = express.json({ limit: '13mb', inflate: false });
/**
 * Large bodies (changes, files) under way per account: at most six. A body whose last byte is held back stays in memory for minutes,
 * and neither the size nor the rate limit looks at how many are open at once.
 */
const bodies = new Map(); const MAX_BODIES = 6;
/** key: the account, or a name of its own for another kind of large transfer (the whole workshop on its way out, workshops.js). */
function oneMoreBody(req, res, key, max = MAX_BODIES) {
  if (res.destroyed) fail(400, 'Verbindung beendet.'); // hung up while the session was checked: its 'close' is over, the count would never go down again
  const n = bodies.get(key) ?? 0; if (n >= max) fail(429, 'Es laufen schon mehrere Übertragungen. Bitte kurz warten.', 'rate', 5);
  bodies.set(key, n + 1); let open = true;
  const done = () => { if (!open) return; open = false; const k = (bodies.get(key) ?? 1) - 1; if (k > 0) bodies.set(key, k); else bodies.delete(key); };
  res.on('close', done); res.on('finish', done);
}
api.use((req, res, next) => (/^\/workshops\/\d+\/(ops|files)$/.test(req.path) ? next() : smallBody(req, res, next)));
api.use((req, _res, next) => (configured || req.path === '/health' ? next() : next(new ApiError(503, 'Konto-Dienst nicht eingerichtet (Konfiguration fehlt).', 'not_configured'))));

// Until the tables fit this program no request may meet them (a sign-in then said "Interner Fehler"): "ask again", which the app and the sign-in page know from an outage.
api.use((req, _res, next) => (tables || req.path === '/health' ? next() : next(new ApiError(503, starting(), 'db'))));

/** Whether the database answers: SELECT 1 with a limit of 2 s; the result is remembered for 10 s, and questions asked meanwhile share one answer. */
const DB_CHECK_MS = 2000; const DB_KEEP_MS = 10_000;
let dbSeen = { at: 0, ok: false }; let dbAsking = null;
/** A request just failed on the database: a remembered "it answers" is out of date, the next question asks afresh. (A remembered "away" stays its 10 s, so an outage does not make every request ask.) */
const dbDoubt = () => { if (dbSeen.ok) dbSeen.at = 0; };
function dbOk() {
  if (Date.now() - dbSeen.at < DB_KEEP_MS) return Promise.resolve(dbSeen.ok);
  dbAsking ??= new Promise((resolve) => {
    let open = true; // the limit and the late answer of the database must not both count
    const done = (ok, err) => { if (!open) return; open = false; clearTimeout(late); if (!ok) logError('health-db', err); dbSeen = { at: Date.now(), ok }; dbAsking = null; resolve(ok); };
    const late = setTimeout(() => done(false, { code: 'ETIMEDOUT' }), DB_CHECK_MS);
    pool.query({ sql: 'SELECT 1', timeout: DB_CHECK_MS }).then(() => done(true), (e) => done(false, e));
  });
  return dbAsking;
}
// the build this server hands out (the meta "wb-stand" of the page), read once at start
const STAND = (() => { try { const m = /name="wb-stand" content="([\w.+-]{1,40})"/.exec(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'public', 'index.html'), 'utf8')); return m ? m[1] : null; } catch { return null; } })();
let started = false; // the start chain (tables, private accounts, clean-up, printers) has run once
// After two minutes "gleich" is no longer true: tables that never fit (a deploy with a step missing) looked like a short pause to everybody, and nobody said a word.
const STARTED_AT = Date.now(); const START_LONG_MS = 2 * 60_000; const startsLong = () => Date.now() - STARTED_AT > START_LONG_MS;
const starting = () => (startsLong() ? 'Der Start dauert länger als gedacht. Sag bitte dem Betreiber der Seite Bescheid.' : 'Der Server startet gerade. Gleich geht es weiter.');
let tables = false; // ... its first step has: the tables fit this program
api.get('/health', wrap(async (req, res) => {
  if (!configured) return res.status(503).json({ ok: false, error: 'Konto-Dienst nicht eingerichtet (Konfiguration fehlt).', kind: 'not_configured' });
  // for a watcher from outside as well: no session needed, nothing personal in the answer
  // contact: the operator's line for the privacy page ('' when none is entered); not in `shut`, the sign-in page does not show it
  const state = { configured: true, stand: STAND, started, bereit: started, sweep: files.lastSweep(), bambuLinks: bambu.links(), google: !!env.GOOGLE_CLIENT_ID, googleClientId: env.GOOGLE_CLIENT_ID || null, mail: mailReady, files: files.ready, bambu: bambu.ready, private: PRIVATE.on, contact: CONTACT };
  // A private site tells a caller without a session of a listed address only what the sign-in page and the check after a deploy need:
  // that it answers, whether the database does, which build runs, that it is private, whether mail goes out, whether the start is through
  // (`bereit`: without it a deploy whose tables were too old looked healthy from outside while everybody signed in got errors). The inner state (start
  // chain, clean-up, printer links, file store, the Google client) is for members. While the database is away nobody can be told
  // apart: the short form.
  const shut = { configured: true, stand: STAND, private: true, mail: mailReady, bereit: started }; // mail: the sign-in page promises a link for a new password only when one can be sent
  const away = () => res.status(503).set('Retry-After', RETRY_S).json({ ok: false, error: DB_AWAY, kind: 'db', db: false, ...(PRIVATE.on ? shut : state) });
  if (!(await dbOk())) return away();
  if (!tables) return res.status(503).set('Retry-After', RETRY_S).json({ ok: false, error: starting(), kind: 'db', db: true, ...(PRIVATE.on ? shut : state) });
  // a session that cannot be looked up is "database away", never "signed out" (see currentUser)
  let u = null; try { u = await currentUser(req); if (u) await refreshSession(req, res); }
  catch (e) {
    if (e?.list) return res.status(503).set('Retry-After', RETRY_S).json({ ok: false, error: e.message, kind: 'db', db: true, ...shut }); // (the database answers, the list does not: said once at the start, not with every question)
    logError('health', e.cause ?? e, req, 503); dbDoubt(); return away();
  }
  res.json(PRIVATE.on && !u ? { ok: true, db: true, ...shut, user: null } : { ok: true, db: true, ...state, user: u ? userOut(u) : null });
}));
api.get('/auth/me', wrap(async (req, res) => { const u = await currentUser(req); res.json({ ok: true, user: u ? userOut(u) : null }); }));
// signing out also empties the browser's own cache: private pictures and files are kept there for a year (immutable), readable without a session
const forgetCache = (res) => res.set('Clear-Site-Data', '"cache"');
api.post('/auth/logout', wrap(async (req, res) => { await clearSession(req, res); forgetCache(res); res.json({ ok: true, private: PRIVATE.on }); }));
// ends every session of the account on all devices
api.post('/auth/logout-all', wrap(async (req, res) => { const u = await requireUser(req); endedNow(u.id); await q('DELETE FROM sessions WHERE user_id = ?', [u.id]); ws.hangUpUser(u.id); await access.dropTickets(u.id); forgetCache(res); res.clearCookie(cookieName(req), cookieOpts(req)); res.json({ ok: true, private: PRIVATE.on }); }));

api.post('/auth/register', wrap(async (req, res) => {
  const email = str(req.body?.email).trim().toLowerCase(); const pw = str(req.body?.password, 1000);
  await throttle(req, 'reg', 10);
  if (!validEmail(email)) fail(400, 'Bitte eine gültige E-Mail-Adresse angeben.');
  checkNewPassword(pw, email);
  // any: a row the database takes for this address (the unique index refuses a second one); same: the account of exactly this address
  const lookup = async () => { const u = await one('SELECT email FROM users WHERE email = ?', [email]); return { any: !!u, same: !!sameEmail(u, email) }; };
  const hash = await hashPw(req, pw); // always computed, so the response time is the same for known and unknown addresses
  if (!allowed(email)) { if (mailReady) return res.json({ ok: true, pending: true }); fail(403, 'Diese Seite ist zurzeit privat. Neue Konten sind nicht möglich.', 'private'); }
  if (!mailReady) {
    // private site: an account is only made through the mailbox of a listed address (or from privat.json), never by whoever types that address first
    if (PRIVATE.on) fail(403, 'Diese Seite ist zurzeit privat. Neue Konten sind nicht möglich.', 'private');
    // a mail server is set up but does not answer just now: no account without a confirmed address, and the same answer for every address
    if (mailer) fail(503, 'Gerade kann keine Bestätigungs-Mail verschickt werden. Bitte später noch einmal.', 'no_mail', 300);
    // no mail server at all: direct registration (an existing account never gets a password this way)
    if ((await lookup()).any) fail(409, 'Für diese E-Mail gibt es schon ein Konto. Bitte anmelden oder „Passwort vergessen“ nutzen.', 'exists');
    const r = await q('INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)', [email, hash, email.split('@')[0].slice(0, 120)]);
    await setSession(req, res, r.insertId);
    return res.json({ ok: true, user: userOut(await userById(r.insertId)) });
  }
  // with mail: always the same answer, so nobody learns whether the address has an account. The address gets a confirmation link, or a note that the account exists.
  res.json({ ok: true, pending: true });
  // Anybody can type anybody's address here, so a stranger's registration must not get in the way of the owner's: it replaces nothing (each
  // registration waits on its own row), it uses up no mail for invitations or a new password (own allowance), and when the
  // allowance of the address is used up the row is kept all the same: any link that reached the mailbox then does (see confirm).
  try {
    const have = await lookup();
    if (have.any && !have.same) return; // (cannot happen since exactEmails)
    const token = crypto.randomBytes(32).toString('hex');
    if (!have.same) {
      await q('DELETE FROM pending WHERE expires_at < NOW()');
      await q('INSERT INTO pending (token_hash, email, password_hash, expires_at) VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR))', [sha256(token), email, hash]);
    }
    if (have.same) { await mailWithin(email, 'mailreg', { subject: '3Druckwerkbank: Du hast schon ein Konto', text: `Hallo,\n\nfür diese Adresse gibt es bereits ein Konto bei 3Druckwerkbank. Melde dich einfach an:\n${BASE_URL}/\n\nPasswort vergessen? Im Konto-Panel gibt es dafür einen Link.\n\nWenn du das nicht warst, ignoriere diese E-Mail.\n` }); return; }
    await mailWithin(email, 'mailreg', { subject: '3Druckwerkbank: Konto bestätigen', text: `Hallo,\n\nöffne diesen Link und gib dort das Passwort ein, das du gerade gewählt hast. Dann ist dein Konto angelegt (gültig eine Stunde):\n${BASE_URL}/#/konto/bestaetigen/${token}\n\n${(await invited(email)).line}Wenn du das nicht warst, ignoriere diese E-Mail. Ohne das Passwort entsteht kein Konto.\n` });
  } catch (e) { logError('register-mail', e); }
}));

// The link from the confirmation mail makes the account, together with the password chosen at the registration. The link alone was not
// enough of a proof: a stranger can register somebody's address with a password of their own, and a click of the owner on that mail
// made an account the stranger could open (and, with a second step on it, keep). The password has to be the one of a registration that
// still waits for this address, whichever link it came with. It signs nobody in: the app does that next, with the password just typed.
const CONFIRM_MAX = 8; // registrations looked at (each costs a hash); whoever wants to push one out needs that many within the hour
const waiting = async (req) => {
  await throttle(req, 'confirm', 30); const token = str(req.body?.token, 200);
  const p = /^[a-f0-9]{64}$/.test(token) ? await one("SELECT email FROM pending WHERE token_hash = ? AND password_hash <> '' AND expires_at > NOW()", [sha256(token)]) : null;
  if (!p || !allowed(p.email)) fail(400, 'Der Link ist ungültig oder abgelaufen. Bitte noch einmal registrieren.', 'link');
  return { token, email: p.email };
};
/** Whose account a link would make, for the form that asks for the password. */
api.post('/auth/confirm-who', wrap(async (req, res) => { const { email } = await waiting(req); res.json({ ok: true, email }); }));
api.post('/auth/confirm', wrap(async (req, res) => {
  const p = await waiting(req); const { token } = p; const pw = str(req.body?.password, 1000);
  if (!pw) fail(400, 'Gib bitte das Passwort ein, das du beim Registrieren gewählt hast. Fehlt das Feld dafür, lade die Seite neu.');
  let hash = '';
  const right = await guess(keyOf('confirmbad', token), 10, async () => {
    for (const row of await q(`SELECT password_hash FROM pending WHERE email = ? AND password_hash <> '' AND expires_at > NOW() ORDER BY (token_hash = ?) DESC, expires_at DESC LIMIT ${CONFIRM_MAX}`, [p.email, sha256(token)])) if (await checkPw(req, pw, row.password_hash)) { hash = row.password_hash; return true; }
    return false;
  });
  if (!right) fail(403, 'Das ist nicht das Passwort, das du beim Registrieren gewählt hast.', 'credentials');
  if (await one('SELECT id FROM users WHERE email = ?', [p.email])) { await q('DELETE FROM pending WHERE email = ?', [p.email]); fail(409, 'Für diese E-Mail gibt es schon ein Konto. Bitte anmelden.', 'exists'); }
  await q('INSERT INTO users (email, password_hash, name, email_verified) VALUES (?, ?, ?, 1)', [p.email, hash, p.email.split('@')[0].slice(0, 120)]).catch((e) => { if (e?.code === 'ER_DUP_ENTRY') fail(409, 'Für diese E-Mail gibt es schon ein Konto. Bitte anmelden.', 'exists'); throw e; });
  await q('DELETE FROM pending WHERE email = ?', [p.email]);
  res.json({ ok: true, email: p.email });
}));

api.post('/auth/login', wrap(async (req, res) => {
  const email = str(req.body?.email).trim().toLowerCase(); const pw = str(req.body?.password, 1000);
  await throttle(req, 'login', 20);
  // per address only failed attempts count (30 in 15 minutes), separate from password mails, so a few wrong guesses by someone else do not
  // lock the owner out. A browser that has signed in to this address before counts on its own (10): strangers cannot use up its tries.
  const device = await knownDevice(req, email); let u = null;
  const right = await guess(device ? keyOf('loginfail', `${email}#${device}`) : keyOf('loginfail', email), device ? 10 : 30, async () => {
    u = sameEmail(await one('SELECT id, email, password_hash FROM users WHERE email = ?', [email]), email);
    return checkSignIn(req, pw, u && allowed(email) ? u.password_hash : null, !!device);
  });
  if (!right) fail(401, 'E-Mail oder Passwort stimmen nicht.', 'credentials');
  let proof = u.password_hash; // from here on only as long as this is the stored hash: a new password set meanwhile wins (see setSession)
  if (needsRehash(proof) && pwBytes(pw) <= MAX_PW_BYTES) {
    const hash = await hashPw(req, pw, true);
    if ((await q('UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ?', [hash, u.id, proof])).affectedRows === 1) proof = hash;
    // changed by somebody else: a second sign-in at the same moment (the same password, fine) or a new password (then this one is over)
    else { const now = (await one('SELECT password_hash FROM users WHERE id = ?', [u.id]))?.password_hash; if (now && await checkPw(req, pw, now, true)) proof = now; }
    if (device && proof !== u.password_hash) await markDevice(req, res, email, device); // the same password, only hashed anew: the mark of this browser stays good
  }
  await access.signIn(req, res, u.id, { proof }); // a session, or "Code nötig" with a ticket (second step, zugang.js)
  res.json({ ok: true, user: userOut(await userById(u.id)) });
}));

api.post('/auth/google', wrap(async (req, res) => {
  await throttle(req, 'google', 20);
  if (!env.GOOGLE_CLIENT_ID) fail(503, 'Google-Anmeldung ist nicht eingerichtet.', 'not_configured');
  let c;
  try { c = (await jwtVerify(str(req.body?.credential, 5000), googleKeys, { issuer: ['https://accounts.google.com', 'accounts.google.com'], audience: env.GOOGLE_CLIENT_ID, algorithms: ['RS256'], clockTolerance: 60 })).payload; }
  catch { fail(401, 'Google-Anmeldung konnte nicht geprüft werden. Bitte noch einmal versuchen.'); }
  if (c.email_verified !== true && c.email_verified !== 'true') fail(401, 'Die Google-E-Mail ist nicht bestätigt.');
  const email = str(c.email).trim().toLowerCase(); const sub = str(String(c.sub ?? ''), 80);
  if (!validEmail(email) || !sub || sub.length > 64) fail(401, 'Google-Anmeldung konnte nicht geprüft werden. Bitte noch einmal versuchen.');
  if (!allowed(email)) fail(403, 'Diese Seite ist zurzeit privat.', 'private'); // before anything is written
  const name = (typeof c.name === 'string' && oneLine(c.name).slice(0, 120)) || null;
  const pic = typeof c.picture === 'string' && c.picture.length <= 500 && c.picture.startsWith('https://') ? c.picture : null;
  let id; let u = await one('SELECT id FROM users WHERE google_sub = ?', [sub]);
  if (u) { id = u.id; await q('UPDATE users SET name = COALESCE(name, ?), avatar_url = ?, email_verified = 1 WHERE id = ?', [name, pic, id]); }
  else {
    u = await one('SELECT id, email, google_sub, password_hash, email_verified FROM users WHERE email = ?', [email]);
    if (u && !sameEmail(u, email)) fail(409, 'Mit dieser E-Mail-Adresse lässt sich hier kein Konto anlegen.', 'exists'); // look-alike of another account's address: never linked to it
    if (u && u.google_sub !== null) fail(409, 'Diese E-Mail ist bereits mit einem anderen Google-Konto verknüpft.', 'exists');
    // The second step belongs to the account, whatever the way in. An address match alone must not hang a Google account onto it: whoever
    // reads the mailbox could make one for this address, and the check below would even take the password away.
    if (u && await access.isOn(u.id)) fail(409, 'Dieses Konto hat den zweiten Schritt. Melde dich bitte mit deinem Passwort an.', 'exists');
    if (u) {
      id = u.id;
      // password on an address that was never confirmed could belong to someone else: remove it, end all sessions, keep the workshop
      if (u.password_hash !== null && Number(u.email_verified) !== 1) { await q('UPDATE users SET password_hash = NULL WHERE id = ?', [id]); await q('DELETE FROM sessions WHERE user_id = ?', [id]); ws.hangUpUser(id); await q('DELETE FROM resets WHERE user_id = ?', [id]); }
      await q('UPDATE users SET google_sub = ?, name = COALESCE(name, ?), avatar_url = ?, email_verified = 1 WHERE id = ?', [sub, name, pic, id]);
    } else { id = (await q('INSERT INTO users (email, google_sub, name, avatar_url, email_verified) VALUES (?, ?, ?, ?, 1)', [email, sub, name ?? email.split('@')[0].slice(0, 120), pic])).insertId; }
  }
  await access.signIn(req, res, id); // Google proves who somebody is to Google; a second step chosen here is asked for all the same
  res.json({ ok: true, user: userOut(await userById(id)) });
}));

/**
 * Somebody with an invitation but without an account (or password) goes through a second mail, and the link in it opens in a window that
 * knows nothing of the invitation. `link`: the gate sent the link of the invitation along, so the new link leads back to it; only when
 * it is an open invitation to exactly this address, and it goes to no other mailbox than the one that has it already. `line`: otherwise
 * the mail says what to do next, if an invitation to the address is open. The answer of the page is the same in every case.
 */
async function invited(email, token = '') {
  const open = "FROM invites WHERE email = ? AND BINARY email = ? AND expires_at > NOW()";
  if (PRIVATE.on && /^[a-f0-9]{64}$/.test(token) && await one(`SELECT 1 AS x ${open} AND token_hash = ?`, [email, email, sha256(token)])) return { link: `/einladung/${token}`, line: 'Danach kommst du zu deiner Einladung.\n\n' };
  return { link: '', line: await one(`SELECT 1 AS x ${open} LIMIT 1`, [email, email]) ? 'Du bist in eine Werkstatt eingeladen: Öffne danach noch einmal den Link aus der Einladung.\n\n' : '' };
}
api.post('/auth/reset-request', wrap(async (req, res) => {
  const email = str(req.body?.email).trim().toLowerCase();
  await throttle(req, 'resetreq', 10);
  res.json({ ok: true }); // always the same answer, at once; the mail goes out afterwards
  if (!validEmail(email)) return;
  try {
    if (!mailReady || !allowed(email)) return;
    const u = sameEmail(await one('SELECT id, email FROM users WHERE email = ?', [email]), email); // exactly this address, see sameEmail
    if (!u && !PRIVATE.on) return;
    const token = crypto.randomBytes(32).toString('hex'); const inv = await invited(email, str(req.body?.invite, 200));
    // Private site, a listed address without an account ("Erstes Mal hier?" at the gate): the same link makes the account, with the
    // password its owner chooses behind it (/auth/reset). It waits beside the registrations, with no password of its own.
    if (!u) {
      const before = async () => { await q('DELETE FROM pending WHERE expires_at < NOW()'); await q("INSERT INTO pending (token_hash, email, password_hash, expires_at) VALUES (?, ?, '', DATE_ADD(NOW(), INTERVAL 1 HOUR))", [sha256(token), email]); };
      await mailWithin(email, 'mailerst', { before, subject: '3Druckwerkbank: Dein Zugang', text: `Hallo,\n\ndeine Adresse ist für diese private Werkstatt freigegeben. Über diesen Link wählst du in der nächsten Stunde dein Passwort, dann bist du angemeldet:\n${BASE_URL}/#/konto/reset/${token}${inv.link}\n\n${inv.line}Wenn du das nicht warst, ignoriere diese E-Mail. Ohne den Link entsteht kein Konto.\n` });
      return;
    }
    // earlier links stay good for their hour: a stranger who asks again must not kill the one just being opened
    const before = async () => { await q('DELETE FROM resets WHERE expires_at < NOW()'); await q('INSERT INTO resets (token_hash, user_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR))', [sha256(token), u.id]); };
    await mailWithin(email, 'mailreset', { before, subject: '3Druckwerkbank: Passwort zurücksetzen', text: `Hallo,\n\nüber diesen Link kannst du in der nächsten Stunde ein neues Passwort setzen:\n${BASE_URL}/#/konto/reset/${token}${inv.link}\n\n${inv.line}Wenn du das nicht warst, ignoriere diese E-Mail.\n` });
  } catch (e) { logError('reset-mail', e); }
}));

/** The account a link for a password belongs to. first: there is none yet, the link makes it (only while the site is private and the address still listed). null: dead. */
async function linkOwner(token) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null; const h = sha256(token);
  const r = await one('SELECT u.email FROM resets r JOIN users u ON u.id = r.user_id WHERE r.token_hash = ? AND r.expires_at > NOW()', [h]); if (r) return allowed(r.email) ? { email: r.email, first: false } : null;
  const p = PRIVATE.on ? await one("SELECT p.email FROM pending p LEFT JOIN users u ON u.email = p.email WHERE p.token_hash = ? AND p.password_hash = '' AND p.expires_at > NOW() AND u.id IS NULL", [h]) : null;
  return p && allowed(p.email) ? { email: p.email, first: true } : null;
}
// whose password a link is about, for the form that asks for the new one: a link passed on by somebody else must not look like one's own
api.post('/auth/reset-who', wrap(async (req, res) => {
  await throttle(req, 'reset', 20); const token = str(req.body?.token, 200);
  const who = await linkOwner(token); if (!who) fail(400, 'Der Link ist ungültig oder abgelaufen.');
  res.json({ ok: true, email: who.email });
}));

api.post('/auth/reset', wrap(async (req, res) => {
  await throttle(req, 'reset', 20);
  const token = str(req.body?.token, 200); const pw = str(req.body?.password, 1000);
  const who = await linkOwner(token);
  checkNewPassword(pw, who?.email); // behind the link: the address it belongs to counts as well (a dead link brings none, and the password is still answered first)
  if (who?.first) { // the account is made here: its owner reads this mailbox and is on the list. The link counts once, together with the account or not at all.
    const hash = await hashPw(req, pw, true);
    const id = await inTransaction(pool, async (conn) => {
      const [{ affectedRows }] = await conn.execute("DELETE FROM pending WHERE token_hash = ? AND password_hash = ''", [sha256(token)]);
      if (affectedRows !== 1) return 0;
      const [{ insertId }] = await conn.execute('INSERT INTO users (email, password_hash, name, email_verified) VALUES (?, ?, ?, 1)', [who.email, hash, who.email.split('@')[0].slice(0, 120)]);
      await conn.execute('DELETE FROM pending WHERE email = ?', [who.email]); return insertId;
    }).catch((e) => { if (e?.code !== 'ER_DUP_ENTRY') throw e; return 0; });
    if (!id) fail(400, 'Der Link ist ungültig oder abgelaufen.');
    await access.signIn(req, res, id, { quiet: true, proof: hash });
    return res.json({ ok: true, user: userOut(await userById(id)) });
  }
  const r = /^[a-f0-9]{64}$/.test(token) ? await one('SELECT user_id FROM resets WHERE token_hash = ? AND expires_at > NOW()', [sha256(token)]) : null;
  const email = r ? (await one('SELECT email FROM users WHERE id = ?', [r.user_id]))?.email : null; // read before anything is changed: the mail below must not wait for the database again
  if (!r || !email || (PRIVATE.on && !allowed(email))) fail(400, 'Der Link ist ungültig oder abgelaufen.');
  // Together or not at all, and the account's row first: a sign-in with the old password that is under way waits for this transaction and
  // then finds another hash (setSession, signIn). The link counts once, also when it comes twice at the same moment.
  const hash = await hashPw(req, pw, true); // (true: a living link counts like a known browser, nobody can guess one)
  await inTransaction(pool, async (conn) => {
    await conn.execute('UPDATE users SET password_hash = ?, email_verified = 1 WHERE id = ?', [hash, r.user_id]);
    const [{ affectedRows: used }] = await conn.execute('DELETE FROM resets WHERE token_hash = ?', [sha256(token)]);
    if (used !== 1) fail(400, 'Der Link ist ungültig oder abgelaufen.'); // (takes the new password back as well)
    for (const table of ['resets', 'sessions', 'second_tickets']) await conn.execute(`DELETE FROM ${table} WHERE user_id = ?`, [r.user_id]);
  });
  // The password is changed from here on, whatever fails below: the mail about it goes first and waits for nothing (a short fault of the
  // database after the commit left the owner without a word, and the second try said "Link abgelaufen").
  ws.hangUpUser(r.user_id); notice(req, email, 'password');
  await access.codesAgain(r.user_id).catch((e) => logError('codes-again', e, req)); // an extra: without it the wrong codes of the day stay counted
  const user = await userById(r.user_id);
  await access.signIn(req, res, r.user_id, { quiet: true, proof: hash }); // the mailbox stands for the password only: a second step stays on and is asked for now
  res.json({ ok: true, user: userOut(user) });
}));

const gone = []; // called with the id when a workshop is deleted
const ws = mountWorkshops(api, { blockLegacyImport: onStaging, q, one, pool, requireUser, fail, wrap, sha256, cookieOf, str, validEmail, throttle, reauth, notice, mayInvite: (...of) => inTurn(() => mayInvite(...of)), inviteBack, allowed, sendMail, mailReady: () => mailReady, BASE_URL, bigBody, oneMoreBody, writeLimit, gone, logError });
const access = mountAccess(api, { q, one, pool, wrap, fail, ApiError, str, sha256, throttle, guess, count, keyOf, tooMany, freeIn, requireUser, reauth, setSession, knownDevice, markDevice, cookieOf, userOut, userById, allowed, hangUpSession: ws.hangUpSession, shared: ws.sharedCount, endedSince, notice, logError, env });
const files = mountFiles(api, { stagingFiles: staging?.files, q, one, requireUser, fail, wrap, env, here: path.dirname(fileURLToPath(import.meta.url)), access: ws.access, writeLimit, oneMoreBody, logError });
const bambu = mountBambu(api, { q, one, fail, wrap, str, validEmail, throttle, hit, keyOf, access: ws.access, tell: ws.tell, env, logError });
mountBackup(api, { q, one, pool, fail, wrap, access: ws.access, count, keyOf, tooMany, freeIn, writeLimit, files, sha256, cookieOf, notice, logError });
gone.push(files.removeWorkshop, bambu.stop);

/**
 * "Is it really you?" before something grave: the password again (wrong ones counted per account, whatever connection they come from);
 * an account without one (made with Google alone) needs a session younger than ten minutes instead, so signing in again is the proof.
 */
async function reauth(req, u, then) {
  const row = await one('SELECT password_hash FROM users WHERE id = ?', [u.id]); if (!row) fail(401, 'Nicht angemeldet.', 'auth');
  if (row.password_hash) {
    const pw = str(req.body?.password, 1000);
    if (!(await guess(keyOf('accdelfail', u.id), 10, () => checkPw(req, pw, row.password_hash, true)))) fail(403, 'Das Passwort stimmt nicht.', 'credentials');
  } else if (!(await one('SELECT 1 AS x FROM sessions WHERE token_hash = ? AND created_at > (NOW() - INTERVAL 10 MINUTE)', [sha256(cookieOf(req))]))) {
    fail(403, `Dieses Konto hat kein Passwort. Melde dich bitte ab und wieder an. ${then}`, 'fresh');
  }
}
/**
 * Deletes the account for good. A session alone is not enough: the password is asked for again; an account without one (made with
 * Google alone) needs a session younger than ten minutes instead, so signing in again is the proof. Refused while the account owns
 * a workshop that other members work in: they would lose it without a word. Otherwise everything of the account goes: its other
 * sessions, its memberships and personal settings in the workshops of others, its own workshops with entries, files and printer
 * link (the removal code of a workshop), open invitations and registrations for its address, then the account itself.
 */
api.post('/auth/delete', wrap(async (req, res) => {
  const u = await requireUser(req);
  await throttle(req, 'accdel', 10);
  const row = await one('SELECT email FROM users WHERE id = ?', [u.id]);
  if (!row) fail(401, 'Nicht angemeldet.', 'auth');
  await reauth(req, u, 'Danach kannst du es zehn Minuten lang löschen.');
  const shared = await ws.sharedOwned(u.id);
  if (shared.length) fail(409, `Dir gehört noch eine Werkstatt mit anderen Mitgliedern: „${shared[0]}“${shared.length > 1 ? ` und ${shared.length - 1} weitere` : ''}. Entferne zuerst die Mitglieder oder lösche die Werkstatt.`, 'owner');
  await q('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [u.id, sha256(cookieOf(req))]); // the other devices first; this session goes with the account, so a failure below can be tried again
  ws.hangUpUser(u.id); // their live channels now: a step below that fails must not leave them open (this device's own comes back by itself, its session still holds)
  await ws.removeAccount(u.id);
  // exactly this address (the column compares without accents, see sameEmail)
  await q('DELETE FROM invites WHERE email = ? AND BINARY email = ?', [row.email, row.email]);
  await q('DELETE FROM pending WHERE email = ? AND BINARY email = ?', [row.email, row.email]);
  for (const a of PRIVATE.accounts) if (a.email === row.email.toLowerCase()) await q('INSERT IGNORE INTO dropped (hash) VALUES (?)', [listedHash(a)]); // an account of privat.json: not made again at the next start
  await q('DELETE FROM users WHERE id = ?', [u.id]); // sessions, password links and the old single-document state go with the row
  ws.hangUpUser(u.id); forgetCache(res); notice(req, String(row.email), 'deleted');
  res.clearCookie(cookieName(req), cookieOpts(req)); setMarks(req, res, env.APP_SECRET ? marksOf(req).filter((x) => !isMark(row.email, x)) : []); // the marks of other accounts in this browser stay
  res.json({ ok: true, private: PRIVATE.on });
}));
api.use((_req, _res, next) => next(new ApiError(404, 'Unbekannte Aktion.')));
// errors always as a short JSON answer; details only in the server log (logError: time, route pattern, status, duration, code)
api.use((err, req, res, _next) => {
  if (err instanceof ApiError) {
    if (err.status >= 500 && err.cause) logError('api', err.cause, req, err.status);
    if (err.kind === 'db') { dbDoubt(); res.set('Retry-After', RETRY_S); }
    if (err.retry > 0) res.set('Retry-After', String(Math.ceil(err.retry))); // a full limit says when it has room again (see tooMany)
    // `entry`: the entry of a change that was refused (see ops in workshops.js), so the app can name it and send the rest
    return res.status(err.status).json({ ok: false, error: err.message, kind: err.kind, ...(err.entry ? { coll: err.entry.coll, id: err.entry.id } : {}), ...(err.extra ?? {}) });
  }
  if (err?.type === 'entity.too.large') return res.status(413).json({ ok: false, error: req.path.endsWith('/files') ? 'Die Datei ist zu groß (über 25 MB).' : req.path.endsWith('/ops') ? 'Die Änderung ist zu groß (über 12 MB). Bitte große Fotos verkleinern.' : 'Die Anfrage ist zu groß.', kind: 'error' });
  if (err?.type === 'encoding.unsupported') return res.status(415).json({ ok: false, error: 'Gepackte Anfragen nimmt der Server nicht an.', kind: 'error' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ ok: false, error: 'Ungültige Anfrage.', kind: 'error' });
  // broken off by the sender, packed wrongly, a name that cannot be read: the request's own fault. Not logged, or anybody fills the log.
  if (err?.status >= 400 && err.status < 500) return res.headersSent ? res.destroy() : res.status(err.status).json({ ok: false, error: 'Ungültige Anfrage.', kind: 'error' });
  const db = dbDown(err);
  logError('api', err, req, db ? 503 : 500); // no message text: it can contain data
  if (res.headersSent) return res.destroy(); // an answer already on its way (live channel, file): nothing more can be said
  if (db) { dbDoubt(); res.set('Retry-After', RETRY_S); }
  res.status(db ? 503 : 500).json({ ok: false, error: db ? DB_AWAY : 'Interner Fehler. Bitte später noch einmal versuchen.', kind: db ? 'db' : 'server' });
});
app.use('/api', api);

// ---- the built React app ----
const pub = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
// ---- private mode: without a session of a listed address there is only the sign-in page ----
// The page, its stylesheet and script, the guard worker and the few public files it may load live in tor.js.
// linkAlive: the account a link for a password belongs to, null when it is dead (whoever opens a link that was passed on sees whose account it is); the page asks before anybody types a new password into it (same limit as the reset itself).
const GATE = !PRIVATE.on ? null : makeGate({ pub, retry: RETRY_S, linkAlive: async (req, token) => { await throttle(req, 'reset', 20); return linkOwner(token); } });
/** 503 with a page that comes back by itself, or one line where no page was asked for. */
function comeBack(req, res, page, line) {
  res.status(503).set({ 'Cache-Control': 'no-store', 'Retry-After': RETRY_S, 'X-Robots-Tag': 'noindex, nofollow' });
  if (req.method !== 'GET' || /\.[a-z0-9]{1,12}$/i.test(req.path)) return res.type('text/plain').send(line);
  return res.type('text/html').send(page);
}
if (PRIVATE.on) app.use((req, res, next) => {
  if (req.path === '/api' || req.path.startsWith('/api/')) return next();
  if (GATE.open(req, res)) return; // stylesheet, script, sky, island, fonts of the sign-in page: the same for everybody, no session is looked up
  // a page asked for with a cookie whose session is over (ended on another device, run out): this browser was signed in once, so its cache goes too
  const gate = () => { if (cookieOf(req) && req.accepts('html') && !/\.[a-z0-9]+$/i.test(req.path) && (req.method === 'GET')) { forgetCache(res); res.clearCookie(cookieName(req), cookieOpts(req)); } GATE.answer(req, res, next); };
  // No configuration (config.php unreadable for a moment after a deploy): nobody is looked up, so nobody was signed out. With a cookie
  // the calm page for every path, /sw.js included: the sign-in page took the cookie here, and its guard worker the stored app.
  if (!configured) return cookieOf(req) ? comeBack(req, res, GATE.closed, 'Der Server ist nicht eingerichtet. Sag bitte dem Betreiber der Seite Bescheid.') : gate();
  // The tables are being brought up to this program (a deploy; usually a blink, longer while something holds a table): nobody can be
  // told apart yet. Without a cookie it is the sign-in page all the same, with one a calm page that asks again by itself.
  if (!tables) return cookieOf(req) ? comeBack(req, res, startsLong() ? GATE.stuck : GATE.building, starting()) : gate();
  // The session cannot be looked up (database away for a moment): 503 for every path, /sw.js included. The sign-in page and the
  // guard worker here told the installed app "signed out": it emptied its stores and reloaded into the sign-in page. With 5xx the
  // browser keeps the worker it has, and that worker shows its stored start page.
  const away = (e) => {
    if (e?.list) return comeBack(req, res, GATE.closed, e.message); // the list of the private site cannot be read (see LIST_AWAY): the same, but no short fault and nothing for the log of every request
    logError('gate', e?.cause ?? e, req, 503); dbDoubt(); comeBack(req, res, GATE.away, 'Kurze Störung. Bitte gleich noch einmal versuchen.');
  };
  currentUser(req).then((u) => (u ? next() : gate())).catch(away);
});
// private mode: 'private' keeps the files out of the CDN's store, so nobody gets them from there without a session
const LONG = PRIVATE.on ? 'private, max-age=31536000, immutable' : 'public, max-age=31536000, immutable';
const SHORT = PRIVATE.on ? 'private, no-cache' : 'no-cache'; // icons, .png/.jpg, films, manifest, sw.js
// sw.js is the one script without a hash in its name: never cache it for long, or the CDN keeps handing out an old service worker (the manifest and icons fall under 'no-cache' anyway).
// .avif: express 4 does not know the type and would send application/octet-stream (the service worker only stores pictures with an image type)
const cacheFor = (file) => (/\.(js|css|avif|webp|woff2?)$/.test(file) && path.basename(file) !== 'sw.js' ? LONG : SHORT);
// Text files of the build go out packed where the browser takes it (see "text goes out packed"); everything else, and every case
// sendPacked leaves alone, falls through to express.static. Behind the gate above, like the files themselves.
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  let rel = ''; try { rel = decodeURIComponent(req.path); } catch { /* an address that cannot be decoded: express.static answers it */ }
  if (!PACK_EXT.test(rel) || rel.includes('\0') || /(?:^|[\\/])\./.test(rel)) return next(); // no step up and no dotfile, as in express.static
  const file = path.join(pub, rel); if (!file.startsWith(pub + path.sep)) return next();
  sendPacked(req, res, file, cacheFor(file)).then((sent) => { if (!sent) next(); }, () => { if (res.headersSent) return res.destroy(); res.removeHeader('Content-Encoding'); next(); });
});
/**
 * Pictures keep their names when their content changes; the address carries the version (`?v=`, ASSET_VERSION, which the build also
 * writes into sw.js). A window still open from before a deploy asks with its old version and gets the new picture: right to show, but
 * never to keep, or that wrong pair stays in the browser for a year, also after a way back to the older build.
 */
const IMG_V = (() => { try { return /const IMG_VERSION = '([\w.-]{1,40})'/.exec(fs.readFileSync(path.join(pub, 'sw.js'), 'utf8'))?.[1] ?? null; } catch { return null; } })();
const foreignPicture = (req) => IMG_V !== null && req.path.startsWith('/img/') && req.query.v !== undefined && req.query.v !== IMG_V;
app.use(express.static(pub, { index: false, setHeaders: (res, file) => { res.set('Cache-Control', foreignPicture(res.req) ? 'no-store' : cacheFor(file)); if (PACK_EXT.test(file)) res.vary('Accept-Encoding'); /* the plain answer of a file that also goes out packed */ if (file.endsWith('.avif')) res.type('image/avif'); } }));
// a missing file is a 404, not the start page: a script or picture that is gone must never be answered with HTML (second guard for the service worker and for pages loaded during a deploy)
app.get(/^\/(assets|img|icons)\//, (_req, res) => res.status(404).set('Cache-Control', 'no-store').type('text/plain').send('Nicht gefunden'));
app.get('*', (req, res, next) => {
  const index = path.join(pub, 'index.html'); if (!fs.existsSync(index)) return res.status(404).type('text/plain').send('3Druckwerkbank-Server läuft; die Oberfläche ist noch nicht ausgeliefert.');
  const cache = PRIVATE.on ? 'private, no-store' : 'no-cache'; res.vary('Accept-Encoding');
  sendPacked(req, res, index, cache).then((sent) => { if (!sent) res.set('Cache-Control', cache).sendFile(index); }, (e) => { res.removeHeader('Content-Encoding'); next(e); });
});
// errors outside /api (an address that cannot be decoded such as /%ff, a file that cannot be read): a short text. Without this Express
// answers with its own page, and unless NODE_ENV is "production" that page carries the stack trace with the paths on the server.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const s = Number(err?.status ?? err?.statusCode); const status = s >= 400 && s < 600 ? s : 500;
  if (status >= 500) logError('page', err, req, status);
  res.status(status).set('Cache-Control', 'no-store').type('text/plain').send(status < 500 ? 'Ungültige Anfrage.' : 'Fehler auf dem Server.');
});

const server = http.createServer(app);
/** The mark of a listed account that its owner deleted: address and first password together, so a new password in privat.json makes it anew. */
const listedHash = (a) => sha256(`${a.email}:${a.hash}`);
async function ensurePrivateAccounts() {
  for (const a of PRIVATE.accounts) {
    if (!validEmail(a.email) || await one('SELECT id FROM users WHERE email = ?', [a.email]) || await one('SELECT 1 AS x FROM dropped WHERE hash = ?', [listedHash(a)])) continue;
    await q('INSERT INTO users (email, password_hash, name, email_verified) VALUES (?, ?, ?, 1)', [a.email, a.hash, a.email.split('@')[0].slice(0, 120)]);
  }
}
// longer than the proxy in front keeps a connection (Node's default is 5 s: a connection the proxy is about to use again may be cut); the limit for the head must stay above it
server.keepAliveTimeout = 65_000; server.headersTimeout = 66_000;

/**
 * The start chain: tables, private accounts, the clean-up of files, the printer links. Each step runs once; a step that fails
 * (the database is not up yet) is tried again after 2 s, 4 s, 8 s … at most 60 s, until all of them are through. Without this a
 * start during an outage left the server looking healthy with no printers, no clean-up and, on an empty database, no tables.
 */
let closing = false;
/** Which table (and column) a statement of `migrate` is about, for the log: "users.email". Only names that stand in our own statements. */
const stepName = (sql) => { const s = sql.replace(/\s+/g, ' '); const m = /^ ?(?:CREATE TABLE IF NOT EXISTS|ALTER TABLE|UPDATE|INSERT INTO|DELETE FROM|SELECT .*? FROM) (\w+(?:\.\w+)?)/i.exec(s); const c = /\b(?:MODIFY|ADD COLUMN IF NOT EXISTS) (\w+)/i.exec(s); return m ? `${m[1]}${c ? `.${c[1]}` : ''}` : 'tables'; };
const named = (sql, params) => q(sql, params).catch((e) => { throw Object.assign(e, { step: stepName(sql) }); });
/**
 * Every limit and every expiry counts with the clock of the database (NOW() in DATETIME columns). A database that does not count in
 * UTC jumps an hour when summer time changes: in spring the wrong tries of the last quarter of an hour are forgotten at once, in
 * autumn "signed in a moment ago" lasts an hour longer. Asked once, after the first step of the start that went through: one line
 * in the log when it is so. It only reads; nothing is changed, and the start neither waits for it nor stops. (A zone that stands at
 * UTC in winter and not in summer shows only in summer.)
 */
const dbClockNote = (minutes, zone = '') => (Number.isFinite(minutes) && minutes !== 0 ? `note datenbank: rechnet nicht in UTC (Abstand ${minutes} Minuten${zone ? `, Zone ${zone}` : ''}). Fristen und Sperren können zur Zeitumstellung um eine Stunde verrutschen.` : '');
let clockAsked = false;
function askDbClock() {
  if (clockAsked) return; clockAsked = true;
  one("SELECT TIMESTAMPDIFF(MINUTE, UTC_TIMESTAMP(), NOW()) AS m, CONCAT(@@session.time_zone, '/', @@system_time_zone) AS z").then((r) => {
    const line = dbClockNote(r?.m === null || r?.m === undefined ? NaN : Number(r.m), String(r?.z ?? '').replace(/[^\w+:/-]/g, '').slice(0, 40));
    if (line) console.error(`${new Date().toISOString()} ${line}`);
  }).catch(() => {});
}
async function startUp() {
  const steps = startupSteps(onStaging, { migrate: () => migrate(named), checkSchema: schemaCheck(migrate, q), mayMigrate: werkbankSchema === 'anlegen', ensurePrivateAccounts, files, ws, bambu });
  let i = 0; let wait = 2000;
  while (i < steps.length && !closing) {
    try { await steps[i][1](); i += 1; wait = 2000; tables = true; askDbClock(); }
    catch (e) {
      logError(`start-${steps[i][0]}${e?.step ? ` ${e.step}` : ''}`, e); // the table it waits for, so whoever reads it knows whether to wait
      await new Promise((r) => { setTimeout(r, wait).unref(); }); wait = Math.min(wait * 2, 60_000);
    }
  }
  started = i === steps.length;
}
if (configured) void startUp();
/**
 * Packs the text files of the build once after the start, one after the other and off the main thread (about 2 s of one core for
 * the whole build), so the first visitor after a deploy does not wait for the largest script. A file that is asked for before its
 * turn is packed then; a failure here only means that it is packed at its first request.
 */
async function warmPacks() {
  let list = []; try { list = await fs.promises.readdir(pub, { recursive: true }); } catch { return; } // no build here yet
  for (const rel of list) { if (closing) return; if (PACK_EXT.test(rel) && !/(?:^|[\\/])\./.test(rel)) await packedFile(path.join(pub, rel), 'br').catch(() => null); }
}
void warmPacks();

/** SIGTERM (a deploy, a restart) and SIGINT: take no new requests, end the live channels and the printer connections, let running requests finish, close the pool; after 5 s at the latest the process ends anyway. */
function shutDown(signal) {
  if (closing) return; closing = true;
  console.log(`${new Date().toISOString()} stop ${signal}`);
  setTimeout(() => process.exit(0), 5000).unref();
  server.close(() => { Promise.resolve(pool?.end()).catch(() => {}).then(() => process.exit(0)); });
  try { ws.closeAll(); bambu.stopAll(); } catch { /* on the way out */ }
  server.closeIdleConnections();
}
process.on('SIGTERM', () => shutDown('SIGTERM')); process.on('SIGINT', () => shutDown('SIGINT'));
// a fault nobody caught: the code into the log, then out (the host starts the process again); never carry on in an unknown state
process.on('uncaughtException', (e) => { logError('uncaught', e); process.exit(1); });
process.on('unhandledRejection', (e) => { logError('unhandled-rejection', e); process.exit(1); });

server.listen(Number(env.PORT) || 3000, () => console.log(`${new Date().toISOString()} 3druckwerkbank server on ${Number(env.PORT) || 3000}, configured=${configured}, private=${PRIVATE.on}${PRIVATE.lost ? ' (privat.json fehlt, config.php sagt privat: niemand kommt hinein)' : ''}, stand=${STAND ?? '-'}${PRIVATE.on ? `, freigegeben=${PRIVATE.emails.size}` : ''}`));
