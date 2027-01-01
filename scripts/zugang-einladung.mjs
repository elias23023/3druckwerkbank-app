// Invitations and what is held open, against the real server: a change that is finished after "Überall abmelden", an invitation that is
// sent again, withdrawn while it is accepted, or goes to an address the private site does not know, limits passed by asking at the same
// moment, and the last mail of a deleted account. (Reading of 1 Jan, zugang-1 to -9.)
// Called by scripts/mail-test.mjs, which starts the server, the database and the mailbox; alone this file does nothing.
import crypto from 'node:crypto'; import http from 'node:http'; import { spawn } from 'node:child_process';

export async function zugangEinladung({ A, P, PORT, DB, sql, ok, wait, frei, box, lies, post, link, stoer, SITE }) {
  const pw = () => crypto.randomBytes(12).toString('base64url') + 'aA1!'; const an = (email, p) => A('/api/auth/login', { email, password: p });
  const neu = async (email) => { const p = pw(); frei(); const k = box.length; await A('/api/auth/register', { email, password: p }); const r = await A('/api/auth/confirm', { token: link(await post(k), 'konto/bestaetigen'), password: p }); if (r.s !== 200) ok(`the name ${email} is still free (each case needs its own)`, false, r.t); frei(); const c = (await an(email, p)).cookie; frei(); return { email, p, c, id: Number(sql(`SELECT id FROM users WHERE email='${email}'`)) }; };
  const neueWerkstatt = async (x, name) => (await A('/api/workshops', { name }, { cookie: x.c })).j.id;
  const lade = (x, w, email, role = 'editor', F = A) => F(`/api/workshops/${w}/invites`, { email, role }, { cookie: x.c });
  const nimm = (x, token) => A('/api/invites/accept', { token }, { cookie: x.c });
  const dabei = (w, x) => sql(`SELECT COUNT(*) FROM members WHERE workshop_id=${w} AND user_id=${x.id}`) === '1';
  const offen = async (x, w) => (await A(`/api/workshops/${w}/members`, undefined, { cookie: x.c })).j.invites;
  /** a save whose last byte waits until the answer is asked for */
  const halb = (x, w, op) => new Promise((geht) => { const q = http.request({ port: PORT, path: `/api/workshops/${w}/ops`, method: 'POST', headers: { Origin: `http://localhost:${PORT}`, Host: `localhost:${PORT}`, Cookie: x.c, 'Content-Type': 'application/json', 'Transfer-Encoding': 'chunked' } });
    const antwort = new Promise((r) => { q.on('response', (y) => { let t = ''; y.on('data', (d) => { t += d; }); y.on('end', () => r({ s: y.statusCode, t })); }); q.on('error', () => r({ s: 0, t: '' })); }); q.write(JSON.stringify({ ops: [op], client: 't' }).slice(0, -1)); setTimeout(() => geht(() => { q.end('}'); return antwort; }), 250); });
  /** the workshop's row held by somebody else, as a long save would */
  const halte = async (w, s) => { const k = spawn('mariadb', ['-uroot', '-N', '-e', `START TRANSACTION; SELECT id FROM workshops WHERE id=${w} FOR UPDATE; SELECT SLEEP(${s}); COMMIT;`, DB], { stdio: 'ignore' }); await wait(350); return new Promise((r) => { k.on('exit', r); }); };

  // ---- a change held open while every device is signed out ----
  { const o = await neu('otto@example.com'); const w = await neueWerkstatt(o, 'Halle'); const eintrag = (id) => ({ coll: 'projects', id, value: { id, name: id } }); const da = (id) => sql(`SELECT deleted FROM items WHERE workshop_id=${w} AND id='${id}'`);
    await A(`/api/workshops/${w}/ops`, { ops: [eintrag('p-alt')], client: 't' }, { cookie: o.c }); const zweit = { ...o, c: (await an(o.email, o.p)).cookie };
    let rest = await halb(zweit, w, eintrag('p-spaet')); const aus = await A('/api/auth/logout-all', {}, { cookie: o.c }); let r = await rest(); ok('a change held open across "Überall abmelden" is refused as signed out and not stored', aus.s === 200 && r.s === 401 && /"auth"/.test(r.t) && da('p-spaet') === '', `${aus.s} ${r.s} ${r.t}`);
    frei(); zweit.c = (await an(o.email, o.p)).cookie; rest = await halb(zweit, w, { coll: 'projects', id: 'p-alt', value: null }); frei(); const k = box.length; await A('/api/auth/reset-request', { email: o.email }); const p2 = pw(); const neuesPw = await A('/api/auth/reset', { token: link(await post(k), 'konto/reset'), password: p2 }); r = await rest();
    ok('the same across a new password: nothing is deleted', neuesPw.s === 200 && r.s === 401 && da('p-alt') === '0', `${neuesPw.s} ${r.s} ${da('p-alt')}`);
    r = await (await halb({ c: neuesPw.cookie }, w, eintrag('p-neu')))(); ok('the session that was made with it saves', r.s === 200 && da('p-neu') === '0', r.t); }

  // ---- sent again, and the mailbox refuses ----
  const chefin = await neu('paula@example.com'), gast = await neu('ruben@example.com'); const w1 = await neueWerkstatt(chefin, 'Dachboden');
  { let k = box.length; await lade(chefin, w1, gast.email); const t1 = link(await post(k), 'einladung'); frei(); stoer.nein = true; const nein = await lade(chefin, w1, gast.email, 'reader'); stoer.nein = false; const liste = await offen(chefin, w1);
    ok('sent again while the mailbox refuses: the link from before still works, and the answer says so', nein.s === 502 && /frühere gilt weiter/.test(nein.j.error) && (await A(`/api/invite/${t1}`)).s === 200 && liste.length === 1 && liste[0].role === 'editor', `${nein.s} ${nein.t} ${JSON.stringify(liste)}`);
    k = box.length; const ja = await lade(chefin, w1, gast.email, 'reader'); const t2 = link(await post(k), 'einladung'); const l2 = await offen(chefin, w1); ok('sent again with success (the refused one cost nothing): only the new link counts', ja.s === 200 && !!t2 && (await A(`/api/invite/${t1}`)).s === 404 && (await A(`/api/invite/${t2}`)).j.role === 'reader' && l2.length === 1 && l2[0].role === 'reader', `${ja.s} ${JSON.stringify(l2)}`);
    frei(); const nur = await neu('rita@example.com'); stoer.nein = true; const erst = await lade(chefin, w1, nur.email); stoer.nein = false; ok('a first invitation that could not be sent leaves nothing behind', erst.s === 502 && !/frühere/.test(erst.j.error) && (await offen(chefin, w1)).every((x) => x.email !== nur.email), erst.t); frei();

    // ---- withdrawn while it is being accepted ----
    const lang = halte(w1, 1.5); await wait(450); const nimmt = nimm(gast, t2); await wait(300); const zieht = await A(`/api/workshops/${w1}/invites/revoke`, { email: gast.email }, { cookie: chefin.c }); const nahm = await nimmt; await lang;
    ok('withdrawn while it is being accepted: one of the two, never both', (zieht.s === 200) !== (nahm.s === 200) && dabei(w1, gast) === (nahm.s === 200), `withdrawn ${zieht.s}, accepted ${nahm.s}, member ${dabei(w1, gast)}`);
    let beide = 0, keins = 0, n = 0; for (let i = 0; i < 6; i++) { frei(); k = box.length; sql(`DELETE FROM members WHERE workshop_id=${w1} AND user_id=${gast.id}`); await lade(chefin, w1, gast.email); const t = link(await post(k), 'einladung'); const [a, b] = await Promise.all([nimm(gast, t), A(`/api/workshops/${w1}/invites/revoke`, { email: gast.email }, { cookie: chefin.c })]); n += t ? 1 : 0; if (a.s === 200 && b.s === 200) beide += 1; if (a.s !== 200 && b.s !== 200) keins += 1; if (dabei(w1, gast) !== (a.s === 200)) beide += 1; }
    ok('sent at the same moment six times: never "withdrawn" and a member all the same', n === 6 && beide === 0 && keins === 0, `${n} ${beide} ${keins}`);
    frei(); k = box.length; sql(`DELETE FROM members WHERE workshop_id=${w1} AND user_id=${gast.id}`); await lade(chefin, w1, gast.email); const t3 = link(await post(k), 'einladung'); const fuenf = (await Promise.all([0, 1, 2, 3, 4].map(() => nimm(gast, t3)))).map((x) => x.s); ok('accepted five times at the same moment: harmless, one member (who comes after the first is through reads that the link is used up)', fuenf.includes(200) && fuenf.every((x) => x === 200 || x === 400) && dabei(w1, gast) && (await offen(chefin, w1)).length === 0, fuenf.join());
    const zuSpaet = await A(`/api/workshops/${w1}/invites/revoke`, { email: gast.email }, { cookie: chefin.c }); ok('withdrawing one that was accepted says that the person is in', zuSpaet.s === 409 && /angenommen/.test(zuSpaet.j.error), zuSpaet.t); frei(); }

  // ---- limits, asked for at the same moment ----
  { const s = await neu('sepp@example.com'); await A('/api/workshops', undefined, { cookie: s.c }); const eigene = () => Number(sql(`SELECT COUNT(*) FROM workshops WHERE owner_id=${s.id}`)); while (eigene() < 9) { await neueWerkstatt(s, 'W'); frei(); } const r = (await Promise.all(Array.from({ length: 10 }, (_, i) => A('/api/workshops', { name: `Zehn ${i}` }, { cookie: s.c })))).map((x) => x.s);
    ok('ten workshops at most, also when asked for at the same moment', eigene() === 10 && r.filter((x) => x === 200).length === 1, `${eigene()} ${r}`); frei();
    const w = Number(sql(`SELECT MAX(id) FROM workshops WHERE owner_id=${s.id}`)); for (let i = 0; i < 17; i++) sql(`INSERT INTO invites (token_hash, workshop_id, email, role, invited_by, expires_at) VALUES (SHA2('viele${i}', 256), ${w}, 'viele${i}@example.com', 'editor', ${s.id}, NOW() + INTERVAL 1 DAY)`);
    const q = (await Promise.all(Array.from({ length: 8 }, (_, i) => lade(s, w, `platz${i}@example.com`)))).map((x) => x.s); const n = () => Number(sql(`SELECT (SELECT COUNT(*) FROM members WHERE workshop_id=${w}) + (SELECT COUNT(*) FROM invites WHERE workshop_id=${w})`)); ok('twenty members and invitations at most, the same', n() === 20 && q.filter((x) => x === 200).length === 2, `${n()} ${q}`); frei();
    const noch = await lade(s, w, 'viele3@example.com'); ok('with all places taken an open invitation can still be sent again', noch.s === 200 && n() === 20, noch.t); frei(); }

  // ---- a stranger who invites the same person ----
  { const fremd = await neu('tilo@example.com'); const wf = await neueWerkstatt(fremd, 'Fremd'), wf2 = await neueWerkstatt(fremd, 'Fremd 2'); const ziel = 'ulla@example.com'; const f1 = await lade(fremd, wf, ziel); const echt = await lade(chefin, w1, ziel);
    ok('an invitation of a stranger does not keep back the one of the owner', f1.s === 200 && echt.s === 200, `${f1.s} ${echt.s} ${echt.t}`); const wieder = await lade(chefin, w1, ziel); ok('a second one from the same workshop has to wait', wieder.s === 429, wieder.s);
    const f2 = await lade(fremd, wf2, ziel); sql("UPDATE attempts SET at = at - INTERVAL 6 MINUTE"); const f3 = await lade(fremd, wf, ziel); sql("UPDATE attempts SET at = at - INTERVAL 6 MINUTE"); const f4 = await lade(fremd, wf2, ziel); ok('one account reaches an address three times in an hour, whatever workshops it has', [f2, f3, f4].map((x) => x.s).join() === '200,200,429', [f2, f3, f4].map((x) => x.s).join()); frei(); }

  // ---- the private site: who is not listed, and who comes with an invitation but without an account ----
  { frei(); let k = box.length; await P('/api/auth/reset-request', { email: 'wirtin@example.com' }); const pW = pw(); const wirtin = { c: (await P('/api/auth/reset', { token: link(await post(k), 'konto/reset'), password: pW })).cookie }; const w = (await P('/api/workshops', { name: 'Privat' }, { cookie: wirtin.c })).j.id;
    k = box.length; const nein = await lade(wirtin, w, 'ungelistet@example.com', 'editor', P); await wait(500); ok('private: an address that is not listed gets no invitation, and the owner reads why', nein.s === 403 && nein.j.kind === 'private' && /nicht freigegeben/.test(nein.j.error) && box.length === k && sql("SELECT COUNT(*) FROM invites WHERE email='ungelistet@example.com'") === '0', `${nein.s} ${nein.t} ${box.length - k}`);
    const ja = await lade(wirtin, w, 'neuling@example.com', 'editor', P); const t = link(await post(k), 'einladung'); ok('a listed one does', ja.s === 200 && !!t, ja.t);
    const bitte = async (email, invite) => { frei(); const j = box.length; const r = await P('/api/auth/reset-request', { email, ...(invite ? { invite } : {}) }); return { r, text: (await post(j))?.text ?? '' }; }; const mit = (x) => new RegExp(`${SITE}/#/konto/reset/[a-f0-9]{64}/einladung/${t}\\b`).test(x.text);
    const m1 = await bitte('neuling@example.com', t); ok('whoever comes from the invitation gets a link that leads back to it', mit(m1) && /zu deiner Einladung/.test(m1.text), m1.text);
    const m2 = await bitte('neuling@example.com', 'f'.repeat(64)), m3 = await bitte('neuling@example.com'); ok('without it, or with a made-up one, the mail says to open the invitation again', [m2, m3].every((m) => !/\/einladung\//.test(m.text) && /noch einmal den Link aus der Einladung/.test(m.text)), m2.text);
    const m4 = await bitte('wirtin@example.com', t); ok('the invitation of somebody else is carried nowhere, and the answer is the same', !/inladung/.test(m4.text) && /konto\/reset/.test(m4.text) && m4.r.t === m1.r.t, m4.text);
    frei(); k = box.length; await lade(chefin, w1, 'viktor@example.com'); await post(k); k = box.length; await A('/api/auth/register', { email: 'viktor@example.com', password: pw() }); const b = await post(k); ok('open site: the mail that confirms a new account says it too', !!link(b, 'konto/bestaetigen') && /noch einmal den Link aus der Einladung/.test(b.text), b?.text); frei(); }

  // ---- an account deleted ----
  { const x = await neu('xenia@example.com'); await wait(200); const k = box.length; const r = await A('/api/auth/delete', { password: x.p }, { cookie: x.c }); const m = await post(k); ok('deleting the account tells its address, with words that fit', r.s === 200 && m?.rcpt.join() === x.email && /Konto wurde gerade gelöscht/.test(m.text) && /auch woanders/.test(m.text) && !/neues Passwort/.test(m.text), `${r.s} ${m?.text}`); frei(); }
}
