/**
 * Bambu-Drucker über die Bambu-Cloud (experimentell): Der Server hält die Verbindung,
 * die Oberfläche zeigt nur den gemeldeten Stand. Es wird nichts an den Drucker geschickt und nichts von selbst gebucht.
 */
import { useMemo, useSyncExternalStore } from 'react';
import { internals } from './cloud';
import { fmtDuration } from './format';
import { jetzigeRolle } from './druckteile';
import { isDemo } from './workspace';
import { useNow } from './time';
import { useStore, printProgress, printRemainingMin } from '../store';
import type { Device } from '../types';
import { rollenAbgleich, bibliothekAbgleich } from './bambuRollen';
import { id as neueId } from './format';
export { trayName, amsName, trayOrt, trayRest } from './bambuRollen';

/** Ein Fach des AMS (oder der Rollenhalter außen, `slot` 254). `remain` in Prozent, nur bei Rollen mit Marke bekannt. */
export interface BambuTray { slot: number; empty?: boolean; type?: string; name?: string; color?: string; remain?: number; grams?: number; tempMin?: number; tempMax?: number; tag?: boolean; /** Kennung einer Rolle mit Marke (nicht die Marke selbst) */ uid?: string; /** Bambus Farbcode, z. B. „G00-N00“ */ code?: string; /** Trocknung, wie sie der Hersteller des Filaments angibt */ dryTemp?: number; dryHours?: number }
/** Eine AMS-Einheit. `id` ab 128: ein AMS HT (ein Fach). `dryMin`: Die Einheit trocknet gerade, so viele Minuten noch. */
export interface BambuAms { id: number; humidity?: number; humidityPct?: number; temp?: number; dryMin?: number; trays: BambuTray[] }
/** Ein Druckauftrag aus der Liste der Bambu-Cloud. `cover`: der Server hat ein Vorschaubild dazu. */
export interface BambuJob { id?: string; title?: string; grams?: number; minutes?: number; start?: string; end?: string; status?: number; cover?: boolean; filaments?: { type?: string; color?: string; grams?: number; slot?: number }[] }
export interface BambuLive {
  at: number; state?: string; percent?: number; remainingMin?: number; file?: string; nozzle?: number; nozzleTarget?: number; bed?: number; bedTarget?: number; chamber?: number; layer?: number; layers?: number;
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
function useDemoBambu(): BambuState {
  const { devices, prints, spools } = useStore((st) => st); const now = useNow(5000).getTime();
  return useMemo(() => {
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
    return { wid: null, available: true, canManage: false, linked: out.length > 0, account: 'Beispiel', status: out.length ? 'verbunden' : 'aus', devices: out };
  }, [devices, prints, spools, now]);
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
 */
export function rollenUebernehmen(anlegen: 'alle' | 'marke'): { neu: number; geaendert: number } {
  if (isDemo || !state.wid || leseRolle()) return { neu: 0, geaendert: 0 };
  const st = useStore.getState();
  // with the library of the account at hand it is the source (all spools, weights in grams); otherwise the trays of the printers
  const r = bibliothek.wid === state.wid && bibliothek.list.length ? bibliothekAbgleich(bibliothek.list, state.devices.map((d) => d.name), st.spools, { anlegen: true }) : rollenAbgleich(state.devices, st.spools, { anlegen, newId: () => neueId('s') });
  for (const sp of r.rollen) st.upsertSpool(sp);
  return { neu: r.neu, geaendert: r.geaendert };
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
const post = async <T = { ok: boolean }>(what: string, json: unknown) => { if (!state.wid) throw new Error('Keine Werkstatt geöffnet.'); return internals.call<T>(`/workshops/${state.wid}/bambu/${what}`, { json }); };
/** Anmelden; `need: 'code'` heißt: Bambu hat einen Code an die Adresse geschickt. */
export async function bambuLogin(account: string, password: string, code: string) { const r = await post<{ ok: boolean; need?: 'code'; devices?: number }>('login', { account, password: code ? '' : password, code }); if (!r.need) await loadBambu(); return r; }
export const bambuSendCode = (account: string) => post('code', { account });
export async function bambuLogout() { await post('logout', {}); await loadBambu(); }

export const STATE: Record<string, string> = { RUNNING: 'druckt', PREPARE: 'bereitet vor', SLICING: 'bereitet vor', PAUSE: 'pausiert', FINISH: 'fertig', FAILED: 'Fehler', IDLE: 'bereit', INIT: 'startet', OFFLINE: 'offline' };
export const isBusy = (l: BambuLive | null | undefined) => !!l && (l.state === 'RUNNING' || l.state === 'PAUSE' || l.state === 'PREPARE' || l.state === 'SLICING');
/** Ob der letzte Druck zu Ende ist und wie: der Zustand bleibt stehen, bis der Drucker etwas Neues beginnt. Nur gelesen, nichts wird gebucht. */
export const bambuEnde = (d: BambuDevice): 'fertig' | 'abgebrochen' | null => (d.live?.state === 'FINISH' ? 'fertig' : d.live?.state === 'FAILED' ? 'abgebrochen' : null);
/** Was der Drucker gerade tut (Feld `stg_cur` der Meldung; Liste nach den bekannten Werten, unbekannte bleiben ohne Text). */
const STAGE: Record<number, string> = { 0: 'druckt', 1: 'vermisst das Druckbett', 2: 'heizt das Druckbett', 3: 'prüft die Mechanik', 4: 'wechselt das Filament', 5: 'pausiert', 6: 'Pause: Filament ist aus', 7: 'heizt die Düse', 8: 'kalibriert den Materialfluss', 9: 'prüft die Druckplatte', 10: 'prüft die erste Schicht', 11: 'erkennt die Druckplatte', 12: 'kalibriert den Sensor', 13: 'fährt in die Grundstellung', 14: 'reinigt die Düse', 15: 'prüft die Düsentemperatur', 16: 'von dir pausiert', 17: 'Pause: Frontklappe', 18: 'kalibriert den Sensor', 19: 'kalibriert den Materialfluss', 20: 'Pause: Düsentemperatur', 21: 'Pause: Betttemperatur', 22: 'zieht das Filament zurück', 23: 'pausiert', 24: 'lädt das Filament', 25: 'kalibriert die Motoren', 26: 'Pause: AMS nicht erreichbar', 27: 'Pause: Lüfter der Düse', 28: 'Pause: Kammertemperatur', 29: 'kühlt die Kammer ab', 30: 'pausiert (im Druck vorgesehen)', 31: 'prüft die Motoren', 32: 'Pause: Düse verklebt', 33: 'Pause: Schneidemesser', 34: 'Pause: erste Schicht', 35: 'Pause: Düse verstopft' };
/** Der Zustand in Worten: beim Drucken die genaue Phase, sonst der Zustand. */
export function bambuPhase(l: BambuLive | null | undefined, online = true): string {
  if (!l || !l.state) return online ? 'online, noch kein Stand' : 'offline';
  if ((l.state === 'RUNNING' || l.state === 'PREPARE' || l.state === 'PAUSE') && l.stage !== undefined && l.stage > 0 && STAGE[l.stage]) return STAGE[l.stage];
  return STATE[l.state] ?? l.state.toLowerCase();
}
export const SPEED: Record<number, string> = { 1: 'leise', 2: 'Standard', 3: 'Sport', 4: 'Ludicrous' };
export const wifiText = (dbm: number) => (dbm >= -55 ? 'sehr gut' : dbm >= -67 ? 'gut' : dbm >= -75 ? 'mittel' : 'schwach');
/** „fertig um 14:32“, an einem anderen Tag mit Wochentag. */
export function bambuEta(l: BambuLive | null | undefined, now: number): string | null {
  if (!l || !isBusy(l) || !l.remainingMin) return null; const t = new Date(Math.max(now, l.at + l.remainingMin * 60_000));   // (the same end as laeufe, src/lib/tagwerk.ts)
  const same = t.toDateString() === new Date(now).toDateString();
  return `fertig ${same ? 'um' : `${t.toLocaleDateString('de-AT', { weekday: 'short' })} um`} ${t.toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' })}`;
}
/** Ob ein Fach gerade das aktive ist (`tray_now`: Einheit × 4 + Fach; beim AMS HT die Kennung der Einheit; außen 254/255). */
export const trayActive = (l: BambuLive, unit: number, slot: number) => l.trayNow !== undefined && l.trayNow === (slot >= 254 ? slot : unit >= 128 ? unit : unit * 4 + slot);
export const STATUS_TEXT: Record<BambuState['status'], string> = { aus: 'nicht verbunden', verbindet: 'verbindet …', verbunden: 'verbunden', getrennt: 'getrennt, neuer Versuch läuft', anmeldung: 'Anmeldung abgelaufen', fehler: 'Bambu-Cloud nicht erreichbar' };
/** Eine Zeile für die Anzeige, z. B. „druckt 42 % · noch 1 h 10 min · Halter.3mf“. */
export function bambuLine(d: BambuDevice | undefined): string | null {
  if (!d) return null; const l = d.live;
  if (!l || !l.state) return d.online ? 'online, noch kein Stand' : 'offline';
  const busy = l.state === 'RUNNING' || l.state === 'PAUSE' || l.state === 'PREPARE';
  return [STATE[l.state] ?? l.state.toLowerCase(), busy && l.percent !== undefined ? `${Math.round(l.percent)} %` : null, busy && l.remainingMin ? `noch ${fmtDuration(l.remainingMin)}` : null, busy && l.file ? l.file : null,
    l.nozzle !== undefined && (busy || l.nozzle > 45) ? `Düse ${l.nozzle} °C` : null].filter(Boolean).join(' · ');
}
