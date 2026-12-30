#!/usr/bin/env node
// A believable workshop after years of use, to see how the app behaves with a lot of data.
//   node scripts/daten-gross.mjs [--jahre 1|3|6] [--fotos <n>] [--jetzt <iso>] [--aus <datei.json>] [--speicher]
//     --jahre     years of a busy hobbyist (3 years: about 150 projects, 1200 prints, 120 spools with 25 active, 900 tasks, 60 reports)
//     --fotos     embedded photos as the app stores them without an account (640 px JPEG, needs sharp); default 0
//     --speicher  writes what the browser's storage holds ({ state, version }) instead of a backup file (Einstellungen > Daten importieren)
// The same numbers every time (own random numbers with a fixed seed). As a module: grosseWerkstatt({ jahre, jetzt, fotos: [dataUrl, …] }).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const TAG = 86_400_000, STUNDE = 3_600_000;
const FRAME = { ratio: 'quer', offsetX: 0, offsetY: 0, zoom: 1, style: 'holz' };
const ARTEN = [
  ['Reparatur / Ersatzteil', 'art-reparatur', 'Haushalt', ['Zahnrad', 'Griff', 'Scharnier', 'Deckel', 'Dichtring', 'Riegel'], ['Kaffeemühle', 'Staubsauger', 'Rollladen', 'Geschirrspüler', 'Fensterladen', 'Akkuschrauber']],
  ['Halterung / Befestigung', 'art-halterung', 'Werkstatt', ['Halter', 'Wandhaken', 'Clip', 'Klemme', 'Konsole', 'Abstandhalter'], ['Bewässerung', 'Router', 'Besen', 'Gartenschlauch', 'Kopfhörer', 'Messschieber']],
  ['Organizer / Aufbewahrung', 'art-organizer', 'Werkstatt', ['Einsatz', 'Box', 'Raster', 'Schublade', 'Tablett', 'Magazin'], ['Schrauben', 'Bits', 'Batterien', 'Bohrer', 'Kabel', 'Gewürze']],
  ['Gehäuse / Elektronik', 'art-gehaeuse', 'Elektronik & Smart Home', ['Gehäuse', 'Deckel', 'Rahmen', 'Sockel'], ['ESP32', 'Feuchtesensor', 'Zigbee-Stick', 'Netzteil', 'Wetterstation', 'Klingel']],
  ['Deko / Geschenk', 'projekt-deko', 'Deko & Persönliches', ['Vase', 'Laterne', 'Schild', 'Stern', 'Figur'], ['Oma', 'Terrasse', 'Weihnachten', 'Haustür', 'Geburtstag', 'Balkon']],
  ['Modell / Miniatur', 'projekt-modell', 'Hobby & Freizeit', ['Haus', 'Lok', 'Brücke', 'Turm'], ['Anlage H0', 'Spielbrett', 'Vitrine', 'Kinderzimmer']],
  ['Mechanisches Bauteil', 'projekt-technik', 'Technik & Maschinen', ['Riemenscheibe', 'Kupplung', 'Führung', 'Adapter'], ['Fräse', 'Absaugung', 'Bandsäge', 'Teleskop', 'Fahrrad']],
];
const FARBEN = [['Schwarz', '#1b1b1f'], ['Weiß', '#efeee8'], ['Grau', '#8a8f96'], ['Indigo', '#2f4a8a'], ['Bronze', '#9a6a3c'], ['Waldgrün', '#2f7a4a'], ['Rot', '#b3262b'], ['Orange', '#e07a2a'], ['Gelb', '#f0c419'], ['Himmelblau', '#5fa8d3']];
const STOFFE = [['PLA', 'Bambu', 24.9], ['PLA', 'Bambu', 24.9], ['PLA', 'Sunlu', 15.9], ['PETG', 'Prusament', 29.9], ['PETG', 'Sunlu', 19.9], ['ASA', 'Polymaker', 31.9], ['TPU', 'Sunlu', 22.5], ['ABS', 'Polymaker', 27.9]];
const SCHRITTE = ['Maße nehmen', 'Konstruktion', 'Testdruck', 'Passung prüfen', 'Finaldruck', 'Montage'];
const AENDERUNG = ['Wandstärke auf 2,4 mm', 'Fase an der Aufnahme', 'Loch 0,3 mm größer', 'Kabelkanal unten', 'Rippe zur Versteifung', 'Clip mit mehr Federweg', 'Logo entfernt', 'Radius außen 3 mm'];
const LEHREN = ['0,3 mm Spiel reicht bei PETG.', 'Mit Rand drucken, sonst heben die Ecken ab.', 'ASA nur mit geschlossenem Gehäuse.', 'Stützen baumartig, geht leichter weg.', 'Vor TPU immer trocknen.', '25 % Füllung genügt.', 'Erste Schicht mit 50 mm/s.', 'Gewindeeinsätze bei 230 °C einschmelzen.'];
const AUFGABEN = ['Schrauben M3 × 12 besorgen', 'Teil entgraten', 'Maße am Original nachmessen', 'Düse reinigen', 'Foto für das Archiv', 'Stützen entfernen', 'Testen im Alltag', 'Kabel kürzen', 'Zweites Teil drucken', 'Oberfläche schleifen'];
const PFLEGE = [['Druckbett reinigen', 14], ['Z-Spindeln schmieren', 90], ['Düse prüfen', 45], ['Riemen spannen', 120], ['Aktivkohlefilter tauschen', 180], ['Lüfter entstauben', 60]];

/** A state normalizeState (src/store.ts) takes as it is. */
export function grosseWerkstatt({ jahre = 3, jetzt = new Date(), fotos = [] } = {}) {
  let s = 20261230 + jahre; const zufall = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const von = (a, b) => a + zufall() * (b - a), ganz = (a, b) => Math.floor(von(a, b + 1)), aus = (l) => l[Math.floor(zufall() * l.length)];
  let zaehler = 0; const id = (p) => `${p}-${(0x100000 + zaehler++).toString(36)}${Math.floor(zufall() * 2176782336).toString(36).padStart(6, '0')}`;   // as long as the ids the app makes
  const ende = +jetzt, anfang = ende - jahre * 365 * TAG; const iso = (t) => new Date(Math.min(t, ende - 60_000)).toISOString(); const tagIso = (t) => new Date(t).toISOString();

  // spools: 40 a year, the last 25 in the shelf, the rest used up and put away
  const nSp = 40 * jahre, aktiv = 25;
  const spools = Array.from({ length: nSp }, (_, i) => {
    const [material, brand, price] = aus(STOFFE), [farbe, hex] = aus(FARBEN); const auf = anfang + (i / nSp) * jahre * 365 * TAG; const weg = i < nSp - aktiv;
    return { id: id('s'), label: `${material} ${farbe} #${i + 1}`, material, brand, colorName: farbe, colorHex: hex, initialGrams: material === 'TPU' ? 500 : 1000, remainingGrams: weg ? ganz(0, 12) : ganz(60, 1000), reservedGrams: 0, price, location: weg ? '' : `Regal ${aus('ABCD'.split(''))}${ganz(1, 4)}`, openedAt: iso(auf), ...(zufall() < 0.4 ? { lastDriedAt: iso(auf + von(1, 90) * TAG) } : {}), profile: `${material} 0.2 mm`, ...(zufall() < 0.25 ? { notes: `${new Date(auf + 20 * TAG).toLocaleDateString('de-AT')}: 35 g gebucht – Test` } : {}), ...(weg ? { emptiedAt: iso(auf + von(60, 200) * TAG) } : {}) };
  });
  const regal = spools.slice(-aktiv); const rolleAm = (t) => spools[Math.min(nSp - 1, Math.max(0, Math.floor(((t - anfang) / (ende - anfang)) * nSp) - ganz(0, 12)))];

  const pflege = (n) => Array.from({ length: n }, (_, i) => { const [title, everyDays] = PFLEGE[i % PFLEGE.length]; const t = anfang + (i / n) * (ende - anfang); return { id: id('m'), title, due: iso(t), done: true, doneAt: iso(t + von(0, 3) * TAG), everyDays, ...(zufall() < 0.6 ? { note: aus(['Isopropanol, Mikrofasertuch', 'Super Lube, Pinsel', 'Inbus 2 mm', 'Druckluft']) } : {}) }; })
    .concat(PFLEGE.slice(0, 4).map(([title, everyDays], i) => ({ id: id('m'), title, due: tagIso(ende + (3 + i * 9) * TAG), done: false, everyDays })));
  const drucker = [['X1C', 'Bambu Lab X1 Carbon'], ['P1S', 'Bambu Lab P1S']].map(([name, model]) => ({ id: id('d'), name, model, kind: 'drucker', status: 'bereit', location: 'Werkbank', nozzle: '0,4 mm', hoursTotal: 0, wattage: 120, maintenance: pflege(Math.round(13.3 * jahre)) }));
  const devices = [...drucker,
    { id: id('d'), name: 'AMS', model: 'Bambu AMS', kind: 'ams', status: 'bereit', location: 'auf X1C', hoursTotal: 0, parentId: drucker[0].id, maintenance: [], slots: [0, 1, 2, 3].map((i) => ({ index: i + 1, spoolId: regal[i].id })) },
    { id: id('d'), name: 'Trockner', model: 'Sunlu S2', kind: 'trockner', status: 'bereit', location: 'Regal C', hoursTotal: 90 * jahre, maintenance: [] },
    ...['Seitenschneider', 'Bohrer 3 mm', 'Schraubendreher-Set', 'Nadelfeilen', 'Messschieber', 'Entgrater', 'Lötkolben', 'Heißluftföhn'].map((name) => ({ id: id('d'), name, model: '', kind: 'werkzeug', status: 'verfügbar', location: 'Werkbank', hoursTotal: 0, maintenance: [] }))];
  const werkzeug = devices.filter((d) => d.kind === 'werkzeug').map((d) => d.id);

  // projects: 50 a year; the last ones still open, 20 a year closed with a report, the rest lies as ideas or paused, a few in the bin
  const nPr = 50 * jahre, offen = 14, berichte = Math.round(nPr * 0.4); const projects = [], tasks = [], prints = [], reports = [];
  for (let i = 0; i < nPr; i++) {
    const [type, libraryId, area, dinge, wofuer] = aus(ARTEN); const t0 = anfang + (i / nPr) * (ende - anfang) * 0.985; const neu = i >= nPr - offen; const zu = !neu && i % 5 < 2 && reports.length < berichte; const alt = !neu && !zu;
    const pid = id('p'); const name = `${aus(dinge)} ${aus(wofuer)}${zufall() < 0.3 ? ` v${ganz(2, 4)}` : ''}`; const dauer = von(5, 45) * TAG; const h = [{ id: id('h'), at: iso(t0), type: 'angelegt', title: 'Projekt angelegt' }];
    const nDr = zu ? ganz(6, 15) : alt ? ganz(2, 11) : ganz(3, 10); const stufe = zu ? 6 : ganz(1, 5);
    const versions = Array.from({ length: ganz(1, zu ? 4 : 3) }, (_, k, n = 0) => ({ id: id('v'), label: `v${k + 1}`, status: 'verworfen', createdAt: iso(t0 + ((k + 0.3) / 4) * dauer), changes: [aus(AENDERUNG), ...(k ? [aus(AENDERUNG)] : [])], dims: `${ganz(20, 220)} × ${ganz(20, 180)} × ${ganz(5, 90)} mm`, material: 'PETG Schwarz', settings: '0,2 mm, 25 % Infill, 4 Wände' }));
    versions[versions.length - 1].status = zu ? 'final' : 'aktuell';
    for (const v of versions) h.unshift({ id: id('h'), at: v.createdAt, type: 'version', title: `Version ${v.label} angelegt`, detail: v.changes.join(', ') });
    const bedarf = new Map(); let gramm = 0, stunden = 0, daneben = 0, kosten = 0;
    for (let k = 0; k < nDr; k++) {
      const start = Math.min(t0 + ((k + 0.5) / nDr) * dauer, ende - 12 * STUNDE), min = ganz(35, 620), g = ganz(8, 190), sp = rolleAm(start), d = aus(drucker), schlecht = zufall() < 0.11; const v = versions[Math.min(versions.length - 1, Math.floor((k / nDr) * versions.length))]; const titel = `${name.toLowerCase().replace(/[^a-zäöüß0-9]+/g, '_')}_${v.label}_teil${k + 1}`;
      prints.push({ id: id('pr'), projectId: pid, versionId: v.id, printerId: d.id, spoolId: sp.id, name: titel, kind: k < nDr - 2 ? 'test' : 'final', status: 'fertig', result: schlecht ? 'fehldruck' : zufall() < 0.06 ? 'nacharbeit' : 'erfolg', estimatedMinutes: min, startedAt: iso(start), finishedAt: iso(start + min * 60_000), gramsPlanned: g, gramsUsed: g, booked: true, queueOrder: 0, resultDue: true });
      h.unshift({ id: id('h'), at: iso(start - STUNDE), type: 'druck', title: `${k < nDr - 2 ? 'Testdruck' : 'Finaldruck'} geplant: ${titel}` }, { id: id('h'), at: iso(start + min * 60_000), type: schlecht ? 'fehler' : 'druck', title: `Druck ${schlecht ? 'Fehldruck' : 'erfolgreich'}: ${titel}`, detail: `${g} g verbraucht` });
      gramm += g; stunden += min / 60; kosten += (g / 1000) * sp.price; if (schlecht) daneben++; d.hoursTotal += min / 60; if (neu) bedarf.set(regal[(i + k) % aktiv].id, ganz(20, 90));
    }
    const milestones = SCHRITTE.map((title, order) => ({ id: id('ms'), title, done: order < stufe, order }));
    for (const m of milestones.filter((x) => x.done)) h.unshift({ id: id('h'), at: iso(t0 + ((m.order + 1) / 7) * dauer), type: 'meilenstein', title: `Meilenstein erreicht: ${m.title}` });
    const fehler = prints.filter((x) => x.projectId === pid && x.result === 'fehldruck').map((x) => x.name);
    for (let k = 0; k < 6; k++) { const at = t0 + (k / 6) * dauer, fertig = !neu || k < 3; const kind = aus(['allgemein', 'allgemein', 'nacharbeit', 'einkauf']); const fehl = fehler[k]; /* booking a failed print writes this task (src/store.ts) */ tasks.push({ id: id('t'), projectId: pid, title: fehl ? `Ursache prüfen: ${fehl}` : aus(AUFGABEN), done: fertig, kind: fehl ? 'nacharbeit' : kind, order: tasks.length, createdAt: iso(at), ...(fertig ? { doneAt: iso(at + 2 * TAG) } : { due: tagIso(ende + ganz(-2, 20) * TAG) }) }); }
    const lessons = zu ? [aus(LEHREN), aus(LEHREN)] : zufall() < 0.4 ? [aus(LEHREN)] : [];
    if (zu) { h.unshift({ id: id('h'), at: iso(t0 + dauer), type: 'abgeschlossen', title: 'Projekt abgeschlossen', detail: 'Hält und passt.' }); reports.unshift({ id: id('r'), projectId: pid, completedAt: iso(t0 + dauer), result: aus(['Hält und passt.', 'Im Einsatz seit dem ersten Tag.', 'Schöner als das Original.', 'Funktioniert, beim nächsten Mal in ASA.']), versionsUsed: [versions[versions.length - 1].label], printsTotal: nDr, printsFailed: daneben, gramsUsed: gramm, hours: Math.round(stunden * 10) / 10, costEur: Math.round((kosten + stunden * 0.12 * 0.22) * 100) / 100, lessons }); }
    h.sort((a, b) => b.at.localeCompare(a.at));
    const files = [{ id: id('f'), name: `${name.replace(/ /g, '_')}.3mf`, kind: '3mf', createdAt: iso(t0 + dauer / 2), size: ganz(200, 4000) * 1000 }, { id: id('f'), name: `${name.replace(/ /g, '_')}.stl`, kind: 'stl', createdAt: iso(t0 + dauer / 3), size: ganz(100, 2500) * 1000 }];
    projects.unshift({ id: pid, name, description: `${name}: ${aus(['damit es wieder hält', 'nach eigenen Maßen', 'als Ersatz für das gebrochene Teil', 'platzsparend an der Wand'])}. ${aus(['Wetterfest auslegen.', 'Ohne Stützen druckbar.', 'Mit M3-Gewindeeinsätzen.', 'In einem Stück.'])}`, type, areas: [area], tags: [aus(wofuer), aus(['PETG', 'PLA', 'Außen', 'Serie'])], priority: ganz(1, 3), difficulty: ganz(1, 5), stage: zu ? 'Abgeschlossen' : aus(['Idee', 'Konstruktion', 'Planung', 'Vorbereitung', 'Druck', 'Nacharbeit']), progress: zu ? 100 : Math.round((stufe / 6) * 100), favorite: zufall() < 0.1, createdAt: iso(t0), updatedAt: iso(t0 + dauer), ...(zu ? { archivedAt: iso(t0 + dauer), beforeArchive: { stage: 'Qualität', progress: 100 } } : alt && i % 25 === 24 ? { deletedAt: iso(t0 + dauer) } : {}), island: { kind: 'bibliothek', libraryId, frame: FRAME }, milestones, versions, files, notes: zufall() < 0.5 ? `${aus(LEHREN)} ${aus(AENDERUNG)}.` : '', experiences: lessons, history: h, requiredSpools: [...bedarf].slice(0, 2).map(([spoolId, grams]) => ({ spoolId, grams })), plannedHours: ganz(2, 20), toolIds: [aus(werkzeug), aus(werkzeug)] });
  }
  for (const d of drucker) d.hoursTotal = Math.round(d.hoursTotal * 10) / 10;
  fotos.forEach((dataUrl, i) => { const p = projects[(i * 7) % projects.length]; p.files.unshift({ id: id('f'), name: `Foto ${i + 1}.jpg`, kind: 'foto', createdAt: p.updatedAt, dataUrl, size: Math.round(dataUrl.length * 0.75) }); });
  // something runs and waits today, or the worlds would show their quiet face
  const heute = projects.slice(0, 5);
  heute.forEach((p, i) => { const sp = regal[i]; const lauft = i === 0; prints.push({ id: id('pr'), projectId: p.id, printerId: drucker[i % 2].id, spoolId: sp.id, name: `${p.name} Teil ${i + 1}`, kind: 'final', status: lauft ? 'läuft' : 'wartend', estimatedMinutes: 300, ...(lauft ? { startedAt: iso(ende - 2 * STUNDE) } : {}), gramsPlanned: 60, queueOrder: i }); sp.reservedGrams += 60; });
  drucker[0].status = 'druckt';
  return {
    version: 1, seededAt: iso(anfang), projects, devices, spools, tasks, prints, reports,
    appointments: Array.from({ length: 12 * jahre }, (_, i) => ({ id: id('a'), title: aus(['Filament abholen', 'Makertreffen', 'Teil übergeben', 'Garantie Drucker prüfen']), at: tagIso(anfang + ((i + 1) / (12 * jahre)) * (ende - anfang + 20 * TAG)), kind: aus(['termin', 'erinnerung']) })),
    shopping: Array.from({ length: 30 * jahre }, (_, i) => ({ id: id('sh'), title: aus(['PETG Schwarz 1 kg', 'Gewindeeinsätze M3', 'Schrauben M3 × 12', 'Klebestift', 'Düse 0,4 mm gehärtet', 'Isopropanol']) + ` ${i + 1}`, qty: String(ganz(1, 4)), price: ganz(3, 40), done: i < 30 * jahre - 6 })),
    settings: { theme: 'auto', motion: 'auto', showQuote: true, location: { name: 'Weitra, Niederösterreich', lat: 48.7037, lon: 14.9088, tz: 'Europe/Vienna' }, pvKwp: 5, pricePerKwh: 0.22, printerWatts: 120, parallax: 1, notifications: 'alle', preferredMaterials: ['PETG'] },
    energy: Array.from({ length: 24 * jahre }, (_, i) => ({ id: id('e'), at: iso(ende - i * 15 * TAG), projectId: projects[(i * 3) % projects.length].id, wh: ganz(200, 3000), pricePerKwh: 0.22, source: i % 3 ? 'schaetzung' : 'messung' })),
  };
}

/** Photos as the app embeds them without an account: 640 px, JPEG 80 %, from the pictures of the islands. */
export async function musterfotos(n) {
  if (!n) return []; const { default: sharp } = await import('sharp'); const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/img');
  const namen = fs.readdirSync(dir).filter((f) => /^insel-.*-1254\.webp$/.test(f)).sort(); const bilder = [];
  for (let i = 0; i < Math.min(n, 12); i++) bilder.push(`data:image/jpeg;base64,${(await sharp(path.join(dir, namen[(i * 5) % namen.length])).flatten({ background: '#9fb4bf' }).resize(640).jpeg({ quality: 80 }).toBuffer()).toString('base64')}`);
  return Array.from({ length: n }, (_, i) => bilder[i % bilder.length]);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2); const wert = (k, d) => { const i = a.indexOf(`--${k}`); return i < 0 ? d : a[i + 1]; };
  const jahre = Number(wert('jahre', 3)); if (!(jahre > 0 && jahre <= 20)) { console.error('--jahre: 1 bis 20'); process.exit(2); }
  const st = grosseWerkstatt({ jahre, jetzt: new Date(wert('jetzt', new Date().toISOString())), fotos: await musterfotos(Number(wert('fotos', 0))) });
  const text = a.includes('--speicher') ? JSON.stringify({ state: { ...st, ui: { drafts: {}, recent: [] } }, version: 1 }) : JSON.stringify({ ...st, bereich: 'meine-werkstatt' });
  const zahl = (l) => l.length; const zeilen = st.projects.reduce((n, p) => n + p.history.length, 0);
  console.error(`${jahre} Jahre: ${zahl(st.projects)} Projekte (${st.projects.filter((p) => !p.archivedAt && !p.deletedAt).length} offen), ${zahl(st.prints)} Drucke, ${zahl(st.spools)} Rollen (${st.spools.filter((x) => !x.emptiedAt).length} im Regal), ${zahl(st.tasks)} Aufgaben, ${zahl(st.reports)} Berichte, ${zeilen} Verlaufszeilen; ${(JSON.stringify(st).length / 1024).toFixed(0)} kB`);
  for (const k of ['projects', 'prints', 'tasks', 'spools', 'devices', 'reports', 'shopping', 'energy', 'appointments']) console.error(`  ${k.padEnd(13)}${String(st[k].length).padStart(6)}  ${(JSON.stringify(st[k]).length / 1024).toFixed(0)} kB`);
  const ziel = wert('aus', ''); if (ziel) fs.writeFileSync(ziel, text); else if (!process.stdout.isTTY) process.stdout.write(text);
}
