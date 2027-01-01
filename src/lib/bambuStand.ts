/**
 * What a Bambu printer reports, in words, and what a report means: printing, over, failed; without React, store and server
 * (test: `node scripts/bambu-stand-test.mjs`). src/lib/bambu.ts hands all of this on, so a view imports from there. Only read:
 * nothing here books a print, and a state nobody knows gets no meaning (it is neither at work nor over).
 */
import type { BambuDevice, BambuLive, BambuState } from './bambu';
import { fmtDuration } from './format.ts';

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
