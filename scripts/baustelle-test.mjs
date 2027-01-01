// No server, real environment variables, network calls or database. Only the route handler and fake dependencies.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { stagingDomain, checkStagingDb, checkStagingStorage, isStaging, stagingPaths, startupSteps, pendingSchema, schemaCheck } from '../server/staging.js';
import { mountWorkshops } from '../server/workshops.js';
import { allowPhotoMove } from '../src/lib/staging.ts';

const test = { DB_NAME: 'konto_wb_test', DB_USER: 'demo', DB_PASSWORD: 'sample' }; // (the account name in front is made up: the real one is in no file here)
checkStagingDb(test);
checkStagingDb({ ...test, DB_PASSWORD: undefined, DB_PASS: 'sample' });
// the database of the main site, a name that only holds the ending, the ending alone: never the test database
for (const env of [{}, { ...test, DB_NAME: 'other' }, { ...test, DB_NAME: 'konto_werkbank' }, { ...test, DB_NAME: 'konto_wb_test_alt' }, { ...test, DB_NAME: 'konto_wb_test; x' }, { ...test, DB_NAME: 'wb_test' }, { ...test, DB_NAME: ['konto_wb_test'] }, { ...test, DB_USER: '' }, { ...test, DB_PASSWORD: '' }]) {
  assert.throws(() => checkStagingDb(env), /Testdatenbank/);
}
assert.equal(allowPhotoMove(stagingDomain), false);
assert.equal(allowPhotoMove(stagingDomain.toUpperCase() + '.'), false);
assert.equal(allowPhotoMove('example.invalid'), true);
for (const [staging, mayMigrate] of [[true, false], [true, true], [false, false]]) {
  const calls = [];
  const record = key => () => calls.push(key);
  const steps = startupSteps(staging, {
    migrate: record('schema'), checkSchema: record('compared'), mayMigrate, ensurePrivateAccounts: record('accounts'),
    files: { startSweep: record('files') }, ws: { startTidy: record('deleted') }, bambu: { startAll: record('reports') },
  });
  for (const [, run] of steps) await run();
  assert.deepEqual(calls, !staging ? ['schema','accounts','files','deleted','reports'] : [mayMigrate ? 'schema' : 'compared','accounts','reports']);
}
console.log('OK Baustelle verlangt die Testdatenbank, ändert Tabellen nur auf Ansage, räumt nie von selbst auf und lässt Fotos eingebettet');

{ // tables older than the program: the start stops there and says what is missing, nothing is changed
  const tables = new Set(['users']); const columns = new Set(); const changed = [];
  const db = async (sql, params = []) => {
    if (/information_schema\.TABLES/.test(sql)) return tables.has(params[0]) ? [{ x: 1 }] : [];
    if (/information_schema\.COLUMNS/.test(sql)) return columns.has('neu') ? [{ x: 1 }] : [];
    changed.push(sql); return [];
  };
  const migrate = async (q) => {
    await q('CREATE TABLE IF NOT EXISTS users (id INT)'); await q('CREATE TABLE IF NOT EXISTS backups (id INT)');
    if (!(await q('SELECT 1 FROM information_schema.COLUMNS')).length) await q('ALTER TABLE users ADD COLUMN neu INT');
  };
  assert.deepEqual(await pendingSchema(migrate, db), ['CREATE TABLE IF NOT EXISTS backups (id INT)', 'ALTER TABLE users ADD COLUMN neu INT']);
  const said = []; const check = schemaCheck(migrate, db, (line) => said.push(line));
  await assert.rejects(check, { code: 'SCHEMA_OLD' }); await assert.rejects(check, { code: 'SCHEMA_OLD' });
  assert.equal(said.length, 1); assert.match(said[0], /backups \(id INT\);\nALTER TABLE users/);
  tables.add('backups'); columns.add('neu'); await check(); assert.deepEqual(changed, []);
  console.log('OK Zu alte Tabellen halten den Start der Baustelle an und stehen mit den fehlenden Schritten im Log');
}

async function workshops({ existing = false, legacy = false } = {}) {
  const trace = [];
  const conn = {
    beginTransaction() { trace.push('begin'); },
    commit() { trace.push('commit'); },
    rollback() { trace.push('rollback'); },
    release() { trace.push('release'); },
    execute(sql) {
      if (sql.startsWith('SELECT id FROM users')) { assert.match(sql, /FOR UPDATE$/); return [[{ id:3 }]]; } // (two first visits at once: one after the other)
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

const site = '/home/test/domains/' + stagingDomain;
const app = site + '/public_html/server/index.js';
assert.equal(isStaging(app, stagingDomain), true);
for (const other of [
  '/home/test/app/index.js',
  '/home/test/domains/example.invalid/app/index.js',
  '/home/test/domains/example.invalid/domains/' + stagingDomain + '/app/index.js',
  site + '.invalid/app/index.js',
  site + '/../example.invalid/server/index.js',
]) {
  assert.equal(isStaging(other), false);
  assert.throws(() => isStaging(other, stagingDomain), /Testdomain/);
}
assert.throws(() => isStaging(app, 'another.invalid'), /Testdomain/);
const own = {
  files: path.resolve(site, 'werkbank-files'),
  access: path.resolve(site, 'werkbank-private', 'privat.json'),
};
const version = path.resolve(site, 'hbuilds', 'versions', 'test-build', 'nodejs', 'index.js');
assert.equal(isStaging(version, stagingDomain), true);
assert.deepEqual(stagingPaths(version, {}), own);
assert.throws(() => stagingPaths(path.resolve(site, '..', 'other.invalid', 'index.js'), {}), /Testdomain/);
assert.throws(() => isStaging(site, stagingDomain), /Testdomain/);
if (path.sep === '/') {
  // A backslash is a filename character on Hostinger, not a path separator.
  assert.throws(() => isStaging('/home/test/domains/' + stagingDomain + '\\other/index.js', stagingDomain), /Testdomain/);
}
assert.deepEqual(stagingPaths(app, {}), own);
assert.deepEqual(stagingPaths(app, { FILES_DIR:own.files, WERKBANK_PRIVAT:own.access }), own);
assert.throws(() => stagingPaths(app, { FILES_DIR:site + '/../shared' }), /Dateiablage/);
assert.throws(() => stagingPaths(app, { WERKBANK_PRIVAT:'/tmp/shared.json' }), /Anmeldeliste/);
console.log('OK Paket nur im Testpfad, Anmeldeliste und Ablage auf eigene Testdomain begrenzt');

// Empty temporary fixtures. No real settings or workshop files.
const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'wb-staging-'));
try {
  const local = stagingPaths(dir + '/domains/' + stagingDomain + '/app/index.js', {});
  assert.throws(() => checkStagingStorage(local), /Anmeldeliste/);
  fs.mkdirSync(path.dirname(local.access), { recursive:true });
  fs.writeFileSync(local.access, '{}');
  assert.throws(() => checkStagingStorage(local), /Dateiablage/);
  assert(!fs.existsSync(local.files));
  fs.mkdirSync(local.files);
  checkStagingStorage(local);
  // Windows junctions work without permission to create symbolic links.
  const dirLink = process.platform === 'win32' ? 'junction' : 'dir';
  const shared = path.join(dir, 'shared');
  const outside = path.join(dir, 'outside');
  fs.symlinkSync(local.files, shared, dirLink);
  fs.symlinkSync(path.dirname(local.access), outside, dirLink);
  const viaLink = path.join(outside, 'privat.json');
  assert.equal(fs.realpathSync(shared), local.files);
  assert.equal(fs.realpathSync(viaLink), local.access);
  assert.throws(() => checkStagingStorage({ ...local, files:shared }), /Dateiablage/);
  assert.throws(() => checkStagingStorage({ ...local, access:viaLink }), /Anmeldeliste/);
  if (process.platform !== 'win32') {
    const linkedFile = path.join(dir, 'outside.json');
    fs.symlinkSync(local.access, linkedFile, 'file');
    assert.throws(() => checkStagingStorage({ ...local, access:linkedFile }), /Anmeldeliste/);
  }
  assert.deepEqual(fs.readdirSync(local.files), []);
  console.log('OK Fehlende und verlinkte Testordner und Anmeldelisten werden abgewiesen');
} finally { fs.rmSync(dir, { recursive:true, force:true }); }
