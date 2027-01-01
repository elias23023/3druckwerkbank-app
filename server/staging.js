import path from 'node:path';
import fs from 'node:fs';

// The first Hostinger domain in the application path selects the site, never a request header.
// An archive built on baustelle additionally declares its one permitted target in package.json.
export const stagingDomain = 'antiquewhite-falcon-428175.hostingersite.com';
function stagingRoot(file) {
  const location = path.resolve(file);
  const marker = path.sep + 'domains' + path.sep;
  const first = location.indexOf(marker);
  if (first < 0) return null;
  const root = location.slice(0, first + marker.length) + stagingDomain;
  return location.startsWith(root + path.sep) ? root : null;
}

export function isStaging(file, target) {
  const known = stagingRoot(file) !== null;
  if (target !== undefined && (target !== stagingDomain || !known)) {
    throw new Error('Das Baustellenpaket darf nur im Verzeichnis der Testdomain starten.');
  }
  return known;
}

// Staging must have the complete, dedicated DB configuration from the site's environment.
// Refuse to start before looking up shared settings or opening a connection.
// The test database is known by the end of its name: the part in front is the name of the hosting account, which stays out of the repository.
export function checkStagingDb(env) {
  if (typeof env.DB_NAME !== 'string' || !/^[A-Za-z0-9]+_wb_test$/.test(env.DB_NAME) || !env.DB_USER || !(env.DB_PASS || env.DB_PASSWORD)) {
    throw new Error('Baustelle ohne eindeutige Testdatenbank. Start abgebrochen.');
  }
}

// A different or shared directory must never silently become the test site's file storage.
export function stagingPaths(file, env) {
  const root = stagingRoot(file);
  if (!root) throw new Error('Testdomain nicht erkannt.');
  const files = path.join(root, 'werkbank-files');
  const access = path.join(root, 'werkbank-private', 'privat.json');
  if (env.FILES_DIR && path.resolve(env.FILES_DIR) !== files) throw new Error('Die Dateiablage gehört nicht zur Baustelle.');
  if (env.WERKBANK_PRIVAT && path.resolve(env.WERKBANK_PRIVAT) !== access) throw new Error('Die Anmeldeliste gehört nicht zur Baustelle.');
  return { files, access };
}

// Check the local prerequisites before opening a pool, starting a mail transport or reading shared settings.
export function checkStagingStorage({ files, access }) {
  try {
    if (fs.realpathSync(access) !== access || !fs.statSync(access).isFile()) throw new Error();
    fs.accessSync(access, fs.constants.R_OK);
  } catch { throw new Error('Private Anmeldeliste der Baustelle fehlt oder verweist auf eine andere Datei.'); }
  try {
    if (fs.realpathSync(files) !== files || !fs.statSync(files).isDirectory()) throw new Error();
    fs.accessSync(files, fs.constants.R_OK | fs.constants.W_OK | fs.constants.X_OK);
  } catch { throw new Error('Die eigene Dateiablage der Baustelle fehlt, ist verlinkt oder nicht beschreibbar.'); }
}

/**
 * What `migrate` would still change, as the statements themselves, without changing anything: it runs with a stand-in for the
 * database that answers questions and only notes the rest. So the list can never differ from what the program needs.
 */
export async function pendingSchema(migrate, q) {
  const list = [];
  await migrate(async (sql, params) => {
    if (/^\s*SELECT\b/i.test(sql)) return q(sql, params);
    const table = /^\s*CREATE TABLE IF NOT EXISTS (\w+)/i.exec(sql)?.[1];
    if (table && (await q('SELECT 1 AS x FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [table])).length) return [];
    list.push(sql.trim()); return [];
  });
  return list;
}

/**
 * The staging site changes its tables only when it is told to (WERKBANK_SCHEMA=anlegen, or an archive packed with it, see
 * scripts/paket.sh). Without that it compares: tables older than the program stop the start chain, and the log names the statements
 * that are missing. It used to say nothing, looked healthy and answered every request for a workshop with an error.
 */
export function schemaCheck(migrate, q, log = console.error) {
  let said = '';
  return async () => {
    const list = await pendingSchema(migrate, q); if (!list.length) return;
    if (said !== list.join()) { said = list.join(); log(`note Die Tabellen der Baustelle sind älter als das Programm. Es fehlen ${list.length} Schritte (von Hand anlegen, oder einmal mit WERKBANK_SCHEMA=anlegen starten):\n${list.map((s) => `${s};`).join('\n')}`); }
    throw Object.assign(new Error('schema'), { code: 'SCHEMA_OLD' });
  };
}

// The periodic file sweep and the tidying of deleted entries remove things by themselves: never on the staging site.
export function startupSteps(staging, { migrate, checkSchema, mayMigrate = false, ensurePrivateAccounts, files, ws, bambu }) {
  const steps = [staging && !mayMigrate ? ['schema', checkSchema] : ['migrate', migrate], ['private-accounts', ensurePrivateAccounts]];
  if (!staging) steps.push(['sweep', () => { files.startSweep(); ws.startTidy(); }]);
  steps.push(['bambu', () => bambu.startAll()]);
  return steps;
}
