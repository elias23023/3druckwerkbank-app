/**
 * What a backup file holds, before it replaces the workshop (pure: no store, no React; scripts/sicherung-test.mjs).
 * - the name of an export says which workshop it is ("…-beispiel-…", "…-meine-werkstatt-…"), the file carries it as `bereich`
 * - `inhalt` counts what is in a file or in the workshop on screen, `inhaltSatz` writes it as one line
 * - `warnung` speaks when the example would replace the own workshop (or the other way round)
 * - `ausZip` reads the `werkstatt.json` out of the ZIP the app writes ("ZIP mit Projektdateien": stored entries, method 0;
 *   an archive packed again by another tool with deflate is read as well where the browser can inflate)
 */
export type Bereich = 'demo' | 'echt';
export const BEREICH_NAME: Record<Bereich, string> = { demo: 'beispiel', echt: 'meine-werkstatt' };
export const BEREICH_WORT: Record<Bereich, string> = { demo: 'Beispiel-Werkstatt', echt: 'Meine Werkstatt' };

/** "3druckwerkbank-meine-werkstatt-2026-12-28.json" (the day in local time: the user reads it) */
export function sicherungName(bereich: Bereich, at: Date, ext: 'json' | 'zip' = 'json'): string {
  const d = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
  return `3druckwerkbank-${BEREICH_NAME[bereich]}-${d}.${ext}`;
}

export interface Inhalt { projects: number; spools: number; prints: number; devices: number; tasks: number; /** the latest change of a project (ISO), if any */ stand?: string; bereich?: Bereich }
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
/** Counts a backup (parsed JSON) or the state of the store. Deleted projects (in the bin) are not counted. */
export function inhalt(j: unknown): Inhalt {
  const o = (j && typeof j === 'object' ? j : {}) as Record<string, unknown>;
  const projects = list(o.projects).filter((p) => !p.deletedAt);
  let stand: string | undefined;
  for (const p of projects) { const u = typeof p.updatedAt === 'string' && Number.isFinite(Date.parse(p.updatedAt)) ? p.updatedAt : undefined; if (u && (!stand || Date.parse(u) > Date.parse(stand))) stand = u; }
  const b = o.bereich === 'beispiel' || o.bereich === 'demo' ? 'demo' : o.bereich === 'meine-werkstatt' || o.bereich === 'echt' ? 'echt' : undefined;
  return { projects: projects.length, spools: list(o.spools).length, prints: list(o.prints).length, devices: list(o.devices).length, tasks: list(o.tasks).length, stand, bereich: b };
}
const mehr = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** "7 Projekte, 9 Rollen, 7 Drucke, 3 Geräte, Stand 28.12." (`tag` formats the day; an empty file: "nichts") */
export function inhaltSatz(i: Inhalt, tag: (iso: string) => string): string {
  const parts = [i.projects ? mehr(i.projects, 'Projekt', 'Projekte') : '', i.spools ? mehr(i.spools, 'Rolle', 'Rollen') : '', i.prints ? mehr(i.prints, 'Druck', 'Drucke') : '', i.devices ? mehr(i.devices, 'Gerät', 'Geräte') : ''].filter(Boolean);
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

const istZip = (b: Uint8Array) => b.length > 3 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
/** A backup unpacks to a few MB at most (pictures are files of their own); this is far above. */
const MAX_UNPACKED = 64 * 1024 * 1024;
/**
 * The text of a chosen file: a JSON file as it is, a ZIP of the app as its `werkstatt.json`.
 * Throws an Error with a sentence for the user when the ZIP holds no werkstatt.json or cannot be read.
 */
export async function sicherungText(bytes: Uint8Array): Promise<string> {
  if (!istZip(bytes)) return new TextDecoder().decode(bytes);
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // the end record: searched from the back (a comment may follow it)
  let end = -1; for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 66_000); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('Das ZIP ist unvollständig.');
  const count = v.getUint16(end + 10, true); let at = v.getUint32(end + 16, true);
  for (let n = 0; n < count && at + 46 <= bytes.length; n++) {
    if (v.getUint32(at, true) !== 0x02014b50) break;
    const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), nameLen = v.getUint16(at + 28, true), extra = v.getUint16(at + 30, true), comment = v.getUint16(at + 32, true), local = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
    at += 46 + nameLen + extra + comment;
    if (name !== 'werkstatt.json') continue;
    if (local + 30 > bytes.length || v.getUint32(local, true) !== 0x04034b50) break;
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    if (data.length !== size) break;
    if (method === 0) return new TextDecoder().decode(data);
    if (method === 8 && typeof DecompressionStream === 'function') {
      const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      // read in pieces with a limit: a file of a few hundred kB can unpack to gigabytes
      const reader = stream.getReader(), dec = new TextDecoder(); let text = '', n = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) return text + dec.decode(); n += value.length; if (n > MAX_UNPACKED) { void reader.cancel(); throw new Error('Diese Sicherung ist zu groß.'); } text += dec.decode(value, { stream: true }); }
    }
    throw new Error('Dieses ZIP ist anders gepackt, als die Werkbank es schreibt. Bitte die werkstatt.json daraus wählen.');
  }
  throw new Error('In diesem ZIP liegt keine werkstatt.json.');
}
