// The addresses of stored files inside the entries of a workshop. Apart from the reading of backups (sicherung.ts), because the
// store needs only this part and is in the first file of the app.
/** The lists of a workshop as they stand in a backup, in the order the line names them. */
export const LISTEN = [['projects', 'Projekt', 'Projekte'], ['spools', 'Rolle', 'Rollen'], ['prints', 'Druck', 'Drucke'], ['devices', 'Gerät', 'Geräte'], ['tasks', 'Aufgabe', 'Aufgaben'],
  ['appointments', 'Termin', 'Termine'], ['shopping', 'Einkauf', 'Einkäufe'], ['reports', 'Bericht', 'Berichte'], ['energy', 'Energiewert', 'Energiewerte']] as const;

const ADRESSE = /\/api\/files\/([a-f0-9]{32})(?=")/g;
/** The stored files a backup speaks of (their numbers, each once). */
export const genannteDateien = (text: string): string[] => [...new Set([...text.matchAll(ADRESSE)].map((m) => m[1]))];
/** The same text with the new addresses of the files that were stored again. */
export const mitNeuenAdressen = (text: string, neu: Map<string, string>): string => (neu.size ? text.replace(ADRESSE, (alt, id: string) => neu.get(id) ?? alt) : text);
/** How many of these files the workshop on screen names (an import puts them back into the entries). */
export const davonHier = (hier: object, neu: Map<string, string>): number => (neu.size ? genannteDateien(JSON.stringify(LISTEN.map(([k]) => (hier as Record<string, unknown>)[k]))).filter((x) => neu.has(x)).length : 0);
/** Entries with the new addresses of files that were missing. An entry that names none of them stays the same object. */
export const flicken = <T>(eintraege: T[], neu: Map<string, string>): T[] => (neu.size ? eintraege.map((x) => { const t = JSON.stringify(x), n = mitNeuenAdressen(t, neu); return n === t ? x : JSON.parse(n) as T; }) : eintraege);
