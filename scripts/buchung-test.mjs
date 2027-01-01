// node scripts/buchung-test.mjs   the bookkeeping behind a print: end time and printer hours, the grams the result sheet proposes,
// what a project has cost, the offers after a booking, drafts that outlive an import (src/lib/buchung.ts), and the store
// actions that use it (finishPrint, cancelPrint, updatePrint, archiveProject, importJson, resetDemo with "Rückgängig").
// In-memory workshop: no browser, no account, no network.
import { createServer } from 'vite';
process.env.TZ = 'Europe/Vienna';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const { druckEnde, verbrauchTeile, rolleLeerSatz, bleibendeEntwuerfe, entwuerfeZurueck, bilanz, projektbilanz, bilanzZeile, hatPreis, druckStunden, meilensteinNachDruck, bewegungBeimStart, bewegungNachDruck, nochmal } = await import('../src/lib/buchung.ts');
const H = 3_600_000, T0 = Date.parse('2026-12-28T09:02:00Z');
const iso = (t) => new Date(t).toISOString();
const g = (n) => `${Math.round(n)} g`;

// ---- end time and hours (alltag-02) ----
let e = druckEnde({ startedAt: iso(T0), estimatedMinutes: 120 }, T0 + 22 * H + 2 * 60_000);
ok('booked 22 h after the start of a 2 h print: it ended when the estimate ran out', e.finishedAt === iso(T0 + 2 * H) && near(e.hours, 2), J(e));
e = druckEnde({ startedAt: iso(T0), estimatedMinutes: 300 }, T0 + 3 * H);
ok('failed and booked at 3 h of 5 h: it ended now, the printer worked 3 h', e.finishedAt === iso(T0 + 3 * H) && near(e.hours, 3), J(e));
e = druckEnde({ startedAt: iso(T0), estimatedMinutes: 120 }, T0 + 2 * H);
ok('booked exactly when the time is up', e.finishedAt === iso(T0 + 2 * H) && near(e.hours, 2), J(e));
e = druckEnde({ estimatedMinutes: 120 }, T0);
ok('a print without a start ends now and adds no hours', e.finishedAt === iso(T0) && e.hours === 0, J(e));
e = druckEnde({ startedAt: iso(T0 + H), estimatedMinutes: 120 }, T0);
ok('a start in the future (clock was changed): no negative hours', e.hours === 0 && e.finishedAt === iso(T0), J(e));

// the Tagwerk card (src/lib/tagwerk.ts) takes end − start as the real print time: with the honest end it reads 2 h, not 22 h
{
  const { tagwerk, tagBeginn } = await import('../src/lib/tagwerk.ts');
  const start = new Date(2026, 11, 28, 10, 2).getTime(), gebucht = new Date(2026, 11, 29, 8, 4);
  const ende = druckEnde({ startedAt: iso(start), estimatedMinutes: 120 }, gebucht.getTime());
  const druck = { id: 'a', printerId: 'd', name: 'Test', kind: 'test', status: 'fertig', result: 'erfolg', booked: true, estimatedMinutes: 120, gramsPlanned: 78, gramsUsed: 78, queueOrder: 0, startedAt: iso(start), finishedAt: ende.finishedAt };
  const tag = tagwerk({ prints: [druck], devices: [] }, gebucht, { seit: tagBeginn(new Date(start)) });
  ok('Tagwerk since the day of the print: one print, 120 min (the survey read "22 h 02 min Druckzeit")', tag.fertig === 1 && tag.minuten === 120 && tag.fakten.some((f) => /2 h Druckzeit/.test(f)), J(tag));
  const alt = tagwerk({ prints: [{ ...druck, finishedAt: gebucht.toISOString() }], devices: [] }, gebucht);
  ok('the old stamp, the booking time as the end (1322 min by the clock), counts as the 120 min of the print too: one reckoning everywhere', alt.minuten === 120, J(alt.minuten));
  ok('Tagwerk of the booking morning: the print ended the day before and is not today\'s work', tagwerk({ prints: [druck], devices: [] }, gebucht).fertig === 0);
}

// ---- the grams the sheet proposes (alltag-03) ----
const verbrauchVorschlag = (...x) => verbrauchTeile(...x).reduce((a, b) => a + b, 0);
const lauf = { startedAt: iso(T0), estimatedMinutes: 100, gramsPlanned: 120 };
ok('came out or needs rework: the plan', verbrauchVorschlag(lauf, 'erfolg', T0 + 46 * 60_000) === 120 && verbrauchVorschlag(lauf, 'nacharbeit', T0 + 46 * 60_000) === 120 && verbrauchVorschlag(lauf, null, T0) === 120);
ok('cancelled at 46 %: 55 of 120 g', verbrauchVorschlag(lauf, 'abgebrochen', T0 + 46 * 60_000) === 55, String(verbrauchVorschlag(lauf, 'abgebrochen', T0 + 46 * 60_000)));
ok('failed at 60 % of 200 g: 120 g', verbrauchVorschlag({ startedAt: iso(T0), estimatedMinutes: 300, gramsPlanned: 200 }, 'fehldruck', T0 + 3 * H) === 120);
ok('failed after the time was up: never more than the plan', verbrauchVorschlag(lauf, 'fehldruck', T0 + 30 * H) === 120);
ok('more than the spool holds: one sentence', rolleLeerSatz(260, { remainingGrams: 250 }, g) === 'Auf der Rolle waren nur 250 g. Sie gilt danach als leer.' && rolleLeerSatz(250, { remainingGrams: 250 }, g) === undefined && rolleLeerSatz(260, undefined, g) === undefined);

// ---- drafts (alltag-04) ----
const entw = { 'pflege:1:[true,null,null,"d-x1c"]': { teile: [1] }, 'aufgabe:p1': 'x', 'tagebuch:"p1":': 'y' };
ok('an import keeps the spare parts and drops form drafts', J(Object.keys(bleibendeEntwuerfe(entw))) === J(['pflege:1:[true,null,null,"d-x1c"]']) && J(bleibendeEntwuerfe(undefined)) === '{}');
ok('undo puts back what the action removed', J(entwuerfeZurueck(entw, bleibendeEntwuerfe(entw), bleibendeEntwuerfe(entw))) === J({ ...bleibendeEntwuerfe(entw), 'aufgabe:p1': 'x', 'tagebuch:"p1":': 'y' }));
ok('undo leaves a draft alone that was written again since, and answers nothing when nothing was removed', J(entwuerfeZurueck({ a: 1, b: 2 }, {}, { a: 9 })) === J({ a: 9, b: 2 }) && entwuerfeZurueck({ a: 1 }, { a: 1 }, { a: 1 }) === undefined);

// ---- what a project has cost (alltag-10) ----
const S = [{ id: 'pla', initialGrams: 1000, price: 20 }, { id: 'petg', initialGrams: 1000 }];
const D = [{ id: 'a1', wattage: 150 }, { id: 'mk4', wattage: 90 }, { id: 'ohne' }];
const E = { printerWatts: 120, pricePerKwh: 0.3 };
const fertig = (id, extra) => ({ id, projectId: 'p', printerId: 'a1', spoolId: 'pla', status: 'fertig', result: 'erfolg', estimatedMinutes: 120, startedAt: iso(T0), finishedAt: iso(T0 + 2 * H), gramsUsed: 100, ...extra });
let B = bilanz([fertig('a'), fertig('b', { printerId: 'mk4', result: 'fehldruck', gramsUsed: 260, estimatedMinutes: 300, finishedAt: iso(T0 + 3 * H) }), fertig('c', { status: 'abgebrochen', result: undefined, gramsUsed: 55, finishedAt: iso(T0 + H) }), fertig('d', { status: 'abgebrochen', result: undefined, gramsUsed: undefined, startedAt: undefined }), fertig('e', { status: 'wartend', result: undefined, gramsUsed: undefined })], S, D, E);
ok('prints, failures, cancelled with grams', B.prints === 2 && B.failed === 1 && B.cancelled === 1, J(B));
ok('grams and what was lost', B.grams === 415 && B.gramsLost === 315, J(B));
ok('hours as printed, not as estimated: 2 + 3 + 1', near(B.hours, 6), J(B));
ok('energy by the wattage of each printer: 2 h × 150 W + 3 h × 90 W + 1 h × 150 W', near(B.kwh, 0.72), J(B));
ok('cost: material by the price of the spool plus energy', near(B.materialEur, 8.3) && B.costEur === Math.round((8.3 + 0.72 * 0.3) * 100) / 100, J(B));
B = bilanz([fertig('d', { status: 'abgebrochen', result: undefined, gramsUsed: 0 })], S, D, E);
ok('cancelled after 2 h with 0 g: no material, but the hours and the power of the printer', B.cancelled === 1 && B.grams === 0 && near(B.hours, 2) && near(B.kwh, 0.3) && B.costEur === 0.09, J(B));
B = bilanz([fertig('a', { printerId: 'ohne', spoolId: 'petg', startedAt: undefined, finishedAt: undefined })], S, D, E);
ok('no wattage at the printer: the one of the settings; no times: the estimate', near(B.kwh, 0.24) && near(B.hours, 2), J(B));
ok('a spool without a price costs nothing the app would have to guess: the grams are named apart', B.materialEur === 0 && B.ohnePreis === 100 && B.costEur === 0.07 && !hatPreis({}, S[1]) && hatPreis({}, { price: 0 }) && hatPreis({ eurPerKg: 20 }, undefined) && !hatPreis({}, undefined), J(B));
ok('an old booking stamped the next morning (22 h for a 2 h print) counts as 2 h', near(druckStunden({ estimatedMinutes: 120, startedAt: iso(T0), finishedAt: iso(T0 + 22 * H), status: 'fertig' }), 2));
ok('only the prints of the project', projektbilanz('p', [fertig('a'), fertig('x', { projectId: 'q' })], S, D, E).prints === 1);
const F = { grams: g, eur: (n) => `${n.toFixed(2).replace('.', ',')} €`, hours: (h) => `${Math.round(h)} h` };
ok('the line', bilanzZeile(bilanz([fertig('a'), fertig('b', { result: 'fehldruck', gramsUsed: 260 })], S, D, E), F) === '2 Drucke · 360 g · 4 h · ≈ 7,38 € · 1 Fehldruck (260 g)', bilanzZeile(bilanz([fertig('a'), fertig('b', { result: 'fehldruck', gramsUsed: 260 })], S, D, E), F));
ok('the line says what the sum leaves out', bilanzZeile(bilanz([fertig('a'), fertig('b', { spoolId: 'petg', gramsUsed: 50 })], S, D, E), F).includes('≈ 2,18 €, dazu 50 g ohne Preis'), bilanzZeile(bilanz([fertig('a'), fertig('b', { spoolId: 'petg', gramsUsed: 50 })], S, D, E), F));
ok('nothing booked: no line', bilanzZeile(bilanz([], S, D, E), F) === undefined && bilanzZeile(bilanz([fertig('e', { status: 'läuft' })], S, D, E), F) === undefined);

// ---- the project moves with its prints (runde 5, alltag-04): inside the start and the booking ----
const MS = ['Idee & Maße', 'Konstruktion', 'Testdruck', 'Anpassen', 'Finaldruck', 'Montage'].map((title, order) => ({ id: 'm' + order, title, done: false, order }));
ok('a test print that came out: "Testdruck"', meilensteinNachDruck({ milestones: MS }, 'test', 'erfolg')?.id === 'm2');
ok('a final print with rework: "Finaldruck", not "Testdruck"', meilensteinNachDruck({ milestones: MS }, 'final', 'nacharbeit')?.id === 'm4');
ok('a failed print reaches nothing', meilensteinNachDruck({ milestones: MS }, 'test', 'fehldruck') === undefined);
{ // (review of round 3, buchung-4) a milestone without a string title, from a damaged backup: the booking must not throw
  let r, err = '';
  try { r = meilensteinNachDruck({ milestones: [{ id: 'x1', order: 0 }, { id: 'x2', order: 1, title: 5 }, ...MS.map((m) => ({ ...m, order: m.order + 2 }))] }, 'test', 'erfolg'); } catch (e) { err = String(e?.message ?? e); }
  ok('milestones without a title are passed over, the next that fits is offered', !err && r?.id === 'm2', err || J(r));
}
ok('the milestone is reached or skipped already, or the project rests: nothing', meilensteinNachDruck({ milestones: MS.map((m) => (m.id === 'm2' ? { ...m, done: true } : m)) }, 'test', 'erfolg') === undefined && meilensteinNachDruck({ milestones: MS, archivedAt: 'x' }, 'test', 'erfolg') === undefined && meilensteinNachDruck({ milestones: [] }, 'final', 'erfolg') === undefined);
ok('a start moves a project before "Druck" to "Druck", and no other', bewegungBeimStart({ stage: 'Idee' }).stage === 'Druck' && !bewegungBeimStart({ stage: 'Druck' }).stage && !bewegungBeimStart({ stage: 'Qualität' }).stage && !bewegungBeimStart({ stage: 'Idee', archivedAt: 'x' }).stage && !bewegungBeimStart({ stage: 'Idee', deletedAt: 'x' }).stage);
{ const P = { id: 'p', stage: 'Druck', milestones: MS }, b = (x, pr, prints = []) => bewegungNachDruck({ ...P, ...x }, { id: 'd', kind: 'final', result: 'erfolg', ...pr }, prints), ids = (x) => x.meilensteine.map((m) => m.id).join();
  ok('a good final print: "Finaldruck" and the open ones before it, and on to "Qualität"', ids(b()) === 'm0,m1,m2,m3,m4' && b().stage === 'Qualität', J(b()));
  ok('a milestone that was skipped stays skipped', ids(b({ milestones: MS.map((m) => (m.id === 'm3' ? { ...m, skipped: true } : m)) })) === 'm0,m1,m2,m4');
  ok('with rework: "Nacharbeit"; never backwards', b({}, { result: 'nacharbeit' }).stage === 'Nacharbeit' && b({ stage: 'Qualität' }, { result: 'nacharbeit' }).stage === undefined);
  ok('another print of the project still waits: the station stays', b({}, {}, [{ id: 'e', projectId: 'p', status: 'wartend' }]).stage === undefined && b({}, {}, [{ id: 'e', projectId: 'q', status: 'wartend' }]).stage === 'Qualität');
  ok('a test print: its milestone, the station stays on "Druck"', ids(b({}, { kind: 'test' })) === 'm0,m1,m2' && b({}, { kind: 'test' }).stage === undefined && b({ stage: 'Idee' }, { kind: 'test' }).stage === 'Druck');
  ok('a failed print: printed it was, reached is nothing', ids(b({ stage: 'Planung' }, { result: 'fehldruck' })) === '' && b({ stage: 'Planung' }, { result: 'fehldruck' }).stage === 'Druck'); }

// ---- planned again (alltag-06) ----
const alt = { name: 'Regalhalter Final', kind: 'final', printerId: 'a1', versionId: 'v2', spoolId: 'weiss', estimatedMinutes: 300, gramsPlanned: 200 };
const R = [{ id: 'schwarz', material: 'PETG', remainingGrams: 920, reservedGrams: 0 }, { id: 'weiss', material: 'PLA', remainingGrams: 0, reservedGrams: 0 }, { id: 'weiss2', material: 'PLA', remainingGrams: 1000, reservedGrams: 0 }];
let n = nochmal(alt, R, ['mk4', 'a1']);
ok('every field as it was; the empty spool is replaced by another one of the same material and colour, and that is said', J({ ...n, hinweis: undefined }) === J({ name: 'Regalhalter Final', kind: 'final', printerId: 'a1', versionId: 'v2', spoolId: 'weiss2', minutes: 300, grams: 200 }) && /derselben Farbe/.test(n.hinweis), J(n));
n = nochmal(alt, [R[0], { ...R[1], remainingGrams: 250 }, R[2]], ['mk4']);
ok('the spool still holds enough: it stays; the printer is gone: none', n.spoolId === 'weiss' && n.printerId === undefined, J(n));
// (runde 5, alltag-14) PLA Grau with 140 g for 200 g was replaced by PLA Schwarz without a word
{ const grau = { id: 'g', label: 'PLA Grau', material: 'PLA', colorHex: '#888888', remainingGrams: 140, reservedGrams: 0 }, schwarz = { id: 's', label: 'PLA Schwarz', material: 'PLA', colorHex: '#000000', remainingGrams: 900, reservedGrams: 0 }, w = nochmal({ ...alt, spoolId: 'g' }, [grau, schwarz], ['a1']), zwei = nochmal({ ...alt, spoolId: 'g' }, [grau, schwarz, { ...grau, id: 'g2', label: 'PLA Grau 2', remainingGrams: 800 }], ['a1']);
  ok('another colour is never put in: the old spool stays, with the reason', w.spoolId === 'g' && w.hinweis === '„PLA Grau“ hat nur noch 140 g frei, gebraucht werden 200 g.', J(w));
  ok('the same colour is, and it is said', zwei.spoolId === 'g2' && zwei.hinweis === '„PLA Grau“ hat nur noch 140 g frei. Vorgeschlagen ist „PLA Grau 2“ in derselben Farbe.', J(zwei));
  ok('it holds enough: no word', nochmal({ ...alt, spoolId: 'g', gramsPlanned: 100 }, [grau, schwarz], ['a1']).hinweis === undefined);
  ok('the spool of that time is gone: said, none chosen', /gibt es nicht mehr/.test(nochmal({ ...alt, spoolId: undefined, material: 'PLA' }, [grau], ['a1']).hinweis)); }
ok('no spool of that material holds enough: the old one stays (the form then says so)', nochmal(alt, R.slice(0, 2), ['a1']).spoolId === 'weiss');

// ---- the store ----
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, logLevel: 'silent' });
try {
  globalThis.window = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) });
  const memory = new Map();
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) } });
  globalThis.fetch = () => { throw new Error('no network in this test'); };
  const { useStore, isProjectBlocked } = await vite.ssrLoadModule('/src/store.ts');
  const st = () => useStore.getState();
  const rolle = (id, rest, extra = {}) => ({ id, label: id, material: 'PLA', brand: '', colorName: '', colorHex: '#888888', initialGrams: 1000, remainingGrams: rest, reservedGrams: 0, location: '', price: 20, ...extra });
  const drucker = (id, wattage) => ({ id, name: id, model: '', kind: 'drucker', status: 'bereit', location: '', hoursTotal: 10, maintenance: [], wattage });
  const projekt = (id) => ({ id, name: id, description: '', type: 'Sonstiges / Universal', areas: [], tags: [], priority: 2, difficulty: 2, stage: 'Idee', progress: 0, favorite: false, createdAt: iso(T0), updatedAt: iso(T0), island: { kind: 'bibliothek', libraryId: 'werkstatt', frame: { ratio: 'quer', offsetX: 0, offsetY: 0, zoom: 1, style: 'holz' } }, milestones: MS, versions: [], files: [], notes: '', experiences: [], history: [], requiredSpools: [{ spoolId: 'pla', grams: 300 }] });
  const frisch = () => useStore.setState({ projects: [projekt('p')], spools: [rolle('pla', 250), rolle('neu', 1000)], devices: [drucker('a1', 150), drucker('mk4', 90)], prints: [], tasks: [], reports: [] });
  const plane = (extra = {}) => { st().enqueuePrint({ projectId: 'p', printerId: 'a1', spoolId: 'pla', name: 'Final', kind: 'final', estimatedMinutes: 300, gramsPlanned: 200, ...extra }); return st().prints.at(-1).id; };
  const starte = (id, vorStunden) => useStore.setState({ prints: st().prints.map((x) => (x.id === id ? { ...x, status: 'läuft', startedAt: iso(Date.now() - vorStunden * H) } : x)), devices: st().devices.map((d) => (d.id === 'a1' ? { ...d, status: 'druckt' } : d)) });
  const blockiert = () => isProjectBlocked(st().projects[0], { spools: st().spools, prints: st().prints, devices: st().devices }, Date.now());

  frisch();
  ok('store: 250 g for 300 g blocks the project', blockiert());
  useStore.setState({ spools: [rolle('pla', 300), rolle('neu', 1000)] });
  let id = plane();
  ok('store: its own planned 200 g print does not block a project that has 300 g for 300 g', !blockiert() && st().spools[0].reservedGrams === 200);

  // a late booking
  starte(id, 22);
  st().finishPrint(id, 'erfolg', 205);
  let pr = st().prints.find((x) => x.id === id), dev = st().devices.find((d) => d.id === 'a1');
  ok('store: booked 22 h after the start of a 5 h print: end = start + 5 h', Math.abs(Date.parse(pr.finishedAt) - (Date.parse(pr.startedAt) + 5 * H)) < 1000 && pr.booked && pr.gramsUsed === 205, J(pr));
  ok('store: the line in the history carries the end of the print, not the moment of the booking', st().projects[0].history.some((h) => h.title === 'Druck erfolgreich: Final' && h.at === pr.finishedAt && h.detail === '205 g verbraucht'), J(st().projects[0].history));
  ok('store: and the project moved with it, inside the same step', st().projects[0].stage === 'Qualität' && st().projects[0].milestones.filter((m) => m.done).length === 5 && J(pr.moved) === J({ from: 'Idee', to: 'Qualität', milestones: ['m0', 'm1', 'm2', 'm3', 'm4'] }), J([st().projects[0].stage, pr.moved]));
  ok('store: the printer got 5 h, the spool lost 205 g and its reservation', near(dev.hoursTotal, 15, 0.01) && dev.status === 'bereit' && st().spools[0].remainingGrams === 95 && st().spools[0].reservedGrams === 0, J([dev.hoursTotal, st().spools[0]]));
  ok('store: 205 of 300 g printed, 95 g open and there: not blocked', !blockiert());
  st().undo();
  ok('store: "Rückgängig" of the booking restores print, spool, hours and the project', st().projects[0].stage === 'Idee' && st().projects[0].milestones.every((m) => !m.done) && st().prints.find((x) => x.id === id).status === 'läuft' && st().spools[0].remainingGrams === 300 && st().devices.find((d) => d.id === 'a1').hoursTotal === 10);

  // failed early
  frisch(); id = plane(); starte(id, 3);
  st().finishPrint(id, 'fehldruck', 260);
  pr = st().prints.find((x) => x.id === id); dev = st().devices.find((d) => d.id === 'a1');
  ok('store: failed at 3 h of 5 h adds 3 h, not 5', near(dev.hoursTotal, 13, 0.01) && Math.abs(Date.parse(pr.finishedAt) - Date.now()) < 2000, J([dev.hoursTotal, pr.finishedAt]));
  ok('store: 260 g from a spool of 250 g: the spool is empty, the print keeps what was typed', st().spools[0].remainingGrams === 0 && pr.gramsUsed === 260);

  // cancel a running print with grams
  frisch(); id = plane({ estimatedMinutes: 100, gramsPlanned: 120 }); starte(id, 46 / 60);
  st().cancelPrint(id, 55);
  pr = st().prints.find((x) => x.id === id); dev = st().devices.find((d) => d.id === 'a1');
  ok('store: cancelled at 46 %: 55 g leave the spool, the reservation goes', pr.status === 'abgebrochen' && pr.gramsUsed === 55 && st().spools[0].remainingGrams === 195 && st().spools[0].reservedGrams === 0, J([pr, st().spools[0]]));
  ok('store: the printer got the elapsed 46 minutes and is free', near(dev.hoursTotal, 10 + 46 / 60, 0.01) && dev.status === 'bereit', String(dev.hoursTotal));
  ok('store: the project has a line in its history', st().projects[0].history[0]?.title === 'Druck abgebrochen: Final' && st().projects[0].history[0].detail === '55 g verbraucht', J(st().projects[0].history[0]));
  ok('store: the hint names the grams and offers "Rückgängig"', st().ui.toast?.undo && /Druck abgebrochen, 55 g gebucht/.test(st().ui.toast.text), J(st().ui.toast));
  st().undo();
  ok('store: "Rückgängig" of the cancelling restores everything', st().prints.find((x) => x.id === id).status === 'läuft' && st().spools[0].remainingGrams === 250 && st().spools[0].reservedGrams === 120 && st().devices.find((d) => d.id === 'a1').hoursTotal === 10 && st().projects[0].history.every((h) => !/abgebrochen/.test(h.title)));
  st().cancelPrint(id);
  ok('store: cancelled without grams books no material', st().prints.find((x) => x.id === id).gramsUsed === undefined && st().spools[0].remainingGrams === 250);
  frisch(); id = plane();
  st().cancelPrint(id, 80);
  ok('store: a waiting print only leaves the queue (grams are ignored, no hours)', st().prints.find((x) => x.id === id).status === 'abgebrochen' && st().spools[0].remainingGrams === 250 && st().spools[0].reservedGrams === 0 && st().devices.find((d) => d.id === 'a1').hoursTotal === 10);

  // change a waiting print
  frisch(); id = plane();
  st().updatePrint(id, { name: 'Final 2', kind: 'final', printerId: 'mk4', versionId: undefined, spoolId: 'neu', estimatedMinutes: 240, gramsPlanned: 180 });
  pr = st().prints.find((x) => x.id === id);
  ok('store: a waiting print changed: the reservation moves to the other spool', pr.name === 'Final 2' && pr.printerId === 'mk4' && pr.spoolId === 'neu' && st().spools[0].reservedGrams === 0 && st().spools[1].reservedGrams === 180, J([pr, st().spools.map((x) => x.reservedGrams)]));
  st().updatePrint(id, { name: 'Final 2', kind: 'final', printerId: 'mk4', versionId: undefined, spoolId: 'neu', estimatedMinutes: 240, gramsPlanned: 150 });
  ok('store: the same spool, fewer grams: only the difference', st().spools[1].reservedGrams === 150);
  starte(id, 1); st().updatePrint(id, { name: 'x', kind: 'test', printerId: 'a1', spoolId: 'pla', estimatedMinutes: 1, gramsPlanned: 1 });
  ok('store: a running print is not changed', st().prints.find((x) => x.id === id).name === 'Final 2' && st().spools[1].reservedGrams === 150);

  // the report of the closing uses the same reckoning
  frisch(); id = plane({ printerId: 'mk4', estimatedMinutes: 120, gramsPlanned: 100 });
  useStore.setState({ prints: st().prints.map((x) => ({ ...x, status: 'läuft', startedAt: iso(Date.now() - 30 * H) })) });
  st().finishPrint(id, 'erfolg', 100);
  st().archiveProject('p', 'Hält.', []);
  const rep = st().reports[0];
  ok('store: the report reckons 2 h at the 90 W of that printer (0,18 kWh) and 100 g at 20 € per kg', rep.printsTotal === 1 && rep.hours === 2 && rep.gramsUsed === 100 && rep.costEur === Math.round((2 + 0.18 * st().settings.pricePerKwh) * 100) / 100, J(rep));

  // closing with „Als Vorlage speichern“ is ONE step (the sheet called setTemplate afterwards: its hint took the "Rückgängig" of the closing away)
  frisch(); id = plane();
  st().archiveProject('p', 'Hält.', [], true);
  ok('store: closed and kept as a template in one step, the hint offers "Rückgängig"', st().ui.toast?.undo === true && st().ui.toast.text === 'Projekt abgeschlossen, als Vorlage gespeichert' && st().projects[0].isTemplate === true && !!st().projects[0].archivedAt && st().projects[0].history[0].title === 'Als Vorlage gespeichert' && st().prints.find((x) => x.id === id).status === 'abgebrochen', J([st().ui.toast, st().projects[0].history[0]]));
  st().undo();
  ok('store: "Rückgängig" opens it again: no template, no report, and its print waits as before', !st().projects[0].archivedAt && !st().projects[0].isTemplate && st().reports.length === 0 && st().prints.find((x) => x.id === id).status === 'wartend' && st().spools[0].reservedGrams === 200, J([st().projects[0].archivedAt, st().projects[0].isTemplate, st().prints.find((x) => x.id === id).status, st().spools[0].reservedGrams]));
  { const { readFileSync } = await import('node:fs'); ok('the closing sheet sets no template on its own', !/setTemplate\(/.test(readFileSync(new URL('../src/forms/AbschliessenSheet.tsx', import.meta.url), 'utf8'))); }

  // a start moves the station, from whichever button it is entered, and nothing is offered afterwards
  const { currentNotice } = await vite.ssrLoadModule('/src/lib/notice.ts');
  frisch(); id = plane();
  st().startNextPrint('a1');
  ok('store: a start of a project on "Idee" sets the station to "Druck"', st().prints.find((x) => x.id === id).status === 'läuft' && st().projects[0].stage === 'Druck' && st().projects[0].history[0].title === 'Station: Druck' && currentNotice() === null, J([st().projects[0].stage, currentNotice()]));
  st().undo();
  ok('store: "Rückgängig" takes start and station back in one step', st().prints.find((x) => x.id === id).status === 'wartend' && st().projects[0].stage === 'Idee', st().projects[0].stage);

  // import and reset keep the spare parts; undo puts the form drafts and the date of the seed back
  frisch();
  const teil = 'pflege:1:[true,null,null,"a1"]';
  st().setDraft(teil, { teile: [{ name: 'Düse 0,4 mm gehärtet', ort: '', anzahl: 2, minimum: 1 }] }); st().setDraft('aufgabe:p', 'Entwurf');
  useStore.setState({ seededAt: '2026-11-01T00:00:00.000Z' });
  const sicherung = st().exportJson();
  ok('store: the export carries no drafts', !sicherung.includes('Düse'));
  const r = st().importJson(JSON.stringify({ ...JSON.parse(sicherung), seededAt: '2026-12-24T00:00:00.000Z' }));
  ok('store: import keeps the spare parts and drops the form draft', r.ok && !!st().ui.drafts[teil] && !('aufgabe:p' in st().ui.drafts), J(Object.keys(st().ui.drafts)));
  st().undo();
  ok('store: "Rückgängig" of the import brings the form draft and the date of the seed back', st().ui.drafts['aufgabe:p'] === 'Entwurf' && !!st().ui.drafts[teil] && st().seededAt === '2026-11-01T00:00:00.000Z', J([Object.keys(st().ui.drafts), st().seededAt]));
  // adding a backup: what a spool holds back and whether a printer is busy follows from all prints together
  { const vor = st(); const P = (id, x) => ({ id, name: id, kind: 'final', estimatedMinutes: 60, gramsPlanned: 80, queueOrder: 0, printerId: 'dr', spoolId: 'ro', status: 'wartend', ...x }), ro = { id: 'ro', label: 'R', material: 'PLA', brand: '', colorName: '', colorHex: '#ffffff', initialGrams: 1000, remainingGrams: 900, reservedGrams: 80, location: '' }, dr = { id: 'dr', name: 'D', model: '', kind: 'drucker', status: 'druckt', location: '', hoursTotal: 1, wattage: 1, maintenance: [] };
    useStore.setState({ spools: [{ ...ro, reservedGrams: 0 }], devices: [{ ...dr, status: 'bereit' }], prints: [] });
    const e = st().importJson(JSON.stringify({ version: 1, projects: [], devices: [dr], spools: [ro], prints: [P('d1', { status: 'läuft', startedAt: '2026-12-24T00:00:00.000Z' }), P('d2')] }), 'hinzufuegen');
    ok('store: adding a backup, a spool and a printer that are here already fit to the prints that came', e.ok && st().spools[0].reservedGrams === 160 && st().devices[0].status === 'druckt', J([st().spools[0].reservedGrams, st().devices[0].status]));
    useStore.setState({ spools: vor.spools, devices: vor.devices, prints: vor.prints }); }
  st().resetDemo();
  ok('store: an emptied workshop keeps the spare parts', !!st().ui.drafts[teil] && !('aufgabe:p' in st().ui.drafts), J(Object.keys(st().ui.drafts)));
  st().undo();
  ok('store: "Rückgängig" of the emptying brings the form draft back', st().ui.drafts['aufgabe:p'] === 'Entwurf' && st().projects.length === 1);
  // (round 3) the step of a project asks the plan of the print world whether the start is locked (src/lib/startsperre.ts)
  {
    const { startSperre, startWarnung } = await vite.ssrLoadModule('/src/lib/startsperre.ts');
    const { naechsterSchritt } = await vite.ssrLoadModule('/src/lib/naechsterSchritt.ts');
    const now = Date.parse('2026-12-29T08:00:00Z');
    const dev = [{ id: 'd1', name: 'A1', model: '', kind: 'drucker', status: 'bereit', location: '', hoursTotal: 0, maintenance: [] }];
    const sp = (rest) => [{ id: 's1', label: 'PLA Weiß', material: 'PLA', brand: '', colorName: '', colorHex: '#ffffff', initialGrams: 1000, remainingGrams: rest, reservedGrams: 200, location: '' }];
    const pr = [{ id: 'w1', projectId: 'p1', printerId: 'd1', spoolId: 's1', name: 'Regalhalter Final', kind: 'final', status: 'wartend', estimatedMinutes: 300, gramsPlanned: 200, queueOrder: 0 }];
    const pk = { id: 'p1', stage: 'Druck', progress: 0, milestones: [] };
    const zu = startSperre({ devices: dev, prints: pr, spools: sp(0) }, now), frei = startSperre({ devices: dev, prints: pr, spools: sp(500) }, now);
    ok('plan: 200 g planned on an empty spool locks the start with "200 g fehlen auf der Rolle"', zu(pr[0]) === '200 g fehlen auf der Rolle' && frei(pr[0]) === undefined, J([zu(pr[0]), frei(pr[0])]));
    const s1 = naechsterSchritt(pk, [], pr, zu), s2 = naechsterSchritt(pk, [], pr, frei);
    ok('step with the plan: "Rolle wechseln" while locked, "Start eintragen" once the spool holds enough', s1?.titel === 'Rolle wechseln' && s1.rolle === true && s1.printId === 'w1' && s2?.titel === 'Start eintragen' && !s2.gesperrt, J([s1, s2]));
    const alt = [{ ...dev[0], maintenance: [{ id: 'm', title: 'Düse prüfen', due: '2026-12-01T08:00:00Z', done: false }] }], wz = { devices: alt, prints: pr, spools: sp(500) };
    ok('plan: overdue maintenance locks nothing, but every start button can name it (Heute entered the start without a word)', startSperre(wz, now)(pr[0]) === undefined && startWarnung(wz, now)(pr[0]) === 'Wartung überfällig' && startWarnung({ ...wz, devices: dev }, now)(pr[0]) === undefined, J([startWarnung(wz, now)(pr[0])]));
    const aus = startSperre({ devices: [{ ...dev[0], status: 'offline' }], prints: pr, spools: sp(500) }, now);
    ok('step with the plan: printer offline → "Druck ansehen" with the reason', naechsterSchritt(pk, [], pr, aus)?.titel === 'Druck ansehen' && naechsterSchritt(pk, [], pr, aus)?.gesperrt === 'Drucker offline', J(naechsterSchritt(pk, [], pr, aus)));
  }
  // (round 3) no browser dialog in the app: the hint with "Rückgängig" or a question inside the sheet. Every file under src (a sign-out
  // with something unsent still asked through window.confirm in src/lib/cloud.ts), but for the crash page, which stands when no sheet can.
  {
    const { readFileSync, readdirSync } = await import('node:fs'); const AUSNAHME = ['src/ui/ErrorBoundary.tsx'];
    const alle = readdirSync(new URL('../src', import.meta.url), { recursive: true, withFileTypes: true }).filter((d) => d.isFile() && /\.tsx?$/.test(d.name)).map((d) => `${d.parentPath}/${d.name}`.replace(/\\/g, '/').replace(/^.*\/(?=src\/)/, '')).filter((f) => !f.startsWith('src/wasser/') && !AUSNAHME.includes(f));
    const mit = alle.filter((f) => /\b(confirm|alert|prompt)\(/.test(readFileSync(new URL('../' + f, import.meta.url), 'utf8')));
    ok('no confirm(), alert() or prompt() anywhere in the app', alle.length > 200 && ['src/lib/cloud.ts', 'src/ui/Konto.tsx', 'src/ui/EinladungBogen.tsx', 'src/forms/DruckSheet.tsx'].every((f) => alle.includes(f)) && mit.length === 0, mit.join(', ') || `${alle.length} files`);
    const cloud = readFileSync(new URL('../src/lib/cloud.ts', import.meta.url), 'utf8');
    ok('a sign-out cannot be asked for without a question of the sheet', /async function endSession\(everywhere: boolean, ask: SignOutAsk\) \{/.test(cloud) && /export const signOut = \(ask: SignOutAsk\)/.test(cloud) && /export const signOutEverywhere = \(ask: SignOutAsk\)/.test(cloud));
  }
  // (review of round 3, buchung-4) foreign data: a milestone without a title gets one in normalizeState
  const { normalizeState } = await vite.ssrLoadModule('/src/store.ts');
  const fremd = normalizeState({ version: 1, projects: [{ id: 'pf', name: 'Fremd', milestones: [{ id: 'a', order: 0 }, { id: 'b', order: 1, title: 5 }, { id: 'c', order: 2, title: 'Testdruck' }] }] });
  ok('store: normalizeState gives a milestone without a string title the title "Meilenstein"', fremd && J(fremd.projects[0].milestones.map((m) => m.title)) === J(['Meilenstein', 'Meilenstein', 'Testdruck']), J(fremd?.projects?.[0]?.milestones));
} finally { await vite.close(); }

console.log(bad ? `\n${bad} failed` : '\nall good');
process.exit(bad ? 1 : 0);
