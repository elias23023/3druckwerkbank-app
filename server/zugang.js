/**
 * What the owner of an account can see and do about the way in: the devices that are signed in (and ending one of them), and the
 * second step at the sign-in: a code from an authenticator app (TOTP, RFC 6238), opt-in per account.
 *
 * Rules of this file:
 *  - `signIn` is the ONLY way from "the first proof was right" (password, reset link, Google) to a session. With the second step on
 *    it makes no session; it answers "Code nötig" with a ticket: five minutes, one account, one use, good for nothing else.
 *  - Nothing says that an account has the second step before the first proof was right.
 *  - A code counts once (the last used time step is kept), and one step of drift each way.
 *  - Wrong codes are counted per account, and apart for a browser that has passed the second step before (`second_known`). Having signed
 *    in with the password alone is not enough for that: such marks can be collected before the second step goes on. Recovery codes are
 *    counted apart from both, per browser that is known at all and without a limit for the day (twelve digits need none). So whoever
 *    knows the password can use up neither the tries of the owner's browser nor the recovery codes on it. On a browser that is new,
 *    app codes can be used up for a day; a recovery code works there after a quarter of an hour at most.
 *  - Between "the password was right" and the session a new password may have been set: `proof` carries the hash that was compared.
 *  - A new password by mail does not switch it off. The operator can (one SQL line, docs/Login-Einrichtung.md).
 *  - The key lies encrypted with app_secret, the recovery codes only as keyed hashes. Of a device only a short name from a fixed list
 *    is kept: no user agent, no address.
 */
import crypto from 'node:crypto';
import { inTransaction } from './tx.js';

// ---- the name of a device ----
/**
 * "Chrome auf Windows", "Safari auf dem iPhone": a name out of the two lists below, never a piece of what the browser sent. The order
 * matters: Edge, Opera and Samsung's browser also call themselves Chrome, and nearly everything calls itself Safari. (An iPad that
 * asks for desktop pages says it is a Mac; that cannot be told apart.)
 */
export const NO_LABEL = 'Unbekanntes Gerät';
const BROWSERS = [[/\bEdg(?:e|A|iOS)?\//, 'Edge'], [/\b(?:OPR|OPT|Opera)\//, 'Opera'], [/\bSamsungBrowser\//, 'Samsung Internet'], [/\b(?:Firefox|FxiOS)\//, 'Firefox'], [/\b(?:Chrome|CriOS|Chromium)\//, 'Chrome'], [/\bVersion\/[\d.]+.*\bSafari\//, 'Safari']];
const SYSTEMS = [[/\biPhone\b/, 'dem iPhone'], [/\biPad\b/, 'dem iPad'], [/\bAndroid\b/, 'Android'], [/\bWindows\b/, 'Windows'], [/\bCrOS\b/, 'dem Chromebook'], [/\bMac(?:intosh| OS X)\b/, 'dem Mac'], [/\bLinux\b/, 'Linux']];
export function deviceLabel(ua) {
  const s = typeof ua === 'string' ? ua.slice(0, 400) : '';
  const b = BROWSERS.find(([re]) => re.test(s))?.[1]; const o = SYSTEMS.find(([re]) => re.test(s))?.[1];
  return b && o ? `${b} auf ${o}` : b ?? (o ? `Browser auf ${o}` : NO_LABEL);
}

// ---- codes (RFC 4226, RFC 6238; SHA-1, six digits, 30 seconds: what every authenticator app takes without asking) ----
export const STEP_S = 30;
export const stepAt = (ms) => Math.floor(ms / 1000 / STEP_S);
export function codeAt(key, step, digits = 6) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const mac = crypto.createHmac('sha1', key).update(msg).digest(); const at = mac[19] & 15;
  return String((mac.readUInt32BE(at) & 0x7fffffff) % 10 ** digits).padStart(digits, '0');
}
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** The time step a code belongs to (now, one before, one after), or null. */
export const stepOf = (key, code, ms) => { const now = stepAt(ms); let hit = null; for (const s of [now - 1, now, now + 1]) if (same(codeAt(key, s), code) && hit === null) hit = s; return hit; };
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(buf) { let bits = 0, n = 0, out = ''; for (const b of buf) { n = (n << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; out += B32[(n >>> bits) & 31]; } n &= (1 << bits) - 1; } return bits ? out + B32[(n << (5 - bits)) & 31] : out; }
export const otpauth = (email, secret, site = '3Druckwerkbank') => `otpauth://totp/${encodeURIComponent(site)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(site)}`;
/** Digits only, so the one field with the number keyboard takes both: 6 from the app, 12 of a recovery code (written as 1234 5678 9012). */
export const readCode = (v) => { const d = typeof v === 'string' ? v.slice(0, 40).replace(/[\s-]/g, '') : ''; return /^\d{6}$/.test(d) ? { kind: 'app', code: d } : /^\d{12}$/.test(d) ? { kind: 'recovery', code: d } : null; };
export const RECOVERY_CODES = 8;
const newRecoveryCode = () => String(crypto.randomInt(0, 1e12)).padStart(12, '0');
const inFours = (s) => s.replace(/(.{4})(?=.)/g, '$1 ');

/** AES-256-GCM with a key made from app_secret for this purpose only; the account is part of the seal, so a sealed key copied to another account does not open. */
export function makeSeal(appSecret) {
  const key = crypto.createHash('sha256').update(`zweiter-schritt:${appSecret}`).digest(); const who = (uid) => Buffer.from(`konto:${Number(uid)}`);
  return {
    seal(uid, buf) { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key, iv); c.setAAD(who(uid)); const body = Buffer.concat([c.update(buf), c.final()]); return [iv, c.getAuthTag(), body].map((b) => b.toString('base64')).join('.'); },
    open(uid, sealed) { const [iv, tag, body] = String(sealed).split('.').map((s) => Buffer.from(s, 'base64')); const c = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 }); c.setAAD(who(uid)); c.setAuthTag(tag); return Buffer.concat([c.update(body), c.final()]); },
    // keyed: twelve digits alone could be tried out against a stolen table
    hash: (uid, code) => crypto.createHmac('sha256', key).update(`code:${Number(uid)}:${code}`).digest('hex'),
  };
}

const TICKET_MIN = 5; const SETUP_MIN = 15; const DAY_MAX = 30; const NOTE_AT = 5;

/** Repeatable. The two columns are added only when they are missing; the change waits at most 5 s for the table (nobody else is held up behind it) and is tried again by the start chain. */
export async function migrateAccess(q) {
  const have = new Set((await q("SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sessions'")).map((r) => String(r.c)));
  const add = [['label', 'VARCHAR(60) NULL'], ['seen_at', 'DATETIME NULL']].filter(([c]) => !have.has(c)).map(([c, type]) => `ADD COLUMN IF NOT EXISTS ${c} ${type}`);
  if (add.length) await q(`ALTER TABLE sessions WAIT 5 ${add.join(', ')}`);
  await q(`CREATE TABLE IF NOT EXISTS second_step (user_id INT UNSIGNED PRIMARY KEY, key_enc VARCHAR(255) NOT NULL, made_at DATETIME NOT NULL, on_at DATETIME NULL, last_step BIGINT NOT NULL DEFAULT 0, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=ascii`);
  // both hang on second_step: taking that one row away (the operator's way back in) takes everything along
  await q(`CREATE TABLE IF NOT EXISTS second_codes (user_id INT UNSIGNED NOT NULL, code_hash CHAR(64) NOT NULL, used_at DATETIME NULL, PRIMARY KEY (user_id, code_hash), FOREIGN KEY (user_id) REFERENCES second_step(user_id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=ascii`);
  await q(`CREATE TABLE IF NOT EXISTS second_tickets (ticket_hash CHAR(64) PRIMARY KEY, user_id INT UNSIGNED NOT NULL, expires_at DATETIME NOT NULL, INDEX (expires_at), FOREIGN KEY (user_id) REFERENCES second_step(user_id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=ascii`);
  // browsers that have passed the second step: a hash of the number in their mark (cookie `wb_geraet`, index.js)
  await q(`CREATE TABLE IF NOT EXISTS second_known (user_id INT UNSIGNED NOT NULL, mark_hash CHAR(64) NOT NULL, at DATETIME NOT NULL, PRIMARY KEY (user_id, mark_hash), FOREIGN KEY (user_id) REFERENCES second_step(user_id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=ascii`);
}

export function mountAccess(api, d) {
  const { q, one, pool, wrap, fail, str, sha256, throttle, guess, count, keyOf, tooMany, freeIn, requireUser, reauth, setSession, knownDevice, markDevice, cookieOf, userOut, userById, allowed, hangUpSession, notice, logError, env } = d;
  const box = env.APP_SECRET ? makeSeal(String(env.APP_SECRET)) : null;
  const label = (req) => deviceLabel(req.headers['user-agent']);

  // ---- devices ----
  /** The browser gets a short id made from the token's hash: it names a session to its own account and opens nothing. */
  const sid = (tokenHash) => sha256(`sitzung:${tokenHash}`).slice(0, 16);
  const iso = (unix) => new Date(Number(unix) * 1000).toISOString();
  const secondOf = async (uid) => {
    const r = await one('SELECT UNIX_TIMESTAMP(on_at) AS since FROM second_step WHERE user_id = ? AND on_at IS NOT NULL', [uid]);
    return { available: !!box, on: !!r, since: r ? iso(r.since) : null, codesLeft: r ? Number((await one('SELECT COUNT(*) AS n FROM second_codes WHERE user_id = ? AND used_at IS NULL', [uid])).n) : 0 };
  };
  api.get('/auth/access', wrap(async (req, res) => {
    const u = await requireUser(req); const me = sha256(cookieOf(req));
    // a session from before the column: its expiry was moved once a day, which says when it was last used
    const rows = await q('SELECT token_hash, label, UNIX_TIMESTAMP(created_at) AS since, UNIX_TIMESTAMP(COALESCE(seen_at, DATE_SUB(expires_at, INTERVAL 30 DAY))) AS seen FROM sessions WHERE user_id = ? AND expires_at > NOW() ORDER BY seen DESC, since DESC LIMIT 100', [u.id]);
    const devices = rows.map((r) => ({ id: sid(r.token_hash), name: r.label || NO_LABEL, since: iso(r.since), seen: iso(r.seen), here: r.token_hash === me }));
    if (!devices.some((x) => x.here)) { const r = await one('SELECT token_hash, label, UNIX_TIMESTAMP(created_at) AS since FROM sessions WHERE token_hash = ? AND user_id = ?', [me, u.id]); if (r) devices.push({ id: sid(me), name: r.label || NO_LABEL, since: iso(r.since), seen: new Date().toISOString(), here: true }); }
    devices.sort((a, b) => Number(b.here) - Number(a.here));
    // ending sessions does not take anybody out of a workshop: how many others are in the own ones, and how many invitations are open
    res.json({ ok: true, devices, second: await secondOf(u.id), shared: await d.shared(u.id) });
  }));
  /** Ends one session of the account. Only its own are looked through, so the id of somebody else's answers like one that is over. */
  api.post('/auth/access/end', wrap(async (req, res) => {
    const u = await requireUser(req); await throttle(req, 'accend', 60);
    const id = str(req.body?.id, 40); const me = sha256(cookieOf(req));
    const hash = (await q('SELECT token_hash FROM sessions WHERE user_id = ?', [u.id])).map((r) => r.token_hash).find((h) => sid(h) === id);
    if (!hash) fail(404, 'Dieses Gerät ist nicht mehr angemeldet.', 'gone');
    if (hash === me) fail(400, 'Das ist dieses Gerät. Nimm dafür „Abmelden“.', 'here');
    await q('DELETE FROM sessions WHERE token_hash = ? AND user_id = ?', [hash, u.id]); hangUpSession(hash);
    res.json({ ok: true });
  }));

  // ---- the second step ----
  const isOn = async (uid) => !!(await one('SELECT 1 AS x FROM second_step WHERE user_id = ? AND on_at IS NOT NULL', [uid]));
  const dropTickets = (uid) => q('DELETE FROM second_tickets WHERE user_id = ?', [uid]);
  /**
   * A new password was set through the mailbox: the wrong codes of the day are forgotten. They come from somebody who knew the old
   * password, and the mail about them tells the owner to set a new one: he did, and stood outside for a day. Once a day, or whoever
   * reads the mailbox could try codes without end.
   */
  const codesAgain = async (uid) => {
    const mark = keyOf('codefrei', uid); if (!(await isOn(uid)) || await count(mark, 'INTERVAL 1 DAY')) return;
    await q('INSERT INTO attempts (ip, at) VALUES (?, NOW())', [mark]); await q('DELETE FROM attempts WHERE ip = ?', [keyOf('code', uid)]);
  };
  const needSecret = () => { if (!box) fail(503, 'Der zweite Schritt ist auf diesem Server nicht eingerichtet.', 'not_configured'); };
  const openKey = (uid, sealed, req) => { try { return box.open(uid, sealed); } catch (e) { logError('second-key', e, req, 500); return fail(500, 'Der zweite Schritt lässt sich gerade nicht prüfen. Bitte wende dich an den Betreiber.', 'server'); } };

  const wrongNow = () => fail(401, 'E-Mail oder Passwort stimmen nicht.', 'credentials'); // right a moment ago: a new password was set meanwhile

  /** The first proof was right: a session, or (second step on) the ticket for the code. `quiet` and `proof`: see setSession. */
  async function signIn(req, res, uid, { quiet = false, proof } = {}) {
    if (!(await isOn(uid))) return (await setSession(req, res, uid, { quiet, proof })) ?? wrongNow();
    needSecret();
    const ticket = crypto.randomBytes(32).toString('hex');
    await q('DELETE FROM second_tickets WHERE expires_at < NOW()');
    await q('DELETE FROM second_step WHERE on_at IS NULL AND made_at < NOW() - INTERVAL 1 DAY'); // a set-up nobody finished leaves no key behind
    const made = await q(`INSERT INTO second_tickets (ticket_hash, user_id, expires_at) SELECT ?, id, DATE_ADD(NOW(), INTERVAL ${TICKET_MIN} MINUTE) FROM users WHERE id = ?${proof === undefined ? '' : ' AND password_hash <=> ?'} LOCK IN SHARE MODE`, [sha256(ticket), uid, ...(proof === undefined ? [] : [proof])]);
    if (made.affectedRows !== 1) wrongNow();
    if (d.endedSince(req, uid)) { await dropTickets(uid); fail(409, 'Gerade wurden alle Geräte abgemeldet. Bitte melde dich noch einmal an.', 'ended'); } // see `ended` in index.js
    // an error on purpose, not an answer with ok: a page that does not know the second step must never take this for "signed in"
    throw Object.assign(new d.ApiError(401, 'Code nötig.', 'second'), { extra: { ticket, minutes: TICKET_MIN } });
  }

  const hasPassed = async (uid, mark) => !!(await one('SELECT 1 AS x FROM second_known WHERE user_id = ? AND mark_hash = ?', [uid, sha256(mark)]));
  const passedNow = async (uid, mark) => {
    if (!mark) return;
    await q('DELETE FROM second_known WHERE user_id = ? AND at < NOW() - INTERVAL 366 DAY', [uid]); // the mark itself lives a year
    await q('INSERT IGNORE INTO second_known (user_id, mark_hash, at) VALUES (?, ?, NOW()) ON DUPLICATE KEY UPDATE at = NOW()', [uid, sha256(mark)]); // IGNORE: switched off in this very moment is no error
  };

  /**
   * Uses up one code of the account. Answers the kind, or throws. Which of the two reasons it was (wrong, used before) is not said.
   * The UPDATE is what counts it: two requests with the same code at the same moment, and one of them finds nothing left to update.
   */
  async function useCode(req, uid, email, text) {
    const c = readCode(text); if (!c) fail(400, 'Der Code hat 6 Ziffern, ein Wiederherstellungscode 12.', 'code_form');
    const app = c.kind === 'app'; const mark = await knownDevice(req, email); const passed = !!mark && await hasPassed(uid, mark);
    const key = keyOf(app ? 'code' : 'coderec', (app ? passed : mark) ? `${uid}#${mark}` : uid);
    // ten wrong codes in a quarter of an hour (guess), thirty in a day: with the password in hand a stranger has 1 chance in 10,000 a day
    if (app && await count(key, 'INTERVAL 1 DAY') >= DAY_MAX) tooMany(await freeIn(key, DAY_MAX - 1, 'INTERVAL 1 DAY', 86_400), 'Für heute sind zu viele falsche Codes eingegeben worden. Nimm bitte einen Wiederherstellungscode.');
    const row = await one('SELECT key_enc FROM second_step WHERE user_id = ? AND on_at IS NOT NULL', [uid]);
    if (!row) fail(409, 'Der zweite Schritt ist nicht eingeschaltet.', 'off');
    const right = await guess(key, 10, async () => {
      if (!app) return (await q('UPDATE second_codes SET used_at = NOW() WHERE user_id = ? AND code_hash = ? AND used_at IS NULL', [uid, box.hash(uid, c.code)])).affectedRows === 1;
      const step = stepOf(openKey(uid, row.key_enc, req), c.code, Date.now()); if (step === null) return false;
      return (await q('UPDATE second_step SET last_step = ? WHERE user_id = ? AND on_at IS NOT NULL AND last_step < ?', [step, uid, step])).affectedRows === 1;
    });
    if (right) return c.kind;
    // Whoever types them has got past the password, and the owner should know. Counted over the day like the limit that binds, or a patient
    // stranger stays unmentioned; at least, not exactly: codes sent at the same moment are counted together. At most one such mail a day.
    const from = passed ? 2 * NOTE_AT : NOTE_AT; if (await count(key, 'INTERVAL 1 DAY') >= from) notice(req, email, 'wrongcodes', { n: from });
    return fail(401, 'Der Code stimmt nicht oder wurde schon benutzt. Nimm den nächsten.', 'code');
  }

  /** Second half of a sign-in: ticket and code. The ticket goes with the first right code; a wrong one leaves it (the limit of `useCode` holds). */
  api.post('/auth/second', wrap(async (req, res) => {
    await throttle(req, 'second', 30); needSecret();
    const t = str(req.body?.ticket, 100); const over = () => fail(400, 'Die Anmeldung hat zu lange gedauert. Gib dein Passwort bitte noch einmal ein.', 'ticket');
    const r = /^[a-f0-9]{64}$/.test(t) ? await one('SELECT t.user_id, u.email, u.password_hash AS proof FROM second_tickets t JOIN users u ON u.id = t.user_id WHERE t.ticket_hash = ? AND t.expires_at > NOW()', [sha256(t)]) : null;
    if (!r || !allowed(r.email)) over();
    const kind = await useCode(req, r.user_id, r.email, req.body?.code);
    if ((await q('DELETE FROM second_tickets WHERE ticket_hash = ? AND expires_at > NOW()', [sha256(t)])).affectedRows !== 1) over();
    // the hash was read together with the living ticket, so it is the one the ticket was made for (a new password drops all tickets with it)
    await passedNow(r.user_id, (await setSession(req, res, r.user_id, { quiet: kind === 'recovery', proof: r.proof })) ?? over());
    const left = kind === 'recovery' ? (await secondOf(r.user_id)).codesLeft : null;
    res.json({ ok: true, user: userOut(await userById(r.user_id)), ...(left === null ? {} : { codesLeft: left }) });
    if (left !== null) notice(req, r.email, 'recovery', { left });
  }));

  /** Setting it up: the password again, then a new key. Nothing is switched on before one right code has come back. */
  api.post('/auth/second/start', wrap(async (req, res) => {
    const u = await requireUser(req); await throttle(req, 'secset', 20); needSecret();
    await reauth(req, u, 'Danach kannst du den zweiten Schritt zehn Minuten lang einrichten.');
    if (await isOn(u.id)) fail(409, 'Der zweite Schritt ist schon eingeschaltet.', 'on');
    const key = crypto.randomBytes(20); const secret = base32(key);
    await q('INSERT INTO second_step (user_id, key_enc, made_at) VALUES (?, ?, NOW()) ON DUPLICATE KEY UPDATE key_enc = IF(on_at IS NULL, VALUES(key_enc), key_enc), made_at = IF(on_at IS NULL, NOW(), made_at)', [u.id, box.seal(u.id, key)]);
    res.json({ ok: true, key: inFours(secret), uri: otpauth(u.email, secret) });
  }));
  api.post('/auth/second/on', wrap(async (req, res) => {
    const u = await requireUser(req); await throttle(req, 'secset', 20); needSecret();
    const c = readCode(req.body?.code); if (c?.kind !== 'app') fail(400, 'Der Code hat 6 Ziffern.', 'code_form');
    if (await isOn(u.id)) fail(409, 'Der zweite Schritt ist schon eingeschaltet.', 'on'); // (the answer to an earlier try may have been lost)
    const row = await one(`SELECT key_enc FROM second_step WHERE user_id = ? AND on_at IS NULL AND made_at > (NOW() - INTERVAL ${SETUP_MIN} MINUTE)`, [u.id]);
    if (!row) fail(409, 'Das Einrichten hat zu lange gedauert. Fang bitte noch einmal an.', 'setup');
    let step = null; const key = openKey(u.id, row.key_enc, req);
    if (!(await guess(keyOf('codeset', u.id), 10, async () => { step = stepOf(key, c.code, Date.now()); return step !== null; }))) fail(401, 'Der Code stimmt nicht. Nimm den, der jetzt in der App steht.', 'code');
    const codes = new Set(); while (codes.size < RECOVERY_CODES) codes.add(newRecoveryCode());
    // together or not at all: it is never on without its recovery codes, and of two requests at once only one switches it on
    const done = await inTransaction(pool, async (conn) => {
      const [r] = await conn.execute('UPDATE second_step SET on_at = NOW(), last_step = ? WHERE user_id = ? AND on_at IS NULL AND key_enc = ?', [step, u.id, row.key_enc]);
      if (r.affectedRows !== 1) return false;
      await conn.execute('DELETE FROM second_codes WHERE user_id = ?', [u.id]);
      for (const x of codes) await conn.execute('INSERT INTO second_codes (user_id, code_hash) VALUES (?, ?)', [u.id, box.hash(u.id, x)]);
      return true;
    });
    if (!done) fail(409, 'Der zweite Schritt ist schon eingeschaltet.', 'on');
    // It is on from here on. The codes are shown once, in this answer: what follows the commit must not keep them back (a second try
    // answered "schon eingeschaltet", and nobody ever saw them).
    await (async () => passedNow(u.id, await markDevice(req, res, u.email)))().catch((e) => logError('second-known', e, req)); // this browser has just shown a right code
    res.json({ ok: true, codes: [...codes].map(inFours) });
    notice(req, u.email, 'on');
  }));
  /** Off: password and code (or a recovery code). The row takes recovery codes and open tickets along. */
  api.post('/auth/second/off', wrap(async (req, res) => {
    const u = await requireUser(req); await throttle(req, 'secset', 20); needSecret();
    if (!(await isOn(u.id))) fail(409, 'Der zweite Schritt ist nicht eingeschaltet.', 'off');
    if (!readCode(req.body?.code)) fail(400, 'Der Code hat 6 Ziffern, ein Wiederherstellungscode 12.', 'code_form');
    await reauth(req, u, 'Danach kannst du den zweiten Schritt zehn Minuten lang ausschalten.');
    await useCode(req, u.id, u.email, req.body?.code);
    await q('DELETE FROM second_step WHERE user_id = ?', [u.id]);
    res.json({ ok: true });
    notice(req, u.email, 'off');
  }));

  return { signIn, isOn, dropTickets, codesAgain, label };
}
