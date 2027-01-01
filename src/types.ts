export type Id = string;
export type ISODate = string;

export type WorldId = 'heute' | 'projekte' | 'druck' | 'material' | 'wetter' | 'archiv';

export const WORLDS: { id: WorldId; label: string; sub: string; key: string }[] = [
  { id: 'heute', label: 'Heute', sub: 'Dein Tag auf einen Blick', key: '1' },
  { id: 'projekte', label: 'Projekte', sub: 'Deine Ideen, Schritt für Schritt', key: '2' },
  { id: 'druck', label: '3D-Druck', sub: 'Drucker, Bauteile, Materialfluss', key: '3' },
  { id: 'material', label: 'Material', sub: 'Rollen, Bestand, Lagerorte', key: '4' },
  { id: 'wetter', label: 'Wetter', sub: 'Lage, Prognose, Zeitfenster', key: '5' },
  { id: 'archiv', label: 'Archiv', sub: 'Bewahrt. Wiederentdeckt.', key: '6' },
];

export type Stage = 'Idee' | 'Konstruktion' | 'Planung' | 'Vorbereitung' | 'Druck' | 'Nacharbeit' | 'Qualität' | 'Abgeschlossen';
export const STAGES: Stage[] = ['Idee', 'Konstruktion', 'Planung', 'Vorbereitung', 'Druck', 'Nacharbeit', 'Qualität', 'Abgeschlossen'];
export const PROJECT_TYPES = ['Reparatur / Ersatzteil', 'Halterung / Befestigung', 'Organizer / Aufbewahrung', 'Werkzeug / Hilfsmittel', 'Gehäuse / Elektronik', 'Mechanisches Bauteil', 'Prototyp / Testteil', 'Deko / Geschenk', 'Modell / Miniatur', 'Experiment / Neue Idee', 'Sonstiges / Universal'];
export const AREAS = ['Werkstatt', 'Garten & Outdoor', 'Haushalt', 'Elektronik & Smart Home', 'Fahrzeug & Mobilität', 'Büro & Arbeitsplatz', 'Hobby & Freizeit', 'Technik & Maschinen', 'Deko & Persönliches', 'Prototyping & Entwicklung', 'Schule / Lernen', 'Universal / Sonstiges'];
/** Milestone templates per project type (Nachtrag 9.2). */
export const MILESTONE_TEMPLATES: Record<string, string[]> = {
  default: ['Idee', 'Konstruktion', 'Testdruck', 'Anpassen', 'Finaldruck', 'Fertig'],
  'Reparatur / Ersatzteil': ['Schaden aufnehmen', 'Teil vermessen', 'Konstruktion', 'Testdruck', 'Passung prüfen', 'Finaldruck', 'Einbau'],
  'Halterung / Befestigung': ['Idee & Maße', 'Konstruktion', 'Testdruck', 'Klemmung/Passung', 'Finaldruck', 'Montage'],
  'Organizer / Aufbewahrung': ['Raster & Maße', 'Konstruktion', 'Probeeinsatz', 'Serie drucken', 'Einräumen'],
  'Gehäuse / Elektronik': ['Platine vermessen', 'Belüftung & Kabel', 'Konstruktion', 'Testdruck', 'Passung & Einbau', 'Finaldruck'],
  'Prototyp / Testteil': ['Idee', 'Schnellentwurf', 'Testdruck', 'Bewerten', 'Iteration', 'Entscheidung'],
  'Deko / Geschenk': ['Idee', 'Modell wählen/konstruieren', 'Druck', 'Nacharbeit & Finish', 'Fertig'],
};
/** Checklist templates (Fachübersicht 5). */
export const CHECKLISTS: Record<string, string[]> = {
  Druckvorbereitung: ['3D-Modell auf Fehler prüfen', 'Slicer-Einstellungen kontrollieren', 'Druckbett reinigen und ausrichten', 'Passendes Filament vorbereiten', 'Düse und Werkzeug kontrollieren', 'Freien, einsatzbereiten Drucker sicherstellen'],
  Druckstart: ['Druckdatei übertragen', 'Druck starten', 'Erste Schicht beobachten', 'Haftung kontrollieren', 'Voraussichtliches Druckende prüfen'],
  Nachbearbeitung: ['Abkühlen lassen', 'Sichere Entnahme', 'Stützen entfernen', 'Oberfläche bearbeiten', 'Reinigung', 'Bett und Düse kontrollieren', 'Qualitätsprüfung', 'Abschlussfotos'],
};
/** Calibration templates with historic reference times (Fachübersicht 13). */
export const CALIBRATIONS: { title: string; minutes: number }[] = [
  { title: 'Motorgeräuschunterdrückung', minutes: 16 }, { title: 'Vibrationskompensation', minutes: 4 }, { title: 'Automatische Bettnivellierung', minutes: 23 }, { title: 'Hochtemperatur-Bettnivellierung', minutes: 14 }, { title: 'Düsenversatz', minutes: 3.5 },
];
/** Filament product references from the master plan (historic values, not re-verified). */
export interface FilamentRef { product: string; material: string; nozzle: string; bed: string; speed: string; fan: string; dry: string }
export const FILAMENT_CATALOG: FilamentRef[] = [
  { product: 'Bambu Lab PETG HF', material: 'PETG', nozzle: '—', bed: '—', speed: '—', fan: '—', dry: '65 °C, 8 h (Produkt) / 12 h (Gerät)' },
  { product: 'Bambu Lab PLA Basic', material: 'PLA', nozzle: '—', bed: '—', speed: '—', fan: '—', dry: '45 °C, 12 h (Gerät)' },
  { product: 'Bambu Lab PLA Matte', material: 'PLA', nozzle: '—', bed: '—', speed: '—', fan: '—', dry: '45 °C, 12 h (Gerät)' },
  { product: 'eSUN PLA+ / PLA Pro', material: 'PLA', nozzle: '210–230', bed: '45–60', speed: 'bis 300', fan: '100 %', dry: '50 °C, 8–12 h' },
  { product: 'eSUN PLA Basic', material: 'PLA', nozzle: '210–230', bed: '45–60', speed: 'bis 300', fan: '100 %', dry: '50 °C, 8–12 h' },
  { product: 'eSUN PLA+HS', material: 'PLA', nozzle: '210–230', bed: '45–60', speed: 'bis 350', fan: '100 %', dry: '—' },
  { product: 'SUNLU PLA Meta', material: 'PLA', nozzle: '185–225', bed: '50–60', speed: '50–200', fan: '—', dry: '50 °C, Dauer unbekannt' },
  { product: 'SUNLU PLA+ 2.0', material: 'PLA', nozzle: '205–245', bed: '—', speed: '50–300', fan: '—', dry: '—' },
  { product: 'Prusament PLA', material: 'PLA', nozzle: '200–220', bed: '40–60', speed: '—', fan: '100 %', dry: '—' },
  { product: 'Prusament PETG', material: 'PETG', nozzle: '240–260', bed: '70–90', speed: '—', fan: '50 %', dry: '—' },
  { product: 'Prusament PLA High Speed', material: 'PLA', nozzle: '190–230', bed: '40–60', speed: '—', fan: '—', dry: '—' },
  { product: 'Polymaker PolyTerra PLA', material: 'PLA', nozzle: '190–230', bed: '25–50', speed: '50–300', fan: 'ein', dry: '55 °C, 6 h' },
  { product: 'Polymaker PETG', material: 'PETG', nozzle: '240–260', bed: '60–70', speed: 'bis 300', fan: '20–60 %', dry: '—' },
  { product: 'Polymaker PolyLite PETG', material: 'PETG', nozzle: '230–240', bed: '70–80', speed: '30–50', fan: '20 %', dry: '—' },
  { product: 'Overture PLA Professional', material: 'PLA', nozzle: '190–230', bed: '—', speed: '—', fan: '—', dry: '—' },
  { product: 'Overture PETG', material: 'PETG', nozzle: '230–250', bed: '80–90', speed: '—', fan: '30–50 %', dry: '65 °C, 7 h' },
];
export const DRYING_PROFILES: { name: string; temp: number; hours: number; note?: string }[] = [
  { name: 'PLA Basic', temp: 45, hours: 12 }, { name: 'PLA Matte', temp: 45, hours: 12 }, { name: 'PLA-CF', temp: 45, hours: 12 }, { name: 'PETG Basic', temp: 65, hours: 12 }, { name: 'PETG HF', temp: 65, hours: 12 }, { name: 'PETG Matte', temp: 65, hours: 12 }, { name: 'PETG-CF', temp: 65, hours: 12 }, { name: 'TPU for AMS', temp: 65, hours: 12, note: 'Im AMS wird es vielleicht nicht ganz trocken.' }, { name: 'Support For PLA/PETG', temp: 60, hours: 12 },
];
/** Colours as the maker names them (each belongs to a material); the twelve plain colours of the form are FARBKACHELN in src/lib/rollenform.ts. */
export const COLOR_REFS: { material: string; name: string; hex: string }[] = [
  { material: 'PETG', name: 'PETG HF Yellow', hex: '#FFD00B' }, { material: 'PETG', name: 'PETG HF Orange', hex: '#F75403' }, { material: 'PETG', name: 'PETG HF Green', hex: '#00AE42' }, { material: 'PETG', name: 'PETG HF Red', hex: '#EB3A3A' }, { material: 'PETG', name: 'PETG HF Blue', hex: '#002E96' }, { material: 'PETG', name: 'PETG HF Black', hex: '#000000' }, { material: 'PETG', name: 'PETG HF White', hex: '#FFFFFF' },
  { material: 'PLA', name: 'PLA Marble White Marble', hex: '#F7F3F0' }, { material: 'PLA', name: 'PLA Marble Red Granite', hex: '#AD4E38' }, { material: 'ABS', name: 'ABS Beige', hex: '#DFD1A7' }, { material: 'ABS', name: 'ABS Lavender', hex: '#7248BD' }, { material: 'ABS', name: 'ABS Olive', hex: '#789D4A' }, { material: 'ABS', name: 'ABS Tangerine Yellow', hex: '#FFC72C' }, { material: 'ABS', name: 'ABS Azure', hex: '#489FDF' },
];

export type LibraryIsland = 'werkstatt' | 'elektronik' | 'ideen' | 'rahmen' | 'staffelei' | 'heute' | 'projekte' | 'druck' | 'material' | 'wetter' | 'archiv' | 'drucker'
  | 'projekt-garten' | 'projekt-haushalt' | 'projekt-fahrzeug' | 'projekt-buero' | 'projekt-hobby' | 'projekt-technik' | 'projekt-deko' | 'projekt-modell'
  | 'haus' | 'vitrine' | 'druckhuette' | 'pergola' | 'holz' | 'it' | 'labor' | 'spulen' | 'solar' | 'metall' | 'atelier' | 'observatorium' | 'planung' | 'garten-ring' | 'pavillon'
  // project islands by project type and by area (Nov 2026)
  | 'art-gehaeuse' | 'art-halterung' | 'art-organizer' | 'art-reparatur'
  | 'bereich-smarthome' | 'bereich-garten' | 'bereich-haushalt' | 'bereich-technik' | 'bereich-werkstatt';
export interface IslandImageConfig {
  kind: 'bibliothek' | 'eigenes';
  libraryId: LibraryIsland;
  photoDataUrl?: string;
  frame: { ratio: 'quer' | 'hoch' | 'quadrat'; offsetX: number; offsetY: number; zoom: number; style: 'holz' | 'metall' };
}

export interface Milestone { id: Id; title: string; done: boolean; skipped?: boolean; order: number }
export type TaskKind = 'allgemein' | 'druck' | 'wartung' | 'nacharbeit' | 'einkauf' | 'trocknung';
export interface Task { id: Id; projectId?: Id; deviceId?: Id; /** kind 'trocknung': the spool that dries; ticking the task notes the drying on it (startDrying, toggleTask in src/store.ts) */ spoolId?: Id; title: string; done: boolean; skipped?: boolean; due?: ISODate; kind: TaskKind; order: number; createdAt: ISODate; /** when it was ticked (since 30.12.; older ticks carry none): Heute lists what was done today */ doneAt?: ISODate; /** a ticked drying: what its spool's lastDriedAt said before the tick ('' = never dried), so that unticking puts it back (hake in src/lib/heuteplan.ts) */ driedBefore?: string }
export type VersionStatus = 'aktuell' | 'beste' | 'final' | 'verworfen';
export interface Version { id: Id; label: string; status: VersionStatus; createdAt: ISODate; notes?: string; changes: string[]; dims?: string; material?: string; settings?: string }
export type PrintStatus = 'geplant' | 'wartend' | 'läuft' | 'fertig' | 'fehlgeschlagen' | 'abgebrochen';
/** What went wrong with a print, or what it needed afterwards (words: src/lib/druckgrund.ts). */
export type PrintReason = 'haftung' | 'ecken' | 'faeden' | 'duese' | 'leer' | 'anderes';
/** One spool of a print (src/lib/druckteile.ts, the only place that reads and writes these). */
export interface PrintPart {
  spoolId?: Id; /** planned from this spool */ grams: number; /** taken from it, once the print is over */ used?: number; /** … and of it what the spool did not have (it is empty since): giving grams back must not bring them */ over?: number;
  /** a spool changed while the print ran: in it since, out of it since */ since?: ISODate; until?: ISODate;
  /** kept of a spool that was deleted, or told by the printer for a print from outside */ material?: string; colorHex?: string; eurPerKg?: number;
}
export interface PrintJob {
  id: Id; projectId?: Id; versionId?: Id; printerId: Id; spoolId?: Id; name: string; kind: 'test' | 'final';
  status: PrintStatus; result?: 'erfolg' | 'fehldruck' | 'nacharbeit';
  estimatedMinutes: number; startedAt?: ISODate; finishedAt?: ISODate;
  /** the wattage of its printer, kept when the printer is deleted (deleteDevice): the energy of past prints stays what it was */
  watts?: number;
  gramsPlanned: number; gramsUsed?: number; booked?: boolean; notes?: string; queueOrder: number; imported?: boolean; ignored?: boolean; waitReason?: string;
  /** geschätzte Druckzeit ist um, das Ergebnis ist noch nicht gebucht */
  resultDue?: boolean;
  /** (Runde 3, Material) what the print keeps of a spool that was deleted afterwards (deleteSpool): its material and price per kg */
  material?: string; eurPerKg?: number;
  /** (Runde 3c) when the result was entered, kept for the first booked print of a workshop only: its small feast lasts for the rest of that day (ersterDruckFrisch, src/lib/erstertag.ts) */
  bookedAt?: ISODate;
  /** when its grams and hours were taken off (finishPrint, cancelPrint): `finishedAt` is the end of the print, often hours before. Tells a booking after a weighing from one before it (src/lib/zusammenfuehren.ts, `countedBy`) */
  takenAt?: ISODate;
  /** several spools (else missing): `spoolId` is then the first of them, `gramsPlanned` and `gramsUsed` stay the sum. Read it through src/lib/druckteile.ts */
  parts?: PrintPart[];
  /** why it failed or needed rework; the free words to it stand in `notes` */
  reasons?: PrintReason[];
  /** what its good result moved in the project (station from/to, milestones ticked): a correction to "Fehldruck" and a removal take exactly this back */
  moved?: { from?: Stage; to?: Stage; milestones?: Id[] };
}
export interface FileRef { id: Id; name: string; kind: 'foto' | 'skizze' | 'stl' | '3mf' | 'zeitraffer' | 'sonstiges'; createdAt: ISODate; /** Bild: eingebettete Bilddaten oder Adresse einer Datei auf dem Server */ dataUrl?: string; /** Datei auf dem Server zum Herunterladen */ url?: string; size?: number; /** a .3mf that was looked into when it was attached: it holds sliced plates, a print can be planned from it */ geschnitten?: boolean }
export type HistoryType = 'angelegt' | 'meilenstein' | 'version' | 'druck' | 'entscheidung' | 'fehler' | 'erfahrung' | 'material' | 'abgeschlossen' | 'notiz';
export interface HistoryEvent { id: Id; at: ISODate; type: HistoryType; title: string; detail?: string }

export interface Project {
  id: Id; name: string; description: string; type: string; areas: string[]; tags: string[];
  priority: 1 | 2 | 3; difficulty: 1 | 2 | 3 | 4 | 5; stage: Stage; progress: number; progressManual?: boolean;
  favorite: boolean; createdAt: ISODate; updatedAt: ISODate; archivedAt?: ISODate;
  island: IslandImageConfig;
  milestones: Milestone[]; versions: Version[]; files: FileRef[]; notes: string; experiences: string[];
  history: HistoryEvent[]; requiredSpools: { spoolId: Id; grams: number }[]; plannedHours?: number;
  templateOf?: Id; toolIds?: Id[]; deletedAt?: ISODate; isTemplate?: boolean; plannedStart?: ISODate; plannedEnd?: ISODate; difficultyReason?: string;
  /** station and progress at the moment the project was closed: „Wieder öffnen“ puts them back (reopenProject, src/store.ts) */
  beforeArchive?: { stage: Stage; progress: number };
  /** where a found model comes from (MakerWorld, Printables; http(s) only: normalizeState), and what its licence allows, in the owner's words */
  modelUrl?: string; modelLicence?: string;
}

export type DeviceKind = 'drucker' | 'ams' | 'trockner' | 'werkzeug';
/** Ein Punkt der Wartungs-Checkliste eines Geräts. Abgehakte Punkte bleiben als Protokoll stehen. */
export interface MaintenanceItem {
  id: Id; title: string; due: ISODate; done: boolean;
  /** womit erledigt: Mittel, Werkzeug (freier Text, z. B. „WD-40, Inbus 2 mm“) */
  note?: string;
  /** wann abgehakt */
  doneAt?: ISODate;
  /** Seite des Herstellers zu diesem Punkt (http/https) */
  url?: string;
  /** kehrt wieder: beim Abhaken entsteht der nächste Termin in so vielen Tagen */
  everyDays?: number;
  /** der abgehakte Punkt, aus dem dieser Folgetermin entstanden ist */
  from?: Id;
}
export interface Device {
  id: Id; name: string; model: string; kind: DeviceKind; status: 'bereit' | 'druckt' | 'wartung' | 'offline' | 'trocknet' | 'verfügbar' | 'im Einsatz' | 'fehlt';
  location: string; nozzle?: string; slots?: { index: number; spoolId?: Id }[]; hoursTotal: number;
  maintenance: MaintenanceItem[]; notes?: string; parentId?: Id; wattage?: number;
  /** when `hoursTotal` was last typed in by hand (else prints add to it): src/lib/zusammenfuehren.ts, AMOUNTS */
  hoursSetAt?: ISODate;
  /** Seriennummer des verknüpften Bambu-Druckers (Live-Status über die Bambu-Cloud) */
  bambuId?: string;
  /** Wartungsseite des Herstellers (http/https); leer = die bekannte Seite zum Modell, siehe src/lib/wartung.ts */
  maintenanceUrl?: string;
}

export interface Spool {
  id: Id; label: string; material: string; brand: string; colorName: string; colorHex: string;
  initialGrams: number; remainingGrams: number; reservedGrams: number; price?: number;
  /** the storage place, the owner's words. A slot never writes here: where a spool really is says `rollenort` (src/lib/rollenort.ts) */ location: string;
  /** the tray of a connected printer, as it reported it ("AMS A1"), kept by the Bambu sync */ tray?: string;
  openedAt?: ISODate; lastDriedAt?: ISODate; profile?: string; notes?: string; reorderUrl?: string;
  /** Kennung einer Rolle mit Marke aus dem AMS (vom Server aus der Marke gebildet): Daran erkennt der Abgleich sie wieder */
  bambuUid?: string;
  /** used up and put away: out of lists, selects and sums, kept for the history of its prints (retireSpool, src/store.ts) */
  emptiedAt?: ISODate;
  /** when the rest was last SET (scales, printer) and when grams were last taken off or given back by a booking: two people's bookings add up, a weighing is a statement (src/lib/zusammenfuehren.ts, AMOUNTS); `heldAt`: a PRINT last held grams back, released, took or gave them back */
  weighedAt?: ISODate; drawnAt?: ISODate; heldAt?: ISODate;
  /** (Runde 3c) what was booked by hand, for the life line of the spool (bookConsumption; src/lib/rollenleben.ts) */
  handBookings?: { id: Id; at: ISODate; grams: number; note?: string }[];
}

export interface ArchiveReport {
  id: Id; projectId: Id; completedAt: ISODate; result: string; versionsUsed: string[];
  printsTotal: number; printsFailed: number; /** cancelled prints that used filament or time (missing in reports from before 30.12.2026) */ printsCancelled?: number; gramsUsed: number; hours: number; costEur: number; lessons: string[];
}

/** `at`: the moment, or with `allDay` the day alone (UTC midnight of that day, read from the text like the dates of a project). `doneAt`: a reminder that was ticked. */
export interface Appointment { id: Id; title: string; at: ISODate; kind: 'termin' | 'erinnerung'; allDay?: boolean; projectId?: Id; doneAt?: ISODate }

export interface EnergyEntry { id: Id; at: ISODate; projectId?: Id; wh: number; pricePerKwh: number; source: 'messung' | 'schaetzung'; note?: string }

export interface ShoppingItem { id: Id; title: string; qty: string; price?: number; url?: string; projectId?: Id; done: boolean; /** when it was ticked: what was just bought is not suggested again (src/lib/einkauf.ts) */ doneAt?: ISODate; auto?: boolean; /** the spool this entry re-orders (Material: „Neue Rolle wie diese“) */ spoolId?: Id }

export interface Settings {
  theme: 'auto' | 'hell' | 'dunkel'; motion: 'auto' | 'reduziert' | 'voll'; showQuote: boolean;
  /** the place for weather, daylight and solar window. No place chosen yet: an empty name (NO_PLACE in src/seed.ts; ask with hasPlace, src/lib/weather.ts) */
  location: { name: string; lat: number; lon: number; tz: string };
  pvKwp: number; pricePerKwh: number; printerWatts: number; userName?: string;
  parallax?: number; notifications?: 'alle' | 'wichtig' | 'aus'; defaultPrinterId?: Id; preferredMaterials?: string[];
  /** Rollen im AMS laufend mit dem Material abgleichen (neue Rollen mit Marke anlegen, Rest und Fach nachführen) */
  bambuSpoolSync?: boolean;
  /** Jahreszeit: automatisch nach Datum oder fest (Vorschau) */
  season?: 'auto' | 'fruehling' | 'sommer' | 'herbst' | 'winter';
  /** the card „Erste Schritte“ on Start was put away with „Ausblenden“ (src/ui/ErsteSchritte.tsx) */
  firstStepsHidden?: boolean;
  /** prints of a Bambu printer this person does not want to be asked about („Nicht fragen“, src/lib/unbekannterDruck.ts) */
  bambuStumm?: string[];
}

export interface WeatherHour { time: string; temp: number; code: number; precipProb: number; precip: number; cloud: number; ghi: number; isDay: boolean; wind: number; gust?: number; pressure?: number; uv?: number; feels?: number; humidity?: number; windDir?: number }
export interface WeatherDay { date: string; code: number; tmax: number; tmin: number; sunrise: string; sunset: string; daylightSec: number; precipSum: number; ghiSum: number; gustMax?: number; uvMax?: number; precipProbMax?: number; windMax?: number; windDir?: number }
export interface WeatherData {
  current: { time: string; temp: number; feels: number; humidity: number; precip: number; code: number; cloud: number; wind: number; isDay: boolean; pressure?: number; uv?: number; gust?: number; windDir?: number };
  hourly: WeatherHour[]; daily: WeatherDay[];
  /** which set of fields the answer was asked with (WEATHER_FIELDS, lib/weather.ts): an older stored forecast is fetched again at once */
  v?: number;
}
/** fetchedAt: date of the data. triedAt: last try, set only after a failed one (or to ask again at once). lat/lon: the place the data belongs to (missing in an older cache). */
export interface WeatherCache { fetchedAt: ISODate; data: WeatherData; error?: string; triedAt?: ISODate; lat?: number; lon?: number }

export interface PersistedState {
  version: number; seededAt?: ISODate;
  projects: Project[]; devices: Device[]; spools: Spool[]; tasks: Task[]; prints: PrintJob[];
  reports: ArchiveReport[]; appointments: Appointment[]; shopping: ShoppingItem[]; settings: Settings; weather?: WeatherCache; energy?: EnergyEntry[];
}
