/**
 * Bambu-Drucker über die Bambu-Cloud (experimentell): Der Server hält die Verbindung,
 * die Oberfläche zeigt nur den gemeldeten Stand. Es wird nichts an den Drucker geschickt und nichts von selbst gebucht.
 */
import { useSyncExternalStore } from 'react';
import { internals } from './cloud';
import { jetzigeRolle, rollenImDruck } from './druckteile';
import { isDemo } from './workspace';
import { useNow } from './time';
import { useStore, printProgress, printRemainingMin } from '../store';
import type { Device, PrintJob, Spool } from '../types';
import { id as neueId } from './format';

/** Ein Fach des AMS (oder der Rollenhalter außen, `slot` 254). `remain` in Prozent, nur bei Rollen mit Marke bekannt. */
export interface BambuTray { slot: number; empty?: boolean; type?: string; name?: string; color?: string; remain?: number; grams?: number; tempMin?: number; tempMax?: number; tag?: boolean; /** Kennung einer Rolle mit Marke (nicht die Marke selbst) */ uid?: string; /** Bambus Farbcode, z. B. „G00-N00“ */ code?: string; /** Trocknung, wie sie der Hersteller des Filaments angibt */ dryTemp?: number; dryHours?: number }
/** Eine AMS-Einheit. `id` ab 128: ein AMS HT (ein Fach). `dryMin`: Die Einheit trocknet gerade, so viele Minuten noch. */
export interface BambuAms { id: number; humidity?: number; humidityPct?: number; temp?: number; dryMin?: number; trays: BambuTray[] }
/** Ein Druckauftrag aus der Liste der Bambu-Cloud. `cover`: der Server hat ein Vorschaubild dazu. */
export interface BambuJob { id?: string; title?: string; grams?: number; minutes?: number; start?: string; end?: string; status?: number; cover?: boolean; filaments?: { type?: string; color?: string; grams?: number; slot?: number }[] }
export interface BambuLive {
  at: number; state?: string; /** the numbers of the job, as the printer names them (none for a print from the memory card) */ nr?: string[]; /** when the print began (ms), where the printer says it */ start?: number; percent?: number; remainingMin?: number; file?: string; nozzle?: number; nozzleTarget?: number; bed?: number; bedTarget?: number; chamber?: number; layer?: number; layers?: number;
  speed?: number; stage?: number; wifi?: number; fan?: number; nozzleSize?: string; error?: number; hms?: number; /** Meldungen des Druckers als Codes in Bambus Schreibweise (HMS_0300_0100_0001_0004), höchstens 8; ohne Deutung */ hmsCodes?: string[]; light?: boolean; ams?: BambuAms[]; trayNow?: number; ext?: BambuTray;
  /** Drucker mit zwei Werkzeugköpfen: je Düse Temperatur und Ziel, eine davon arbeitet (0 = rechts, 1 = links, wie bei Bambus H2D) */
  nozzles?: { id: number; temp: number; target: number; active?: boolean }[];
}
/** Eine Rolle der Filament-Bibliothek des Bambu-Kontos (Gewichte in Gramm; `dev`: Platz des Druckers in der Liste; `uid` wie am Fach). */
export interface BambuFilament { id: string; vendor?: string; type?: string; name?: string; color?: string; colors?: string[]; rest?: number; gewicht?: number; support?: boolean; leer?: boolean; uid?: string; note?: string; code?: string; fid?: string; inPrinter?: boolean; dev?: number; ams?: number; slot?: number }
export interface BambuDevice { id: string; name: string; model: string; online: boolean; live: BambuLive | null; job?: BambuJob | null; recent?: BambuJob[] }
export interface BambuState { wid: number | null; available: boolean; canManage: boolean; linked: boolean; account: string | null; status: 'aus' | 'verbindet' | 'verbunden' | 'getrennt' | 'anmeldung' | 'fehler'; devices: BambuDevice[]; /** Rollen in der Filament-Bibliothek des Kontos, soweit der Server sie schon kennt */ library?: number | null; libraryAt?: number | null }

const EMPTY: BambuState = { wid: null, available: false, canManage: false, linked: false, account: null, status: 'aus', devices: [] };
let state = EMPTY; const subs = new Set<() => void>();
const set = (next: BambuState) => { state = next; subs.forEach((f) => f()); };
const useReal = (): BambuState => useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => state);
/** Der gemeldete Stand der Drucker. In der Beispiel-Werkstatt ein Beispiel aus den Demodaten (kein Konto, keine Cloud). */
export const useBambu: () => BambuState = isDemo ? useDemoBambu : useReal;
/** Der Bambu-Drucker zu einem Gerät der Werkstatt (über `bambuId`; in der Beispiel-Werkstatt über die Geräte-Id). */
export const bambuFor = (b: BambuState, d: Device | undefined): BambuDevice | undefined => (d ? b.devices.find((x) => x.id === (d.bambuId ?? (isDemo ? `demo:${d.id}` : ''))) : undefined);
/** Adresse des Vorschaubilds eines Auftrags (der Server reicht es durch), oder nichts. */
export const coverUrl = (b: BambuState, job: BambuJob | null | undefined): string | undefined => (job?.cover && job.id && b.wid ? `/api/workshops/${b.wid}/bambu/cover/${job.id}` : undefined);
/** Was die Drucker wirklich melden, ohne Namen, Nummern und Adressen (nur Eigentümer): zum Nachsehen, wenn etwas fehlt. */
export async function bambuDiagnose(): Promise<string> { if (!state.wid) throw new Error('Keine Werkstatt geöffnet.'); return JSON.stringify(await internals.call(`/workshops/${state.wid}/bambu/diagnose`), null, 1); }

// ---- Beispiel-Werkstatt: ein Stand, wie ihn ein Drucker melden würde, aus den Demodaten (läuft mit dem Beispieldruck mit) ----
let demoMerk: { devices: Device[]; prints: PrintJob[]; spools: Spool[]; now: number; stand: BambuState } | undefined;
/**
 * Der Stand der Beispiel-Werkstatt zu diesem Augenblick. Rechnet nur aus dem, was hineingeht, und hält EIN Ergebnis: dieselben
 * Listen und dieselbe Zeit geben dasselbe Objekt zurück. So teilen sich alle Stellen, die `useBambu()` rufen, einen Stand
 * (wie in einer echten Werkstatt), statt dass jede alle fünf Sekunden ihren eigenen baut.
 */
export function demoStand(devices: Device[], prints: PrintJob[], spools: Spool[], now: number): BambuState {
  const m = demoMerk; if (m && m.devices === devices && m.prints === prints && m.spools === spools && m.now === now) return m.stand;
  const out: BambuDevice[] = devices.filter((d) => d.kind === 'drucker').map((d) => {
    const job = prints.find((p) => p.printerId === d.id && p.status === 'läuft'); const ams = devices.find((x) => x.kind === 'ams' && x.parentId === d.id);
    const tray = (sl: { index: number; spoolId?: string }): BambuTray => { const sp = spools.find((x) => x.id === sl.spoolId); return sp ? { slot: sl.index - 1, type: sp.material, name: sp.label, color: sp.colorHex, remain: Math.round(Math.min(1, sp.remainingGrams / Math.max(1, sp.initialGrams)) * 100), grams: sp.initialGrams, tag: true } : { slot: sl.index - 1, empty: true }; };
    const units: BambuAms[] | undefined = ams?.slots?.length ? [{ id: 0, humidityPct: 18, temp: 26, trays: ams.slots.map(tray) }] : undefined;
    const active = job && ams?.slots ? ams.slots.find((sl) => sl.spoolId === jetzigeRolle(job)) : undefined; const sp = job ? spools.find((x) => x.id === jetzigeRolle(job)) : undefined;
    const recent: BambuJob[] = prints.filter((p) => p.printerId === d.id && p.status === 'fertig').sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? '')).slice(0, 5).map((p) => ({ id: `demo-${p.id}`, title: p.name, grams: p.gramsUsed ?? p.gramsPlanned, minutes: p.estimatedMinutes, start: p.startedAt, end: p.finishedAt, status: p.result === 'fehldruck' ? 3 : 2 }));
    if (!job) return { id: `demo:${d.id}`, name: d.name, model: d.model, online: d.status !== 'offline', live: d.status === 'offline' ? null : { at: now, state: 'IDLE', nozzle: 27, nozzleTarget: 0, bed: 24, bedTarget: 0, chamber: 25, wifi: -52, fan: 0, nozzleSize: '0.4', light: false, ams: units, trayNow: 255 }, job: null, recent };
    const f = printProgress(job, now); const layers = 240; const hot = /PETG|ABS|ASA/i.test(sp?.material ?? '') ? 250 : 220; const bed = /ABS|ASA/i.test(sp?.material ?? '') ? 100 : /PETG/i.test(sp?.material ?? '') ? 75 : 60;
    return { id: `demo:${d.id}`, name: d.name, model: d.model, online: true,
      live: { at: now, state: job.resultDue ? 'FINISH' : 'RUNNING', percent: Math.round(f * 100), remainingMin: printRemainingMin(job, now), file: job.name, nozzle: hot - 1, nozzleTarget: hot, bed, bedTarget: bed, chamber: 38, layer: Math.max(1, Math.round(f * layers)), layers, speed: 2, stage: 0, wifi: -48, fan: 70, nozzleSize: '0.4', light: true, ams: units, trayNow: active ? active.index - 1 : 255 },
      job: { id: `demo-${job.id}`, title: job.name, grams: job.gramsPlanned, minutes: job.estimatedMinutes, start: job.startedAt, filaments: sp ? [{ type: sp.material, color: sp.colorHex, grams: job.gramsPlanned, slot: active ? active.index - 1 : undefined }] : undefined }, recent };
  });
  const stand: BambuState = { wid: null, available: true, canManage: false, linked: out.length > 0, account: 'Beispiel', status: out.length ? 'verbunden' : 'aus', devices: out };
  demoMerk = { devices, prints, spools, now, stand }; return stand;
}
// (only the three lists it reads, never the whole store: a hint, a typed draft or an opened sheet must not redraw every place
// that shows a printer; the stage with all islands is one of them)
function useDemoBambu(): BambuState {
  const devices = useStore((st) => st.devices), prints = useStore((st) => st.prints), spools = useStore((st) => st.spools);
  return demoStand(devices, prints, spools, useNow(5000).getTime());
}

/** Stand der Werkstatt laden; `null` trennt (abgemeldet, andere Werkstatt). */
export async function loadBambu(wid: number | null = state.wid) {
  if (!wid) { set(EMPTY); return; }
  if (wid !== state.wid) { set({ ...EMPTY, wid }); bibliothek = { wid: null, list: [], at: 0 }; }
  try { const r = await internals.call<Omit<BambuState, 'wid'>>(`/workshops/${wid}/bambu`); if (state.wid === wid) { set({ ...r, wid }); if (useStore.getState().settings.bambuSpoolSync) void abgleichLaufend(); } } catch { /* beim nächsten Hinweis des Servers */ }
}
/**
 * Die Rollen in den Druckern ins Material übernehmen (src/lib/bambuRollen.ts). 'alle': der Knopf, legt jede unbekannte Rolle an.
 * 'marke': der laufende Abgleich (Einstellung `bambuSpoolSync`). Mit geladener Bibliothek legt er jede neue Rolle der Bibliothek an (so steht es
 * am Schalter; eine im Material gelöschte Rolle kommt also wieder, solange sie dort steht), ohne Bibliothek nur Rollen mit Marke; Rest und Fach werden nachgeführt.
 * Nie in der Beispiel-Werkstatt, nie für Mitglieder, die nur lesen (deren Speichern lehnt der Server ohnehin ab).
 * Der Rest einer Rolle, von der ein laufender Druck nimmt, wartet auf dessen Ergebnis. `ohneRest`: neue Rollen, deren Rest niemand nennt (0 g).
 */
export function rollenUebernehmen(anlegen: 'alle' | 'marke'): { neu: number; geaendert: number; ohneRest: number } {
  if (isDemo || !state.wid || leseRolle() || !rollen) return { neu: 0, geaendert: 0, ohneRest: 0 };
  const st = useStore.getState(), imDruck = new Set(st.prints.filter((p) => p.status === 'läuft').flatMap((p) => rollenImDruck(p)));
  // with the library of the account at hand it is the source (all spools, weights in grams); otherwise the trays of the printers
  const r = bibliothek.wid === state.wid && bibliothek.list.length ? rollen.bibliothekAbgleich(bibliothek.list, state.devices.map((d) => d.name), st.spools, { anlegen: true, imDruck }) : rollen.rollenAbgleich(state.devices, st.spools, { anlegen, newId: () => neueId('s'), imDruck });
  for (const sp of r.rollen) st.upsertSpool(sp);
  return { neu: r.neu, geaendert: r.geaendert, ohneRest: r.ohneRest };
}
let bibliothek: { wid: number | null; list: BambuFilament[]; at: number } = { wid: null, list: [], at: 0 };
/** Die Filament-Bibliothek des Bambu-Kontos vom Server holen (`frisch`: der Server fragt die Cloud neu, wenn seine Liste älter als 30 s ist). */
export async function bibliothekLaden(frisch = false): Promise<BambuFilament[]> {
  const wid = state.wid; if (!wid) throw new Error('Keine Werkstatt geöffnet.');
  const r = await internals.call<{ linked: boolean; filaments: BambuFilament[]; error?: string | null }>(`/workshops/${wid}/bambu/filaments${frisch ? '?frisch=1' : ''}`);
  if (r.error && !r.filaments.length) throw new Error(r.error === 'anmeldung' ? 'Die Anmeldung bei Bambu ist abgelaufen.' : 'Die Bambu-Cloud hat die Bibliothek nicht geliefert.');
  if (state.wid === wid) { bibliothek = { wid, list: r.filaments, at: Date.now() }; set({ ...state, library: r.filaments.length }); }
  return r.filaments;
}
/** Der laufende Abgleich: die Bibliothek höchstens alle fünf Minuten neu holen, dann das Material nachführen. */
let laufend = false;
async function abgleichLaufend() {
  if (laufend || isDemo || leseRolle()) return; laufend = true;
  try { if (bibliothek.wid !== state.wid || Date.now() - bibliothek.at > 300_000) await bibliothekLaden().catch(() => { /* dann nach den Fächern */ }); rollenUebernehmen('marke'); } finally { laufend = false; }
}
let leseRolle: () => boolean = () => false;
/** Von src/lib/live.ts gesetzt (das diese Datei schon einbindet): ob das Mitglied in der geöffneten Werkstatt nur lesen darf. */
export const setLeseRolle = (f: () => boolean) => { leseRolle = f; };
type Rollenwerk = Pick<typeof import('./bambuRollen'), 'rollenAbgleich' | 'bibliothekAbgleich'>;
let rollen: Rollenwerk | undefined;
/**
 * Von src/lib/live.ts gesetzt: das Rechenwerk des Rollenabgleichs (src/lib/bambuRollen.ts). Diese Datei steht im Hauptskript und
 * bindet es deshalb nicht selbst ein: Es kommt mit live.ts, der einzigen Stelle, die `loadBambu` ruft. Ohne live.ts ist keine
 * Werkstatt geöffnet, und `rollenUebernehmen` übernimmt ohnehin nichts.
 */
export const setRollenwerk = (m: Rollenwerk) => { rollen = m; };
const post = async <T = { ok: boolean }>(what: string, json: unknown) => { if (!state.wid) throw new Error('Keine Werkstatt geöffnet.'); return internals.call<T>(`/workshops/${state.wid}/bambu/${what}`, { json }); };
/** Anmelden; `need: 'code'` heißt: Bambu hat einen Code an die Adresse geschickt. */
export async function bambuLogin(account: string, password: string, code: string) { const r = await post<{ ok: boolean; need?: 'code'; devices?: number }>('login', { account, password: code ? '' : password, code }); if (!r.need) await loadBambu(); return r; }
export const bambuSendCode = (account: string) => post('code', { account });
export async function bambuLogout() { await post('logout', {}); await loadBambu(); }

export { STATE, SPEED, STATUS_TEXT, bambuEnde, bambuEta, bambuLine, bambuPhase, isBusy, trayActive, wifiText } from './bambuStand';
