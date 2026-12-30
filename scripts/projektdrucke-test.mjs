// The rows "Drucke" of an opened project (src/lib/projektdrucke.ts), without a browser. node scripts/projektdrucke-test.mjs
const { projektdrucke, druckart } = await import('../src/lib/projektdrucke.ts');
const { druckzeilen } = await import('../src/lib/tagwerk.ts');
let bad = 0; const ok = (n, c, m = '') => { if (!c) bad++; console.log(`${c ? 'OK  ' : 'FAIL'} ${n}${c ? '' : ` ${m}`}`); };
const J = JSON.stringify, NOW = Date.parse('2026-12-29T12:00:00.000Z'), iso = (min) => new Date(NOW + min * 60_000).toISOString();
const druck = (id, x = {}) => ({ id, projectId: 'p1', printerId: 'd1', name: `Druck ${id}`, kind: 'test', status: 'wartend', estimatedMinutes: 100, gramsPlanned: 20, queueOrder: 0, ...x });
const fertig = (id, min, x = {}) => druck(id, { status: 'fertig', result: 'erfolg', finishedAt: iso(min), startedAt: iso(min - 60), ...x });
const ids = (l) => l.map((d) => d.pr.id).join();

ok('kinds', [['läuft', 'laeuft'], ['wartend', 'wartet'], ['geplant', 'wartet'], ['abgebrochen', 'aus'], ['fehlgeschlagen', 'fehl'], ['fertig', 'gut']].every(([status, art]) => druckart({ status }) === art));
ok('the result decides over "fertig", a due result over "läuft"', druckart({ status: 'fertig', result: 'fehldruck' }) === 'fehl' && druckart({ status: 'fertig', result: 'nacharbeit' }) === 'nacharbeit' && druckart({ status: 'läuft', resultDue: true }) === 'faellig');

const alle = [fertig('alt', -5000), druck('w2', { queueOrder: 5 }), fertig('neu', -100), druck('w1', { queueOrder: 1 }), druck('l', { status: 'läuft', startedAt: iso(-50) }), druck('f', { status: 'läuft', resultDue: true, startedAt: iso(-200), printerId: 'd2' }), fertig('fremd', -10, { projectId: 'p2' }), fertig('weg', -10, { ignored: true })];
let l = projektdrucke('p1', alle, []);
ok('what needs you first, then what runs, the queue in its order, the past newest first; no other project, nothing ignored', ids(l) === 'f,l,w1,w2,neu,alt', ids(l));
ok('the list handed in stays as it was', alle[0].id === 'alt');
ok('broken dates do not throw', ids(projektdrucke('p1', [fertig('x', 0, { finishedAt: 'kaputt', startedAt: undefined }), fertig('y', -5)], [])) === 'y,x');

const geraete = [{ id: 'd1', kind: 'drucker', name: 'X1C', status: 'druckt', bambuId: 'B1', maintenance: [] }];
l = projektdrucke('p1', alle, druckzeilen({ prints: alle, devices: geraete }, NOW, []));
const geschaetzt = l.find((d) => d.pr.id === 'l');
ok('without a report: the estimate, half of 100 minutes', geschaetzt.pct === 50 && !!geschaetzt.stand, J(geschaetzt));
const meldung = { id: 'B1', live: { at: NOW, state: 'RUNNING', percent: 81, remainingMin: 12 } };
const z = druckzeilen({ prints: alle, devices: geraete }, NOW, [meldung]);
const gemeldet = projektdrucke('p1', alle, z).find((d) => d.pr.id === 'l'), zeile = z.find((x) => x.print?.id === 'l');
ok('a row says exactly what the row of the workshop says (one source for every screen), with the number the printer reports', gemeldet.pct === 81 && gemeldet.pct === Math.round(zeile.pct) && gemeldet.stand === zeile.stand, J([gemeldet, zeile]));
ok('a print that does not run carries no percent', l.filter((d) => d.pr.status !== 'läuft').every((d) => d.pct === undefined));
console.log(bad ? `\n${bad} FAILED` : '\nall good'); process.exit(bad ? 1 : 0);
