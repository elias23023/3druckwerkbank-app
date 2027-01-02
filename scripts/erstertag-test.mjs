// node scripts/erstertag-test.mjs   the first day as pure reckoning (src/lib/erstertag.ts), without a browser: what the welcome
// says about the account, the account's line in the card „Erste Schritte“, where that card stands and how it counts, when it
// waits for the workshop of the account, what a workshop without an entry says of itself (open or stored), and the hours of a
// device that nobody has counted yet.
const { bestand, ersterDruckFrisch, ersterDruckProjekt, kommtNoch, kontoHinweis, kontoSatz, kontoZeile, schritteStand, schritteWort, stundenFeld, werkstattLeer } = await import('../src/lib/erstertag.ts');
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

// ---- the three lines of the first print are a chain, and a cancelled try ticks nothing ----
st = schritteStand({ ...voll, prints: [druck('x', { status: 'abgebrochen', startedAt: '2026-12-29T08:00:00.000Z', finishedAt: '2026-12-29T08:20:00.000Z' })] }, true);
ok('started, then cancelled: nothing is ticked, the card begins again with „Ersten Druck planen“', !st.printed && !st.started && !st.booked && !st.fertig, J(st));
st = schritteStand({ ...voll, prints: [druck('x', { status: 'abgebrochen', startedAt: '2026-12-29T08:00:00.000Z' }), druck('w', { queueOrder: 1 })] }, true);
ok('a cancelled print and a second one that waits: planned, not started, the line leads to the waiting one', st.printed && !st.started && st.startId === 'w' && !st.dueId, J(st));
st = schritteStand({ ...voll, prints: [druck('b', { status: 'läuft', imported: true, startedAt: '2026-12-29T08:00:00.000Z' })] }, true);
ok('a print that runs only at the Bambu printer: planned and started together, the result is open and leads to it', st.printed && st.started && !st.booked && st.dueId === 'b', J(st));
st = schritteStand({ ...voll, prints: [druck('g', { status: 'geplant' })] }, true);
ok('a planned print that is not in the queue yet: planned, not started', st.printed && !st.started, J(st));
{ const faelle = [[], [druck('a')], [druck('a', { status: 'läuft' })], [druck('a', { status: 'läuft', imported: true })], [druck('a', { status: 'abgebrochen', startedAt: 'x' })], [druck('a', { status: 'fertig', imported: true })], [druck('a', { status: 'fertig', booked: true, imported: true })], [druck('a', { status: 'fehlgeschlagen', startedAt: 'x' })], [druck('a', { status: 'abgebrochen' }), druck('b', { status: 'fertig', booked: true })]];
  ok('in every case: no tick without the tick before it', faelle.every((prints) => { const x = schritteStand({ ...voll, prints }, true); return (!x.booked || x.started) && (!x.started || x.printed); })); }

// ---- the first print does not wait for the place of the weather ----
st = schritteStand(voll, false);
ok('printer, spool and project without a place: the card goes on with the first print', st.bereit && !st.all && !st.place && !st.fertig, J(st));
st = schritteStand({ ...voll, prints: [druck('f', { status: 'fertig', booked: true })] }, false);
ok('the first result is booked and no place was ever chosen: the card has done its work', st.bereit && !st.all && st.fertig, J(st));
ok('without a printer, a spool or a project the first print is not on', [{ ...voll, devices: [] }, { ...voll, spools: [] }, { ...voll, projects: [] }].every((x) => !schritteStand(x, true).bereit && !schritteStand({ ...x, prints: [druck('f', { status: 'fertig', booked: true })] }, true).fertig));
// the count under the head: the first print is counted alone, an open place is a line of the card but no part of that count
{ const wort = (w, place, prints = []) => schritteWort(schritteStand({ ...w, prints }, place));
  ok('the setting-up counts its four lines', wort(leer, false) === '0 von 4 erledigt' && wort({ ...voll, projects: [] }, false) === '2 von 4 erledigt' && wort({ ...voll, projects: [] }, true) === '3 von 4 erledigt', `${wort(leer, false)} | ${wort({ ...voll, projects: [] }, false)}`);
  ok('the project comes last and no place is chosen: the count goes on with the first print, not back to „0 von 4“', wort(voll, false) === 'Der erste Druck: 0 von 3 erledigt', wort(voll, false));
  ok('with a place the same words', wort(voll, true) === wort(voll, false));
  ok('planned, started, booked: one, two, three of three, with and without a place', [false, true].every((ort) => wort(voll, ort, [druck('a')]) === 'Der erste Druck: 1 von 3 erledigt' && wort(voll, ort, [druck('a', { status: 'läuft' })]) === 'Der erste Druck: 2 von 3 erledigt' && wort(voll, ort, [druck('a', { status: 'fertig', booked: true })]) === 'Der erste Druck: 3 von 3 erledigt'), wort(voll, false, [druck('a')]));
  ok('a booked result in a workshop that was emptied again: the four lines are counted, the old print is not', wort(leer, false, [druck('f', { status: 'fertig', booked: true })]) === '0 von 4 erledigt'); }
{ const karte = (await import('node:fs')).readFileSync(new URL('../src/ui/ErsteSchritte.tsx', import.meta.url), 'utf8');
  ok('the card shows the first print with `bereit` and keeps the open place as a line before it', /const liste: Step\[\] = st\.bereit \?/.test(karte) && /st\.place \? \[\] : \[steps\[0\]\]/.test(karte));
  ok('the card counts with `schritteWort` and puts no count together itself', /\{schritteWort\(st\)\}/.test(karte) && !/ von \$\{/.test(karte));
  ok('the card and the sentence of the start page wait for the workshop of the account', /kommtNoch\(/.test(karte) && /kommtNoch\(/.test((await import('node:fs')).readFileSync(new URL('../src/ui/Startsatz.tsx', import.meta.url), 'utf8'))); }

// ---- the moment after a sign-in: an empty workshop on the screen, the one of the account on its way ----
const nichts = { projects: [], spools: [], prints: [], tasks: [], devices: [], reports: [], appointments: [], shopping: [], energy: [] };
ok('a workshop without an entry is empty, also with a project in the bin or a list that is missing', werkstattLeer(nichts) && werkstattLeer({ ...nichts, projects: [{ deletedAt: '2026-12-01T10:00:00.000Z' }] }) && werkstattLeer({ ...nichts, energy: undefined }));
ok('one entry in any list and it is not empty', Object.keys(nichts).every((k) => !werkstattLeer({ ...nichts, [k]: [{}] })), Object.keys(nichts).filter((k) => werkstattLeer({ ...nichts, [k]: [{}] })).join(' '));
{ // every list that makes a workshop one with content (`hasData`, src/lib/cloud.ts) makes it not empty here: a list missing
  // in `LISTEN` would let „Werkstatt wählen“ say „Noch leer.“ over a workshop that fills only that list
  const zeile = /const hasData = [^\n]*/.exec((await import('node:fs')).readFileSync(new URL('../src/lib/cloud.ts', import.meta.url), 'utf8'))?.[0] ?? '';
  const listen = [...new Set([...zeile.matchAll(/\bs\.([a-z]+)\b/g)].map((m) => m[1]))];
  ok('every list of `hasData` counts for `werkstattLeer` (nine lists)', listen.length === 9 && listen.every((k) => !werkstattLeer({ projects: [], [k]: [{}] })), `${listen.length}: ${listen.filter((k) => werkstattLeer({ projects: [], [k]: [{}] })).join(' ')}`); }
ok('the server has not answered yet: the empty workshop says nothing', kommtNoch(noch, 'aus', true, false));
ok('signed in, the sync has not begun or loads: the workshop is on its way', kommtNoch(drin, 'aus', true, false) && kommtNoch(drin, 'lädt', true, false));
ok('signed in and loaded: a workshop that is really empty shows its card', ['bereit', 'speichert'].every((x) => !kommtNoch(drin, x, true, false)));
ok('an error or a conflict: the workshop counts as there', ['fehler', 'konflikt'].every((x) => !kommtNoch(drin, x, true, false)));
ok('nobody signed in (no service, a service, a server that is away): the card is there with the first answer', [ohne, dienst, { ...dienst, reach: 'weg' }].every((a) => ['aus', 'lädt'].every((x) => !kommtNoch(a, x, true, false))));
ok('a workshop with entries never waits', !kommtNoch(noch, 'aus', false, false) && !kommtNoch(drin, 'lädt', false, false));
ok('never in the example', !kommtNoch(noch, 'aus', true, true) && !kommtNoch(drin, 'lädt', true, true));

// ---- noughts that say nothing: the workshop on the sheet „Werkstatt wählen“, the hours of a device ----
ok('an empty workshop says so, not „0 Projekte · 0 Rollen“', bestand({ projects: 0, spools: 0 }, true) === 'Noch leer.');
ok('no running project and no spool, but something else is there: the two noughts stay true', bestand({ projects: 0, spools: 0 }, false) === '0 Projekte · 0 Rollen', bestand({ projects: 0, spools: 0 }, false));
ok('one and many', bestand({ projects: 1, spools: 1 }, false) === '1 Projekt · 1 Rolle' && bestand({ projects: 3, spools: 12 }, false) === '3 Projekte · 12 Rollen', bestand({ projects: 1, spools: 1 }, false));
{ const bogen = (await import('node:fs')).readFileSync(new URL('../src/ui/BereichBogen.tsx', import.meta.url), 'utf8'), geraet = (await import('node:fs')).readFileSync(new URL('../src/forms/GeraetSheet.tsx', import.meta.url), 'utf8');
  ok('the sheets use them: no count is put together beside `bestand`, no hours beside `stundenFeld`', (bogen.match(/bestand\(/g) ?? []).length === 2 && !/mehr\(/.test(bogen) && /stundenFeld\(d\)/.test(geraet) && !/hoursTotal/.test(geraet)); }
{ // the workshop that is not open, read from its stored state (peekWorkspace, src/lib/workspace.ts): opened once and saved without an entry
  const lager = new Map(); Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => lager.get(k) ?? null, setItem: (k, v) => { lager.set(k, String(v)); }, removeItem: (k) => { lager.delete(k); } } });
  const { peekWorkspace } = await import('../src/lib/workspace.ts');
  const lege = (state) => lager.set('3druckwerkbank:echt:v1', JSON.stringify({ state, version: 1 })), zeige = () => { const c = peekWorkspace('echt'); return c && bestand(c, c.leer); };
  ok('never stored: nothing is known of it', peekWorkspace('echt') === null);
  lege({ projects: [], spools: [], prints: [], tasks: [], devices: [], settings: { location: { name: 'x' } } });
  ok('stored without an entry (only a setting was written): „Noch leer.“, not two noughts', zeige() === 'Noch leer.', String(zeige()));
  lege({ settings: {} }); ok('a stored state without its lists, and only a project in the bin: empty too', zeige() === 'Noch leer.' && (lege({ projects: [{ deletedAt: '2026-12-01T10:00:00.000Z' }] }), zeige()) === 'Noch leer.', String(zeige()));
  lege({ projects: [], spools: [], devices: [{ kind: 'drucker' }] }); ok('only a printer is there: the two noughts stay true', zeige() === '0 Projekte · 0 Rollen', String(zeige()));
  lege({ projects: [{ archivedAt: '2026-12-01T10:00:00.000Z' }], spools: [] }); ok('only an archived project: not empty, no running project', zeige() === '0 Projekte · 0 Rollen', String(zeige()));
  lege({ projects: [{}, {}], spools: [{}] }); ok('a workshop with entries: its numbers', zeige() === '2 Projekte · 1 Rolle', String(zeige()));
  lager.set('3druckwerkbank:echt:v1', '{"state":{"projects":7}}'); ok('a broken stored state: nothing is said, nothing throws', peekWorkspace('echt') === null && (lager.set('3druckwerkbank:echt:v1', '{'), peekWorkspace('echt')) === null);
  const bogen = (await import('node:fs')).readFileSync(new URL('../src/ui/BereichBogen.tsx', import.meta.url), 'utf8');
  ok('the sheet hands that on to the card of the own workshop', /leer=\{workspace === 'echt' \? leer : !!peek\?\.leer\}/.test(bogen));
  ok('signed in, the line of the open workshop: loading comes before empty, empty before the numbers', /\{!offen \|\| kommt \? 'Die Werkstatt wird geladen …' : leer \? 'Die offene Werkstatt ist noch leer\.' : `Offen: \$\{bestand\(here, false\)\}`\}/.test(bogen)); }
const ger = (kind, hoursTotal = 0, more = {}) => ({ kind, hoursTotal, ...more });
ok('a printer nobody has counted yet: a dash, not „0 h“', stundenFeld(ger('drucker')) === '–', String(stundenFeld(ger('drucker'))));
ok('a printer with hours, and a nought typed in by hand: the number', stundenFeld(ger('drucker', 412.4)) === '412 h' && stundenFeld(ger('drucker', 0, { hoursSetAt: '2026-12-29T08:00:00.000Z' })) === '0 h', `${stundenFeld(ger('drucker', 412.4))} ${stundenFeld(ger('drucker', 0, { hoursSetAt: 'x' }))}`);
ok('an AMS and a dryer have the field only with hours', stundenFeld(ger('ams')) === null && stundenFeld(ger('trockner')) === null && stundenFeld(ger('trockner', 0, { hoursSetAt: 'x' })) === null && stundenFeld(ger('trockner', 30)) === '30 h' && stundenFeld(ger('ams', 120)) === '120 h', `${stundenFeld(ger('trockner', 30))} ${stundenFeld(ger('ams', 120))}`);
ok('a tool never has hours', stundenFeld(ger('werkzeug', 5)) === null);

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
