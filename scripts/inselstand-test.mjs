// node scripts/inselstand-test.mjs   the sentences on the wooden signs of the main islands (src/lib/inselstand.ts), the same on the
// desktop and on the phone, without a browser (loaded the way the bundler does: the file imports its neighbours without an ending).
process.env.TZ = 'Europe/Vienna';
import { createServer } from 'vite';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : JSON.stringify(info)}`); };
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
try {
  const { inselstand, inselschild } = await vite.ssrLoadModule('/src/lib/inselstand.ts');
  const { lebenszeichen } = await vite.ssrLoadModule('/src/lib/tagwerk.ts');
  const NOW = new Date('2026-12-30T12:10:00+01:00');
  const leer = { tasks: [], projects: [], devices: [], prints: [], spools: [], location: { name: '', lat: 0, lon: 0 } };
  let s = inselstand(leer, NOW); ok('the empty workshop: no island says anything', Object.values(s).every((x) => x === undefined), s);
  const p = (id, more = {}) => ({ id, name: id, stage: 'Druck', ...more }), t = (id, more = {}) => ({ id, title: id, done: false, kind: 'aufgabe', order: 0, createdAt: '2026-12-29T10:00:00Z', ...more });
  s = inselstand({ ...leer, projects: [p('a'), p('b', { archivedAt: '2026-12-01T10:00:00Z' }), p('c', { deletedAt: '2026-12-01T10:00:00Z' }), p('d', { archivedAt: '2026-12-01T10:00:00Z', deletedAt: '2026-12-02T10:00:00Z' })], tasks: [t('1'), t('2', { projectId: 'b' }), t('3', { skipped: true })] }, NOW);
  ok('tasks of archived projects rest, skipped ones do not count', s.heute === '1 Aufgabe offen', s.heute);
  ok('projects: only the running ones; archive: only the finished ones not in the bin', s.projekte === '1 Projekt in Arbeit' && s.archiv === '1 Projekt fertig', s);
  s = inselstand({ ...leer, tasks: [t('1'), t('2', { done: true, doneAt: '2026-12-30T09:00:00+01:00' })] }, NOW); ok('ticked today: the progress of the day', s.heute === '1 von 2 erledigt', s.heute);
  s = inselstand({ ...leer, tasks: [t('1'), t('2', { done: true, due: '2026-12-30T08:00:00+01:00', doneAt: '2026-12-30T09:00:00+01:00' })] }, NOW); ok('all of today ticked, one without a date still open', s.heute === 'Für heute erledigt', s.heute);
  s = inselstand({ ...leer, tasks: [t('2', { done: true, doneAt: '2026-12-20T09:00:00+01:00' })] }, NOW); ok('everything done', s.heute === 'Alles erledigt', s.heute);
  const dr = (id) => ({ id, name: id, kind: 'drucker', status: 'bereit', maintenance: [] });
  ok('printers', inselstand({ ...leer, devices: [dr('x')] }, NOW).druck === 'Drucker bereit' && inselstand({ ...leer, devices: [dr('x'), dr('y')] }, NOW).druck === '2 Drucker bereit' && inselstand({ ...leer, devices: [dr('x')], prints: [{ id: 'q', status: 'wartend' }] }, NOW).druck === '1 Druck wartet');
  const sp = (id, more = {}) => ({ id, label: id, remainingGrams: 500, reservedGrams: 0, ...more });
  ok('spools without the used-up ones', inselstand({ ...leer, spools: [sp('a'), sp('b', { emptiedAt: '2026-12-01T10:00:00Z' })] }, NOW).material === '1 Rolle');
  const wetter = { current: { time: '2026-12-30T12:00', temp: 3.6, code: 0, precip: 0, cloud: 0, wind: 1, feels: 1, humidity: 80, isDay: true }, hourly: [{ time: '2026-12-30T12:00', temp: 3, code: 0, precip: 0, cloud: 0, wind: 1 }], daily: [], fetchedAt: NOW.toISOString() };
  const ort = { name: 'Weitra', lat: 48.7, lon: 14.9, tz: 'Europe/Vienna' };
  ok('weather right now, rounded, the sky in one short word (handy-15)', inselstand({ ...leer, location: ort, wetter: { ...wetter, current: { ...wetter.current, code: 1 } } }, NOW).wetter === '4\u00a0°C, klar', inselstand({ ...leer, location: ort, wetter }, NOW).wetter);
  ok('without a place, or with a forecast that is too old: nothing is claimed', inselstand({ ...leer, wetter }, NOW).wetter === undefined && inselstand({ ...leer, location: ort, wetter }, new Date(+NOW + 86400_000)).wetter === undefined);
  const w = { ...leer, devices: [dr('x')], prints: [{ id: 'q', name: 'q', status: 'läuft', printerId: 'x', startedAt: new Date(+NOW - 3600_000).toISOString(), estimatedMinutes: 120 }], spools: [sp('a')] };
  const lz = lebenszeichen(w, +NOW), st = inselstand(w, NOW);
  const druck = inselschild('druck', lz, st), mat = inselschild('material', lz, st);
  ok('what is going on goes before the stand and has a colour', druck?.text === '50 %, noch 1 h' && !!druck.color, druck);
  ok('nothing going on: the stand, without a colour', mat?.text === '1 Rolle' && mat.color === undefined, mat);
  ok('nothing to say: no sign', inselschild('archiv', lz, st) === undefined);
} finally { await vite.close(); }
console.log(bad ? `\n${bad} FAIL` : '\nall cases OK'); process.exit(bad ? 1 : 0);
