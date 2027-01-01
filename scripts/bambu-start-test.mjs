// node scripts/bambu-start-test.mjs   server/bambu.js: the list of printers of a Bambu account, read when the connection to the cloud
// starts. The cloud is a stand-in (fetch) and so is the listening (MQTT): a fault of the cloud at the start of the server must heal
// by itself, and what the cloud calls a printer is foreign text.
import crypto from 'node:crypto';
import { mock } from 'node:test';
import { mountBambu, devicesOut, retryIn, LIST_MS } from '../server/bambu.js';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x); const turns = async (n = 30) => { for (let i = 0; i < n; i += 1) await new Promise((r) => { setImmediate(r); }); };

// ---- what the cloud calls a printer ----
const list = devicesOut({ devices: [
  { dev_id: '01S00C123', name: 'Werkbank\n\u202eX1', dev_product_name: 'X1 Carbon', online: true },
  { dev_id: '01P00A456', name: { toString: 1, valueOf: 1 }, dev_product_name: 7, dev_model_name: 'C12' },
  { dev_id: 'a/b', name: 'no topic' }, { dev_id: 'x'.repeat(41), name: 'too long' }, { dev_id: 7 }, null, 'x', { name: 'no number' },
  { dev_id: '01A00B789', name: 'n'.repeat(500), dev_product_name: '\u200b' },
] });
ok('only printers that can report are listed, by their number', J(list.map((x) => x.id)) === J(['01S00C123', '01P00A456', '01A00B789']), J(list.map((x) => x.id)));
ok('a name is one clean line: no line break, nothing that turns the reading direction, an end', list[0].name === 'Werkbank X1' && list[2].name.length === 80 && list[0].model === 'X1 Carbon' && list[0].online === true, J(list[0]));
ok('a name or model that is no text does not throw: the number stands in, the other name of the model counts', list[1].name === '01P00A456' && list[1].model === 'C12' && list[2].model === '' && list[1].online === false, J(list[1]));
ok('an answer without a list names no printer, nonsense neither', [{}, { devices: null }, { devices: 'x' }, null, [], 'x'].every((j) => devicesOut(j).length === 0));
ok('asked again after 30 s, then twice as long each time, every half hour at most', J([0, 1, 2, 5, 6, 40, 5000].map(retryIn)) === J([30_000, 60_000, 120_000, 960_000, 1_800_000, 1_800_000, 1_800_000]), J([0, 1, 2, 5, 6, 40, 5000].map(retryIn)));

// ---- the start of a connection ----
const SECRET = 'nur-fuer-diesen-test'; const seal = (text) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', crypto.createHash('sha256').update(SECRET).digest(), iv); const body = Buffer.concat([c.update(text, 'utf8'), c.final()]); return [iv, c.getAuthTag(), body].map((b) => b.toString('base64')).join('.'); };
const W = 7; const devices = (...ids) => ({ status: 200, body: J({ message: 'success', devices: ids.map((id) => ({ dev_id: id, name: `Drucker ${id}`, dev_product_name: 'P1S', online: true })) }) });
const realFetch = globalThis.fetch;
/** One server with one linked workshop. `answers`: what the cloud says to each question for the list of printers, in order (the last one stays). */
const world = async (answers) => {
  const asked = []; const told = []; const heard = []; let ended = 0; const routes = new Map();
  globalThis.fetch = async (url) => {
    if (!String(url).includes('/iot-service/api/user/bind')) return new Response('{}', { status: 200 }); // jobs and the library: nothing known
    asked.push(url); const a = answers.length > 1 ? answers.shift() : answers[0]; if (a instanceof Error) throw a; return new Response(a.body, { status: a.status });
  };
  const api = { get: (path, h) => routes.set(`GET ${path}`, h), post: (path, h) => routes.set(`POST ${path}`, h) };
  const b = mountBambu(api, {
    q: async () => [{ workshop_id: W, account: 'werkstatt@example.com', uid: '123', token_enc: seal('token') }], one: async () => null, wrap: (h) => h, fail: (status, message) => { throw Object.assign(new Error(message), { status }); },
    str: (v) => (typeof v === 'string' ? v : ''), validEmail: () => true, throttle: async () => {}, hit: async () => {}, keyOf: (...a) => a.join(':'), access: async () => ({ id: W, role: 'owner', u: { id: 1 } }),
    tell: (wid, what) => told.push(`${wid}:${Object.keys(what)}`), env: { APP_SECRET: SECRET }, logError: (what, e) => told.push(`error ${what} ${e?.message}`),
    listen: (o) => { heard.push({ ...o, ids: [...o.ids] }); return () => { ended += 1; }; },
  });
  const state = async () => { let out; await routes.get('GET /workshops/:id/bambu')({ params: { id: String(W) } }, { json: (x) => { out = x; } }); return out; };
  await b.startAll(); await turns();
  return { b, asked, told, heard, state, ended: () => ended, later: async (ms) => { mock.timers.tick(ms); await turns(); } };
};
mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });

{ const w = await world([devices('A1')]); let s = await w.state();
  ok('the cloud answers: listening starts with the printers of the list', w.asked.length === 1 && w.heard.length === 1 && J(w.heard[0].ids) === J(['A1']) && s.status === 'verbindet' && s.devices[0].name === 'Drucker A1', J(s));
  w.heard[0].ready(); await turns(); s = await w.state(); ok('connected', s.status === 'verbunden' && s.devices.length === 1); w.b.stopAll(); }

for (const [what, answer] of [['503', { status: 503, body: 'Service Unavailable' }], ['429 as JSON', { status: 429, body: '{"message":"too many requests"}' }], ['a page in place of the answer', { status: 200, body: '<html>Just a moment…</html>' }], ['no answer in time', Object.assign(new Error('timeout'), { name: 'TimeoutError' })]]) {
  const w = await world([answer, answer, devices('A1', 'B2')]); let s = await w.state();
  const first = s.status === 'fehler' && w.heard.length === 0 && s.devices.length === 0 && w.told.length === 1;
  await w.later(29_000); const early = w.asked.length; await w.later(1_000); s = await w.state(); const second = w.asked.length === 2 && s.status === 'fehler' && w.told.length === 1;
  await w.later(59_000); const wait2 = w.asked.length; await w.later(1_000); s = await w.state();
  ok(`${what} when the server starts: no connection without printers, asked again after 30 s and 60 s, then the printers are there`, first && early === 1 && second && wait2 === 2 && w.asked.length === 3 && w.heard.length === 1 && J(w.heard[0].ids) === J(['A1', 'B2']) && s.devices.length === 2, `${first} ${early} ${second} ${wait2} ${w.asked.length} ${w.heard.length} ${J(s)} ${w.told.join()}`);
  w.heard[0]?.ready(); await turns(); s = await w.state(); ok(`${what}: connected after all, and the browsers are told`, s.status === 'verbunden' && w.told.length >= 2 && !w.told.some((t) => t.startsWith('error')), `${s.status} ${w.told.join()}`); w.b.stopAll();
}

{ const w = await world([{ status: 401, body: '{}' }]); const s = await w.state(); await w.later(24 * 3_600_000);
  ok('401: the access has ended, the owner signs in again, nothing is asked again', s.status === 'anmeldung' && w.asked.length === 1 && w.heard.length === 0, `${s.status} ${w.asked.length}`); w.b.stopAll(); }
{ const w = await world([{ status: 403, body: '<html>Forbidden</html>' }, devices('A1')]); const s = await w.state(); await w.later(30_000);
  ok('403 can come from what stands in front of the cloud: shown as a sign-in that is missing, and asked again', s.status === 'anmeldung' && w.asked.length === 2 && w.heard.length === 1, `${s.status} ${w.asked.length} ${w.heard.length}`); w.b.stopAll(); }
{ const w = await world([{ status: 503, body: '' }]); w.b.stop(W); await w.later(24 * 3_600_000);
  ok('a workshop that was unlinked or deleted meanwhile is not asked for again', w.asked.length === 1 && w.b.links() === 0, String(w.asked.length)); }

{ const w = await world([devices('A1'), devices('A1'), devices(), new Error('down'), devices('A1', 'B2'), devices('A1', 'B2')]); w.heard[0].ready(); await turns();
  await w.later(LIST_MS); const same = w.asked.length === 2 && w.heard.length === 1 && w.ended() === 0;
  await w.later(LIST_MS); const empty = w.asked.length === 3 && w.heard.length === 1 && (await w.state()).devices.length === 1;
  await w.later(LIST_MS); const down = w.asked.length === 4 && w.heard.length === 1 && (await w.state()).status === 'verbunden';
  await w.later(LIST_MS); const s = await w.state();
  ok('the list is read again every six hours: the same list, an empty one and a fault change nothing', same && empty && down, `${same} ${empty} ${down} ${w.asked.length}`);
  ok('a printer that joined the account: the old connection ends and a new one listens to both', w.ended() === 1 && w.heard.length === 2 && J(w.heard[1].ids) === J(['A1', 'B2']) && s.devices.length === 2, `${w.ended()} ${w.heard.length} ${J(s.devices.map((x) => x.id))}`);
  w.b.stopAll(); const n = w.asked.length; await w.later(3 * LIST_MS); ok('a stopped connection asks no more', w.asked.length === n && w.ended() === 2, `${w.asked.length} ${n} ${w.ended()}`); }

mock.timers.reset(); globalThis.fetch = realFetch;
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
