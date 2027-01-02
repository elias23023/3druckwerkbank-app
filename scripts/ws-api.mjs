// API test of shared workshops with two accounts (test variant: direct registration, invite token in the answer)
// WBHOST: another address than the Baustelle, e.g. a local test variant (http://localhost:3111) with its own database
import zlib from 'node:zlib';
const H = process.env.WBHOST || 'https://antiquewhite-falcon-428175.hostingersite.com'; const pw = process.env.WBPW;
const mk = () => { let cookie = ''; return async (path, { method = 'GET', json } = {}) => { const r = await fetch(H + '/api' + path, { method: json !== undefined && method === 'GET' ? 'POST' : method, headers: { Origin: H, ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: json !== undefined ? JSON.stringify(json) : undefined }); const sc = r.headers.getSetCookie?.() ?? []; for (const c of sc) if (/^(__Host-)?wb_session=/.test(c)) cookie = c.split(';')[0]; /* (plain name on a local server) */ let j = null; try { j = await r.json(); } catch {} return { s: r.status, j, cookie: () => cookie }; }; };
const out = []; const ok = (name, cond, info = '') => { out.push(cond); console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${cond ? '' : info}`); };
for (let i = 0; i < 60; i++) { const r = await fetch(H + '/api/workshops', { headers: { Origin: H } }); if (r.status === 401) break; await new Promise((r) => setTimeout(r, 5000)); }
if (!/\/\/(localhost|127\.)/.test(H)) await new Promise((r) => setTimeout(r, 8000)); // (a site that was just deployed)
const A = mk(), B = mk(), C = mk();
let r = await A('/auth/login', { json: { email: 'werkbank-test2@example.com', password: pw } }); ok('A login', r.s === 200, JSON.stringify(r.j));
const tag = Date.now().toString(36); const mailB = `wb-b-${tag}@example.com`, mailC = `wb-c-${tag}@example.com`;
r = await B('/auth/register', { json: { email: mailB, password: pw } }); ok('B registered (test variant)', r.s === 200 && !!r.j.user, JSON.stringify(r.j)); const idB = r.j.user?.id;
r = await C('/auth/register', { json: { email: mailC, password: pw } }); ok('C registered', r.s === 200 && !!r.j.user); const idC = r.j.user?.id;
r = await A('/workshops'); ok('A has a personal workshop', r.s === 200 && r.j.workshops.length >= 1 && r.j.workshops[0].personal && r.j.workshops[0].role === 'owner', JSON.stringify(r.j));
r = await A('/workshops', { json: { name: 'Testwerkstatt ' + tag } }); ok('A creates a shared workshop', r.s === 200 && r.j.id > 0, JSON.stringify(r.j)); const W = r.j.id;
r = await B(`/workshops/${W}/items?since=0`); ok('stranger cannot read', r.s === 404, String(r.s));
// live channel for A
const ev = []; const ac = new AbortController();
const live = (async () => { const res = await fetch(`${H}/api/workshops/${W}/events`, { headers: { Cookie: cookieA }, signal: ac.signal }); const rd = res.body.getReader(); const dec = new TextDecoder(); for (;;) { const { value, done } = await rd.read(); if (done) break; for (const line of dec.decode(value).split('\n')) if (line.startsWith('data: ')) ev.push(JSON.parse(line.slice(6))); } });
const cookieA = (await A('/auth/me')).cookie(); const liveP = live().catch(() => {});
await new Promise((r) => setTimeout(r, 1500));
const proj = { id: 'p-1', name: 'Gemeinsames Projekt', files: [] };
r = await A(`/workshops/${W}/ops`, { json: { client: 'a', ops: [{ coll: 'projects', id: 'p-1', value: proj }, { coll: 'devices', id: 'd-1', value: { id: 'd-1', name: 'Drucker', kind: 'drucker' } }, { coll: 'settings', id: `u${(await A('/auth/me')).j.user.id}`, value: { theme: 'dunkel' } }] } }); ok('A writes entries', r.s === 200 && r.j.rev === 1, JSON.stringify(r.j));
r = await A(`/workshops/${W}/invites`, { json: { email: mailB, role: 'editor' } }); ok('A invites B', r.s === 200 && !!r.j.testToken, JSON.stringify(r.j)); const tokB = r.j.testToken;
// what the invitation leads to: asked without a session, as often as wanted, and it says nothing more than these three things
const meA = (await A('/auth/me')).j.user; const idA = meA.id; const look = (t) => mk()(`/invite/${t}`);
r = await look(tokB); ok('the invitation names workshop, inviter and role, without a session', r.s === 200 && r.j.workshop === 'Testwerkstatt ' + tag && r.j.by === (meA.name || meA.email) && r.j.role === 'editor' && Object.keys(r.j).sort().join() === 'by,ok,role,workshop', `${r.s} ${JSON.stringify(r.j)}`);
r = await look(tokB.slice(0, 63) + (tokB.endsWith('0') ? '1' : '0')); const lookBad = await look('kaputt'); ok('an unknown or broken token is a plain 404', r.s === 404 && r.j.ok === false && r.j.workshop === undefined && lookBad.s === 404, `${r.s} ${lookBad.s} ${JSON.stringify(r.j)}`);
r = await C('/invites/accept', { json: { token: tokB } }); ok('C cannot use B\'s invitation', r.s === 403, String(r.s));
r = await B('/invites/accept', { json: { token: tokB } }); ok('B accepts (looking at the invitation did not use it up)', r.s === 200 && r.j.id === W, JSON.stringify(r.j));
r = await B('/invites/accept', { json: { token: tokB } }); ok('invitation works once', r.s === 400, String(r.s));
r = await look(tokB); ok('a used invitation is gone for the look as well', r.s === 404, String(r.s));
const mailD = `wb-d-${tag}@example.com`; r = await A(`/workshops/${W}/invites`, { json: { email: mailD, role: 'reader' } }); const tokD = r.j.testToken; r = await look(tokD ?? 'x');
const gone = await A(`/workshops/${W}/invites/revoke`, { json: { email: mailD } }); const lookD = await look(tokD ?? 'x'); ok('an invitation to read says so, and a withdrawn one is gone', r.s === 200 && r.j.role === 'reader' && gone.s === 200 && lookD.s === 404, `${r.s} ${JSON.stringify(r.j)} ${gone.s} ${lookD.s}`);
// two addresses that differ by an accent only are two people (the column of the invitations compares without accents, the statements must not)
{ const ohne = `wb-rene-${tag}@example.com`, mit = `wb-ren\u00e9-${tag}@example.com`; const t1 = (await A(`/workshops/${W}/invites`, { json: { email: ohne } })).j.testToken; const zwei = await A(`/workshops/${W}/invites`, { json: { email: mit } }); const t2 = zwei.j.testToken;
  const offen = ((await A(`/workshops/${W}/members`)).j.invites ?? []).map((i) => i.email); const davor = await look(t1 ?? 'x'); const weg = await A(`/workshops/${W}/invites/revoke`, { json: { email: mit } }); const sie = await look(t2 ?? 'x'), er = await look(t1 ?? 'x');
  ok('an address with an accent is another person: its invitation does not end the other one, and withdrawing it leaves the other', zwei.s === 200 && davor.s === 200 && offen.includes(ohne) && offen.includes(mit) && weg.s === 200 && sie.s === 404 && er.s === 200, `${zwei.s} ${davor.s} ${JSON.stringify(offen)} ${weg.s} ${sie.s} ${er.s}`);
  await A(`/workshops/${W}/invites/revoke`, { json: { email: ohne } }); }
r = await B(`/workshops/${W}/items?since=0`); ok('B reads the entries, but not A\'s settings', r.s === 200 && r.j.role === 'editor' && r.j.items.length === 2 && r.j.items.every((i) => i.coll !== 'settings'), JSON.stringify(r.j).slice(0, 200));
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'tasks', id: 't-1', value: { id: 't-1', title: 'Von B' } }, { coll: 'projects', id: 'p-1', value: { ...proj, name: 'Umbenannt von B' } }] } }); ok('B (editor) writes', r.s === 200 && r.j.rev === 2, JSON.stringify(r.j));
r = await A(`/workshops/${W}/items?since=1`); ok('A gets only what changed since rev 1', r.s === 200 && r.j.rev === 2 && r.j.items.length === 2 && r.j.items.find((i) => i.id === 'p-1').value.name === 'Umbenannt von B', JSON.stringify(r.j).slice(0, 200));
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'tasks', id: 't-1', value: null }] } }); ok('delete an entry', r.s === 200);
r = await A(`/workshops/${W}/items?since=999999`); ok('a browser ahead of the database (put back from a backup) is told to load anew', r.s === 404 && r.j.kind === 'reload', `${r.s} ${JSON.stringify(r.j).slice(0, 120)}`);
r = await A(`/workshops/${W}/items?since=2`); ok('deletion arrives as null', r.j.items.length === 1 && r.j.items[0].value === null, JSON.stringify(r.j));
r = await A(`/workshops/${W}/items?since=0`); ok('full load leaves deleted entries out', r.j.items.every((i) => i.value !== null) && !r.j.items.some((i) => i.id === 't-1'));
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'projects', id: 'p-2', value: { id: 'p-2', files: [{ id: 'f', dataUrl: 'https://example.org/x.png' }] } }] } }); ok('foreign picture address refused', r.s === 400, String(r.s));
ok('the answer names the refused entry', r.j.coll === 'projects' && r.j.id === 'p-2' && typeof r.j.error === 'string' && r.j.kind === 'error', JSON.stringify(r.j));
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'settings', id: 'u1', value: { theme: 'hell' } }] } }); ok('foreign settings refused', r.s === 403 && r.j.coll === 'settings' && r.j.id === 'u1', `${r.s} ${JSON.stringify(r.j)}`);
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'users', id: 'x', value: { id: 'x' } }] } }); ok('unknown list refused', r.s === 400 && r.j.coll === 'users' && r.j.id === 'x', `${r.s} ${JSON.stringify(r.j)}`);
// an entry over 3 MB: named, and nothing of the package is stored (the good entry before it neither)
const fat = { id: 'p-fat', files: [{ id: 'f', dataUrl: 'data:image/png;base64,' + 'A'.repeat(3.2 * 1024 * 1024) }] };
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'tasks', id: 't-gut', value: { id: 't-gut', title: 'gut' } }, { coll: 'projects', id: 'p-fat', value: fat }, { coll: 'users', id: 'y', value: { id: 'y' } }] } });
ok('an entry that is too large is refused and named (the first refused one)', r.s === 413 && r.j.coll === 'projects' && r.j.id === 'p-fat' && /3 MB/.test(r.j.error ?? ''), `${r.s} ${JSON.stringify(r.j)}`);
{ const p1 = (await A(`/workshops/${W}/items?since=0`)).j.items.find((i) => i.id === 'p-1').value; r = await A(`/workshops/${W}/ops`, { json: { base: 999999, ops: [{ coll: 'projects', id: 'p-1', value: { ...p1, name: 'von vor dem Zurückspielen' } }] } }); ok('and its change does not replace what is stored', r.s === 200 && r.j.conflicts?.length === 1, JSON.stringify(r.j).slice(0, 200)); }
{ const t = Date.now(); const x = await fetch(`${H}/api/auth/login`, { method: 'POST', headers: { Origin: H, 'Content-Type': 'application/json' }, body: '{"email":"niemand@example.com","password":"abcdefg\\ud800h"}' }); ok('half a character as password: refused like any other, at once', x.status === 401 && Date.now() - t < 3000, `${x.status} ${Date.now() - t} ms`); }
r = await A(`/workshops/${W}/items?since=0`); ok('nothing of a refused change is stored', r.s === 200 && !r.j.items.some((i) => i.id === 't-gut' || i.id === 'p-fat'), JSON.stringify(r.j).slice(0, 200));
r = await B(`/workshops/${W}/ops`, { json: { ops: ['kaputt'] } }); ok('a change that is no entry at all names nothing', r.s === 400 && r.j.coll === undefined && r.j.id === undefined, `${r.s} ${JSON.stringify(r.j)}`);
// the old sync of the whole state is gone
r = await A('/state'); const st2 = await A('/state', { method: 'PUT', json: { state: { version: 1, projects: [] }, force: true } }); const st3 = await A('/state', { json: { state: { version: 1, projects: [] }, force: true } });
ok('the old /state routes are gone', r.s === 404 && st2.s === 404 && st3.s === 404, `${r.s} ${st2.s} ${st3.s}`);
// files as real files
const cookieB = (await B('/auth/me')).cookie(), cookieC = (await C('/auth/me')).cookie();
// an entry nested deeper than any the app writes: refused and named like every other one (it used to be "Interner Fehler" and a line in the
// log for each try). Sent as text: JSON.stringify itself gives up at 5000 levels.
{ const send = (n) => fetch(`${H}/api/workshops/${W}/ops`, { method: 'POST', headers: { Origin: H, Cookie: cookieB, 'Content-Type': 'application/json' }, body: `{"ops":[{"coll":"tasks","id":"t-tief","value":{"id":"t-tief","title":"tief","x":${'['.repeat(n)}${']'.repeat(n)}}}]}` }).then(async (x) => ({ s: x.status, j: await x.json().catch(() => ({})) }));
  const flat = await send(31); r = await send(6000); ok('an entry of 32 levels is stored, one of 6000 is refused and named', flat.s === 200 && r.s === 400 && r.j.coll === 'tasks' && r.j.id === 't-tief' && /verschachtelt/.test(r.j.error ?? ''), `${flat.s} ${r.s} ${JSON.stringify(r.j)}`);
  await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'tasks', id: 't-tief', value: null }] } }); }
const up = (cookie, body, name) => fetch(`${H}/api/workshops/${W}/files`, { method: 'POST', headers: { Origin: H, Cookie: cookie, 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(name) }, body }).then(async (x) => ({ s: x.status, j: await x.json().catch(() => ({})) }));
const get = (cookie, url) => fetch(H + url, { headers: cookie ? { Cookie: cookie } : {} }).then(async (x) => ({ s: x.status, type: x.headers.get('content-type'), disp: x.headers.get('content-disposition') ?? '', buf: Buffer.from(await x.arrayBuffer()) }));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
// without a session: that the site answers, the database and the build; the inner state too on an open site, on a private one only for a member
const hr = await fetch(H + '/api/health'); const hOut = await hr.json(); r = hOut.private ? (await A('/health')).j : hOut; ok('file store ready', r.files === true, JSON.stringify(r));
ok('health reports database, build, start chain, clean-up and printer links', hr.status === 200 && hOut.ok === true && hOut.db === true && hOut.configured === true && /^[\w.+-]{1,40}$/.test(hOut.stand ?? '') && hOut.user === null && r.started === true && (r.sweep === null || !Number.isNaN(Date.parse(r.sweep))) && Number.isInteger(r.bambuLinks) && r.bambuLinks >= 0, `${JSON.stringify(hOut)} ${JSON.stringify(r)}`);
if (hOut.private) ok('a private site tells a stranger nothing of its inner state', Object.keys(hOut).sort().join() === 'configured,db,mail,ok,private,stand,user', JSON.stringify(hOut));
r = await A('/health'); ok('health with a session shows the account and whether it has a password', r.s === 200 && r.j.user?.email === 'werkbank-test2@example.com' && r.j.user.hasPassword === true, JSON.stringify(r.j));
// the operator's line for the privacy page (`contact` in config.php): one line of text, empty when none is entered; a private site keeps it for members
ok('health tells a member the contact line of the operator', typeof r.j.contact === 'string' && r.j.contact.length <= 200 && !/[\u0000-\u001f]/.test(r.j.contact) && (!hOut.private || hOut.contact === undefined), `${JSON.stringify(r.j.contact)} ${JSON.stringify(hOut.contact)}`);
let f1 = await up(cookieB, png, 'Foto ä.png'); ok('editor uploads a picture', f1.s === 200 && f1.j.image === true && /^\/api\/files\/[a-f0-9]{32}$/.test(f1.j.url ?? ''), JSON.stringify(f1));
let g = await get(cookieA, f1.j.url); ok('member reads the same bytes inline', g.s === 200 && g.type === 'image/png' && g.buf.equals(png) && g.disp.startsWith('inline'), `${g.s} ${g.type} ${g.disp}`);
g = await get(cookieC, f1.j.url); ok('stranger cannot read the file', g.s === 404, String(g.s));
g = await get('', f1.j.url); ok('no file without a session', g.s === 401, String(g.s));
const f2 = await up(cookieB, Buffer.from('<html><script>alert(1)</script></html>'), 'böse.html'); g = await get(cookieA, f2.j.url ?? '/x');
ok('other files only as a download', f2.s === 200 && f2.j.image === false && g.type === 'application/octet-stream' && g.disp.startsWith('attachment'), `${f2.s} ${g.type} ${g.disp}`);
r = await up(cookieC, png, 'x.png'); ok('stranger cannot upload', r.s === 404, String(r.s));
r = await up(cookieB, Buffer.alloc(0), 'leer.bin'); ok('empty file refused', r.s === 400, String(r.s));
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'projects', id: 'p-3', value: { id: 'p-3', files: [{ id: 'f', dataUrl: f1.j.url }, { id: 'g', url: f2.j.url }] } }] } }); ok('entry may point to stored files', r.s === 200, JSON.stringify(r.j));
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'projects', id: 'p-4', value: { id: 'p-4', files: [{ id: 'g', url: 'https://example.org/x.stl' }] } }] } }); ok('foreign file address refused', r.s === 400, String(r.s));
r = await C(`/files/${f2.j.url.split('/').pop()}/delete`, { json: {} }); ok('stranger cannot delete a file', r.s === 404, String(r.s));
r = await B(`/files/${f2.j.url.split('/').pop()}/delete`, { json: {} }); g = await get(cookieA, f2.j.url); ok('a file an entry points to is not deleted', r.s === 409 && r.j.kind === 'in_use' && g.s === 200, `${r.s} ${JSON.stringify(r.j)} ${g.s}`);
r = await B(`/workshops/${W}/files/usage`); ok('member sees the used space', r.s === 200 && r.j.used === png.length + 38 && r.j.quota === 500 * 1024 * 1024, JSON.stringify(r.j));
r = await C(`/workshops/${W}/files/usage`); ok('stranger does not see the used space', r.s === 404, String(r.s));
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'projects', id: 'p-3', value: { id: 'p-3', files: [{ id: 'f', dataUrl: f1.j.url }] } }] } }); // f2 is no longer in p-3
r = await A(`/files/${f2.j.url.split('/').pop()}/delete`, { json: {} }); g = await get(cookieA, f2.j.url); ok('nobody deletes at once what somebody else stored, the owner neither: it waits for the clean-up', r.s === 404 && g.s === 200, `${r.s} ${g.s}`);
r = await B(`/files/${f2.j.url.split('/').pop()}/delete`, { json: {} }); g = await get(cookieA, f2.j.url); ok('who has just stored a file no entry points to deletes it', r.s === 200 && g.s === 404, `${r.s} ${g.s}`);
// clean-up of files nobody points to (test variant: the owner starts it, without the waiting time); f1 stays in p-3 all the time
const sweep = (who) => who(`/workshops/${W}/files/sweep`, { json: {} }); const f3 = await up(cookieB, Buffer.concat([png, Buffer.from('x')]), 'weg.png');
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'projects', id: 'p-5', value: { id: 'p-5', files: [{ id: 'f', dataUrl: f3.j.url }] } }] } }); const sw0 = await sweep(B); ok('only the owner starts the clean-up', r.s === 200 && sw0.s === 403, `${r.s} ${sw0.s}`);
let sw = await sweep(A); g = await get(cookieA, f3.j.url); ok('clean-up keeps files an entry points to', sw.s === 200 && sw.j.removed === 0 && sw.j.used === 2 * png.length + 1 && g.s === 200 && (await get(cookieA, f1.j.url)).s === 200, `${JSON.stringify(sw.j)} ${g.s}`);
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'projects', id: 'p-5', value: null }] } }); sw = await sweep(A); g = await get(cookieA, f3.j.url); ok('clean-up removes a file nobody points to', r.s === 200 && sw.s === 200 && sw.j.removed === 1 && g.s === 404, `${JSON.stringify(sw.j)} ${g.s}`);
ok('the used space shrinks, the other file stays', sw.j.used === png.length && (await get(cookieA, f1.j.url)).s === 200, JSON.stringify(sw.j));
// text leaves packed (Brotli or gzip, as the request takes it); pictures, stored files and the live channel leave as they are.
// Behind a CDN the coding may be another one and small answers may be packed as well, so those two points only count on a local server.
const local = /\/\/(localhost|127\.0\.0\.1)[:/]/.test(H + '/'); const web = (path, headers = {}, method = 'GET') => fetch(H + path, { method, headers: { Cookie: cookieA, ...headers } }); const enc = (x) => x.headers.get('content-encoding') ?? '';
r = await A(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'tasks', id: 't-lang', value: { id: 't-lang', title: 'Lange Notiz', note: 'Schicht um Schicht. '.repeat(200) } }] } });
const itemsOf = `/api/workshops/${W}/items?since=0`; const jBr = await web(itemsOf, { 'Accept-Encoding': 'br' }), jGz = await web(itemsOf, { 'Accept-Encoding': 'gzip' }), jNo = await web(itemsOf, { 'Accept-Encoding': 'identity' });
const tBr = await jBr.text(), tGz = await jGz.text(), tNo = await jNo.text();
ok('a larger JSON answer leaves packed and reads the same', r.s === 200 && (local ? enc(jBr) === 'br' && enc(jGz) === 'gzip' : enc(jBr) !== '' && enc(jGz) !== '') && enc(jNo) === '' && tNo.length > 4000 && tBr === tNo && tGz === tNo && /accept-encoding/i.test(jBr.headers.get('vary') ?? '') && JSON.parse(tBr).items.some((i) => i.id === 't-lang'), `${enc(jBr)} ${enc(jGz)} ${enc(jNo)} ${tBr.length} ${tGz.length} ${tNo.length} ${jBr.headers.get('vary')}`);
const small = await web('/api/auth/me', { 'Accept-Encoding': 'br, gzip' }); ok('a small answer stays as it is', small.status === 200 && (!local || enc(small) === '') && (await small.json()).user?.id === idA, enc(small));
const page = await (await web('/', { 'Accept-Encoding': 'identity' })).text(); const script = /\/assets\/index-[\w-]+\.js/.exec(page)?.[0] ?? '/kein-skript';
const sNo = await web(script, { 'Accept-Encoding': 'identity' }), sBr = await web(script, { 'Accept-Encoding': 'br, gzip' }); const sText = await sNo.text(), sBrText = await sBr.text();
ok('the program leaves packed, with its type, and reads the same', sNo.status === 200 && sBr.status === 200 && enc(sNo) === '' && (local ? enc(sBr) === 'br' : enc(sBr) !== '') && sText.length > 10000 && sBrText === sText && /javascript/.test(sBr.headers.get('content-type') ?? '') && /accept-encoding/i.test(sBr.headers.get('vary') ?? '') && (!local || Number(sBr.headers.get('content-length')) < sText.length / 2), `${sNo.status} ${sBr.status} ${enc(sBr)} ${sBr.headers.get('content-length')} of ${sText.length}`);
if (local) { // (a CDN answers these three from its own store)
  const sHead = await web(script, { 'Accept-Encoding': 'br' }, 'HEAD'); ok('HEAD tells the same as GET, without a body', sHead.status === 200 && enc(sHead) === 'br' && sHead.headers.get('content-length') === sBr.headers.get('content-length') && sHead.headers.get('etag') === sBr.headers.get('etag') && (await sHead.text()) === '', `${sHead.status} ${enc(sHead)} ${sHead.headers.get('content-length')}`);
  // asked the way a browser's own store asks: fetch would add "Cache-Control: no-cache" to a request that names If-None-Match, and the server then rightly sends the whole answer
  const { get: bareGet } = await import('node:http'); const bare = (path, headers) => new Promise((done, bad) => { bareGet(H + path, { headers: { Cookie: cookieA, ...headers } }, (x) => { let n = 0; x.on('data', (c) => { n += c.length; }); x.on('end', () => done({ status: x.statusCode, h: x.headers, bytes: n })); }).on('error', bad); });
  const s304 = await bare(script, { 'Accept-Encoding': 'br', 'If-None-Match': sBr.headers.get('etag') ?? '' }), sOther = await bare(script, { 'Accept-Encoding': 'gzip', 'If-None-Match': sBr.headers.get('etag') ?? '' });
  ok('"not changed" for the packed answer, but not for the other coding', s304.status === 304 && s304.bytes === 0 && s304.h['content-encoding'] === undefined && s304.h.etag === sBr.headers.get('etag') && sOther.status === 200 && sOther.h['content-encoding'] === 'gzip' && sOther.h.etag !== sBr.headers.get('etag') && sNo.headers.get('etag') !== sBr.headers.get('etag'), `${s304.status} ${s304.h['content-encoding']} ${sOther.status} ${sOther.h['content-encoding']}`);
  const sPart = await web(script, { 'Accept-Encoding': 'br', Range: 'bytes=10-109' }); ok('a range comes from the plain bytes', sPart.status === 206 && enc(sPart) === '' && (await sPart.text()) === sText.slice(10, 110) && /^bytes 10-109\//.test(sPart.headers.get('content-range') ?? ''), `${sPart.status} ${enc(sPart)} ${sPart.headers.get('content-range')}`);
}
const pic = await web('/icons/icon-192.png', { 'Accept-Encoding': 'br, gzip' }), stored = await web(f1.j.url, { 'Accept-Encoding': 'br, gzip' });
ok('pictures and stored files leave as they are', pic.status === 200 && enc(pic) === '' && (await pic.arrayBuffer()).byteLength > 1000 && stored.status === 200 && enc(stored) === '' && Buffer.from(await stored.arrayBuffer()).equals(png), `${pic.status} ${enc(pic)} ${stored.status} ${enc(stored)}`);
const acLive = new AbortController(); const liveBr = await fetch(`${H}/api/workshops/${W}/events`, { headers: { Cookie: cookieA, 'Accept-Encoding': 'br, gzip' }, signal: acLive.signal }); const first = await Promise.race([liveBr.body.getReader().read().then((x) => new TextDecoder().decode(x.value ?? new Uint8Array())), new Promise((res) => setTimeout(() => res('nothing within 5 s'), 5000))]); acLive.abort();
ok('the live channel is never packed and speaks at once', liveBr.status === 200 && enc(liveBr) === '' && /^text\/event-stream/.test(liveBr.headers.get('content-type') ?? '') && first.includes('"hello":true'), `${liveBr.status} ${enc(liveBr)} ${first.slice(0, 60)}`);
// Two people, one entry. With `base` (the revision of the workshop the sender has loaded up to) a change to an entry somebody else
// wrote after that revision is not stored but named (`conflicts`, with what is stored), the rest of the request is stored as ever.
// A is the one who has not loaded yet (offline for a while, or inside the moment before the push), B the one who was faster.
{
  const send = (who, body) => who(`/workshops/${W}/ops`, { json: body }); const whole = async (who = A) => (await who(`/workshops/${W}/items?since=0`)).j;
  const pj = (id, value) => ({ coll: 'projects', id, value }), tk = (id, value) => ({ coll: 'tasks', id, value });
  const haus = { id: 'p-haus', name: 'Gartenhaus', note: '', files: [] };
  r = await send(A, { client: 'a', ops: [pj('p-haus', haus), tk('t-haus', { id: 't-haus', title: 'Dach' }), tk('t-weg', { id: 't-weg', title: 'Zaun' })] }); const base0 = r.j.rev; // what both have loaded
  r = await B(`/workshops/${W}/items?since=0`); const byOf = (id) => r.j.items.find((i) => i.id === id)?.by;
  ok('each entry says who wrote it last', r.s === 200 && r.j.items.length > 3 && r.j.items.every((i) => Number.isInteger(i.by)) && byOf('p-haus') === idA && byOf('t-haus') === idA && byOf('p-3') === idB && byOf('p-1') === idB, JSON.stringify(r.j.items.map((i) => [i.id, i.by])));
  const hausB = { ...haus, name: 'Gartenhaus (Mara)', note: 'Fenster gemessen' };
  r = await send(B, { client: 'b', base: base0, ops: [pj('p-haus', hausB)] }); const rev1 = r.j.rev;
  ok('with base, a change to an entry nobody else touched is stored and the answer names no conflicts', r.s === 200 && r.j.ok === true && rev1 === base0 + 1 && r.j.kept === false && !('conflicts' in r.j), JSON.stringify(r.j));
  const hausA = { ...haus, name: 'Gartenhaus (Elias)' };
  r = await send(A, { client: 'a', base: base0, ops: [pj('p-haus', hausA), tk('t-haus', { id: 't-haus', title: 'Dach decken' }), tk('t-neu', { id: 't-neu', title: 'Neu von A' })] }); const rev2 = r.j.rev;
  ok('the later change to the same entry is named as a conflict, with what is stored, its revision and its writer', r.s === 200 && r.j.ok === true && r.j.conflicts?.length === 1 && JSON.stringify(r.j.conflicts[0]) === JSON.stringify({ coll: 'projects', id: 'p-haus', rev: rev1, value: hausB, by: idB }), JSON.stringify(r.j));
  let now = await whole(A); let at = (id) => now.items.find((i) => i.id === id) ?? null;
  ok('the conflicting change is not stored', JSON.stringify(at('p-haus')?.value) === JSON.stringify(hausB) && at('p-haus').rev === rev1 && at('p-haus').by === idB, JSON.stringify(at('p-haus')));
  ok('the rest of the request is stored, in one new revision', rev2 === rev1 + 1 && now.rev === rev2 && at('t-haus')?.value.title === 'Dach decken' && at('t-haus').rev === rev2 && at('t-neu')?.value.title === 'Neu von A' && at('t-neu').by === idA, JSON.stringify([rev2, now.rev, at('t-haus'), at('t-neu')]));
  const seen = ev.length; r = await send(A, { client: 'a', base: base0, ops: [pj('p-haus', hausA)] }); await new Promise((x) => setTimeout(x, 700)); now = await whole(A);
  ok('if every change conflicts nothing is written: the current revision comes back, no new one, nothing on the live channel', r.s === 200 && r.j.ok === true && r.j.rev === rev2 && r.j.conflicts?.length === 1 && now.rev === rev2 && JSON.stringify(at('p-haus').value) === JSON.stringify(hausB) && ev.some((e) => e.rev === rev2) && !ev.slice(seen).some((e) => e.rev), JSON.stringify([r.j, now.rev, ev.slice(seen)]));
  r = await A(`/workshops/${W}/items?since=${base0}`); const pulled = r.j.items.find((i) => i.id === 'p-haus');
  ok('a pull says who wrote what arrived', r.s === 200 && pulled?.by === idB && pulled.rev === rev1 && r.j.items.find((i) => i.id === 't-neu')?.by === idA, JSON.stringify(r.j.items.map((i) => [i.id, i.rev, i.by])));
  const merged = { ...hausB, name: 'Gartenhaus (Elias)' }; r = await send(A, { client: 'a', base: rev2, ops: [pj('p-haus', merged)] }); const rev3 = r.j.rev; now = await whole(B);
  ok('after loading (base = the revision loaded), the merged entry is stored', r.s === 200 && !('conflicts' in r.j) && rev3 === rev2 + 1 && JSON.stringify(at('p-haus').value) === JSON.stringify(merged) && at('p-haus').by === idA, JSON.stringify([r.j, at('p-haus')]));
  // the same value is no conflict (B and A typed the same): nothing is stored for it, whatever the order of the fields
  r = await send(B, { client: 'b', base: rev3, ops: [pj('p-haus', { ...merged, note: 'gleich' })] }); const rev4 = r.j.rev;
  r = await send(A, { client: 'a', base: rev3, ops: [pj('p-haus', { files: [], note: 'gleich', name: merged.name, id: 'p-haus' })] }); now = await whole(A);
  ok('a change that equals the newer stored entry is no conflict and stores nothing; kept tells the sender to load', r.s === 200 && r.j.ok === true && !('conflicts' in r.j) && r.j.kept === true && r.j.rev === rev4 && now.rev === rev4 && at('p-haus').rev === rev4 && at('p-haus').by === idB, JSON.stringify([r.j, rev4, at('p-haus')]));
  // without base everything is as it was: the later one replaces the earlier one
  r = await send(B, { client: 'b', ops: [pj('p-haus', { ...merged, note: 'ohne base, B' })] }); const r5 = await send(A, { client: 'a', ops: [pj('p-haus', { ...merged, note: 'ohne base, A' })] }); const r5n = await send(B, { client: 'b', base: null, ops: [pj('p-haus', { ...merged, note: 'base null, B' })] }); now = await whole(A);
  ok('without base (or base null) the later change replaces the earlier one, as before', r.s === 200 && r5.s === 200 && r5n.s === 200 && !('conflicts' in r5.j) && !('conflicts' in r5n.j) && r5.j.rev === r.j.rev + 1 && r5n.j.rev === r5.j.rev + 1 && at('p-haus').value.note === 'base null, B' && at('p-haus').by === idB, JSON.stringify([r.j, r5.j, r5n.j, at('p-haus')]));
  const rev5 = r5n.j.rev; const bad = await Promise.all([-1, 1.5, '3', true, [rev5], {}].map((b) => send(A, { client: 'a', base: b, ops: [pj('p-haus', { ...merged, note: 'falsche base' })] }))); now = await whole(A);
  ok('a base that is no whole number from 0 is refused and nothing is stored', bad.every((x) => x.s === 400 && x.j.ok === false) && now.rev === rev5 && at('p-haus').value.note === 'base null, B', JSON.stringify(bad.map((x) => x.s)));
  // deleting against a newer change, changing against a newer deletion, deleting what is deleted
  r = await send(B, { client: 'b', base: rev5, ops: [tk('t-haus', { id: 't-haus', title: 'Dach decken, Rinne' }), tk('t-weg', null)] }); const rev6 = r.j.rev;
  r = await send(A, { client: 'a', base: rev5, ops: [tk('t-haus', null)] }); now = await whole(A);
  ok('a deletion against a newer change conflicts and the entry stays', r.s === 200 && r.j.conflicts?.length === 1 && r.j.conflicts[0].id === 't-haus' && r.j.conflicts[0].value?.title === 'Dach decken, Rinne' && r.j.conflicts[0].rev === rev6 && r.j.rev === rev6 && at('t-haus')?.value.title === 'Dach decken, Rinne', JSON.stringify([r.j, at('t-haus')]));
  r = await send(A, { client: 'a', base: rev5, ops: [tk('t-weg', { id: 't-weg', title: 'Zaun streichen' })] }); now = await whole(A);
  ok('a change against a newer deletion conflicts with value null and the entry stays deleted', r.s === 200 && r.j.conflicts?.length === 1 && r.j.conflicts[0].id === 't-weg' && r.j.conflicts[0].value === null && r.j.conflicts[0].rev === rev6 && r.j.conflicts[0].by === idB && at('t-weg') === null && now.rev === rev6, JSON.stringify([r.j, at('t-weg')]));
  r = await send(A, { client: 'a', base: rev5, ops: [tk('t-weg', null)] }); const gone6 = (await A(`/workshops/${W}/items?since=${rev5}`)).j.items.find((i) => i.id === 't-weg');
  ok('deleting what somebody else deleted meanwhile is no conflict and stores nothing', r.s === 200 && !('conflicts' in r.j) && r.j.kept === true && r.j.rev === rev6 && gone6?.value === null && gone6.rev === rev6 && gone6.by === idB, JSON.stringify([r.j, gone6]));
  // an entry that does not exist yet never conflicts; the own settings never do (only their owner writes them)
  r = await send(A, { client: 'a', base: 0, ops: [tk('t-frisch', { id: 't-frisch', title: 'Frisch' }), { coll: 'settings', id: `u${idA}`, value: { theme: 'dunkel', userName: 'A mit base' } }] }); now = await whole(A);
  ok('a new entry and the own settings never conflict, however old the base', r.s === 200 && !('conflicts' in r.j) && r.j.rev === rev6 + 1 && at('t-frisch')?.value.title === 'Frisch' && now.items.find((i) => i.coll === 'settings')?.value.userName === 'A mit base' && now.items.find((i) => i.coll === 'settings').by === idA, JSON.stringify([r.j, now.items.filter((i) => i.coll === 'settings')]));
  const rev7 = r.j.rev;
  // "a booked print stays booked" comes first: the sleeping device's old copy is replaced by the stored booking as before (kept, a new revision), and that is no conflict
  const druck = { id: 'pr-k', projectId: 'p-haus', status: 'laeuft', booked: false };
  r = await send(A, { client: 'a', base: rev7, ops: [{ coll: 'prints', id: 'pr-k', value: druck }] }); const rev8 = r.j.rev;
  r = await send(B, { client: 'b', base: rev8, ops: [{ coll: 'prints', id: 'pr-k', value: { ...druck, status: 'fertig', booked: true, result: 'ok' } }] }); const rev9 = r.j.rev;
  r = await send(A, { client: 'a', base: rev8, ops: [{ coll: 'prints', id: 'pr-k', value: { ...druck, note: 'alter Stand' } }, tk('t-frisch', { id: 't-frisch', title: 'Frisch, weiter' })] }); now = await whole(A);
  ok('a booked print stays booked, with base as without: kept, stored as ever, never a conflict', r.s === 200 && r.j.kept === true && !('conflicts' in r.j) && r.j.rev === rev9 + 1 && at('pr-k')?.value.booked === true && at('pr-k').value.result === 'ok' && at('pr-k').value.note === undefined && at('pr-k').rev === rev9 + 1 && at('t-frisch').value.title === 'Frisch, weiter', JSON.stringify([r.j, at('pr-k')]));
  r = await send(A, { client: 'a', base: rev8, ops: [{ coll: 'prints', id: 'pr-k', value: { ...druck, status: 'fertig', booked: true, result: 'fehl' } }] }); now = await whole(A);
  ok('a second, different booking of the same print is a conflict and the first one stays', r.s === 200 && r.j.kept === false && r.j.conflicts?.length === 1 && r.j.conflicts[0].value?.result === 'ok' && r.j.conflicts[0].value.booked === true && at('pr-k').value.result === 'ok', JSON.stringify([r.j, at('pr-k')]));
  // The column of the id compares without case: "P-HAUS" is the row "p-haus". Such a change must not slip past the check and replace
  // the newer entry. (On a database that tells the two apart it is simply another entry, and the first one is untouched as well.)
  const rev10 = (await whole(A)).rev; r = await send(B, { client: 'b', base: rev10, ops: [pj('p-haus', { ...merged, note: 'klein geschrieben' })] });
  r = await send(A, { client: 'a', base: rev10, ops: [pj('P-HAUS', { ...merged, id: 'P-HAUS', note: 'GROSS' })] }); now = await whole(A);
  ok('an id that differs only in case does not slip past: the newer entry is not replaced', r.s === 200 && at('p-haus')?.value.note === 'klein geschrieben' && ((r.j.conflicts?.length === 1 && r.j.conflicts[0].id === 'P-HAUS' && r.j.conflicts[0].value?.note === 'klein geschrieben' && r.j.rev === rev10 + 1) || (!('conflicts' in r.j) && at('P-HAUS')?.value.note === 'GROSS')), JSON.stringify([r.j, at('p-haus'), at('P-HAUS')]));
  // two requests at the same moment, both with the same base: one is stored, the other is told (the rows are read locked, inside the transaction)
  let races = 0, clean1 = 0; const fails = [];
  for (let i = 0; i < 6; i++) {
    const b = (await whole(A)).rev; const va = { ...merged, note: `Rennen ${i} A` }, vb = { ...merged, note: `Rennen ${i} B` };
    const [ra, rb] = await Promise.all([send(A, { client: 'a', base: b, ops: [pj('p-haus', va)] }), send(B, { client: 'b', base: b, ops: [pj('p-haus', vb)] })]); now = await whole(A); races += 1;
    const lost = ra.j.conflicts ? ra : rb.j.conflicts ? rb : null, won = lost === ra ? rb : ra; const wonValue = lost === ra ? vb : va;
    if (ra.s === 200 && rb.s === 200 && lost && !('conflicts' in won.j) && won.j.rev === b + 1 && lost.j.rev === b + 1 && now.rev === b + 1 && JSON.stringify(lost.j.conflicts[0].value) === JSON.stringify(wonValue) && lost.j.conflicts[0].rev === b + 1 && JSON.stringify(at('p-haus').value) === JSON.stringify(wonValue)) clean1 += 1; else fails.push([ra.j, rb.j, now.rev]);
  }
  ok('two changes to one entry at the same moment: exactly one is stored, the other is named as a conflict', races === 6 && clean1 === 6, JSON.stringify(fails).slice(0, 600));
}
// printers through the Bambu cloud: only the rights, no real sign-in
r = await B(`/workshops/${W}/bambu`); ok('member sees the printer link status', r.s === 200 && r.j.linked === false && r.j.canManage === false && r.j.status === 'aus', JSON.stringify(r.j));
r = await B(`/workshops/${W}/bambu/login`, { json: { account: 'x@example.com', password: 'x' } }); ok('only the owner may link printers', r.s === 403, String(r.s));
r = await A(`/workshops/${W}/bambu/login`, { json: { account: 'keine-adresse', password: 'x' } }); ok('link needs a valid account address', r.s === 400 || r.s === 503, String(r.s));
r = await A(`/workshops/${W}/members/${idB}`, { json: { role: 'reader' } }); ok('A makes B a reader', r.s === 200);
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'tasks', id: 't-2', value: { id: 't-2', title: 'x' } }] } }); ok('reader cannot write', r.s === 403 && r.j.kind === 'forbidden', JSON.stringify(r.j));
// the reader rule is the same with `base`: nothing but the own settings, and those never conflict
r = await B(`/workshops/${W}/ops`, { json: { base: 0, ops: [{ coll: 'tasks', id: 't-2', value: { id: 't-2', title: 'x' } }] } }); const rdSet = await B(`/workshops/${W}/ops`, { json: { base: 0, ops: [{ coll: 'settings', id: `u${idB}`, value: { theme: 'dunkel', userName: 'B mit base' } }] } });
const rdBad = await B(`/workshops/${W}/ops`, { json: { base: 'x', ops: [{ coll: 'tasks', id: 't-2', value: { id: 't-2', title: 'x' } }] } }); const rdBack = (await B(`/workshops/${W}/items?since=0`)).j;
ok('with base a reader still writes nothing but the own settings', r.s === 403 && r.j.kind === 'forbidden' && rdBad.s === 403 && rdBad.j.kind === 'forbidden' && rdSet.s === 200 && rdSet.j.ok === true && !('conflicts' in rdSet.j) && rdBack.rev === rdSet.j.rev && rdBack.items.find((i) => i.coll === 'settings')?.value.userName === 'B mit base' && !rdBack.items.some((i) => i.id === 't-2'), JSON.stringify([r.s, rdBad.s, rdSet.j]));
// the one thing a reader may write: the own settings (look, name, place belong to the person)
const mineB = { coll: 'settings', id: `u${idB}`, value: { theme: 'hell', userName: 'B liest' } }; const asB = (ops) => B(`/workshops/${W}/ops`, { json: { ops } });
r = await asB([mineB]); const revB = r.j?.rev; ok('reader writes the own settings', r.s === 200 && r.j.ok === true && Number.isInteger(revB), JSON.stringify(r.j));
r = await asB([{ coll: 'settings', id: `u${idA}`, value: { theme: 'hell' } }]); ok('reader cannot write another member\'s settings', r.s === 403 && r.j.kind === 'forbidden', `${r.s} ${JSON.stringify(r.j)}`);
r = await asB([{ coll: 'projects', id: 'p-leser', value: { id: 'p-leser', name: 'Von einem Leser', files: [] } }]); ok('reader cannot write a project', r.s === 403 && r.j.kind === 'forbidden', `${r.s} ${JSON.stringify(r.j)}`);
r = await asB([{ ...mineB, value: { theme: 'dunkel', userName: 'geschmuggelt' } }, { coll: 'tasks', id: 't-3', value: { id: 't-3', title: 'x' } }]); ok('own settings together with anything else are refused as a whole', r.s === 403 && r.j.kind === 'forbidden', `${r.s} ${JSON.stringify(r.j)}`);
r = await asB([{ ...mineB, value: { theme: 'hell', userName: 'x'.repeat(70_000) } }]); const notList = await B(`/workshops/${W}/ops`, { json: { ops: 'kaputt' } }); ok('a reader\'s request stays small, and a broken one is "read only" as before', r.s === 403 && r.j.kind === 'forbidden' && notList.s === 403 && notList.j.kind === 'forbidden', `${r.s} ${notList.s}`);
// The limit counts bytes on the wire and the server unpacks gzip by itself: 2.9 MB of settings are 3 kB packed. A reader's packed
// body is refused unread. (Behind a CDN the answer may be another refusal; that nothing was stored is read back two lines below.)
const raw = (cookie, path, body, headers = {}) => fetch(H + '/api' + path, { method: 'POST', headers: { Origin: H, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, body }).then(async (x) => ({ s: x.status, wait: x.headers.get('retry-after'), j: await x.json().catch(() => ({})) }));
const packedB = zlib.gzipSync(JSON.stringify({ ops: [{ ...mineB, value: { theme: 'dunkel', userName: 'x'.repeat(2_900_000) } }] })); const cookieB2 = (await B('/auth/me')).cookie();
r = await raw(cookieB2, `/workshops/${W}/ops`, packedB, { 'Content-Encoding': 'gzip' }); const packedSmall = await raw(cookieB2, `/workshops/${W}/ops`, zlib.gzipSync(JSON.stringify({ ops: [{ ...mineB, value: { theme: 'dunkel', userName: 'gepackt' } }] })), { 'Content-Encoding': 'gzip' });
ok('a reader cannot pass the small limit with a packed body', packedB.length < 64 * 1024 && r.s !== 200 && packedSmall.s !== 200 && (!local || (r.s === 403 && r.j.kind === 'forbidden' && packedSmall.s === 403 && packedSmall.j.kind === 'forbidden')), `${packedB.length} bytes: ${r.s} ${JSON.stringify(r.j)} ${packedSmall.s}`);
// one change, not the same one many times: 2000 of them fit into a reader's request and were one long transaction on the workshop
r = await asB([{ ...mineB, value: { theme: 'dunkel', userName: 'doppelt' } }, { ...mineB, value: { theme: 'dunkel', userName: 'doppelt' } }]); const flood = await asB(Array.from({ length: 2000 }, () => ({ coll: 'settings', id: `u${idB}` })));
ok('a reader sends the own settings once, not many times in one request', r.s === 403 && r.j.kind === 'forbidden' && flood.s === 403 && flood.j.kind === 'forbidden', `${r.s} ${flood.s} ${JSON.stringify(flood.j)}`);
r = await B(`/workshops/${W}/items?since=0`); const setB = r.j.items.filter((i) => i.coll === 'settings');
ok('the reader reads the own settings back, the refused changes left nothing', r.s === 200 && r.j.role === 'reader' && r.j.rev === revB && setB.length === 1 && setB[0].id === `u${idB}` && setB[0].value.userName === 'B liest' && setB[0].value.theme === 'hell' && !r.j.items.some((i) => i.id === 't-3' || i.id === 't-2' || i.id === 'p-leser'), JSON.stringify(setB).slice(0, 200) + ` rev ${r.j.rev}/${revB}`);
r = await A(`/workshops/${W}/items?since=0`); const setA = r.j.items.filter((i) => i.coll === 'settings'); ok('the owner\'s settings are untouched and the reader\'s stay private', setA.length === 1 && setA[0].id === `u${idA}` && setA[0].value.theme === 'dunkel', JSON.stringify(setA).slice(0, 200));
r = await up(cookieB, png, 'y.png'); ok('reader cannot upload', r.s === 403, String(r.s));
g = await get(cookieB, f1.j.url); ok('reader can still read files', g.s === 200, String(g.s));
r = await B(`/workshops/${W}/invites`, { json: { email: mailC } }); ok('reader cannot invite', r.s === 403, String(r.s));
r = await A(`/workshops/${W}/members`); ok('member list', r.s === 200 && r.j.members.length === 2 && r.j.members[0].role === 'owner', JSON.stringify(r.j).slice(0, 160));
r = await B(`/workshops/${W}/members/${idB}/remove`, { json: {} }); ok('B leaves', r.s === 200);
r = await B(`/workshops/${W}/items?since=0`); ok('after leaving no access', r.s === 404, String(r.s));
await new Promise((r) => setTimeout(r, 1500)); ac.abort(); await liveP;
ok('live channel delivered the changes', ev.some((e) => e.hello) && ev.filter((e) => e.rev).length >= 3 && ev.some((e) => e.members), JSON.stringify(ev));
// deleting a workshop wants its name and the password: an open session alone (a stolen cookie, an unlocked computer) is not enough
const weg = async (id, body) => { const x = await A(`/workshops/${id}/delete`, { json: body }); return `${x.s} ${x.j.kind ?? ''}`.trim(); }; const wName = 'Testwerkstatt ' + tag;
{ const nein = [await weg(W, {}), await weg(W, { name: wName + 'x', password: pw }), await weg(W, { name: wName }), await weg(W, { name: wName, password: 'falsch-' + tag })]; const da = (await A('/workshops')).j.workshops.some((w) => w.id === W); ok('a workshop goes only with its name and the password', nein.join() === '400 name,400 name,403 credentials,403 credentials' && da, nein.join()); }
r = await weg(W, { name: wName, password: pw }); ok('A deletes the shared workshop', r === '200', r);
r = await A('/workshops'); const personal = r.j.workshops.find((w) => w.personal); r = await A(`/workshops/${personal.id}/delete`, { json: { name: personal.name, password: pw } }); ok('personal workshop cannot be deleted', r.s === 400, String(r.s));
// deleting an account: B owns a workshop C works in; C has a file in the own personal workshop and settings in B's (C's address has had no mail yet: one mail per address in five minutes)
r = await mk()('/auth/delete', { json: { password: pw } }); ok('no deletion without a session', r.s === 401, String(r.s));
r = await B('/workshops', { json: { name: 'Von B ' + tag } }); const WB = r.j.id;
r = await B(`/workshops/${WB}/invites`, { json: { email: mailC, role: 'editor' } }); const tokC = r.j.testToken;
// the mail never came: the sheet "Werkstatt" asks what waits for the signed-in address, and takes it by the workshop
{ const [vonC, vonA, ohne] = [await C('/invites/mine'), await A('/invites/mine'), await mk()('/invites/mine')]; ok('what waits is told to the invited address alone: workshop, inviter, role, no token', vonC.s === 200 && vonC.j.invites.length === 1 && vonC.j.invites[0].id === WB && vonC.j.invites[0].workshop === 'Von B ' + tag && Object.keys(vonC.j.invites[0]).sort().join() === 'by,id,role,workshop' && vonA.j.invites.length === 0 && ohne.s === 401, JSON.stringify([vonC.j, vonA.j, ohne.s]));
  const fremd = await A('/invites/accept', { json: { workshop: WB } }), unsinn = await C('/invites/accept', { json: { workshop: 'x' } }); ok('nobody else can take it, and nonsense is refused', fremd.s === 400 && unsinn.s === 400, `${fremd.s} ${unsinn.s}`); }
r = await C('/invites/accept', { json: { workshop: WB } }); ok('C joins a workshop of B without the link', r.s === 200 && r.j.id === WB, JSON.stringify(r.j));
{ const rest = await C('/invites/mine'), noch = await C('/invites/accept', { json: { workshop: WB } }), link = await C('/invites/accept', { json: { token: tokC } }); ok('it is used up, the link with it', rest.j.invites.length === 0 && noch.s === 400 && link.s === 400, JSON.stringify([rest.j, noch.s, link.s])); }
r = await C(`/workshops/${WB}/ops`, { json: { ops: [{ coll: 'settings', id: `u${idC}`, value: { theme: 'hell' } }] } }); ok('C keeps personal settings there', r.s === 200, JSON.stringify(r.j));
r = await C('/workshops'); const PC = r.j.workshops.find((w) => w.personal).id;
const fC = await fetch(`${H}/api/workshops/${PC}/files`, { method: 'POST', headers: { Origin: H, Cookie: cookieC, 'Content-Type': 'application/octet-stream', 'X-File-Name': 'mein.png' }, body: png }).then((x) => x.json());
g = await get(cookieC, fC.url ?? '/x'); ok('C has a file in the personal workshop', g.s === 200, String(g.s));
r = await B('/auth/delete', { json: { password: 'falsch-' + tag } }); ok('deletion needs the right password', r.s === 403 && r.j.kind === 'credentials', `${r.s} ${JSON.stringify(r.j)}`);
r = await B('/auth/delete', { json: {} }); ok('deletion needs a password at all', r.s === 403 && r.j.kind === 'credentials', `${r.s} ${JSON.stringify(r.j)}`);
r = await B('/auth/delete', { json: { password: pw } }); ok('refused while others work in a workshop of the account', r.s === 409 && r.j.kind === 'owner' && r.j.error.includes('Von B ' + tag), `${r.s} ${JSON.stringify(r.j)}`);
r = await B('/auth/me'); ok('a refused deletion leaves the account signed in', r.s === 200 && r.j.user?.email === mailB, JSON.stringify(r.j));
r = await C('/auth/delete', { json: { password: pw } }); ok('a member deletes the own account', r.s === 200 && r.j.ok === true && !/wb_session=[a-f0-9]{64}/.test(r.cookie()), `${r.s} ${JSON.stringify(r.j)} ${r.cookie()}`);
g = await get(cookieC, fC.url ?? '/x'); r = await fetch(H + '/api/auth/me', { headers: { Cookie: cookieC } }).then((x) => x.json()); ok('the old session and the file are gone', g.s === 401 && r.user === null, `${g.s} ${JSON.stringify(r)}`);
r = await mk()('/auth/login', { json: { email: mailC, password: pw } }); ok('the deleted account cannot sign in', r.s === 401, String(r.s));
r = await B(`/workshops/${WB}/members`); ok('the membership left with the account', r.s === 200 && r.j.members.length === 1 && r.j.members[0].role === 'owner', JSON.stringify(r.j).slice(0, 200));
// A deletion never makes a row: with made-up ids an account could fill the table with empty rows no tidying up removes.
{ r = await A('/workshops', { json: { name: 'Leer ' + tag } }); const L = r.j.id; const ops = (list, more = {}) => A(`/workshops/${L}/ops`, { json: { client: 'l', ops: list, ...more } }); const seit = async (n) => (await A(`/workshops/${L}/items?since=${n}`)).j.items.map((x) => `${x.id}:${x.value === null ? 'weg' : 'da'}`).sort().join(' ');
  const nie = Array.from({ length: 50 }, (_, i) => ({ coll: 'tasks', id: `nie${i}`, value: null })); await ops([{ coll: 'tasks', id: 'da', value: { id: 'da', title: 'x' } }]); const vorher = (await A(`/workshops/${L}/items?since=0`)).j.rev;
  const r1 = await ops(nie), r2 = await ops(nie, { base: 0 }); const leer = await seit(vorher); r = await ops([{ coll: 'tasks', id: 'da', value: null }, { coll: 'tasks', id: 'kurz', value: { id: 'kurz', title: 'x' } }, { coll: 'tasks', id: 'kurz', value: null }]); const danach = await seit(vorher);
  ok('deleting what never was leaves no row, a real deletion is told to the other devices', r1.s === 200 && r2.s === 200 && leer === '' && r.s === 200 && danach === 'da:weg kurz:weg', JSON.stringify([r1.s, r2.s, leer, danach])); await weg(L, { name: 'Leer ' + tag, password: pw }); }
// How much one workshop holds (server/workshops.js, LIMITS). 50 000 entries are too many to write in a test: ws-lokal.sh starts the
// server with a small number (WB_MAX_ENTRIES), without it this part is left out. The reckoning itself: scripts/ws-grenze-test.mjs.
const voll = Number(process.env.WB_MAX_ENTRIES) || 0;
if (voll && voll <= 2000) {
  r = await A('/workshops', { json: { name: 'Voll ' + tag } }); const V = r.j.id; const auf = (n, ab = 0, name = 'x') => Array.from({ length: n }, (_, i) => ({ coll: 'tasks', id: `t${ab + i}`, value: { id: `t${ab + i}`, title: name } }));
  const ops = (list) => A(`/workshops/${V}/ops`, { json: { client: 'v', ops: list } }); const zahl = async () => (await A(`/workshops/${V}/items?since=0`)).j.items.length;
  r = await ops(auf(voll - 1)); ok('a workshop takes entries up to its limit', r.s === 200, JSON.stringify(r.j));
  r = await ops(auf(3, voll - 1)); ok('one more than the limit is refused and named, nothing of the change is stored', r.s === 413 && r.j.kind === 'full' && r.j.coll === 'tasks' && r.j.id === `t${voll}` && /voll/.test(r.j.error) && await zahl() === voll - 1, `${r.s} ${JSON.stringify(r.j)}`);
  r = await ops([...auf(1, voll - 1), ...auf(5, 0, 'geändert')]); ok('the last free place is taken, and changing entries goes on', r.s === 200 && await zahl() === voll, JSON.stringify(r.j));
  r = await ops(auf(5, 5, 'auch noch')); ok('a full workshop can still be changed', r.s === 200, JSON.stringify(r.j));
  r = await ops([{ coll: 'tasks', id: 't0', value: null }, { coll: 'tasks', id: 'neu', value: { id: 'neu', title: 'neu' } }]); ok('deleting makes room', r.s === 200 && await zahl() === voll, JSON.stringify(r.j));
  await weg(V, { name: 'Voll ' + tag, password: pw });
}
// Deleted entries leave an empty row for the browsers that missed the deletion. Made and deleted on purpose they filled the workshop until
// nobody could add anything; now the oldest rows give way, and a browser from before them is told to load anew.
const reihen = Number(process.env.WB_MAX_ROWS) || 0;
if (reihen && reihen <= 4000 && voll) {
  r = await A('/workshops', { json: { name: 'Leere Zeilen ' + tag } }); const L = r.j.id; const send = (list) => A(`/workshops/${L}/ops`, { json: { client: 'l', ops: list } });
  const n = Math.min(250, voll - 10); let bad = 0, first = 0;
  for (let i = 0; i * n < reihen * 1.5; i++) { const ids = Array.from({ length: n }, (_, k) => `x${i}-${k}`); r = await send(ids.map((id) => ({ coll: 'tasks', id, value: { id, title: 'x' } }))); if (r.s !== 200) bad += 1; r = await send(ids.map((id) => ({ coll: 'tasks', id, value: null }))); if (r.s !== 200) bad += 1; first ||= r.j.rev; }
  ok('making and deleting entries without end never locks a workshop', bad === 0, `${bad} refused`);
  const jetzt = r.j.rev; const alt = await A(`/workshops/${L}/items?since=${first - 1}`); const neu = await A(`/workshops/${L}/items?since=${jetzt - 1}`); const ganz = await A(`/workshops/${L}/items?since=0`);
  ok('a browser from before the removed rows is told to start over', alt.s === 404 && alt.j.kind === 'reload', `${alt.s} ${JSON.stringify(alt.j).slice(0, 120)}`);
  ok('a browser that is up to date still hears of deletions, one at a time', neu.s === 200 && neu.j.items.length === n && neu.j.items.every((i) => i.value === null), `${neu.s} ${neu.j.items?.length}`);
  const spaet = await A(`/workshops/${L}/ops`, { json: { client: 'l', base: first - 1, ops: [{ coll: 'tasks', id: 'x0-0', value: { id: 'x0-0', title: 'doch' } }] } }), nun = await A(`/workshops/${L}/ops`, { json: { client: 'l', base: jetzt, ops: [{ coll: 'tasks', id: 'neu', value: { id: 'neu', title: 'x' } }, { coll: 'tasks', id: 'neu', value: null }] } });
  ok('changing an entry from before the removed rows: named as deleted, not made anew without a word', spaet.s === 200 && spaet.j.conflicts?.[0]?.id === 'x0-0' && spaet.j.conflicts[0].value === null && spaet.j.rev === jetzt && nun.s === 200 && !nun.j.conflicts, JSON.stringify([spaet.j, nun.j]));
  ok('the whole workshop loads without the deleted entries', ganz.s === 200 && ganz.j.items.length === 0 && ganz.j.rev === jetzt, `${ganz.s} ${ganz.j.items?.length}`);
  await weg(L, { name: 'Leere Zeilen ' + tag, password: pw });
}
// eight answers with a whole workshop at once per account: each can be 40 MB and waits in memory until it is taken
{
  const cookie = (await A('/auth/me')).cookie(); const P = (await A('/workshops')).j.workshops[0].id; const open = await Promise.all(Array.from({ length: 30 }, () => fetch(`${H}/api/workshops/${P}/items?since=0`, { headers: { Cookie: cookie } }).then(async (x) => { await x.arrayBuffer(); return x.status; })));
  const bis = (await A(`/workshops/${P}/ops`, { json: { ops: [{ coll: 'tasks', id: 't-viele-fenster', value: { id: 't-viele-fenster', title: 'x' } }] } })).j.rev; const klein = await Promise.all(Array.from({ length: 24 }, () => A(`/workshops/${P}/items?since=${bis}`))); ok('asking for what is new is not held up: every open window asks at once after a save', klein.every((x) => x.s === 200), klein.map((x) => x.s).join());
  ok('loads at the same time: answered or told to wait, nothing else', open.every((s) => s === 200 || s === 429) && open.filter((s) => s === 200).length >= 8, open.join());
}
// Everything of a workshop as one ZIP (server/sicherung.js). B owns WB; A comes in as an editor.
{
  const { oeffneSicherung } = await import('../src/lib/sicherung.ts'); const cookie = (await B('/auth/me')).cookie(); const nimm = async (url, c = cookie) => { const x = await fetch(H + url, { headers: c ? { Cookie: c } : {} }); return { s: x.status, h: x.headers, b: Buffer.from(await x.arrayBuffer()) }; };
  const ein = await fetch(`${H}/api/workshops/${WB}/files`, { method: 'POST', headers: { Origin: H, Cookie: cookie, 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent('Größe.png') }, body: png }).then((x) => x.json()); const nr = ein.url.split('/').pop();
  await B(`/workshops/${WB}/ops`, { json: { client: 'z', ops: [{ coll: 'projects', id: 'zip', value: { id: 'zip', name: '../Hütte: <b>', files: [{ id: 'f', name: 'Größe.png', kind: 'foto', createdAt: '2026-12-30', dataUrl: ein.url }] } }] } });
  r = await B(`/workshops/${WB}/invites`, { json: { email: 'werkbank-test2@example.com', role: 'editor' } }); { const mine = await A('/invites/mine'), nimm = await A('/invites/accept', { json: { workshop: WB } }); ok('an address that was never confirmed is not told, and needs the link', mine.s === 200 && mine.j.invites.length === 0 && nimm.s === 400, `${JSON.stringify(mine.j)} ${nimm.s}`); } await A('/invites/accept', { json: { token: r.j.testToken } });
  const vor = await B(`/workshops/${WB}/backup`), andere = [await A(`/workshops/${WB}/backup`), await A(`/workshops/${WB}/backup`, { json: {} }), await mk()(`/workshops/${WB}/backup`, { json: {} })];
  ok('only the owner may take everything along', vor.s === 200 && vor.j.last === null && vor.j.files >= 1 && andere.map((x) => x.s).join() === '403,403,401', `${vor.s} ${andere.map((x) => x.s)}`);
  const liste = [await A(`/workshops/${WB}/files/list`), await B(`/workshops/${PC}/files/list`)]; ok('the list of stored files: members who may write', liste[0].s === 200 && liste[0].j.ids.includes(nr) && liste[1].s === 404, liste.map((x) => x.s).join());
  const start = () => B(`/workshops/${WB}/backup`, { json: {} }); r = await start(); const fremd = await nimm(r.j.url, (await A('/auth/me')).cookie()), ohne = await nimm(r.j.url, ''); const [z1, z2] = await Promise.all([nimm(r.j.url), nimm(r.j.url)]); const z = z1.s === 200 ? z1 : z2;
  ok('the address works once, for this session only', fremd.s === 403 && ohne.s === 401 && [z1.s, z2.s].sort().join() === '200,404', `${fremd.s} ${ohne.s} ${z1.s} ${z2.s}`);
  ok('the archive is a download nobody keeps', z.h.get('content-type') === 'application/zip' && /no-store/.test(z.h.get('cache-control')) && /^attachment; filename\*=UTF-8''[\w%.!~-]+\.zip$/.test(z.h.get('content-disposition')), JSON.stringify([...z.h]));
  const auf = await oeffneSicherung(new Blob([z.b])); const j = JSON.parse(auf.text); const bild = Buffer.from(await (await auf.dateien.get(nr).lies()).arrayBuffer());
  ok('it holds the entries and the stored picture, and the app reads it', j.version === 1 && j.projects.some((p) => p.id === 'zip') && bild.equals(png) && z.b.includes('Bilder und Dateien/_Hütte_ _b_/Größe.png'), Object.keys(j).join());
  await new Promise((x) => setTimeout(x, 300)); r = await B(`/workshops/${WB}/backup`); ok('the day of the last full backup is known', Math.abs(Date.now() - Date.parse(r.j.last?.at)) < 60_000 && r.j.last.bytes === z.b.length && !r.j.running, JSON.stringify(r.j));
  let letzte; for (let i = 0; i < 5; i++) { letzte = await start(); if (letzte.s !== 200) break; await nimm(letzte.j.url); await new Promise((x) => setTimeout(x, 150)); }
  ok('five a day', letzte.s === 429 && letzte.j.kind === 'rate', `${letzte.s} ${JSON.stringify(letzte.j)}`);
  await B(`/workshops/${WB}/members/${idA}/remove`, { json: {} });
}
// ... and nothing a member writes stops it: a name that is no text, thousands of pictures of one name, more of them than a ZIP holds.
{
  r = await A('/workshops', { json: { name: 'Zu viel ' + tag } }); const V = r.j.id; const mini = `data:image/png;base64,${png.toString('base64')}`; const { oeffneSicherung } = await import('../src/lib/sicherung.ts'); const cookie = (await A('/auth/me')).cookie(); const s = [];
  for (let k = 0; k < 4; k++) { const senden = () => A(`/workshops/${V}/ops`, { json: { client: 'v', ops: [{ coll: 'projects', id: `p${k}`, value: { id: `p${k}`, name: { toString: 1, valueOf: 1 }, createdAt: { toString: 1 }, files: Array.from({ length: 17_000 }, (_, i) => ({ id: `f${i}`, name: 'a', dataUrl: mini })) } }] } }); let a = await senden(); for (let n = 0; a.s === 429 && n < 14; n++) { await new Promise((x) => setTimeout(x, 5000)); a = await senden(); } s.push(a.s); } // (60 saves a minute per account: what ran before counts too)
  r = await A(`/workshops/${V}/backup`, { json: {} }); let warten = 0, fertig = false; const t = Date.now(); const andere = (async () => { while (!fertig) { const a = Date.now(); await B('/auth/me'); warten = Math.max(warten, Date.now() - a); await new Promise((x) => setTimeout(x, 40)); } })();
  const x = await fetch(H + r.j.url, { headers: { Cookie: cookie } }).then(async (y) => ({ s: y.status, b: Buffer.from(await y.arrayBuffer()) })).catch((e) => ({ s: String(e), b: Buffer.alloc(0) })); fertig = true; await andere; const j = x.b.length ? JSON.parse((await oeffneSicherung(new Blob([x.b]))).text) : null;
  ok('an archive nobody can break from inside an entry', s.join() === '200,200,200,200' && x.s === 200 && j?.projects.length === 4 && x.b.includes('Bilder und Dateien/Projekt (2)/a (17000).png'), `${s} ${x.s} ${x.b.length}`); ok('meanwhile the server answers everybody else', warten < 1500, `${warten} ms of ${Date.now() - t}`);
  await weg(V, { name: 'Zu viel ' + tag, password: pw });
}
// A full limit says when it has room again (Retry-After, whole seconds), so a page can name the wait instead of "some minutes".
// Saves: 60 a minute per account, counted before the body is read (an empty change is a 400 and still counts); eight at a time, so the few database connections do not queue up.
const cookieB3 = (await B('/auth/me')).cookie(); let full = null; for (let i = 0; i < 8 && !full; i++) full = (await Promise.all(Array.from({ length: 8 }, () => raw(cookieB3, `/workshops/${WB}/ops`, '{"ops":[]}')))).find((x) => x.s === 429) ?? null;
ok('too many saves in a minute: the refusal names the wait', full?.j.kind === 'rate' && /^\d+$/.test(full.wait ?? '') && Number(full.wait) >= 1 && Number(full.wait) <= 60, `${full?.s} ${JSON.stringify(full?.j)} Retry-After ${full?.wait}`);
// The limits of 15 minutes (per connection, in the database): /auth/confirm takes 30 tries and nothing else in the tests uses it.
// A run shortly after another one meets the full limit at once, so only the answer itself is looked at.
let shut = null; for (let i = 0; i < 32 && !shut; i++) { const x = await raw('', '/auth/confirm', '{"token":"kaputt"}'); if (x.s === 429) shut = x; else if (x.s !== 400) { shut = x; break; } }
ok('too many tries in 15 minutes: the refusal names the wait, never more than the window', shut?.s === 429 && shut.j.kind === 'rate' && /^\d+$/.test(shut.wait ?? '') && Number(shut.wait) >= 1 && Number(shut.wait) <= 900, `${shut?.s} ${JSON.stringify(shut?.j)} Retry-After ${shut?.wait}`);
r = await B('/auth/delete', { json: { password: pw } }); ok('the owner deletes the account once nobody else is in its workshops', r.s === 200, `${r.s} ${JSON.stringify(r.j)}`);
r = await mk()('/auth/login', { json: { email: mailB, password: pw } }); const again = await B('/workshops'); ok('account and session of the owner are gone', r.s === 401 && again.s === 401, `${r.s} ${again.s}`);
console.log(`${out.filter(Boolean).length}/${out.length} passed`);
if (!out.every(Boolean)) process.exitCode = 1; // a failed check fails the run (ws-lokal.sh looks at it)
