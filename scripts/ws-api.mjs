// API test of shared workshops with two accounts (test variant: direct registration, invite token in the answer)
// WBHOST: another address than the Baustelle, e.g. a local test variant (http://localhost:3111) with its own database
const H = process.env.WBHOST || 'https://antiquewhite-falcon-428175.hostingersite.com'; const pw = process.env.WBPW;
const mk = () => { let cookie = ''; return async (path, { method = 'GET', json } = {}) => { const r = await fetch(H + '/api' + path, { method: json !== undefined && method === 'GET' ? 'POST' : method, headers: { Origin: H, ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: json !== undefined ? JSON.stringify(json) : undefined }); const sc = r.headers.getSetCookie?.() ?? []; for (const c of sc) if (/^(__Host-)?wb_session=/.test(c)) cookie = c.split(';')[0]; /* (plain name on a local server) */ let j = null; try { j = await r.json(); } catch {} return { s: r.status, j, cookie: () => cookie }; }; };
const out = []; const ok = (name, cond, info = '') => { out.push(cond); console.log(`${cond ? 'OK  ' : 'FAIL'} ${name} ${cond ? '' : info}`); };
for (let i = 0; i < 60; i++) { const r = await fetch(H + '/api/workshops', { headers: { Origin: H } }); if (r.status === 401) break; await new Promise((r) => setTimeout(r, 5000)); }
await new Promise((r) => setTimeout(r, 8000));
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
r = await C('/invites/accept', { json: { token: tokB } }); ok('C cannot use B\'s invitation', r.s === 403, String(r.s));
r = await B('/invites/accept', { json: { token: tokB } }); ok('B accepts', r.s === 200 && r.j.id === W, JSON.stringify(r.j));
r = await B('/invites/accept', { json: { token: tokB } }); ok('invitation works once', r.s === 400, String(r.s));
r = await B(`/workshops/${W}/items?since=0`); ok('B reads the entries, but not A\'s settings', r.s === 200 && r.j.role === 'editor' && r.j.items.length === 2 && r.j.items.every((i) => i.coll !== 'settings'), JSON.stringify(r.j).slice(0, 200));
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'tasks', id: 't-1', value: { id: 't-1', title: 'Von B' } }, { coll: 'projects', id: 'p-1', value: { ...proj, name: 'Umbenannt von B' } }] } }); ok('B (editor) writes', r.s === 200 && r.j.rev === 2, JSON.stringify(r.j));
r = await A(`/workshops/${W}/items?since=1`); ok('A gets only what changed since rev 1', r.s === 200 && r.j.rev === 2 && r.j.items.length === 2 && r.j.items.find((i) => i.id === 'p-1').value.name === 'Umbenannt von B', JSON.stringify(r.j).slice(0, 200));
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'tasks', id: 't-1', value: null }] } }); ok('delete an entry', r.s === 200);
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
r = await A(`/workshops/${W}/items?since=0`); ok('nothing of a refused change is stored', r.s === 200 && !r.j.items.some((i) => i.id === 't-gut' || i.id === 'p-fat'), JSON.stringify(r.j).slice(0, 200));
r = await B(`/workshops/${W}/ops`, { json: { ops: ['kaputt'] } }); ok('a change that is no entry at all names nothing', r.s === 400 && r.j.coll === undefined && r.j.id === undefined, `${r.s} ${JSON.stringify(r.j)}`);
// the old sync of the whole state is gone
r = await A('/state'); const st2 = await A('/state', { method: 'PUT', json: { state: { version: 1, projects: [] }, force: true } }); const st3 = await A('/state', { json: { state: { version: 1, projects: [] }, force: true } });
ok('the old /state routes are gone', r.s === 404 && st2.s === 404 && st3.s === 404, `${r.s} ${st2.s} ${st3.s}`);
// files as real files
const cookieB = (await B('/auth/me')).cookie(), cookieC = (await C('/auth/me')).cookie();
const up = (cookie, body, name) => fetch(`${H}/api/workshops/${W}/files`, { method: 'POST', headers: { Origin: H, Cookie: cookie, 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(name) }, body }).then(async (x) => ({ s: x.status, j: await x.json().catch(() => ({})) }));
const get = (cookie, url) => fetch(H + url, { headers: cookie ? { Cookie: cookie } : {} }).then(async (x) => ({ s: x.status, type: x.headers.get('content-type'), disp: x.headers.get('content-disposition') ?? '', buf: Buffer.from(await x.arrayBuffer()) }));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const hr = await fetch(H + '/api/health'); r = await hr.json(); ok('file store ready', r.files === true, JSON.stringify(r));
ok('health reports database, build, start chain, clean-up and printer links', hr.status === 200 && r.ok === true && r.db === true && r.started === true && /^[\w.+-]{1,40}$/.test(r.stand ?? '') && (r.sweep === null || !Number.isNaN(Date.parse(r.sweep))) && Number.isInteger(r.bambuLinks) && r.bambuLinks >= 0 && r.user === null, JSON.stringify(r));
r = await A('/health'); ok('health with a session shows the account and whether it has a password', r.s === 200 && r.j.user?.email === 'werkbank-test2@example.com' && r.j.user.hasPassword === true, JSON.stringify(r.j));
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
r = await B(`/files/${f2.j.url.split('/').pop()}/delete`, { json: {} }); g = await get(cookieA, f2.j.url); ok('editor deletes a file no entry points to', r.s === 200 && g.s === 404, `${r.s} ${g.s}`);
// clean-up of files nobody points to (test variant: the owner starts it, without the waiting time); f1 stays in p-3 all the time
const sweep = (who) => who(`/workshops/${W}/files/sweep`, { json: {} }); const f3 = await up(cookieB, Buffer.concat([png, Buffer.from('x')]), 'weg.png');
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'projects', id: 'p-5', value: { id: 'p-5', files: [{ id: 'f', dataUrl: f3.j.url }] } }] } }); const sw0 = await sweep(B); ok('only the owner starts the clean-up', r.s === 200 && sw0.s === 403, `${r.s} ${sw0.s}`);
let sw = await sweep(A); g = await get(cookieA, f3.j.url); ok('clean-up keeps files an entry points to', sw.s === 200 && sw.j.removed === 0 && sw.j.used === 2 * png.length + 1 && g.s === 200 && (await get(cookieA, f1.j.url)).s === 200, `${JSON.stringify(sw.j)} ${g.s}`);
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'projects', id: 'p-5', value: null }] } }); sw = await sweep(A); g = await get(cookieA, f3.j.url); ok('clean-up removes a file nobody points to', r.s === 200 && sw.s === 200 && sw.j.removed === 1 && g.s === 404, `${JSON.stringify(sw.j)} ${g.s}`);
ok('the used space shrinks, the other file stays', sw.j.used === png.length && (await get(cookieA, f1.j.url)).s === 200, JSON.stringify(sw.j));
// printers through the Bambu cloud: only the rights, no real sign-in
r = await B(`/workshops/${W}/bambu`); ok('member sees the printer link status', r.s === 200 && r.j.linked === false && r.j.canManage === false && r.j.status === 'aus', JSON.stringify(r.j));
r = await B(`/workshops/${W}/bambu/login`, { json: { account: 'x@example.com', password: 'x' } }); ok('only the owner may link printers', r.s === 403, String(r.s));
r = await A(`/workshops/${W}/bambu/login`, { json: { account: 'keine-adresse', password: 'x' } }); ok('link needs a valid account address', r.s === 400 || r.s === 503, String(r.s));
r = await A(`/workshops/${W}/members/${idB}`, { json: { role: 'reader' } }); ok('A makes B a reader', r.s === 200);
r = await B(`/workshops/${W}/ops`, { json: { ops: [{ coll: 'tasks', id: 't-2', value: { id: 't-2', title: 'x' } }] } }); ok('reader cannot write', r.s === 403 && r.j.kind === 'forbidden', JSON.stringify(r.j));
r = await up(cookieB, png, 'y.png'); ok('reader cannot upload', r.s === 403, String(r.s));
g = await get(cookieB, f1.j.url); ok('reader can still read files', g.s === 200, String(g.s));
r = await B(`/workshops/${W}/invites`, { json: { email: mailC } }); ok('reader cannot invite', r.s === 403, String(r.s));
r = await A(`/workshops/${W}/members`); ok('member list', r.s === 200 && r.j.members.length === 2 && r.j.members[0].role === 'owner', JSON.stringify(r.j).slice(0, 160));
r = await B(`/workshops/${W}/members/${idB}/remove`, { json: {} }); ok('B leaves', r.s === 200);
r = await B(`/workshops/${W}/items?since=0`); ok('after leaving no access', r.s === 404, String(r.s));
await new Promise((r) => setTimeout(r, 1500)); ac.abort(); await liveP;
ok('live channel delivered the changes', ev.some((e) => e.hello) && ev.filter((e) => e.rev).length >= 3 && ev.some((e) => e.members), JSON.stringify(ev));
r = await A(`/workshops/${W}/delete`, { json: {} }); ok('A deletes the shared workshop', r.s === 200);
r = await A('/workshops'); const personal = r.j.workshops.find((w) => w.personal); r = await A(`/workshops/${personal.id}/delete`, { json: {} }); ok('personal workshop cannot be deleted', r.s === 400, String(r.s));
// deleting an account: B owns a workshop C works in; C has a file in the own personal workshop and settings in B's (C's address has had no mail yet: one mail per address in five minutes)
r = await mk()('/auth/delete', { json: { password: pw } }); ok('no deletion without a session', r.s === 401, String(r.s));
r = await B('/workshops', { json: { name: 'Von B ' + tag } }); const WB = r.j.id;
r = await B(`/workshops/${WB}/invites`, { json: { email: mailC, role: 'editor' } }); r = await C('/invites/accept', { json: { token: r.j.testToken } }); ok('C joins a workshop of B', r.s === 200 && r.j.id === WB, JSON.stringify(r.j));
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
r = await B('/auth/delete', { json: { password: pw } }); ok('the owner deletes the account once nobody else is in its workshops', r.s === 200, `${r.s} ${JSON.stringify(r.j)}`);
r = await mk()('/auth/login', { json: { email: mailB, password: pw } }); const again = await B('/workshops'); ok('account and session of the owner are gone', r.s === 401 && again.s === 401, `${r.s} ${again.s}`);
console.log(`${out.filter(Boolean).length}/${out.length} passed`);
if (!out.every(Boolean)) process.exitCode = 1; // a failed check fails the run (ws-lokal.sh looks at it)
