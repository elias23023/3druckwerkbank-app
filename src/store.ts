import { inTagen } from './lib/termin';
import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';
import { STAGES } from './types';
import type { Appointment, ArchiveReport, Device, DeviceKind, EnergyEntry, HistoryEvent, HistoryType, Milestone, PersistedState, PrintJob, PrintPart, Project, Settings, ShoppingItem, Spool, Task, Version, VersionStatus, WeatherCache, MaintenanceItem } from './types';
import { makeSeed, makeEmptySeed, DEFAULT_SETTINGS, NO_PLACE } from './seed';
import { isDemo, storageName } from './lib/workspace';
import { id, nowIso, clamp, datumLesen, fmtGrams, mehr, resultLabel } from './lib/format';
import { davonHier, flicken } from './lib/dateiadressen';
import { projektBedarf } from './lib/bedarf';
import { aufMorgen, hake, hakenHinweis, wartungHinweis } from './lib/aufgabentat';
import { aufgabeNachDruck, bewegungBeimStart, bewegungNachDruck, druckEnde, bleibendeEntwuerfe, entwuerfeZurueck, projektbilanz, verlaufszeile, zeilentitel, zurueckNach, type Bewegung } from './lib/buchung';
import { abgebucht, beendet, buche, korrigiert, mitWechsel, nachgetragen, wechselVorschlag, type Buchungszusatz, type Druckangaben, type Nachtrag, type Verbrauch } from './lib/druckbuchung.ts';
import { verschoben } from './lib/reihe';
import { jetzigeTeile, mitTeilen, nutztRolle, rollenVon, teileLesen, teileVon } from './lib/druckteile.ts';
import { gruendeLesen } from './lib/druckgrund.ts';
import { geplantGestartet, stummLesen } from './lib/druckstart.ts';
import type { Meldedruck } from './lib/unbekannterDruck.ts';
import { genannt, merke, nachSatz, unterschied, zurueck, type Schritt } from './lib/rueckgaengig';
import { offer, dropNotice, currentNotice } from './lib/notice';
import { rolleLeer, druckFilament } from './lib/rollenkern';
import { fachName, ortLesen, slottexte } from './lib/rollenort';
import { DAUER_HOECHSTENS, zuLang } from './lib/druckkern';
import { aufStand } from './lib/weather';
import { belegt, werkstattSpeicher, type Traeger } from './lib/speicher';
import { countedBy, HAND_MAX, merge3, settlePrinter, settleSpool, touchedBy, type Entry } from './lib/zusammenfuehren';
import { stempel } from './lib/serverzeit';
import { bogenNurZumSchreiben, leserJetzt, leserSatz } from './lib/lesen';

export const taskDraftKey = (projectId: string) => 'aufgabe:' + projectId;
// Quote the id to prevent a prefix match between imported ids such as "a" and "a:b".
export const journalDraftKey = (projectId: string, scope = '') => 'tagebuch:' + JSON.stringify(projectId) + ':' + scope;

export type SheetKind =
  | { kind: 'projektForm'; projectId?: string; /** words already typed in „Neu“: the name of a new one */ titel?: string }
  | { kind: 'spule'; spoolId?: string; /** a new spool for this slot of an AMS */ fach?: { deviceId: string; index: number } }
  | { kind: 'fach'; deviceId: string; index: number }   // choose the spool of one slot from coloured tiles (src/ui/Fachwahl.tsx)
  | { kind: 'geraet'; deviceId: string; /** opens there, not on the part it would choose itself (src/forms/GeraetSheet.tsx) */ reiter?: 'stand' }
  | { kind: 'eingang' }   // the prints that came from outside and belong to no project yet (src/forms/EingangBogen.tsx)
  | { kind: 'geraetForm'; deviceId?: string; deviceKind?: DeviceKind; projectId?: string; returnTo?: 'geraete' | 'werkzeuge' }
  | { kind: 'geraete'; tab?: 'geraete' | 'werkzeuge' }
  | { kind: 'neu' }   // the round "+" of the phone (src/mobile/NeuBogen.tsx)
  | { kind: 'druck'; printId: string; /** open with this result chosen (the cancel buttons: 'abgebrochen') */ wahl?: 'abgebrochen' }
  | { kind: 'bericht'; reportId: string }
  | { kind: 'einstellungen'; /** open at the field of the place (src/ui/Ort.tsx) */ focus?: 'ort' | /** at the storage of this browser (src/ui/Speicherstand.tsx) */ 'speicher' }
  | { kind: 'ueber' }
  | { kind: 'neuerDruck'; /** words already typed in „Neu“: its name */ titel?: string; /** missing: a print without a project ("Druck planen" in the world 3D-Druck) */ projectId?: string; /** the printer it is planned for */ printerId?: string; /** plan this print again: its fields are the start (src/lib/buchung.ts, nochmal) */ vorlage?: string; /** change this waiting print instead of planning a new one */ aendern?: string; /** open with this choice made: 'fertig' = a print that is over already */ wann?: 'reihe' | 'jetzt' | 'fertig'; /** a print file that was let go or picked: the form fills itself from it (src/ui/Druckdatei.tsx) */ datei?: File; /** the same with a file that lies at the project already: its id there */ ablage?: string; /** the place for the file has the focus */ ausDatei?: boolean }
  | { kind: 'version'; projectId: string; versionId?: string }
  | { kind: 'abschliessen'; projectId: string }
  | { kind: 'projektDetail'; projectId: string; tab: 'meilensteine' | 'aufgaben' | 'versionen' | 'drucke' | 'dateien' | 'material' | 'werkzeuge' | 'notizen' | 'historie' }
  | { kind: 'hinweise' }
  | { kind: 'konto'; resetToken?: string; neu?: boolean; bestaetigen?: string }   // neu: open on „Neues Konto“ (unless an account is remembered here)
  | { kind: 'bereich' }
  | { kind: 'menue' }
  /** the place alone: search, own position, closes after the choice (src/ui/OrtBogen.tsx) */
  | { kind: 'ort' }
  | { kind: 'materialrat'; zweck?: import('./lib/materialrat').Zweck }   // which material for what (src/ui/Materialrat.tsx)
  | { kind: 'inseln'; archiv?: boolean; /** the templates instead: a click begins a project from one */ vorlagen?: boolean }   // (Runde 3) every project island at one glance (src/ui/AlleInseln.tsx)
  | { kind: 'jahrbuch'; /** the year it opens with; without one the newest that has something to show */ year?: number; /** the page it opens at */ seite?: 'bild' | 'momente' | 'statistik' }   // the book of the years and the picture of a year (src/ui/Jahrbuch.tsx)
  /** what is stored where, and the way to delete the account (src/ui/Datenschutz.tsx) */
  | { kind: 'datenschutz' } | { kind: 'werkstatt' }
  /** an appointment or a reminder (src/forms/TerminForm.tsx); `at`: the moment a new one starts with (ms) */
  | { kind: 'termin'; terminId?: string; at?: number; /** words already typed in „Neu“: its title */ titel?: string };

interface UiState { sheet?: SheetKind; commandOpen: boolean; drafts: Record<string, unknown>; toast?: { id: number; text: string; undo?: boolean; /** how many steps „Rückgängig“ still holds (only when more than one) */ steps?: number }; recent: string[]; spotlight?: { projectId: string; until: number } }

/** A print as it is planned. */
export type Druckplan = Omit<PrintJob, 'id' | 'status' | 'queueOrder'>;
/** What an action answers that can be refused: `error` is a sentence for the surface, `id` the print it made. */
export interface Antwort { ok: boolean; error?: string; id?: string }

export interface Store extends PersistedState {
  ui: UiState;
  // ui
  openSheet: (s: SheetKind) => void; closeSheet: () => void; setCommand: (open: boolean) => void;
  applyCloudState: (state: PersistedState) => void; applyLive: (state: PersistedState, /** another workshop is laid into the store: the steps of „Rückgängig“ belong to the one that was open */ andere?: boolean) => void;
  setDraft: (key: string, value: unknown) => void; clearDraft: (key: string) => void; toast: (text: string) => void; undo: () => void;
  pauseUndo: (id: number, paused: boolean) => void;
  // settings / data mgmt
  setSettings: (patch: Partial<Settings>) => void; setLocation: (loc: Settings['location']) => void; setWeather: (w: WeatherCache) => void;
  resetDemo: () => void; exportJson: () => string; importJson: (text: string, mode?: 'ersetzen' | 'hinzufuegen', /** files that were missing here and are stored again (old number -> new address): put into the entries that name them */ neu?: Map<string, string>) => { ok: boolean; error?: string; added?: number };
  // projects
  upsertProject: (p: Project) => void; deleteProject: (pid: string) => void; duplicateProject: (pid: string) => string;
  toggleFavorite: (pid: string) => void; setProgress: (pid: string, progress: number, manual?: boolean) => void; setStage: (pid: string, stage: Project['stage']) => void;
  addHistory: (pid: string, type: HistoryType, title: string, detail?: string, draftKey?: string) => void;
  setMilestone: (pid: string, mid: string, patch: Partial<Milestone>) => void; addMilestone: (pid: string, title: string) => void; moveMilestone: (pid: string, mid: string, dir: -1 | 1) => void;
  addVersion: (pid: string, v: Omit<Version, 'id' | 'createdAt'>) => void; setVersionStatus: (pid: string, vid: string, status: VersionStatus) => void; updateVersion: (pid: string, vid: string, patch: Partial<Version>) => void;
  setNotes: (pid: string, notes: string) => void; addExperience: (pid: string, text: string) => void; addFile: (pid: string, f: Project['files'][number]) => void;
  /** Umzug eines eingebetteten Fotos in eine Datei auf dem Server (src/lib/live.ts): ersetzt nur, wenn das Bild noch dasselbe ist. */
  moveFilePicture: (pid: string, fid: string, from: string, to: string, size: number) => void;
  setRequiredSpool: (pid: string, spoolId: string, grams: number) => void;
  archiveProject: (pid: string, result: string, lessons: string[], /** keep it as a template as well: one step, taken back together */ alsVorlage?: boolean) => void; projectFromTemplate: (pid: string) => string;
  /** „Wieder öffnen“: an archived project runs again (station and progress as before the closing, its report goes; undo brings both back). */
  reopenProject: (pid: string) => void;
  // tasks
  addTask: (t: Omit<Task, 'id' | 'createdAt' | 'order' | 'done'>, draftKey?: string) => void; postponeTask: (id: string) => void;
  toggleTask: (tid: string) => void; skipTask: (tid: string) => void; moveTask: (tid: string, dir: -1 | 1) => void; deleteTask: (tid: string) => void;
  // appointments and reminders (src/forms/TerminForm.tsx)
  upsertTermin: (a: Appointment) => void; deleteTermin: (aid: string) => void; /** a reminder is done: it leaves the day */ tickTermin: (aid: string) => void;
  // prints
  /** Into the queue; its grams are held back on its spools. Give either `parts` (a print with several spools) or `spoolId` + `gramsPlanned`. Answers the id. */
  enqueuePrint: (p: Druckplan) => string;
  /** The same, and it runs at once, ahead of the queue ("Gleich starten"). `startedAt`: it runs since then. */
  /** `id`: the print of the printer has one of its own (druckId, src/lib/unbekannterDruck.ts): two devices enter one print, not two */
  planAndStart: (p: Druckplan, startedAt?: string, id?: string) => Antwort; startReported: (prid: string, g: Meldedruck) => Antwort; muteReported: (marke: string) => void;
  /** A print that is over already ("War schon fertig"): booked in one step, with its own end, duration and grams per spool. */
  enterPastPrint: (n: Nachtrag) => Antwort;
  /** Ein Druck von außen (aus der Liste der Bambu-Cloud) kommt in den Eingang; gebucht wird dabei nichts. */
  /** `id`: a job of the cloud has one of its own (auftragId, src/lib/unbekannterDruck.ts): taken over on two devices it is one print */ importPrint: (p: Omit<PrintJob, 'id' | 'queueOrder'> & { id?: string }) => void; startNextPrint: (printerId: string) => void; movePrint: (prid: string, dir: -1 | 1) => void;
  /** A waiting print leaves the queue; a running one ends as cancelled: `gramsUsed` (what it had used by then) leaves the spool, the printer gets the elapsed hours, the project a line in its history. */
  cancelPrint: (prid: string, gramsUsed?: Verbrauch, extra?: Buchungszusatz) => void;
  /** Change a WAITING print (name, kind, printer, version, time, grams, spool): the reservation moves with it. */
  updatePrint: (prid: string, patch: Pick<PrintJob, 'name' | 'kind' | 'printerId' | 'versionId' | 'spoolId' | 'estimatedMinutes' | 'gramsPlanned' | 'parts'>) => void;
  /** A RUNNING print: when it really began, how long it takes (its end and the question for the result follow). */
  correctStart: (prid: string, patch: { startedAt?: string; minutes?: number }) => Antwort;
  /** "Rolle gewechselt": from now on the rest of a RUNNING print comes from another spool. `from` may be left out while one spool feeds it; `grams`: what the old one gave (else the proposal of wechselVorschlag). Booked is everything at the end. */
  switchSpool: (prid: string, change: { from?: string; to?: string; grams?: number }) => Antwort;
  finishPrint: (prid: string, result: PrintJob['result'], gramsUsed?: Verbrauch, extra?: Buchungszusatz) => void;
  /** A print that is over, said right afterwards: the difference goes to spools and printer, the project's line follows. */
  correctPrint: (prid: string, a: Druckangaben) => Antwort;
  /** Out of the workshop, with everything it did: grams, hours, its line, what it moved in its project. */
  removePrint: (prid: string) => Antwort; tickPrints: (now: number) => void;
  // spools & devices
  upsertSpool: (s: Spool) => void; deleteSpool: (sid: string) => void; bookConsumption: (sid: string, grams: number, note?: string) => void; markDried: (sid: string) => void;
  /** (Runde 3, Material) a drying begins: one open task of kind 'trocknung' that names the spool; a second one for the same spool is refused. */
  startDrying: (sid: string, profile: { temp: number; hours: number }) => void;
  /** (Runde 3, Material) „Rolle aufgebraucht“: out of lists and selects, kept for its prints. `on` false puts it back. */
  retireSpool: (sid: string, on?: boolean) => void;
  assignSlot: (deviceId: string, index: number, spoolId?: string) => void; /** out of its slot, back to its storage place */ takeOut: (spoolId: string) => void; toggleMaintenance: (deviceId: string, mid: string) => void;
  upsertDevice: (d: Device) => void; deleteDevice: (deviceId: string) => { ok: boolean; error?: string }; deleteMaintenance: (deviceId: string, mid: string) => void;
  removeFile: (pid: string, fid: string) => void; deleteShopping: (sid: string) => void;
  toggleShopping: (sid: string) => void; addShopping: (s: Omit<ShoppingItem, 'id' | 'done'>) => void;
  assignPrint: (prid: string, projectId: string) => void; setProjectTools: (pid: string, toolIds: string[]) => void; setToolStatus: (toolId: string, status: Device['status']) => void;
  restoreProject: (pid: string) => void; purgeProject: (pid: string, journalKey?: string | null) => void; setTemplate: (pid: string, on: boolean) => void;
  addEnergy: (e: Omit<EnergyEntry, 'id'>) => void; deleteEnergy: (eid: string) => void;
  ignorePrint: (prid: string, on: boolean) => void; projectFromPrint: (prid: string) => string; setWaitReason: (prid: string, reason?: string) => void;
  touchRecent: (id: string) => void; spotlight: (projectId: string) => void; addMaintenance: (deviceId: string, title: string, dueIso: string, extra?: Pick<MaintenanceItem, 'url' | 'everyDays' | 'note'>) => void; setMaintenance: (deviceId: string, mid: string, patch: Partial<Pick<MaintenanceItem, 'note' | 'title' | 'due' | 'url' | 'everyDays'>>) => void; addTasks: (pid: string, titles: string[], kind?: Task['kind']) => void;
}

const touch = (p: Project): Project => ({ ...p, updatedAt: nowIso() });
const ev = (type: HistoryType, title: string, detail?: string): HistoryEvent => ({ id: id('h'), at: nowIso(), type, title, detail });

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === 'object') as T[]) : []);
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
/** A part of an entry (a step of the history, a version …) as every page can draw it: a field that must be a text and is none goes, and so does
 *  every object nobody knows (one such value from another member stopped the page of that project in everybody's browser). */
const teil = <T extends object>(o: T, texte: string[], behalte: string[] = []): T => (Object.entries(o).some(([k, v]) => (texte.includes(k) ? v !== undefined && typeof v !== 'string' : v !== null && typeof v === 'object' && !behalte.includes(k)))
  ? Object.fromEntries(Object.entries(o).filter(([k, v]) => (texte.includes(k) ? typeof v === 'string' : v === null || typeof v !== 'object' || behalte.includes(k)))) as T : o);
/** A number one can reckon with. Beyond every real amount (also of milliseconds) it is none: one print with 1e308 g made „€ ∞“ of every sum it stands in. */
const istZahl = (v: unknown): v is number => typeof v === 'number' && Math.abs(v) <= 1e15;
/** The optional fields of an entry by their type: one of the wrong type goes (an object as `openedAt` broke the sheet of that spool, one as `price` made NaN of the costs). An entry without a fault stays the same object. */
const passend = <T extends object>(o: T, f: { text?: readonly string[]; zahl?: readonly string[]; wahr?: readonly string[]; /** a day or a moment ('' is none) */ zeit?: readonly string[] }): T => {
  let neu: Record<string, unknown> | undefined; const alt = o as Record<string, unknown>;
  const pruefe = (keys: readonly string[] | undefined, gut: (v: unknown) => boolean) => { for (const k of keys ?? []) if (alt[k] !== undefined && !gut(alt[k])) delete (neu ??= { ...alt })[k]; };
  pruefe(f.text, (v) => typeof v === 'string'); pruefe(f.zahl, istZahl); pruefe(f.wahr, (v) => typeof v === 'boolean'); pruefe(f.zeit, (v) => v === '' || !!datumLesen(v));
  return (neu ?? o) as T;
};
const FELDER = {
  print: { text: ['projectId', 'versionId', 'printerId', 'spoolId', 'kind', 'status', 'waitReason'], zeit: ['startedAt', 'finishedAt', 'bookedAt', 'takenAt'], zahl: ['gramsUsed'], wahr: ['booked', 'resultDue', 'imported', 'ignored'] },
  projekt: { text: ['archivedAt', 'deletedAt', 'templateOf', 'difficultyReason'], zeit: ['plannedStart', 'plannedEnd'], zahl: ['priority', 'difficulty', 'plannedHours'], wahr: ['isTemplate', 'progressManual'] },
  aufgabe: { text: ['projectId', 'deviceId', 'kind'], zeit: ['createdAt', 'due', 'doneAt', 'driedBefore'], wahr: ['done', 'skipped'] },
  rolle: { text: ['emptiedAt', 'profile', 'notes', 'bambuUid'], zeit: ['openedAt', 'lastDriedAt', 'weighedAt', 'drawnAt', 'heldAt'], zahl: ['price'] },
  einkauf: { text: ['projectId'], zahl: ['price'], wahr: ['done', 'auto'] },
  strom: { text: ['at', 'projectId', 'source', 'note'], zahl: ['wh', 'pricePerKwh'] },
  einstellung: { text: ['userName', 'defaultPrinterId'], zahl: ['pvKwp', 'pricePerKwh', 'printerWatts', 'parallax'], wahr: ['showQuote', 'bambuSpoolSync'] },
} as const;
const worte = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const opt = (v: unknown) => (typeof v === 'string' ? v : undefined);
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const DEVICE_STATES = ['bereit', 'druckt', 'wartung', 'offline', 'trocknet', 'verfügbar', 'im Einsatz', 'fehlt'];
const DRUCKSTAENDE: readonly string[] = ['geplant', 'wartend', 'läuft', 'fertig', 'fehlgeschlagen', 'abgebrochen'];
/** A date that says more than when: with one, a project lies in the archive or in the bin, a spool is put away. That stays true when the date itself is none that can be drawn. */
const seit = (v: string | undefined, sonst: string | undefined) => (v ? datumLesen(v) ?? sonst : v);
/** The date of an entry that is shown with one: '' (read "–") where there is none to draw. A missing one stays missing, or every old entry would count as changed here. */
const am = (v: unknown) => (v === undefined ? undefined : datumLesen(v) ?? '') as string;
/** More hours than any printer has: 100 years. */
const STUNDEN_HOECHSTENS = 876_000;
const num = (v: unknown, fallback = 0) => (istZahl(v) ? v : fallback);
/** Bilder nur als eingebettete Bilddaten: eine fremde Adresse würde beim Anzeigen von jedem Browser abgerufen. */
const IMAGE_DATA = /^data:image\/(jpeg|png|webp|gif|avif);base64,/;
const FILE_URL = /^\/api\/files\/[a-f0-9]{32}$/; // Datei auf dem eigenen Server
const imageData = (v: unknown) => (typeof v === 'string' && (IMAGE_DATA.test(v) || FILE_URL.test(v)) ? v : undefined);
const fileUrl = (v: unknown) => (typeof v === 'string' && FILE_URL.test(v) ? v : undefined);
// A link on the shopping list: http(s) only and at most 2000 characters, exactly what the server stores (`checkItem`). Anything else is left
// out here already: the server refuses the whole batch for one such entry, and the workshop would stop saving until the entry is gone.
const httpUrl = (v: unknown) => (typeof v === 'string' && /^https?:\/\//i.test(v) && v.length <= 2000 ? v : undefined);
// The link to buy a spool again is typed by hand and may still miss its "https://" (the form only opens http and https). It stays as it
// was typed, unless it names another scheme.
const linktext = (v: unknown) => (typeof v === 'string' && v.length <= 2000 && !/^\s*(?!https?:)[a-z][a-z0-9+.-]*:(?!\d)/i.test(v) ? v : undefined);
/** The slots of an AMS: whole numbers from 1, each one once, and the id of a spool or nothing. */
const slotsLesen = (v: unknown): Device['slots'] => { if (!Array.isArray(v)) return undefined; const da = new Set<number>(); return arr<{ index: number; spoolId?: string }>(v).filter((x) => Number.isInteger(x.index) && x.index >= 1 && x.index <= 99 && !da.has(x.index) && !!da.add(x.index)).map((x) => (x.spoolId === undefined || okId(x.spoolId) ? x : { index: x.index })); };
// A spool colour is written into the page as a `background` style. Only a plain hex colour may get there (the colour picker and the list of
// manufacturer colours give nothing else): with `url(https://…)` in it, every browser that shows the spool would call that foreign address.
const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const hexColor = (v: unknown, fallback: string) => (typeof v === 'string' && HEX_COLOR.test(v) ? v : fallback);
// An entry without a usable id (1 to 80 characters, as the server checks it) would stop the whole workshop from saving: the lists the app
// filters drop it, the four others are the user's own notes and get a new id instead.
const okId = (v: unknown): v is string => typeof v === 'string' && v.length >= 1 && v.length <= 80;
const withId = <T extends { id: string }>(list: T[], prefix: string): T[] => list.map((x) => (okId(x.id) ? x : { ...x, id: id(prefix) }));
/** The parts of a project (a line of its history, a version …) without an id get one from their project and place, so every browser of the workshop gives the same: a made-up one would be another entry for each of them when two people's changes are merged. */
const teilId = <T extends { id: string }>(list: T[], prefix: string): T[] => list.map((x, i) => (typeof x.id === 'string' && x.id ? x : { ...x, id: `${prefix}${i}` }));
// The place of the weather: a full one (name and both coordinates) stays as it is, anything else is "no place chosen" - never a name with made-up coordinates.
const place = (v: unknown): Settings['location'] => { const l = (v && typeof v === 'object' ? v : {}) as Partial<Settings['location']>; return typeof l.name === 'string' && l.name.trim() !== '' && typeof l.lat === 'number' && Number.isFinite(l.lat) && typeof l.lon === 'number' && Number.isFinite(l.lon) ? { name: l.name, lat: l.lat, lon: l.lon, tz: str(l.tz) } : NO_PLACE; };
const DEFAULT_ISLAND: Project['island'] = { kind: 'bibliothek', libraryId: 'werkstatt', frame: { ratio: 'quer', offsetX: 0, offsetY: 0, zoom: 1, style: 'holz' } };
// An entry nested deeper than the server takes (32 levels: MAX_DEPTH in server/workshops.js, `zuTief` in src/lib/sicherung.ts, the same
// count; the deepest the app writes has 4) is left out like one without a usable id: JSON.stringify gives up on it, and with it saving,
// sending and exporting the whole workshop. Level by level, never by a function that calls itself. A workshop without one stays the same object.
const zuTief = (v: unknown, max = 32): boolean => { let lage: object[] = v !== null && typeof v === 'object' ? [v] : []; for (let t = 1; lage.length; t++) { if (t > max) return true; const next: object[] = []; for (const x of lage) for (const y of Array.isArray(x) ? x : Object.values(x)) if (y !== null && typeof y === 'object') next.push(y); lage = next; } return false; };
const ohneTiefe = <T extends object>(o: T): T => (zuTief(o, 33) ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v.filter((x) => !zuTief(x)) : zuTief(v) ? undefined : v])) as T : o);
/** Fremde Daten (Import, Konto, alter Speicher) so ergänzen, dass die Oberfläche nie auf fehlende Felder trifft. */
export function normalizeState(j: Partial<PersistedState> | null | undefined, /** all devices, when `j` holds only the changed ones (normalizeOver) */ geraete?: readonly Device[]): Omit<PersistedState, 'weather'> {
  const o = ohneTiefe((j ?? {}) as Partial<PersistedState>);
  // (what the app itself wrote into the storage place of a spool before 31.12.2026: ortLesen, src/lib/rollenort.ts)
  const alleGeraete = arr<Device>(geraete ?? o.devices), altorte = slottexte(alleGeraete.map((d) => ({ name: str(d.name, 'Gerät'), slots: slotsLesen(d.slots) }))), wolke = alleGeraete.some((d) => !!opt(d.bambuId));
  const projects = arr<Project>(o.projects).filter((p) => okId(p.id)).map((p) => passend(p, FELDER.projekt)).map((p) => ({
    ...p, priority: p.priority ?? 2, difficulty: p.difficulty ?? 2, name: str(p.name, 'Ohne Namen'), description: str(p.description), type: str(p.type, 'Sonstiges / Universal'), areas: arr<string>(undefined).concat(Array.isArray(p.areas) ? p.areas.filter((x) => typeof x === 'string') : []), tags: Array.isArray(p.tags) ? p.tags.filter((x) => typeof x === 'string') : [],
    stage: (STAGES.includes(p.stage) ? p.stage : 'Idee') as Project['stage'], progress: clamp(num(p.progress), 0, 100), favorite: !!p.favorite, createdAt: datumLesen(p.createdAt) ?? datumLesen(p.updatedAt) ?? nowIso(), updatedAt: datumLesen(p.updatedAt) ?? datumLesen(p.createdAt) ?? nowIso(), archivedAt: seit(p.archivedAt, datumLesen(p.updatedAt) ?? datumLesen(p.createdAt) ?? nowIso()), deletedAt: seit(p.deletedAt, datumLesen(p.updatedAt) ?? datumLesen(p.createdAt) ?? nowIso()),
    island: p.island && typeof p.island === 'object' && typeof p.island.libraryId === 'string' ? { ...DEFAULT_ISLAND, ...p.island, photoDataUrl: imageData(p.island.photoDataUrl), kind: (p.island.kind === 'eigenes' && imageData(p.island.photoDataUrl) ? 'eigenes' : 'bibliothek') as Project['island']['kind'], frame: { ...DEFAULT_ISLAND.frame, ...(p.island.frame ?? {}) } } : DEFAULT_ISLAND,
    milestones: teilId(arr<Milestone>(p.milestones), `${p.id}-ms`).map((m) => ({ ...teil(m, []), title: str(m.title, 'Meilenstein') })), versions: teilId(arr<Version>(p.versions), `${p.id}-v`).map((v) => ({ ...teil(v, ['notes', 'dims', 'material', 'settings', 'status', 'createdAt'], ['changes']), createdAt: am(v.createdAt), label: str(v.label, 'Version'), changes: worte(v.changes) })), files: teilId(arr<Project['files'][number]>(p.files), `${p.id}-f`).map((f) => ({ ...teil(f, ['kind', 'createdAt']), createdAt: am(f.createdAt), name: str(f.name, 'Datei'), dataUrl: imageData(f.dataUrl), url: fileUrl(f.url), size: num(f.size, -1) >= 0 ? f.size : undefined, geschnitten: (f.geschnitten as unknown) === true || undefined })), notes: str(p.notes), experiences: Array.isArray(p.experiences) ? p.experiences.filter((x) => typeof x === 'string') : [],
    history: teilId(arr<HistoryEvent>(p.history), `${p.id}-h`).map((h) => ({ ...teil(h, ['at', 'type', 'detail']), at: am(h.at), title: str(h.title, 'Eintrag') })), requiredSpools: arr<{ spoolId: string; grams: number }>(p.requiredSpools).map((r) => ({ ...teil(r, ['spoolId']), grams: Math.max(0, num(r.grams)) })), toolIds: Array.isArray(p.toolIds) ? p.toolIds.filter((x) => typeof x === 'string') : undefined,
    modelUrl: httpUrl(p.modelUrl), modelLicence: typeof p.modelLicence === 'string' && p.modelLicence.trim() ? p.modelLicence.slice(0, 200) : undefined,
    beforeArchive: p.beforeArchive && typeof p.beforeArchive === 'object' && STAGES.includes(p.beforeArchive.stage) && p.beforeArchive.stage !== 'Abgeschlossen' ? { stage: p.beforeArchive.stage, progress: clamp(num(p.beforeArchive.progress), 0, 100) } : undefined,
  }));
  const devices = arr<Device>(o.devices).filter((d) => okId(d.id)).map((d) => ({ ...passend(d, { zeit: ['hoursSetAt'] }), name: str(d.name, 'Gerät'), model: str(d.model), location: str(d.location), kind: (['drucker', 'ams', 'trockner', 'werkzeug'].includes(d.kind) ? d.kind : 'werkzeug') as DeviceKind, status: (DEVICE_STATES.includes(d.status) ? d.status : ['drucker', 'ams', 'trockner'].includes(d.kind) ? 'bereit' : 'verfügbar') as Device['status'], nozzle: opt(d.nozzle), notes: opt(d.notes), parentId: opt(d.parentId), bambuId: opt(d.bambuId), wattage: typeof d.wattage === 'number' && d.wattage >= 0 && d.wattage <= 100_000 ? d.wattage : undefined, hoursTotal: clamp(num(d.hoursTotal), 0, STUNDEN_HOECHSTENS), maintenance: arr<Device['maintenance'][number]>(d.maintenance).filter((m) => typeof m.id === 'string').map((m) => ({ ...m, title: str(m.title, 'Wartung'), due: datumLesen(m.due) ?? nowIso(), done: !!m.done, doneAt: datumLesen(m.doneAt), note: typeof m.note === 'string' ? m.note.slice(0, 200) : undefined, url: httpUrl(m.url), everyDays: typeof m.everyDays === 'number' && m.everyDays > 0 && m.everyDays < 3660 ? Math.round(m.everyDays) : undefined })), maintenanceUrl: httpUrl(d.maintenanceUrl), slots: slotsLesen(d.slots) }));
  const spools = arr<Spool>(o.spools).filter((x) => okId(x.id)).map((x) => passend(x, FELDER.rolle)).map((x) => ({ ...x, label: str(x.label, 'Rolle'), material: str(x.material, 'PLA'), brand: str(x.brand), colorName: str(x.colorName), colorHex: hexColor(x.colorHex, '#888888'), emptiedAt: seit(x.emptiedAt, x.drawnAt || x.weighedAt || x.openedAt || nowIso()), tray: undefined, ...ortLesen(str(x.location), opt(x.tray)?.slice(0, 80) || undefined, { slots: altorte, bambu: wolke || !!opt(x.bambuUid) }), reorderUrl: linktext(x.reorderUrl), price: x.price !== undefined && x.price >= 0 ? x.price : undefined, initialGrams: Math.max(1, num(x.initialGrams, 1000)), remainingGrams: Math.max(0, num(x.remainingGrams)), reservedGrams: Math.max(0, num(x.reservedGrams)),
    ...(x.handBookings === undefined ? {} : { handBookings: arr<NonNullable<Spool['handBookings']>[number]>(x.handBookings).filter((b) => b && okId(b.id) && typeof b.at === 'string' && num(b.grams) > 0).map((b) => ({ id: b.id, at: am(b.at), grams: b.grams, ...(typeof b.note === 'string' && b.note ? { note: b.note } : {}) })) }) }));
  const prints = arr<PrintJob>(o.prints).filter((x) => okId(x.id)).map((x) => passend(x, FELDER.print)).map((x) => ({ ...x, printerId: x.printerId ?? '', kind: x.kind ?? 'final', status: DRUCKSTAENDE.includes(x.status) ? x.status : x.finishedAt ? 'fertig' as const : 'wartend' as const, name: str(x.name, 'Druck'), estimatedMinutes: clamp(num(x.estimatedMinutes, 60), 1, DAUER_HOECHSTENS), gramsPlanned: Math.max(0, num(x.gramsPlanned)), queueOrder: num(x.queueOrder), result: x.result && ['erfolg', 'fehldruck', 'nacharbeit'].includes(x.result) ? x.result : undefined, material: typeof x.material === 'string' && x.material ? x.material.slice(0, 60) : undefined, eurPerKg: istZahl(x.eurPerKg) && x.eurPerKg >= 0 ? x.eurPerKg : undefined, watts: istZahl(x.watts) && x.watts > 0 ? x.watts : undefined, notes: opt(x.notes), parts: teileLesen(x.parts), reasons: gruendeLesen(x.reasons), moved: bewegt(x.moved) }));
  return {
    version: 1, seededAt: typeof o.seededAt === 'string' ? o.seededAt : undefined, projects, devices, spools, prints,
    tasks: arr<Task>(o.tasks).filter((t) => okId(t.id)).map((t) => passend(t, FELDER.aufgabe)).map((t) => ({ ...t, done: !!t.done, title: str(t.title, 'Aufgabe'), order: num(t.order), kind: t.kind ?? 'allgemein', spoolId: typeof t.spoolId === 'string' ? t.spoolId : undefined })),
    reports: withId(arr<ArchiveReport>(o.reports), 'r').map((r) => ({ ...teil(r, ['result', 'completedAt', 'projectId'], ['lessons', 'versionsUsed']), completedAt: am(r.completedAt), result: str(r.result), printsTotal: num(r.printsTotal), printsFailed: num(r.printsFailed), gramsUsed: num(r.gramsUsed), hours: num(r.hours), costEur: num(r.costEur), lessons: worte(r.lessons), versionsUsed: worte(r.versionsUsed) })),
    appointments: withId(arr<PersistedState['appointments'][number]>(o.appointments).filter((a) => typeof a.at === 'string'), 'a').map((a) => ({ ...a, at: am(a.at), title: str(a.title, 'Termin'), kind: a.kind === 'erinnerung' ? 'erinnerung' as const : 'termin' as const, allDay: a.allDay === true ? true : undefined, projectId: opt(a.projectId), doneAt: datumLesen(a.doneAt) })), shopping: withId(arr<ShoppingItem>(o.shopping), 'sh').map((x) => passend(x, FELDER.einkauf)).map((x) => ({ ...x, done: !!x.done, doneAt: datumLesen(x.doneAt), title: str(x.title, 'Eintrag'), qty: str(x.qty, '1'), url: httpUrl(x.url), spoolId: typeof x.spoolId === 'string' ? x.spoolId : undefined })),
    settings: { ...DEFAULT_SETTINGS, ...(o.settings && typeof o.settings === 'object' ? passend(o.settings, FELDER.einstellung) : {}), preferredMaterials: worte(o.settings?.preferredMaterials), parallax: clamp(num(o.settings?.parallax, 1), 0, 1.5), notifications: oneOf<NonNullable<Settings['notifications']>>(o.settings?.notifications, ['alle', 'wichtig', 'aus'], 'alle'), location: place(o.settings?.location), theme: oneOf(o.settings?.theme, ['auto', 'hell', 'dunkel'], DEFAULT_SETTINGS.theme), motion: oneOf(o.settings?.motion, ['auto', 'reduziert', 'voll'], DEFAULT_SETTINGS.motion), season: o.settings?.season === undefined ? undefined : oneOf<NonNullable<Settings['season']>>(o.settings.season, ['auto', 'fruehling', 'sommer', 'herbst', 'winter'], 'auto') /* (nobody chose one: it stays out, as a new workshop has it; filled in here, the settings read otherwise than they were stored) */, firstStepsHidden: o.settings?.firstStepsHidden === true ? true : undefined, bambuStumm: stummLesen(o.settings?.bambuStumm) }, energy: withId(arr<EnergyEntry>(o.energy), 'e').map((x) => passend(x, FELDER.strom)).filter((x) => x.at !== undefined && x.wh !== undefined).map((x) => (datumLesen(x.at) ? x : { ...x, at: '' })).map((x) => (x.pricePerKwh === undefined || !x.source ? { ...x, pricePerKwh: x.pricePerKwh ?? DEFAULT_SETTINGS.pricePerKwh, source: x.source ?? 'schaetzung' } : x)),
  };
}

/**
 * The same as `normalizeState`, for a state that is mostly made of entries the store holds already (a change of another member: one
 * entry of thousands). Those went through here before and stay the same OBJECTS, and a list without any change stays the same list:
 * nothing is checked, drawn, reckoned or compared again for them. After six years that is the difference between 3 MB and one entry.
 */
const LISTEN = ['projects', 'devices', 'spools', 'tasks', 'prints', 'reports', 'appointments', 'shopping', 'energy'] as const;
export function normalizeOver(j: PersistedState, cur: PersistedState): PersistedState {
  type E = { id: string }; const alt = {} as Record<string, Set<unknown>>; const neu: Record<string, unknown> = { ...j };
  for (const k of LISTEN) { alt[k] = new Set<unknown>((cur[k] ?? []) as unknown[]); const l = j[k] as unknown; if (Array.isArray(l)) neu[k] = l.filter((x) => !alt[k].has(x)); }
  const n = normalizeState(neu, j.devices); const out = n as unknown as Record<string, unknown>;
  for (const k of LISTEN) {
    const l = j[k] as unknown; if (!Array.isArray(l)) continue;
    const fresh = n[k] as unknown as E[]; const have = cur[k] as unknown as E[] | undefined;
    const byId = new Map(fresh.map((x) => [x.id, x])); const list: E[] = [];
    for (const x of l) { if (alt[k].has(x)) list.push(x as E); else { const y = byId.get((x as E | null)?.id ?? ''); if (y) list.push(y); } }
    out[k] = have && have.length === list.length && list.every((x, i) => x === have[i]) ? have : list;
  }
  if (j.settings && j.settings === cur.settings) out.settings = cur.settings;
  return n;
}

/** The checksum the record of the sync keeps of each entry (`Meta.hashes`, src/lib/live.ts). */
export const pruefsumme = (str: string): string => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return `${(h >>> 0).toString(36)}.${str.length}`; };
/**
 * What `normalizeState` rewrites while the stored workshop is read is no change of this browser. The record of the sync beside it
 * holds the checksum of every entry as it was agreed, and that is the text it was stored with. Where the stored text (`roh`) still has
 * that checksum and only the reading made another text of it (`gelesen`), the record takes the checksum of what was read; an entry the
 * reading dropped leaves the record. Without this the next sync took each such entry for changed here: it stayed as a whole against
 * a newer one from the account (a booking of another device was gone), and a dropped one was deleted there for everybody.
 * Answers the record as it has to stand now, or null when nothing of it changes.
 */
export function belegNachLesen(beleg: string | null, roh: Partial<PersistedState>, gelesen: Partial<PersistedState>): string | null {
  if (beleg === null) return null;
  // (first what the reading changed at all, mostly nothing: the record can be large and is only read for those)
  const anders: [k: string, war: string, ist: string | undefined][] = []; const eintrag = (k: string, war: unknown, ist: unknown) => { const a = JSON.stringify(war), b = ist === undefined ? undefined : JSON.stringify(ist); if (a !== b) anders.push([k, a, b]); };
  for (const coll of LISTEN) {
    const l = roh[coll] as unknown; if (!Array.isArray(l)) continue; const nach = new Map(((gelesen[coll] ?? []) as { id: string }[]).map((x) => [x.id, x]));
    for (const x of l as ({ id?: unknown } | null)[]) if (typeof x?.id === 'string') eintrag(`${coll}/${x.id}`, x, nach.get(x.id));
  }
  let meta: { userId?: unknown; hashes?: Record<string, string> } | null; try { meta = JSON.parse(beleg); } catch { return null; }
  const hashes = meta?.hashes; if (!meta || !hashes || typeof hashes !== 'object') return null;
  if (roh.settings && typeof roh.settings === 'object' && meta.userId) eintrag(`settings/u${String(meta.userId)}`, roh.settings, gelesen.settings);
  let neu = false;
  // (another checksum: changed here before it was stored, that one waits to be sent as ever)
  for (const [k, war, ist] of anders) if (Object.hasOwn(hashes, k) && pruefsumme(war) === hashes[k]) { if (ist === undefined) delete hashes[k]; else hashes[k] = pruefsumme(ist); neu = true; }
  return neu ? JSON.stringify(meta) : null;
}

export function suggestedProgress(p: Project): number {
  const ms = p.milestones.filter((m) => !m.skipped);
  if (ms.length === 0) return p.progress;
  return Math.round((ms.filter((m) => m.done).length / ms.length) * 100);
}

// ---- the workshop in the browser's storage (src/lib/speicher.ts: written only when something stored changed, a large workshop not with every letter) ----
let quotaWarned = 0;
/** The last write of the store did not reach the browser's storage (full). src/lib/live.ts then keeps no record of what is synced: an old stored copy next to a fresh record would be sent as own changes at the next start. */
export let storeWriteFailed = false;
/** How what two windows (or a window and the note another one left, src/lib/live.ts `layIn`) made of the same entry is laid together. */
export const fensterRegeln: Pick<Traeger, 'eintrag' | 'passt'> = {
  eintrag: (base, mine, theirs, coll, prints) => merge3(base, mine, theirs, { coll, ...(coll && prints ? countedBy(prints, coll, String((mine ?? theirs)?.id), base) : {}) }).value,
  passt: (coll, x, prints, drucke) => { const t = touchedBy(drucke); return coll === 'spools' ? (t.spools.has(String(x.id)) ? settleSpool(x, prints) : x) : t.printers.has(String(x.id)) ? settlePrinter(x, prints) : x; },
};
const speicher = werkstattSpeicher({
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => localStorage.setItem(k, v),
  remove: (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
  has: (k) => { try { return Object.hasOwn(localStorage, k); } catch { return false; } },
  later: (fn, ms) => (typeof document !== 'undefined' && document.visibilityState === 'hidden' ? fn() : setTimeout(fn, ms)),   // (a hidden tab does not let a change wait: its clock hardly runs)
  now: () => performance.now(),
  // a full storage never stops the action that runs: it is said, with the way to what helps (Einstellungen, „Speicher“)
  result: (ok) => {
    storeWriteFailed = !ok; if (ok || Date.now() - quotaWarned <= 60_000) return; quotaWarned = Date.now();
    setTimeout(() => { const n = offer(ohneAbgleich() ? 'Speicher des Browsers ist voll: Neues geht beim Schließen verloren.' : 'Deine Werkstatt liegt im Konto. Für die Kopie ohne Netz ist in diesem Browser kein Platz.', 'Was tun?', () => { dropNotice(n); useStore.getState().openSheet({ kind: 'einstellungen', focus: 'speicher' }); }); }, 0);
  },
  ...fensterRegeln,
  fremd: (text) => anderesFenster(text),
  ...(isDemo ? {} : { beleg: '3druckwerkbank:live', frei: () => ohneAbgleich() }),
});
/** Another window wrote the shared text: read it if no account keeps the windows in step (src/lib/cloud.ts knows, and sets this). */
let anderesFenster: (text: string) => boolean = () => false, ohneAbgleich: () => boolean = () => true;
export const setAnderesFenster = (fn: (text: string) => boolean, ohne: () => boolean) => { anderesFenster = fn; ohneAbgleich = ohne; };
/**
 * The record of the sync, always the one that belongs to the workshop in THIS window (src/lib/speicher.ts, `beleg`). Never read or
 * write the key 3druckwerkbank:live next to this: another window may have put its own there.
 */
export const abgleichBeleg = { lies: () => speicher.beleg, setze: (text: string | null) => speicher.setzeBeleg(text), kopie: () => speicher.kopie, verdeckt: () => speicher.verdeckt, verdraengt: () => speicher.verdraengt, geschrieben: () => speicher.geschrieben };
/** Writes now what still waits (before the storage is read elsewhere, before the sync keeps its record). `nochmal`: try again after space was made. */
export const flushStore = (nochmal = false) => speicher.flush(nochmal);
if (typeof window !== 'undefined' && typeof document !== 'undefined') { window.addEventListener('pagehide', () => flushStore(true)); window.addEventListener('wb:sichern', () => flushStore()); /* src/ui/ErrorBoundary.tsx */ document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushStore(true); }); }

/** What a print moved in its project (PrintJob.moved), from foreign data. */
const bewegt = (v: unknown): PrintJob['moved'] => { if (!v || typeof v !== 'object') return undefined; const m = v as Record<string, unknown>, st = (x: unknown) => (STAGES.includes(x as Project['stage']) ? (x as Project['stage']) : undefined), from = st(m.from), to = st(m.to), milestones = worte(m.milestones); return from || milestones.length ? { ...(from && to ? { from, to } : {}), ...(milestones.length ? { milestones } : {}) } : undefined; };
let gewandelt = false; // what was read is not what stands in the storage (the islands below): the next change writes it, whatever it is
let ebenGelesen: [roh: Partial<PersistedState>, gelesen: Partial<PersistedState>] | null = null; // the stored workshop and what the reading made of it, until the record beside it has heard of it (`belegNachLesen`)
export const useStore = create<Store>()(
  persist(
    (set, get) => {
      const updProject = (pid: string, fn: (p: Project) => Project) => set((s) => ({ projects: s.projects.map((p) => (p.id === pid ? touch(fn(p)) : p)) }));
      // the numbers of a project's report, the same reckoning the opened project shows (src/lib/buchung.ts) ...
      const berichtZahlen = (pid: string) => { const s = get(), b = projektbilanz(pid, s.prints, s.spools, s.devices, s.settings); return { printsTotal: b.prints, printsFailed: b.failed, printsCancelled: b.cancelled, gramsUsed: Math.round(b.grams * 10) / 10, hours: Math.round(b.hours * 60) / 60, costEur: b.costEur }; };
      // ... and again when a print that still ran at the closing ends (closing lets it run on): the archive knew nothing of it
      const berichtNach = (pid: string) => { const s = get(); if (!s.projects.find((p) => p.id === pid)?.archivedAt || !s.reports.some((r) => r.projectId === pid)) return; const z = berichtZahlen(pid), last = s.reports.find((r) => r.projectId === pid); set({ reports: s.reports.map((r) => (r === last ? { ...r, ...z } : r)) }); };
      const updSpool = (sid: string, fn: (sp: Spool) => Spool) => set((s) => ({ spools: s.spools.map((sp) => (sp.id === sid ? fn(sp) : sp)) }));
      const updDevice = (did: string, fn: (d: Device) => Device) => set((s) => ({ devices: s.devices.map((d) => (d.id === did ? fn(d) : d)) }));
      // ---- prints: every action says what the print was and what it is, the reckoning moves spools and printer (src/lib/druckbuchung.ts) ----
      const setzeDruck = (vor: PrintJob | undefined, nach: PrintJob | undefined): PrintJob | undefined => {
        let pr: PrintJob | undefined;
        set((s) => { const b = buche(vor, nach, s, stempel()), alle = b.andere.length ? s.prints.map((x) => b.andere.find((y) => y.id === x.id) ?? x) : s.prints; pr = b.print; return { prints: !nach ? alle.filter((x) => x.id !== vor?.id) : vor ? alle.map((x) => (x.id === nach.id ? (b.print as PrintJob) : x)) : [...alle, b.print as PrintJob], spools: b.spools, devices: b.devices }; });
        return pr;
      };
      /** The project follows its print: station and milestones, with one line each. Answers what was moved, so that it can be taken back. */
      const bewege = (pid: string, b: Bewegung): PrintJob['moved'] => {
        const war = get().projects.find((x) => x.id === pid); if (!war || (!b.stage && !b.meilensteine.length)) return undefined;
        const ids = new Set(b.meilensteine.map((m) => m.id)), letzter = b.meilensteine[b.meilensteine.length - 1], davor = b.meilensteine.slice(0, -1);
        updProject(pid, (p) => { const np = { ...p, ...(b.stage ? { stage: b.stage } : {}), milestones: ids.size ? p.milestones.map((m) => (ids.has(m.id) ? { ...m, done: true, skipped: false } : m)) : p.milestones };
          return { ...np, progress: p.progressManual || !ids.size ? p.progress : suggestedProgress(np), history: [...(b.stage ? [ev('entscheidung', `Station: ${b.stage}`)] : []), ...(letzter ? [ev('meilenstein', `Meilenstein erreicht: ${letzter.title}`, davor.length ? `Damit auch: ${davor.map((m) => m.title).join(', ')}` : undefined)] : []), ...p.history] }; });
        return { ...(b.stage ? { from: war.stage, to: b.stage } : {}), ...(ids.size ? { milestones: [...ids] } : {}) };
      };
      /**
       * … and back again: only what still stands as the print left it (a station or a tick set by hand since is the person's word), and
       * only what no other print of the project has reached as well: that one takes it over, so that taking IT back later is right too.
       */
      const bewegeZurueck = (pr: PrintJob) => { const b = zurueckNach(pr, get().prints), m = b?.zurueck; if (b?.erbe) set((s) => ({ prints: s.prints.map((x) => (x.id === b.erbe?.id ? b.erbe : x)) }));
        if (!pr.projectId || !m) return; const ids = new Set(m.milestones);
        updProject(pr.projectId, (p) => { if (p.archivedAt) return p; const zurueckAuf = m.from && p.stage === m.to ? m.from : undefined, milestones = p.milestones.map((x) => (ids.has(x.id) && x.done ? { ...x, done: false } : x)), np = { ...p, milestones, ...(zurueckAuf ? { stage: zurueckAuf } : {}) };
          const zeilen = [...(zurueckAuf ? [`Station: ${m.to}`] : []), ...p.milestones.filter((x) => ids.has(x.id)).map((x) => `Meilenstein erreicht: ${x.title}`)];
          const history = p.history.filter((h) => { const i = zeilen.indexOf(h.title); if (i >= 0) zeilen.splice(i, 1); return i < 0; });
          return { ...np, history, progress: p.progressManual || !ids.size ? p.progress : suggestedProgress(np) }; }); };
      const druckZeile = (p: PrintJob) => (h: HistoryEvent) => zeilentitel(h.title) === verlaufszeile(p).title && Math.abs(Date.parse(h.at) - Date.parse(p.finishedAt ?? '')) < 5000;
      const offeneAufgabe = (p: PrintJob) => { const a = aufgabeNachDruck(p) ?? aufgabeNachDruck({ ...p, reasons: undefined }); return (t: Task) => !!a && t.projectId === p.projectId && !t.done && !t.skipped && t.title === a.title; };
      /** What a result leaves in the project of the print: the line with the END of the print, not of the booking (the diary pairs the two by that time), the task, the step forward. */
      const nachErgebnis = (pr: PrintJob) => {
        const pid = pr.projectId; if (!pid || !get().projects.some((x) => x.id === pid)) return;
        const z = verlaufszeile(pr), a = aufgabeNachDruck(pr); updProject(pid, (x) => ({ ...x, history: [{ ...ev(z.type, z.title, z.detail), at: pr.finishedAt ?? nowIso() }, ...x.history] }));
        if (a) get().addTask({ projectId: pid, ...a });
        schrittNach(pr); berichtNach(pid);
      };
      const schrittNach = (pr: PrintJob) => { const pj = get().projects.find((x) => x.id === pr.projectId); if (!pj || pr.status !== 'fertig') return; const moved = bewege(pj.id, bewegungNachDruck(pj, pr, get().prints)); if (moved) set((s) => ({ prints: s.prints.map((x) => (x.id === pr.id ? { ...x, moved } : x)) })); };
      /** The spools and the amount of a plan: `parts` where they fit the two old fields (or those are missing), else the old fields (a copy of a print with another spool laid over it). */
      const plan = (p: { spoolId?: string; gramsPlanned?: number; parts?: PrintPart[] }) => mitTeilen(p.parts?.length && p.spoolId === undefined && !p.gramsPlanned ? p.parts : teileVon({ spoolId: p.spoolId, gramsPlanned: p.gramsPlanned, parts: p.parts }));
      const nein = (error: string): Antwort => ({ ok: false, error }), ZU_LANG = 'Die Dauer ist zu lang. Höchstens 30 Tage.';
      const drucker = (did: string) => get().devices.find((d) => d.id === did && d.kind === 'drucker');
      const weggelegt = (ids: string[]) => get().spools.find((x) => ids.includes(x.id) && x.emptiedAt);
      const ersterDruck = () => (get().prints.some((o) => o.booked) ? {} : { bookedAt: nowIso() });
      let toastN = 0;
      // Löschen und Abbrechen lassen sich einige Sekunden lang zurücknehmen: der Stand davor wird als Ganzes gemerkt (unveränderliche Listen, also nur Verweise)
      const UNDO_KEYS = ['projects', 'devices', 'spools', 'tasks', 'prints', 'reports', 'appointments', 'shopping', 'settings', 'energy', 'seededAt'] as const;
      // (Runde 3) a small stack instead of one snapshot: each step keeps what it changed itself (src/lib/rueckgaengig.ts) and goes back alone.
      // The steps live as long as a hint with „Rückgängig“ is up; each new step and each step taken back gives the hint its time again.
      let undoStack: Schritt[] = []; let undoDepth = 0;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      let started = 0, remaining = 0;
      const startTimer = (id: number) => {
        started = performance.now();
        timeout = setTimeout(() => {
          if (id !== toastN) return;
          timeout = undefined;
          undoStack = [];
          if (get().ui.toast?.id === id) set(s => ({ ui: { ...s.ui, toast: undefined } }));
        }, remaining);
      };
      const showToast = (text: string, ms = 3200, undo = false) => {
        clearTimeout(timeout);
        if (!undo) undoStack = [];
        const id = ++toastN;
        remaining = ms;
        startTimer(id);
        set(s => ({ ui: { ...s.ui, toast: { id, text, undo: undo || undefined, ...(undo && undoStack.length > 1 ? { steps: undoStack.length } : {}) } } }));
        return id;
      };
      // another workshop (or none) comes into the store: a row deleted in the one before must not come back into this one
      const forgetSteps = () => { undoStack = []; if (!get().ui.toast?.undo) return; clearTimeout(timeout); timeout = undefined; toastN += 1; set((s) => ({ ui: { ...s.ui, toast: undefined } })); };
      const undoable = <T,>(label: string, fn: () => T): T => {
        if (undoDepth > 0) return fn();
        const before = get(); const data: Record<string, unknown> = {}; for (const k of UNDO_KEYS) data[k] = before[k];
        undoDepth += 1; let r: T; try { r = fn(); } finally { undoDepth -= 1; }
        const after = get(); const teile = unterschied(UNDO_KEYS, data, after as unknown as Record<string, unknown>); if (!teile.length) return r; // nichts geändert (z. B. abgelehnt)
        undoStack = merke(undoStack, { label, teile, drafts: [before.ui.drafts, after.ui.drafts] });
        showToast(label, 8000, true);
        return r;
      };
      const api: Store = {
        ...(isDemo ? makeSeed() : makeEmptySeed()),
        ui: { commandOpen: false, drafts: {}, recent: [] },

        openSheet: (sheet) => set((s) => ({ ui: { ...s.ui, sheet } })),
        closeSheet: () => set((s) => ({ ui: { ...s.ui, sheet: undefined } })),
        setCommand: (commandOpen) => set((s) => ({ ui: { ...s.ui, commandOpen } })),
        setDraft: (key, value) => set((s) => ({ ui: { ...s.ui, drafts: { ...s.ui.drafts, [key]: value } } })),
        clearDraft: (key) => set((s) => { const drafts = { ...s.ui.drafts }; delete drafts[key]; return { ui: { ...s.ui, drafts } }; }),
        toast: (text) => { showToast(text); },
        pauseUndo: (id, paused) => {
          if (id !== toastN || !get().ui.toast?.undo) return;
          if (paused && timeout !== undefined) {
            clearTimeout(timeout);
            timeout = undefined;
            remaining = Math.max(0, remaining - (performance.now() - started));
          } else if (!paused && timeout === undefined) startTimer(id);
        },
        // Rückgängig: gilt nur, solange der Hinweis mit dem Knopf sichtbar ist
        // The newest step goes back first; „Rückgängig“ again takes the one before. Each step restores only its own entries, and only
        // while they are as it left them (own edits, another member's change over the live channel): otherwise it would throw those
        // away, and the live sync would send the old state to everybody as an own change. Then the step is dropped and that is said.
        undo: () => { const t = get().ui.toast; if (!t?.undo || !undoStack.length) return;
          const step = undoStack[undoStack.length - 1]; undoStack = undoStack.slice(0, -1);
          const patch = zurueck(step, get() as unknown as Record<string, unknown>);
          // (drafts the action took away come back with it: an import or an emptied workshop drops the form drafts, a purged project its own)
          if (patch) set((s) => ({ ...(patch as Partial<PersistedState>), ui: { ...s.ui, toast: undefined, drafts: (step.drafts && entwuerfeZurueck(step.drafts[0], step.drafts[1], s.ui.drafts)) ?? s.ui.drafts } }));
          showToast(nachSatz(!!patch, undoStack), undoStack.length ? 8000 : 3200, undoStack.length > 0); },
        setLocation: (location) => set((s) => ({ settings: { ...s.settings, location }, weather: undefined })),

        setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
        // "Aktualisieren" (Wetter.tsx, MWetter.tsx) asks again by handing in the forecast dated 1970: the date of the data stays, only the last try is forgotten
        setWeather: (weather) => set((s) => ({ weather: s.weather && new Date(weather.fetchedAt).getTime() === 0 && new Date(s.weather.fetchedAt).getTime() !== 0 ? { ...s.weather, triedAt: weather.fetchedAt } : weather })),
        resetDemo: () => {
          const seed = isDemo ? makeSeed() : makeEmptySeed();
          // „Meine Werkstatt“ leeren: eigene Geräte, Werkzeuge und Einstellungen bleiben, nur Belegung und Status werden zurückgesetzt
          const keep = isDemo ? {} : { settings: get().settings, devices: get().devices.map((d) => ({ ...d, status: d.kind === 'werkzeug' ? d.status : ('bereit' as const), slots: d.slots?.map((sl) => ({ index: sl.index })) })) };
          // (the spare parts of the devices live in the drafts and are in no export: they stay, form drafts go)
          set({ ...seed, ...keep, weather: get().weather, ui: { commandOpen: false, drafts: bleibendeEntwuerfe(get().ui.drafts), recent: [] } });
        },
        exportJson: () => {
          const s = get();
          const data: PersistedState = { version: 1, seededAt: s.seededAt, projects: s.projects, devices: s.devices, spools: s.spools, tasks: s.tasks, prints: s.prints, reports: s.reports, appointments: s.appointments, shopping: s.shopping, settings: s.settings, energy: s.energy };
          // (the file names its workshop, so an import can warn before the example replaces the own workshop: src/lib/sicherung.ts)
          return JSON.stringify({ ...data, bereich: isDemo ? 'beispiel' : 'meine-werkstatt' }, null, 2);
        },
        // Live-Abgleich: Daten ersetzen, die Oberfläche (offene Panels, Entwürfe) bleibt unberührt
        applyLive: (j, andere) => { if (andere) forgetSteps(); set((s) => normalizeOver(j, s)); if (andere) flushStore(); /* (another workshop: its predecessor does not stay in the storage a moment longer) */ },   // (entries that did not change stay the same objects: src/lib/live.ts hands in the whole workshop for one foreign change)
        applyCloudState: (j) => { forgetSteps(); set((s) => ({ ...normalizeState(j), ui: { ...s.ui, sheet: s.ui.sheet && ['konto', 'einstellungen', 'bereich', 'ueber'].includes(s.ui.sheet.kind) ? s.ui.sheet : undefined } })); flushStore(); },
        importJson: (text, mode = 'ersetzen', neu = new Map()) => {
          try {
            const j = JSON.parse(text);
            if (!j || j.version !== 1 || !Array.isArray(j.projects)) return { ok: false, error: 'Das ist keine Sicherung der 3Druckwerkbank.' };
            if (mode === 'hinzufuegen') {
              // zusammenführen: nur Einträge, deren Kennung es noch nicht gibt; Einstellungen bleiben
              const n = normalizeState(j); const cur = get(); let added = 0;
              const join = <T extends { id: string }>(have: T[], more: T[]) => { const ids = new Set(have.map((x) => x.id)); const extra = more.filter((x) => !ids.has(x.id)); added += extra.length; return [...flicken(have, neu), ...extra]; }; const ergaenzt = davonHier(cur, neu);
              const next = { projects: join(cur.projects, n.projects), devices: join(cur.devices, n.devices), spools: join(cur.spools, n.spools), tasks: join(cur.tasks, n.tasks), prints: join(cur.prints, n.prints), reports: join(cur.reports, n.reports), appointments: join(cur.appointments, n.appointments), shopping: join(cur.shopping, n.shopping), energy: join(cur.energy ?? [], n.energy ?? []) };
              // (what a spool holds back and whether a printer is busy follows from ALL prints now: those of the file that are new here, and those here the file does not know)
              next.spools = next.spools.map((x) => settleSpool(x as unknown as Entry, next.prints) as unknown as Spool); next.devices = next.devices.map((x) => (x.kind === 'drucker' ? settlePrinter(x as unknown as Entry, next.prints) as unknown as Device : x));
              if (added || ergaenzt) set(next);   // nothing new: nothing is touched, so there is nothing to take back either
              return { ok: true, added: added + ergaenzt };
            }
            set((s) => ({ ...normalizeState(j), ui: { ...s.ui, sheet: undefined, drafts: bleibendeEntwuerfe(s.ui.drafts) } }));
            return { ok: true };
          } catch (e) { return { ok: false, error: e instanceof SyntaxError ? 'Die Datei lässt sich nicht lesen. Ist es eine Sicherung der 3Druckwerkbank?' : (e as Error).message }; }
        },

        upsertProject: (p) => set((s) => {
          const exists = s.projects.some((x) => x.id === p.id);
          const np = touch(exists ? p : { ...p, history: [ev('angelegt', 'Projekt angelegt'), ...p.history] });
          return { projects: exists ? s.projects.map((x) => (x.id === p.id ? np : x)) : [np, ...s.projects] };
        }),
        deleteProject: (pid) => { for (const pr of get().prints) if (pr.projectId === pid && (pr.status === 'wartend' || pr.status === 'geplant')) get().cancelPrint(pr.id); updProject(pid, (p) => ({ ...p, deletedAt: nowIso() })); },
        restoreProject: (pid) => updProject(pid, (p) => ({ ...p, deletedAt: undefined, history: [ev('entscheidung', 'Aus dem Papierkorb wiederhergestellt'), ...p.history] })),
        purgeProject: (pid, journalKey = journalDraftKey(pid)) => {
          if (taskDraftKey(pid) in get().ui.drafts) get().clearDraft(taskDraftKey(pid));
          if (journalKey?.startsWith(journalDraftKey(pid)) && journalKey in get().ui.drafts) get().clearDraft(journalKey);
          // offene Drucke des Projekts abbrechen (gibt Reservierungen frei), fertige wandern ohne Projekt in den Eingang
          for (const pr of get().prints) if (pr.projectId === pid && (pr.status === 'wartend' || pr.status === 'läuft' || pr.status === 'geplant')) get().cancelPrint(pr.id);
          set((s) => ({ projects: s.projects.filter((p) => p.id !== pid), tasks: s.tasks.filter((t) => t.projectId !== pid), reports: s.reports.filter((r) => r.projectId !== pid), prints: s.prints.filter((p) => p.projectId !== pid || p.status === 'fertig' || (p.gramsUsed ?? 0) > 0).map((p) => (p.projectId === pid ? { ...p, projectId: undefined, ...(p.status === 'fertig' ? { imported: true } : {}) } : p)) }));   // (a cancelled print that took filament stays too: the spool and the statistics know it)
        },
        setTemplate: (pid, on) => { updProject(pid, (p) => ({ ...p, isTemplate: on, history: on ? [ev('entscheidung', 'Als Vorlage gespeichert'), ...p.history] : p.history })); if (on) get().toast('Als Vorlage gespeichert'); },
        addEnergy: (e) => set((s) => ({ energy: [{ ...e, id: id('e') }, ...(s.energy ?? [])] })),
        deleteEnergy: (eid) => set((s) => ({ energy: (s.energy ?? []).filter((x) => x.id !== eid) })),
        ignorePrint: (prid, on) => set((s) => ({ prints: s.prints.map((p) => (p.id === prid ? { ...p, ignored: on } : p)) })),
        projectFromPrint: (prid) => {
          const pr = get().prints.find((x) => x.id === prid); if (!pr) return ''; const nid = id('p');
          const name = pr.name.replace(/\.(gcode|3mf|stl)$/i, '').replace(/_/g, ' ');
          const p: Project = { id: nid, name, description: `Aus importiertem Druck „${pr.name}“ angelegt.`, type: 'Sonstiges / Universal', areas: [], tags: [], priority: 2, difficulty: 2, stage: 'Druck', progress: 50, favorite: false, createdAt: nowIso(), updatedAt: nowIso(), island: { kind: 'bibliothek', libraryId: 'werkstatt', frame: { ratio: 'quer', offsetX: 0, offsetY: 0, zoom: 1, style: 'holz' } }, milestones: ['Idee', 'Konstruktion', 'Testdruck', 'Anpassen', 'Finaldruck', 'Fertig'].map((t, i) => ({ id: id('ms'), title: t, done: i < 3, order: i })), versions: [], files: [], notes: '', experiences: [], history: [ev('angelegt', 'Projekt aus Druck erstellt', pr.name)], requiredSpools: [] };
          set((s) => ({ projects: [p, ...s.projects], prints: s.prints.map((x) => (x.id === prid ? { ...x, projectId: nid, imported: false } : x)) }));
          get().toast('Neues Projekt aus Druck erstellt'); return nid;
        },
        setWaitReason: (prid, reason) => set((s) => ({ prints: s.prints.map((p) => (p.id === prid ? { ...p, waitReason: reason } : p)) })),
        touchRecent: (rid) => set((s) => ({ ui: { ...s.ui, recent: [rid, ...s.ui.recent.filter((x) => x !== rid)].slice(0, 20) } })),
        spotlight: (projectId) => set((s) => ({ ui: { ...s.ui, spotlight: { projectId, until: Date.now() + 2600 } } })),
        addMaintenance: (deviceId, title, dueIso, extra) => updDevice(deviceId, (d) => ({ ...d, maintenance: [...d.maintenance, { id: id('m'), title, due: dueIso, done: false, ...(extra?.url ? { url: httpUrl(extra.url) } : {}), ...(extra?.everyDays ? { everyDays: extra.everyDays } : {}), ...(extra?.note ? { note: extra.note } : {}) }] })),
        setMaintenance: (deviceId, mid, patch) => updDevice(deviceId, (d) => ({ ...d, maintenance: d.maintenance.map((m) => (m.id === mid ? { ...m, ...patch, ...('url' in patch ? { url: httpUrl(patch.url) } : {}) } : m)) })),
        addTasks: (pid, titles, kind = 'allgemein') => set((s) => ({ tasks: [...s.tasks, ...titles.map((title, i) => ({ id: id('t'), projectId: pid, title, done: false, kind, order: s.tasks.length + i, createdAt: nowIso() }))] })),
        duplicateProject: (pid) => {
          const src = get().projects.find((p) => p.id === pid); if (!src) return '';
          const nid = id('p');
          const copy: Project = { ...src, id: nid, name: `${src.name} (Kopie)`, favorite: false, isTemplate: false, deletedAt: undefined, plannedStart: undefined, plannedEnd: undefined, createdAt: nowIso(), updatedAt: nowIso(), archivedAt: undefined, beforeArchive: undefined, stage: 'Idee', progress: 0, progressManual: false,
            milestones: src.milestones.map((m) => ({ ...m, id: id('ms'), done: false, skipped: false })), versions: [], files: [], history: [ev('angelegt', `Dupliziert aus „${src.name}“`)], requiredSpools: [] };
          set((s) => ({ projects: [copy, ...s.projects] }));
          return nid;
        },
        toggleFavorite: (pid) => updProject(pid, (p) => ({ ...p, favorite: !p.favorite })),
        setProgress: (pid, progress, manual = true) => updProject(pid, (p) => ({ ...p, progress: clamp(Math.round(progress), 0, 100), progressManual: manual })),
        // (an archived project keeps „Abgeschlossen“ until it is opened again: reopenProject)
        setStage: (pid, stage) => { if (get().projects.some((p) => p.id === pid && (p.archivedAt || p.stage === stage))) return; updProject(pid, (p) => ({ ...p, stage, history: [ev('entscheidung', `Station: ${stage}`), ...p.history] })); },
        addHistory: (pid, type, title, detail, draftKey) => set((s) => {
          const project = s.projects.find(p => p.id === pid);
          if (!project) return s;
          // A project may have been closed elsewhere while a draft was open. Keep that draft for later.
          if (draftKey !== undefined && (!draftKey.startsWith(journalDraftKey(pid)) || type !== 'notiz' ||
            !title.trim() || project.archivedAt || project.deletedAt)) return s;
          const next = touch({ ...project, history: [ev(type, title, detail), ...project.history] });
          const projects = s.projects.map(p => p === project ? next : p);
          if (!draftKey || !(draftKey in s.ui.drafts)) return { projects };
          const drafts = { ...s.ui.drafts };
          delete drafts[draftKey];
          return { projects, ui: { ...s.ui, drafts } };
        }),
        setMilestone: (pid, mid, patch) => updProject(pid, (p) => {
          const milestones = p.milestones.map((m) => (m.id === mid ? { ...m, ...patch } : m));
          const m = milestones.find((x) => x.id === mid); if (!m) return p;
          const np = { ...p, milestones };
          const hist = patch.done ? [ev('meilenstein', `Meilenstein erreicht: ${m.title}`), ...p.history] : patch.skipped ? [ev('entscheidung', `Meilenstein übersprungen: ${m.title}`), ...p.history] : p.history;
          return { ...np, history: hist, progress: p.progressManual ? p.progress : suggestedProgress(np) };
        }),
        addMilestone: (pid, title) => updProject(pid, (p) => ({ ...p, milestones: [...p.milestones, { id: id('ms'), title, done: false, order: p.milestones.length }] })),
        moveMilestone: (pid, mid, dir) => updProject(pid, (p) => {
          const arr = [...p.milestones].sort((a, b) => a.order - b.order);
          const i = arr.findIndex((m) => m.id === mid); const j = i + dir;
          if (i < 0 || j < 0 || j >= arr.length) return p;
          [arr[i], arr[j]] = [arr[j], arr[i]];
          return { ...p, milestones: arr.map((m, k) => ({ ...m, order: k })) };
        }),
        addVersion: (pid, v) => updProject(pid, (p) => {
          const nv: Version = { ...v, id: id('v'), createdAt: nowIso() };
          const versions = v.status === 'aktuell' ? p.versions.map((x) => (x.status === 'aktuell' ? { ...x, status: 'verworfen' as VersionStatus } : x)) : p.versions;
          return { ...p, versions: [...versions, nv], history: [ev('version', `Version ${nv.label} angelegt`, nv.changes.join(', ')), ...p.history] };
        }),
        setVersionStatus: (pid, vid, status) => updProject(pid, (p) => {
          const versions = p.versions.map((v) => {
            if (v.id === vid) return { ...v, status };
            if ((status === 'aktuell' || status === 'beste' || status === 'final') && v.status === status) return { ...v, status: 'verworfen' as VersionStatus };
            return v;
          });
          const v = p.versions.find((x) => x.id === vid);
          return { ...p, versions, history: v ? [ev('entscheidung', `${v.label} als „${status}“ markiert`), ...p.history] : p.history };
        }),
        updateVersion: (pid, vid, patch) => updProject(pid, (p) => ({ ...p, versions: p.versions.map((v) => (v.id === vid ? { ...v, ...patch } : v)) })),
        setNotes: (pid, notes) => updProject(pid, (p) => ({ ...p, notes })),
        addExperience: (pid, text) => updProject(pid, (p) => ({ ...p, experiences: [...p.experiences, text], history: [ev('erfahrung', text), ...p.history] })),
        addFile: (pid, f) => updProject(pid, (p) => ({ ...p, files: [f, ...p.files] })),
        // kein `touch`: der Umzug ist keine Bearbeitung, das Projekt soll nicht als „zuletzt geändert“ nach oben rücken
        moveFilePicture: (pid, fid, from, to, size) => { if (!FILE_URL.test(to)) return; set((s) => ({ projects: s.projects.map((p) => (p.id === pid && p.files.some((f) => f.id === fid && f.dataUrl === from) ? { ...p, files: p.files.map((f) => (f.id === fid && f.dataUrl === from ? { ...f, dataUrl: to, size } : f)) } : p)) })); },
        setRequiredSpool: (pid, spoolId, grams) => updProject(pid, (p) => ({ ...p, requiredSpools: grams <= 0 ? p.requiredSpools.filter((r) => r.spoolId !== spoolId) : p.requiredSpools.some((r) => r.spoolId === spoolId) ? p.requiredSpools.map((r) => (r.spoolId === spoolId ? { ...r, grams } : r)) : [...p.requiredSpools, { spoolId, grams }] })),
        archiveProject: (pid, result, lessons, alsVorlage) => {
          const s = get(); const p = s.projects.find((x) => x.id === pid); if (!p) return;
          for (const pr of s.prints) if (pr.projectId === pid && (pr.status === 'wartend' || pr.status === 'geplant')) get().cancelPrint(pr.id);
          // the same reckoning the opened project shows while it runs (src/lib/buchung.ts): hours as printed, energy by the wattage of each printer, cancelled prints with their grams
          const report: ArchiveReport = { id: id('r'), projectId: pid, completedAt: nowIso(), result, versionsUsed: p.versions.filter((v) => v.status !== 'verworfen').map((v) => v.label), ...berichtZahlen(pid), lessons };
          set((st) => ({ reports: [report, ...st.reports], projects: st.projects.map((x) => (x.id === pid ? touch({ ...x, stage: 'Abgeschlossen', progress: 100, archivedAt: nowIso(), beforeArchive: x.stage === 'Abgeschlossen' ? x.beforeArchive : { stage: x.stage, progress: x.progress }, experiences: [...x.experiences, ...lessons], ...(alsVorlage ? { isTemplate: true } : {}), history: [...(alsVorlage ? [ev('entscheidung', 'Als Vorlage gespeichert')] : []), ev('abgeschlossen', 'Projekt abgeschlossen', result), ...x.history] }) : x)) }));
        },
        // The way back from the archive. Station: the one from before the closing (projects closed before 12/2026 carry none: the last
        // station their history names, else „Qualität“, the last one before „Abgeschlossen“). Progress: from the milestones again,
        // unless it was set by hand or there are none - then the value from before. The report of the closing goes: the project is
        // not finished any more, the next closing writes a new one (what was learned stays in the experiences and in the history).
        reopenProject: (pid) => {
          const p = get().projects.find((x) => x.id === pid); if (!p || !p.archivedAt) return;
          const named = p.history.map((h) => (h.type === 'entscheidung' && h.title.startsWith('Station: ') ? h.title.slice(9) : '')).find((t) => t && t !== 'Abgeschlossen' && (STAGES as string[]).includes(t)) as Project['stage'] | undefined;
          const stage: Project['stage'] = p.beforeArchive?.stage ?? named ?? 'Qualität';
          const np: Project = { ...p, archivedAt: undefined, beforeArchive: undefined, stage, history: [ev('entscheidung', 'Projekt wieder geöffnet', `Station: ${stage}`), ...p.history] };
          const progress = p.progressManual || !np.milestones.some((m) => !m.skipped) ? p.beforeArchive?.progress ?? p.progress : suggestedProgress(np);
          set((s) => ({ projects: s.projects.map((x) => (x.id === pid ? touch({ ...np, progress }) : x)), reports: s.reports.filter((r) => r.projectId !== pid) }));
        },
        projectFromTemplate: (pid) => {
          const src = get().projects.find((p) => p.id === pid); if (!src) return ''; const nid = id('p');
          const copy: Project = { ...src, id: nid, name: `${src.name} (neu)`, favorite: false, isTemplate: false, deletedAt: undefined, plannedStart: undefined, plannedEnd: undefined, createdAt: nowIso(), updatedAt: nowIso(), archivedAt: undefined, beforeArchive: undefined, stage: 'Idee', progress: 0, progressManual: false, templateOf: src.id,
            milestones: src.milestones.map((m) => ({ ...m, id: id('ms'), done: false, skipped: false })), versions: [], files: [], notes: src.notes, experiences: [], history: [ev('angelegt', `Aus Vorlage „${src.name}“ angelegt`)], requiredSpools: [] };
          set((s) => ({ projects: [copy, ...s.projects] })); get().toast('Neues Projekt aus Vorlage angelegt'); return nid;
        },

        addTask: (t, draftKey) => set((s) => {
          const tasks = [...s.tasks, { ...t, id: id('t'), done: false, createdAt: nowIso(), order: s.tasks.length }];
          if (!draftKey || !(draftKey in s.ui.drafts)) return { tasks };
          const drafts = { ...s.ui.drafts };
          delete drafts[draftKey];
          return { tasks, ui: { ...s.ui, drafts } };
        }),
        // (Runde 3, Material) a ticked drying is noted on its spool; taking the tick back gives the spool its earlier date (hake in lib/aufgabentat.ts)
        toggleTask: (tid) => set((s) => hake(s, tid, nowIso())),
        skipTask: (tid) => set((s) => ({ tasks: s.tasks.map((t) => (t.id === tid ? { ...t, skipped: !t.skipped, done: false } : t)) })),
        // (30.12., Heute) „Auf morgen“: the task stays open and gets tomorrow 9:00 as its date; it is not skipped
        // (a drying is never moved: its date is the end of the drying on the spool; then nothing is set and no hint appears)
        postponeTask: (tid) => set((s) => { const tasks = aufMorgen(s.tasks, tid, new Date()); return tasks === s.tasks ? {} : { tasks }; }),
        moveTask: (tid, dir) => set((s) => {
          // swap with the neighbour in the same project: the list on screen shows one project only
          const all = [...s.tasks].sort((a, b) => a.order - b.order); const me = all.find((t) => t.id === tid); if (!me) return {};
          const own = all.filter((t) => t.projectId === me.projectId); const other = own[own.indexOf(me) + dir]; if (!other) return {};
          const a = all.indexOf(me), b = all.indexOf(other); [all[a], all[b]] = [all[b], all[a]]; return { tasks: all.map((t, k) => ({ ...t, order: k })) };
        }),
        deleteTask: (tid) => set((s) => ({ tasks: s.tasks.filter((t) => t.id !== tid) })),

        upsertTermin: (a) => set((s) => ({ appointments: s.appointments.some((x) => x.id === a.id) ? s.appointments.map((x) => (x.id === a.id ? a : x)) : [...s.appointments, a] })),
        deleteTermin: (aid) => set((s) => ({ appointments: s.appointments.filter((x) => x.id !== aid) })),
        tickTermin: (aid) => set((s) => ({ appointments: s.appointments.map((x) => (x.id === aid ? { ...x, doneAt: nowIso() } : x)) })),

        importPrint: (p) => { if (p.id && get().prints.some((x) => x.id === p.id)) { get().toast('Dieser Druck ist schon eingetragen'); return; } set((s) => ({ prints: [...s.prints, { ...p, id: p.id ?? id('pr'), queueOrder: 0 }] })); get().toast('Der Druck liegt im Eingang der Druckwelt'); },
        enqueuePrint: (p) => {
          const nid = id('pr');
          setzeDruck(undefined, { ...p, ...plan(p), estimatedMinutes: clamp(p.estimatedMinutes, 1, DAUER_HOECHSTENS), id: nid, status: 'wartend', queueOrder: Math.max(0, ...get().prints.filter((x) => x.status === 'wartend' || x.status === 'läuft').map((x) => x.queueOrder + 1)) });
          if (p.projectId) get().addHistory(p.projectId, 'druck', `${p.kind === 'test' ? 'Testdruck' : 'Finaldruck'} geplant: ${p.name}`);
          return nid;
        },
        planAndStart: (p, startedAt, eigene) => {
          const d = drucker(p.printerId), s = plan(p), leer = weggelegt(rollenVon(s)), ab = Date.parse(startedAt ?? nowIso());
          if (!d) return nein('Diesen Drucker gibt es nicht mehr.');
          if (eigene && get().prints.some((x) => x.id === eigene)) return nein('Dieser Druck ist schon eingetragen.');
          if (get().prints.some((x) => x.printerId === d.id && x.status === 'läuft')) return nein(`Auf „${d.name}“ läuft schon ein Druck.`);
          if (leer) return nein(`„${leer.label}“ ist als aufgebraucht abgelegt. Wähle eine andere Rolle.`);
          if (!Number.isFinite(ab) || ab > Date.now() + 60_000) return nein('Der Start liegt in der Zukunft.');
          if (zuLang(p.estimatedMinutes)) return nein(ZU_LANG);
          const nid = eigene ?? id('pr'); setzeDruck(undefined, { ...p, ...s, id: nid, status: 'läuft', startedAt: new Date(Math.min(ab, Date.now())).toISOString(), estimatedMinutes: Math.max(1, p.estimatedMinutes), queueOrder: 0 });
          const pj = get().projects.find((x) => x.id === p.projectId); if (pj) bewege(pj.id, bewegungBeimStart(pj));
          return { ok: true, id: nid };
        },
        // a planned print that somebody started at the printer: it runs as the printer says (src/lib/unbekannterDruck.ts)
        startReported: (prid, g) => {
          const p = get().prints.find((x) => x.id === prid), d = drucker(g.printerId), nach = p && geplantGestartet(p, g, Date.now()), leer = nach && weggelegt(rollenVon(nach));
          if (!p || !nach || p.status !== 'wartend') return nein('Der Druck wartet nicht mehr.');
          if (!d) return nein('Diesen Drucker gibt es nicht mehr.');
          if (get().prints.some((x) => x.printerId === d.id && x.status === 'läuft')) return nein(`Auf „${d.name}“ läuft schon ein Druck.`);
          if (leer) return nein(`„${leer.label}“ ist als aufgebraucht abgelegt. Wähle eine andere Rolle.`);
          if (zuLang(nach.estimatedMinutes)) return nein(ZU_LANG);
          setzeDruck(p, nach); const pj = get().projects.find((x) => x.id === p.projectId); if (pj) bewege(pj.id, bewegungBeimStart(pj));
          return { ok: true, id: prid };
        },
        muteReported: (marke) => set((s) => ({ settings: { ...s.settings, bambuStumm: stummLesen([...(s.settings.bambuStumm ?? []), marke]) } })),
        enterPastPrint: (n) => {
          const d = drucker(n.printerId), ende = Date.parse(n.endedAt);
          if (!d) return nein('Diesen Drucker gibt es nicht mehr.');
          if (!Number.isFinite(ende)) return nein('Wann war der Druck fertig?');
          if (ende > Date.now() + 60_000) return nein('Das Ende liegt in der Zukunft.');
          if (!(n.minutes > 0)) return nein('Wie lange hat der Druck gedauert?');
          if (zuLang(n.minutes)) return nein(ZU_LANG);
          const nid = id('pr'), neu = nachgetragen({ ...n, endedAt: new Date(Math.min(ende, Date.now())).toISOString() }, nid), uhr = stempel();
          // (a device whose clock runs ahead: booked now, by the common clock, or a spool weighed later would not contain it)
          const pr = setzeDruck(undefined, { ...neu, takenAt: (neu.takenAt ?? '') > uhr ? uhr : neu.takenAt, ...ersterDruck() }); if (pr) nachErgebnis(pr);
          return { ok: true, id: nid };
        },
        startNextPrint: (printerId) => {
          if (!drucker(printerId) || get().prints.some((p) => p.printerId === printerId && p.status === 'läuft')) return;
          const next = get().prints.filter((p) => p.printerId === printerId && p.status === 'wartend').sort((a, b) => a.queueOrder - b.queueOrder)[0];
          if (!next || weggelegt(rollenVon(next))) return;   // (its spool was put away as used up: the plan says so and offers another one, src/lib/druckplan.ts ROLLE_WEG)
          setzeDruck(next, { ...next, status: 'läuft', startedAt: nowIso(), waitReason: undefined });
          const pj = get().projects.find((x) => x.id === next.projectId); if (pj) bewege(pj.id, bewegungBeimStart(pj));
        },
        correctStart: (prid, { startedAt, minutes }) => {
          const p = get().prints.find((x) => x.id === prid), ab = startedAt === undefined ? undefined : Date.parse(startedAt);
          if (!p || p.status !== 'läuft') return nein('Der Druck läuft nicht mehr.');
          if (ab !== undefined && !Number.isFinite(ab)) return nein('Wann hat der Druck begonnen?');
          if (ab !== undefined && ab > Date.now() + 60_000) return nein('Der Start liegt in der Zukunft.');
          if (minutes !== undefined && !(minutes > 0)) return nein('Wie lange dauert der Druck?');
          if (zuLang(minutes)) return nein(ZU_LANG);
          const nach: PrintJob = { ...p, ...(ab === undefined ? {} : { startedAt: new Date(ab).toISOString() }), ...(minutes === undefined ? {} : { estimatedMinutes: Math.max(1, Math.round(minutes)) }) };
          setzeDruck(p, { ...nach, resultDue: Date.now() - Date.parse(nach.startedAt ?? '') >= nach.estimatedMinutes * 60_000 || undefined }); return { ok: true, id: prid };
        },
        switchSpool: (prid, { from, to, grams }) => {
          const p = get().prints.find((x) => x.id === prid), jetzt = p ? jetzigeTeile(p) : [], von = from ?? (jetzt.length === 1 ? jetzt[0].spoolId : undefined), neu = get().spools.find((x) => x.id === to);
          if (!p || p.status !== 'läuft') return nein('Der Druck läuft nicht mehr.');
          if (from === undefined && jetzt.length > 1) return nein('Welche Rolle hast du gewechselt?');
          if (!jetzt.some((x) => x.spoolId === von)) return nein('Diese Rolle ist nicht im Druck.');
          if (to !== undefined && !neu) return nein('Diese Rolle gibt es nicht mehr.');
          if (to === von) return nein('Diese Rolle ist schon eingelegt.');
          if (neu?.emptiedAt) return nein(`„${neu.label}“ ist als aufgebraucht abgelegt. Wähle eine andere Rolle.`);
          const now = Date.now(), genutzt = Number.isFinite(grams) && (grams as number) >= 0 ? (grams as number) : wechselVorschlag(p, von, get().spools, now).genutzt;
          setzeDruck(p, mitWechsel(p, von, to, genutzt, now)); return { ok: true, id: prid };
        },
        movePrint: (prid, dir) => set((s) => {
          const orders = verschoben(s.prints, prid, dir); if (!orders) return {};   // (past the next one on its printer or its spool, src/lib/reihe.ts)
          return { prints: s.prints.map((p) => (orders.has(p.id) ? { ...p, queueOrder: orders.get(p.id)! } : p)) };
        }),
        // A running print that is cancelled has used filament and printer time: the grams the user confirms leave the spool, the
        // printer gets the hours until now (src/lib/buchung.ts, druckEnde), the project a line in its history. A waiting print only leaves the queue.
        cancelPrint: (prid, gramsUsed, extra = {}) => {
          const p = get().prints.find((x) => x.id === prid); if (!p || p.booked || !(p.status === 'wartend' || p.status === 'läuft' || p.status === 'geplant')) return;
          if (p.status !== 'läuft') { setzeDruck(p, { ...p, status: 'abgebrochen', finishedAt: nowIso() }); return; }
          const now = Date.now(), pr = setzeDruck(p, beendet(p, 'abgebrochen', gramsUsed ?? 0, extra, druckEnde(p, now).finishedAt, now, stempel()));
          if (pr) nachErgebnis(pr);
        },
        updatePrint: (prid, patch) => {
          const p = get().prints.find((x) => x.id === prid); if (!p || p.booked || p.status !== 'wartend') return;
          // (the old reservations go back to their spools, the new ones are taken; the same spool: only the difference shows)
          setzeDruck(p, { ...p, name: patch.name, kind: patch.kind, printerId: patch.printerId, versionId: patch.versionId, estimatedMinutes: clamp(patch.estimatedMinutes, 1, DAUER_HOECHSTENS), ...plan(patch) });
        },
        finishPrint: (prid, result, gramsUsed, extra = {}) => {
          const p = get().prints.find((x) => x.id === prid); if (!p || p.booked || p.status !== 'läuft' || !result) return;
          // the end is when the estimated time ran out, not when the result is booked (often the next morning); the printer worked until then, a failed print booked early only until now
          const now = Date.now(), pr = setzeDruck(p, { ...beendet(p, result, gramsUsed, extra, druckEnde(p, now).finishedAt, now, stempel()), ...ersterDruck() });
          if (pr) nachErgebnis(pr);
        },
        correctPrint: (prid, a) => {
          const p = get().prints.find((x) => x.id === prid), ende = a.endedAt === undefined ? undefined : Date.parse(a.endedAt);
          if (!p) return nein('Diesen Druck gibt es nicht mehr.');
          if (p.status === 'läuft' || p.status === 'wartend' || p.status === 'geplant') return nein('Dieser Druck ist noch nicht fertig.');
          if (p.status === 'abgebrochen' && !p.startedAt) return nein('Dieser Druck ist nie gestartet.');
          if (ende !== undefined && !Number.isFinite(ende)) return nein('Wann war der Druck fertig?');
          if (ende !== undefined && ende > Date.now() + 60_000) return nein('Das Ende liegt in der Zukunft.');
          if (a.minutes !== undefined && !(a.minutes > 0)) return nein('Wie lange hat der Druck gedauert?');
          if (zuLang(a.minutes)) return nein(ZU_LANG);
          if (a.printerId !== undefined && a.printerId !== p.printerId && !drucker(a.printerId)) return nein('Diesen Drucker gibt es nicht mehr.');
          const pr = setzeDruck(p, korrigiert(p, a)) as PrintJob, anders = pr.result !== p.result || pr.status !== p.status || pr.kind !== p.kind, pid = p.projectId;
          if (pid && abgebucht(p)) {
            const z = verlaufszeile(pr), war = druckZeile(p), alt = offeneAufgabe(p), neu = aufgabeNachDruck(pr);
            updProject(pid, (x) => { const i = x.history.findIndex(war); return i < 0 ? x : { ...x, history: x.history.map((h, k) => (k === i ? { ...h, ...z, at: pr.finishedAt ?? h.at } : h)) }; });
            // (the task the old result left goes with it, unless it was worked on; the new result leaves its own)
            const da = get().tasks.find(alt); if (da && neu && !anders) set((s) => ({ tasks: s.tasks.map((t) => (t === da ? { ...t, title: neu.title } : t)) }));
            else { if (da) set((s) => ({ tasks: s.tasks.filter((t) => t !== da) })); if (neu && anders) get().addTask({ projectId: pid, ...neu }); }
            if (anders) { bewegeZurueck(p); if (pr.moved) set((s) => ({ prints: s.prints.map((x) => (x.id === prid ? { ...x, moved: undefined } : x)) })); schrittNach(pr); }
            berichtNach(pid);
          }
          return { ok: true, id: prid };
        },
        removePrint: (prid) => {
          const p = get().prints.find((x) => x.id === prid); if (!p) return nein('Diesen Druck gibt es nicht mehr.');
          if (p.status === 'läuft') return nein('Der Druck läuft noch. Trag zuerst ein, wie er ausgegangen ist.');
          setzeDruck(p, undefined);
          if (p.projectId) {
            // (its own lines go with it: the result and the planning; the newest planning before its start, an equally named print keeps its own)
            const geplant = `${p.kind === 'test' ? 'Testdruck' : 'Finaldruck'} geplant: ${p.name}`, bis = Date.parse(p.startedAt ?? nowIso()) + 5000, ergebnis = druckZeile(p), alt = offeneAufgabe(p), zugeordnet = p.imported === false ? `Druck zugeordnet: ${p.name}` : undefined;
            updProject(p.projectId, (x) => { const e = x.history.findIndex(ergebnis), g = x.history.findIndex((h) => h.title === geplant && Date.parse(h.at) <= bis), z = x.history.findIndex((h) => h.title === zugeordnet); return e < 0 && g < 0 && z < 0 ? x : { ...x, history: x.history.filter((_, i) => i !== e && i !== g && i !== z) }; });
            const da = get().tasks.find(alt); if (da) set((s) => ({ tasks: s.tasks.filter((t) => t !== da) }));
            bewegeZurueck(p); berichtNach(p.projectId);
          }
          return { ok: true };
        },
        // Die Zeit läuft nur als Schätzung mit: ist sie um, wartet der Druck auf das Ergebnis. Gebucht wird erst, wenn der Nutzer es bestätigt.
        tickPrints: (now) => {
          const due = get().prints.filter((p) => p.status === 'läuft' && !p.resultDue && p.startedAt && now - new Date(p.startedAt).getTime() >= p.estimatedMinutes * 60_000);
          if (!due.length) return;
          const ids = new Set(due.map((p) => p.id));
          set((s) => ({ prints: s.prints.map((p) => (ids.has(p.id) ? { ...p, resultDue: true } : p)) }));
          get().toast(`Druckzeit abgelaufen: ${due[0].name}. Bitte Ergebnis buchen.`);
        },

        // (every way to SET the rest of a spool comes through here: the form, the AMS, the library of the cloud. It is stamped as a weighing, bookings are not: src/lib/zusammenfuehren.ts, AMOUNTS)
        upsertSpool: (sp) => set((s) => ({ spools: s.spools.some((x) => x.id === sp.id) ? s.spools.map((x) => (x.id === sp.id ? (sp.remainingGrams !== x.remainingGrams ? { ...sp, weighedAt: stempel() } : sp) : x)) : [...s.spools, sp] })),
        deleteSpool: (sid) => set((s) => ({ spools: s.spools.filter((x) => x.id !== sid), devices: s.devices.map((d) => (d.slots?.some((sl) => sl.spoolId === sid) ? { ...d, slots: d.slots.map((sl) => (sl.spoolId === sid ? { index: sl.index } : sl)) } : d)), projects: s.projects.map((p) => (p.requiredSpools.some((r) => r.spoolId === sid) ? { ...p, requiredSpools: p.requiredSpools.filter((r) => r.spoolId !== sid) } : p)), prints: s.prints.map((p) => { if (!nutztRolle(p, sid)) return p; const sp = s.spools.find((x) => x.id === sid); return { ...p, ...mitTeilen(teileVon(p).map((x) => (x.spoolId === sid ? { ...x, spoolId: undefined, ...(sp ? { ...druckFilament(sp), colorHex: sp.colorHex } : {}) } : x)), p.gramsUsed !== undefined) }; }) })),   // (Runde 3: material) its prints keep material and price per kg
        bookConsumption: (sid, grams, note) => { if (!(grams > 0)) return; updSpool(sid, (sp) => ({ ...sp, remainingGrams: Math.max(0, sp.remainingGrams - grams), drawnAt: stempel(), ...(sp.remainingGrams > 0 ? { handBookings: [...(sp.handBookings ?? []), { id: id('hb'), at: stempel(), grams: Math.min(grams, sp.remainingGrams), ...(note ? { note } : {}) }].slice(-HAND_MAX) } : {}), notes: note ? `${sp.notes ? sp.notes + '\n' : ''}${new Date().toLocaleDateString('de-AT')}: ${grams} g gebucht – ${note}` : sp.notes })); },
        markDried: (sid) => updSpool(sid, (sp) => ({ ...sp, lastDriedAt: nowIso() })),
        // ---- Runde 3: material ----
        startDrying: (sid, profile) => { const sp = get().spools.find((x) => x.id === sid); if (!sp) return;
          if (get().tasks.some((t) => t.kind === 'trocknung' && t.spoolId === sid && !t.done && !t.skipped)) { get().toast(`${sp.label} trocknet schon`); return; }
          const dryer = get().devices.find((x) => x.kind === 'trockner');
          get().addTask({ title: `${sp.label} aus dem Trockner holen (${profile.temp} °C, ${profile.hours} h)`, kind: 'trocknung', deviceId: dryer?.id, spoolId: sid, due: new Date(Date.now() + profile.hours * 3600_000).toISOString() }); },
        retireSpool: (sid, on = true) => set((s) => ({ spools: s.spools.map((sp) => (sp.id === sid ? { ...sp, emptiedAt: on ? nowIso() : undefined, ...(on ? { tray: undefined } : {}) } : sp)), devices: on ? s.devices.map((d) => (d.slots?.some((sl) => sl.spoolId === sid) ? { ...d, slots: d.slots.map((sl) => (sl.spoolId === sid ? { index: sl.index } : sl)) } : d)) : s.devices })),
        // ---- Ende Runde 3: material ----
        assignSlot: (deviceId, index, spoolId) => { if (spoolId && get().spools.some((x) => x.id === spoolId && x.emptiedAt)) return;   // (Runde 3: material) a spool put away as used up goes into no slot
          set((s) => ({ devices: s.devices.map((d) => (d.id === deviceId ? { ...d, slots: (d.slots ?? []).map((sl) => (sl.index === index ? { ...sl, spoolId } : spoolId && sl.spoolId === spoolId ? { index: sl.index } : sl)) } : spoolId && d.slots?.some((sl) => sl.spoolId === spoolId) ? { ...d, slots: d.slots.map((sl) => (sl.spoolId === spoolId ? { index: sl.index } : sl)) } : d)),
            // (the storage place stays the owner's: where the spool is now is read from the slots, src/lib/rollenort.ts. What a printer said about it before is older than this tap.)
            ...(spoolId && s.spools.some((x) => x.id === spoolId && x.tray) ? { spools: s.spools.map((x) => (x.id === spoolId ? { ...x, tray: undefined } : x)) } : {}) })); },
        takeOut: (spoolId) => set((s) => ({ devices: s.devices.some((d) => d.slots?.some((sl) => sl.spoolId === spoolId)) ? s.devices.map((d) => (d.slots?.some((sl) => sl.spoolId === spoolId) ? { ...d, slots: d.slots.map((sl) => (sl.spoolId === spoolId ? { index: sl.index } : sl)) } : d)) : s.devices, spools: s.spools.some((x) => x.id === spoolId && x.tray) ? s.spools.map((x) => (x.id === spoolId ? { ...x, tray: undefined } : x)) : s.spools })),
        upsertDevice: (dev) => set((s) => ({ devices: s.devices.some((x) => x.id === dev.id) ? s.devices.map((x) => (x.id === dev.id ? (dev.hoursTotal !== x.hoursTotal ? { ...dev, hoursSetAt: stempel() } : dev) : x)) : [...s.devices, dev] })),   // (hours typed in by hand: a statement, prints add to it)
        deleteDevice: (deviceId) => {
          const s = get(); const dev = s.devices.find((x) => x.id === deviceId); if (!dev) return { ok: false, error: 'Gerät nicht gefunden.' };
          if (s.prints.some((p) => p.printerId === deviceId && p.status === 'läuft')) return { ok: false, error: 'Auf diesem Drucker läuft gerade ein Druck. Bitte zuerst das Ergebnis buchen oder den Druck abbrechen.' };
          for (const p of s.prints) if (p.printerId === deviceId && (p.status === 'wartend' || p.status === 'geplant')) get().cancelPrint(p.id);
          set((st) => ({
            devices: st.devices.filter((d) => d.id !== deviceId).map((d) => (d.parentId === deviceId ? { ...d, parentId: undefined } : d)),
            projects: st.projects.map((p) => (p.toolIds?.includes(deviceId) ? { ...p, toolIds: p.toolIds.filter((x) => x !== deviceId) } : p)),
            tasks: st.tasks.map((t) => (t.deviceId === deviceId ? { ...t, deviceId: undefined } : t)),
            prints: dev.wattage && dev.wattage > 0 ? st.prints.map((p) => (p.printerId === deviceId && (p.gramsUsed !== undefined || p.startedAt) ? { ...p, watts: dev.wattage } : p)) : st.prints,
            settings: st.settings.defaultPrinterId === deviceId ? { ...st.settings, defaultPrinterId: st.devices.find((d) => d.kind === 'drucker' && d.id !== deviceId)?.id } : st.settings,
          }));
          return { ok: true };
        },
        deleteMaintenance: (deviceId, mid) => updDevice(deviceId, (d) => ({ ...d, maintenance: d.maintenance.filter((m) => m.id !== mid) })),
        removeFile: (pid, fid) => updProject(pid, (p) => ({ ...p, files: p.files.filter((f) => f.id !== fid) })),
        deleteShopping: (sid) => set((s) => ({ shopping: s.shopping.filter((x) => x.id !== sid) })),
        // Abhaken hält den Zeitpunkt fest; ein wiederkehrender Punkt bekommt gleich seinen nächsten Termin (mit dem „womit“ als Vorschlag).
        // Wird der Haken wieder entfernt, geht ein noch unberührter Folgetermin mit.
        toggleMaintenance: (deviceId, mid) => updDevice(deviceId, (d) => {
          const m = d.maintenance.find((x) => x.id === mid); if (!m) return d; const now = new Date();
          if (!m.done) {
            const next: MaintenanceItem[] = m.everyDays && m.everyDays > 0 && !d.maintenance.some((x) => x.from === m.id) ? [{ id: id('m'), title: m.title, due: inTagen(m.everyDays, now), done: false, url: m.url, everyDays: m.everyDays, note: m.note, from: m.id }] : [];
            return { ...d, maintenance: [...d.maintenance.map((x) => (x.id === mid ? { ...x, done: true, doneAt: now.toISOString() } : x)), ...next] };
          }
          return { ...d, maintenance: d.maintenance.filter((x) => !(x.from === mid && !x.done)).map((x) => (x.id === mid ? { ...x, done: false, doneAt: undefined } : x)) };
        }),
        assignPrint: (prid, projectId) => { set((s) => ({ prints: s.prints.map((p) => (p.id === prid ? { ...p, projectId, imported: false } : p)) })); const p = get().prints.find((x) => x.id === prid); if (p) get().addHistory(projectId, 'druck', `Druck zugeordnet: ${p.name}`, p.result); /* (printed is printed: the project stands on "Druck" at least; which milestone the print meant, a list from outside cannot say) */ const pj = get().projects.find((x) => x.id === projectId); if (pj && p?.status === 'fertig') bewege(projectId, bewegungBeimStart(pj)); },
        setProjectTools: (pid, toolIds) => updProject(pid, (p) => ({ ...p, toolIds })),
        setToolStatus: (toolId, status) => updDevice(toolId, (d) => ({ ...d, status })),
        toggleShopping: (sid) => set((s) => ({ shopping: s.shopping.map((x) => (x.id === sid ? { ...x, done: !x.done, doneAt: x.done ? undefined : new Date().toISOString() } : x)) })),
        addShopping: (item) => set((s) => (s.shopping.some((x) => !x.done && x.title.trim().toLowerCase() === item.title.trim().toLowerCase()) ? {} : { shopping: [...s.shopping, { ...item, url: httpUrl(item.url), id: id('sh'), done: false }] })),
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const wrap = <K extends keyof Store>(key: K, label: (...a: any[]) => string) => { const orig = api[key] as unknown as (...a: unknown[]) => unknown; (api as unknown as Record<string, unknown>)[key] = (...a: unknown[]) => undoable(label(...a), () => orig(...a)); };
      wrap('deleteProject', () => 'In den Papierkorb verschoben');
      wrap('purgeProject', () => 'Projekt endgültig gelöscht');
      wrap('archiveProject', (_pid: string, _result: string, _lessons: string[], alsVorlage?: boolean) => (alsVorlage ? 'Projekt abgeschlossen, als Vorlage gespeichert' : 'Projekt abgeschlossen und archiviert'));
      wrap('reopenProject', () => 'Projekt wieder geöffnet');
      wrap('setStage', (_pid: string, stage: string) => `Station: ${stage}`);
      wrap('duplicateProject', () => 'Kopie angelegt');   // (Runde 3) one click made a copy without a word: now the hint with „Rückgängig“
      wrap('deleteSpool', () => 'Rolle gelöscht');
      // (Runde 3, Material) a booking by hand, the start of a drying and „aufgebraucht“ can be taken back like a deletion
      wrap('bookConsumption', (_sid: string, grams: number) => `${fmtGrams(grams)} verbucht`);
      wrap('startDrying', (_sid: string, profile: { temp: number; hours: number }) => `Trocknung eingetragen: ${profile.temp} °C, ${profile.hours} h`);
      wrap('retireSpool', (sid: string, on?: boolean) => { const name = get().spools.find((x) => x.id === sid)?.label ?? 'Rolle'; return on === false ? `„${name}“ steht wieder im Bestand` : `„${name}“ als aufgebraucht abgelegt`; });
      // a slot: the hint says what lies there now and what had to leave it
      wrap('assignSlot', (did: string, index: number, sid?: string) => { const d = get().devices.find((x) => x.id === did), war = d?.slots?.find((x) => x.index === index)?.spoolId, name = (x?: string) => get().spools.find((y) => y.id === x)?.label; const wo = fachName(d ?? { name: '' }, index, get().devices); return sid ? `„${name(sid) ?? 'Rolle'}“ liegt in ${wo}${war && war !== sid && name(war) ? `, „${name(war)}“ ist draußen` : ''}` : war && name(war) ? `„${name(war)}“ aus ${wo} genommen` : `${wo} ist leer`; });
      wrap('takeOut', (sid: string) => { const sp = get().spools.find((x) => x.id === sid); return `„${sp?.label ?? 'Rolle'}“ aus dem ${sp?.tray ? 'Drucker' : 'AMS'} genommen${sp?.location ? ` (${sp.location})` : ''}`; });
      wrap('deleteDevice', (did: string) => `„${get().devices.find((d) => d.id === did)?.name ?? 'Gerät'}“ gelöscht`);
      wrap('deleteTask', (tid: string) => `${genannt(get().tasks.find((t) => t.id === tid)?.title, 'Aufgabe')} gelöscht`);
      { const summe = (v: Verbrauch, sonst: number) => (Array.isArray(v) ? v.reduce((n: number, x: { grams: number }) => n + Math.max(0, x.grams || 0), 0) : Number.isFinite(v) && (v as number) >= 0 ? (v as number) : sonst), der = (prid: string) => get().prints.find((x) => x.id === prid);
        wrap('cancelPrint', (prid: string, grams?: Verbrauch) => (der(prid)?.status === 'läuft' ? (summe(grams, 0) > 0 ? `Druck abgebrochen, ${fmtGrams(summe(grams, 0))} gebucht` : 'Druck abgebrochen') : 'Aus der Reihe genommen'));
        wrap('finishPrint', (prid: string, result: string, grams?: Verbrauch) => `Gebucht: ${resultLabel(result)}, ${fmtGrams(summe(grams, der(prid)?.gramsPlanned ?? 0))}`);
        wrap('enqueuePrint', () => 'Druck in die Reihe gelegt'); wrap('updatePrint', () => 'Druck geändert'); wrap('assignPrint', () => 'Druck dem Projekt zugeordnet');
        wrap('planAndStart', (p: Druckplan) => `Start eingetragen: ${p.name}`); wrap('correctStart', () => 'Druck geändert');
        wrap('startReported', (prid: string) => `Start eingetragen: ${der(prid)?.name ?? 'Druck'}`); wrap('muteReported', () => 'Für diesen Druck wird nicht mehr gefragt');
        wrap('switchSpool', (_prid: string, c: { to?: string }) => { const r = get().spools.find((x) => x.id === c.to); return r ? `Rolle gewechselt: ${r.label}` : 'Rolle gewechselt'; });
        wrap('enterPastPrint', (n: Nachtrag) => `Druck eingetragen: ${n.name}`); wrap('correctPrint', () => 'Buchung geändert'); wrap('removePrint', (prid: string) => `${genannt(der(prid)?.name, 'Druck')} entfernt`); }
      wrap('deleteMaintenance', () => 'Wartung gelöscht');
      // (30.12., Heute) a tick, a skip and "Auf morgen" take the row away where it stood: they can be taken back like a deletion.
      // Only the direction that makes something leave gets the hint; taking a tick or a skip back is its own undo.
      { const tick = api.toggleTask, skip = api.skipTask, care = api.toggleMaintenance;
        api.toggleTask = (tid) => { const t = get().tasks.find((x) => x.id === tid && !x.done); return t ? undoable(hakenHinweis(t, get().spools), () => tick(tid)) : tick(tid); };
        api.skipTask = (tid) => (get().tasks.some((t) => t.id === tid && !t.skipped) ? undoable(`${genannt(get().tasks.find((t) => t.id === tid)?.title, 'Aufgabe')} übersprungen`, () => skip(tid)) : skip(tid));
        api.toggleMaintenance = (did, mid) => { const m = get().devices.find((d) => d.id === did)?.maintenance.find((x) => x.id === mid && !x.done); return m ? undoable(wartungHinweis(m.title), () => care(did, mid)) : care(did, mid); }; }
      wrap('postponeTask', (tid: string) => `${genannt(get().tasks.find((t) => t.id === tid)?.title, 'Aufgabe')} auf morgen verschoben`);
      { const wort = (a?: Appointment) => (a?.kind === 'erinnerung' ? 'Erinnerung' : 'Termin'), der = (aid: string) => get().appointments.find((x) => x.id === aid);
        wrap('upsertTermin', (a: Appointment) => `${wort(a)} ${der(a.id) ? 'geändert' : 'eingetragen'}`);
        wrap('deleteTermin', (aid: string) => `${genannt(der(aid)?.title, 'Termin')} gelöscht`);
        wrap('tickTermin', (aid: string) => `${genannt(der(aid)?.title, 'Erinnerung')} erledigt`); }
      // (29.12.) a start is only a note in the app, entered with one tap on three places: it can be taken back like a booked result
      wrap('startNextPrint', (printerId: string) => { const next = get().prints.filter((p) => p.printerId === printerId && p.status === 'wartend').sort((x, y) => x.queueOrder - y.queueOrder)[0]; return next ? `Start eingetragen: ${next.name}` : 'Start eingetragen'; });
      // ---- Runde 3: material (aufgebraucht) ----
      // A booking that empties a spool offers the next step, whichever way it came: by hand, the result of a print, a cancelled
      // print. The hint waits under the "Rückgängig" of the booking; it asks the store (a booking that was stopped offers nothing)
      // and goes when the spool is no longer empty and in the shelf (booking taken back, put away, deleted).
      { const leer = (sid: string) => get().spools.find((x) => x.id === sid && !x.emptiedAt && rolleLeer(x.remainingGrams));
        const nachBuchung = (sid: string | undefined, war: boolean) => {
          const sp = sid && !war ? leer(sid) : undefined; if (!sp) return;
          const n = offer(`${sp.label} ist leer`, 'Als aufgebraucht ablegen', () => { dropNotice(n); if (leer(sp.id)) get().retireSpool(sp.id); });
          const off = useStore.subscribe(() => { if (currentNotice()?.id !== n) off(); else if (!leer(sp.id)) { dropNotice(n); off(); } });
        };
        const book = api.bookConsumption; api.bookConsumption = (sid, grams, note) => { const war = !!leer(sid); book(sid, grams, note); nachBuchung(sid, war); };
        // (a print with several spools: the first one it emptied; the others say it themselves in the material world)
        const danach = <A extends unknown[], R>(fn: (...a: A) => R) => (...a: A): R => { const war = new Set(get().spools.filter((x) => leer(x.id)).map((x) => x.id)), r = fn(...a), sp = get().spools.find((x) => leer(x.id) && !war.has(x.id)); if (sp) nachBuchung(sp.id, false); return r; };
        api.finishPrint = danach(api.finishPrint); api.cancelPrint = danach(api.cancelPrint); api.enterPastPrint = danach(api.enterPastPrint); api.correctPrint = danach(api.correctPrint);
        // (the other way round: grams come back to a spool that was put away as used up, and nobody would ever see them there)
        const zurueck = <A extends unknown[], R>(fn: (...a: A) => R) => (...a: A): R => { const war = new Map(get().spools.map((x) => [x.id, x.remainingGrams])), r = fn(...a), da = (id: string) => get().spools.find((x) => x.id === id && x.emptiedAt && !rolleLeer(x.remainingGrams)), sp = get().spools.find((x) => da(x.id) && x.remainingGrams > (war.get(x.id) ?? Infinity)); if (!sp) return r;
          const n = offer(`Auf ${sp.label} sind wieder ${Math.round(sp.remainingGrams)} g`, 'Wieder in den Bestand', () => { dropNotice(n); if (da(sp.id)) get().retireSpool(sp.id, false); }), off = useStore.subscribe(() => { if (currentNotice()?.id !== n) off(); else if (!da(sp.id)) { dropNotice(n); off(); } }); return r; };
        api.correctPrint = zurueck(api.correctPrint); api.removePrint = zurueck(api.removePrint); }
      // ---- Ende Runde 3: material (aufgebraucht) ----
      wrap('removeFile', () => 'Datei entfernt');
      // a ticked entry leaves the open ones (src/ui/Einkaufszeilen.tsx): it can be taken back; taking a tick off is its own undo
      { const tick = api.toggleShopping; api.toggleShopping = (sid) => { const it = get().shopping.find((x) => x.id === sid && !x.done); return it ? undoable(`${genannt(it.title, 'Eintrag')} besorgt`, () => tick(sid)) : tick(sid); }; }
      wrap('deleteShopping', (sid: string) => `${genannt(get().shopping.find((x) => x.id === sid)?.title, 'Eintrag')} von der Einkaufsliste entfernt`);
      wrap('deleteEnergy', () => 'Eintrag gelöscht');
      wrap('resetDemo', () => (isDemo ? 'Beispieldaten zurückgesetzt' : 'Werkstatt geleert'));
      wrap('importJson', (_t: string, mode?: string, neu?: Map<string, string>) => { const n = mode === 'hinzufuegen' && neu ? davonHier(get(), neu) : 0; return n ? `Aus der Datei ergänzt: ${mehr(n, 'fehlende Datei', 'fehlende Dateien')}` : mode === 'hinzufuegen' ? 'Einträge aus der Datei hinzugefügt' : 'Daten importiert'; });
      return api;
    },
    {
      name: storageName,
      version: 1,
      storage: speicher as unknown as PersistStorage<Store>,
      partialize: (s) => ({ version: s.version, seededAt: s.seededAt, projects: s.projects, devices: s.devices, spools: s.spools, tasks: s.tasks, prints: s.prints, reports: s.reports, appointments: s.appointments, shopping: s.shopping, settings: s.settings, weather: s.weather, energy: s.energy, ui: { drafts: s.ui.drafts, recent: s.ui.recent } }) as unknown as Store,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Store>;
        // demo projects saved with an older seed: move them onto the island the current seed gives them, but only while
        // they still show one of the islands an older seed had (an island the visitor picked himself stays)
        const DEMO_ISLANDS: Record<string, [string[], Project['island']['libraryId']]> = {
          'p-sensorhalter': [['elektronik', 'projekt-garten'], 'bereich-garten'], 'p-bewaesserung': [['ideen'], 'art-halterung'], 'p-organizer': [['werkstatt'], 'art-organizer'],
          'p-gehaeuse': [['elektronik'], 'art-gehaeuse'], 'p-zahnrad': [['werkstatt', 'projekt-haushalt'], 'art-reparatur'], 'p-schluesselhalter': [['ideen', 'projekt-haushalt'], 'bereich-haushalt'], 'p-pflanzgefaess': [['ideen'], 'projekt-deko'],
        };
        // once per browser: afterwards an island the visitor picks himself stays, also when it is one an older seed had
        let moved = true; if (isDemo) try { moved = localStorage.getItem('3druckwerkbank:inseln') === '2'; if (!moved) localStorage.setItem('3druckwerkbank:inseln', '2'); } catch { /* no storage: nothing was stored either */ }
        if (isDemo && !moved && Array.isArray(p.projects)) gewandelt = true, p.projects = p.projects.map((pr) => { const m = DEMO_ISLANDS[pr?.id]; return m && pr.island?.kind === 'bibliothek' && m[0].includes(pr.island.libraryId) ? { ...pr, island: { ...pr.island, libraryId: m[1] } } : pr; });
        if (!p.projects && !p.devices && !p.spools) return { ...current, ui: { ...current.ui, drafts: p.ui?.drafts ?? {}, recent: Array.isArray(p.ui?.recent) ? p.ui.recent : [] } };
        const stand = normalizeState(p); if (!isDemo) ebenGelesen = [p, stand];
        return { ...current, ...stand, weather: p.weather && p.weather.data && Array.isArray(p.weather.data.hourly) ? aufStand(p.weather) : undefined,   // (a forecast stored with an older reading is converted or dropped, never shown as it was: lib/weather.ts)
          ui: { ...current.ui, drafts: p.ui?.drafts && typeof p.ui.drafts === 'object' ? p.ui.drafts : {}, recent: Array.isArray(p.ui?.recent) ? p.ui.recent : [] } };
      },
    },
  ),
);

// (what was just read stands in the storage already: the first hint after the start does not write it all again)
const gelesen = () => { const o = useStore.persist.getOptions(); speicher.gelesen({ state: o.partialize?.(useStore.getState()), version: o.version }); };
if (!gewandelt) gelesen();
// (and the record beside it speaks of the entries as they were read, not as an older reading had stored them)
// (only a record that speaks of the workshop that was read: the stored text says whose it is, a build before 31.12.2026 wrote none)
const belegLesen = () => {
  const r = ebenGelesen; ebenGelesen = null; if (!r) return; const text = speicher.beleg, von = speicher.kopie, fuer = belegt(text); if (von?.w && (von.w !== fuer.w || von.u !== fuer.u)) return;
  const neu = belegNachLesen(text, r[0], r[1]); if (neu) try { speicher.setzeBeleg(neu); } catch { /* no room: the record stays as it was */ }
};
belegLesen();
useStore.persist.onFinishHydration(() => { gelesen(); belegLesen(); }); // (read again because another window wrote: what waited here was laid over it and is written now)
// The record of the sync speaks of the workshop that stands beside it. Without that workshop (reset in another window, unreadable) it
// says "everything was deleted here", and the next sync would delete it all in the account, for every member: such a record goes.
if (!isDemo && (!speicher.gefunden || speicher.beleg === null) && !speicher.verdeckt) try { localStorage.removeItem('3druckwerkbank:live'); } catch { /* no storage */ }
/** Stands the workshop in the browser's storage? (src/lib/live.ts keeps no record beside a missing one) */
export const storeStands = () => { try { return Object.hasOwn(localStorage, storageName); } catch { return false; } };

// Until 12/2026 every import left a second full copy of the workshop here that nothing ever read (undo runs over `wrap('importJson')`).
try { localStorage.removeItem(`${storageName}:vor-import`); } catch { /* no storage */ }

export const availableGrams = (sp: Spool) => Math.max(0, sp.remainingGrams - sp.reservedGrams);
export const STAGE_COLOR: Record<string, string> = { Idee: '#c59bff', Konstruktion: '#7cc6ff', Planung: '#7cc6ff', Vorbereitung: '#ffe29a', Druck: '#4ccf7a', Nacharbeit: '#ffb547', 'Qualität': '#ffb547', Abgeschlossen: '#8a8f96' };
/** Blocked: material is missing. One rule for island, list, filter and pill. (Overdue maintenance no longer blocks: the print plan
 *  offers the start with a warning, src/lib/druckplan.ts, so the project must not say "Blockiert" for the same print.) */
// (Material: the one reckoning of src/lib/bedarf.ts - what is still to be printed against what the spool holds for this project, with the
// other projects in view. Callers that hand in no `projects` get the list of the store.)
export const isProjectBlocked = (p: Project, d: { spools: Spool[]; prints: PrintJob[]; devices: Device[]; projects?: Project[] }, _now?: number) => projektBedarf(p.id, d.projects ?? useStore.getState().projects, d.spools, d.prints).some((b) => b.missing > 0);
export const activeProjects = (projects: Project[]) => projects.filter((p) => !p.archivedAt && !p.deletedAt);
export const archivedProjects = (projects: Project[]) => projects.filter((p) => !!p.archivedAt && !p.deletedAt);
export const liveProjects = (projects: Project[]) => projects.filter((p) => !p.deletedAt);
/** The tasks that count today (Heute on both shells, „Als Nächstes“): tasks of an archived or deleted project rest with their project. */
export const currentTasks = (tasks: Task[], projects: Project[]) => { const off = new Set(projects.filter((p) => p.archivedAt || p.deletedAt).map((p) => p.id)); return off.size ? tasks.filter((t) => !(t.projectId && off.has(t.projectId))) : tasks; };
export function printProgress(p: PrintJob, now = Date.now()): number {
  if (p.status === 'fertig') return 1;
  if (p.status !== 'läuft' || !p.startedAt) return 0;
  return clamp((now - new Date(p.startedAt).getTime()) / (Math.max(1, p.estimatedMinutes) * 60_000), 0, 1);
}
export function printRemainingMin(p: PrintJob, now = Date.now()): number {
  return Math.max(0, p.estimatedMinutes * (1 - printProgress(p, now)));
}

// ---- reader guard ----
// A member who only reads a shared workshop (role "Leser") still gets every editing control. Until now the change showed, went to the
// server, was refused there, and vanished after a second or two. Here a writing action stops before anything shows, and says why once.
// The role is known to src/lib/live.ts, which this file must not import (it imports the store): whoever watches the role hands the
// sentence in (the chip of the head, src/ui/Bereich.tsx). `null`: this browser may write.
// (Since Runde 3 the one answer to "who only reads" is src/lib/lesen.ts, a file without imports: the chip hands the reader in there
// with `setLeser`, the sheets lock their editing parts by it, and the guard below asks it at every call.)
let readerStopped = false;
{
  const readerNoteNow = (): string | null => { const l = leserJetzt(); return l ? leserSatz(l) : null; };
  /** What never touches a shared entry: the surface, drafts, the weather, what the sync itself lays into the store, and the member's
   *  OWN settings (they are an entry of their own per member; the server lets a reader save that one). Anything not named here is
   *  stopped, so an action added later is safe without being listed. */
  const FREE = new Set(['openSheet', 'closeSheet', 'setCommand', 'applyCloudState', 'applyLive', 'setDraft', 'clearDraft', 'toast', 'pauseUndo', 'setSettings', 'setLocation', 'setWeather', 'exportJson', 'touchRecent', 'spotlight']);
  /** What the app does by itself, without a tap: stopped without a word (the server would refuse it every time). */
  const QUIET = new Set(['tickPrints', 'moveFilePicture']);
  /** What a stopped action answers where the caller reads the answer: "nothing was made". */
  const STOPPED: Record<string, () => unknown> = {
    importJson: () => ({ ok: false, error: readerNoteNow() ?? '' }), deleteDevice: () => ({ ok: false, error: readerNoteNow() ?? '' }),
    duplicateProject: () => '', projectFromTemplate: () => '', projectFromPrint: () => '', enqueuePrint: () => '',
    ...Object.fromEntries(['planAndStart', 'startReported', 'enterPastPrint', 'correctStart', 'switchSpool', 'correctPrint', 'removePrint'].map((k) => [k, () => ({ ok: false, error: readerNoteNow() ?? '' })])),
  };
  // Laid onto the state as it stands, not with setState: that would write the workshop to the browser at every start, also the
  // empty one that has not been touched yet. Every later state is a copy of this one and carries the guarded actions along.
  const state = useStore.getState() as unknown as Record<string, unknown>;
  const say = state.toast as (text: string) => void;
  // Many callers say "gespeichert" themselves right after the action. While an attempt was stopped that would be untrue, and it
  // would cover the sentence: until the caller is through, other hints are dropped; then the sentence comes, once per attempt
  // (one tap often calls several actions: save, a note in the history).
  state.toast = (text: string) => { if (!readerStopped) say(text); };
  // One calm hint, not one per tap: while the sentence stands on the screen it is not said again (every new hint is drawn and read out anew).
  const stop = (note: string) => { if (readerStopped) return; readerStopped = true; setTimeout(() => { readerStopped = false; if (useStore.getState().ui.toast?.text !== note) say(note); }, 0); };
  // A sheet that is only a way to write („Neues Projekt“, „Neuer Druck“) does not open empty and locked: the tap gets the same sentence.
  const open = state.openSheet as (s: SheetKind) => void;
  state.openSheet = (sheet: SheetKind) => { const note = readerNoteNow(); if (note !== null && bogenNurZumSchreiben(sheet)) stop(note); else open(sheet); };
  for (const [key, fn] of Object.entries(state)) {
    if (typeof fn !== 'function' || FREE.has(key)) continue;
    const run = fn as (...a: unknown[]) => unknown;
    state[key] = (...a: unknown[]) => {
      const readerNote = readerNoteNow();
      if (readerNote === null) return run(...a);
      if (!QUIET.has(key)) stop(readerNote);
      return STOPPED[key]?.();
    };
  }
}
