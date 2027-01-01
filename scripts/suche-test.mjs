// node scripts/suche-test.mjs   the search behind Strg+K (src/lib/search.ts): what goes into the index, how a hit is weighed,
// how umlauts are folded and what a hit does, without a browser. The store is the smallest thing buildIndex reads.
// At the end: the result of a print in foreign data (normalizeState, src/store.ts), which the search shows in words.
process.env.TZ = 'Europe/Vienna';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
let bad = 0, known = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
// A weakness the test found and the app still has: printed as NOTE, not counted as a failure. Once mended the line reads OK.
const bekannt = (name, stillThere, info = '') => { if (stillThere) known += 1; console.log(`${stillThere ? 'NOTE' : 'OK  '} ${name} ${stillThere ? '· known finding, still there: ' + info : '(mended)'}`); };
const J = (x) => JSON.stringify(x);

// search.ts imports its neighbours without a file ending: load the graph the way the app's bundler does (no server, no network)
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
try {
  const { aufgabeAus, buildIndex, score, liste, rang, fastGleich, GRUPPEN, ZEILEN } = await vite.ssrLoadModule('/src/lib/search.ts');
  const { jetzt, JETZT_MAX } = await vite.ssrLoadModule('/src/lib/kompass.ts');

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
  const proj = (id, name, extra = {}) => ({ id, name, description: '', type: 'Halterung / Befestigung', areas: [], tags: [], stage: 'Druck', progress: 68, versions: [], history: [], milestones: [], ...extra });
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
    devices: [{ id: 'd1', name: 'Drucker Eins', model: 'P1S', kind: 'drucker', status: 'bereit', location: 'Keller', maintenance: [] }, { id: 'd2', name: 'Seitenschneider', model: '', kind: 'werkzeug', status: 'verfügbar', location: 'Lade', maintenance: [] }, { id: 'd3', name: 'AMS', model: 'AMS 2', kind: 'ams', status: 'bereit', location: '', maintenance: [] }],
    openSheet: (x) => calls.push(['sheet', x]),
  };
  const index = buildIndex(s, nav);
  const of = (group) => index.filter((h) => h.group === group); const by = (id) => index.find((h) => h.id === id);
  const groups = [...new Set(index.map((h) => h.group))];
  ok('the index holds: the compass, worlds, projects, archive, versions, tasks, prints, spools, devices, tools, history, actions', J(groups) === J(['Jetzt', 'Welten', 'Projekte', 'Archiv', 'Versionen', 'Aufgaben', 'Drucke', 'Rollen', 'Geräte', 'Werkzeuge', 'Tagebuch', 'Aktionen']), J(groups));
  ok('every id is there once', new Set(index.map((h) => h.id)).size === index.length, J(index.map((h) => h.id).filter((x, i, a) => a.indexOf(x) !== i)));
  ok('Start and the six worlds, each as "Gehe zu …" with its line and its key (0 to 6)', of('Welten').length === 7 && of('Welten').every((h) => /^Gehe zu /.test(h.title) && h.subtitle) && by('w-material')?.title === 'Gehe zu Material' && of('Welten').map((h) => h.taste).join('') === '0123456' && by('w-start')?.title === 'Gehe zu Start', J(of('Welten').map((h) => [h.title, h.taste])));
  ok('running projects under "Projekte", closed ones under "Archiv", deleted ones nowhere', J(of('Projekte').map((h) => h.id)) === J(['p-sensor', 'p/ä 1']) && J(of('Archiv').map((h) => h.id)) === J(['p-alt']) && !index.some((h) => /Gelöscht/.test(h.title + (h.subtitle ?? ''))), J([of('Projekte').map((h) => h.id), of('Archiv').map((h) => h.id)]));
  ok('a project says its kind, station and progress', by('p-sensor')?.subtitle === 'Halterung / Befestigung · Druck · 68 %', by('p-sensor')?.subtitle);
  ok('versions with the project\'s name; none of a deleted project', J(of('Versionen').map((h) => h.title)) === J(['Sensorhalter Garten · v1', 'Sensorhalter Garten · v2']) && by('v1')?.subtitle === 'verworfen · Klemmung', J(of('Versionen').map((h) => [h.title, h.subtitle])));
  ok('tasks: open ones only, with the project (or the kind) as their line; none of a deleted project', by('t1')?.subtitle === 'Sensorhalter Garten' && by('t2')?.subtitle === 'einkauf' && !by('t3') && !by('t4'), J(of('Aufgaben').map((h) => [h.id, h.subtitle])));
  ok('tasks of an archived project are not in the search (as everywhere else, where they go through currentTasks)', !by('t5'), J(of('Aufgaben').map((h) => h.id)));
  ok('a task that was left out (skipped) is not offered as an open task', !by('t6'), J(of('Aufgaben').map((h) => h.id)));
  ok('prints with their state and the result in words, not the stored key', by('pr1')?.subtitle === 'fertig · Nacharbeit nötig' && by('pr2')?.subtitle === 'wartend', J([by('pr1')?.subtitle, by('pr2')?.subtitle]));
  ok('spools with material, brand and place', by('s1')?.title === 'ASA Weiß' && by('s1')?.subtitle === 'ASA · Bambu · Regal A1', by('s1')?.subtitle);
  ok('devices and tools apart; an empty model leaves no stray dot', J(of('Geräte').map((h) => h.id)) === J(['d1', 'd3']) && J(of('Werkzeuge').map((h) => h.id)) === J(['d2']) && by('d1')?.subtitle === 'P1S · bereit' && by('d2')?.subtitle === 'verfügbar', J([of('Geräte').map((h) => h.subtitle), of('Werkzeuge').map((h) => h.subtitle)]));
  ok('the diary (its group has the name of the tab in the project): the first twenty entries of a project, none of a deleted one; without a detail the date', of('Tagebuch').length === 20 && GRUPPEN.at(-1) === 'Tagebuch' && by('h0')?.subtitle === 'Sensorhalter Garten · 13.11.2026' && !by('h20') && !by('h99'), J([of('Tagebuch').length, by('h0')?.subtitle]));
  ok('the commands, each with keywords: the eight from before and the new ones', ['a-new', 'a-spool', 'a-printer', 'a-tool', 'a-devices', 'a-konto', 'a-settings', 'a-about', 'a-task', 'a-inseln', 'a-archiv', 'a-hinweise', 'a-ort', 'a-bereich', 'a-datenschutz'].every((id) => by(id)?.group === 'Aktionen') && of('Aktionen').every((h) => h.keywords.length > 5), J(of('Aktionen').map((h) => h.id)));
  ok('"Rückgängig" is a command only while the hint offers it; the three tones only with settings', !by('a-undo') && !by('a-ton-hell') && (() => { let undone = 0; const i2 = buildIndex({ ...s, settings: { theme: 'dunkel' }, ui: { toast: { id: 1, text: 'Aufgabe gelöscht', undo: true } }, undo: () => { undone += 1; }, setSettings: (x) => calls.push(['set', x]) }, nav); const u = i2.find((h) => h.id === 'a-undo'); u?.action(); calls.length = 0; i2.find((h) => h.id === 'a-ton-hell')?.action(); return u?.subtitle === 'Aufgabe gelöscht' && undone === 1 && J(calls) === J([['set', { theme: 'hell' }]]) && i2.find((h) => h.id === 'a-ton-dunkel')?.subtitle === 'ist eingestellt'; })());
  ok('every entry has a title and something to do; all but the compass rows have keywords', index.every((h) => h.title && typeof h.keywords === 'string' && (h.keywords || h.group === 'Jetzt') && typeof h.action === 'function'));

  // ---- what a hit does ----
  const does = (id) => { calls.length = 0; by(id).action(); return J(calls); };
  ok('a world: go there', does('w-wetter') === J([['nav', '#/wetter']]), does('w-wetter'));
  ok('a project: open it; an id with a slash and an umlaut is written safely into the address', does('p-sensor') === J([['nav', '#/projekte/p-sensor']]) && does('p/ä 1') === J([['nav', `#/projekte/${encodeURIComponent('p/ä 1')}`]]), does('p/ä 1'));
  ok('a version and a history entry: their project AND the sheet that shows them (BQ10: before only the top of the project)', does('v2') === J([['nav', '#/projekte/p-sensor'], ['sheet', { kind: 'projektDetail', projectId: 'p-sensor', tab: 'versionen' }]]) && does('h3') === J([['nav', '#/projekte/p-sensor'], ['sheet', { kind: 'projektDetail', projectId: 'p-sensor', tab: 'historie' }]]), does('v2'));
  ok('a task: its project and the sheet "Aufgaben"; one without a project: Heute', does('t1') === J([['nav', '#/projekte/p-sensor'], ['sheet', { kind: 'projektDetail', projectId: 'p-sensor', tab: 'aufgaben' }]]) && does('t2') === J([['nav', '#/heute']]), does('t1'));
  ok('a print: the Druck world and its sheet', does('pr1') === J([['nav', '#/druck'], ['sheet', { kind: 'druck', printId: 'pr1' }]]), does('pr1'));
  ok('a spool: Material and its sheet', does('s1') === J([['nav', '#/material'], ['sheet', { kind: 'spule', spoolId: 's1' }]]), does('s1'));
  ok('a printer: the Druck world and its sheet; a tool: its form, back to the list of tools, no change of world', does('d1') === J([['nav', '#/druck'], ['sheet', { kind: 'geraet', deviceId: 'd1' }]]) && does('d2') === J([['sheet', { kind: 'geraetForm', deviceId: 'd2', returnTo: 'werkzeuge' }]]), J([does('d1'), does('d2')]));
  ok('the actions open their sheets', does('a-new') === J([['sheet', { kind: 'projektForm' }]]) && does('a-spool') === J([['sheet', { kind: 'spule' }]]) && does('a-printer') === J([['sheet', { kind: 'geraetForm', deviceKind: 'drucker' }]]) && does('a-tool') === J([['sheet', { kind: 'geraetForm', deviceKind: 'werkzeug', returnTo: 'werkzeuge' }]]) && does('a-devices') === J([['sheet', { kind: 'geraete' }]]) && does('a-konto') === J([['sheet', { kind: 'konto' }]]) && does('a-settings') === J([['sheet', { kind: 'einstellungen' }]]) && does('a-about') === J([['sheet', { kind: 'ueber' }]]));
  ok('the new commands: Start, all islands, the whole archive, the place, the workshop, hints, privacy, a new task', does('w-start') === J([['nav', '#/start']]) && does('a-inseln') === J([['nav', '#/projekte'], ['sheet', { kind: 'inseln' }]]) && does('a-archiv') === J([['nav', '#/archiv'], ['sheet', { kind: 'inseln', archiv: true }]]) && does('a-ort') === J([['sheet', { kind: 'ort' }]]) && does('a-bereich') === J([['sheet', { kind: 'bereich' }]]) && does('a-hinweise') === J([['sheet', { kind: 'hinweise' }]]) && does('a-datenschutz') === J([['sheet', { kind: 'datenschutz' }]]) && does('a-task') === J([['nav', '#/heute']]) && by('a-task').fokus === 'input[aria-label="Neue Aufgabe"]', J([does('a-inseln'), does('a-task')]));

  // ---- ranking, the way the command bar sorts (highest weight first, equal weights in the order of the index) ----
  const such = (q) => index.map((h) => ({ h, sc: score(h, q) })).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc).map((x) => x.h.id);
  ok('"sensor": the project first (its title begins so), then the print of that name, then what merely belongs to it', such('sensor')[0] === 'p-sensor' && such('sensor').indexOf('pr1') < such('sensor').indexOf('t1') && such('sensor').includes('v1') && !such('sensor').includes('p-alt'), J(such('sensor')));
  ok('"neu": the three actions that begin with it come before those that only have it as a keyword', J(such('neu').slice(0, 3)) === J(['a-new', 'a-task', 'a-spool']) && such('neu').includes('a-printer') && such('neu').indexOf('a-printer') > 2, J(such('neu')));
  ok('"neu rolle" leaves one entry', J(such('neu rolle')) === J(['a-spool']), J(such('neu rolle')));
  ok('"wetter": the world comes before the project that only carries the tag "wetterfest"', such('wetter')[0] === 'w-wetter' && such('wetter').includes('p-sensor'), J(such('wetter')));
  ok('"asa": the spool (title) before the print whose name ends with it', such('asa')[0] === 's1', J(such('asa')));
  ok('a keyword finds an entry whose title does not say it: "filament" the spool, "login" the account, "trockner" the devices', such('filament').includes('s1') && J(such('login')) === J(['a-konto']) && such('trockner').includes('a-devices'), J([such('filament'), such('login'), such('trockner')]));
  ok('one word for one thing: the account command is called „Konto & Abgleich“, and the old word still finds it', by('a-konto')?.title === 'Konto & Abgleich' && such('abgleich').includes('a-konto') && such('synchronisation').includes('a-konto'), J([by('a-konto')?.title, such('abgleich'), such('synchronisation')]));
  // (the plan's button was renamed from „Historie“ to „Verlauf“: the word that stands on the button must find its world, the old one still does)
  { const worte = [...readFileSync(new URL('../src/ui/Druckplan.tsx', import.meta.url), 'utf8').split('\n').find((z) => z.includes('export const Planwahl')).matchAll(/\bl: '([^']+)'/g)].map((m) => m[1].toLowerCase());
    ok('the words on the two buttons of the print plan find the world 3D-Druck: „verlauf“ like „historie“ before', worte.length === 2 && worte.includes('verlauf') && [...worte, 'historie'].every((q) => such(q).includes('w-druck')), J([worte, such('verlauf'), such('historie')])); }
  ok('umlauts in the question or not: the same hits in the same order', J(such('schlüssel')) === J(such('schluessel')) && such('schluessel')[0] === 'p-alt' && J(such('weiß')) === J(such('weiss')) && such('weiss')[0] === 's1' && J(such('geräte')) === J(such('geraete')), J([such('schlüssel'), such('schluessel'), such('weiß'), such('weiss')]));
  ok('a question nothing answers: no hit', such('quarzsand').length === 0);
  ok('no question: everything, in the order of the index', J(such('')) === J(index.map((h) => h.id)));
  const leerIdx = buildIndex({ projects: [], tasks: [], prints: [], spools: [], devices: [], openSheet() {} }, nav);
  ok('an empty workshop still has the worlds and the commands, and the compass names the first steps', leerIdx.filter((h) => h.group === 'Welten').length === 7 && leerIdx.filter((h) => h.group === 'Aktionen').length === 21 && J(leerIdx.filter((h) => h.group === 'Jetzt').map((h) => h.title)) === J(['Ersten Drucker anlegen', 'Erste Rolle anlegen', 'Erstes Projekt anlegen']) && !leerIdx.some((h) => h.id === 'a-archiv'), J(leerIdx.map((h) => h.id)));

  // ---- (Runde 3) the list as the search shows it: fixed groups, kinds weighed, typos, endings ----
  const zeigt = (q, idx = index, recent = []) => liste(idx, q, recent);
  const ids = (q, idx = index) => zeigt(q, idx).hits.map((h) => h.id);
  const inOrder = (gs) => gs.every((g, i) => i === 0 || GRUPPEN.indexOf(g) > GRUPPEN.indexOf(gs[i - 1]));
  ok('the groups of a list always stand in the one fixed order, whatever is typed', ['s', 'se', 'sen', 'sensor', 'v', 'v2', 'druck', 'a', 'asa', 'wetter'].every((q) => inOrder(zeigt(q).groups)), J(['sensor', 'v2', 'druck'].map((q) => zeigt(q).groups)));
  ok('BQ5 a version is found by the status it HAS, not by every status (the fixed words "beste aktuell final" are gone)', !ids('final').some((id) => /^v\d$/.test(id)) && !ids('beste').some((id) => /^v\d$/.test(id)) && ids('aktuell').includes('v2') && !ids('aktuell').includes('v1') && ids('verworfen').includes('v1') && !ids('verworfen').includes('v2'), J([ids('final'), ids('beste'), ids('aktuell'), ids('verworfen')]));
  ok('BQ5 "v2": the version and the print stand before the lines of the history', (() => { const l = ids('v2'); const h = l.findIndex((id) => /^h\d/.test(id)); return l.includes('v2') && l.includes('pr1') && (h < 0 || (l.indexOf('v2') < h && l.indexOf('pr1') < h)); })(), J(ids('v2')));
  ok('a kind counts: a world 1.3, a project 1.2, a version 0.9, a line of the history 0.6 times its fit', rang(by('w-wetter'), 'wetter') === 2 * 1.3 && rang(by('p-sensor'), 'sensor') === 3 * 1.2 && Math.abs(rang(by('v2'), 'sensor') - 3 * 0.9) < 1e-9 && Math.abs(rang(by('h0'), 'ereignis') - 3 * 0.6) < 1e-9);
  ok('a running or waiting print counts like a thing (1.2), a finished one less (0.7)', by('pr2').gewicht === 1.2 && by('pr1').gewicht === 0.7);
  ok('a word only in the description of a project is a weak hit (0.6): the thing that carries it in its name stands alone', score(by('p-sensor'), 'hochbeet') === 0.6 && score(hit('Projekt', 'x', ), 'hochbeet') === 0);
  ok('one edit apart: a letter missing, too many, another one, two swapped; two edits are too many', fastGleich('wettr', 'wetter') && fastGleich('wetterr', 'wetter') && fastGleich('wetzer', 'wetter') && fastGleich('wetetr', 'wetter') && !fastGleich('wtr', 'wetter') && !fastGleich('watzer', 'wetter'));
  ok('BQ6 a typo finds the world: "wettr", "weter"; "gehe zu start" and "start" find Start', ids('wettr')[0] === 'w-wetter' && ids('weter')[0] === 'w-wetter' && ids('gehe zu start')[0] === 'w-start' && ids('start')[0] === 'w-start', J([ids('wettr'), ids('weter'), ids('start')]));
  ok('a typo is forgiven only when nothing fits as typed: "asa" does not also find what is one letter away', score(hit('Asb Halter'), 'asa') === 0 && score(hit('Garten'), 'grat', true) > 0 && score(hit('Garten'), 'grat') === 0 && !ids('sensor').some((id) => score(by(id) ?? index.find((h) => h.id === id), 'sensor') === 0));
  ok('short words are never guessed (under four letters)', score(hit('Wetter'), 'wtt', true) === 0);
  ok('BQ6 "aufgaben" finds what "aufgabe" finds; an ending is not a licence ("beste" is not "Bestand")', ids('aufgaben').includes('t1') && ids('aufgaben').includes('a-task') && score(hit('Lager', 'rollen bestand lagerorte'), 'beste') === 0 && score(hit('Aufgabe'), 'aufgaben') === 2 * 0.9, J(ids('aufgaben')));
  ok('"×12" in a name is found as "x12"', score(hit('Clip ×12'), 'x12') === 2);
  ok('BQ6 commands by their everyday words: standort, backup, sicherung, dunkel, hinweise, meine werkstatt, datenschutz', ids('standort')[0] === 'a-ort' && ids('backup')[0] === 'a-sicherung' && ids('sicherung')[0] === 'a-sicherung' && ids('hinweise')[0] === 'a-hinweise' && ids('meine werkstatt')[0] === 'a-bereich' && ids('datenschutz')[0] === 'a-datenschutz', J([ids('standort'), ids('backup'), ids('meine werkstatt')]));
  ok(`a list shows at most ${ZEILEN} rows and says how many more fit`, (() => { const big = Array.from({ length: 40 }, (_, i) => ({ group: 'Aufgaben', id: `x${i}`, title: `Probe ${i}`, keywords: 'probe', action() {} })); const l = liste(big, 'probe'); return l.hits.length === ZEILEN && l.mehr === 40 - ZEILEN; })());
  // spools put away as used up
  const mitLeer = buildIndex({ ...s, spools: [...s.spools, { id: 's2', label: 'ASA Grau', material: 'ASA', brand: 'Bambu', colorName: 'Grau', location: 'Regal A2', emptiedAt: '2026-12-01T10:00:00.000Z' }] }, nav);
  const leerRolle = mitLeer.find((h) => h.id === 's2');
  ok('a spool put away as used up says so in its title and its line, and no longer names a place', leerRolle?.title === 'ASA Grau (aufgebraucht)' && leerRolle.subtitle === 'ASA · Bambu · aufgebraucht' && !/regal/i.test(leerRolle.keywords), J(leerRolle));
  ok('… is found when asked for ("aufgebraucht", its name) and stands behind the spools on the shelf', liste(mitLeer, 'aufgebraucht').hits[0]?.id === 's2' && (() => { const l = liste(mitLeer, 'asa').hits.map((h) => h.id); return l.indexOf('s1') >= 0 && l.indexOf('s1') < l.indexOf('s2'); })(), J(liste(mitLeer, 'asa').hits.map((h) => h.id)));
  ok('… and the compass never says "fast leer" or anything else about it', !mitLeer.some((h) => h.group === 'Jetzt' && /ASA Grau/.test(h.title)));

  // ---- the compass: the empty search answers "what now?" ----
  const T = Date.parse('2026-11-13T11:40:00.000Z');
  const werk = { projects: [proj('a', 'Halter'), proj('b', 'Clip'), proj('c', 'Dose'), proj('z', 'Alt', { archivedAt: '2026-11-01T10:00:00.000Z' })],
    tasks: [{ id: 'ta', title: 'Grat entfernen', kind: 'nacharbeit', done: false, projectId: 'a', order: 0 }, { id: 'tx', title: 'Bett reinigen', kind: 'wartung', done: false, due: '2026-11-12T08:00:00.000Z' }],
    prints: [{ id: 'd1', name: 'Clip ×12', status: 'läuft', resultDue: true, projectId: 'b', printerId: 'x', queueOrder: 0 }, { id: 'd2', name: 'Dose Test', status: 'wartend', projectId: 'c', printerId: 'y', queueOrder: 0 }, { id: 'd0', name: 'Halter v1', status: 'fertig', result: 'erfolg', projectId: 'a', printerId: 'x', queueOrder: 0 }],
    devices: [{ id: 'x', name: 'X1C', kind: 'drucker', maintenance: [{ id: 'm', title: 'Düse reinigen', done: false, due: '2026-11-01T08:00:00.000Z' }] }],
    spools: [{ id: 'r', label: 'ABS Grau', material: 'ABS', location: 'Regal', remainingGrams: 60, reservedGrams: 0 }, { id: 'r2', label: 'PLA', material: 'PLA', remainingGrams: 900, reservedGrams: 0 }] };
  const jz = jetzt(werk, T);
  ok(`the compass: at most ${JETZT_MAX} rows, the booking first, then the steps of the projects`, jz.length === JETZT_MAX && jz[0].title === 'Ergebnis buchen: Clip ×12' && J(jz[0].ziel) === J({ art: 'druck', printId: 'd1' }) && jz[1].title === 'Start eintragen: Dose' && J(jz[1].ziel) === J({ art: 'druck', printId: 'd2' }) && jz[2].title === 'Grat entfernen: Halter' && J(jz[2].ziel) === J({ art: 'projekt', projectId: 'a', tab: 'aufgaben' }) && jz[3].title === 'Überfällig: Bett reinigen', J(jz.map((x) => [x.title, x.ziel])));
  ok('the compass: nothing about an archived project; with less to do, overdue care and a spool that runs out show', (() => { const j2 = jetzt({ ...werk, prints: [], tasks: [], projects: [proj('z', 'Alt', { archivedAt: '2026-11-01T10:00:00.000Z' }), proj('f', 'Fertig', { stage: 'Abgeschlossen' })] }, T).map((x) => x.title); return !j2.some((t) => /Alt/.test(t)) && j2.includes('Wartung überfällig: X1C') && j2.includes('Rolle fast leer: ABS Grau'); })(), J(jetzt({ ...werk, prints: [], tasks: [] }, T).map((x) => x.title)));
  ok('the compass of a workshop where nothing waits is empty (no made-up work)', jetzt({ projects: [proj('f', 'Fertig', { archivedAt: '2026-11-01T10:00:00.000Z' }), proj('l', 'Läuft')], tasks: [], prints: [{ id: 'q', name: 'Teil', status: 'läuft', projectId: 'l', printerId: 'x', queueOrder: 0 }], devices: [{ id: 'x', name: 'X1C', kind: 'drucker', maintenance: [] }], spools: [{ id: 'r2', label: 'PLA', material: 'PLA', remainingGrams: 900, reservedGrams: 0 }] }, T).length === 0);
  const zu = jetzt({ ...werk, prints: [werk.prints[1]], tasks: [], sperre: (pr) => (pr.id === 'd2' ? 'Rolle ABS Grau reicht nicht' : undefined) }, T).find((x) => x.id === 'j-schritt-c');
  ok('the compass: a start that is locked is not offered as "Start eintragen"; it names the reason and leads to the print\'s form', zu?.title === 'Rolle wechseln: Dose' && zu.subtitle === 'Rolle ABS Grau reicht nicht' && J(zu.ziel) === J({ art: 'aendern', projectId: 'c', printId: 'd2' }), J(zu));
  const kIdx = buildIndex({ ...werk, openSheet: (x) => calls.push(['sheet', x]) }, nav, T);
  { const auf = (q) => { calls.length = 0; const t = liste(kIdx, q).hits.find((h) => h.id === 'a-druckdatei'); t?.action(); return J(calls); }, soll = J([['sheet', { kind: 'neuerDruck', ausDatei: true }]]);
    ok('"Druckdatei", "gcode", "3mf", ".gcode.3mf" and "slicer" lead to the form with the place for the file', ['Druckdatei', 'gcode', '3mf', '.gcode.3mf', 'slicer'].every((q) => auf(q) === soll), J(['Druckdatei', 'gcode', '3mf', '.gcode.3mf', 'slicer'].map(auf))); }
  const leerListe = liste(kIdx, '', ['r', 'a', 'w-wetter', 'a-new', 'ta', 'd2', 'b', 'gibtsnicht']);
  ok('the empty search: "Jetzt", then ONE group "Zuletzt" with at most five rows, then the worlds (BQ12: before, ten groups of one row)', J(leerListe.groups) === J(['Jetzt', 'Zuletzt', 'Welten']) && leerListe.hits.filter((h) => h.group === 'Zuletzt').length === 5 && J(leerListe.hits.filter((h) => h.group === 'Zuletzt').map((h) => h.id)) === J(['r', 'a', 'a-new', 'ta', 'd2']) && leerListe.hits.filter((h) => h.group === 'Welten').length === 7, J(leerListe.hits.map((h) => [h.group, h.id])));
  ok('a row of "Zuletzt" says what it is (its old group) in its line', leerListe.hits.find((h) => h.id === 'r')?.subtitle.startsWith('Rollen · ') && leerListe.hits.find((h) => h.id === 'a-new')?.subtitle === 'Aktionen');
  ok('without anything used yet: "Jetzt" and the worlds', J(liste(kIdx, '').groups) === J(['Jetzt', 'Welten']));
  ok('with a question a step of the compass is a command ("buchen" finds "Ergebnis buchen: …"), a row that only points stays out', (() => { const l = liste(kIdx, 'buchen').hits; const u = liste(kIdx, 'ueberfaellig').hits; return l[0]?.id === 'j-buchen-d1' && l[0].group === 'Aktionen' && !u.some((h) => h.id.startsWith('j-')); })(), J(liste(kIdx, 'buchen').hits.map((h) => [h.group, h.id])));
  calls.length = 0; kIdx.find((h) => h.id === 'j-buchen-d1').action(); kIdx.find((h) => h.id === 'j-schritt-a').action();
  ok('a compass row leads to its step: the print\'s sheet, the project with its tasks', J(calls) === J([['nav', '#/druck'], ['sheet', { kind: 'druck', printId: 'd1' }], ['nav', '#/projekte/a'], ['sheet', { kind: 'projektDetail', projectId: 'a', tab: 'aufgaben' }]]), J(calls));

  // „über“ is only the beginning of the keyword „übersicht“ of Start, but the first word of „Über die App“: Enter takes that
  ok('a command that begins with the words typed is not pushed down by a world whose keyword merely begins so', liste(kIdx, 'über').hits[0]?.id === 'a-about' && liste(kIdx, 'übersicht').hits[0]?.id === 'w-start' && liste(kIdx, 'archiv').hits[0]?.id === 'w-archiv', J([liste(kIdx, 'über').hits.map((h) => h.id), liste(kIdx, 'archiv').hits.map((h) => h.id)]));
  { const ph = buildIndex({ ...werk, openSheet: (x) => calls.push(['sheet', x]) }, nav, T, undefined, undefined, true); calls.length = 0; ph.find((h) => h.id === 'w-mehr')?.action();
    ok('the phone has the page „Mehr“, the desktop has not', liste(ph, 'mehr').hits[0]?.id === 'w-mehr' && J(calls) === J([['nav', '#/mehr']]) && !kIdx.some((h) => h.id === 'w-mehr'), J(liste(ph, 'mehr').hits.map((h) => h.id))); }
  { const voll = buildIndex({ ...werk, prints: [...werk.prints, { id: 'pr-aussen', name: 'Fremd', status: 'fertig', result: 'erfolg', finishedAt: '2026-03-01T10:00:00.000Z', imported: true }], openSheet: (x) => calls.push(['sheet', x]) }, nav, T), tut = (id) => { calls.length = 0; voll.find((h) => h.id === id)?.action(); return J(calls); };
    ok('the inbox and the figures of the year open their sheet', liste(voll, 'eingang').hits.some((h) => h.id === 'a-eingang') && tut('a-eingang') === J([['nav', '#/druck'], ['sheet', { kind: 'eingang' }]]) && liste(voll, 'statistik').hits.some((h) => h.id === 'a-statistik') && tut('a-statistik') === J([['nav', '#/archiv'], ['sheet', { kind: 'jahrbuch', seite: 'statistik' }]]), J([tut('a-eingang'), tut('a-statistik')])); }
  { const voll = buildIndex({ ...werk, devices: [...(werk.devices ?? []), { id: 'ams-1', name: 'AMS', kind: 'ams', model: '', status: 'bereit', location: '', slots: [{ index: 1 }], maintenance: [] }], prints: [...werk.prints, { id: 'pr-gut', name: 'Halter', status: 'fertig', result: 'erfolg', finishedAt: '2026-03-01T10:00:00.000Z', booked: true }], openSheet: (x) => calls.push(['sheet', x]) }, nav, T);
    const erst = (q) => liste(voll, q).hits[0]?.id, tut = (id) => { calls.length = 0; voll.find((h) => h.id === id)?.action(); return J(calls); };
    ok('what one types for the three things that had no command: invite somebody, correct a booked print, put a spool into the AMS', ['person einladen', 'jemanden einladen', 'mitglied hinzufügen'].every((q) => erst(q) === 'a-einladen') && ['druck korrigieren', 'rückgängig', 'falsch gebucht'].every((q) => erst(q) === 'a-korrigieren') && ['rolle einlegen', 'rolle ins ams'].every((q) => erst(q) === 'a-einlegen'), J(['person einladen', 'jemanden einladen', 'mitglied hinzufügen', 'druck korrigieren', 'rückgängig', 'falsch gebucht', 'rolle einlegen', 'rolle ins ams'].map((q) => [q, erst(q)])));
    const k = voll.find((h) => h.id === 'a-korrigieren');
    ok('„verlauf“, the name of the button that the command presses, finds „Druck korrigieren“ (like „historie“)', ['verlauf', 'historie'].every((q) => liste(voll, q).hits.some((h) => h.id === 'a-korrigieren')), J(liste(voll, 'verlauf').hits.map((h) => h.id)));
    ok('they open the place itself: the form for the address, the history of the plan (pressed), the slots', tut('a-einladen') === J([['sheet', { kind: 'werkstatt' }]]) && /Einladung/.test(voll.find((h) => h.id === 'a-einladen').fokus) && tut('a-korrigieren') === J([['nav', '#/druck']]) && k.druecken === true && tut('a-einlegen') === J([['nav', '#/druck'], ['sheet', { kind: 'geraet', deviceId: 'ams-1', reiter: 'stand' }]]), tut('a-einlegen'));
    ok('nothing printed yet, no AMS: neither of the two', !kIdx.some((h) => h.id === 'a-einlegen') && !buildIndex({ ...werk, prints: [] }, nav, T).some((h) => h.id === 'a-korrigieren')); }
  ok('"tour" leads to the sheet that starts it', liste(kIdx, 'tour').hits[0]?.id === 'a-about', J(liste(kIdx, 'tour').hits.map((h) => h.id)));
  ok('a panel is found by its name: the world that has it', [['druckplan', 'w-druck'], ['eingang', 'w-druck'], ['solar', 'w-wetter'], ['jahrbuch', 'w-archiv'], ['einkaufsliste', 'w-material'], ['papierkorb', 'a-settings']].every(([q, id]) => liste(kIdx, q).hits[0]?.id === id), J(['druckplan', 'eingang', 'solar', 'jahrbuch', 'einkaufsliste', 'papierkorb'].map((q) => liste(kIdx, q).hits[0]?.id)));
  ok('what was typed as a task: the words "neue Aufgabe" are not part of it', aufgabeAus('Neue Aufgabe: Düse wechseln ') === 'Düse wechseln' && aufgabeAus('aufgabe Bett reinigen') === 'Bett reinigen' && aufgabeAus('Aufgabe') === 'Aufgabe' && aufgabeAus('Aufgabenliste drucken') === 'Aufgabenliste drucken');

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
