// The Hostinger application directory, never a request header, selects the staging policy.
export const stagingDomain = 'antiquewhite-falcon-428175.hostingersite.com';
export const isStaging = file => file.includes('/domains/' + stagingDomain + '/');

// Staging must have the complete, dedicated DB configuration from the site's environment.
// Refuse to start before looking up shared settings or opening a connection.
export function checkStagingDb(env) {
  if (env.DB_NAME !== 'u685288958_wb_test' || !env.DB_USER || !(env.DB_PASS || env.DB_PASSWORD)) {
    throw new Error('Baustelle ohne eindeutige Testdatenbank. Start abgebrochen.');
  }
}

// On staging the schema must already exist. Never run schema changes on startup.
export function startupSteps(staging, { migrate, ensurePrivateAccounts, files, bambu }) {
  const steps = [['private-accounts', ensurePrivateAccounts], ['sweep', () => files.startSweep()], ['bambu', () => bambu.startAll()]];
  if (!staging) steps.unshift(['migrate', migrate]);
  return steps;
}
