// The door on a bad day, against the real server (review of 1 Jan: server-zugang-0, -1, -3, -4): a step that fails after the point
// of no return, a list of the private site that cannot be read, a configuration that is gone. Called by scripts/mail-test.mjs,
// which starts the server, the database and the mailbox; alone this file does nothing. Every case has an address of its own.
import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path';
import { codeAt, stepAt } from '../server/zugang.js'; import { unbase32 } from './zugang-faelle.mjs';

export async function zugangTuer({ A, PORT, port, T, sql, ok, wait, frei, box, zettel, lies, post, link, spawnServer }) {
  const pw = () => crypto.randomBytes(12).toString('base64url') + 'aA1!';
  const neu = async (email, p) => { frei(); const k = box.length; await A('/api/auth/register', { email, password: p }); await A('/api/auth/confirm', { token: link(await post(k), 'konto/bestaetigen'), password: p }); };
  const an = async (email, p, n) => (await A('/api/auth/login', { email, password: p }, { kopf: { 'X-Forwarded-For': `203.0.113.${n}` } })).cookie;
  /** the note to `email` that came since `z`, waited for shortly */
  const notiz = async (z, email, ms = 2500) => { const end = Date.now() + ms; const da = () => zettel.slice(z).map(lies).find((m) => m.rcpt.includes(email)); while (Date.now() < end && !da()) await wait(40); return da() ?? null; };
  const strom = async (cookie, w) => { const c = new AbortController(); const x = await fetch(`http://localhost:${PORT}/api/workshops/${w}/events`, { headers: { Cookie: cookie }, signal: c.signal }); const s = { status: x.status, zu: false, stop: () => c.abort() }; (async () => { try { for await (const _ of x.body); } catch { /* cut */ } s.zu = true; })(); await wait(150); return s; };
  const zu = async (s) => { for (let i = 0; i < 40 && !s.zu; i++) await wait(50); return s.zu; };
  const ich = async (cookie) => (await A('/api/auth/me', undefined, { cookie })).j.user?.email ?? null;

  // ---- deleting an account: the other devices are signed out first, and their live channels go with them, whatever fails after that ----
  { const E = 'tuer-eins@example.com', P1 = pw(); await neu(E, P1); frei(); const c1 = await an(E, P1, 61), c2 = await an(E, P1, 62);
    const w = (await A('/api/workshops', undefined, { cookie: c2 })).j.workshops?.find((x) => x.personal)?.id; const s2 = await strom(c2, w);
    sql("CREATE TRIGGER tuer_halt BEFORE DELETE ON workshops FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'probe'"); let r;
    try { r = await A('/api/auth/delete', { password: P1 }, { cookie: c1 }); } finally { sql('DROP TRIGGER IF EXISTS tuer_halt'); }
    ok('deleting an account fails half way: the other device is signed out and its live channel is closed', s2.status === 200 && r.s >= 500 && await zu(s2) && await ich(c2) === null && await ich(c1) === E, `${s2.status} ${r.s} closed ${s2.zu}`); s2.stop();
    const k = box.length; r = await A('/api/auth/delete', { password: P1 }, { cookie: c1 }); ok('and it can be tried again from the device that asked', r.s === 200 && sql(`SELECT COUNT(*) FROM users WHERE email='${E}'`) === '0', r.t); await post(k, 2500); /* the mail "Dein Konto wurde gelöscht": taken here, not by a later step */ }

  // ---- "sign out everywhere": the same, when the step after the sessions fails ----
  { const E = 'tuer-fuenf@example.com', P1 = pw(); await neu(E, P1); frei(); const c1 = await an(E, P1, 66), c2 = await an(E, P1, 67);
    const w = (await A('/api/workshops', undefined, { cookie: c2 })).j.workshops?.find((x) => x.personal)?.id; const s2 = await strom(c2, w);
    sql('RENAME TABLE second_tickets TO second_tickets_weg'); let r;
    try { r = await A('/api/auth/logout-all', {}, { cookie: c1 }); } finally { sql('RENAME TABLE second_tickets_weg TO second_tickets'); }
    ok('signing out everywhere fails half way: every device is signed out and the live channel of the other one is closed', s2.status === 200 && r.s >= 500 && await zu(s2) && await ich(c2) === null && await ich(c1) === null, `${s2.status} ${r.s} closed ${s2.zu}`); s2.stop(); }

  // ---- a new password is set: the mail about it waits for nothing that can still fail ----
  { const E = 'tuer-zwei@example.com', P1 = pw(), P2 = pw(); await neu(E, P1); frei(); const k = box.length; await A('/api/auth/reset-request', { email: E }); const token = link(await post(k), 'konto/reset'); const z = zettel.length;
    sql('RENAME TABLE second_step TO second_step_weg'); let r;
    try { r = await A('/api/auth/reset', { token, password: P2 }); } finally { sql('RENAME TABLE second_step_weg TO second_step'); }
    const n = await notiz(z, E); frei();
    ok('a fault of the database right after the new password was stored: its owner still hears of it', !!token && /neues Passwort/.test(n?.text ?? '') && (await A('/api/auth/login', { email: E, password: P2 })).s === 200 && (await A('/api/auth/login', { email: E, password: P1 })).s === 401, `${r.s} ${n?.text?.slice(0, 80)}`); }

  // ---- the second step is switched on: the recovery codes are shown once, in this very answer ----
  { const E = 'tuer-drei@example.com', P1 = pw(); await neu(E, P1); frei(); const c = await an(E, P1, 63); const key = unbase32((await A('/api/auth/second/start', { password: P1 }, { cookie: c })).j.key ?? ''); const z = zettel.length;
    sql('RENAME TABLE second_known TO second_known_weg'); let r;
    try { r = await A('/api/auth/second/on', { code: codeAt(key, stepAt(Date.now())) }, { cookie: c }); } finally { sql('RENAME TABLE second_known_weg TO second_known'); }
    const n = await notiz(z, E);
    ok('a fault of the database right after it was switched on: the codes are shown and the mail goes out', r.s === 200 && r.j.codes?.length >= 8 && sql(`SELECT COUNT(*) FROM second_step s JOIN users u ON u.id = s.user_id WHERE u.email='${E}' AND s.on_at IS NOT NULL`) === '1' && /zweite[rn]? Schritt/i.test(n?.text ?? ''), `${r.s} ${r.t.slice(0, 120)} ${n?.text?.slice(0, 60)}`); }

  // ---- the private site in a state nobody chose: it stays closed, and nobody is told "signed out" ----
  // The sessions lie in the database all these servers share: one made at the open server counts at the private ones.
  const E = 'tuer-vier@example.com', P4 = pw(); await neu(E, P4); frei(); const cookie = await an(E, P4, 64); const tot = await an(E, P4, 65); await A('/api/auth/logout', {}, { cookie: tot });
  const o = `http://localhost:${port}`;
  const hol = async (weg, c = '') => { const x = await fetch(o + weg, { headers: { Accept: weg.includes('.') || weg.startsWith('/api/') ? '*/*' : 'text/html', ...(c ? { Cookie: c } : {}) } }); const t = await x.text(); let j = {}; try { j = JSON.parse(t); } catch { /* a page */ } return { s: x.status, t, j, setzt: x.headers.getSetCookie().join(), leert: x.headers.get('clear-site-data'), art: x.headers.get('content-type') ?? '' }; };
  const oben = async () => { for (let i = 0; i < 80; i++) { try { const h = await hol('/api/health'); if (h.j.bereit || h.j.kind === 'not_configured') return true; } catch { /* not up yet */ } await wait(200); } return false; };
  const logs = []; const logNow = () => fs.readFileSync(path.join(T, `server-${port}.log`), 'utf8');
  const lauf = async (extra, fn) => { const kid = spawnServer(port, extra); try { if (!(await oben())) throw new Error(`no server on port ${port}`); await fn(logNow()); } finally { logs.push(logNow()); kid.kill(); await wait(500); } };
  const gut = path.join(T, 'privat-tuer.json'), kaputt = path.join(T, 'privat-kaputt.json'); fs.writeFileSync(gut, JSON.stringify({ emails: [E] }), { mode: 0o600 }); fs.writeFileSync(kaputt, `{ "emails": ["${E}",] }`, { mode: 0o600 });
  const ruhig = (x) => x.s === 503 && !x.setzt && x.leert === null; // "come again": nothing is taken from the browser
  const tor = (x) => x.s === 200 && /<form id="f"/.test(x.t);
  const zuSeite = (x) => { const worte = x.t.replace(/<[^>]+>/g, ' '); return /Gerade geschlossen/.test(worte) && /Betreiber/.test(worte) && !/Umbau|bauen|Störung|dauert/.test(worte); }; // the page says what is true: nothing is rebuilt here

  await lauf({ WERKBANK_PRIVAT: gut }, async () => { const h = await hol('/api/health', cookie);
    ok('control: the session counts at a private server whose list names its address', h.s === 200 && h.j.user?.email === E && (await hol('/api/health', tot)).j.user === null, h.t.slice(0, 200)); });

  for (const [was, extra] of [['broken (a comma too many)', { WERKBANK_PRIVAT: kaputt }], ['missing while the configuration says private', { WERKBANK_PRIVAT: path.join(T, 'gibt-es-nicht.json'), WERKBANK_NUR_PRIVAT: '1' }]]) await lauf(extra, async (log) => {
    const seite = await hol('/', cookie), sw = await hol('/sw.js', cookie), h = await hol('/api/health', cookie), ws = await hol('/api/workshops', cookie);
    ok(`privat.json ${was}: a session is asked to come again, never signed out`, ruhig(seite) && /text\/html/.test(seite.art) && /warten\.js/.test(seite.t) && zuSeite(seite) && ruhig(sw) && !/caches/.test(sw.t) && ruhig(h) && h.j.kind === 'db' && h.j.user === undefined && ruhig(ws) && ws.j.kind === 'db', [seite, sw, h, ws].map((x) => `${x.s}${x.setzt ? ' cookie' : ''}${x.leert ? ' cache' : ''}`).join(' | '));
    const fremd = await hol('/'), hf = await hol('/api/health'), weg = await hol('/', tot); frei();
    ok(`privat.json ${was}: the site stays closed, with the right password as well`, tor(fremd) && hf.s === 200 && hf.j.private === true && hf.j.user === null && (await hol('/assets/index.js')).s === 401 && (await fetch(`${o}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: o }, body: JSON.stringify({ email: E, password: P4 }) })).status === 401, `${fremd.s} ${hf.t.slice(0, 120)}`);
    ok(`privat.json ${was}: a session that is really over still ends at the sign-in page, and the log says it loudly`, tor(weg) && /wb_session=;/.test(weg.setzt) && /note privat\.json: keine freigegebene Adresse lesbar/.test(log), `${weg.s} ${weg.setzt.slice(0, 40)}`);
  });

  await lauf({ DB_NAME: '', DB_USER: '', DB_PASS: '', WERKBANK_PRIVAT: gut }, async () => {
    const seite = await hol('/', cookie), sw = await hol('/sw.js', cookie), fremd = await hol('/'), waechter = await hol('/sw.js');
    ok('no configuration: a browser with a cookie keeps it and its worker', ruhig(seite) && /warten\.js/.test(seite.t) && zuSeite(seite) && ruhig(sw) && !/caches/.test(sw.t), [seite, sw].map((x) => `${x.s}${x.setzt ? ' cookie' : ''}${x.leert ? ' cache' : ''}`).join(' | '));
    ok('no configuration: without a cookie it is the sign-in page and its guard as ever', tor(fremd) && waechter.s === 200 && /caches/.test(waechter.t) && (await hol('/api/health')).j.kind === 'not_configured'); });
  ok('after all that the session is still there, and no address or key stands in the logs', await ich(cookie) === E && logs.length === 4 && !/@example\.com|[a-f0-9]{64}/.test(logs.join('\n')), logs.join('\n').split('\n').find((l) => /@example\.com|[a-f0-9]{64}/.test(l)));
}
