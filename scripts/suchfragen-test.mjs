// node scripts/suchfragen-test.mjs   questions a person types into the search, against the example workshop: the answer on top
// (src/lib/suchfragen.ts), the words of the app that lead somewhere, and typing mistakes (src/lib/search.ts). No browser.
process.env.TZ = 'Europe/Vienna';
import { createServer } from 'vite';
let bad = 0; const ok = (name, good, info) => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name}${good ? '' : ` | ${JSON.stringify(info)}`}`); };
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
try {
  const { antworten } = await vite.ssrLoadModule('/src/lib/suchfragen.ts');
  const { buildIndex, fragen, liste, fastGleich2 } = await vite.ssrLoadModule('/src/lib/search.ts');
  const { makeSeed, makeEmptySeed } = await vite.ssrLoadModule('/src/seed.ts');
  const now = new Date('2026-11-13T12:40:00+01:00'), w = makeSeed(now), t = now.getTime();
  const ask = (q, x = w) => antworten({ ...x, appointments: x.appointments ?? [] }, q, t);
  const F = (q, r, ziel, x) => { const a = ask(q, x)[0]; ok(`„${q}“`, !!a && r.test(`${a.title} | ${a.subtitle ?? ''}`) && (!ziel || a.ziel.art === ziel), ask(q, x)); };
  F('wann ist der druck fertig', /^Bewässerungsclip.*: fertig 14:20 \| noch 1 h 40, 46 %, /, 'druck');
  F('Wann ist der Druck fertig?', /fertig 14:20/, 'druck');
  // the past: never answered with what runs now
  F('letzter druck', /Erfolg|Fehldruck|Nacharbeit|gedruckt/, 'druck');
  for (const q of ['was habe ich vor drei wochen gedruckt', 'was habe ich gestern gedruckt', 'november', '5.11.', 'oktober', 'letzter druck', 'was habe ich zuletzt gedruckt', 'letzte woche']) ok(`„${q}“ is not answered with the running print`, ask(q).length > 0 && !ask(q).some((a) => /läuft|fertig \d\d:\d\d/.test(a.title)), ask(q));
  F('was habe ich im november gedruckt', /^November: \d Drucke/, 'welt');
  { const leerW = { ...makeEmptySeed(now) }; F('letzter druck', /^Noch ist nichts gedruckt/, 'welt', leerW); F('gestern', /^Gestern: kein Druck, kein Projekt fertig/, 'welt', leerW); }
  { // (ausdauer-6) the search and the year book say the same of a year, with a project in the bin, a print called off and one ignored among them
    const { yearbook } = await vite.ssrLoadModule('/src/lib/jahrbuch.ts'), P = (id, g, x = {}) => ({ id, name: id, kind: 'final', status: 'fertig', result: 'erfolg', booked: true, gramsPlanned: g, gramsUsed: g, estimatedMinutes: 60, queueOrder: 0, startedAt: '2025-05-05T08:00:00.000Z', finishedAt: '2025-05-05T09:00:00.000Z', ...x });
    const x = { ...w, projects: [...w.projects, { ...w.projects[0], id: 'weg', name: 'Weg', deletedAt: '2025-06-01T08:00:00.000Z', archivedAt: undefined }], prints: [P('a', 100), P('b', 50, { status: 'fehlgeschlagen', result: 'fehldruck' }), P('c', 30, { projectId: 'weg' }), P('d', 20, { ignored: true }), P('e', 7, { status: 'abgebrochen', result: undefined })] }, b = yearbook(x, now).find((y) => y.year === 2025);
    ok('the year book: 2 prints, 150 g', b.prints === 2 && b.grams === 150, b); F('verbrauch 2025', /^2025: 150 g verbraucht \| in 2 Drucken, dazu 7 g bei abgebrochenen$/, 'welt', x); F('wieviel filament 2025', /^2025: 150 g verbraucht/, 'welt', x); F('drucke 2025', /^2025: 2 Drucke, 1 abgebrochen/, 'welt', x); }
  ok('a task that begins with a day stays a task', ask('5.1. Müll hinausbringen').length === 0, ask('5.1. Müll hinausbringen'));
  { const x = { ...w, prints: [...w.prints, { ...w.prints[0], id: 'alt', name: 'Silvesterstern', status: 'fertig', result: 'erfolg', resultDue: false, projectId: undefined, startedAt: '2025-12-31T18:00:00+01:00', finishedAt: '2025-12-31T20:00:00+01:00' }] };
    F('silvester', /^Silvesterstern \| 31\.12\.25 20:00, Erfolg/, 'druck', x); F('silvesterstern dezember', /^Silvesterstern/, 'druck', x); }
  { // questions about a print of the past while another one runs (31.12.2026: every one of these was answered with the running print)
    const P = (id, name, at, mehr = {}) => ({ ...w.prints[0], id, name, projectId: undefined, spoolId: 's-pla-weiss', parts: undefined, status: 'fertig', result: 'erfolg', resultDue: false, startedAt: new Date(Date.parse(at) - 36e5).toISOString(), finishedAt: at, gramsPlanned: 10, gramsUsed: 10, booked: true, ...mehr });
    const x = { ...w, prints: [...w.prints, P('o1', 'Krippenfigur Josef', '2025-12-24T15:00:00+01:00'), P('o2', 'Osterhase', '2026-04-02T12:00:00+02:00'), P('o3', 'Kürbislicht', '2026-10-31T12:00:00+01:00'), P('o4', 'Platte groß', '2026-11-12T12:00:00+01:00', { spoolId: 's-tpu' })] };
    F('wann habe ich den Osterhasen gedruckt', /^Osterhase \| /, 'druck', x); F('kürbislicht wann gedruckt', /^Kürbislicht \| /, 'druck', x); F('wann ist die krippenfigur gedruckt worden', /^Krippenfigur Josef/, 'druck', x); F('wann ist die krippenfigur gedruckt', /^Krippenfigur Josef/, 'druck', x);
    for (const q of ['heute gedruckt', 'am freitag gedruckt', 'im Winter gedruckt', 'im dezmber gedruckt', 'was habe ich heuer gedruckt', 'wann habe ich zuletzt pla gedruckt', 'wann habe ich den Eiffelturm gedruckt', 'letzter druck petg', 'letzter fehldruck']) ok(`„${q}“ is not answered with the running print`, ask(q, x).length > 0 && !ask(q, x).some((a) => /^Bewässerungsclip ×12/.test(a.title)), ask(q, x));
    F('wann habe ich den Eiffelturm gedruckt', /^Dazu finde ich keinen Druck/, 'welt', x); ok('pla is a material, not the beginning of „Platte“', !ask('wann habe ich zuletzt pla gedruckt', x).some((a) => /Platte/.test(a.title)), ask('wann habe ich zuletzt pla gedruckt', x));
    F('wie viel pla habe ich im oktober verbraucht', /^Oktober: \d+ g PLA verbraucht/, 'welt', x); F('wann ist sensorhalter druck fertig', /^Sensorhalter .* wartet auf den Start/, 'druck'); F('wird gerade etwas gedruckt', /^Bewässerungsclip ×12: fertig/, 'druck');
    F('bei wieviel grad druckt man petg', /^PETG: Düse 230–260 °C, Bett/, 'rat'); F('wieviele projekte sind fertig', /^\d+ Projekte? fertig/, 'welt'); F('wie viele rollen habe ich', /^\d+ Rollen im Bestand/, 'welt'); }
  // a material that is not there is never answered with the spool that happens to dry
  for (const q of ['nylon trocknen', 'wie lange muss ich nylon trocknen', 'pa-cf trocknen']) F(q, /^Für PA kennt die App keine Trockenzeit/, 'welt'); F('was trocknet gerade', /^ASA Weiß trocknet noch/, 'rolle');
  // how many are finished: the line below tells of this year, and once the year has turned of the one that just ended (fertigWann, src/lib/weltsatz.ts)
  { const frage = (at) => { const a = antworten({ ...w, appointments: [] }, 'wieviele projekte sind fertig', Date.parse(at))[0]; return `${a?.title} | ${a?.subtitle}`; };
    ok('finished projects, in November', frage('2026-11-13T12:40:00+01:00') === '2 Projekte fertig | alle in diesem Jahr', frage('2026-11-13T12:40:00+01:00'));
    ok('finished projects, the last half hour of the year', frage('2026-12-31T23:30:00+01:00') === '2 Projekte fertig | alle in diesem Jahr', frage('2026-12-31T23:30:00+01:00'));
    ok('finished projects, half an hour into the new year: the year before is told', frage('2027-01-01T00:30:00+01:00') === '2 Projekte fertig | alle im letzten Jahr', frage('2027-01-01T00:30:00+01:00'));
    ok('finished projects, a year later: nothing is made up', frage('2028-01-01T00:30:00+01:00') === '2 Projekte fertig | in diesem Jahr noch keins', frage('2028-01-01T00:30:00+01:00')); }
  F('wie lange dauert der druck noch', /noch 1 h 40/, 'druck');
  F('was druckt gerade', /Bewässerungsclip/, 'druck');
  F('bewässerungsclip fertig', /fertig 14:20/, 'druck');
  F('wieviel petg', /^PETG: 2,27 kg frei \| 3 Rollen/, 'rolle');
  F('wie viel PETG habe ich noch', /^PETG: 2,27 kg frei/, 'rolle');
  F('petg schwarz', /^PETG Schwarz: 1,30 kg frei \| 2 Rollen/, 'rolle');
  F('wieviel schwarzes petg', /^PETG Schwarz: 1,30 kg frei/, 'rolle');
  F('wo ist petg schwarz', /Regal A1/, 'rolle');
  F('asa trocknen', /^ASA Weiß trocknet noch 1 h/, 'rolle');
  F('petg trocknen', /^PETG trocknen: 65 °C, \d+ h/, 'rolle');
  F('was muss ich kaufen', /^Einkauf: 2 Einträge/, 'welt');
  F('was geht aus', /^Einkauf/, 'welt');
  F('welches material für draußen', /^Draußen: ASA/, 'rat');
  F('welches filament ist biegsam', /^Biegsam: TPU/, 'rat');
  F('was nehme ich für hitze', /^Wird warm: ASA/, 'rat');
  F('ist pla lebensmittelecht', /mit Vorsicht \| Kein Druck ist von selbst/, 'rat');
  F('pla draußen', /^Nicht PLA: /, 'rat');
  F('wann wird pla weich', /^PLA wird ab etwa 55 °C weich/, 'rat');
  F('ab wieviel grad wird petg weich', /^PETG wird ab etwa \d+ °C weich/, 'rat');
  F('abs lebensmittel', /^ABS und ASA sind dafür nicht gedacht/, 'rat');
  F('asa lebensmittelecht', /^ABS und ASA sind dafür nicht gedacht/, 'rat');
  { const s = w.spools.find((x) => x.material === 'PETG'), x = { ...w, projects: [...w.projects, { ...w.projects[0], id: 'ph', name: 'Halterung PETG Router', prints: [], spools: [] }] };
    ok('a thing with these words in its name is meant, not the question', ask('halterung petg', x).every((a) => a.ziel.art !== 'rat') && ask('halterung petg')[0]?.ziel.art === 'rat' && !!s, [ask('halterung petg', x), ask('halterung petg')]);
    ok('waiting prints are no maintenance', ask('welche drucke warten').every((a) => a.ziel.art !== 'geraet'), ask('welche drucke warten')); F('welchen drucker muss ich warten', /^Nächste Wartung: /, 'geraet'); }
  { // what a project lacks counts for the shopping, as in the field of the Material world
    const spool = { ...w.spools.find((s) => s.material === 'PETG'), id: 'sg', label: 'PETG Grün', colorHex: '#0a0', remainingGrams: 200, reservedGrams: 0 }, x = { ...w, shopping: [], spools: [spool], prints: [], projects: [{ ...w.projects[0], id: 'pg', archivedAt: undefined, deletedAt: undefined, requiredSpools: [{ spoolId: 'sg', grams: 800 }] }] };
    F('was muss ich kaufen', /^Einkauf: 1 Eintrag \| PETG Grün, 600 g fehlen/, 'welt', x);
    F('ist etwas knapp', /^PETG Grün ist besorgt/, 'welt', { ...x, shopping: [{ id: 'k', title: 'PETG Grün nachkaufen', qty: '1', spoolId: 'sg', done: true, doneAt: new Date(t - 3600_000).toISOString() }] }); }
  F('wann ist die nächste wartung', /^Nächste Wartung: /, 'geraet');
  F('was muss ich heute tun', /Aufgaben? (für heute|offen)/, 'welt');
  F('habe ich noch nylon', /^Kein PA im Regal/, 'welt');
  ok('a name or a single word of the app is no question', ['garten', 'sensorhalter', 'einstellungen', 'wetter', 'wartung', 'abs grau halter', 'pe', ''].every((q) => q === 'wartung' || ask(q).length === 0), ['garten', 'sensorhalter', 'einstellungen', 'wetter', 'abs grau halter'].map((q) => [q, ask(q)]));
  { const leer = makeEmptySeed(now); F('wann ist der druck fertig', /^Gerade läuft kein Druck/, 'welt', leer); F('was muss ich kaufen', /^Nichts ist knapp/, 'welt', leer); F('wieviel petg habe ich', /^Kein PETG im Regal/, 'welt', leer); }
  // what the printer reports counts before the estimate
  { const pr = w.prints.find((p) => p.status === 'läuft'), a = antworten({ ...w, appointments: [], meldungen: [{ id: `demo:${pr.printerId}`, live: { at: t, state: 'RUNNING', percent: 80, remainingMin: 25 } }] }, 'wann ist der druck fertig', t)[0]; ok('the end is the one the printer reports', /fertig 13:05/.test(a?.title) && /noch 25 min, 80 %/.test(a?.subtitle), a); }
  // the words of the app, and slips of the finger
  const s = { ...w, weather: undefined, ui: { recent: [] }, openSheet() {}, setSettings() {} }, idx = buildIndex(s, () => {}, t), first = (q) => liste(idx, q).hits.map((h) => h.id);
  for (const [q, id] of [['lüften', 'w-wetter'], ['Taupunkt', 'w-wetter'], ['lackieren', 'w-wetter'], ['kleben', 'w-wetter'], ['geräte', 'a-devices'], ['zweiter schritt', 'a-konto'], ['sicherung', 'a-sicherung'], ['export', 'a-sicherung'], ['termin', 'a-termin'], ['druckerbank', 'w-druck'], ['material wofür', 'a-materialrat'], ['regal', 'w-material'], ['jahrbuch', 'w-archiv'], ['bitte wo sind die einstellungen', 'a-settings']]) ok(`word: „${q}“ → ${id}`, first(q).slice(0, 3).includes(id), first(q));
  for (const [q, id] of [['einstelungen', 'a-settings'], ['bewaserungsklip', w.projects.find((p) => p.name === 'Bewässerungsclip').id], ['sensorhlater', w.projects.find((p) => /Sensorhalter/.test(p.name)).id], ['sicherug', 'a-sicherung'], ['wo ist der sensorhalteer', w.projects.find((p) => /Sensorhalter/.test(p.name)).id]]) ok(`typo: „${q}“`, first(q).slice(0, 3).includes(id), first(q));
  for (const [q, id] of [['passwort ändern', 'a-konto'], ['schrift größer', 'a-settings'], ['kontrast', 'a-settings'], ['sicherung machen', 'a-sicherung'], ['jahrbuch 2026', 'a-jahrbuch-2026']]) ok(`„${q}“ leads there`, first(q)[0] === id, first(q));
  { const sp = w.spools.find((x) => w.devices.some((d) => d.slots?.some((l) => l.spoolId === x.id))), s2 = { ...s, spools: s.spools.map((x) => (x.id === sp.id ? { ...x, location: 'Regal A3' } : x)) }; const h = liste(buildIndex(s2, () => {}, t), 'regal a3').hits; ok('a spool in the AMS is found by its place on the shelf', h.some((x) => x.id === sp.id && /AMS Slot \d, sonst Regal A3/.test(x.subtitle)), h.map((x) => x.subtitle)); }
  { const p = w.projects.find((x) => !x.archivedAt && !x.deletedAt), auf = buildIndex(s, () => {}, t, undefined, p.id), T = (q) => liste(auf, q).hits.map((h) => h.id);
    ok('the open project brings its menu into the search', T('duplizieren')[0] === 'a-projekt-duplizieren' && T('als vorlage')[0] === 'a-projekt-vorlage' && T('abschließen')[0] === 'a-projekt-abschliessen' && auf.find((h) => h.id === 'a-projekt-duplizieren').subtitle === p.name, [T('duplizieren'), T('als vorlage'), T('abschließen')]);
    ok('without an open project: no such commands', !idx.some((h) => h.id.startsWith('a-projekt-')));
    ok('and they do not push the words of the app away', T('termin')[0] === first('termin')[0] && T('sicherung')[0] === first('sicherung')[0], [T('termin'), T('sicherung')]); }
  ok('two edits: swapped letters count one', fastGleich2('sensorhlater', 'sensorhalter') && !fastGleich2('abcdefgh', 'abcxyzgh'));
  ok('the answers become hits of their own group, on top', fragen(s, () => {}, 'wieviel petg', t)[0]?.group === 'Antwort');
} finally { await vite.close(); }
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
