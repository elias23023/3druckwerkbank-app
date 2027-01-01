#!/usr/bin/env node
// node scripts/druckfrage-abgleich-test.mjs   the question for a print only the printer knows, with the real store and the real
// sync on two devices (scripts/geschichten/welt.mjs, only read here): two people answer at the same moment, one answers what the
// other has put into the inbox, one takes the answer back. What counts at the end: ONE print, the same for both and in the account.
import { Device, World, Window } from './geschichten/welt.mjs'; import { printer, project, spool } from './geschichten/stories.mjs';
import { auftragId, druckZumAuftrag, eintrag, fragen, meldedruck, stummMarke } from '../src/lib/unbekannterDruck.ts'; import { auftraegeVon } from '../src/lib/druckgrund.ts';
let n = 0, bad = 0; const ok = (name, good, info) => { n += 1; if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name}${good ? '' : ` | ${JSON.stringify(info)}`}`); };
const W = 7, MIN = 60_000, wart = (id, x = {}) => ({ id, name: id, kind: 'final', printerId: 'd', spoolId: 'r', status: 'wartend', estimatedMinutes: 60, gramsPlanned: 25, queueOrder: 0, ...x });
async function paar(prints = []) {
  const world = new World(3); world.server.fill(W, { spools: [spool('r', { tray: 'AMS A1' })], devices: [printer('d', { bambuId: 'b' })], projects: [project('p1'), project('p2')], prints });
  const [a, b] = [1, 2].map((u) => new Window(world, u, new Device(), 'AB'[u - 1])); for (const x of [a, b]) x.start(); await world.rest(8); return { world, a, b };
}
/** what the printer reports at this moment */
const start = (world) => (world.anfang ??= world.t - 20 * MIN);
const geraet = (world, nr) => ({ id: 'b', name: 'P1S', model: '', online: true, live: { at: world.t, state: 'RUNNING', percent: 20, remainingMin: Math.round((start(world) + 100 * MIN - world.t) / MIN), file: 'Kabelclip v2.3mf', start: start(world), ...(nr ? { nr } : {}), trayNow: 0 }, job: nr ? { id: nr[0], title: 'Kabelclip v2', status: 4, minutes: 100, filaments: [{ type: 'PLA', grams: 30, slot: 0 }] } : null });
const frage = ({ world }, x, nr = ['900', '901']) => fragen({ ...x.state, stumm: x.state.settings.bambuStumm }, [geraet(world, nr)], world.t)[0];
const antwort = (w, x, projectId, nr) => { const f = frage(w, x, nr); if (!f) return undefined; const e = eintrag(f.g, x.state.prints, w.world.t, projectId ? { projectId } : undefined); return x.state.planAndStart(e.plan, e.start, e.id); };
const fertig = (world) => ({ id: '900', title: 'Kabelclip v2', status: 2, start: new Date(start(world)).toISOString(), end: new Date(start(world) + 98 * MIN).toISOString(), minutes: 98, grams: 30 });
const eingang = (x, j) => { if (druckZumAuftrag(j, 'd', x.state.prints)) return false; x.state.importPrint({ id: auftragId(j.id), printerId: 'd', name: j.title, kind: 'final', status: 'fertig', result: 'erfolg', estimatedMinutes: j.minutes, startedAt: j.start, finishedAt: j.end, gramsPlanned: j.grams, gramsUsed: j.grams, imported: true, notes: `Bambu-Auftrag ${j.id}` }); return true; };
const drei = ({ world, a, b }) => [a.state.prints, b.state.prints, world.server.values(W, 'prints')], einig = (w) => { const [x, y, z] = drei(w).map((l) => l.map((p) => `${p.id} ${p.status} ${p.projectId ?? '-'} ${p.gramsPlanned}`).sort().join(';')); return x === y && y === z; };
const rolle = ({ world, a, b }) => [a.state.spools[0], b.state.spools[0], world.server.values(W, 'spools')[0]].map((s) => `${s.remainingGrams}/${s.reservedGrams}`).join(' ');

for (const [wie, nr] of [['with a number', ['900', '901']], ['without one', null]]) {
  let w = await paar(); antwort(w, w.a, 'p1', nr); antwort(w, w.b, 'p2', nr); await w.world.rest(30);
  ok(`both answer in the same second, ${wie}: one print, the same everywhere`, einig(w) && drei(w).every((l) => l.length === 1 && l[0].status === 'läuft' && /^p[12]$/.test(l[0].projectId)), drei(w));
  ok(`… its spool keeps its grams once (${nr ? 30 : 0} g)`, rolle(w) === Array(3).fill(`5000/${nr ? 30 : 0}`).join(' '), rolle(w));
  w = await paar(); w.a.goOffline(); w.b.goOffline(); antwort(w, w.a, 'p1', nr); await w.world.rest(600); antwort(w, w.b, undefined, nr); w.a.goOnline(); await w.world.rest(20); w.b.goOnline(); await w.world.rest(60);
  ok(`… ten minutes apart, both without a connection, ${wie}`, einig(w) && drei(w).every((l) => l.length === 1), drei(w));
}
{ const w = await paar(); antwort(w, w.a, 'p1'); await w.world.rest(20); ok('A answered: B is not asked', !frage(w, w.b), frage(w, w.b));
  await w.world.rest(100 * 60); const j = fertig(w.world);
  ok('it ends: the job of the cloud is this print, for both', druckZumAuftrag(j, 'd', w.a.state.prints)?.status === 'läuft' && !eingang(w.b, j) && !eingang(w.a, j));
  w.a.state.finishPrint(w.a.state.prints[0].id, 'erfolg'); await w.world.rest(20);
  ok('… and after the booking too; one print, its grams off once', !eingang(w.b, j) && einig(w) && drei(w).every((l) => l.length === 1 && l[0].booked) && rolle(w) === Array(3).fill('4970/0').join(' '), [drei(w), rolle(w)]); }
// (the finished one counts; it lies in the inbox and asks for its project there)
{ const w = await paar(); w.a.goOffline(); antwort(w, w.a, 'p1'); await w.world.rest(100 * 60); const j = fertig(w.world); eingang(w.b, j); await w.world.rest(5); w.a.goOnline(); await w.world.rest(60);
  ok('the other order: B took the finished job into the inbox while the answer of A had not arrived: one print, and it is over', einig(w) && drei(w).every((l) => l.length === 1 && l[0].status === 'fertig'), drei(w)); }
{ const w = await paar(); await w.world.rest(100 * 60); const j = fertig(w.world); eingang(w.a, j); eingang(w.b, j); await w.world.rest(30); ok('both take the finished job over at once: one print in the inbox', einig(w) && drei(w).every((l) => l.length === 1 && l[0].imported), drei(w));
  eingang(w.a, j); w.a.state.importPrint({ ...w.a.state.prints[0] }); ok('… and a second tap makes no second one', w.a.state.prints.length === 1); }
{ const w = await paar(); antwort(w, w.a, 'p1'); await w.world.rest(4); w.a.state.undo(); await w.world.rest(20);
  ok('"Rückgängig": the print is gone for both, the spool is free, and both are asked again', einig(w) && drei(w).every((l) => !l.length) && rolle(w) === Array(3).fill('5000/0').join(' ') && !!frage(w, w.a) && !!frage(w, w.b), [drei(w), rolle(w)]);
  antwort(w, w.b, 'p2'); await w.world.rest(30); ok('… and it can be answered anew', einig(w) && drei(w).every((l) => l.length === 1 && l[0].projectId === 'p2'), drei(w)); }
{ const w = await paar([wart('Kabelclip v2', { projectId: 'p1', notes: 'langsam' })]), f = frage(w, w.a); ok('the planned print is offered first', f?.plaene[0]?.id === 'Kabelclip v2', f);
  const r = [w.a, w.b].map((x) => x.state.startReported('Kabelclip v2', frage(w, x).g)); await w.world.rest(5); const p = w.a.state.prints[0];
  ok('both say yes at once: it runs since the reported start, with its own grams, and knows its number', r.every((x) => x.ok) && einig(w) && drei(w).every((l) => l.length === 1) && p.status === 'läuft' && Date.parse(p.startedAt) === start(w.world) && p.estimatedMinutes === 100 && p.gramsPlanned === 25 && auftraegeVon(p).includes('900') && rolle(w) === Array(3).fill('5000/25').join(' '), [drei(w), rolle(w)]);
  w.a.state.undo(); await w.world.rest(20); ok('… "Rückgängig" puts it back into the queue', w.a.state.prints[0].status === 'wartend' && w.a.state.prints[0].notes === 'langsam', w.a.state.prints[0]); }
{ const w = await paar(); const g = meldedruck(geraet(w.world, ['900']), { id: 'd', name: 'd' }, w.a.state, w.world.t); w.a.state.muteReported(stummMarke(g, w.world.t)); await w.world.rest(20);
  ok('"Nicht fragen" is for the one who said it', !frage(w, w.a) && !!frage(w, w.b)); w.a.close(); w.a.reopen(); await w.world.rest(20); ok('… and stays after loading again', !frage(w, w.a), w.a.state.settings.bambuStumm);
  w.a.state.muteReported(stummMarke({ ...g, nummern: ['1'] }, w.world.t)); w.a.state.undo(); ok('… "Rückgängig" takes back only the last one', w.a.state.settings.bambuStumm?.length === 1, w.a.state.settings.bambuStumm); }
console.log(bad ? `\n${bad} of ${n} failed` : `\n${n} ok`); process.exit(bad ? 1 : 0);
