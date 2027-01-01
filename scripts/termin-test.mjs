/** Appointments: the fields of the sheet and what is stored, the calendar file, and where an appointment stands on the day (src/lib/termin.ts, kalender.ts, heuteplan.ts). Run in Europe/Vienna: `node scripts/termin-test.mjs` */
process.env.TZ = 'Europe/Vienna';
import assert from 'node:assert/strict';
const { terminZeit, terminFelder, terminStart, vorbei, tagwahl, andereZeit, inTagen } = await import('../src/lib/termin.ts');
const { endEintrag, kalenderdatei, kalendername } = await import('../src/lib/kalender.ts');
const { ansteht, alsNaechstes, tagessatz, terminLage, ERINNERT_TAGE } = await import('../src/lib/heuteplan.ts');
const { tagesband, bandzeit } = await import('../src/lib/tagesband.ts');
let n = 0; const ok = (name, a, ...r) => { const b = r.length ? r[0] : true; assert.deepEqual(a, b, name); n++; console.log(`ok   ${name}`); };
const NOW = new Date(2026, 10, 13, 12, 40);   // a Friday
const lokal = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const T = (at, x = {}) => ({ id: 'a', title: 'Paket', at, kind: 'termin', ...x });
const E = (at, x = {}) => T(at, { kind: 'erinnerung', ...x });

// (ausdauer-11) a date n days on keeps the hour of the clock, over both changes of the clocks
for (const [ab, n, bis] of [[[2027, 2, 27, 23, 30], 7, [2027, 3, 3, 23, 30]], [[2026, 9, 20, 0, 20], 14, [2026, 10, 3, 0, 20]], [[2026, 11, 31, 12, 0], 60, [2027, 2, 1, 12, 0]]]) ok(`${n} days after ${new Date(...ab).toDateString()}`, inTagen(n, new Date(...ab)), new Date(...bis).toISOString());
// what is stored
ok('winter: 9:00 in Vienna is 8:00 UTC', terminZeit({ tag: '2026-12-31', zeit: '09:00' }), { at: '2026-12-31T08:00:00.000Z', allDay: undefined });
ok('summer: 9:00 in Vienna is 7:00 UTC', terminZeit({ tag: '2026-07-01', zeit: '09:00' }), { at: '2026-07-01T07:00:00.000Z', allDay: undefined });
ok('without an hour: the whole day, stored as its day', terminZeit({ tag: '2026-07-01', zeit: '' }), { at: '2026-07-01T00:00:00.000Z', allDay: true });
ok('no day: nothing', terminZeit({ tag: '', zeit: '09:00' }), undefined);
for (const f of [{ tag: '2026-03-29', zeit: '10:15' }, { tag: '2026-10-25', zeit: '01:30' }, { tag: '2027-01-01', zeit: '' }]) ok(`there and back: ${f.tag} ${f.zeit || 'whole day'}`, terminFelder(terminZeit(f)), f);
ok('a new one starts at the next full hour', terminStart(NOW), { tag: '2026-11-13', zeit: '13:00' });
ok('... late in the evening tomorrow at nine', terminStart(new Date(2026, 11, 31, 22, 10)), { tag: '2027-01-01', zeit: '09:00' });
ok('... from the band at the place that was tapped', terminStart(NOW, new Date(2026, 10, 14, 1, 30).getTime()), { tag: '2026-11-14', zeit: '01:30' });
ok('the past is told', [vorbei({ tag: '2026-11-13', zeit: '12:00' }, NOW), vorbei({ tag: '2026-11-13', zeit: '12:40' }, NOW), vorbei({ tag: '2026-11-13', zeit: '' }, NOW), vorbei({ tag: '2026-11-12', zeit: '' }, NOW)], [true, false, false, true]);
ok('days one tap away: Friday', tagwahl(NOW).map((x) => `${x.wort} ${x.tag.slice(8)}`), ['Heute 13', 'Morgen 14', 'Montag 16', 'In einer Woche 20']);
ok('... on a Monday the Saturday', tagwahl(new Date(2026, 10, 16)).map((x) => x.wort), ['Heute', 'Morgen', 'Samstag', 'In einer Woche']);
for (let i = 0; i < 400; i++) { const w = tagwahl(new Date(2026, 0, 1 + i, 23, 30)); assert.equal(new Set(w.map((x) => x.tag)).size, w.length, 'no day twice'); assert.ok(w.every((x, k) => !k || x.tag > w[k - 1].tag), 'in order'); }
ok('no day twice and always in order, 400 days long', true);

// where it stands
ok('today at its hour', terminLage(T(lokal(2026, 11, 13, 15)), NOW).wann, '15:00');
ok('tomorrow with its hour', terminLage(T(lokal(2026, 11, 14, 9)), NOW).wann, 'Morgen 09:00');
ok('later by its date', terminLage(T(lokal(2026, 11, 20, 9)), NOW).wann, '20.11.');
ok('the whole day: today, tomorrow', [terminLage(T('2026-11-13T00:00:00.000Z', { allDay: true }), NOW).wann, terminLage(T('2026-11-14T00:00:00.000Z', { allDay: true }), NOW).wann], ['Heute', 'Morgen']);
ok('... still today at 23:50, gone after midnight', [!!terminLage(T('2026-11-13T00:00:00.000Z', { allDay: true }), new Date(2026, 10, 13, 23, 50)), terminLage(T('2026-11-13T00:00:00.000Z', { allDay: true }), new Date(2026, 10, 14, 0, 5))], [true, undefined]);
ok('an appointment is over an hour after it began', [!!terminLage(T(lokal(2026, 11, 13, 12)), NOW), terminLage(T(lokal(2026, 11, 13, 11, 30)), NOW)], [true, undefined]);
ok('a reminder stays until it is ticked', [terminLage(E(lokal(2026, 11, 13, 10)), NOW).late, terminLage(E(lokal(2026, 11, 13, 10), { doneAt: lokal(2026, 11, 13, 11) }), NOW)], [true, undefined]);
ok(`... at most ${ERINNERT_TAGE} days`, [!!terminLage(E(lokal(2026, 11, 7, 10)), NOW), terminLage(E(lokal(2026, 11, 5, 10)), NOW)], [true, undefined]);
ok('a date that cannot be read says nothing', terminLage(T('morgen'), NOW), undefined);
const liste = ansteht({ appointments: [T(lokal(2026, 11, 20, 9), { id: 'b' }), E(lokal(2026, 11, 12, 10), { id: 'c' }), T(lokal(2026, 11, 13, 15), { id: 'd' })], projects: [], wartung: [] }, NOW);
ok('one list: the missed reminder first, then by time; only a reminder has a tick', liste.map((x) => [x.terminId, x.late, !!x.hakbar]), [['c', true, true], ['d', false, false], ['b', false, false]]);
// once, not twice, and never in the greeting
const leer = { laeufe: [], faellig: [], tasks: [], appointments: [], kommt: [] };
let b = tagesband({ ...leer, appointments: [E(lokal(2026, 11, 12, 10), { id: 'c' }), T('2026-11-13T00:00:00.000Z', { id: 'g', allDay: true }), T(lokal(2026, 11, 13, 15), { id: 'd' })], kommt: ansteht({ appointments: [E(lokal(2026, 11, 12, 10), { id: 'c' }), T('2026-11-13T00:00:00.000Z', { id: 'g', allDay: true }), T(lokal(2026, 11, 13, 15), { id: 'd' })], projects: [], wartung: [] }, NOW) }, NOW);
ok('the band has the one with an hour, the rest stands beside it, nothing twice', [b.punkte.map((p) => p.terminId), b.ausserdem.map((x) => x.terminId)], [['d'], ['c', 'g']]);
ok('the greeting names what is still to come, not the missed one', [tagessatz({ tasks: [], prints: [], appointments: [E(lokal(2026, 11, 12, 10))] }, NOW).includes('Paket'), tagessatz({ tasks: [], prints: [], appointments: [T(lokal(2026, 11, 13, 15))] }, NOW)], [false, 'Als Nächstes: Paket (in 2 h).']);
ok('"Als Nächstes" of the phone: a ticked reminder is gone, the whole day says Heute', alsNaechstes({ prints: [], appointments: [E(lokal(2026, 11, 13, 15), { doneAt: lokal(2026, 11, 13, 12) }), T('2026-11-13T00:00:00.000Z', { id: 'g', allDay: true })], wartung: [], tasks: [], projects: [] }, NOW).map((x) => [x.key, x.t]), [['a:g', 'Heute']]);
b = { von: NOW.getTime(), bis: NOW.getTime() + 12 * 3600_000 };
ok('a click on the band: the quarter hour, never one that is over', [0, 0.5, 1].map((x) => new Date(bandzeit(b, x)).getMinutes() % 15), [0, 0, 0]);
ok('... the left edge is still to come', bandzeit(b, 0) > b.von);

// what began a moment ago, just after midnight, and a date a year away
const NACHTS = new Date(2026, 10, 14, 0, 10), DAVOR = lokal(2026, 11, 13, 23, 40);
ok('begun before midnight: it says Gestern', terminLage(T(DAVOR), NACHTS).wann, 'Gestern 23:40');
const naechst = (a, now) => alsNaechstes({ prints: [], appointments: [a], wartung: [], tasks: [], projects: [] }, now).map((x) => x.t);
ok('"Als Nächstes" of the phone: a begun appointment keeps its own hour, not the one on the clock', [naechst(T(lokal(2026, 11, 13, 11, 40)), new Date(2026, 10, 13, 12, 20)), naechst(T(DAVOR), NACHTS), naechst(T(lokal(2026, 11, 14, 9)), NOW)], [['11:40'], ['Gestern 23:40'], ['Morgen']]);
ok('a date that far away carries its year', [terminLage(T(lokal(2027, 11, 13, 15)), NOW).wann, terminLage(T(lokal(2027, 9, 1, 15)), NOW).wann], ['13.11.2027', '1.9.']);
// the hour that does not exist (only where the clocks change; TZ of the machine)
{ const tz = process.env.TZ; process.env.TZ = 'Europe/Vienna';
  ok('the clocks go forward: 02:30 is kept as 03:30, and the sheet can say so', [andereZeit({ tag: '2027-03-28', zeit: '02:30' }), andereZeit({ tag: '2027-03-28', zeit: '03:30' }), andereZeit({ tag: '2027-03-28', zeit: '' }), andereZeit({ tag: '2027-03-27', zeit: '02:30' })], ['03:30', undefined, undefined, undefined]);
  if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }

// the calendar file
const zeilen = (s) => s.replace(/\r\n /g, '').split('\r\n');
let k = kalenderdatei({ id: 'a-1', title: 'Dübel, 6 mm; \\ und\nmehr', at: '2026-07-01T07:00:00.000Z', notiz: 'Regal' }, Date.parse('2026-06-01T10:00:00Z'));
ok('every line ends with CR LF, the file with one', k.endsWith('END:VCALENDAR\r\n') && !/[^\r]\n/.test(k));
ok('comma, semicolon, backslash and line break are escaped', zeilen(k).find((x) => x.startsWith('SUMMARY')), 'SUMMARY:Dübel\\, 6 mm\\; \\\\ und\\nmehr');
ok('the moment in UTC: 9:00 in summer', zeilen(k).filter((x) => /^DT(START|END|STAMP)/.test(x)), ['DTSTAMP:20260601T100000Z', 'DTSTART:20260701T070000Z', 'DTEND:20260701T080000Z']);
ok('the whole day is a date, its end the next day (over the turn of the year)', zeilen(kalenderdatei({ id: 'x', title: 'x', at: '2026-12-31T00:00:00.000Z', allDay: true }, 0)).filter((x) => /^DT(START|END)/.test(x)), ['DTSTART;VALUE=DATE:20261231', 'DTEND;VALUE=DATE:20270101']);
ok('a reminder rings, an appointment has no alarm of its own', [kalenderdatei({ id: 'x', title: 'x', at: lokal(2026, 11, 13, 15), erinnerung: true }, 0).includes('TRIGGER:PT0S'), k.includes('VALARM')], [true, false]);
k = kalenderdatei({ id: 'x', title: 'Größe 🧵 '.repeat(20), at: lokal(2026, 11, 13, 15) }, 0);
ok('long lines are folded at 75 bytes, no letter is cut', k.split('\r\n').every((l) => Buffer.byteLength(l) <= 75) && zeilen(k).some((x) => x === `SUMMARY:${'Größe 🧵 '.repeat(20)}`));
ok('a title cannot smuggle lines into the file', !zeilen(kalenderdatei({ id: 'x\r\nX:1', title: 'a\r\nEND:VEVENT', at: lokal(2026, 11, 13, 15) }, 0)).some((l) => l === 'X:1') && zeilen(kalenderdatei({ id: 'x', title: 'a\r\nEND:VEVENT', at: lokal(2026, 11, 13, 15) }, 0)).filter((l) => l === 'END:VEVENT').length === 1);
{ const e = endEintrag({ id: 'p1', name: 'Halter', plannedEnd: '2026-12-31' });
  ok('the planned end of a project is a whole day', zeilen(kalenderdatei(e, 0)).filter((x) => /^(DT(START|END)|SUMMARY)/.test(x)), ['DTSTART;VALUE=DATE:20261231', 'DTEND;VALUE=DATE:20270101', 'SUMMARY:Halter: Endtermin']);
  ok('no end, a broken one or a closed project: no entry', [endEintrag({ id: 'p', name: 'x' }), endEintrag({ id: 'p', name: 'x', plannedEnd: 'bald' }), endEintrag({ id: 'p', name: 'x', plannedEnd: '2026-12-31', archivedAt: '2026-12-01' })].every((x) => x === undefined), true); }
ok('the name of the file', [kalendername('Paket abholen (Post/Hermes)'), kalendername('!!!')], ['Paket-abholen-Post-Hermes.ics', 'Termin.ics']);
console.log(`\n${n} ok`);
