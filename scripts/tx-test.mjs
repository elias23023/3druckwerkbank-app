// node scripts/tx-test.mjs   server/tx.js: a transaction with an end. The database is a stand-in: a connection that goes silent
// without closing (the packets are lost) never answers anything, a rollback included.
import { inTransaction, TX_MS } from '../server/tx.js';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const never = () => new Promise(() => {}); const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const make = ({ silent = '', late = 0 } = {}) => {
  const log = []; const say = (what) => async () => { log.push(what); if (silent === what) await never(); return [[]]; };
  const conn = { threadId: 77, beginTransaction: say('begin'), execute: say('do'), commit: say('commit'), rollback: silent ? async () => { log.push('rollback'); await never(); } : say('rollback'), release: () => { log.push('release'); }, destroy: () => { log.push('destroy'); } };
  return { log, pool: { getConnection: async () => { if (late) await wait(late); return conn; }, query: async ({ sql }) => { log.push(sql); } } };
};
const run = async (o, fn = (c) => c.execute().then(() => 'fertig')) => { const p = make(o); let r; try { r = await Promise.race([inTransaction(p.pool, fn, 60), wait(1500).then(() => 'steht')]); } catch (e) { r = e.code ?? e.message; } await wait(5); return [r, p.log.join()]; };
const is = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));

is('begin, work, commit, and the connection goes back', await run(), ['fertig', 'begin,do,commit,release']);
is('an error rolls back and is passed on', await run({}, async () => { throw new Error('nein'); }), ['nein', 'begin,rollback,release']);
for (const at of ['begin', 'do', 'commit']) { const [r, log] = await run({ silent: at }); ok(`silent at "${at}": ended after the limit with "ask again", thrown away, and the side of the database is ended too`, r === 'PROTOCOL_SEQUENCE_TIMEOUT' && /destroy,KILL 77$/.test(log) && !/release|rollback/.test(log), `${r} ${log}`); }
{ const p = make({ late: 120 }); const e = await inTransaction(p.pool, async () => 1, 60).catch((x) => x.code); await wait(120); is('no connection was free in time: the late one goes back untouched', [e, p.log.join()], ['PROTOCOL_SEQUENCE_TIMEOUT', 'release']); }
ok('the limit is longer than a wait for a lock (50 s) and shorter than somebody waits', TX_MS > 50_000 && TX_MS <= 90_000);
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
