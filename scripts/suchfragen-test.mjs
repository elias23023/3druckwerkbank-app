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
  ok('a task that begins with a day stays a task', ask('5.1. Müll hinausbringen').length === 0, ask('5.1. Müll hinausbringen'));
  { const x = { ...w, prints: [...w.prints, { ...w.prints[0], id: 'alt', name: 'Silvesterstern', status: 'fertig', result: 'erfolg', resultDue: false, projectId: undefined, startedAt: '2025-12-31T18:00:00+01:00', finishedAt: '2025-12-31T20:00:00+01:00' }] };
    F('silvester', /^Silvesterstern \| 31\.12\.25 20:00, Erfolg/, 'druck', x); F('silvesterstern dezember', /^Silvesterstern/, 'druck', x); }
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
  { const p = w.projects.find((x) => !x.archivedAt && !x.deletedAt), auf = buildIndex(s, () => {}, t, undefined, p.id), T = (q) => liste(auf, q).hits.map((h) => h.id);
    ok('the open project brings its menu into the search', T('duplizieren')[0] === 'a-projekt-duplizieren' && T('als vorlage')[0] === 'a-projekt-vorlage' && T('abschließen')[0] === 'a-projekt-abschliessen' && auf.find((h) => h.id === 'a-projekt-duplizieren').subtitle === p.name, [T('duplizieren'), T('als vorlage'), T('abschließen')]);
    ok('without an open project: no such commands', !idx.some((h) => h.id.startsWith('a-projekt-')));
    ok('and they do not push the words of the app away', T('termin')[0] === first('termin')[0] && T('sicherung')[0] === first('sicherung')[0], [T('termin'), T('sicherung')]); }
  ok('two edits: swapped letters count one', fastGleich2('sensorhlater', 'sensorhalter') && !fastGleich2('abcdefgh', 'abcxyzgh'));
  ok('the answers become hits of their own group, on top', fragen(s, () => {}, 'wieviel petg', t)[0]?.group === 'Antwort');
} finally { await vite.close(); }
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
