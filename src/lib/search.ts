import type { Store } from '../store';
import { fold, fmtDate, resultLabel } from './format';
import { WORLDS } from '../types';
import { jetzt } from './kompass';
import { gehe } from './gehe';
import { zeilentitel } from './buchung';
import { rollenwahlname } from './rollensuche';
import { heimatort, mitOrt } from './rollenort';
import { startSperre } from './startsperre';
import { ansteht } from './heuteplan';
import { antworten, FRAGEWOERTER, type Antwortziel } from './suchfragen';
import type { Meldung } from './tagwerk';
import { darfSchreiben } from './lesen';
import { projekttaten } from './projekttaten';
import { currentTasks } from '../store';
import { archiveYear } from './jahrbuch';
import { fastGleich, imStamm, stamm } from './wortnah';
export { fastGleich };

export interface Hit { group: string; id: string; title: string; subtitle?: string; keywords: string; action: () => void;
  /** how much its kind counts (see GEWICHT); without it 1 */ gewicht?: number; /** the key that does the same without the search (worlds) */ taste?: string;
  /** after the action the keyboard goes to this field (a selector) */ fokus?: string; /** … and this button is pressed: it opens a part of the world */ druecken?: boolean;
  /** longer text about the thing (a description): found only as a weak hit, never above the thing that carries the word in its name */ text?: string;
  /** the texts as they are compared, kept from the first question on (`punkte`) */ gelesen?: Gelesen;
  /** a row of "Jetzt" that only points at a thing: with a question the thing itself is found, the row stays out */ zeiger?: boolean }

/**
 * (Runde 3) The groups stand in ONE order, whatever is typed (before, they came in the order of their best hit and changed
 * places with each letter): the answer to a question, what leads somewhere first, then the things themselves, their history last.
 */
export const GRUPPEN = ['Antwort', 'Jetzt', 'Zuletzt', 'Welten', 'Aktionen', 'Projekte', 'Archiv', 'Drucke', 'Aufgaben', 'Rollen', 'Geräte', 'Werkzeuge', 'Versionen', 'Tagebuch'] as const;
/** The thing itself counts more than what was written about it: a world or a command 1.3, a project, spool, device, running print 1.2, a version 0.9, a line of the history 0.6. */
export const GEWICHT = { welt: 1.3, aktion: 1.3, ding: 1.2, aufgabe: 1, version: 0.9, archiv: 0.9, alt: 0.7, historie: 0.6, abgelegt: 0.5 } as const;

/** The button „Verlauf“ of the print plan (src/ui/Druckplan.tsx, Planwahl). */
const HISTORIE = '.seg button[data-v="historie"]';

/** What stands in each world, by the names on its panels: "druckplan" or "solar" leads to the world that has it. */
const INHALT: Record<string, string> = {
  heute: 'aufgaben termine erinnerungen kalender dein tag tagesband tagesplan druckfenster als nächstes', projekte: 'inseln ideen vorlagen filter termine meilensteine', druck: 'druckerbank druckplan warteschlange eingang statistik wartung verlauf historie bambu geräte druckdatei gcode 3mf',
  material: 'regal rollen materialbestand einkauf einkaufsliste fehlmengen trocknung trocknen qr-etikett', wetter: 'lüften taupunkt luftfeuchte lackieren kleben werkstattwetter solarplanung solarstrom solarfenster energie vorhersage regen wind tageslicht sonne', archiv: 'jahrbuch werkstattjahrbuch jahresbild zeitreise erfahrungen berichte statistik',
};

/** What else one types for an action of the opened project. */
const TATWORTE: Record<string, string> = { duplizieren: 'kopieren kopie', vorlage: 'template', abschliessen: 'fertig beenden archivieren ins archiv', kalender: 'endtermin termin ics exportieren', meilensteine: 'fortschritt', favorit: 'stern merken' };

export function buildIndex(s: Store, nav: (h: string) => void, now = Date.now(), amWerk?: ReadonlySet<string>, /** the project that is open behind the search */ offen?: string, /** the phone shell: it has the page „Mehr“ */ handy = false): Hit[] {
  const out: Hit[] = [];
  const page = (pid: string) => `#/projekte/${encodeURIComponent(pid)}`;
  const orte = mitOrt(s.spools ?? [], s.devices ?? []);   // every spool with the place it is at now (its slot, src/lib/rollenort.ts)
  // (Runde 3) a hit inside a project opens the project AND the sheet that shows it (before: the top of the project, nothing marked)
  const imProjekt = (pid: string, tab: 'aufgaben' | 'versionen' | 'historie') => () => { nav(page(pid)); s.openSheet({ kind: 'projektDetail', projectId: pid, tab }); };
  // "Jetzt": the compass (src/lib/kompass.ts). Shown without a question; with one, its rows are found like any other.
  for (const j of jetzt({ projects: s.projects ?? [], tasks: s.tasks ?? [], prints: s.prints ?? [], devices: s.devices ?? [], spools: orte, sperre: startSperre({ devices: s.devices ?? [], prints: s.prints ?? [], spools: s.spools ?? [], tasks: s.tasks ?? [] }, now), amWerk }, now)) out.push({ group: 'Jetzt', id: j.id, title: j.title, subtitle: j.subtitle, keywords: '', gewicht: GEWICHT.aufgabe, zeiger: !j.befehl, action: () => gehe(s, nav, j.ziel) });
  out.push({ group: 'Welten', id: 'w-start', title: 'Gehe zu Start', subtitle: 'Alle Inseln der Werkstatt', keywords: 'start startseite übersicht anfang home welt inseln', gewicht: GEWICHT.welt, taste: '0', action: () => nav('#/start') });
  for (const w of WORLDS) out.push({ group: 'Welten', id: `w-${w.id}`, title: `Gehe zu ${w.label}`, subtitle: w.sub, keywords: `${w.label} welt ${w.sub} ${INHALT[w.id] ?? ''}`, gewicht: GEWICHT.welt, taste: w.key, action: () => nav(`#/${w.id}`) });
  if (handy) out.push({ group: 'Welten', id: 'w-mehr', title: 'Gehe zu Mehr', subtitle: '3D-Druck, Material, Archiv, Geräte', keywords: 'mehr menü weitere seiten welt', gewicht: GEWICHT.welt, action: () => nav('#/mehr') });
  const projects = s.projects.filter((p) => !p.deletedAt);
  const byId = new Map(projects.map((p) => [p.id, p])); const projekt = (pid?: string) => (pid ? byId.get(pid) : undefined);   // (each print looked through all projects: 1200 prints, 150 projects)
  for (const p of projects) out.push({ group: p.archivedAt ? 'Archiv' : 'Projekte', id: p.id, title: p.name, subtitle: `${p.type} · ${p.stage} · ${p.progress} %`, keywords: `${p.name} ${p.type} ${p.areas.join(' ')} ${p.tags.join(' ')} ${p.versions.map((v) => v.label + ' ' + v.status).join(' ')} projekt`, text: p.description, gewicht: p.archivedAt ? GEWICHT.archiv : GEWICHT.ding, action: () => nav(page(p.id)) });
  // (the fixed words "beste aktuell final" are gone: every version was found for "final", a discarded one for "beste". The status is a keyword of its own.)
  for (const p of projects) for (const v of p.versions) out.push({ group: 'Versionen', id: v.id, title: `${p.name} · ${v.label}`, subtitle: `${v.status} · ${v.changes.join(', ')}`, keywords: `${p.name} ${v.label} ${v.status} version ${v.changes.join(' ')}`, gewicht: GEWICHT.version, action: imProjekt(p.id, 'versionen') });
  for (const x of ansteht({ appointments: s.appointments ?? [], projects: [], wartung: [] }, new Date(now))) out.push({ group: 'Aufgaben', id: x.key, title: x.text, subtitle: `${x.hakbar ? 'Erinnerung' : 'Termin'} · ${x.wann}`, keywords: `${x.text} termin erinnerung kalender`, action: () => s.openSheet({ kind: 'termin', terminId: x.terminId }) });
  for (const t of s.tasks.filter((t) => !t.done && !t.skipped)) { const p = projekt(t.projectId); if (t.projectId && (!p || p.archivedAt)) continue; out.push({ group: 'Aufgaben', id: t.id, title: t.title, subtitle: p?.name ?? t.kind, keywords: `${t.title} ${t.kind} aufgabe ${p?.name ?? ''}`, gewicht: GEWICHT.aufgabe, action: p ? imProjekt(p.id, 'aufgaben') : () => nav('#/heute') }); }
  for (const pr of s.prints) { const p = projekt(pr.projectId); const lebt = pr.status === 'läuft' || pr.status === 'wartend' || pr.status === 'geplant'; out.push({ group: 'Drucke', id: pr.id, title: pr.name, subtitle: `${pr.status}${pr.result ? ' · ' + resultLabel(pr.result) : ''}`, keywords: `${pr.name} druck ${pr.status} ${pr.result ?? ''} ${p?.name ?? ''}`, gewicht: lebt ? GEWICHT.ding : GEWICHT.alt, action: () => { nav('#/druck'); s.openSheet({ kind: 'druck', printId: pr.id }); } }); }
  // a spool put away as used up is found when asked for, says so, and stands behind the ones on the shelf
  (s.spools ?? []).forEach((roh, i) => { const sp = orte[i], heim = heimatort(roh, s.devices ?? []); out.push({ group: 'Rollen', id: sp.id, title: rollenwahlname(sp), subtitle: [sp.material, sp.brand, sp.emptiedAt ? 'aufgebraucht' : heim ? `${sp.location}, sonst ${heim}` : sp.location].filter(Boolean).join(' · '), keywords: `${sp.label} ${sp.material} ${sp.brand} ${sp.colorName} ${sp.emptiedAt ? 'aufgebraucht abgelegt leer' : `${sp.location} ${heim}`} rolle filament spule`, gewicht: sp.emptiedAt ? GEWICHT.abgelegt : GEWICHT.ding, action: () => { nav('#/material'); s.openSheet({ kind: 'spule', spoolId: sp.id }); } }); });   // (one in the AMS is found by its place on the shelf too: that is where one looks for it)
  for (const d of s.devices) out.push({ group: d.kind === 'werkzeug' ? 'Werkzeuge' : 'Geräte', id: d.id, title: d.name, subtitle: [d.model, d.status].filter(Boolean).join(' · '), keywords: `${d.name} ${d.model} ${d.kind} ${d.kind === 'werkzeug' ? 'werkzeug' : 'drucker gerät'} ${d.location}`, gewicht: GEWICHT.ding, action: () => { if (d.kind === 'werkzeug') s.openSheet({ kind: 'geraetForm', deviceId: d.id, returnTo: 'werkzeuge' }); else { nav('#/druck'); s.openSheet({ kind: 'geraet', deviceId: d.id }); } } });
  for (const p of projects) for (const h of p.history.slice(0, 20)) out.push({ group: 'Tagebuch', id: h.id, title: zeilentitel(h.title), subtitle: `${p.name} · ${h.detail ?? fmtDate(h.at)}`, keywords: `${h.title} ${h.detail ?? ''} ${h.type} ${p.name}`, gewicht: GEWICHT.historie, action: imProjekt(p.id, 'historie') });
  // ---- commands: each one only opens or switches what exists ----
  const a = (id: string, title: string, keywords: string, action: () => void, subtitle?: string) => out.push({ group: 'Aktionen', id, title, subtitle, keywords, gewicht: GEWICHT.aktion, action });
  if (s.ui?.toast?.undo) a('a-undo', 'Rückgängig', 'rückgängig zurücknehmen undo wiederherstellen', () => s.undo(), s.ui.toast.text);
  // the menu "Mehr" of the opened project (src/lib/projekttaten.ts)
  const auf = projekt(offen); if (auf) for (const t of projekttaten(auf, s, (id) => nav(page(id)), { nurLesen: !darfSchreiben() })) a(`a-projekt-${t.key}`, t.text, `${t.text} dieses projekt ${TATWORTE[t.key] ?? ''}`, t.tun, auf.name);
  a('a-new', 'Neues Projekt anlegen', 'neu projekt anlegen erstellen idee festhalten', () => s.openSheet({ kind: 'projektForm' }));
  out.push({ group: 'Aktionen', id: 'a-task', title: 'Neue Aufgabe', subtitle: 'Auf Heute eintragen', keywords: 'neu aufgabe anlegen hinzufügen todo erledigen', gewicht: GEWICHT.aktion, fokus: 'input[aria-label="Neue Aufgabe"]', action: () => nav('#/heute') });
  // (one sheet for both: it asks whether the print is still to come or done already)
  a('a-druck', 'Druck planen', 'neu druck planen drucken reihe warteschlange einreihen', () => s.openSheet({ kind: 'neuerDruck' }), 'Mit oder ohne Projekt');
  if (s.prints.some((x) => x.imported !== undefined)) a('a-eingang', 'Eingang', 'eingang neue drucke vom drucker zuordnen zugeordnet ignoriert projekt', () => { nav('#/druck'); s.openSheet({ kind: 'eingang' }); }, 'Drucke, die noch zu keinem Projekt gehören');
  a('a-nachtragen', 'Druck nachtragen', 'druck nachtragen eintragen fertig gedruckt schon vergessen', () => s.openSheet({ kind: 'neuerDruck', wann: 'fertig' }), 'Ein Druck, der schon fertig ist');
  // (what is undone as long as the hint stands is corrected at the print later: whoever asks for „rückgängig“ then is led there)
  if (darfSchreiben() && s.prints.some((x) => x.status === 'fertig' || x.status === 'abgebrochen')) out.push({ group: 'Aktionen', id: 'a-korrigieren', title: 'Druck korrigieren', subtitle: 'Ergebnis, Gramm, Rolle oder Zeit eines gebuchten Drucks', keywords: 'druck korrigieren korrektur ändern berichtigen falsch gebucht ergebnis gramm buchung zurücknehmen rückgängig verlauf historie', gewicht: GEWICHT.aktion, fokus: HISTORIE, druecken: true, action: () => nav('#/druck') });
  if (darfSchreiben()) a('a-druckdatei', 'Druckdatei öffnen', 'druckdatei gcode 3mf .gcode.3mf datei slicer geschnitten platte bambu studio orcaslicer prusaslicer cura druck planen aus datei', () => s.openSheet({ kind: 'neuerDruck', ausDatei: true }), 'Name, Zeit und Gramm stehen darin');
  a('a-termin', 'Termin eintragen', 'neu termin erinnerung kalender eintragen anlegen merken', () => s.openSheet({ kind: 'termin' }), 'Oder eine Erinnerung');
  a('a-spool', 'Neue Rolle anlegen', 'neu rolle filament spule anlegen', () => s.openSheet({ kind: 'spule' }));
  const ams = s.devices.find((d) => d.kind === 'ams' && d.slots?.length);
  if (ams && darfSchreiben()) a('a-einlegen', 'Rolle ins AMS legen', 'rolle einlegen ins ams legen slot fach belegen wechseln spule filament', () => { nav('#/druck'); s.openSheet({ kind: 'geraet', deviceId: ams.id, reiter: 'stand' }); }, 'Welche Rolle liegt in welchem Slot?');
  a('a-printer', 'Drucker anlegen', 'neu drucker gerät anlegen hinzufügen', () => s.openSheet({ kind: 'geraetForm', deviceKind: 'drucker' }));
  a('a-tool', 'Werkzeug anlegen', 'neu werkzeug anlegen hinzufügen', () => s.openSheet({ kind: 'geraetForm', deviceKind: 'werkzeug', returnTo: 'werkzeuge' }));
  a('a-inseln', 'Alle Inseln', 'alle inseln projekte übersicht raster', () => { nav('#/projekte'); s.openSheet({ kind: 'inseln' }); }, 'Jedes Projekt auf einen Blick');
  if (projects.some((p) => p.archivedAt)) a('a-archiv', 'Ganzes Archiv', 'ganzes archiv alle abgeschlossenen projekte übersicht', () => { nav('#/archiv'); s.openSheet({ kind: 'inseln', archiv: true }); }, 'Alle abgeschlossenen Projekte');
  // the book of each year that has one ("jahrbuch 2026"), the newest first
  for (const j of [...new Set([...s.prints.map((x) => (x.booked || x.result ? archiveYear(x.finishedAt) : '')), ...projects.map((p) => archiveYear(p.archivedAt))])].filter(Boolean).sort().reverse().slice(0, 6)) a(`a-jahrbuch-${j}`, `Jahrbuch ${j}`, `jahrbuch werkstattjahrbuch jahresbild jahresrückblick rückblick mein jahr ${j}`, () => { nav('#/archiv'); s.openSheet({ kind: 'jahrbuch', year: Number(j) }); });
  if (out.some((h) => `${h.id}`.startsWith('a-jahrbuch-'))) a('a-statistik', 'Statistik', 'statistik auswertung zahlen druckstunden verbrauch erfolgsquote jahrbuch', () => { nav('#/archiv'); s.openSheet({ kind: 'jahrbuch', seite: 'statistik' }); }, 'Im Jahrbuch: Stunden, Material, Ergebnisse');
  a('a-hinweise', 'Hinweise ansehen', 'hinweise meldungen warnungen konflikte blitz', () => s.openSheet({ kind: 'hinweise' }));
  a('a-materialrat', 'Welches Material wofür?', 'material filament welches wofür rat vergleich eigenschaften draußen wetterfest biegsam flexibel hitze stabil lebensmittel düse bett temperatur', () => s.openSheet({ kind: 'materialrat' }), 'Nach Zweck, mit deinen Rollen');
  a('a-ort', 'Ort wählen', `ort wählen ändern standort wetter stadt position ${s.settings?.location?.name ?? ''}`, () => s.openSheet({ kind: 'ort' }));
  out.push({ group: 'Aktionen', id: 'a-einladen', title: 'Jemanden einladen', subtitle: 'In deine Werkstatt, zum Mitarbeiten oder nur zum Lesen', keywords: 'person personen jemanden einladen einladung mitglied mitglieder hinzufügen teilen gemeinsam zusammen freund familie verein', gewicht: GEWICHT.aktion, fokus: 'input[aria-label="E-Mail für die Einladung"]', action: () => s.openSheet({ kind: 'werkstatt' }) });
  a('a-bereich', 'Werkstatt wechseln', 'werkstatt wechseln bereich beispiel meine werkstatt demo', () => s.openSheet({ kind: 'bereich' }));
  a('a-devices', 'Geräte & Werkzeuge verwalten', 'geräte werkzeuge drucker ams trockner verwalten bearbeiten löschen wartung', () => s.openSheet({ kind: 'geraete' }));
  a('a-konto', 'Konto & Abgleich', 'konto anmelden login google sync synchronisation abmelden passwort ändern vergessen neues e-mail adresse zweiter schritt zwei-faktor code sicherheit angemeldete geräte konto löschen', () => s.openSheet({ kind: 'konto' }));
  a('a-settings', 'Einstellungen öffnen', 'einstellungen ändern thema bewegung strompreis solar leise zeit erscheinungsbild papierkorb schrift schriftgröße größer groß lesen lesbar kontrast flüssigglas glas bildqualität name', () => s.openSheet({ kind: 'einstellungen' }));
  a('a-sicherung', 'Sicherung und Speicher', 'sicherung machen erstellen anlegen sichern backup export exportieren import importieren wiederherstellen daten speicher platz', () => s.openSheet({ kind: 'einstellungen', focus: 'speicher' }), 'Speichern als Datei, wieder einlesen');
  if (s.settings) for (const [theme, wort, mehr] of [['hell', 'Hell', 'heller modus licht tag'], ['dunkel', 'Dunkel', 'dunkler modus nacht dark'], ['auto', 'Automatisch', 'auto system tageszeit']] as const) a(`a-ton-${theme}`, `Erscheinungsbild: ${wort}`, `erscheinungsbild thema ton ${wort} ${mehr}`, () => s.setSettings({ theme }), s.settings.theme === theme ? 'ist eingestellt' : undefined);
  a('a-datenschutz', 'Datenschutz', 'datenschutz daten privat speicher löschen', () => s.openSheet({ kind: 'datenschutz' }));
  a('a-about', 'Über die App', 'über info app funktioniert demo später hilfe tastatur tour rundgang entdeckungsreise einführung', () => s.openSheet({ kind: 'ueber' }));
  return out;
}

/** The answers to a question (src/lib/suchfragen.ts) as hits. `meldungen`: what the printers report. */
export function fragen(s: Store, nav: (h: string) => void, q: string, now = Date.now(), meldungen: Meldung[] = []): Hit[] {
  const geh = (z: Antwortziel) => () => {
    switch (z.art) {
      case 'druck': nav('#/druck'); s.openSheet({ kind: 'druck', printId: z.printId }); break;
      case 'rolle': nav('#/material'); s.openSheet({ kind: 'spule', spoolId: z.spoolId }); break;
      case 'geraet': nav('#/druck'); s.openSheet({ kind: 'geraet', deviceId: z.deviceId }); break;
      case 'projekt': nav(`#/projekte/${encodeURIComponent(z.projectId)}`); break;
      case 'termin': s.openSheet({ kind: 'termin', terminId: z.terminId }); break;
      case 'rat': s.openSheet({ kind: 'materialrat', zweck: z.zweck }); break;
      case 'welt': nav(`#/${z.welt}`); break;
    }
  };
  return antworten({ prints: s.prints, devices: s.devices, spools: mitOrt(s.spools, s.devices), tasks: currentTasks(s.tasks, s.projects), projects: s.projects, shopping: s.shopping ?? [], appointments: s.appointments ?? [], wetter: s.weather?.data, meldungen }, q, now)
    .map((a) => ({ group: 'Antwort', id: a.id, title: a.title, subtitle: a.subtitle, keywords: '', action: geh(a.ziel) }));
}

/** The words of a text: what stands between spaces, and what follows a hyphen, a bracket or a slash ("ESP32-Wettergehäuse", "(ASA)"). */
const wordsOf = (text: string) => [...text.split(/\s+/), ...text.split(/[^\p{L}\p{N}]+/u)].filter(Boolean);
/** What the search compares: folded like everywhere (ä = ae, ß = ss), and "×12" is found as "x12". */
const norm = (text: string) => { const klein = text.toLowerCase(); return /[äöüß×]/.test(klein) ? fold(klein).replace(/×/g, 'x') : klein; };

/** At most `max` edits (two swapped letters count one) between long words: "wetergehause", "bewaserungsklip". */
export function fastGleich2(a: string, b: string, max = 2): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let v2: number[] = [], v1 = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const v = [i]; for (let j = 1; j <= b.length; j += 1) { v[j] = Math.min(v1[j] + 1, v[j - 1] + 1, v1[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v[j] = Math.min(v[j], v2[j - 2] + 1); }
    if (Math.min(...v) > max) return false; v2 = v1; v1 = v;
  }
  return v1[b.length] <= max;
}
/** A typo: the word (4 letters or more) is one edit away from the beginning of a word of the text; a long one (same first letter) two, from 12 letters on three ("ä" typed as "a" is one of them). */
const weit = (w: string, x: string) => { const max = w.length >= 12 ? 3 : 2; if (x[0] !== w[0]) return false; for (let n = w.length - max; n <= Math.min(x.length, w.length + max); n += 1) if (fastGleich2(w, x.slice(0, n), max)) return true; return false; };
const tippfehler = (w: string, list: string[]) => w.length >= 4 && list.some((x) => [w.length - 1, w.length, w.length + 1].some((n) => n >= 3 && n <= x.length && fastGleich(w, x.slice(0, n))) || (w.length >= 8 && weit(w, x)));
/**
 * How well the question fits the hit; 0: not at all. Every word of the question must be found. The title's beginning 3, a
 * later word of the title 2, the beginning of a keyword 1.5, somewhere inside the keywords 1, only in the long text
 * (a project's description) 0.6. (Runde 3) A word that is not
 * found as typed is tried without its ending ("aufgaben" → "aufgabe": 0.9 of the above). `nachsichtig`: a word may also have
 * one typo ("wettr", "gehause": a word of the title 1.2, a keyword 0.8); the list asks so only when nothing fits as typed,
 * otherwise "grat" would also find every "Garten".
 */
export function score(h: Hit, q: string, nachsichtig = false): number {
  const f = norm(q).trim(); if (!f) return 1;
  return punkte(gelesen(h), f.split(/\s+/), nachsichtig);
}
/**
 * The texts of a hit as the search compares them, made once per hit. (Every letter typed folded and split the texts of every
 * print, task and line of the history anew: 5000 of them after three years, a quarter of a second per letter.) The words are only
 * cut when the text holds the question at all.
 */
interface Gelesen { t: string; k: string; x: string; tw?: string[]; kw?: string[] }
const gelesen = (h: Hit): Gelesen => (h.gelesen ??= { t: norm(h.title), k: norm(h.keywords), x: h.text ? norm(h.text) : '' });
const nurWort = (w: string) => !/[^\p{L}\p{N}]/u.test(w);
/** Does a word of the text (`wordsOf`) begin with `w`? The same answer without cutting the text into words. */
function wortAnfang(text: string, w: string, wort: boolean): boolean {
  for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) { if (i === 0) return true; const vor = text[i - 1]; if (/\s/.test(vor) || (wort && !/[\p{L}\p{N}]/u.test(vor))) return true; }
  return false;
}
function punkte(g: Gelesen, words: readonly string[], nachsichtig: boolean): number {
  const { t, k, x } = g; const tw = () => (g.tw ??= wordsOf(t)), kw = () => (g.kw ??= wordsOf(k));
  const genau = (w: string) => { const wort = nurWort(w); return t.startsWith(w) ? 3 : wortAnfang(t, w, wort) ? 2 : wortAnfang(k, w, wort) ? 1.5 : k.includes(w) ? 1 : x.includes(w) ? 0.6 : 0; };
  let total = 0;
  for (const w of words) {
    let n = genau(w);
    if (!n) { const st = stamm(w); if (st !== w) n = (t.includes(st) && imStamm(st, tw()) ? 2 : k.includes(st) && imStamm(st, kw()) ? 1.5 : 0) * 0.9; }
    if (!n && nachsichtig) n = tippfehler(w, tw()) ? 1.2 : tippfehler(w, kw()) ? 0.8 : 0;
    if (!n) return 0;
    total += n;
  }
  return total;
}

/** The weight of the hit in the list: how well it fits, times what its kind counts. */
export const rang = (h: Hit, q: string, nachsichtig = false): number => score(h, q, nachsichtig) * (h.gewicht ?? 1);

/** The task that was typed: "neue Aufgabe: Düse wechseln" is the task "Düse wechseln". */
export const aufgabeAus = (q: string): string => q.trim().replace(/^(?:neue\s+)?aufgabe\s*:?\s+(?=\S)/i, '');

export interface Liste { hits: Hit[]; groups: string[]; /** hits that fit but are not shown */ mehr: number }
/** Rows a question shows at most, and how weak a hit may be against the best one (a word somewhere in a description does not stand above the thing itself). */
export const ZEILEN = 14, SCHWELLE = 0.34, ZULETZT = 5;

/**
 * The list the search shows, in the order of the screen (so the arrow keys walk it as it stands).
 *  - Without a question: "Jetzt" (the compass), "Zuletzt" (the last five used, as ONE group; before, ten groups of one row
 *    each pushed the worlds out), then the worlds with their keys.
 *  - With a question: the hits by weight (as typed; with one typo per word only when nothing fits) (recently used and favourites a little ahead), weak ones dropped, at most 14,
 *    grouped in the fixed order of `GRUPPEN`.
 */
export function liste(index: readonly Hit[], q: string, recent: readonly string[] = [], favs: ReadonlySet<string> = new Set()): Liste {
  const ord = (hits: Hit[]) => { const groups = GRUPPEN.filter((g) => hits.some((h) => h.group === g)) as string[]; const rest = [...new Set(hits.map((h) => h.group))].filter((g) => !groups.includes(g)); const all = [...groups, ...rest]; return { groups: all, hits: all.flatMap((g) => hits.filter((h) => h.group === g)) }; };
  if (!norm(q).trim()) {
    const now = index.filter((h) => h.group === 'Jetzt');
    const last = recent.map((id) => index.find((h) => h.id === id)).filter((h): h is Hit => !!h && h.group !== 'Jetzt' && h.group !== 'Welten').slice(0, ZULETZT).map((h) => ({ ...h, group: 'Zuletzt', subtitle: h.subtitle ? `${h.group} · ${h.subtitle}` : h.group }));
    return { ...ord([...now, ...last, ...index.filter((h) => h.group === 'Welten')]), mehr: 0 };
  }
  const seen = new Set<string>();
  // the rows of "Jetzt" with a question: a command ("Ergebnis buchen: …") stands with the commands, a pointer stays out
  const pool = index.filter((h) => !(h.group === 'Jetzt' && h.zeiger)).map((h) => (h.group === 'Jetzt' ? { ...h, group: 'Aktionen' } : h));
  const words = norm(q).trim().split(/\s+/);
  const reihe = (words: readonly string[], nachsichtig: boolean) => { const out: { h: Hit; r: number }[] = []; for (const h of pool) { const n = punkte(gelesen(h), words, nachsichtig); if (n > 0) out.push({ h, r: n * (h.gewicht ?? 1) * (1 + (recent.includes(h.id) ? 0.25 : 0) + (favs.has(h.id) ? 0.15 : 0)) }); } return out.sort((a, b) => b.r - a.r); };
  // as typed; then without the words that only make a question of it ("wo ist die spachtel"); only then a typo is forgiven
  let ranked = reihe(words, false); const kern = words.filter((w) => !FRAGEWOERTER.has(w.replace(/[^\p{L}\p{N}]+$/u, ''))).map((w) => w.replace(/[?!.,]+$/, '')).filter(Boolean), anders = kern.length > 0 && kern.join(' ') !== words.join(' ');
  if (!ranked.length && anders) ranked = reihe(kern, false);
  if (!ranked.length) ranked = reihe(words, true);
  if (!ranked.length && anders) ranked = reihe(kern, true);
  // „über“ is the beginning of „Über die App“ and, only by chance, of the keyword „übersicht“ of a world. The worlds stand
  // above the commands, so such a world would take Enter away from the command that was asked for: it stays out.
  const satz = words.join(' '), gemeint = ranked.some(({ h }) => h.group === 'Aktionen' && `${gelesen(h).t} `.startsWith(`${satz} `));
  if (gemeint) ranked = ranked.filter(({ h }) => h.group !== 'Welten' || words.every((w) => wortAnfang(gelesen(h).t, w, nurWort(w)) || ` ${gelesen(h).k} `.includes(` ${w} `)));
  const best = ranked[0]?.r ?? 0;
  const good = ranked.filter((x) => x.r >= best * SCHWELLE);
  return { ...ord(good.slice(0, ZEILEN).map((x) => x.h).filter((h) => !seen.has(h.id) && !!seen.add(h.id))), mehr: Math.max(0, good.length - ZEILEN) };
}
