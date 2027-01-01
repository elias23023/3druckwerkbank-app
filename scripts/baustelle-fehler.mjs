// What scripts/baustelle-pruefen.mjs counts against the site it checks, apart from the browser (test: scripts/baustelle-pruefen-test.mjs).

/**
 * An answer of the site itself that counts against it: a file of the build that is missing, or its interface failing on the
 * server's side (5xx under /api; the 401 of the wrong password and the 404 of the deleted file are wanted). '' when it does not count.
 */
export const ownFailure = (site, url, status) => {
  const u = new URL(url); if (u.origin !== site) return '';
  return (status >= 400 && /^\/(img|assets|icons)\//.test(u.pathname)) || (status >= 500 && u.pathname.startsWith('/api/')) ? `${status} ${u.pathname}` : '';
};

/**
 * The console errors without the failed answers of other services (the weather service answers 429 when it is busy).
 * `foreign`: how many answers of other services failed. Each line ends with the address it came from (m.location().url);
 * Chromium's own text names none, so without it a failed answer of the site could not be told from one of the weather service.
 */
export const ownErrors = (site, errors, foreign) => errors.filter((e) => !(foreign && /status of (4|5)\d\d/.test(e) && !e.includes(`${site}/`)));
