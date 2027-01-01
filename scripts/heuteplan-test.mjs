// node scripts/heuteplan-test.mjs   what Heute says about the day (src/lib/heuteplan.ts), without a browser: the order of the
// tasks, what was ticked today, the dates of the projects, the list of what comes up, the next event and the sentence of the day.
// Set the workshop time zone before the module builds its date formatters, including on UTC runners.
process.env.TZ = 'Europe/Vienna';
const { tagesAufgaben, heuteErledigt, projektTermine, ansteht, tagessatz, alsNaechstes, kindWort, abstand, tagAbstand, istTrocknung, verschiebbar, aufMorgen, hake, hakenHinweis, wartungHinweis, spaetWort } = await import('../src/lib/heuteplan.ts');
const { wartungsTermine } = await import('../src/lib/tagwerk.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const J = (x) => JSON.stringify(x);
const at = (h, m = 0, tag = 20) => new Date(2026, 10, tag, h, m, 0, 0);          // 20 Nov 2026, local
const iso = (d) => d.toISOString();
const NOW = at(12, 40);
const task = (id, extra = {}) => ({ id, title: id, done: false, kind: 'allgemein', order: 0, createdAt: iso(at(8)), ...extra });
const projekt = (id, extra = {}) => ({ id, name: id, stage: 'Druck', ...extra });
const tag = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString();           // what the project form stores for a day
const druck = (id, extra = {}) => ({ id, printerId: 'd1', name: id, kind: 'final', status: 'läuft', estimatedMinutes: 120, startedAt: iso(at(12)), gramsPlanned: 50, queueOrder: 0, ...extra });
const geraet = (id, maintenance = []) => ({ id, name: id.toUpperCase(), model: '', kind: 'drucker', status: 'bereit', location: '', hoursTotal: 0, maintenance });

// ---- the order of the day ----
const liste = [
  task('ohne-2', { order: 5 }), task('spaeter', { due: iso(at(9, 0, 22)), order: 1 }), task('heute-spaet', { due: iso(at(16, 10)), order: 2 }),
  task('ueber', { due: iso(at(10, 40)), order: 9 }), task('ohne-1', { order: 3 }), task('heute-frueh', { due: iso(at(13, 40)), order: 8 }),
  task('morgen', { due: iso(at(9, 0, 21)), order: 0 }), task('fertig', { done: true, due: iso(at(9)) }), task('weg', { skipped: true, due: iso(at(9)) }),
];
let a = tagesAufgaben(liste, NOW);
ok('overdue first, then today by the hour, then without a date in the hand-made order, then later', J(a.zeilen.map((z) => z.t.id)) === J(['ueber', 'heute-frueh', 'heute-spaet', 'ohne-1', 'ohne-2', 'morgen', 'spaeter']), J(a.zeilen.map((z) => z.t.id)));
ok('the counter: 3 for today (one of them overdue), 7 open; done and skipped do not count', a.heute === 3 && a.ueber === 1 && a.offen === 7, J([a.heute, a.ueber, a.offen]));
ok('the hour of a row: "seit 2 h", "13:40", "morgen 09:00", "22.11."', J(a.zeilen.filter((z) => z.wann).map((z) => z.wann)) === J(['seit 2 h', '13:40', '16:10', 'morgen 09:00', '22.11.']), J(a.zeilen.map((z) => z.wann)));
ok('two overdue: the older one first', J(tagesAufgaben([task('a', { due: iso(at(11)) }), task('b', { due: iso(at(9)) })], NOW).zeilen.map((z) => z.t.id)) === J(['b', 'a']));
ok('no task: an empty list and zeros', J(tagesAufgaben([], NOW)) === J({ zeilen: [], offen: 0, ueber: 0, heute: 0 }), J(tagesAufgaben([], NOW)));
ok('a date that cannot be read counts as none', tagesAufgaben([task('x', { due: 'morgen' })], NOW).zeilen[0].lage === 'ohne');
ok('the kind as a word: "Einkauf", unknown keys are "Aufgabe"', kindWort('einkauf') === 'Einkauf' && kindWort('constructor') === 'Aufgabe' && kindWort(undefined) === 'Aufgabe');
ok('abstand: minutes, hours, days, both directions', abstand(NOW.getTime() + 20 * 60_000, NOW.getTime()) === 'in 20 min' && abstand(NOW.getTime() - 3 * 3600_000, NOW.getTime()) === 'seit 3 h' && abstand(NOW.getTime() - 3 * 86400_000, NOW.getTime()) === 'seit 3 Tagen' && abstand(NOW.getTime(), NOW.getTime()) === 'jetzt');

// ---- ticked today ----
let e = heuteErledigt([task('a', { done: true, doneAt: iso(at(9)) }), task('b', { done: true, doneAt: iso(at(11)) }), task('gestern', { done: true, doneAt: iso(at(23, 0, 19)) }), task('alt', { done: true }), task('offen', { doneAt: iso(at(9)) })], NOW);
ok('ticked today, the latest first; yesterday, ticks without a time and open tasks are left out', J(e.map((t) => t.id)) === J(['b', 'a']), J(e.map((t) => t.id)));

// ---- the dates of the projects ----
let p = projektTermine([projekt('Regal', { plannedEnd: tag(2026, 11, 22) })], NOW);
ok('an end date in two days: "in 2 Tagen", "Regal: Endtermin"', p.length === 1 && p[0].wann === 'in 2 Tagen' && p[0].text === 'Regal: Endtermin' && !p[0].late, J(p));
ok('the day is the one that was entered, also late in the evening (UTC midnight is 01:00 here)', projektTermine([projekt('x', { plannedEnd: tag(2026, 11, 20) })], at(23, 30))[0].wann === 'heute');
p = projektTermine([projekt('x', { plannedEnd: tag(2026, 11, 17) })], NOW);
ok('an end date that has passed stays and is late: "seit 3 Tagen"', p.length === 1 && p[0].late && p[0].wann === 'seit 3 Tagen', J(p));
ok('archived, deleted, closed projects and templates have no dates', projektTermine([projekt('a', { plannedEnd: tag(2026, 11, 22), archivedAt: iso(NOW) }), projekt('b', { plannedEnd: tag(2026, 11, 22), deletedAt: iso(NOW) }), projekt('c', { plannedEnd: tag(2026, 11, 22), isTemplate: true }), projekt('d', { plannedEnd: tag(2026, 11, 22), stage: 'Abgeschlossen' })], NOW).length === 0);
ok('an end date beyond two weeks waits', projektTermine([projekt('x', { plannedEnd: tag(2026, 12, 20) })], NOW).length === 0);
p = projektTermine([projekt('idee', { stage: 'Idee', plannedStart: tag(2026, 11, 21) }), projekt('laeuft', { plannedStart: tag(2026, 11, 21) }), projekt('alt', { stage: 'Idee', plannedStart: tag(2026, 11, 10) })], NOW);
ok('a planned start counts only for an idea and only from today on', p.length === 1 && p[0].art === 'start' && p[0].wann === 'morgen' && p[0].text === 'idee: geplanter Start', J(p));
ok('tagAbstand: gestern', tagAbstand(at(0, 0, 19).getTime(), NOW) === 'seit gestern');

// ---- what comes up ----
const w = { appointments: [{ id: 'a1', title: 'Call', at: iso(at(15, 10)), kind: 'termin' }, { id: 'a2', title: 'Morgen', at: iso(at(15, 10, 21)), kind: 'termin' }, { id: 'a0', title: 'vorbei', at: iso(at(9)), kind: 'termin' }],
  projects: [projekt('Regal', { plannedEnd: tag(2026, 11, 22) })],
  wartung: wartungsTermine([geraet('p1s', [{ id: 'm1', title: 'Druckbett reinigen', due: iso(at(10, 40)), done: false }, { id: 'm2', title: 'fern', due: iso(at(9, 0, 30)), done: false }])], NOW, 72) };
let k = ansteht(w, NOW);
ok('one list: the overdue maintenance first, then by time; what is over or far away is left out', J(k.map((x) => x.key)) === J(['w:m1', 'a:a1', 'a:a2', 'p:Regal:ende']), J(k.map((x) => x.key)));
ok('tomorrow keeps its hour: "Morgen 15:10"', k[2].wann === 'Morgen 15:10', k[2].wann);
ok('the row of a project date leads to its project, the maintenance row to its device', k[3].projectId === 'Regal' && k[0].deviceId === 'p1s' && k[0].wartungId === 'm1' && k[0].late);
ok('the empty workshop: nothing comes up', ansteht({ appointments: [], projects: [], wartung: [] }, NOW).length === 0);

// ---- the sentence of the day ----
ok('something is overdue: how much, not the row that stands right below', tagessatz({ tasks: liste, prints: [] }, NOW) === 'Eine Aufgabe ist überfällig, zwei sind heute noch dran.', tagessatz({ tasks: liste, prints: [] }, NOW));
ok('two for today: how many, and when the last one is', tagessatz({ tasks: [task('a', { due: iso(at(13, 40)) }), task('b', { due: iso(at(16, 10)) })], prints: [] }, NOW) === 'Zwei Aufgaben für heute, die letzte um 16:10.');
ok('the running print speaks before the tasks, a result to book before the running print', tagessatz({ tasks: liste, prints: [] }, NOW, { druck: 'X.' }) === 'X.' && tagessatz({ tasks: liste, prints: [druck('Clip', { resultDue: true })] }, NOW, { druck: 'X.' }).startsWith('„Clip“'));
ok('the greeting never repeats the first row of the list', [liste, [task('Rolle holen', { due: iso(at(13, 40)) })], [task('Bits sortieren')]].every((t) => !tagessatz({ tasks: t, prints: [] }, NOW).includes(tagesAufgaben(t, NOW).zeilen[0].t.title)));
ok('then the one task of today', tagessatz({ tasks: [task('Rolle holen', { due: iso(at(13, 40)) })], prints: [] }, NOW) === 'Heute steht nur eine Aufgabe an, bis 13:40.', tagessatz({ tasks: [task('Rolle holen', { due: iso(at(13, 40)) })], prints: [] }, NOW));
ok('a print whose time is up comes before the tasks', tagessatz({ tasks: liste, prints: [druck('Clip', { resultDue: true })] }, NOW).startsWith('„Clip“ ist fertig gedruckt'));
ok('but not while its printer still works on it', tagessatz({ tasks: [], prints: [druck('Clip', { resultDue: true })] }, NOW, { amWerk: new Set(['Clip']) }) === 'Heute ist ein guter Tag, etwas zu erschaffen.' && tagessatz({ tasks: [], prints: [druck('Clip', { resultDue: true })] }, NOW, { amWerk: new Set(['andere']) }).startsWith('„Clip“ ist fertig'));
ok('a task without a date by day', tagessatz({ tasks: [task('Bits sortieren')], prints: [] }, NOW) === 'Für heute ist nichts fällig. Such dir etwas aus.');
ok('in the evening the Tagwerk speaks when nothing is due any more', tagessatz({ tasks: [task('Bits sortieren')], prints: [] }, at(19), { abend: 'Ein Druck fertig.' }) === 'Ein Druck fertig.');
ok('but not while something is overdue', tagessatz({ tasks: liste, prints: [] }, at(19), { abend: 'Ein Druck fertig.' }).includes('überfällig'));
ok('everything ticked today', tagessatz({ tasks: [task('a', { done: true, doneAt: iso(at(9)) })], prints: [] }, NOW) === 'Alles erledigt für heute.');
ok('the empty workshop by day and at night: no praise of the day at 21:30', tagessatz({ tasks: [], prints: [] }, NOW) === 'Heute ist ein guter Tag, etwas zu erschaffen.' && tagessatz({ tasks: [], prints: [] }, at(21, 30)) === 'Die Werkstatt ruht. Morgen geht es weiter.' && tagessatz({ tasks: [], prints: [] }, at(8)) === 'Ein guter Morgen, um etwas anzufangen.');

// ---- "Als Nächstes" on the phone ----
let s = alsNaechstes({ prints: [], appointments: [], wartung: wartungsTermine([geraet('x1c', [{ id: 'm', title: 'Schmieren', due: iso(at(9, 0, 25)), done: false }])], NOW, 7 * 24), tasks: [task('Aufgabe A', { due: iso(at(9, 0, 22)) }), task('ohne')], projects: [projekt('Regal', { plannedEnd: tag(2026, 11, 22) })] }, NOW);
ok('day 8 of a young workshop: a task in two days, the end date and maintenance in five days all show', J(s.map((x) => x.art)) === J(['projekt', 'aufgabe', 'wartung']) && s[0].text === 'Regal: Endtermin' && s[0].t === '22.11.', J(s));
s = alsNaechstes({ prints: [druck('clip', { resultDue: true })], appointments: [], wartung: [], tasks: [task('alt', { due: iso(at(9)) })], projects: [] }, NOW);
ok('what waits now stands first with "Jetzt"', s.length === 2 && s.every((x) => x.t === 'Jetzt') && s.some((x) => x.text === 'Ergebnis buchen: clip') && s.some((x) => x.text === 'Überfällig · alt'), J(s));
ok('nothing at all: an empty list', alsNaechstes({ prints: [], appointments: [], wartung: [], tasks: [], projects: [] }, NOW).length === 0);

// ---- Runde 3, the fixes: what the task actions of the store do (src/store.ts hands its lists to these) ----
const rolle = (id, extra = {}) => ({ id, label: 'ASA Weiß', material: 'ASA', remainingGrams: 760, reservedGrams: 0, initialGrams: 1000, ...extra });
const trocknung = task('holen', { kind: 'trocknung', spoolId: 's1', createdAt: iso(at(5, 40)), due: iso(at(13, 40)) });
const frei = task('frei', { due: iso(at(13, 40)) });
// "Auf morgen"
ok('a drying that names its spool is not a task to move; a drying without a spool and every other task are', istTrocknung(trocknung) && !verschiebbar(trocknung) && verschiebbar(frei) && verschiebbar(task('x', { kind: 'trocknung' })));
let liste2 = [trocknung, frei];
let m = aufMorgen(liste2, 'holen', NOW);
ok('"Auf morgen" on a drying: THE SAME list comes back (the end of the drying stays, the store sets nothing, no hint)', m === liste2 && m[0].due === iso(at(13, 40)), J(m[0]));
ok('"Auf morgen" on a drying that is already over leaves it as it is too', (() => { const l = [{ ...trocknung, due: iso(at(9)) }]; return aufMorgen(l, 'holen', NOW) === l; })());
m = aufMorgen(liste2, 'frei', NOW);
ok('"Auf morgen" on a plain task: tomorrow 9:00, a new list, the others untouched', m !== liste2 && m[1].due === iso(at(9, 0, 21)) && m[0] === trocknung && liste2[1].due === iso(at(13, 40)), J(m[1]));
ok('"Auf morgen" on a task that is not there: the same list', aufMorgen(liste2, 'fehlt', NOW) === liste2);
// the tick of a drying and its way back
const T1 = iso(at(12, 40)), FRUEHER = iso(at(9, 0, 3));
let w2 = { tasks: [trocknung, frei], spools: [rolle('s1', { lastDriedAt: FRUEHER }), rolle('s2')] };
let h = hake(w2, 'holen', T1);
ok('ticking a drying: done with ONE stamp on the task and on the spool, the earlier date kept on the task', h.tasks[0].done && h.tasks[0].doneAt === T1 && h.spools?.[0].lastDriedAt === T1 && h.tasks[0].driedBefore === FRUEHER && h.spools[1] === w2.spools[1], J([h.tasks[0], h.spools?.[0]]));
let z = hake({ tasks: h.tasks, spools: h.spools }, 'holen', iso(at(12, 50)));
ok('unticking it: open again, the spool says its earlier date again, the note is gone from the task', !z.tasks[0].done && z.tasks[0].doneAt === undefined && z.tasks[0].driedBefore === undefined && z.spools?.[0].lastDriedAt === FRUEHER, J([z.tasks[0], z.spools?.[0]]));
w2 = { tasks: [trocknung], spools: [rolle('s1')] };
h = hake(w2, 'holen', T1); z = hake({ tasks: h.tasks, spools: h.spools }, 'holen', iso(at(12, 50)));
ok('a spool that was never dried is "never dried" again after the tick is taken back', h.tasks[0].driedBefore === '' && h.spools[0].lastDriedAt === T1 && z.spools?.[0].lastDriedAt === undefined && !('lastDriedAt' in JSON.parse(J(z.spools[0]))), J([h.tasks[0], z.spools?.[0]]));
const SPAETER = iso(at(12, 45));
z = hake({ tasks: h.tasks, spools: h.spools.map((x) => ({ ...x, lastDriedAt: SPAETER })) }, 'holen', iso(at(12, 50)));
ok('a drying entered by hand after the tick ("Trocknung erfasst") is not overwritten by unticking', !z.tasks[0].done && z.spools === undefined, J(z.spools));
z = hake({ tasks: [{ ...trocknung, done: true, doneAt: T1 }], spools: [rolle('s1', { lastDriedAt: T1 })] }, 'holen', iso(at(12, 50)));
ok('a tick from before this rule (no note on the task) leaves the spool alone', !z.tasks[0].done && z.spools === undefined);
h = hake({ tasks: [frei], spools: [rolle('s1')] }, 'frei', T1);
ok('a plain task: ticked with its time, no spool touched, no note; unticked: open again', h.tasks[0].done && h.tasks[0].doneAt === T1 && h.spools === undefined && !('driedBefore' in h.tasks[0]) && !hake({ tasks: h.tasks, spools: [] }, 'frei', T1).tasks[0].done);
h = hake({ tasks: [{ ...frei, skipped: true }], spools: [] }, 'frei', T1);
ok('ticking a skipped task ends the skip', h.tasks[0].done && h.tasks[0].skipped === false);
ok('a drying whose spool is gone is ticked like a plain task', (() => { const r = hake({ tasks: [trocknung], spools: [] }, 'holen', T1); return r.tasks[0].done && r.spools === undefined && !('driedBefore' in r.tasks[0]); })());
ok('no such task: the same list', (() => { const l = [frei]; return hake({ tasks: l, spools: [] }, 'fehlt', T1).tasks === l; })());
// the words of the hints
ok('the hint after ticking a drying names the spool', hakenHinweis(trocknung, [rolle('s1')]) === 'ASA Weiß ist getrocknet', hakenHinweis(trocknung, [rolle('s1')]));
ok('every other task, and a drying whose spool is gone, by its title', hakenHinweis({ ...frei, title: 'Werkbank aufräumen' }, [rolle('s1')]) === '„Werkbank aufräumen“ erledigt' && hakenHinweis({ ...trocknung, title: 'Holen' }, []) === '„Holen“ erledigt' && hakenHinweis({ ...frei, title: ' ' }, []) === 'Aufgabe erledigt' && hakenHinweis(undefined, []) === 'Aufgabe erledigt');
ok('the hint after a maintenance point names the point', wartungHinweis('Druckbett reinigen') === '„Druckbett reinigen“ erledigt' && wartungHinweis('  ') === 'Wartung abgehakt' && wartungHinweis() === 'Wartung abgehakt');
// words of the surface
k = ansteht({ appointments: [], projects: [projekt('Regal', { plannedEnd: tag(2026, 11, 17) }), projekt('Box', { plannedEnd: tag(2026, 11, 19) })], wartung: [] }, NOW);
ok('a late project date: "überfällig seit 3 Tagen" (the noun keeps its capital), "überfällig seit gestern"', J(k.map((x) => spaetWort(x.wann))) === J(['überfällig seit 3 Tagen', 'überfällig seit gestern']), J(k.map((x) => spaetWort(x.wann))));

// ---- the places that must use these rules (read as text: the store and the world need a browser to run) ----
const { readFileSync } = await import('node:fs');
const lies = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const store = lies('src/store.ts'), welt = lies('src/worlds/Heute.tsx'), karte = lies('src/ui/Tageskarte.tsx'), css = lies('src/styles/runde/heute.css'), band = lies('src/ui/Tagesband.tsx');
ok('store: toggleTask runs over hake(), postponeTask over aufMorgen() and sets nothing when the list is the same', /toggleTask: \(tid\) => set\(\(s\) => hake\(s, tid, nowIso\(\)\)\)/.test(store) && /postponeTask: .*aufMorgen\(s\.tasks, tid, new Date\(\)\); return tasks === s\.tasks \? \{\} : \{ tasks \}/.test(store));
ok('store: the hints of the ticks come from hakenHinweis() and wartungHinweis()', /undoable\(hakenHinweis\(t, get\(\)\.spools\)/.test(store) && /undoable\(wartungHinweis\(m\.title\)/.test(store));
ok('Heute: no "Auf morgen" button on a drying', /z\.lage === 'spaeter' \|\| !verschiebbar\(t\) \? null : <button[^>]*heute-zeile__morgen/.test(welt));
ok('Heute: "Druck neu planen" hands the failed print to the form (vorlage)', /s\.art === 'planen'\) openSheet\(\{ kind: 'neuerDruck', projectId: p\.id, vorlage: s\.printId \}\)/.test(welt));
ok('Heute: the line for a new task is only cleared when a task was made (a reader keeps the words)', /const vor = useStore\.getState\(\)\.tasks;[^;]*addTask\([^;]*; if \(useStore\.getState\(\)\.tasks !== vor\) \{ setText\(''\)/.test(lies('src/ui/AufgabeNeu.tsx')));
ok('band of the day: a late date goes through spaetWort(), nothing lowers the whole text', band.includes('spaetWort(k.wann)') && !/wann\.toLowerCase\(\)/.test(band + welt));
ok('band of the day: the weather only from a forecast that reaches now, never the stored "current"', band.includes('laufendeStunde(d.hourly, t)') && band.includes('hasPlace(s.location)') && !/\.current\.(temp|code)/.test(band));
ok('Heute and the card of the day: the weather of now comes from jetztWerte(), never from the stored "current"', welt.includes('jetztWerte(weather?.data, jetzt)') && /jetztWerte\((weather\?\.)?data, now\)/.test(karte) && !/weather\.data\.current/.test(welt) && !/weather\.data\.current/.test(karte));
const nackt = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/var\(--[\w-]+,\s*(?:#[0-9a-f]{3,8}|rgba?\([^)]*\))\s*\)/gi, 'var()').match(/#[0-9a-f]{3,8}\b|rgba?\(/gi);
ok('heute.css: no bare colour literal (colours live in the look; a literal only as the fallback of a var())', !nackt, J(nackt));
ok('heute.css: the prints field is bounded and scrolls, so the weather below it stays', /\.panel\.heute-drucke \{ flex: 0 0 auto; max-height: 62%; \}/.test(css) && /\.panel\.heute-drucke > \.panel__body \{[^}]*overflow-y: auto/.test(css));

console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
