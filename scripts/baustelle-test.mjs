// No server, real environment variables, network calls or database. Only the route handler and fake dependencies.
import assert from 'node:assert/strict';
import { stagingDomain, checkStagingDb, startupSteps } from '../server/staging.js';
import { mountWorkshops } from '../server/workshops.js';
import { allowPhotoMove } from '../src/lib/staging.ts';

const test = { DB_NAME: 'u685288958_wb_test', DB_USER: 'demo', DB_PASSWORD: 'sample' };
checkStagingDb(test);
checkStagingDb({ ...test, DB_PASSWORD: undefined, DB_PASS: 'sample' });
for (const env of [{}, { ...test, DB_NAME: 'other' }, { ...test, DB_USER: '' }, { ...test, DB_PASSWORD: '' }]) {
  assert.throws(() => checkStagingDb(env), /Testdatenbank/);
}
assert.equal(allowPhotoMove(stagingDomain), false);
assert.equal(allowPhotoMove(stagingDomain.toUpperCase() + '.'), false);
assert.equal(allowPhotoMove('example.invalid'), true);
for (const staging of [true, false]) {
  const calls = [];
  const record = key => () => calls.push(key);
  const steps = startupSteps(staging, {
    migrate: record('schema'), ensurePrivateAccounts: record('accounts'),
    files: { startSweep: record('files') }, bambu: { startAll: record('reports') },
  });
  for (const [, run] of steps) await run();
  assert.deepEqual(calls, staging ? ['accounts','files','reports'] : ['schema','accounts','files','reports']);
}
console.log('OK Baustelle verlangt die Testdatenbank, überspringt Schemaänderungen und lässt Fotos eingebettet');

async function workshops({ existing = false, legacy = false } = {}) {
  const trace = [];
  const conn = {
    beginTransaction() { trace.push('begin'); },
    commit() { trace.push('commit'); },
    rollback() { trace.push('rollback'); },
    release() { trace.push('release'); },
    execute(sql) {
      if (sql.startsWith('SELECT id FROM workshops')) return [[]];
      if (sql.startsWith('SELECT 1 FROM werkstatt')) return [legacy ? [{ found:1 }] : []];
      if (sql.startsWith('INSERT INTO workshops')) { trace.push('create'); return [{ insertId:1 }]; }
      if (sql.startsWith('INSERT INTO members')) { trace.push('member'); return [{}]; }
      assert.fail('Unexpected SQL ' + sql);
    },
  };
  let list;
  const api = { get(path, fn) { if (path === '/workshops') list = fn; }, post() {} };
  mountWorkshops(api, {
    blockLegacyImport:true, pool:{ getConnection: () => conn }, requireUser: () => ({ id:3 }),
    wrap: fn => fn, one: () => existing ? { id:1 } : null, q: () => [],
    fail: (code, message) => { throw Object.assign(new Error(message), { code }); },
  });
  const call = () => list({}, { json: () => trace.push('list') });
  if (legacy && !existing) await assert.rejects(call, { code:409, message:/Übernahme gesperrt/ });
  else await call();
  return trace;
}
assert.deepEqual(await workshops({ legacy:true }), ['begin','rollback','release']);
assert.deepEqual(await workshops({ legacy:true, existing:true }), ['list']);
assert.deepEqual(await workshops(), ['begin','create','member','commit','release','list']);
console.log('OK Persönliche Werkstatt ohne Altimport, bestehende Konten und leere Testkonten');
