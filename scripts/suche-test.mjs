// node scripts/suche-test.mjs   the search behind Strg+K (src/lib/search.ts): what goes into the index, how a hit is weighed,
// how umlauts are folded and what a hit does, without a browser. The store is the smallest thing buildIndex reads.
// At the end: the result of a print in foreign data (normalizeState, src/store.ts), which the search shows in words.
process.env.TZ = 'Europe/Vienna';
import { createServer } from 'vite';
let bad = 0, known = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
// A weakness the test found and the app still has: printed as NOTE, not counted as a failure. Once mended the line reads OK.
const bekannt = (name, stillThere, info = '') => { if (stillThere) known += 1; console.log(`${stillThere ? 'NOTE' : 'OK  '} ${name} ${stillThere ? '· known finding, still there: ' + info : '(mended)'}`); };
const J = (x) => JSON.stringify(x);

// search.ts imports its neighbours without a file ending: load the graph the way the app's bundler does (no server, no network)
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
try {
  const { buildIndex, score } = await vite.ssrLoadModule('/src/lib/search.ts');

  // ---- weighing one hit ----
  const hit = (title, keywords = '') => ({ group: 'x', id: title, title, keywords, action() {} });
  ok('no question: every entry counts the same (the list of suggestions)', score(hit('Irgendwas'), '') === 1 && score(hit('Irgendwas'), '   ') === 1);
  ok('the title begins with the word: 3', score(hit('Sensorhalter Garten'), 'sensor') === 3, String(score(hit('Sensorhalter Garten'), 'sensor')));
  ok('a later word of the title begins with it: 2', score(hit('Sensorhalter Garten'), 'gart') === 2, String(score(hit('Sensorhalter Garten'), 'gart')));
  ok('only a keyword begins with it: 1,5', score(hit('Sensorhalter Garten', 'hochbeet asa'), 'hoch') === 1.5, String(score(hit('Sensorhalter Garten', 'hochbeet asa'), 'hoch')));
  ok('it only stands somewhere inside the keywords: 1', score(hit('Sensorhalter Garten', 'hochbeet asa'), 'beet') === 1, String(score(hit('Sensorhalter Garten', 'hochbeet asa'), 'beet')));
  ok('it stands nowhere: 0, the entry is out', score(hit('Sensorhalter Garten', 'hochbeet asa'), 'petg') === 0);
  ok('several words: each one must be found, the weights add up', score(hit('Sensorhalter Garten', 'hochbeet asa'), 'sensor garten hoch') === 6.5 && score(hit('Sensorhalter Garten', 'hochbeet asa'), 'sensor petg') === 0, String(score(hit('Sensorhalter Garten', 'hochbeet asa'), 'sensor garten hoch')));
  ok('spaces around and between the words do not count', score(hit('Grat entfernen'), '  grat   entfernen ') === 5, String(score(hit('Grat entfernen'), '  grat   entfernen ')));
  ok('a word inside a word of the title is no title hit (it counts only through the keywords)', score(hit('Sensorhalter Garten'), 'halter') === 0 && score(hit('Sensorhalter Garten', 'sensorhalter garten'), 'halter') === 1);
  ok('capitals do not matter, in the question and in the entry', score(hit('PETG Schwarz'), 'petg') === 3 && score(hit('petg schwarz'), 'PETG') === 3 && score(hit('Petg Schwarz'), 'SCHWARZ') === 2);
  ok('folding: "duese" finds "Düse", "Düse" finds "Duese", "gross" finds "groß", "GROẞ" finds "gross"', score(hit('Düse 0,4'), 'duese') === 3 && score(hit('Duese 0,4'), 'Düse') === 3 && score(hit('Halter groß'), 'gross') === 2 && score(hit('Halter gross'), 'GROẞ') === 2, J([score(hit('Düse 0,4'), 'duese'), score(hit('Duese 0,4'), 'Düse'), score(hit('Halter groß'), 'gross'), score(hit('Halter gross'), 'GROẞ')]));
  ok('folding in the keywords too: "gehaeuse" finds the keyword "Gehäuse"', score(hit('Projekt', 'Gehäuse Wetter'), 'gehaeuse') === 1.5 && score(hit('Projekt', 'Gehäuse Wetter'), 'GEHÄUSE') === 1.5);
  ok('the order of the words in the question does not matter', score(hit('Neues Projekt anlegen'), 'projekt neu') === score(hit('Neues Projekt anlegen'), 'neu projekt') && score(hit('Neues Projekt anlegen'), 'neu projekt') === 5);
  ok('the same word twice counts twice (and still needs no second hit)', score(hit('Neue Rolle anlegen'), 'neu neu') === 6);
  const esp = hit('ESP32-Wettergehäuse', 'esp32-wettergehäuse gehäuse'), asa = hit('Sensorhalter v3 (ASA)', 'sensorhalter v3 (asa) druck');
  ok('a word after a hyphen or a bracket in the title is a word of the title: 2', score(esp, 'wettergehäuse') === 2 && score(esp, 'wetter') === 2 && score(asa, 'asa') === 2 && score(hit('Deckel/Boden [PETG]'), 'boden') === 2 && score(hit('Deckel/Boden [PETG]'), 'petg') === 2, J([score(esp, 'wettergehäuse'), score(esp, 'wetter'), score(asa, 'asa'), score(hit('Deckel/Boden [PETG]'), 'boden'), score(hit('Deckel/Boden [PETG]'), 'petg')]));
  ok('typed with its sign it is found as before: "esp32-wetter" begins the title, "(asa)" and "0,4" are words of it', score(esp, 'esp32-wetter') === 3 && score(asa, '(asa)') === 2 && score(hit('Düse 0,4'), '0,4') === 2, J([score(esp, 'esp32-wetter'), score(asa, '(asa)'), score(hit('Düse 0,4'), '0,4')]));
  ok('the second half of a compound stays no title hit, hyphen or not', score(hit('ESP32-Wettergehäuse'), 'gehäuse') === 0 && score(esp, 'gehäuse') === 1.5 && score(hit('Sensorhalter v3 (ASA)'), 'halter') === 0);
  ok('keywords are split the same way: a word after a hyphen begins a keyword (1,5), a word inside one only stands in it (1)', score(hit('Projekt', 'esp32-wettergehäuse'), 'wetter') === 1.5 && score(hit('Projekt', 'esp32-wettergehäuse'), 'gehäuse') === 1, J([score(hit('Projekt', 'esp32-wettergehäuse'), 'wetter'), score(hit('Projekt', 'esp32-wettergehäuse'), 'gehäuse')]));

  // ---- the index of a small workshop ----
  const calls = []; const nav = (h) => calls.push(['nav', h]);
  const proj = (id, name, extra = {}) => ({ id, name, description: '', type: 'Halterung / Befestigung', areas: [], tags: [], stage: 'Druck', progress: 68, versions: [], history: [], ...extra });
  const ev = (i) => ({ id: `h${i}`, title: `Ereignis ${i}`, at: '2026-11-13T11:40:00.000Z', type: 'notiz' });
  const s = {
    projects: [
      proj('p-sensor', 'Sensorhalter Garten', { description: 'Hochbeet', areas: ['Garten & Outdoor'], tags: ['wetterfest'], versions: [{ id: 'v1', label: 'v1', status: 'verworfen', changes: ['Klemmung'] }, { id: 'v2', label: 'v2', status: 'aktuell', changes: [] }], history: Array.from({ length: 25 }, (_, i) => ev(i)) }),
      proj('p/ä 1', 'Zahnrad Mixer', { stage: 'Idee', progress: 5 }),
      proj('p-alt', 'Schlüsselhalter', { archivedAt: '2026-11-01T10:00:00.000Z', stage: 'Abgeschlossen', progress: 100 }),
      proj('p-weg', 'Gelöschtes Projekt', { deletedAt: '2026-11-02T10:00:00.000Z', versions: [{ id: 'vx', label: 'v9', status: 'aktuell', changes: [] }], history: [ev(99)] }),
    ],
    tasks: [
      { id: 't1', title: 'Grat entfernen', kind: 'nacharbeit', done: false, projectId: 'p-sensor' },
      { id: 't2', title: 'ABS nachbestellen', kind: 'einkauf', done: false },
      { id: 't3', title: 'Schon erledigt', kind: 'allgemein', done: true, projectId: 'p-sensor' },
      { id: 't4', title: 'Aufgabe im Gelöschten', kind: 'allgemein', done: false, projectId: 'p-weg' },
      { id: 't5', title: 'Aufgabe im Archivierten', kind: 'allgemein', done: false, projectId: 'p-alt' },
      { id: 't6', title: 'Ausgelassene Aufgabe', kind: 'allgemein', done: false, skipped: true, projectId: 'p-sensor' },
    ],
    prints: [{ id: 'pr1', name: 'Sensorhalter v2 Test', status: 'fertig', result: 'nacharbeit', projectId: 'p-sensor' }, { id: 'pr2', name: 'Clip', status: 'wartend' }],
    spools: [{ id: 's1', label: 'ASA Weiß', material: 'ASA', brand: 'Bambu', colorName: 'Weiß', location: 'Regal A1' }],
    devices: [{ id: 'd1', name: 'Drucker Eins', model: 'P1S', kind: 'drucker', status: 'bereit', location: 'Keller' }, { id: 'd2', name: 'Seitenschneider', model: '', kind: 'werkzeug', status: 'verfügbar', location: 'Lade' }, { id: 'd3', name: 'AMS', model: 'AMS 2', kind: 'ams', status: 'bereit', location: '' }],
    openSheet: (x) => calls.push(['sheet', x]),
  };
  const index = buildIndex(s, nav);
  const of = (group) => index.filter((h) => h.group === group); const by = (id) => index.find((h) => h.id === id);
  const groups = [...new Set(index.map((h) => h.group))];
  ok('groups in their order: worlds, projects, archive, versions, tasks, prints, spools, devices, tools, history, actions', J(groups) === J(['Welten', 'Projekte', 'Archiv', 'Versionen', 'Aufgaben', 'Drucke', 'Rollen', 'Geräte', 'Werkzeuge', 'Historie', 'Aktionen']), J(groups));
  ok('every id is there once', new Set(index.map((h) => h.id)).size === index.length, J(index.map((h) => h.id).filter((x, i, a) => a.indexOf(x) !== i)));
  ok('the six worlds, each as "Gehe zu …" with its line', of('Welten').length === 6 && of('Welten').every((h) => /^Gehe zu /.test(h.title) && h.subtitle) && by('w-material')?.title === 'Gehe zu Material', J(of('Welten').map((h) => h.title)));
  ok('running projects under "Projekte", closed ones under "Archiv", deleted ones nowhere', J(of('Projekte').map((h) => h.id)) === J(['p-sensor', 'p/ä 1']) && J(of('Archiv').map((h) => h.id)) === J(['p-alt']) && !index.some((h) => /Gelöscht/.test(h.title + (h.subtitle ?? ''))), J([of('Projekte').map((h) => h.id), of('Archiv').map((h) => h.id)]));
  ok('a project says its kind, station and progress', by('p-sensor')?.subtitle === 'Halterung / Befestigung · Druck · 68 %', by('p-sensor')?.subtitle);
  ok('versions with the project\'s name; none of a deleted project', J(of('Versionen').map((h) => h.title)) === J(['Sensorhalter Garten · v1', 'Sensorhalter Garten · v2']) && by('v1')?.subtitle === 'verworfen · Klemmung', J(of('Versionen').map((h) => [h.title, h.subtitle])));
  ok('tasks: open ones only, with the project (or the kind) as their line; none of a deleted project', by('t1')?.subtitle === 'Sensorhalter Garten' && by('t2')?.subtitle === 'einkauf' && !by('t3') && !by('t4'), J(of('Aufgaben').map((h) => [h.id, h.subtitle])));
  ok('tasks of an archived project are not in the search (as everywhere else, where they go through currentTasks)', !by('t5'), J(of('Aufgaben').map((h) => h.id)));
  ok('a task that was left out (skipped) is not offered as an open task', !by('t6'), J(of('Aufgaben').map((h) => h.id)));
  ok('prints with their state and the result in words, not the stored key', by('pr1')?.subtitle === 'fertig · Nacharbeit nötig' && by('pr2')?.subtitle === 'wartend', J([by('pr1')?.subtitle, by('pr2')?.subtitle]));
  ok('spools with material, brand and place', by('s1')?.title === 'ASA Weiß' && by('s1')?.subtitle === 'ASA · Bambu · Regal A1', by('s1')?.subtitle);
  ok('devices and tools apart; an empty model leaves no stray dot', J(of('Geräte').map((h) => h.id)) === J(['d1', 'd3']) && J(of('Werkzeuge').map((h) => h.id)) === J(['d2']) && by('d1')?.subtitle === 'P1S · bereit' && by('d2')?.subtitle === 'verfügbar', J([of('Geräte').map((h) => h.subtitle), of('Werkzeuge').map((h) => h.subtitle)]));
  ok('history: the first twenty entries of a project, none of a deleted one; without a detail the date', of('Historie').length === 20 && by('h0')?.subtitle === 'Sensorhalter Garten · 13.11.2026' && !by('h20') && !by('h99'), J([of('Historie').length, by('h0')?.subtitle]));
  ok('eight actions, each with keywords', of('Aktionen').length === 8 && of('Aktionen').every((h) => h.keywords.length > 5), J(of('Aktionen').map((h) => h.id)));
  ok('every entry has a title, keywords and something to do', index.every((h) => h.title && typeof h.keywords === 'string' && h.keywords && typeof h.action === 'function'));

  // ---- what a hit does ----
  const does = (id) => { calls.length = 0; by(id).action(); return J(calls); };
  ok('a world: go there', does('w-wetter') === J([['nav', '#/wetter']]), does('w-wetter'));
  ok('a project: open it; an id with a slash and an umlaut is written safely into the address', does('p-sensor') === J([['nav', '#/projekte/p-sensor']]) && does('p/ä 1') === J([['nav', `#/projekte/${encodeURIComponent('p/ä 1')}`]]), does('p/ä 1'));
  ok('a version and a history entry: their project', does('v2') === J([['nav', '#/projekte/p-sensor']]) && does('h3') === J([['nav', '#/projekte/p-sensor']]));
  ok('a task: its project; one without a project: Heute', does('t1') === J([['nav', '#/projekte/p-sensor']]) && does('t2') === J([['nav', '#/heute']]), does('t2'));
  ok('a print: the Druck world and its sheet', does('pr1') === J([['nav', '#/druck'], ['sheet', { kind: 'druck', printId: 'pr1' }]]), does('pr1'));
  ok('a spool: Material and its sheet', does('s1') === J([['nav', '#/material'], ['sheet', { kind: 'spule', spoolId: 's1' }]]), does('s1'));
  ok('a printer: the Druck world and its sheet; a tool: its form, back to the list of tools, no change of world', does('d1') === J([['nav', '#/druck'], ['sheet', { kind: 'geraet', deviceId: 'd1' }]]) && does('d2') === J([['sheet', { kind: 'geraetForm', deviceId: 'd2', returnTo: 'werkzeuge' }]]), J([does('d1'), does('d2')]));
  ok('the actions open their sheets', does('a-new') === J([['sheet', { kind: 'projektForm' }]]) && does('a-spool') === J([['sheet', { kind: 'spule' }]]) && does('a-printer') === J([['sheet', { kind: 'geraetForm', deviceKind: 'drucker' }]]) && does('a-tool') === J([['sheet', { kind: 'geraetForm', deviceKind: 'werkzeug', returnTo: 'werkzeuge' }]]) && does('a-devices') === J([['sheet', { kind: 'geraete' }]]) && does('a-konto') === J([['sheet', { kind: 'konto' }]]) && does('a-settings') === J([['sheet', { kind: 'einstellungen' }]]) && does('a-about') === J([['sheet', { kind: 'ueber' }]]));

  // ---- ranking, the way the command bar sorts (highest weight first, equal weights in the order of the index) ----
  const such = (q) => index.map((h) => ({ h, sc: score(h, q) })).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc).map((x) => x.h.id);
  ok('"sensor": the project first (its title begins so), then the print of that name, then what merely belongs to it', such('sensor')[0] === 'p-sensor' && such('sensor').indexOf('pr1') < such('sensor').indexOf('t1') && such('sensor').includes('v1') && !such('sensor').includes('p-alt'), J(such('sensor')));
  ok('"neu": the two actions that begin with it come before those that only have it as a keyword', J(such('neu').slice(0, 2)) === J(['a-new', 'a-spool']) && such('neu').includes('a-printer') && such('neu').indexOf('a-printer') > 1, J(such('neu')));
  ok('"neu rolle" leaves one entry', J(such('neu rolle')) === J(['a-spool']), J(such('neu rolle')));
  ok('"wetter": the world comes before the project that only carries the tag "wetterfest"', such('wetter')[0] === 'w-wetter' && such('wetter').includes('p-sensor'), J(such('wetter')));
  ok('"asa": the spool (title) before the print whose name ends with it', such('asa')[0] === 's1', J(such('asa')));
  ok('a keyword finds an entry whose title does not say it: "filament" the spool, "login" the account, "trockner" the devices', such('filament')[0] === 's1' && J(such('login')) === J(['a-konto']) && such('trockner').includes('a-devices'), J([such('filament'), such('login'), such('trockner')]));
  ok('umlauts in the question or not: the same hits in the same order', J(such('schlüssel')) === J(such('schluessel')) && such('schluessel')[0] === 'p-alt' && J(such('weiß')) === J(such('weiss')) && such('weiss')[0] === 's1' && J(such('geräte')) === J(such('geraete')), J([such('schlüssel'), such('schluessel'), such('weiß'), such('weiss')]));
  ok('a question nothing answers: no hit', such('quarzsand').length === 0);
  ok('no question: everything, in the order of the index', J(such('')) === J(index.map((h) => h.id)));
  ok('an empty workshop still has the worlds and the actions', buildIndex({ projects: [], tasks: [], prints: [], spools: [], devices: [], openSheet() {} }, nav).length === 14);

  // ---- foreign data: the result of a print (normalizeState, src/store.ts) ----
  const { normalizeState } = await vite.ssrLoadModule('/src/store.ts');
  const pr = (id, result) => ({ id, name: `Druck ${id}`, kind: 'test', status: 'fertig', estimatedMinutes: 30, gramsPlanned: 10, queueOrder: 0, ...(result === undefined ? {} : { result }) });
  const fremd = normalizeState({ prints: [pr('a', 'erfolg'), pr('b', 'fehldruck'), pr('c', 'nacharbeit'), pr('d', 'constructor'), pr('e', 'Erfolg'), pr('f', 7), pr('g', { toString: 1 }), pr('h', ''), pr('i')] }).prints;
  ok('the three results stay, anything else is no result (a key of every object, another spelling, a number, an object, empty)', J(fremd.map((x) => x.result ?? null)) === J(['erfolg', 'fehldruck', 'nacharbeit', null, null, null, null, null, null]), J(fremd.map((x) => x.result ?? null)));
  ok('a print without a result gets no key "result", a second pass changes nothing', !('result' in JSON.parse(JSON.stringify(fremd[8]))) && J(normalizeState({ prints: JSON.parse(J(fremd)) }).prints) === J(fremd));
  const idx = buildIndex({ projects: [], tasks: [], prints: fremd, spools: [], devices: [], openSheet() {} }, nav);
  ok('the search says the state of such a print, never "function …"', idx.find((h) => h.id === 'd')?.subtitle === 'fertig' && idx.find((h) => h.id === 'a')?.subtitle === 'fertig · Erfolg' && !idx.some((h) => /function|constructor|object/i.test(`${h.subtitle} ${h.keywords}`)), J(idx.filter((h) => h.group === 'Drucke').map((h) => h.subtitle)));
} finally { await vite.close(); }

console.log(bad ? `${bad} failed` : `all passed${known ? ` (${known} known finding${known === 1 ? '' : 's'} noted)` : ''}`); process.exit(bad ? 1 : 0);
