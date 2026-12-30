// The way of a project as one line of stops (src/lib/projektweg.ts), without a browser. node scripts/projektweg-test.mjs
import { STAGES } from '../src/types.ts';
const { projektweg, benannt } = await import('../src/lib/projektweg.ts');
let bad = 0; const ok = (n, c, m = '') => { if (!c) bad++; console.log(`${c ? 'OK  ' : 'FAIL'} ${n}${c ? '' : ` ${m}`}`); };
const J = JSON.stringify, stein = (i, x = {}) => ({ id: `m${i}`, title: `Stein ${i}`, done: false, order: i, ...x });
const p = (x = {}) => ({ stage: 'Druck', milestones: [], ...x });

let w = projektweg(p({ milestones: [stein(2), stein(0, { done: true }), stein(1, { skipped: true }), stein(3)] }), STAGES, 7);
ok('milestones in their order, today is the first that is neither reached nor skipped', w.art === 'meilensteine' && w.halte.map((h) => h.stand).join() === 'fertig,aus,jetzt,offen' && w.jetzt === 2 && w.fertig === 1, J(w));
w = projektweg(p({ milestones: [stein(0), stein(1, { done: true })] }), STAGES, 7);
ok('a later one reached first: today stays the open one before it', w.jetzt === 0 && w.halte[1].stand === 'fertig', J(w));
w = projektweg(p({ milestones: [stein(0, { done: true }), stein(1, { done: true })] }), STAGES, 7);
ok('all reached: no stop is today', w.jetzt === -1 && w.fertig === 2, J(w));
w = projektweg(p({ archivedAt: '2026-10-01', milestones: [stein(0)] }), STAGES, 7);
ok('an archived project stands nowhere', w.jetzt === -1 && w.halte[0].stand === 'offen', J(w));

w = projektweg(p({ stage: 'Planung' }), STAGES, 8);
ok('without milestones the stations are the way', w.art === 'stationen' && w.halte.length === STAGES.length && w.jetzt === STAGES.indexOf('Planung') && w.halte[0].stand === 'fertig' && w.halte.at(-1).stand === 'offen', J(w));
w = projektweg(p({ stage: 'Abgeschlossen' }), STAGES, 8);
ok('the last station: everything is behind', w.jetzt === -1 && w.halte.every((h) => h.stand === 'fertig'), J(w));
w = projektweg(p({ stage: 'Unbekannt' }), STAGES, 8);
ok('a station the app does not know starts at the beginning', w.jetzt === 0, J(w));

ok('few stops: every name', benannt(5, 2, 7).every(Boolean));
const namen = (n, j, platz) => benannt(n, j, platz).map((x, i) => (x ? i : '')).filter((x) => x !== '').join();
ok('many stops: first, today, last', namen(12, 5, 7) === '0,5,11', namen(12, 5, 7));
ok('today next to an end: the end keeps quiet', namen(12, 1, 7) === '1,11' && namen(12, 10, 7) === '0,10', namen(12, 1, 7));
ok('everything behind: the last one is named', namen(12, -1, 7) === '0,11', namen(12, -1, 7));
let eng = 0; for (let n = 1; n < 30; n++) for (let j = -1; j < n; j++) { const b = benannt(n, j, 4); if (!b.some(Boolean)) eng++; if (n > 4) for (let i = 1; i < n; i++) if (b[i] && b[i - 1]) eng++; }
ok('for every length: at least one name, and never two names side by side when it is crowded', eng === 0, String(eng));
console.log(bad ? `\n${bad} FAILED` : '\nall good'); process.exit(bad ? 1 : 0);
