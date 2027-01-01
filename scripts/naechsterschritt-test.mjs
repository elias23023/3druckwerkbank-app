// node scripts/naechsterschritt-test.mjs   the one next step of an opened project (src/lib/naechsterSchritt.ts), without a browser.
const { naechsterSchritt, ohneSchritt, wieGemeldet } = await import('../src/lib/naechsterSchritt.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);

const stein = (id, done = false, skipped = false, order = Number(id.slice(1))) => ({ id, title: `Stein ${id}`, done, skipped, order });
const projekt = (extra = {}) => ({ id: 'p1', stage: 'Idee', progress: 0, milestones: [stein('m1'), stein('m2'), stein('m3')], ...extra });
const fertigP = (extra = {}) => projekt({ progress: 100, stage: 'Qualität', milestones: [stein('m1', true), stein('m2', false, true), stein('m3', true)], ...extra });
const druck = (id, extra = {}) => ({ id, projectId: 'p1', printerId: 'd1', name: `Druck ${id}`, kind: 'test', status: 'wartend', estimatedMinutes: 60, gramsPlanned: 20, queueOrder: 0, ...extra });
const laeuft = (id, extra = {}) => druck(id, { status: 'läuft', startedAt: '2026-12-29T08:00:00.000Z', ...extra });
const gut = (id, extra = {}) => druck(id, { status: 'fertig', result: 'erfolg', booked: true, finishedAt: '2026-12-28T10:00:00.000Z', ...extra });
const fehl = (id, extra = {}) => druck(id, { status: 'fertig', result: 'fehldruck', booked: true, finishedAt: '2026-12-28T12:00:00.000Z', ...extra });
const aufgabe = (id, order, extra = {}) => ({ id, projectId: 'p1', title: `Aufgabe ${id}`, done: false, kind: 'allgemein', order, createdAt: '2026-12-01T08:00:00.000Z', ...extra });
const art = (s) => s?.art;

// ---- the fresh project ----
let s = naechsterSchritt(projekt({ milestones: [] }), [], []);
ok('an empty project (no milestone, no task, no print): plan a print', art(s) === 'planen' && s.titel === 'Druck planen' && !s.printId && !s.taskId, J(s));
s = naechsterSchritt(projekt(), [], []);
ok('0 %, three open milestones, nothing else: plan a print', art(s) === 'planen' && s.titel === 'Druck planen', J(s));
s = naechsterSchritt(projekt(), [aufgabe('t1', 0)], []);
ok('an idea with an open task: the task comes before planning a print', art(s) === 'aufgabe' && s.taskId === 't1', J(s));
s = naechsterSchritt(projekt({ stage: 'Vorbereitung' }), [aufgabe('t1', 0)], []);
ok('from "Vorbereitung" on, no print yet and an open task: "Druck planen" first', art(s) === 'planen', J(s));
s = naechsterSchritt(projekt(), [], [druck('x', { projectId: 'p2' }), druck('a', { status: 'abgebrochen' }), druck('b', { status: 'fertig', ignored: true })]);
ok('prints of other projects, cancelled and ignored prints count as not there', art(s) === 'planen', J(s));
ok('every step has a title and a hint', !!s.titel && !!s.hinweis);

// ---- a print waits ----
s = naechsterSchritt(projekt(), [], [druck('a')], undefined, () => 'ASA Weiß trocknet noch bis 08:40');
ok('the spool is still in the dryer: it can start, and the step names what speaks against it', art(s) === 'starten' && !s.gesperrt && s.warnung === 'ASA Weiß trocknet noch bis 08:40', J(s));
s = naechsterSchritt(projekt(), [], [druck('a')], undefined, () => undefined); ok('nothing against it: no warning', art(s) === 'starten' && !('warnung' in s), J(s));
s = naechsterSchritt(projekt(), [aufgabe('t1', 0)], [druck('a')]);
ok('a print waits in front: "Start eintragen" with its id, before the task', art(s) === 'starten' && s.titel === 'Start eintragen' && s.printId === 'a', J(s));
s = naechsterSchritt(projekt(), [aufgabe('t1', 0)], [druck('x', { projectId: 'p2', queueOrder: 0 }), druck('a', { queueOrder: 1 })]);
ok('another project waits in front of the same printer: the task is the step', art(s) === 'aufgabe' && s.taskId === 't1', J(s));
s = naechsterSchritt(projekt(), [], [druck('x', { projectId: 'p2', queueOrder: 0 }), druck('a', { queueOrder: 1 })]);
ok('waiting behind another project, no task: no step, and the reason is said', s === undefined && /wartet in der Reihe/.test(ohneSchritt(projekt(), [], [druck('x', { projectId: 'p2', queueOrder: 0 }), druck('a', { queueOrder: 1 })]) ?? ''), J(s));
s = naechsterSchritt(projekt(), [], [laeuft('x', { projectId: 'p2' }), druck('a')]);
ok('the printer is busy with another print: nothing to start', s === undefined, J(s));
s = naechsterSchritt(projekt(), [], [laeuft('x', { projectId: 'p2', printerId: 'd2' }), druck('a')]);
ok('another printer is busy: this one can start', art(s) === 'starten' && s.printId === 'a', J(s));
s = naechsterSchritt(projekt(), [], [druck('b', { queueOrder: 3 }), druck('a', { queueOrder: 1, printerId: 'd2' })]);
ok('two prints in front of two printers: the lower queue number', art(s) === 'starten' && s.printId === 'a', J(s));
s = naechsterSchritt(projekt(), [], [druck('a', { queueOrder: 2 }), druck('b', { queueOrder: 2 })]);
ok('same queue number on one printer: the first in the list (as the store starts it)', art(s) === 'starten' && s.printId === 'a', J(s));
s = naechsterSchritt(projekt(), [], [druck('a', { status: 'geplant' })]);
ok('a print with status "geplant" waits but is never in front: no step, no "Druck planen"', s === undefined, J(s));

// ---- a print runs ----
s = naechsterSchritt(projekt(), [], [laeuft('a')]);
ok('one running print, nothing else: no step', s === undefined, J(s));
ok('… and the reason: the print runs', ohneSchritt(projekt(), [], [laeuft('a')]) === 'Der Druck „Druck a“ läuft.', J(ohneSchritt(projekt(), [], [laeuft('a')])));
s = naechsterSchritt(projekt(), [aufgabe('t2', 5), aufgabe('t1', 2), aufgabe('t0', 1, { done: true }), aufgabe('tx', 0, { projectId: 'p2' }), aufgabe('ts', 0, { skipped: true })], [laeuft('a')]);
ok('one running print and open tasks: the first open task by order', art(s) === 'aufgabe' && s.taskId === 't1' && s.titel === 'Aufgabe t1' && /2 offenen/.test(s.hinweis), J(s));
s = naechsterSchritt(projekt(), [aufgabe('t1', 1), aufgabe('t2', 1)], [gut('a')]);
ok('tasks with the same order: the first in the list', s?.taskId === 't1', J(s));
s = naechsterSchritt(fertigP(), [], [laeuft('a')]);
ok('all milestones reached but a print still runs: not "abschließen"', s === undefined, J(s));

// ---- a result is due ----
s = naechsterSchritt(projekt(), [aufgabe('t1', 0)], [druck('w', { printerId: 'd2' }), laeuft('a', { resultDue: true })]);
ok('a due result comes first, before a waiting print and a task', art(s) === 'buchen' && s.titel === 'Ergebnis buchen' && s.printId === 'a', J(s));
s = naechsterSchritt(projekt(), [], [laeuft('b', { resultDue: true, startedAt: '2026-12-29T09:00:00.000Z' }), laeuft('a', { resultDue: true, startedAt: '2026-12-29T07:00:00.000Z', printerId: 'd2' })]);
ok('two due results: the one started first', s?.printId === 'a', J(s));
s = naechsterSchritt(fertigP(), [], [laeuft('a', { resultDue: true })]);
ok('all milestones reached and a result due: book first', art(s) === 'buchen', J(s));

// ---- after the prints ----
s = naechsterSchritt(projekt(), [aufgabe('t1', 0, { title: 'Ursache prüfen: Druck a' })], [fehl('a')]);
ok('a failed print with its task "Ursache prüfen": the task', art(s) === 'aufgabe' && s.taskId === 't1', J(s));
s = naechsterSchritt(projekt(), [], [fehl('a')]);
ok('a failed print, no task open: "Druck neu planen"', art(s) === 'planen' && s.titel === 'Druck neu planen' && /Druck a/.test(s.hinweis), J(s));
s = naechsterSchritt(projekt(), [], [druck('alt', { status: 'fehlgeschlagen', finishedAt: '2026-12-20T12:00:00.000Z' })]);
ok('the old status "fehlgeschlagen" counts as failed', art(s) === 'planen' && s.titel === 'Druck neu planen', J(s));
s = naechsterSchritt(projekt(), [], [fehl('a'), gut('b', { finishedAt: '2026-12-28T15:00:00.000Z' })]);
ok('failed, then a good one, milestones open: no step, the open milestone is named', s === undefined && ohneSchritt(projekt(), [], [fehl('a'), gut('b', { finishedAt: '2026-12-28T15:00:00.000Z' })]) === 'Meilenstein „Stein m1“ ist offen.', J(s));
s = naechsterSchritt(projekt(), [], [gut('b', { finishedAt: '2026-12-27T15:00:00.000Z' }), fehl('a')]);
ok('a good one, then a failed one (by date, not by place in the list): plan again', art(s) === 'planen' && s.titel === 'Druck neu planen', J(s));
s = naechsterSchritt(projekt(), [], [fehl('a'), druck('b')]);
ok('failed, and the next print already waits: start it', art(s) === 'starten' && s.printId === 'b', J(s));

// ---- all done ----
s = naechsterSchritt(fertigP(), [], [gut('a')]);
ok('all done (milestones reached or skipped, no task, no print running): "Projekt abschließen"', art(s) === 'abschliessen' && s.titel === 'Projekt abschließen', J(s));
s = naechsterSchritt(fertigP(), [aufgabe('t1', 0)], [gut('a')]);
ok('all milestones reached but a task is open: the task', art(s) === 'aufgabe', J(s));
s = naechsterSchritt(fertigP(), [], [gut('a'), druck('b')]);
ok('all milestones reached but a print waits: start it', art(s) === 'starten', J(s));
s = naechsterSchritt(fertigP(), [], []);
ok('all milestones reached without any print in the app: close, not "Druck planen"', art(s) === 'abschliessen', J(s));
s = naechsterSchritt(fertigP(), [], [fehl('a')]);
ok('all milestones reached, last print failed: close wins over planning again', art(s) === 'abschliessen', J(s));
s = naechsterSchritt(projekt({ milestones: [] }), [], [gut('a')]);
ok('no milestones, a good print booked, nothing open: close', art(s) === 'abschliessen', J(s));
s = naechsterSchritt(projekt({ milestones: [], progress: 100 }), [], []);
ok('no milestones, progress set to 100 % by hand: close', art(s) === 'abschliessen', J(s));
s = naechsterSchritt(projekt({ stage: 'Abgeschlossen' }), [], [gut('a')]);
ok('station "Abgeschlossen" but not archived: close', art(s) === 'abschliessen', J(s));

// ---- archived, and the function is pure ----
s = naechsterSchritt(fertigP({ archivedAt: '2026-12-20T10:00:00.000Z' }), [aufgabe('t1', 0)], [laeuft('a', { resultDue: true })]);
ok('an archived project never has a step, and no reason either', s === undefined && ohneSchritt(fertigP({ archivedAt: '2026-12-20T10:00:00.000Z' }), [], []) === undefined, J(s));
ok('no reason is given while there is a step', ohneSchritt(projekt(), [], []) === undefined);
const p = Object.freeze(projekt({ milestones: Object.freeze([stein('m2'), stein('m1')]) })), ts = Object.freeze([aufgabe('t2', 2), aufgabe('t1', 1)]), ps = Object.freeze([gut('b'), gut('a', { finishedAt: '2026-12-28T11:00:00.000Z' })]);
const vorher = J([p, ts, ps]); s = naechsterSchritt(p, ts, ps);
ok('frozen lists are read, never sorted in place', art(s) === 'aufgabe' && s.taskId === 't1' && J([p, ts, ps]) === vorher, J(s));
ok('the open milestone is the first by order, not by place', ohneSchritt(p, [], ps) === 'Meilenstein „Stein m1“ ist offen.', J(ohneSchritt(p, [], ps)));

// ---- the plan of the print world locks the start (round 3): the step says the reason instead of "Start eintragen" ----
{
  const ps2 = [druck('a', { name: 'Regalhalter Final' })];
  let x = naechsterSchritt(projekt(), [], ps2, () => undefined);
  ok('a caller that knows the plan, nothing locked: "Start eintragen" as before', x.titel === 'Start eintragen' && x.gesperrt === undefined, J(x));
  x = naechsterSchritt(projekt(), [], ps2, (pr) => (pr.id === 'a' ? '200 g fehlen auf der Rolle' : undefined));
  ok('the spool is short: "Rolle wechseln", with the reason and still the id of the print', art(x) === 'starten' && x.titel === 'Rolle wechseln' && x.hinweis === '„Regalhalter Final“ kann nicht starten: 200 g fehlen auf der Rolle.' && x.gesperrt === '200 g fehlen auf der Rolle' && x.rolle === true && x.printId === 'a', J(x));
  x = naechsterSchritt(projekt(), [], ps2, () => 'Drucker offline');
  ok('another lock: "Druck ansehen" with the reason, not the form of the spool', x.titel === 'Druck ansehen' && x.hinweis === '„Regalhalter Final“ kann nicht starten: Drucker offline.' && x.rolle === false, J(x));
  x = naechsterSchritt(projekt(), [], [laeuft('r', { resultDue: true }), druck('a', { printerId: 'd2' })], () => 'Drucker offline');
  ok('a due result still comes first, the lock is not asked', art(x) === 'buchen' && x.gesperrt === undefined, J(x));
  ok('a locked start is still a step: no "nothing to do" sentence', ohneSchritt(projekt(), [], ps2) === undefined);
}

{ // the estimate is over, the printer still works on it: nothing to book yet (src/lib/tagwerk.ts, laeufe)
  const ps = [laeuft('r', { resultDue: true }), druck('b')];
  ok('the printer still works on it: no result asked for', art(naechsterSchritt(projekt(), [], wieGemeldet(ps, [{ printId: 'r' }]))) !== 'buchen');
  ok('no run any more: the result is due, and nothing is copied', art(naechsterSchritt(projekt(), [], wieGemeldet(ps, [{ printId: 'x' }]))) === 'buchen' && wieGemeldet(ps, []) === ps && ps[0].resultDue);
}

console.log(bad ? `\n${bad} FAILED` : '\nall good');
process.exit(bad ? 1 : 0);
