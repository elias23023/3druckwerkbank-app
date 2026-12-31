/**
 * What a backup file holds, before it replaces the workshop (pure: no store, no React; scripts/sicherung-test.mjs).
 * - the name of an export says which workshop it is ("…-beispiel-…", "…-meine-werkstatt-…"), the file carries it as `bereich`
 * - `inhalt` counts what is in a file or in the workshop on screen, `inhaltSatz` writes it as one line, `leer` says that nothing would be lost
 * - `warnung` speaks when the example would replace the own workshop (or the other way round)
 * - `sicherungStand` says when everything was last saved, `oeffneSicherung` reads a chosen JSON file or ZIP
 * - `gebrauchteDateien` names the stored files an import needs, `mitNeuenAdressen` and `flicken` write their new addresses
 */
export type Bereich = 'demo' | 'echt';
export const BEREICH_NAME: Record<Bereich, string> = { demo: 'beispiel', echt: 'meine-werkstatt' };
export const BEREICH_WORT: Record<Bereich, string> = { demo: 'Beispiel-Werkstatt', echt: 'Meine Werkstatt' };

/** "3druckwerkbank-meine-werkstatt-2026-12-28.json" (the day in local time: the user reads it) */
export function sicherungName(bereich: Bereich, at: Date, ext: 'json' | 'zip' = 'json'): string {
  const d = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
  return `3druckwerkbank-${BEREICH_NAME[bereich]}-${d}.${ext}`;
}

/** The lists of a workshop as they stand in a backup, in the order the line names them. */
const LISTEN = [['projects', 'Projekt', 'Projekte'], ['spools', 'Rolle', 'Rollen'], ['prints', 'Druck', 'Drucke'], ['devices', 'Gerät', 'Geräte'], ['tasks', 'Aufgabe', 'Aufgaben'],
  ['appointments', 'Termin', 'Termine'], ['shopping', 'Einkauf', 'Einkäufe'], ['reports', 'Bericht', 'Berichte'], ['energy', 'Energiewert', 'Energiewerte']] as const;
export type Inhalt = Record<(typeof LISTEN)[number][0], number> & { /** projects in the bin: not counted above, but replaced like everything else */ papierkorb: number; /** the latest change of a project (ISO), if any */ stand?: string; bereich?: Bereich };
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
/** Counts a backup (parsed JSON) or the state of the store. Deleted projects (in the bin) are not counted. */
export function inhalt(j: unknown): Inhalt {
  const o = (j && typeof j === 'object' ? j : {}) as Record<string, unknown>;
  const projects = list(o.projects).filter((p) => !p.deletedAt);
  let stand: string | undefined;
  for (const p of projects) { const u = typeof p.updatedAt === 'string' && Number.isFinite(Date.parse(p.updatedAt)) ? p.updatedAt : undefined; if (u && (!stand || Date.parse(u) > Date.parse(stand))) stand = u; }
  const b = o.bereich === 'beispiel' || o.bereich === 'demo' ? 'demo' : o.bereich === 'meine-werkstatt' || o.bereich === 'echt' ? 'echt' : undefined;
  const zahl = Object.fromEntries(LISTEN.map(([k]) => [k, k === 'projects' ? projects.length : list(o[k]).length])) as Record<(typeof LISTEN)[number][0], number>;
  return { ...zahl, papierkorb: list(o.projects).length - projects.length, stand, bereich: b };
}
const mehr = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** Nothing at all in it: only then an import replaces nothing. */
export const leer = (i: Inhalt) => !i.papierkorb && LISTEN.every(([k]) => !i[k]);
/** "7 Projekte, 9 Rollen, 7 Drucke, 3 Geräte, 1 Termin, Stand 28.12." (`tag` formats the day; an empty file: "nichts") */
export function inhaltSatz(i: Inhalt, tag: (iso: string) => string): string {
  const parts = LISTEN.filter(([k]) => i[k]).map(([k, one, many]) => mehr(i[k], one, many)); if (i.papierkorb) parts.push(`${mehr(i.papierkorb, 'Projekt', 'Projekte')} im Papierkorb`);
  if (!parts.length) return 'nichts';
  return parts.join(', ') + (i.stand ? `, Stand ${tag(i.stand)}` : '');
}
/** The sentence that warns before the wrong workshop is replaced (undefined: nothing to warn about, or the file does not say). */
export function warnung(datei: Bereich | undefined, hier: Bereich): string | undefined {
  if (!datei || datei === hier) return undefined;
  return datei === 'demo' ? 'Die Datei stammt aus der Beispiel-Werkstatt. Sie würde deine eigene Werkstatt durch die Beispieldaten ersetzen.'
    : 'Die Datei stammt aus „Meine Werkstatt“. Hier ist die Beispiel-Werkstatt geöffnet: Wechsle zuerst den Bereich, wenn du deine Werkstatt zurückholen willst.';
}
/** Why a text is no backup (empty: it is one). The same two sentences importJson answers. */
export function sicherungFehler(text: string): string {
  try { const j = JSON.parse(text); return j && j.version === 1 && Array.isArray(j.projects) ? '' : 'Das ist keine Sicherung der 3Druckwerkbank.'; } catch { return 'Die Datei ist kein gültiges JSON.'; }
}

/** How the full backup of the account stands, for the settings: the line to show and whether it is time for a new one (older than 30 days, or never made). */
export const SICHERUNG_TAGE = 30;
export function sicherungStand(letzte: string | null | undefined, leer: boolean, now: number, tag: (iso: string) => string): { satz: string; faellig: boolean } {
  const at = letzte ? Date.parse(letzte) : NaN;
  if (!Number.isFinite(at)) return leer ? { satz: 'Die Werkstatt ist noch leer.', faellig: false } : { satz: 'Noch keine vollständige Sicherung', faellig: true };
  const tage = Math.max(0, Math.floor((now - at) / 86_400_000));
  return { satz: `Zuletzt alles gesichert ${tage < 1 ? 'heute' : tage === 1 ? 'gestern' : tage <= 99 ? `vor ${tage} Tagen` : `am ${tag(letzte!)}`}`, faellig: !leer && tage > SICHERUNG_TAGE };
}

// ---- reading a chosen file ----
/** A file of the archive: read only when it is asked for. */
export interface Beilage { name: string; /** its content; throws when it is damaged (its checksum is compared) */ lies: () => Promise<Blob> }
export interface Sicherungsdatei { text: string; /** the stored files of the workshop in the archive, by their number on the server */ dateien: Map<string, Beilage>; /** numbers the archive lists, but whose file is not found in it */ fehlt: string[] }
const MB = 1024 * 1024;
/** The entries of a workshop are 40 MB at most on the server, with embedded pictures of a browser copy a little more; this is above. */
const MAX_UNPACKED = 64 * MB;
const MAX_LIST = 16 * MB;
const satz = (t: string) => new Error(t);
const KAPUTT = 'Das ZIP ist unvollständig.', BESCHAEDIGT = 'Das ZIP ist beschädigt.', ZU_GROSS = 'Diese Sicherung ist zu groß.';
const ansicht = async (b: Blob) => new DataView(await b.arrayBuffer());
// the checksum of a ZIP entry (CRC-32)
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export const crc32 = (b: Uint8Array): number => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
// The names in an archive packed again: a Mac writes umlauts as letter and dots (NFD), older Windows programs in the DOS code page
// 850 without saying so. Every name is brought to the form the app writes (UTF-8, NFC, "/").
const CP850 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0';
function eintragName(b: Uint8Array): string {
  let t: string; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { t = Array.from(b, (c) => (c < 128 ? String.fromCharCode(c) : CP850[c - 128])).join(''); }
  return t.normalize('NFC').replace(/\\/g, '/');
}

/**
 * Opens a chosen file: a JSON backup, or a ZIP of the app ("Alles herunterladen": server/sicherung.js; until 12/2026 "ZIP mit
 * Projektdateien"). Only the list and the entries are read here, from their place in the file: an archive of 500 MB costs no memory.
 * A ZIP packed again by another program is read as well: deflated, inside a folder, with names in another writing. Throws an Error with
 * a sentence for the user.
 */
export async function oeffneSicherung(file: Blob): Promise<Sicherungsdatei> {
  const kopf = file.size > 3 ? (await ansicht(file.slice(0, 4))).getUint32(0, true) : 0;
  if (kopf !== 0x04034b50) { if (file.size > MAX_UNPACKED) throw satz(ZU_GROSS); return { text: await file.text(), dateien: new Map(), fehlt: [] }; }
  // the end record: searched from the back (a comment may follow it)
  const ab = Math.max(0, file.size - 66_000), v = await ansicht(file.slice(ab)); let end = -1;
  for (let i = v.byteLength - 22; i >= 0; i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw satz(KAPUTT);
  const count = v.getUint16(end + 10, true), size = v.getUint32(end + 12, true), start = v.getUint32(end + 16, true);
  if (size > MAX_LIST) throw satz(ZU_GROSS); if (start + size > file.size) throw satz(KAPUTT);
  const l = await ansicht(file.slice(start, start + size)); const eintraege = new Map<string, { method: number; crc: number; packed: number; local: number }>();
  for (let n = 0, at = 0; n < count && at + 46 <= l.byteLength; n++) {
    if (l.getUint32(at, true) !== 0x02014b50) break;
    const len = l.getUint16(at + 28, true); if (at + 46 + len > l.byteLength) break;
    eintraege.set(eintragName(new Uint8Array(l.buffer, at + 46, len)), { method: l.getUint16(at + 10, true), crc: l.getUint32(at + 16, true), packed: l.getUint32(at + 20, true), local: l.getUint32(at + 42, true) });
    at += 46 + len + l.getUint16(at + 30, true) + l.getUint16(at + 32, true);
  }
  async function lies(name: string, max: number): Promise<Blob> {
    const e = eintraege.get(name)!; const h = e.local + 30 <= file.size ? await ansicht(file.slice(e.local, e.local + 30)) : null;
    if (!h || h.getUint32(0, true) !== 0x04034b50) throw satz(KAPUTT);
    const from = e.local + 30 + h.getUint16(26, true) + h.getUint16(28, true); const data = file.slice(from, from + e.packed);
    if (data.size !== e.packed) throw satz(KAPUTT); if (data.size > max) throw satz(ZU_GROSS);
    const ganz = async (b: Blob) => { if (crc32(new Uint8Array(await b.arrayBuffer())) !== e.crc) throw satz(BESCHAEDIGT); return b; };
    if (e.method === 0) return ganz(data);
    if (e.method !== 8 || typeof DecompressionStream !== 'function') throw satz('Dieses ZIP ist anders gepackt, als die Werkbank es schreibt. Bitte die werkstatt.json daraus wählen.');
    // read in pieces with a limit: a file of a few hundred kB can unpack to gigabytes
    const reader = data.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(); const parts: BlobPart[] = []; let n = 0;
    for (;;) { let r; try { r = await reader.read(); } catch { throw satz(KAPUTT); } if (r.done) return ganz(new Blob(parts)); n += r.value.length; if (n > max) { void reader.cancel(); throw satz(ZU_GROSS); } parts.push(r.value as BlobPart); }
  }
  // unpacked (Safari does that by itself) and packed again, everything lies in a folder: the place of werkstatt.json says in which one
  const orte = eintraege.has('werkstatt.json') ? [''] : [...eintraege.keys()].filter((n) => n.endsWith('/werkstatt.json') && !n.startsWith('__MACOSX/')).map((n) => n.slice(0, -'werkstatt.json'.length));
  if (!orte.length) throw satz('In diesem ZIP liegt keine werkstatt.json.'); if (orte.length > 1) throw satz('In diesem ZIP liegen mehrere Sicherungen. Bitte packe nur eine davon ein.');
  const ort = orte[0]; const text = await (await lies(`${ort}werkstatt.json`, MAX_UNPACKED)).text(); const dateien = new Map<string, Beilage>(); const fehlt = new Set<string>();
  const beilage = (id: unknown, pfad: unknown, name: unknown) => {
    if (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id) || typeof pfad !== 'string') return; const wo = ort + pfad.normalize('NFC');
    if (eintraege.has(wo)) dateien.set(id, { name: typeof name === 'string' && name ? name : 'Datei', lies: () => lies(wo, 25 * MB) }); else fehlt.add(id);
  };
  if (eintraege.has(`${ort}zuordnung.json`)) try {
    const z = JSON.parse(await (await lies(`${ort}zuordnung.json`, MAX_LIST)).text()) as { zuordnung?: unknown };
    for (const x of list(z?.zuordnung)) beilage(x.id ?? (typeof x.file === 'string' ? /^Dateien\/([a-f0-9]{32})\./.exec(x.file)?.[1] : null), x.file, x.name);   // (the older archive named its files by their number)
  } catch { /* without the list the entries still come back */ }
  return { text, dateien, fehlt: [...fehlt] };
}
/** The text of a backup held in memory. */
export const sicherungText = async (bytes: Uint8Array): Promise<string> => (await oeffneSicherung(new Blob([bytes as BlobPart]))).text;

const ADRESSE = /\/api\/files\/([a-f0-9]{32})(?=")/g;
/** The stored files a backup speaks of (their numbers, each once). */
export const genannteDateien = (text: string): string[] => [...new Set([...text.matchAll(ADRESSE)].map((m) => m[1]))];
/** The same text with the new addresses of the files that were stored again. */
export const mitNeuenAdressen = (text: string, neu: Map<string, string>): string => (neu.size ? text.replace(ADRESSE, (alt, id: string) => neu.get(id) ?? alt) : text);
/**
 * The stored files an import needs. Without `hier` (everything is replaced) all the backup names. With the workshop on screen
 * („Nur hinzufügen“) those of the entries that are new here, and those the entries here name already: one that is missing is put back.
 */
export function gebrauchteDateien(text: string, hier?: object): string[] {
  if (!hier) return genannteDateien(text);
  const j = JSON.parse(text) as Record<string, unknown>, da = hier as Record<string, unknown>;
  const neue = LISTEN.map(([k]) => { const ids = new Set(list(da[k]).map((x) => x.id)); return list(j[k]).filter((x) => !ids.has(x.id)); });
  return genannteDateien(JSON.stringify([neue, LISTEN.map(([k]) => da[k])]));
}
/** How many of these files the workshop on screen names (an import puts them back into the entries). */
export const davonHier = (hier: object, neu: Map<string, string>): number => (neu.size ? genannteDateien(JSON.stringify(LISTEN.map(([k]) => (hier as Record<string, unknown>)[k]))).filter((x) => neu.has(x)).length : 0);
/** Entries with the new addresses of files that were missing. An entry that names none of them stays the same object. */
export const flicken = <T>(eintraege: T[], neu: Map<string, string>): T[] => (neu.size ? eintraege.map((x) => { const t = JSON.stringify(x), n = mitNeuenAdressen(t, neu); return n === t ? x : JSON.parse(n) as T; }) : eintraege);
