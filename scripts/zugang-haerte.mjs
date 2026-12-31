// What happens on a bad day, against the real server: the mailbox refuses, two people ask at once, many sign in while the owner wants in,
// somebody uses an open session for something grave, somebody guesses. (Reading of 31 Dec, sicherheit-1 to -13, umstieg-3, -4 and -7.)
// Called by scripts/mail-test.mjs, which starts the server, the database and the mailbox; alone this file does nothing.
import crypto from 'node:crypto'; import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { createRequire } from 'node:module';
import { codeAt, stepAt } from '../server/zugang.js'; import { UA, unbase32 } from './zugang-faelle.mjs';

export async function zugangHaerte({ A, PORT, sql, ok, wait, frei, box, zettel, lies, post, link, MODULES, PUBLIC, stoer, spawnServer, spaeterPost }) {
  const pw = () => crypto.randomBytes(12).toString('base64url') + 'aA1!'; const von = (n, cookie = '', ua = UA.win) => ({ cookie, kopf: { 'User-Agent': ua, 'X-Forwarded-For': `203.0.113.${n}` } });
  const an = (email, p, o) => A('/api/auth/login', { email, password: p }, o); const lebt = async (cookie) => !!(await A('/api/auth/me', undefined, { cookie })).j.user;
  const neu = async (email) => { const p = pw(); frei(); const k = box.length; await A('/api/auth/register', { email, password: p }); const r = await A('/api/auth/confirm', { token: link(await post(k), 'konto/bestaetigen'), password: p }); if (r.s !== 200) ok(`the name ${email} is still free (each case needs its own)`, false, r.t); frei(); return p; };
  const geht = async (fn, ms = 4000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await wait(50); } return false; }; const an_ = (k, e) => zettel.slice(k).filter((x) => x.rcpt[0] === e).map(lies);
  // a server of its own whose mailbox is not there yet; it comes half a minute later (looked at again at the end)
  const spaet = spawnServer(PORT + 6, { SMTP_PORT: String(spaeterPost.port) }); const gesund = async () => (await fetch(`http://localhost:${PORT + 6}/api/health`)).json().catch(() => ({})); let zuerst = null; await geht(async () => { zuerst = await gesund().catch(() => null); return zuerst?.bereit === true; }, 15_000);
  const seit = Date.now(); await spaeterPost.auf();

  // ---- the mailbox refuses ----
  { const e = 'gustav@example.com'; const p = pw(); frei(); let k = box.length; stoer.nein = true; let r = await A('/api/auth/register', { email: e, password: p }); const s1 = r.s; stoer.nein = false; r = await A('/api/auth/register', { email: e, password: p }); let m = await post(k);
    ok('a mail that failed costs nothing: the next try sends one', s1 === 200 && r.s === 200 && !!link(m, 'konto/bestaetigen'), `${s1} ${r.s} ${!!m}`); await A('/api/auth/confirm', { token: link(m, 'konto/bestaetigen'), password: p });
    k = box.length; stoer.nein = true; await A('/api/auth/reset-request', { email: e }); await wait(700); stoer.nein = false; await A('/api/auth/reset-request', { email: e }); m = await post(k); ok('the same for a new password', !!link(m, 'konto/reset'), m?.text);
    k = box.length; frei(); await Promise.all([0, 1, 2].map(() => A('/api/auth/reset-request', { email: e }))); await wait(900); ok('asked for three times at the same moment: exactly one mail', box.length - k === 1, box.length - k); }

  // ---- passwords everybody has ----
  { const r = await A('/api/auth/register', { email: 'hilde@example.com', password: 'passwort1234' }); ok('one of the most common passwords is refused when it is set', r.s === 400 && /haben zu viele/.test(r.j.error), `${r.s} ${r.t}`);
    const e = 'ida2@example.com', p = await neu(e); const c = createRequire(path.join(MODULES, 'x.js'))('bcryptjs'); sql(`UPDATE users SET password_hash='${c.hashSync('passwort1234', 12)}' WHERE email='${e}'`); ok('whoever has one already still gets in', (await an(e, 'passwort1234', von(1))).s === 200);
    // a wrong password takes as long for an account with a hash of the old cost as for an address without an account
    sql(`UPDATE users SET password_hash='${c.hashSync(p, 10)}' WHERE email='${e}'`); const zeit = async (m) => { frei(); const t = performance.now(); await an(m, 'falsch-falsch', von(2)); return performance.now() - t; }; const a = [], b = []; for (let i = 0; i < 7; i++) { a.push(await zeit(e)); b.push(await zeit('niemand@example.com')); }
    const med = (x) => x.sort((q, w) => q - w)[3]; ok('and the time of a refusal does not tell an old account from none', med(a) > med(b) * 0.7, `${Math.round(med(a))} ms, ${Math.round(med(b))} ms`); }

  // ---- a browser signed in since before the marks ----
  { const e = 'jonas@example.com', p = await neu(e); const c = (await an(e, p, von(1))).cookie.split('; ').find((x) => /session/.test(x)); await wait(200); const g = await A('/api/health', undefined, von(1, c)); const marke = g.cookie.split('; ').find((x) => /geraet/.test(x)); frei(); const k = zettel.length;
    const r = await an(e, p, von(1, marke ?? '')); await wait(500); ok('opening the page gives an old session its mark: its next sign-in is no "new device"', !!marke && r.s === 200 && an_(k, e).length === 0 && !(await A('/api/health', undefined, von(1, `${c}; ${marke}`))).cookie.includes('geraet'), `${marke} ${an_(k, e).length}`); }

  // ---- the day's wrong codes and a new password ----
  { const e = 'klara@example.com'; let p = await neu(e); const eigen = (await an(e, p, von(1))).cookie; const s = await A('/api/auth/second/start', { password: p }, { cookie: eigen }); const key = unbase32(s.j.key); await A('/api/auth/second/on', { code: codeAt(key, stepAt(Date.now()) - 1) }, { cookie: eigen });
    const kg = `code:${crypto.createHash('sha256').update(sql(`SELECT id FROM users WHERE email='${e}'`)).digest('hex').slice(0, 38)}`; const voll = () => sql(`INSERT INTO attempts (ip, at) VALUES ${Array(30).fill(`('${kg}', NOW() - INTERVAL 5 HOUR)`).join(',')}`);
    const runde = async () => { frei0(); voll(); const k = box.length; await A('/api/auth/reset-request', { email: e }); p = pw(); const r = await A('/api/auth/reset', { token: link(await post(k), 'konto/reset'), password: p }, von(7)); sql('UPDATE second_step SET last_step = 0'); return A('/api/auth/second', { ticket: r.j.ticket ?? (await an(e, p, von(7))).j.ticket, code: codeAt(key, stepAt(Date.now())) }, von(7)); };
    const frei0 = () => sql("DELETE FROM attempts WHERE ip NOT LIKE 'codefrei:%'"); const r1 = await runde(); const r2 = await runde(); ok('a new password opens the way again when a stranger used up the codes of the day, once a day', r1.s === 200 && r2.s === 429, `${r1.s} ${r1.t} ${r2.s}`); frei(); }

  // ---- "Überall abmelden" while somebody is signing in ----
  { const e = 'lina@example.com', p = await neu(e); let da = 0, laeufe = 0, danach = 0; for (const ms of [0, 60, 120, 180, 240, 300, 360]) { frei(); const c = (await an(e, p, von(1))).cookie; const l = an(e, p, von(66)); await wait(ms); const r = await A('/api/auth/logout-all', {}, { cookie: c }); const x = await l; laeufe += r.s === 200 ? 1 : 0; if (x.s === 200 && await lebt(x.cookie)) da += 1; frei(); if ((await an(e, p, von(1))).s === 200) danach += 1; }
    ok('a sign-in that was under way does not outlive "Überall abmelden"; the next one works', da === 0 && laeufe === 7 && danach === 7, `${da} stayed, ${laeufe} runs, ${danach} afterwards`); }

  // ---- something grave with an open session, and the owner hears of it ----
  { const e = 'mona@example.com', g = 'nils@example.com', p = await neu(e), pg = await neu(g); const c = (await an(e, p, von(1))).cookie, cg = (await an(g, pg, von(3))).cookie; const w = (await A('/api/workshops', { name: 'Keller' }, { cookie: c })).j.id; let k = box.length; await A(`/api/workshops/${w}/invites`, { email: g, role: 'editor' }, { cookie: c }); const tok = link(await post(k), 'einladung');
    const vor = (await A('/api/auth/access', undefined, { cookie: c })).j.shared; let z = zettel.length; const rein = await A('/api/invites/accept', { token: tok }, { cookie: cg }); const mit = await geht(() => an_(z, e).some((x) => /Einladung wurde angenommen/.test(x.text) && /Keller/.test(x.text))); const nach = (await A('/api/auth/access', undefined, { cookie: c })).j.shared;
    ok('the owner hears that somebody took an invitation, and the account says how many have access', rein.s === 200 && mit && vor?.invites === 1 && vor?.members === 0 && nach?.invites === 0 && nach?.members === 1, JSON.stringify([rein.s, mit, vor, nach]));
    z = zettel.length; const b = await A(`/api/workshops/${w}/backup`, {}, { cookie: c }); await new Promise((r) => { http.get(`http://localhost:${PORT}${b.j.url}`, { headers: { Cookie: c } }, (x) => { x.resume(); x.on('end', r); }); }); ok('and that a full backup was downloaded', await geht(() => an_(z, e).some((x) => /vollständige Sicherung/.test(x.text) && /Keller/.test(x.text))));
    const weg = (body) => A(`/api/workshops/${w}/delete`, body, { cookie: c }).then((r) => `${r.s}${r.j.kind ?? ''}`); const nein = [await weg({}), await weg({ name: 'Kelle', password: p }), await weg({ name: 'Keller' }), await weg({ name: 'Keller', password: 'falsch-falsch' })]; const steht = (await A('/api/workshops', undefined, { cookie: c })).j.workshops.some((x) => x.id === w);
    ok('a workshop goes only with its name and the password', nein[0] === '400name' && nein[1] === '400name' && nein[2].startsWith('403') && nein[3].startsWith('403') && steht, nein.join(' ')); z = zettel.length; const ja = await weg({ name: ' keller ', password: p }); ok('with both it goes, and the owner is told which', ja === '200' && await geht(() => an_(z, e).some((x) => /Werkstätten wurde gerade gelöscht/.test(x.text) && /Keller/.test(x.text))), ja);
    // the very first visit in two tabs at once: one workshop, no error
    let gut = 0; for (let i = 0; i < 4; i++) { const f = `paar${i}@example.com`, q = await neu(f); const s = (await an(f, q, von(1))).cookie; sql(`DELETE FROM workshops WHERE owner_id=(SELECT id FROM users WHERE email='${f}')`); const r = await Promise.all([0, 1, 2, 3].map(() => A('/api/workshops', undefined, { cookie: s }))); if (r.every((x) => x.s === 200 && x.j.workshops.length === 1)) gut += 1; } ok('the first visit in four tabs at once makes one workshop and no error', gut === 4, gut); }

  // ---- many at the door ----
  { const e = 'xaver@example.com', p = await neu(e), marke = (await an(e, p, von(1))).cookie.split('; ').find((x) => /geraet/.test(x)); frei(); const zeiten = []; const t0 = Date.now(); const alle = Array.from({ length: 70 }, (_, i) => A('/api/auth/login', { email: `fremd${i}@example.com`, password: 'falsch-falsch' }, { kopf: { 'X-Forwarded-For': `198.18.${i}.7` } }).then((r) => { zeiten.push(Date.now() - t0); return r; })); await wait(300);
    const h0 = Date.now(); const h = await A('/api/health'); const hms = Date.now() - h0; const r = await an(e, p, von(1, marke)); const eigen = Date.now() - t0; const rest = await Promise.all(alle); const spaeter = zeiten.filter((x) => x > eigen).length;
    ok('seventy strangers at the password check: the browser the owner always uses goes in front of them', r.s === 200 && spaeter >= 10, `${r.s} after ${eigen} ms, ${spaeter} strangers later`); ok('the server answers everybody else meanwhile, and strangers past the line are told to wait', h.s === 200 && hms < 1500 && rest.some((x) => x.s === 429 || x.s === 503) && rest.every((x) => [401, 429, 503].includes(x.s)), `${hms} ms, ${[...new Set(rest.map((x) => x.s))]}`); frei(); }

  // ---- a picture asked for with the version of another build ----
  { const bild = fs.existsSync(path.join(PUBLIC, 'img')) ? fs.readdirSync(path.join(PUBLIC, 'img')).find((f) => f.endsWith('-256.webp')) : null; const v = bild && /const IMG_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(PUBLIC, 'sw.js'), 'utf8'))?.[1];
    if (!v) console.log('     (no built surface: the versions of the pictures are not looked at)'); else { const kopf = async (x) => (await fetch(`http://localhost:${PORT}/img/${bild}?v=${x}`)).headers.get('cache-control'); const [a, b] = [await kopf(v), await kopf('20200101a')]; ok('a picture asked for with another version is shown and kept by nobody', /immutable/.test(a) && b === 'no-store', `${a} | ${b}`); } }

  // ---- the mailbox that was not there at the start ----
  { const da = await geht(async () => (await gesund()).mail === true, Math.max(1000, 45_000 - (Date.now() - seit))); ok('a mailbox that was away at the start is found again within the minute, not after half an hour', zuerst?.mail === false && zuerst?.bereit === true && da, JSON.stringify(zuerst)); spaet.kill(); }
}
