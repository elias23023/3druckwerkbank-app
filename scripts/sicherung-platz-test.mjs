// node scripts/sicherung-platz-test.mjs   "Alles herunterladen" (server/sicherung.js) always gives its place back: one backup at a
// time per account and two on the server, so a place that is never freed locks the owner out until the next start. The database and
// the response are stand-ins: a connection that goes silent without closing, and a download that ends in the very last moment.
import fs from 'node:fs';
import { Writable } from 'node:stream';
import { mock } from 'node:test';
import { mountBackup, entriesOf, SNAPSHOT_MS } from '../server/sicherung.js';
import { TX_MS } from '../server/tx.js';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const never = () => new Promise(() => {}); const wait = (ms) => new Promise((r) => { setTimeout(r, ms); }); const turns = async (n = 20) => { for (let i = 0; i < n; i += 1) await new Promise((r) => { setImmediate(r); }); };

/** A pool with one connection. `silent`: the statement at which it stops answering. */
const makePool = ({ silent = '', rows = {} } = {}) => {
  const log = []; const say = async (what) => { log.push(what); if (silent === what) await never(); };
  const conn = {
    threadId: 41, release: () => { log.push('release'); }, destroy: () => { log.push('destroy'); },
    beginTransaction: () => say('begin'), commit: () => say('commit'), rollback: () => say('rollback'),
    execute: async () => { await say('settings'); return [[rows.settings ? { json: rows.settings } : undefined]]; },
    query: async (_sql, [, coll, after]) => { await say(coll); return [after === undefined ? (rows[coll] ?? []) : []]; },
  };
  return { log, pool: { getConnection: async () => conn, query: async ({ sql }) => { log.push(sql); } } };
};
const project = { id: 'p1', name: 'Vase', files: [{ id: 'f', name: 'Foto', dataUrl: 'data:image/png;base64,AAAA' }] };
const rows = { settings: '{"theme":"hell"}', projects: [{ id: 'p1', json: JSON.stringify(project) }, { id: 'p2', json: '{kaputt' }], spools: [{ id: 's1', json: '{"id":"s1"}' }] };

// ---- the entries: one transaction with an end ----
{ const { pool, log } = makePool({ rows }); const r = await entriesOf(pool, 5, 3);
  const { inflateRawSync } = await import('node:zlib'); const text = inflateRawSync(Buffer.concat(r.json.chunks)).toString('utf8'); const state = JSON.parse(text);
  ok('the entries are read between begin and commit, and the connection goes back', log[0] === 'begin' && log.at(-2) === 'commit' && log.at(-1) === 'release' && !log.includes('rollback'), log.join());
  ok('they are one state: the own settings, every list, an unreadable entry left out', state.version === 1 && state.settings.theme === 'hell' && state.projects.length === 1 && state.projects[0].files[0].dataUrl.length > 10 && state.spools.length === 1 && Array.isArray(state.tasks), text.slice(0, 200));
  ok('of a project only a mark of its embedded picture stays in memory', r.projects.length === 1 && r.projects[0].files[0].dataUrl === 'data:' && r.spools[0].id === 's1'); }
for (const at of ['begin', 'settings', 'projects', 'commit']) {
  const { pool, log } = makePool({ rows, silent: at }); const r = await Promise.race([entriesOf(pool, 5, 3, 40).then(() => 'fertig', (e) => e.code ?? e.message), wait(1500).then(() => 'steht')]); await wait(5);
  ok(`silent at "${at}": ended after the limit with "ask again", the connection thrown away and ended on the side of the database`, r === 'PROTOCOL_SEQUENCE_TIMEOUT' && /destroy,KILL 41$/.test(log.join()) && !log.includes('release'), `${r} ${log.join()}`);
}
ok('reading may take longer than a writing transaction, but it has an end', SNAPSHOT_MS > TX_MS && SNAPSHOT_MS <= 600_000);
{ const src = fs.readFileSync(new URL('../server/sicherung.js', import.meta.url), 'utf8');
  ok('sicherung.js begins no transaction of its own (server.md: only through inTransaction)', !/getConnection|START TRANSACTION|beginTransaction/.test(src)); }

// ---- the route: the place is free again, whatever happens ----
const mount = (pool) => {
  const routes = new Map(); const saved = []; const errors = [];
  const api = { get: (path, h) => routes.set(`GET ${path}`, h), post: (path, h) => routes.set(`POST ${path}`, h) };
  mountBackup(api, {
    pool, wrap: (h) => h, fail: (status, message, kind) => { throw Object.assign(new Error(message), { status, kind }); },
    q: async (sql, params) => { if (sql.startsWith('INSERT INTO backups')) saved.push(params); return []; },
    one: async (sql) => (sql.includes('FROM workshops') ? { name: 'Werkstatt' } : sql.includes('FROM backups') ? null : sql.includes('FROM files') ? { n: 0, bytes: 0 } : null),
    access: async () => ({ u: { id: 3, email: 'eigentuemer@example.com' }, id: 5 }), count: async () => 0, keyOf: (...a) => a.join(':'), tooMany: () => { throw new Error('too many'); }, freeIn: async () => 0,
    writeLimit: () => {}, files: { pathOf: () => null }, sha256: (x) => `h${x}`, cookieOf: () => 'sitzung', logError: (what, e) => errors.push(`${what} ${e?.message}`), notice: () => {},
  });
  const call = async (route, params, res) => { await routes.get(route)({ params, socket: { bytesWritten: 0, writableLength: 0 } }, res); return res; };
  const ticket = async () => { let url = ''; await call('POST /workshops/:id/backup', { id: '5' }, { json: (x) => { url = x.url; } }); return url.split('/').pop(); };
  const running = async () => { let r; await call('GET /workshops/:id/backup', { id: '5' }, { json: (x) => { r = x.running; } }); return r; };
  const download = async (res) => call('GET /workshops/:id/backup/:ticket', { id: '5', ticket: await ticket() }, res);
  return { saved, errors, running, download, ticket };
};
/** What the archive is written to. `onWrite` sees every piece before it counts as taken. */
const makeRes = (onWrite = () => {}) => {
  const got = []; const res = new Writable({ write(c, _e, done) { got.push(c); onWrite(c, res); done(); } });
  return Object.assign(res, { got, headersSent: false, set() { res.headersSent = true; return res; }, setTimeout: () => res });
};
const ended = (p) => Promise.race([p.then(() => 'fertig', (e) => e.code ?? e.message), wait(1500).then(() => 'steht')]);

{ const { pool } = makePool({ rows }); const m = mount(pool); const res = makeRes(); const r = await ended(m.download(res)); const zip = Buffer.concat(res.got);
  ok('a whole archive goes out, is noted as the last backup, and the place is free', r === 'fertig' && zip.readUInt32LE(0) === 0x04034b50 && zip.readUInt32LE(zip.length - 22) === 0x06054b50 && m.saved.length === 1 && m.saved[0][1] === zip.length && await m.running() === false, `${r} ${zip.length} ${m.saved.length}`); }

{ // (a) the connection goes silent while the entries are read: nothing answers, so only the limit ends it
  mock.timers.enable({ apis: ['setTimeout'] });
  const { pool, log } = makePool({ rows, silent: 'projects' }); const m = mount(pool); const res = makeRes(); let out = 'steht'; const p = m.download(res).then(() => { out = 'fertig'; }, (e) => { out = e.code ?? e.message; });
  await turns(); const during = await m.running(); mock.timers.tick(SNAPSHOT_MS + 1); await turns(); mock.timers.reset(); await Promise.race([p, wait(200)]);
  ok('a silent connection: the owner gets "ask again" and the place back, nothing was sent', during === true && out === 'PROTOCOL_SEQUENCE_TIMEOUT' && await m.running() === false && !res.headersSent && log.includes('destroy'), `${during} ${out} ${log.join()}`);
  const next = await m.ticket().catch((e) => `${e.status} ${e.message}`); ok('and the next try is not told "Es läuft schon eine Sicherung"', /^[a-f0-9]{48}$/.test(next), next); }

{ // (b) the download ends while the very last piece is on its way: "close" is said before the handler listens for it
  const { pool } = makePool({ rows }); const m = mount(pool);
  const res = makeRes((c, r) => { if (c.length === 22 && c.readUInt32LE(0) === 0x06054b50) { const t = performance.now(); while (performance.now() - t < 25); setImmediate(() => r.destroy()); } }); // (25 ms: the writer lets the others in after 20)
  const r = await ended(m.download(res));
  ok('closed in the last breath: the handler ends, the place is free, and no complete backup is noted', r === 'fertig' && res.destroyed && await m.running() === false && m.saved.length === 0 && m.errors.length === 0, `${r} ${m.saved.length} ${m.errors.join()}`); }

console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
