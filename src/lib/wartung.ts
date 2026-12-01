/**
 * Wartung nach dem Hersteller: Zu bekannten Modellen kennt die App die Wartungsseite des Herstellers und eine kurze Checkliste
 * (nur die Punkte und ihr Abstand, keine eigene Anleitung: Wie es geht, steht auf der verlinkten Seite). Die Adressen stammen aus der
 * Websuche vom 1.12.2026 (Bambu Lab Wiki, Prusa-Hilfe, englische Fassung, wo es keine deutsche gab). Ändert der Hersteller seine
 * Seite, trägt der Nutzer am Gerät einen eigenen Link ein (`Device.maintenanceUrl`), der immer Vorrang hat.
 */
import type { Device } from '../types';

export interface Wartungspunkt { title: string; days: number; /** eigene Seite des Herstellers zu diesem Punkt, sonst die Seite des Modells */ url?: string }
interface Vorlage { match: RegExp; url: string; seite: string; punkte: Wartungspunkt[] }
const B = 'https://wiki.bambulab.com/en';
const COREXY: Wartungspunkt[] = [
  { title: 'Lüfter auf Staub prüfen', days: 7 },
  { title: 'X-Achse: Carbonstangen reinigen (kein Fett)', days: 30 },
  { title: 'Y- und Z-Stangen auf Staub prüfen', days: 30 },
  { title: 'Z-Spindeln fetten', days: 90 },
  { title: 'Y- und Z-Stangen: Rostschutz auftragen', days: 90 },
  { title: 'Filamentschneider prüfen (alle 3–5 Rollen)', days: 60 },
  { title: 'Aktivkohlefilter tauschen, falls vorhanden', days: 60 },
];
const BETTSCHUBSER: Wartungspunkt[] = [
  { title: 'Lüfter auf Staub prüfen', days: 7 },
  { title: 'Y-Führung ölen', days: 30 },
  { title: 'X- und Z-Führungen reinigen und ölen', days: 30 },
  { title: 'Spindeln und Umlenkrolle schmieren', days: 90 },
  { title: 'Extruder-Zahnrad reinigen (alle 5 Rollen)', days: 60 },
  { title: 'Filamentschneider tauschen (alle 10–15 Rollen)', days: 180 },
];
const VORLAGEN: Vorlage[] = [
  { match: /\ba1[\s-]*mini\b/, url: `${B}/a1-mini/maintenance/period-maintenance`, seite: 'Bambu Lab Wiki: A1 mini Maintenance Guidelines', punkte: BETTSCHUBSER },
  { match: /\ba1\b/, url: `${B}/a1/maintenance/basic-maintenance`, seite: 'Bambu Lab Wiki: A1 Maintenance Guidelines', punkte: BETTSCHUBSER },
  { match: /\bx1(c|e)?\b|x1[\s-]*carbon/, url: `${B}/x1/maintenance/basic-maintenance`, seite: 'Bambu Lab Wiki: X1 Maintenance Recommendation', punkte: [...COREXY.slice(0, 1), { title: 'Extruder-Zahnräder prüfen und reinigen', days: 7 }, ...COREXY.slice(1), { title: 'Lidar und Kammerkamera reinigen', days: 30 }] },
  { match: /\bp1(p|s)?\b/, url: `${B}/p1/maintenance/p1p-maintenance`, seite: 'Bambu Lab Wiki: P1 series Maintenance Recommendation', punkte: [...COREXY, { title: 'PTFE-Schlauch prüfen (nach etwa 10 Rollen)', days: 90 }] },
  { match: /\bx2d\b/, url: `${B}/x2d`, seite: 'Bambu Lab Wiki: X2D', punkte: [{ title: 'XY-Achsen reinigen und schmieren', days: 60, url: `${B}/p2s/maintenance/lubricate-x-y-z-axis` }, { title: 'Z-Achse reinigen und schmieren', days: 120, url: `${B}/p2s/maintenance/lubricate-x-y-z-axis` }, { title: 'Filter tauschen', days: 60 }] },
  { match: /\bp2s\b/, url: `${B}/p2s/maintenance/period-maintenance`, seite: 'Bambu Lab Wiki: P2S Regular Cleaning and Maintenance', punkte: [{ title: 'XY-Achsen reinigen und schmieren', days: 30 }, { title: 'Z-Achse warten', days: 90 }, { title: 'Kamera reinigen', days: 180 }] },
  { match: /\bh2d\b/, url: `${B}/h2/maintenance/period-maintenance`, seite: 'Bambu Lab Wiki: H2D Regular cleaning and maintenance', punkte: [{ title: 'X-, Y- und Z-Achse reinigen und schmieren', days: 30 }, { title: 'Gehäuse, Heizbett, Werkzeugkopf und Kameras reinigen', days: 90 }] },
  { match: /\bh2s\b/, url: `${B}/h2s/maintenance/period-maintenance`, seite: 'Bambu Lab Wiki: H2S Regular Maintenance and Cleaning', punkte: [] },
  { match: /\bh2c\b/, url: `${B}/h2c/maintenance/period-maintenance`, seite: 'Bambu Lab Wiki: H2C Regular Cleaning and Maintenance', punkte: [] },
  { match: /ams[\s-]*2[\s-]*pro/, url: `${B}/ams-2-pro/maintenance/basic-maintenance`, seite: 'Bambu Lab Wiki: AMS 2 Pro Maintenance Recommendation', punkte: [{ title: 'Einzug, Kupplungen und Welle von Staub befreien', days: 30 }, { title: 'Trockenmittel prüfen', days: 35 }, { title: 'Einzugstrichter auf Verschleiß prüfen', days: 90 }] },
  { match: /\bmk4s?\b|\bmk3[.,]9s?\b/, url: 'https://help.prusa3d.com/de/article/regular-printer-maintenance-mk4-s-mk3-9-s_419000', seite: 'Prusa: Regelmäßige Wartung des Druckers (MK4/S, MK3.9/S)', punkte: [] },
  { match: /prusa[\s-]*xl\b|\boriginal prusa xl\b/, url: 'https://help.prusa3d.com/article/regular-printer-maintenance-xl_401237', seite: 'Prusa: Regular printer maintenance (XL)', punkte: [] },
];
const vorlage = (d: Pick<Device, 'name' | 'model'>): Vorlage | undefined => { const t = `${d.model} ${d.name}`.toLowerCase(); return VORLAGEN.find((v) => v.match.test(t)); };

/** Die Wartungsseite zu einem Gerät: der eigene Link, sonst die bekannte Seite zum Modell, sonst nichts. */
export function wartungsseite(d: Pick<Device, 'name' | 'model' | 'maintenanceUrl'>): { url: string; seite: string; eigen: boolean } | null {
  if (d.maintenanceUrl && /^https?:\/\//i.test(d.maintenanceUrl)) { let host = ''; try { host = new URL(d.maintenanceUrl).hostname; } catch { /* stays empty */ } return { url: d.maintenanceUrl, seite: host || 'eigener Link', eigen: true }; }
  const v = vorlage(d); return v ? { url: v.url, seite: v.seite, eigen: false } : null;
}
/** Die Punkte der Hersteller-Checkliste zu einem Gerät (leer, wenn zum Modell nur die Seite bekannt ist). */
export const wartungspunkte = (d: Pick<Device, 'name' | 'model'>): Wartungspunkt[] => vorlage(d)?.punkte ?? [];
export const ABSTAND: [number, string][] = [[0, 'einmalig'], [7, 'wöchentlich'], [14, 'alle 2 Wochen'], [30, 'monatlich'], [60, 'alle 2 Monate'], [90, 'alle 3 Monate'], [180, 'halbjährlich'], [365, 'jährlich']];
export const abstandText = (days?: number) => (days ? ABSTAND.find(([n]) => n === days)?.[1] ?? `alle ${days} Tage` : '');
