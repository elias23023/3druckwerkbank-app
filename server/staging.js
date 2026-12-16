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
export function checkStagingDb(env) {
  if (env.DB_NAME !== 'u685288958_wb_test' || !env.DB_USER || !(env.DB_PASS || env.DB_PASSWORD)) {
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

// The periodic file sweep normally creates an auxiliary table when it is missing.
// During the preview neither that DDL nor automatic file deletions are allowed.
export function startupSteps(staging, { migrate, ensurePrivateAccounts, files, bambu }) {
  const steps = [['private-accounts', ensurePrivateAccounts]];
  if (!staging) {
    steps.unshift(['migrate', migrate]);
    steps.push(['sweep', () => files.startSweep()]);
  }
  steps.push(['bambu', () => bambu.startAll()]);
  return steps;
}
