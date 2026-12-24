import assert from 'node:assert/strict';
import { createServer } from 'vite';

process.env.TZ = 'Europe/Vienna';
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true } });
try {
  const { handgriffe, griffKey, KURZ } = await vite.ssrLoadModule('/src/lib/handgriffe.ts');
  const { ohneTermin } = await vite.ssrLoadModule('/src/lib/ohneTermin.ts');
  const now = Date.parse('2026-12-31T23:15:00+01:00');
  const zeit = min => new Date(now + min * 60_000).toISOString();
  const k = (art, id, projekt = 'p') => Object.freeze({ art, id, projekt, titel: 'Test ' + id, hinweis: 'Prüfen' });
  const auswahl = Object.freeze([k('auftrag','1'), k('aufgabe','1'), k('hindernis','1'),
    k('aufgabe','2','p2'), k('auftrag','3'), k('auftrag','3'), k('hindernis','4'), k('aufgabe','5')]);
  const sortiert = handgriffe(auswahl);
  assert.deepEqual(handgriffe(auswahl), sortiert);
  assert.equal(sortiert.length, 6);
  assert.equal(sortiert[0].art, 'hindernis');
  assert(sortiert.slice(0, 3).some(g => g.art === 'aufgabe'));
  assert(!sortiert.some(g => g.art === 'auftrag' && g.id === '1'));
  assert(sortiert.some(g => g.art === 'aufgabe' && g.id === '1'));
  assert.deepEqual(handgriffe([k('aufgabe',' '), { ...k('auftrag','1'), titel: ' ' }]), []);
  assert.equal(griffKey(k('auftrag', '1')), griffKey(k('hindernis', '1')));
  assert.notEqual(griffKey(k('auftrag', '1')), griffKey(k('aufgabe', '1')));
  assert.deepEqual(handgriffe([null, undefined, {}, false, { ...k('unbekannt','1') }]), []);
  // Prüfe jede mögliche Mischung in der Kurzansicht und den beiden nachfolgenden Positionen.
  const arten = ['aufgabe', 'auftrag', 'hindernis'];
  for (let fall = 0; fall < 3 ** 5; fall++) {
    const liste = Array.from({ length: 5 }, (_, i) => k(arten[Math.floor(fall / 3 ** i) % 3], String(i)));
    const ergebnis = handgriffe(liste);
    assert.deepEqual(ergebnis.map(griffKey).sort(), liste.map(griffKey).sort());
    const reihe = ergebnis.map(g => g.art);
    if (reihe.includes('aufgabe')) assert(reihe.slice(0, KURZ).includes('aufgabe'));
    if (reihe.includes('auftrag')) assert(reihe.lastIndexOf('hindernis') < reihe.indexOf('auftrag'));
    for (const art of arten) {
      assert.deepEqual(ergebnis.filter(g => g.art === art), liste.filter(g => g.art === art));
    }
  }
  const vielfalt = handgriffe([k('aufgabe','a'), k('aufgabe','b'), k('aufgabe','c'), k('aufgabe','d','anders')]);
  assert.deepEqual(vielfalt.map(g => g.id), ['a', 'b', 'd', 'c']);
  const passt = [k('aufgabe','a'), k('aufgabe','b'), k('aufgabe','d','anders')];
  assert.deepEqual(handgriffe(passt), passt);
  const reihenfolge = [k('hindernis','1'), k('auftrag','2','p2'),
    k('aufgabe','a'), k('aufgabe','b','p2'), k('aufgabe','c','p3')];
  assert.deepEqual(handgriffe(reihenfolge), reihenfolge);
  assert.deepEqual(handgriffe(vielfalt), vielfalt);
  // Auch ohne Projekt und bei mehr als drei Aufgaben darf erneutes Sortieren
  // weder die erste Aufgabe verdrängen noch die Kurzansicht umstellen.
  const projekte = [undefined, 'p1', 'p2', 'p3'];
  for (let fall = 0; fall < projekte.length ** 5; fall++) {
    const liste = Array.from({ length: 5 }, (_, i) => ({
      ...k('aufgabe', String(i)), projekt: projekte[Math.floor(fall / projekte.length ** i) % projekte.length],
    }));
    const einmal = handgriffe(liste);
    assert.equal(einmal[0].id, '0');
    assert.deepEqual(handgriffe(einmal), einmal);
    const kurz = einmal.slice(0, KURZ).map(g => g.id);
    assert.deepEqual(kurz, [...kurz].sort());
  }
  const frei = Object.freeze({ id: 'a', title: 'Schleifen', order: 2, projectId: 'p' });
  const verborgen = { id: 'alt', archivedAt: zeit(-10) };
  const schritt = Object.freeze({ id: 'k', name: 'Klemme', printerId: 'd', status: 'wartend' });
  const fenster = [{ job: schritt, reason: 'Wartung überfällig' }];
  const griffe = ohneTermin(fenster, [frei, { ...frei, id: 'b', projectId: 'alt' },
    { ...frei, id: 'c', done: true }, { ...frei, id: 'd', due: zeit(80) },
    { ...frei, id: 'e', skipped: true }, { ...frei, id: 'f', projectId: 'fehlt' }],
    [verborgen, { id: 'p', name: 'Halter' }], [{ id: 'd', name: 'X1C' }]);
  assert.deepEqual(griffe.map(g => [g.art, g.id, g.hinweis]), [
    ['hindernis', 'k', 'X1C · Wartung überfällig'], ['aufgabe', 'a', 'Halter'],
    ['aufgabe', 'f', 'In „Heute“ unter Aufgaben'],
  ]);
  assert.equal(griffe.find(g => g.id === 'f').projekt, undefined);
  assert.deepEqual(ohneTermin([], [], [], []), []);
  const bereit = { job: schritt, ready: true, reason: 'Keine Rolle zugeordnet', window: {start: now, end: now + 60_000} };
  assert.equal(ohneTermin([bereit], [], [], [])[0].art, 'auftrag');
  assert.equal(ohneTermin([{ ...bereit, reason: undefined }], [], [], [])[0].hinweis, 'Laut Plan bereit');
  const alt = ohneTermin([{ ...bereit, job: { ...schritt, name: ' ', projectId: 'alt' } }], [], [verborgen], [])[0];
  assert.deepEqual([alt.art, alt.titel, alt.hinweis, alt.projekt], ['hindernis', 'Druck ohne Namen', 'Projekt nicht mehr aktiv', undefined]);
  assert.equal(ohneTermin([{ ...bereit, ready: false, reason: undefined }], [], [], [])[0].hinweis, 'Nach dem laufenden Druck');
  console.log('OK Ohne Termin mit gemischten Aufgaben, Druckersperren und archivierten Projekten');
} finally {
  await vite.close();
}
