// node scripts/erstertag-test.mjs   the first day as pure reckoning (src/lib/erstertag.ts), without a browser: what the welcome
// says about the account, the account's line in the card „Erste Schritte“, and where that card stands.
const { ersterDruckFrisch, ersterDruckProjekt, kontoHinweis, kontoSatz, kontoZeile, schritteStand } = await import('../src/lib/erstertag.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);

// ---- the welcome's line about the account: only what the page can keep ----
const noch = { ready: false, configured: false, user: null }, ohne = { ready: true, configured: false, user: null };
const dienst = { ready: true, configured: true, user: null }, drin = { ready: true, configured: true, user: { email: 'a@example.com' } };
ok('no answer of the server yet: nothing is said', kontoSatz(noch) === '' && kontoSatz({ ...noch, configured: true }) === '');
ok('a page without an account service: no word of an account', !/Konto/.test(kontoSatz(ohne)) && /in diesem Browser/.test(kontoSatz(ohne)), kontoSatz(ohne));
let s = kontoSatz(dienst);
ok('a server, nobody signed in: it works without, what the account is for, and that it can wait', /^Ohne Konto bleibt alles in diesem Browser\./.test(s) && /auf jedem Gerät/.test(s) && /mit anderen teilen/.test(s) && /Das geht auch später\.$/.test(s), s);
s = kontoSatz(drin);
ok('signed in already (the private site): no offer, the sentence names the address', /a@example\.com/.test(s) && /in deinem Konto gespeichert/.test(s) && !/brauchst|später/.test(s), s);
ok('every sentence ends with a full stop and has no dash', [kontoSatz(ohne), kontoSatz(dienst), kontoSatz(drin)].every((x) => /\.$/.test(x) && !/[–—]/.test(x)));

// ---- the account's line in „Erste Schritte“ ----
ok('a server, nobody signed in: the line offers the account', kontoZeile(dienst) === 'offen');
ok('signed in: the line only says so', kontoZeile(drin) === 'dabei');
ok('no line without a service and before the server answered', kontoZeile(ohne) === null && kontoZeile(noch) === null && kontoZeile({ ...noch, configured: true }) === null);

// ---- the line beside „Konto & Abgleich“ in the settings: only the ways to sign in that this page has ----
ok('settings: no answer of the server yet, or the server is away: nothing is said', kontoHinweis(noch) === '' && kontoHinweis({ ...dienst, reach: 'weg' }) === '' && kontoHinweis({ ...ohne, reach: 'weg' }) === '');
ok('settings: a page without an account service says so and promises no sign-in', kontoHinweis(ohne) === 'Hier gibt es kein Konto. Alles bleibt in diesem Browser.' && !/Anmelden|Google/.test(kontoHinweis({ ...ohne, google: true })), kontoHinweis(ohne));
ok('settings: a server without Google names the e-mail alone', kontoHinweis(dienst) === 'Anmelden mit E-Mail: dieselbe Werkstatt auf jedem Gerät.' && kontoHinweis({ ...dienst, google: false, reach: 'ok' }) === kontoHinweis(dienst), kontoHinweis(dienst));
ok('settings: Google is named only where it is set up', kontoHinweis({ ...dienst, google: true }) === 'Anmelden mit Google oder E-Mail: dieselbe Werkstatt auf jedem Gerät.', kontoHinweis({ ...dienst, google: true }));
ok('settings: signed in: the address, no offer (also while the server is away)', kontoHinweis({ ...drin, google: true }) === 'Angemeldet als a@example.com.' && kontoHinweis({ ...drin, reach: 'weg' }) === 'Angemeldet als a@example.com.', kontoHinweis(drin));
{ const about = (await import('node:fs')).readFileSync(new URL('../src/ui/About.tsx', import.meta.url), 'utf8');
  ok('settings: About.tsx shows that sentence and no fixed promise of Google', /\{kontoHinweis\(auth\)\}/.test(about) && !/Anmelden mit Google/.test(about));
  // the numbers of the settings go through Zahlfeld: an emptied field must not write 0 into settings that are synced
  ok('settings: no bare number field writes into the settings (a slider may)', !/type="number"(?:(?!\/>).)*setSettings\(/.test(about) && (about.match(/<Zahlfeld /g) ?? []).length >= 3, String((about.match(/<Zahlfeld /g) ?? []).length)); }

// ---- where the card stands ----
const leer = { devices: [], spools: [], projects: [], prints: [] };
const druck = (id, extra = {}) => ({ id, status: 'wartend', printerId: 'd1', queueOrder: 0, ...extra });
let st = schritteStand(leer, false);
ok('the empty workshop: nothing ticked, not finished', !st.place && !st.printer && !st.spool && !st.project && !st.all && !st.fertig && !st.startId && !st.dueId, J(st));
st = schritteStand({ ...leer, devices: [{ kind: 'werkzeug' }, { kind: 'ams' }], projects: [{ deletedAt: '2026-12-01T10:00:00.000Z' }] }, true);
ok('a tool and an AMS are no printer, a deleted project is no project', st.place && !st.printer && !st.project && !st.all, J(st));
const voll = { devices: [{ kind: 'drucker' }], spools: [{ id: 's1' }], projects: [{}], prints: [] };
st = schritteStand(voll, true);
ok('all four: the card goes on with the first print, nothing planned yet', st.all && !st.printed && !st.started && !st.booked && !st.fertig, J(st));
ok('without a place the four are not complete', !schritteStand(voll, false).all);
st = schritteStand({ ...voll, prints: [druck('a', { queueOrder: 2 }), druck('b', { queueOrder: 1 })] }, true);
ok('two prints wait: planned, the line „Start eintragen“ leads to the first in the queue', st.printed && !st.started && st.startId === 'b', J(st));
st = schritteStand({ ...voll, prints: [druck('a', { queueOrder: 1 }), druck('l', { status: 'läuft', startedAt: '2026-12-29T08:00:00.000Z' }), druck('c', { queueOrder: 5, printerId: 'd2' })] }, true);
ok('the printer of the first waiting print is busy: the line leads to the one in front of a free printer', st.startId === 'c' && st.started && st.dueId === 'l', J(st));
st = schritteStand({ ...voll, prints: [druck('l', { status: 'läuft' }), druck('m', { status: 'läuft', resultDue: true })] }, true);
ok('„Ergebnis buchen“ leads to the print whose time is up', st.dueId === 'm', J(st));
st = schritteStand({ ...voll, prints: [druck('i', { status: 'fertig', imported: true, startedAt: '2026-12-28T08:00:00.000Z' })] }, true);
ok('a print taken over from the Bambu cloud is neither planned nor started here', !st.printed && !st.started && !st.fertig, J(st));
st = schritteStand({ ...voll, prints: [druck('f', { status: 'fertig', booked: true, startedAt: '2026-12-28T08:00:00.000Z' })] }, true);
ok('the first result is booked: the card has nothing left to show', st.printed && st.started && st.booked && st.fertig, J(st));
st = schritteStand({ ...leer, prints: [druck('f', { status: 'fertig', booked: true })] }, false);
ok('a booked result in a workshop that was emptied again: not finished, the four lines are open', st.booked && !st.all && !st.fertig, J(st));

// ---- „Ersten Druck planen“ with several running projects: the one worked on last, not simply the newest ----
const pr = (id, updatedAt, createdAt = '2026-12-01T08:00:00.000Z') => ({ id, updatedAt, createdAt });
ok('no running project: nothing to open', ersterDruckProjekt([]) === undefined);
ok('one project: that one', ersterDruckProjekt([pr('a', '2026-12-02T08:00:00.000Z')])?.id === 'a');
const zwei = [pr('neu', '2026-12-10T08:00:00.000Z', '2026-12-10T08:00:00.000Z'), pr('alt', '2026-12-05T08:00:00.000Z')];
ok('two: the one changed last', ersterDruckProjekt(zwei)?.id === 'neu' && ersterDruckProjekt([...zwei].reverse())?.id === 'neu');
ok('a task added later counts as work on its project', ersterDruckProjekt(zwei, [{ projectId: 'alt', createdAt: '2026-12-11T08:00:00.000Z' }])?.id === 'alt');
ok('a task without a project or a date changes nothing', ersterDruckProjekt(zwei, [{ createdAt: '2026-12-12T08:00:00.000Z' }, { projectId: 'alt' }])?.id === 'neu');
ok('without a change its beginning counts; equal ones keep the order of the store', ersterDruckProjekt([pr('x', undefined), pr('y', undefined)])?.id === 'x');

// ---- the small feast: the first booked result, for the rest of the day on which it was entered ----
const am = (t, h, m = 0) => new Date(2026, 11, t, h, m).getTime(), iso = (...a) => new Date(am(...a)).toISOString(), g = (finishedAt, more = {}) => ({ status: 'fertig', booked: true, finishedAt, ...more });
const JETZT = am(30, 12);
ok('booked an hour ago: said, and still at eleven at night and at four', [am(30, 12), am(30, 23), am(31, 4)].every((t) => ersterDruckFrisch([g(iso(30, 11)), { status: 'wartend' }], t)));
ok('at five the next morning the place is free', !ersterDruckFrisch([g(iso(30, 11))], am(31, 5)));
ok('ended last night, booked this morning: the feast is today', ersterDruckFrisch([g(iso(29, 22), { bookedAt: iso(30, 8) })], JETZT) && !ersterDruckFrisch([g(iso(29, 22))], JETZT));
ok('booked at two in the night: until five', ersterDruckFrisch([g(iso(30, 1), { bookedAt: iso(30, 2) })], am(30, 4)) && !ersterDruckFrisch([g(iso(30, 1), { bookedAt: iso(30, 2) })], am(30, 5)));
ok('without a date, with a broken one, or not booked: not said', !ersterDruckFrisch([g(undefined)], JETZT) && !ersterDruckFrisch([g(iso(30, 11), { bookedAt: 'x' })], JETZT) && !ersterDruckFrisch([g(iso(30, 11), { booked: false })], JETZT));
ok('several results: never; one taken over from Bambu does not count', !ersterDruckFrisch([g(iso(30, 11)), g(iso(1, 11))], JETZT) && ersterDruckFrisch([g(iso(30, 11)), g(iso(29, 11), { imported: true })], JETZT));

console.log(bad ? `\n${bad} FAIL` : '\nall cases OK'); process.exit(bad ? 1 : 0);
