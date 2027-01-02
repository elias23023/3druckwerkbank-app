// node scripts/projektreihe-test.mjs   the reckoning behind the row of project islands, the wooden signs of the neighbours, the
// sign of the Projekte main island and the gallery of the archive (src/lib/projektreihe.ts) and the layout that follows the
// filter (src/scene/worldLayouts.ts), without a browser.
process.env.TZ = 'Europe/Vienna';
const { passt, filterAn, platz, projektZustand, projekteStand, sortiere, findet, falte, archivHeu, archivStoff, wiederentdeckt, kurz, KEIN_FILTER, FILTER_AB, filterZeigen, wahlZeigen, andereWerkstatt, endMarke, STATIONEN } = await import('../src/lib/projektreihe.ts');
const { STAGES } = await import('../src/types.ts');
const { projectCarousel } = await import('../src/scene/worldLayouts.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);
const P = (id, extra = {}) => ({ id, name: id, description: '', type: 'Halterung', areas: [], tags: [], stage: 'Idee', progress: 0, favorite: false, updatedAt: '2026-11-01T10:00:00.000Z', ...extra });
const now = new Date(2026, 11, 13, 17, 12).getTime();
const druck = (id, projectId, extra = {}) => ({ id, projectId, printerId: 'd1', name: id, kind: 'final', status: 'läuft', estimatedMinutes: 184, startedAt: new Date(now - 84 * 60_000).toISOString(), gramsPlanned: 50, queueOrder: 0, ...extra });

// ---- filter ----
const nie = () => false;
const liste = [P('a', { favorite: true }), P('b', { stage: 'Druck' }), P('c', { stage: 'Planung', type: 'Deko', areas: ['Garten'] }), P('d', { stage: 'Nacharbeit', favorite: true, areas: ['Garten'] })];
ok('no filter: everything passes, filterAn is false', liste.every((p) => passt(p, KEIN_FILTER, nie)) && !filterAn(KEIN_FILTER));
ok('Favoriten', J(liste.filter((p) => passt(p, { status: 'fav' }, nie)).map((p) => p.id)) === '["a","d"]');
ok('Geplant = Idee and Planung, Aktiv = the rest', J(liste.filter((p) => passt(p, { status: 'geplant' }, nie)).map((p) => p.id)) === '["a","c"]' && J(liste.filter((p) => passt(p, { status: 'aktiv' }, nie)).map((p) => p.id)) === '["b","d"]');
ok('Blockiert asks the rule handed in', J(liste.filter((p) => passt(p, { status: 'blockiert' }, (p) => p.id === 'c')).map((p) => p.id)) === '["c"]');
ok('kind and area narrow further', J(liste.filter((p) => passt(p, { status: 'alle', bereich: 'Garten' }, nie)).map((p) => p.id)) === '["c","d"]' && J(liste.filter((p) => passt(p, { status: 'fav', bereich: 'Garten' }, nie)).map((p) => p.id)) === '["d"]' && filterAn({ status: 'alle', typ: 'Deko' }));

// ---- the controls of the filter (PA-G1) ----
ok('few projects, no filter: no controls; from FILTER_AB on: controls', !filterZeigen(FILTER_AB - 1, KEIN_FILTER) && filterZeigen(FILTER_AB, KEIN_FILTER) && FILTER_AB === 8);
ok('a filter that is on keeps its controls, however few projects are left', filterZeigen(3, { status: 'fav' }) && filterZeigen(1, { status: 'alle', typ: 'Deko' }) && filterZeigen(0, { status: 'alle', bereich: 'Garten' }));
ok('a select needs two values, but a chosen value keeps its select', !wahlZeigen(1, undefined) && !wahlZeigen(0, undefined) && wahlZeigen(2, undefined) && wahlZeigen(1, 'Deko') && wahlZeigen(0, 'Garten'));
ok('a filter from another shared workshop does not carry over; signed out or unknown is no other workshop', andereWerkstatt(3, 5) && !andereWerkstatt(3, 3) && !andereWerkstatt(undefined, 5) && !andereWerkstatt(null, 5) && !andereWerkstatt(3, null));
// (PA-G2) a copy is an idea and no favourite: these filters would hide it, so Duplizieren lifts them
const kopie = P('k', { stage: 'Idee', favorite: false });
ok('a fresh copy is hidden by Favoriten, Aktiv and Blockiert, not by Geplant', !passt(kopie, { status: 'fav' }, nie) && !passt(kopie, { status: 'aktiv' }, nie) && !passt(kopie, { status: 'blockiert' }, nie) && passt(kopie, { status: 'geplant' }, nie));

// ---- place ----
ok('place without a filter: "3 von 20"', platz(2, 20, 20, KEIN_FILTER) === '3 von 20', platz(2, 20, 20, KEIN_FILTER));
ok('place with a status filter: "2 von 5 Favoriten"', platz(1, 5, 20, { status: 'fav' }) === '2 von 5 Favoriten', platz(1, 5, 20, { status: 'fav' }));
ok('place with a select only: "1 von 3 gefiltert"', platz(0, 3, 20, { status: 'alle', typ: 'Deko' }) === '1 von 3 gefiltert');
ok('blocked: "1 von 2 blockiert"; nothing shown: empty', platz(0, 2, 20, { status: 'blockiert' }) === '1 von 2 blockiert' && platz(-1, 0, 20, { status: 'fav' }) === '');

// ---- one answer for name sign and wooden sign ----
let z = projektZustand(P('a', { stage: 'Nacharbeit' }), [druck('x', 'a')], false, now);
ok('a running print wins over the station: "druckt · noch 1 h 40" / "Wird gedruckt"', z.art === 'druckt' && z.schild === 'druckt · noch 1 h 40' && z.wort === 'Wird gedruckt' && Math.round(z.restMin) === 100, J(z));
z = projektZustand(P('a'), [druck('x', 'a', { resultDue: true })], true, now);
ok('a result that is due comes first, even when blocked', z.art === 'ergebnis' && z.schild === 'Ergebnis buchen', J(z));
// what the printer reports counts before the estimate (laeufe, src/lib/tagwerk.ts)
z = projektZustand(P('a'), [druck('x', 'a')], false, now, [{ printId: 'x', zustand: 'druckt', restMin: 25 }]);
ok('the rest the printer reports, not the estimate', z.restMin === 25 && z.schild === 'druckt · noch 25 min', z);
z = projektZustand(P('a'), [druck('x', 'a', { resultDue: true })], false, now, [{ printId: 'x', zustand: 'druckt', restMin: 12 }]);
ok('the estimate is up but the printer still prints: no result to book yet', z.art === 'druckt' && z.restMin === 12, z);
z = projektZustand(P('a'), [druck('x', 'a')], false, now, [{ printId: 'x', zustand: 'pause' }]);
ok('a paused print says so and has no rest', z.art === 'druckt' && z.schild === 'Druck pausiert' && z.restMin === undefined, z);
z = projektZustand(P('a', { stage: 'Druck' }), [druck('x', 'other')], true, now);
ok('blocked wins over the station; prints of other projects do not count', z.art === 'blockiert' && z.schild === 'Blockiert', J(z));
z = projektZustand(P('a', { stage: 'Konstruktion' }), [druck('x', 'a', { status: 'wartend' })], false, now);
ok('a waiting print is no running print: the station', z.art === 'station' && z.schild === 'Konstruktion', J(z));
ok('short durations', kurz(100) === '1 h 40' && kurz(120) === '2 h' && kurz(25) === '25 min' && kurz(-3) === '0 min');

// ---- the sign of the Projekte main island ----
ok('no project: no sign', projekteStand([]) === undefined);
ok('one idea: "1 Idee", two: "2 Ideen" (an idea does not run)', projekteStand([P('a')]) === '1 Idee' && projekteStand([P('a'), P('b')]) === '2 Ideen');
ok('all at work: "1 Projekt in Arbeit" / "3 Projekte in Arbeit"', projekteStand([P('a', { stage: 'Druck' })]) === '1 Projekt in Arbeit' && projekteStand([1, 2, 3].map((i) => P('p' + i, { stage: 'Konstruktion' }))) === '3 Projekte in Arbeit');
ok('mixed: "3 Projekte, 1 in Arbeit"', projekteStand([P('a'), P('b', { stage: 'Planung' }), P('c', { stage: 'Druck' })]) === '3 Projekte, 1 in Arbeit', String(projekteStand([P('a'), P('b', { stage: 'Planung' }), P('c', { stage: 'Druck' })])));
ok('idea and plan, nothing at work: "2 Projekte geplant"', projekteStand([P('a'), P('b', { stage: 'Planung' })]) === '2 Projekte geplant');

// ---- orders of the overview ----
const s = [P('b', { name: 'Zahnrad', stage: 'Druck', progress: 40, updatedAt: '2026-11-03T10:00:00.000Z' }), P('a', { name: 'ähre', stage: 'Idee', updatedAt: '2026-11-05T10:00:00.000Z' }), P('c', { name: 'Bild 10', stage: 'Druck', progress: 80, updatedAt: '2026-11-01T10:00:00.000Z' }), P('d', { name: 'Bild 9', stage: 'Qualität' })];
ok('"reihe" keeps the order handed in and never changes the list', J(sortiere(s, 'reihe').map((p) => p.id)) === '["b","a","c","d"]' && sortiere(s, 'name') !== s && s[0].id === 'b');
ok('by name: German order, numbers as numbers', J(sortiere(s, 'name').map((p) => p.name)) === '["ähre","Bild 9","Bild 10","Zahnrad"]', J(sortiere(s, 'name').map((p) => p.name)));
ok('last changed first', J(sortiere(s, 'neu').map((p) => p.id)) === '["a","b","c","d"]', J(sortiere(s, 'neu').map((p) => p.id)));
ok('by station: furthest first, then progress', J(sortiere(s, 'station').map((p) => p.id)) === '["d","c","b","a"]', J(sortiere(s, 'station').map((p) => p.id)));
// (PA-G3) the order is the app's own list of stations (src/types.ts): Planung comes after Konstruktion there
const kp = [P('k', { stage: 'Konstruktion' }), P('p', { stage: 'Planung' }), P('i', { stage: 'Idee' }), P('v', { stage: 'Vorbereitung' })];
ok('by station: Vorbereitung, Planung, Konstruktion, Idee (the order of STAGES, whatever order comes in)', J(sortiere(kp, 'station').map((p) => p.id)) === '["v","p","k","i"]' && J(sortiere([...kp].reverse(), 'station').map((p) => p.id)) === '["v","p","k","i"]', J(sortiere(kp, 'station').map((p) => p.id)));
ok('the order of the stations is the app\'s own list (STAGES in src/types.ts)', J(STATIONEN) === J(STAGES), J(STATIONEN));
ok('by station: every station of the app has its place', STAGES.every((st, i) => i === 0 || sortiere([P('a', { stage: STAGES[i - 1] }), P('b', { stage: st })], 'station')[0].id === 'b'));

// ---- archive search ----
const heu = archivHeu({ name: 'Schlüsselhalter v2', type: 'Halterung / Befestigung', tags: ['Wand'], areas: ['Haushalt'], description: 'Für den Flur', archivedAt: '2026-10-14T10:00:00.000Z', experiences: ['Dübel 6 mm reichen'] }, { result: 'Hängt seit vier Wochen', lessons: ['v1 war zu schmal für dicke Schlüsselbünde.'] }, ['PETG'], ['X1C']);
ok('finds name, tag, area, description', findet(heu, 'schlüssel') && findet(heu, '#wand') && findet(heu, 'haushalt') && findet(heu, 'flur'));
ok('finds material, printer, year, result, lesson, experience', findet(heu, 'PETG') && findet(heu, 'x1c') && findet(heu, '2026') && findet(heu, 'vier wochen') && findet(heu, 'zu schmal') && findet(heu, 'dübel'));
ok('every word must match; umlauts fold', findet(heu, 'petg 2026') && !findet(heu, 'petg 2025') && findet(heu, 'schluessel') && findet(heu, '  '));
ok('a project without report, prints and date still has a haystack', findet(archivHeu({ name: 'A', type: 'T', tags: [], areas: [], description: '' }, undefined, [], []), 'a t'));
// (PA-G4) "Alle Inseln" appends the station to the haystack: folded like the rest, or "Qualität" cannot be typed
// the materials and printers the search reads come from the prints of a project (desktop and phone share the reckoning)
{ const spulen = [{ id: 's1', material: 'PETG' }, { id: 's2', material: 'PLA' }], geraete = [{ id: 'd1', name: 'X1C Werkbank' }, { id: 'd2', name: '' }];
  const drucke = [{ projectId: 'a', printerId: 'd1', spoolId: 's1', gramsPlanned: 40 }, { projectId: 'a', printerId: 'd1', spoolId: 's1', gramsPlanned: 10 }, { projectId: 'a', printerId: 'weg', gramsPlanned: 5, material: 'TPU' }, { projectId: 'b', printerId: 'd2', spoolId: 's2', gramsPlanned: 5 }];
  const von = archivStoff([{ id: 'a' }, { id: 'b' }, { id: 'c' }], drucke, spulen, geraete);
  ok('archive: materials and printers of a project come from its prints, each once; a spool or printer that is gone invents nothing', J(von.get('a')) === J({ mat: ['PETG', 'TPU'], dev: ['X1C Werkbank'] }) && J(von.get('b')) === J({ mat: ['PLA'], dev: [] }), J([...von]));
  ok('archive: a project without prints has two empty lists', J(von.get('c')) === J({ mat: [], dev: [] }) && von.size === 3);
  const stueck = { name: 'Gartenhaken', type: 'Halterung', tags: [], areas: [], description: '' }, mit = (id) => archivHeu(stueck, undefined, von.get(id)?.mat ?? [], von.get(id)?.dev ?? []);
  ok('archive: the search finds a piece by its material and its printer, and not without them', findet(mit('a'), 'petg') && findet(mit('a'), 'x1c') && !findet(mit('c'), 'petg') && !findet(archivHeu(stueck, undefined, [], []), 'x1c'));
  const handy = (await import('node:fs')).readFileSync(new URL('../src/mobile/MArchiv.tsx', import.meta.url), 'utf8'), tisch = (await import('node:fs')).readFileSync(new URL('../src/worlds/Archiv.tsx', import.meta.url), 'utf8'), inseln = (await import('node:fs')).readFileSync(new URL('../src/ui/AlleInseln.tsx', import.meta.url), 'utf8');
  ok('archive: phone and desktop both hand the search what archivStoff says', /archivStoff\(all, prints, spools, devices\)/.test(handy) && /archivStoff\(all, prints, spools, devices\)/.test(tisch) && !/archivHeu\([^;]*\[\], \[\]\)/.test(handy), '');
  // („Alle Inseln“ and „Ganzes Archiv“ are one sheet: it reads the same lists, and reckons neither material nor printer by itself)
  ok('archive: the sheet of all islands hands its search what archivStoff says, and asks no print itself', /archivStoff\(all, prints, spools, devices\)/.test(inseln) && /archivHeu\(p, byProject\.get\(p\.id\), von\.get\(p\.id\)\?\.mat \?\? \[\], von\.get\(p\.id\)\?\.dev \?\? \[\]\)/.test(inseln) && !/materialVon|devices\.find\(/.test(inseln), '');
  // the rule of the archive (docs/regeln/welten.md) says who reckons: a page that fills the haystack without archivStoff is on this list (no page of the archive is)
  const fs = await import('node:fs'), wurzel = new URL('../src/', import.meta.url);
  const selbst = fs.readdirSync(wurzel, { recursive: true }).map((f) => String(f).replaceAll('\\', '/')).filter((f) => /\.tsx?$/.test(f) && f !== 'lib/projektreihe.ts').filter((f) => { const s = fs.readFileSync(new URL(f, wurzel), 'utf8'); return s.includes('archivHeu(') && !s.includes('archivStoff('); }).sort();
  const regel = fs.readFileSync(new URL('../docs/regeln/welten.md', import.meta.url), 'utf8').split('\n').find((z) => z.includes('`archivStoff()`')) ?? '';
  ok('archive: who fills the haystack without archivStoff is known (only the list of the running projects on the phone)', J(selbst) === J(['mobile/MProjekte.tsx']), selbst);
  ok('archive: the rule names the sheet of all islands among those that read archivStoff, and no page that still reckons alone', !!regel && regel.includes('`src/ui/AlleInseln.tsx`') && !/rechnet (noch )?selbst/.test(regel) && !selbst.some((f) => /Archiv|AlleInseln/.test(f)), regel); }
const mitStation = (st) => archivHeu({ name: 'Zahnrad', type: 'Ersatzteil', tags: [], areas: [], description: '' }, undefined, [], []) + ' ' + falte(st);
ok('the station is found as typed: "Qualität", "qualitaet", "qualit"', findet(mitStation('Qualität'), 'Qualität') && findet(mitStation('Qualität'), 'qualitaet') && findet(mitStation('Qualität'), 'qualit') && findet(mitStation('Qualität'), 'zahnrad qualität'));
ok('every station of the app is found by its own name', STAGES.every((st) => findet(mitStation(st), st)), J(STAGES.filter((st) => !findet(mitStation(st), st))));

// ---- the end date in the head of an opened project (LW-2) ----
const tag = new Date(2026, 10, 15, 9, 30);   // 15 Nov 2026, local
const E = (plannedEnd, extra = {}) => endMarke({ plannedEnd, stage: 'Druck', ...extra }, tag);
ok('an end date ahead: "bis 18.11."; in another year with the year', J(E('2026-11-18T00:00:00.000Z')) === J({ late: false, text: 'bis 18.11.' }) && E('2027-01-05T00:00:00.000Z').text === 'bis 5.1.2027', J(E('2026-11-18T00:00:00.000Z')));
ok('today and tomorrow in words', E('2026-11-15T00:00:00.000Z').text === 'bis heute' && !E('2026-11-15T00:00:00.000Z').late && E('2026-11-16T00:00:00.000Z').text === 'bis morgen');
ok('a passed end date is overdue: "seit gestern überfällig", "seit 3 Tagen überfällig"', J(E('2026-11-14T00:00:00.000Z')) === J({ late: true, text: 'seit gestern überfällig' }) && J(E('2026-11-12T00:00:00.000Z')) === J({ late: true, text: 'seit 3 Tagen überfällig' }), J(E('2026-11-12T00:00:00.000Z')));
ok('the day is read from the text, not through the zone (late evening still counts the same day)', endMarke({ plannedEnd: '2026-11-15T00:00:00.000Z', stage: 'Idee' }, new Date(2026, 10, 15, 23, 50)).text === 'bis heute' && endMarke({ plannedEnd: '2026-11-15T00:00:00.000Z', stage: 'Idee' }, new Date(2026, 10, 15, 0, 5)).text === 'bis heute');
ok('no date, a broken date, an archived or closed project: no mark', E(undefined) === undefined && E('quatsch') === undefined && E('2026-11-12T00:00:00.000Z', { archivedAt: '2026-11-13T10:00:00.000Z' }) === undefined && E('2026-11-12T00:00:00.000Z', { stage: 'Abgeschlossen' }) === undefined);

// ---- the daily find ----
const heute = new Date(2026, 11, 13, 9, 0);
const arch = [P('x', { archivedAt: new Date(2026, 9, 3, 12).toISOString() }), P('y', { archivedAt: new Date(2026, 9, 28, 23, 30).toISOString() }), P('w', { archivedAt: new Date(2025, 11, 13, 8).toISOString() }), P('v', { archivedAt: new Date(2024, 5, 1).toISOString() }), P('u', {})];
let f = wiederentdeckt(arch, heute);
ok('closed on this day a year ago: "Heute vor einem Jahr"', f?.project.id === 'w' && f.anlass === 'Heute vor einem Jahr', J(f));
f = wiederentdeckt(arch, new Date(2026, 11, 14, 9, 0)); const f2 = wiederentdeckt(arch, new Date(2026, 11, 14, 22, 0)); const f3 = wiederentdeckt(arch, new Date(2026, 11, 15, 9, 0));
ok('otherwise one by the date: the same all day, another one tomorrow', f.anlass === 'Wiederentdecken' && f.project.id === f2.project.id && f.project.id !== f3.project.id, J([f.project.id, f2.project.id, f3.project.id]));
ok('an empty archive has no find', wiederentdeckt([], heute) === undefined && wiederentdeckt([P('u', {})], heute) === undefined);

// ---- the layout follows the filter ----
const reihe = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => P(id));
const sicht = (pl) => pl.filter((x) => x.projectId && x.opacity !== 0).map((x) => `${x.projectId}@${x.x}`);
let pl = projectCarousel(reihe, 0);
ok('no filter: the middle and four neighbours, the rest unseen', J(sicht(pl)) === J(['a@50', 'b@84', 'c@93.5', 'f@6.5', 'g@16']), J(sicht(pl)));
pl = projectCarousel(reihe, 0, new Set(['a', 'd', 'f']));
ok('with a filter only matching projects take the places', J(sicht(pl)) === J(['a@50', 'd@84', 'f@16']), J(sicht(pl)));
ok('every project keeps a placement (the islands fade, they are not removed)', pl.filter((x) => x.projectId).length === 7);
pl = projectCarousel(reihe, 1, new Set(['a', 'd', 'f']));
ok('the middle project is filtered away: no island in the middle, none beside it', sicht(pl).length === 0, J(sicht(pl)));
pl = projectCarousel(reihe, 3, new Set());
ok('nothing matches: no project island at all', sicht(pl).length === 0);
pl = projectCarousel(reihe.slice(0, 2), 1, new Set(['a', 'b']));
ok('two matches: one in the middle, one beside it', J(sicht(pl).sort()) === J(['a@16', 'b@50']) || J(sicht(pl).sort()) === J(['a@84', 'b@50']), J(sicht(pl)));
{ const flach = projectCarousel(reihe, 0), hoch = projectCarousel(reihe, 0, undefined, () => 1), nb = (l) => l.find((x) => x.x === 84), fuss = (x, r) => x.y + (x.size * r) / 0.5625 / 2;
  ok('a tall neighbour stands on the same line and is not higher than a tenth more', Math.abs(fuss(nb(flach), 0.7) - fuss(nb(hoch), 1)) < 0.05 && nb(hoch).size < 14 && Math.abs(nb(flach).y - 52) < 0.2); }
ok('no project: only the six unseen main islands', projectCarousel([], 0).every((x) => x.world && x.opacity === 0));

console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
