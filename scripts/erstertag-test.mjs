// node scripts/erstertag-test.mjs   the first day as pure reckoning (src/lib/erstertag.ts), without a browser: what the welcome
// says about the account, the account's line in the card „Erste Schritte“, and where that card stands.
const { kontoSatz, kontoZeile, schritteStand } = await import('../src/lib/erstertag.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);

// ---- the welcome's line about the account: only what the page can keep ----
const noch = { ready: false, configured: false, user: null }, ohne = { ready: true, configured: false, user: null };
const dienst = { ready: true, configured: true, user: null }, drin = { ready: true, configured: true, user: { email: 'a@example.com' } };
ok('no answer of the server yet: nothing is said', kontoSatz(noch, true) === '' && kontoSatz({ ...noch, configured: true }, true) === '');
ok('a page without an account service: no word of an account', !/Konto/.test(kontoSatz(ohne, true)) && /in diesem Browser/.test(kontoSatz(ohne, true)), kontoSatz(ohne, true));
let s = kontoSatz(dienst, true);
ok('Node server, nobody signed in: it works without, what the account is for, and that it can wait', /^Ohne Konto bleibt alles in diesem Browser\./.test(s) && /auf jedem Gerät/.test(s) && /mit anderen teilen/.test(s) && /Das geht auch später\.$/.test(s), s);
s = kontoSatz(dienst, false);
ok('the PHP way knows no shared workshop: sharing is not promised', /auf jedem Gerät\. Das geht auch später\.$/.test(s) && !/teilen/.test(s), s);
s = kontoSatz(drin, true);
ok('signed in already (the private site): no offer, the sentence names the address', /a@example\.com/.test(s) && /in deinem Konto gespeichert/.test(s) && !/brauchst|später/.test(s), s);
ok('every sentence ends with a full stop and has no dash', [kontoSatz(ohne, true), kontoSatz(dienst, true), kontoSatz(dienst, false), kontoSatz(drin, true)].every((x) => /\.$/.test(x) && !/[–—]/.test(x)));

// ---- the account's line in „Erste Schritte“ ----
ok('Node server, nobody signed in: the line offers the account', kontoZeile(dienst, true) === 'offen');
ok('signed in: the line only says so', kontoZeile(drin, true) === 'dabei');
ok('no line in the PHP build, without a service, and before the server answered', kontoZeile(dienst, false) === null && kontoZeile(drin, false) === null && kontoZeile(ohne, true) === null && kontoZeile(noch, true) === null);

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

console.log(bad ? `\n${bad} FAIL` : '\nall cases OK'); process.exit(bad ? 1 : 0);
