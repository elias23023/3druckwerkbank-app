// node scripts/naechste-test.mjs   in which order Heute and the search say the next steps of the projects (src/lib/naechste.ts).
import { letzteTat, schrittreihe, unberuehrt } from '../src/lib/naechste.ts';
import { naechsterSchritt, ruhelage } from '../src/lib/naechsterSchritt.ts';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : JSON.stringify(info)}`); };
const tag = (n) => new Date(Date.UTC(2026, 10, n, 9)).toISOString();
const projekt = (id, mehr = {}) => ({ id, name: id, stage: 'Idee', progress: 0, favorite: false, createdAt: tag(1), milestones: [], versions: [], history: [{ id: 'h', at: tag(1), type: 'angelegt', title: '' }], ...mehr });
const druck = (id, projectId, mehr = {}) => ({ id, projectId, name: id, printerId: 'd', status: 'fertig', result: 'erfolg', kind: 'test', queueOrder: 0, startedAt: tag(10), finishedAt: tag(11), ...mehr });
const aufgabe = (id, projectId, mehr = {}) => ({ id, projectId, title: id, done: false, order: 0, kind: 'allgemein', createdAt: tag(2), ...mehr });
const reihe = (ps, ts = [], prs = []) => { const r = schrittreihe(ps.map((p) => { const s = naechsterSchritt(p, ts, prs), ruhe = s ? undefined : ruhelage(p, ts, prs); return { p, s, ruhe: ruhe?.milestoneId ? ruhe : undefined }; }), ts, prs); return [r.reihe.map((v) => v.p.id).join(), r.ideen.map((v) => v.p.id).join()]; };
const ideen = [projekt('i1'), projekt('i2', { createdAt: tag(12), history: [] }), projekt('i3')];
// the case of the report: a good test print two days ago stood behind three ideas nobody had touched
const kabel = projekt('kabel', { stage: 'Druck', milestones: [{ id: 'm', title: 'Endfassung', done: false, order: 0 }] });
let r = reihe([...ideen, kabel], [], [druck('p', 'kabel')]);
ok('the project in work speaks, the untouched ideas wait (an open milestone is enough to be named)', r[0] === 'kabel' && r[1] === 'i2,i1,i3', r);
r = reihe([projekt('alt', { stage: 'Druck' }), kabel], [aufgabe('a', 'alt')], [druck('q', 'alt', { finishedAt: tag(5), startedAt: tag(5) }), druck('p', 'kabel')]);
ok('the last activity decides, not the kind of step', r[0] === 'kabel,alt', r);
r = reihe([projekt('alt', { stage: 'Druck' }), kabel], [aufgabe('a', 'alt'), aufgabe('b', 'alt', { done: true, doneAt: tag(20) })], [druck('p', 'kabel')]);
ok('a ticked task counts as activity', r[0] === 'alt,kabel', r);
r = reihe([kabel, projekt('b', { stage: 'Druck' }), projekt('c', { stage: 'Druck' })], [], [druck('p', 'kabel'), druck('x', 'b', { status: 'wartend', startedAt: undefined, finishedAt: undefined, printerId: 'e' }), druck('y', 'c', { status: 'läuft', resultDue: true, startedAt: tag(3), finishedAt: undefined })]);
ok('a result to book and a start that is free come first', r[0] === 'c,b,kabel', r);
ok('an idea with a task somebody wrote is no longer untouched', !unberuehrt(projekt('i'), [aufgabe('a', 'i')], []) && unberuehrt(projekt('i'), [], []));
ok('a broken date is not an activity', letzteTat(projekt('i', { history: [{ id: 'h', at: 'x', type: 'notiz', title: '' }] }), [], []) === Date.parse(tag(1)));
{ // (ausdauer-10) each list is gone through once, however many projects there are
  let read = 0; const P = Array.from({ length: 300 }, (_, i) => projekt(`p${i}`)), D = Array.from({ length: 2000 }, (_, i) => { const d = druck(`d${i}`, undefined); Object.defineProperty(d, 'projectId', { get() { read += 1; return `p${i % 300}`; } }); return d; });
  const s = schrittreihe(P.map((p) => ({ p, s: naechsterSchritt(p, [], D) })), [], D); ok('300 projects, 2000 prints: every print is asked for its project once or twice, not per project', read <= 4000 && s.reihe.length === 300, read); }
ok('no projects, nothing', JSON.stringify(schrittreihe([], [], [])) === '{"reihe":[],"ideen":[]}');
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
