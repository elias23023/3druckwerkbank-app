/**
 * Reading a sliced file in the browser, so that the form of a new print can fill itself: a `.gcode.3mf` of Bambu Studio or
 * OrcaSlicer, a project `.3mf` that was not sliced yet, a plain `.gcode`. Pure: no store, no React, no DOM; only Blob and
 * DecompressionStream, which Node has too (scripts/druckdatei-test.mjs). The file never leaves the browser.
 *
 * THE FILE IS FOREIGN. Nothing in it is believed: the list of the ZIP is read from its end and has a limit, every entry is unpacked
 * in pieces with a limit, no entity is ever expanded beyond the five of XML and plain character numbers, a number is a number
 * within bounds or it is missing, a colour is a hex colour or it is missing, a text is a short text without control characters, a
 * picture is a PNG or JPEG of sensible size. A path in the archive only finds an entry, nothing is ever written anywhere.
 *
 * What is CERTAIN (read on 31.12.2026 in the code that writes these files):
 *   - Bambu Studio and OrcaSlicer, src/libslic3r/Format/bbs_3mf.cpp: `Metadata/slice_info.config` is XML, `<config><header>
 *     <header_item key value/></header><plate>…</plate></config>`; a plate only stands there once it is sliced, so a project that is
 *     not sliced has the header alone. In a plate `<metadata key value/>` with `index` (from 1), `prediction` (seconds), `weight` (g),
 *     `printer_model_id`, `nozzle_diameters` ("0.4" or "0.4,0.4"), `support_used` (true/false), and per used filament
 *     `<filament id tray_info_idx type color used_m used_g …/>` (id from 1: its place in the list of the slicer).
 *   - The pictures are `Metadata/plate_N.png`, the G-code `Metadata/plate_N.gcode`; the name a person gave a plate is `plater_name` in
 *     `Metadata/model_settings.config`; the title is `<metadata name="Title">` at the head of `3D/3dmodel.model` and often empty.
 *   - G-code of Bambu Studio (GCodeProcessor.cpp, GCode.cpp) says at its HEAD "; model printing time: …; total estimated time: …" and
 *     "; total filament weight [g] : 1.2,3.4", which lists only the USED filaments; "; filament: 1,3" names them. The settings
 *     ("; filament_type = PLA;PETG", "; filament_colour = #…;#…") list all.
 *   - OrcaSlicer and PrusaSlicer say "; filament used [g] = 1.2, 0, 3.4" near the END, by place, with 0 for the ones in between that
 *     are not used, and "; estimated printing time (normal mode) = 1d 2h 3m 4s".
 *   - CuraEngine says ";TIME:<seconds>" and ";Filament used: 1.2m, 0m" at the head; 6666 stands there while nobody knows the time. No
 *     material, no colour, no weight.
 *   - The codes of the printers (`model_id`): resources/profiles/BBL/machine/*.json of Bambu Studio.
 * What is an ASSUMPTION is marked with "(assumed)" where it is used.
 */
import type { Device, PrintJob, Spool } from '../types';
import { eingelegt, type Druckstart, type Teilzeile } from './druckform.ts';
import { TEILE_HOECHSTENS } from './druckteile.ts';
import { fmtGrams, UNSICHTBAR } from './format.ts';
import { farbwort, materialfamilie } from './rollenform.ts';
import { fachVon } from './rollenort.ts';
import { freiGramm, imRegal } from './rollensuche.ts';
import { crc32 } from './sicherung.ts';
import { dauer } from './zahl.ts';

/** One filament of a plate. `filament`: its place in the list of the slicer, from 1 (often, not always, the slot of the AMS). `bambuId`: Bambu's number of the filament ("GFA00"), not of a spool. */
export interface Dateiteil { filament?: number; material?: string; color?: string; grams?: number; meters?: number; bambuId?: string; /** only for the supports */ stuetze?: boolean }
export interface Platte { index: number; name?: string; minutes?: number; grams?: number; parts: Dateiteil[]; picture?: Blob; support?: boolean }
export interface Druckdatei {
  /** `geschnitten`: a 3MF with sliced plates, `projekt`: a 3MF nobody sliced (name and picture only), `gcode`: plain G-code */ kind: 'geschnitten' | 'projekt' | 'gcode';
  name: string; plates: Platte[]; printerModel?: string; nozzle?: number; slicer?: string;
  /** a sentence the person should read, e.g. that the file is not sliced yet */ hinweis?: string;
}

const KB = 1024, MB = 1024 * KB;
/** Limits. The writers stay far below them (36 plates, a list of some kB), a file made to hurt does not. */
const MAX_LISTE = 8 * MB, MAX_EINTRAEGE = 20_000, MAX_XML = 16 * MB, MAX_BILD = 6 * MB, MAX_SEITE = 4096, MAX_PLATTEN = 64, MAX_TEILE = 64, MAX_TAGS = 400_000;
/** How much of G-code is read, at each end: the settings are some 50 kB, small pictures some 100 kB. */
const STUECK = 512 * KB;
/** How much of the model is unpacked for its title: it stands before the triangles, behind the description. */
const MODELLKOPF = 512 * KB;
const MAX_NAME = 80;

const LEER = 'Diese Datei ist leer.', KAPUTT = 'Diese Datei ist unvollständig oder beschädigt. Exportiere sie im Slicer noch einmal.', UNLESBAR = 'Diese Datei lässt sich nicht lesen.';
const KEIN_3MF = 'In dieser Datei liegt kein Druck. Wähle eine geschnittene Datei (.gcode.3mf oder .gcode).';
const KEIN_GCODE = 'Diese Datei kommt nicht aus einem Slicer. Wähle eine geschnittene Datei (.gcode.3mf oder .gcode).';
const OHNE_ANGABEN = 'In diesem G-Code stehen weder Dauer noch Filament. Trag beides von Hand ein.';
const BINAER = 'Das ist binärer G-Code (.bgcode), den liest die Werkbank noch nicht. Schalte im PrusaSlicer „Binärer G-Code“ aus und exportiere noch einmal.';
const NICHT_GESCHNITTEN = 'Diese Datei ist noch nicht geschnitten, deshalb stehen Dauer und Filament nicht darin. Schneide sie im Slicer und exportiere die Platte, dann füllt sich alles von selbst.';

/** A reason in German; everything else that is thrown becomes UNLESBAR. */
class Grund extends Error {}
const nein = (satz: string): never => { throw new Grund(satz); };

// ---- foreign values ----
/** A short text on one line, or nothing. */
function wort(x: unknown, max: number): string | undefined {
  if (typeof x !== 'string') return undefined;
  const t = x.slice(0, max * 8).replace(/\p{Cs}/gu, '').replace(UNSICHTBAR, ' ').replace(/\s+/g, ' ').trim().normalize('NFC');
  return Array.from(t).slice(0, max).join('').trim() || undefined;
}
/** A number from 0 to `max`; "nan", "-1", "1e9" and "viel" are none. A decimal comma counts (assumed: a slicer writes points, but one localised build is enough). */
function zahlBis(x: unknown, max: number): number | undefined {
  const t = typeof x === 'string' ? x.trim() : ''; if (!/^\d{1,12}(?:[.,]\d{1,12})?$/.test(t)) return undefined;
  const n = Number(t.replace(',', '.')); return n <= max ? n : undefined;
}
const ueberNull = (n: number | undefined) => (n !== undefined && n > 0 ? n : undefined);
const runde = (n: number, stellen: number) => Math.round(n * 10 ** stellen) / 10 ** stellen;
/** "#RRGGBB", from "#RRGGBBAA" too. A fully transparent colour is none (assumed: the slicer writes "#00000000" for clear filament). */
function farbe(x: unknown): string | undefined {
  const m = typeof x === 'string' ? /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(x.trim()) : null; if (!m) return undefined;
  const h = (m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1]).toLowerCase(); return h.length === 8 && h.endsWith('00') ? undefined : `#${h.slice(0, 6)}`;
}
const kennung = (x: unknown): string | undefined => (typeof x === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(x) ? x : undefined);
const GRAMM = 200_000, METER = 100_000, SEKUNDEN = 90 * 86_400;
const minuten = (sekunden: number | undefined) => (sekunden !== undefined && sekunden > 0 ? Math.max(1, Math.round(sekunden / 60)) : undefined);
/** One nozzle size, or none where a printer carries different ones. */
const duese = (x: unknown): number | undefined => { const l = typeof x === 'string' ? x.split(/[,;]/).slice(0, 8).map((y) => ueberNull(zahlBis(y, 5))) : []; return l.length && l.every((n) => n === l[0]) ? l[0] : undefined; };

const DRUCKER: Record<string, string> = {
  'BL-P001': 'Bambu Lab X1 Carbon', 'BL-P002': 'Bambu Lab X1', C13: 'Bambu Lab X1E', C11: 'Bambu Lab P1P', C12: 'Bambu Lab P1S', N7: 'Bambu Lab P2S', N1: 'Bambu Lab A1 mini', N2S: 'Bambu Lab A1', N9: 'Bambu Lab A2L', N6: 'Bambu Lab X2D',
  O1D: 'Bambu Lab H2D', O1E: 'Bambu Lab H2D Pro', O1S: 'Bambu Lab H2S', O1C2: 'Bambu Lab H2C', O1C: 'Bambu Lab H2C',   // (O1C: assumed, an earlier code of the H2C)
};
/** A printer by its code; an unknown code says nothing to a person and is left out. */
const druckerName = (code: unknown): string | undefined => (typeof code === 'string' && Object.hasOwn(DRUCKER, code.trim()) ? DRUCKER[code.trim()] : undefined);

// ---- a careful reader of tags ----
const ZEICHEN: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
/** The five entities of XML and character numbers, once. An entity the file defines itself stays the text it is: nothing can grow. */
const entziffern = (t: string) => (t.includes('&') ? t.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(amp|lt|gt|quot|apos));/gi, (alles, d: string, h: string, n: string) => {
  if (n) return ZEICHEN[n.toLowerCase()]; const c = d ? Number(d) : parseInt(h, 16); return c > 0 && c <= 0x10ffff && (c < 0xd800 || c > 0xdfff) ? String.fromCodePoint(c) : alles;
}) : t);
interface Tag { name: string; auf: boolean; zu: boolean; attr: (n: string) => string | undefined; /** where the text behind it begins */ ende: number }
/** The tags of a text one after the other, linear in its length. Comments, CDATA, declarations and what is not a tag are passed over; a tag without an end ends the reading. */
function* tags(t: string): Generator<Tag> {
  let at = 0;
  for (let n = 0; n < MAX_TAGS; n++) {
    const a = t.indexOf('<', at); if (a < 0) return;
    if (t.startsWith('<!--', a)) { const e = t.indexOf('-->', a + 4); if (e < 0) return; at = e + 3; continue; }
    if (t.startsWith('<![CDATA[', a)) { const e = t.indexOf(']]>', a + 9); if (e < 0) return; at = e + 3; continue; }
    let e = a + 1, q = ''; for (; e < t.length; e++) { const c = t[e]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '>') break; }
    if (e >= t.length) return; at = e + 1;
    const m = /^(\/?)([A-Za-z_][\w:.-]{0,63})/.exec(t.slice(a + 1, Math.min(e, a + 80))); if (!m) continue;
    const roh = t.slice(a + 1 + m[0].length, e); let l: Map<string, string> | undefined;
    const attr = (name: string) => {
      if (!l) { l = new Map(); const r = /([^\s=/"'<>]{1,64})\s*=\s*(?:"([^"]*)"|'([^']*)')/g; for (let x = r.exec(roh); x && l.size < 64; x = r.exec(roh)) if (!l.has(x[1])) l.set(x[1], entziffern(x[2] ?? x[3])); }
      return l.get(name);
    };
    yield { name: m[2], auf: !m[1], zu: !!m[1] || roh.trimEnd().endsWith('/'), attr, ende: at };
  }
}

// ---- the ZIP: its list from the end, one entry at a time, unpacked in pieces ----
// (oeffneSicherung in ./sicherung.ts reads the same way but only knows a backup; of it the checksum is used here)
interface Eintrag { method: number; crc: number; packed: number; local: number; geheim: boolean }
interface Zip { hat: (name: string) => boolean; namen: () => Iterable<string>; /** the whole entry, its checksum compared */ ganz: (name: string, max: number) => Promise<Uint8Array>; /** its first bytes */ anfang: (name: string, n: number) => Promise<Uint8Array> }
const blick = async (b: Blob) => new DataView(await b.arrayBuffer());
/** A number of 8 bytes as far as it can be a place in a file. */
const lang = (v: DataView, at: number) => { const n = Number(v.getBigUint64(at, true)); return Number.isSafeInteger(n) ? n : nein(KAPUTT); };
async function oeffneZip(file: Blob): Promise<Zip> {
  const ab = Math.max(0, file.size - 66_000), v = await blick(file.slice(ab)); let end = -1;
  for (let i = v.byteLength - 22; i >= 0; i--) if (v.getUint32(i, true) === 0x06054b50 && i + 22 + v.getUint16(i + 20, true) <= v.byteLength) { end = i; break; }
  if (end < 0) nein(KAPUTT);
  let count = v.getUint16(end + 10, true), size = v.getUint32(end + 12, true), start = v.getUint32(end + 16, true);
  // above 4 GB or 65535 entries the true numbers stand in a second record (ZIP64; Bambu Studio writes such files when they get large)
  if ((count === 0xffff || size === 0xffffffff || start === 0xffffffff) && ab + end >= 20) {
    const w = await blick(file.slice(ab + end - 20, ab + end));
    if (w.getUint32(0, true) === 0x07064b50) { const wo = lang(w, 8); if (wo + 56 > file.size) nein(KAPUTT); const r = await blick(file.slice(wo, wo + 56)); if (r.getUint32(0, true) !== 0x06064b50) nein(KAPUTT); count = lang(r, 32); size = lang(r, 40); start = lang(r, 48); }
  }
  if (start + size > file.size) nein(KAPUTT); if (size > MAX_LISTE || count > MAX_EINTRAEGE) nein(UNLESBAR);
  const l = await blick(file.slice(start, start + size)), alle = new Map<string, Eintrag>(), lies = new TextDecoder();
  for (let n = 0, at = 0; n < count && at + 46 <= l.byteLength; n++) {
    if (l.getUint32(at, true) !== 0x02014b50) break;
    const len = l.getUint16(at + 28, true), mehr = l.getUint16(at + 30, true), next = at + 46 + len + mehr + l.getUint16(at + 32, true); if (at + 46 + len + mehr > l.byteLength) break;
    const name = lies.decode(new Uint8Array(l.buffer, at + 46, len)).replace(/\\/g, '/').replace(/^\/+/, '');
    let packed = l.getUint32(at + 20, true), local = l.getUint32(at + 42, true); const voll = l.getUint32(at + 24, true);
    if (packed === 0xffffffff || local === 0xffffffff || voll === 0xffffffff) for (let x = at + 46 + len, bis = x + mehr; x + 4 <= bis; x += 4 + l.getUint16(x + 2, true)) {
      if (l.getUint16(x, true) !== 1) continue; let p = x + 4; const e = Math.min(bis, p + l.getUint16(x + 2, true)), acht = () => { if (p + 8 > e) nein(KAPUTT); p += 8; return lang(l, p - 8); };
      if (voll === 0xffffffff) acht(); if (packed === 0xffffffff) packed = acht(); if (local === 0xffffffff) local = acht(); break;
    }
    if (!alle.has(name)) alle.set(name, { method: l.getUint16(at + 10, true), crc: l.getUint32(at + 16, true), packed, local, geheim: (l.getUint16(at + 8, true) & 1) === 1 });
    at = next;
  }
  // packed again by hand everything may lie in a folder: the shortest place that holds one of the files known says in which one
  let ort = ''; const bekannt = ['Metadata/slice_info.config', '3D/3dmodel.model', 'Metadata/plate_1.gcode'];
  if (!bekannt.some((b) => alle.has(b))) { const l2 = [...alle.keys()].filter((n) => !n.startsWith('__MACOSX/')).flatMap((n) => bekannt.filter((b) => n.endsWith(`/${b}`)).map((b) => n.slice(0, -b.length))); ort = l2.sort((a, b) => a.length - b.length)[0] ?? ''; }
  async function hole(name: string, max: number, genug: boolean): Promise<{ bytes: Uint8Array; alles: boolean; crc: number }> {
    const e = alle.get(ort + name); if (!e) return nein(KAPUTT);
    if (e.geheim) nein('Diese Datei ist mit einem Passwort geschützt.');
    const h = e.local + 30 <= file.size ? await blick(file.slice(e.local, e.local + 30)) : undefined; if (!h || h.getUint32(0, true) !== 0x04034b50) return nein(KAPUTT);
    const von = e.local + 30 + h.getUint16(26, true) + h.getUint16(28, true), roh = file.slice(von, von + e.packed); if (roh.size !== e.packed) nein(KAPUTT);
    if (e.method === 0) { if (!genug && roh.size > max) nein(UNLESBAR); const b = new Uint8Array(await roh.slice(0, max).arrayBuffer()); return { bytes: b, alles: b.length === roh.size, crc: e.crc }; }
    if (e.method !== 8 || typeof DecompressionStream !== 'function') return nein(UNLESBAR);
    // in pieces: some kB can unpack to gigabytes
    const r = roh.stream().pipeThrough(new DecompressionStream('deflate-raw') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>).getReader(), teile: Uint8Array[] = []; let n = 0, alles = true;
    for (;;) {
      let x; try { x = await r.read(); } catch { return nein(KAPUTT); }
      if (x.done) break; teile.push(x.value); n += x.value.length;
      if (genug ? n >= max : n > max) { r.cancel().catch(() => undefined); if (!genug) nein(UNLESBAR); alles = false; break; }
    }
    const b = new Uint8Array(n); let p = 0; for (const t of teile) { b.set(t, p); p += t.length; }
    return { bytes: genug ? b.subarray(0, max) : b, alles, crc: e.crc };
  }
  return {
    hat: (name) => alle.has(ort + name), namen: function* () { for (const n of alle.keys()) if (n.startsWith(ort)) yield n.slice(ort.length); },
    ganz: async (name, max) => { const x = await hole(name, max, false); if (crc32(x.bytes) !== x.crc) nein(KAPUTT); return x.bytes; },
    anfang: async (name, n) => (await hole(name, n, true)).bytes,
  };
}
const text = (b: Uint8Array) => new TextDecoder().decode(b);
/** What is only an extra (a picture, a title) may be broken without the file being so. */
const vielleicht = async <T>(f: () => Promise<T>): Promise<T | undefined> => { try { return await f(); } catch { return undefined; } };

// ---- pictures ----
/** What the pictures of one file may take together: all of them stand on the page at once, and 64 large ones would take the memory of the tab. */
interface Bildvorrat { bytes: number; punkte: number }
/** PNG or JPEG by its first bytes, never by its name, and no larger than a screen can take: a picture of some kB can claim 50000 pixels a side. */
function bild(b: Uint8Array, vorrat: Bildvorrat = { bytes: MAX_BILD, punkte: MAX_SEITE ** 2 }): Blob | undefined {
  if (b.length < 32 || b.length > MAX_BILD) return undefined;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), gut = (w: number, h: number) => { if (!(w > 0 && h > 0 && w <= MAX_SEITE && h <= MAX_SEITE) || b.length > vorrat.bytes || w * h > vorrat.punkte) return false; vorrat.bytes -= b.length; vorrat.punkte -= w * h; return true; }, als = (type: string) => new Blob([b as Uint8Array<ArrayBuffer>], { type });
  if (v.getUint32(0) === 0x89504e47 && v.getUint32(4) === 0x0d0a1a0a) return v.getUint32(12) === 0x49484452 && gut(v.getUint32(16), v.getUint32(20)) ? als('image/png') : undefined;
  if (v.getUint16(0) === 0xffd8) for (let at = 2; at + 9 < b.length && b[at] === 0xff; at += 2 + v.getUint16(at + 2)) { const m = b[at + 1]; if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return gut(v.getUint16(at + 7), v.getUint16(at + 5)) ? als('image/jpeg') : undefined; }
  return undefined;
}

// ---- names ----
/** The name of a print from the name of its file: without folder and ending, and without what the slicer hung on ("_PLA_1h23m", "_plate_2"). */
export function nameAusDatei(datei: string): string {
  const letzter = String(datei ?? '').split(/[\\/]/).pop() ?? ''; let t = wort(letzter, 200) ?? '';
  t = t.replace(/ ?\(\d{1,3}\)(?=(?:\.[a-z0-9]{1,6})*$)/i, '').replace(/(?:\.gcode)?\.3mf$|\.(?:gcode|gco|g|nc|zip)$/i, '');
  // (the default names of Bambu Studio, OrcaSlicer and PrusaSlicer: "{input_filename_base}_{filament_type}_{print_time}", "…_0.4n_0.2mm_PLA_MK4_1h2m"; assumed, a person can change them)
  t = t.replace(/_\d(?:\.\d+)?n_\d(?:\.\d+)?mm_.*$/i, '').replace(/_(?:PLA|PETG|PET|PCTG|ABS|ASA|TPU|TPE|PC|PA|PAHT|PVA|PVB|PP|PE|HIPS|EVA|PPS|PPA|BVOH)\d{0,3}\+?(?:-[A-Z0-9]{1,4})?_(?=\d)(?:\d+d)?(?:\d+h)?(?:\d+m)?(?:\d+s)?$/, '').replace(/[_ -]plate[_ -]?\d{1,3}$/i, '');
  return wort(t.replace(/\.(?:stl|step|stp|obj|3mf)$/i, '').replace(/_+/g, ' '), MAX_NAME) ?? '';
}
const NICHTSSAGEND = /^(?:untitled|unbenannt|ohne titel|plate[ _]?\d*|3dmodel|model)$/i;
const ersterName = (...l: (string | undefined)[]) => l.find((x): x is string => !!x && !NICHTSSAGEND.test(x)) ?? l.find((x): x is string => !!x) ?? 'Druck';

// ---- 3MF ----
/** The plates of slice_info.config. */
function platten(xml: string): { plates: Platte[]; printerModel?: string; nozzle?: number; slicer?: string; dinge: string[] } {
  const plates: Platte[] = [], dinge = new Set<string>(); let p: Platte | undefined, printerModel: string | undefined, nozzle: number | undefined, bambu: string | undefined, orca: string | undefined;
  const fertig = () => { if (p) { if (plates.some((x) => x.index === p!.index)) p.index = Math.max(...plates.map((x) => x.index)) + 1; plates.push(p); } p = undefined; };
  for (const t of tags(xml)) {
    if (t.name === 'plate') { fertig(); if (t.auf && !t.zu) { if (plates.length >= MAX_PLATTEN) break; p = { index: plates.length + 1, parts: [] }; } continue; }
    if (!t.auf) continue;
    if (t.name === 'header_item') { const k = t.attr('key'), v = wort(t.attr('value'), 24); if (k === 'X-BBL-Client-Version') bambu = v; if (k === 'OrcaSlicer-Version') orca = v; continue; }
    if (!p) continue;
    if (t.name === 'object') { const n = wort(t.attr('name'), MAX_NAME); if (n && dinge.size < 3) dinge.add(n); continue; }
    if (t.name === 'filament') { if (p.parts.length < MAX_TEILE) { const x = teil(t.attr); if (x) p.parts.push(x); } continue; }
    if (t.name !== 'metadata') continue;
    const v = t.attr('value');
    switch (t.attr('key')) {
      case 'index': { const n = zahlBis(v, 999); if (n && Number.isInteger(n)) p.index = n; break; }
      case 'prediction': p.minutes = minuten(zahlBis(v, SEKUNDEN)); break;   // (whole seconds, with the time to warm up)
      case 'weight': p.grams = ueberNull(zahlBis(v, GRAMM)); break;
      case 'support_used': if (v === 'true' || v === '1') p.support = true; else if (v === 'false' || v === '0') p.support = false; break;
      case 'printer_model_id': printerModel ??= druckerName(v); break;
      case 'nozzle_diameters': nozzle ??= duese(v); break;
    }
  }
  fertig();
  // (an OrcaSlicer from before it wrote its own line cannot be told from Bambu Studio)
  return { plates: plates.sort((a, b) => a.index - b.index), printerModel, nozzle, slicer: orca ? `OrcaSlicer ${orca}` : bambu ? `Bambu Studio ${bambu}` : undefined, dinge: [...dinge] };
}
/** One filament; undefined when the plate takes nothing from it. */
function teil(a: (n: string) => string | undefined): Dateiteil | undefined {
  const g = zahlBis(a('used_g'), GRAMM), m = zahlBis(a('used_m'), METER); if (g === 0 || (g === undefined && m === 0)) return undefined;
  const id = zahlBis(a('id'), 999), wahr = (x?: string) => x === 'true' || x === '1';
  return ohneLuecken({ filament: id && Number.isInteger(id) ? id : undefined, material: wort(a('type'), 40), color: farbe(a('color')), grams: g, meters: ueberNull(m), bambuId: kennung(a('tray_info_idx')), stuetze: wahr(a('used_for_support')) && !wahr(a('used_for_object')) ? true : undefined });
}
const ohneLuecken = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

const platteBild = (n: number) => [`Metadata/plate_${n}.png`, `Metadata/plate_no_light_${n}.png`];
async function lies3mf(file: Blob, datei: string): Promise<Druckdatei> {
  const zip = await oeffneZip(file); const INFO = 'Metadata/slice_info.config', MODELL = '3D/3dmodel.model', SETZ = 'Metadata/model_settings.config', PROJ = 'Metadata/project_settings.config';
  const gcodes = new Set<number>(); for (const n of zip.namen()) { const m = /^Metadata\/plate_(\d{1,3})\.gcode$/.exec(n); if (m && Number(m[1]) > 0) gcodes.add(Number(m[1])); }
  if (!zip.hat(INFO) && !zip.hat(MODELL) && !gcodes.size) nein(KEIN_3MF);
  const info = zip.hat(INFO) ? platten(text(await zip.ganz(INFO, MAX_XML))) : { plates: [] as Platte[], dinge: [] as string[] } as ReturnType<typeof platten>;
  let { printerModel, nozzle, slicer } = info; const { plates } = info;
  // what the list does not say, the head of the plate's G-code may
  for (const n of [...gcodes].sort((a, b) => a - b)) if (!plates.some((p) => p.index === n) && plates.length < MAX_PLATTEN) plates.push({ index: n, parts: [] });
  plates.sort((a, b) => a.index - b.index);
  for (const p of plates) if ((p.minutes === undefined || !p.parts.length) && gcodes.has(p.index)) {
    const g = await vielleicht(async () => gcode(text(await zip.anfang(`Metadata/plate_${p.index}.gcode`, STUECK)), '')); if (!g) continue;
    p.minutes ??= g.minutes; if (!p.parts.length) p.parts = g.parts; p.grams ??= g.grams; p.support ??= g.support; printerModel ??= g.printerModel; nozzle ??= g.nozzle; slicer ??= g.slicer;
  }
  let titel: string | undefined;
  if (zip.hat(MODELL)) await vielleicht(async () => {
    const x = text(await zip.anfang(MODELL, MODELLKOPF));
    for (const t of tags(x)) {
      if (t.name === 'resources') break; if (t.name !== 'metadata' || !t.auf || t.zu) continue;
      const n = t.attr('name'); if (n !== 'Title' && n !== 'Application') continue; const e = x.indexOf('<', t.ende); if (e < 0) break; const v = wort(entziffern(x.slice(t.ende, e)), MAX_NAME);
      if (n === 'Title') titel ??= v; else slicer ??= v?.replace(/^BambuStudio-/, 'Bambu Studio ').replace(/^(OrcaSlicer|PrusaSlicer)-/, '$1 ');
    }
  });
  const name = ersterName(titel, nameAusDatei(datei), info.dinge.length === 1 ? nameAusDatei(info.dinge[0]) : undefined);
  const vorrat: Bildvorrat = { bytes: 4 * MAX_BILD, punkte: 40e6 };   // (the slicers write 512 x 512 per plate, a tenth of that)
  const hole = async (l: string[]) => { for (const n of l) if (zip.hat(n) && vorrat.bytes > 0) { const b = await vielleicht(async () => bild(await zip.ganz(n, Math.min(MAX_BILD, vorrat.bytes)), vorrat)); if (b) return b; } return undefined; };
  const brauchbar = plates.filter((p) => p.minutes !== undefined || p.grams !== undefined || p.parts.length);
  if (!brauchbar.length) {
    const picture = await hole([...platteBild(1), 'Auxiliaries/.thumbnails/thumbnail_3mf.png', 'Auxiliaries/.thumbnails/thumbnail_middle.png', 'Metadata/thumbnail.png', 'Thumbnails/thumbnail.png']);   // (the last two: PrusaSlicer and others)
    return ohneLuecken<Druckdatei>({ kind: 'projekt', name, plates: [ohneLuecken<Platte>({ index: 1, parts: [], picture })], slicer, hinweis: NICHT_GESCHNITTEN });
  }
  if (zip.hat(SETZ)) await vielleicht(async () => {
    let n: number | undefined, drin = false;
    for (const t of tags(text(await zip.ganz(SETZ, MAX_XML)))) {
      if (t.name === 'plate') { drin = t.auf; n = undefined; continue; } if (!drin || t.name !== 'metadata') continue;
      const k = t.attr('key'); if (k === 'plater_id') n = zahlBis(t.attr('value'), 999); else if (k === 'plater_name') { const p = brauchbar.find((x) => x.index === n), v = wort(t.attr('value'), 40); if (p && v) p.name = v; }
    }
  });
  // a printer that is not Bambu's has no code: its name stands in the settings (JSON)
  if (!printerModel && zip.hat(PROJ)) await vielleicht(async () => { const j = JSON.parse(text(await zip.ganz(PROJ, MAX_XML))) as Record<string, unknown> | null; printerModel = wort(j?.printer_model, 60); });
  for (const p of brauchbar) p.picture = await hole(platteBild(p.index));
  return ohneLuecken<Druckdatei>({ kind: 'geschnitten', name, plates: brauchbar.map(ohneLuecken), printerModel, nozzle, slicer });
}

// ---- G-code ----
/** The comments that are asked for. Everything else in the text is passed over. */
const FRAGEN = new Set(['total filament weight [g]', 'total filament length [mm]', 'filament', 'filament used [g]', 'filament used [mm]', 'filament used [cm3]', 'total filament used [g]', 'filament_type', 'filament_colour', 'extruder_colour', 'filament_ids', 'filament_density', 'filament_diameter', 'printer_model', 'nozzle_diameter', 'enable_support', 'support_material',
  'time', 'print.time', 'filament used', 'target_machine.name', 'extruder_train.0.nozzle.diameter']);
type Gelesen = Omit<Platte, 'index' | 'name'> & Pick<Druckdatei, 'printerModel' | 'nozzle' | 'slicer'>;
const liste = (x: string | undefined, trenner: RegExp) => (x === undefined ? [] : x.split(trenner).slice(0, MAX_TEILE).map((y) => y.trim().replace(/^"(.*)"$/, '$1')));
/** What the comments of G-code say, from its first and its last piece. */
function gcode(kopf: string, schluss: string): Gelesen {
  const w = new Map<string, string>(); let slicer: string | undefined, zeit: number | undefined;
  for (const t of [kopf, schluss]) for (let a = 0; a < t.length;) {
    const nl = t.indexOf('\n', a), e = nl < 0 ? t.length : nl, z = t[a] === ';' && e - a < 16 * KB ? t.slice(a + 1, e).trim() : ''; a = e + 1; if (!z) continue;
    if (!slicer) { const m = /^(?:generated by |Generated with )?(BambuStudio|OrcaSlicer|PrusaSlicer|SuperSlicer|Cura_SteamEngine)\b[ :-]*(\d[\w.+-]{0,23})?/.exec(z); if (m) slicer = `${m[1] === 'BambuStudio' ? 'Bambu Studio' : m[1] === 'Cura_SteamEngine' ? 'Cura' : m[1]} ${m[2] ?? ''}`.trim(); }
    const m = zeit === undefined && z.length < 300 ? /total estimated time: ([\ddhms. ]{2,40})/.exec(z) ?? /^estimated printing time(?: \(normal mode\))? = ([\ddhms. ]{2,40})$/.exec(z) : null; if (m) { const d = dauer(m[1]); if (d && d <= SEKUNDEN / 60) zeit = d; }
    const k = /^([A-Za-z][\w.^[\] ]{1,40}?)\s*[=:]\s*/.exec(z); if (!k) continue; const n = k[1].toLowerCase(); if (FRAGEN.has(n) && !w.has(n)) w.set(n, z.slice(k[0].length));
  }
  const cura = zahlBis(w.get('print.time') ?? w.get('time'), SEKUNDEN); if (cura !== 6666) zeit ??= minuten(cura);
  // by place in the list of all filaments (Orca, Prusa), or only the used ones, whose places a line of its own names (Bambu)
  const nurBenutzte = w.has('total filament weight [g]') || w.has('total filament length [mm]'), zahlen = (n: string, max: number) => liste(w.get(n), /[,;]/).map((x) => zahlBis(x, max));
  const g = zahlen(nurBenutzte ? 'total filament weight [g]' : 'filament used [g]', GRAMM), mm = zahlen(nurBenutzte ? 'total filament length [mm]' : 'filament used [mm]', METER * 1000), cm3 = nurBenutzte ? [] : zahlen('filament used [cm3]', GRAMM);
  const typ = liste(w.get('filament_type'), /[;,]/), fa = liste(w.get('filament_colour'), /[;,]/), ex = liste(w.get('extruder_colour'), /[;,]/), ids = liste(w.get('filament_ids'), /[;,]/), dichte = zahlen('filament_density', 30);
  const n = Math.max(g.length, mm.length, cm3.length), orte = nurBenutzte ? zahlen('filament', 999) : []; const parts: Dateiteil[] = [];
  // (which filament a number belongs to: said by the file, or plain because there is just one, else unknown. Never guessed.)
  const ort = (i: number) => (!nurBenutzte ? i : orte.length === n && orte[i] ? orte[i]! - 1 : n === typ.length ? i : undefined);
  for (let i = 0; i < n; i++) {
    const o = ort(i), gleich = typ.length && typ.every((x) => x === typ[0]) ? typ[0] : undefined;
    // (Bambu Studio writes a volume too, in mm³ although its heading says cm³: left alone)
    const gr = ueberNull(g[i]) ?? (g[i] === undefined && cm3[i] && o !== undefined && dichte[o] ? runde(cm3[i]! * dichte[o]!, 2) : undefined), m = ueberNull(mm[i]);
    if (gr === undefined && (m === undefined || g[i] === 0)) continue;
    parts.push(ohneLuecken<Dateiteil>({ filament: o === undefined ? undefined : o + 1, material: wort(o === undefined ? gleich : typ[o], 40), color: o === undefined ? undefined : farbe(fa[o]) ?? farbe(ex[o]), grams: gr, meters: m === undefined ? undefined : runde(m / 1000, 2), bambuId: o === undefined ? undefined : kennung(ids[o]) }));
  }
  // Cura: only lengths, one per extruder
  if (!parts.length) liste(w.get('filament used'), /,/).forEach((x, i) => { const y = /^(\d+(?:\.\d+)?)\s*m$/.exec(x), m = y ? ueberNull(zahlBis(y[1], METER)) : undefined; if (m && m >= 0.001) parts.push({ filament: i + 1, meters: runde(m, 2) }); });
  const summe = parts.length && parts.every((p) => p.grams !== undefined) ? runde(parts.reduce((s, p) => s + p.grams!, 0), 2) : ueberNull(zahlBis(w.get('total filament used [g]'), GRAMM)), st = w.get('enable_support') ?? w.get('support_material');
  return { minutes: zeit, grams: summe, parts, support: st === '1' ? true : st === '0' ? false : undefined, printerModel: wort(w.get('printer_model') ?? w.get('target_machine.name'), 60), nozzle: duese(w.get('nozzle_diameter') ?? w.get('extruder_train.0.nozzle.diameter')), slicer };
}
/** The largest small picture in the comments ("; thumbnail begin 300x300 12345", base64 below it): OrcaSlicer for printers of others, PrusaSlicer. */
function gcodeBild(kopf: string): Blob | undefined {
  let beste: { flaeche: number; b: Blob } | undefined; const r = /^; ?thumbnail(?:_JPG)? begin (\d{1,4})[x ](\d{1,4}) \d{1,8}\s*$/gm;
  for (let m = r.exec(kopf), n = 0; m && n < 16; m = r.exec(kopf), n++) {
    const von = m.index + m[0].length, bis = kopf.indexOf('thumbnail', von), flaeche = Number(m[1]) * Number(m[2]); if (bis < 0) break; if (flaeche <= (beste?.flaeche ?? 0)) continue;
    try { const s = atob(kopf.slice(von, bis).replace(/[^A-Za-z0-9+/=]/g, '')), b = bild(Uint8Array.from(s, (c) => c.charCodeAt(0))); if (b) beste = { flaeche, b }; } catch { /* no picture */ }
  }
  return beste?.b;
}
async function liesGcode(file: Blob, datei: string): Promise<Druckdatei> {
  const kurz = file.size <= 2 * STUECK, roh = new Uint8Array(await file.slice(0, kurz ? file.size : STUECK).arrayBuffer()); if (roh.subarray(0, 4096).includes(0)) nein(KEIN_GCODE);
  const kopf = text(roh).replace(/^\ufeff/, '').replace(/\r/g, '\n'), hinten = kurz ? '' : text(new Uint8Array(await file.slice(file.size - STUECK).arrayBuffer())).replace(/\r/g, '\n'), schluss = hinten.slice(hinten.indexOf('\n') + 1);
  const x = gcode(kopf, schluss); const { printerModel, nozzle, slicer, ...p } = x;
  if (p.minutes === undefined && p.grams === undefined && !p.parts.length) nein(slicer || /^[ \t]*[GM]\d{1,4}\b/m.test(kopf) ? OHNE_ANGABEN : KEIN_GCODE);
  return ohneLuecken<Druckdatei>({ kind: 'gcode', name: ersterName(nameAusDatei(datei)), plates: [ohneLuecken<Platte>({ index: 1, ...p, picture: gcodeBild(kopf) })], printerModel, nozzle, slicer });
}

/**
 * Reads a chosen file: what is in it, or a German sentence why not. Never throws. Of a large file only the needed pieces are read;
 * what it is, its first bytes say, not its ending. `name`: the name of the file where `file` has none itself.
 */
export async function liesDruckdatei(file: Blob, name: string = (file as Partial<File>).name ?? ''): Promise<Druckdatei | string> {
  try {
    if (!file.size) return LEER;
    const k = new Uint8Array(await file.slice(0, 4).arrayBuffer()), kopf = String.fromCharCode(...k);
    if (kopf === 'PK\u0003\u0004' || kopf === 'PK\u0005\u0006') return await lies3mf(file, name);
    if (kopf === 'GCDE') return BINAER;
    return /\.3mf$/i.test(name) ? KAPUTT : await liesGcode(file, name);
  } catch (e) { return e instanceof Grund ? e.message : UNLESBAR; }
}

// ---- which spool of the workshop ----
export interface Rollenvorschlag {
  /** the place of the part in the plate */ teil: number;
  spoolId?: string;
  /** true: same material, same colour, enough on it, and no second spool fits as well. Everything else is a guess and has to be shown with `grund`. */ sicher: boolean;
  /** why this spool, or why none, as one sentence */ grund: string;
  /** others that fit the material, the best first */ andere: string[];
}
type Rollenlager = { spools: readonly Spool[]; devices?: readonly Device[]; prints?: readonly PrintJob[]; printerId?: string };

/** What is in it besides the plastic, or what it is made for: these make another material, not another kind of the same. */
const zusatz = (m: string) => m.toUpperCase().split(/[-\s]+/).slice(1).filter((x) => /^(?:CF\d*|GF\d*|AERO|S|WOOD|HOLZ|METALL?|ESD|FR)$/.test(x)).sort().join('+');
/** 0 the same name, 1 the file only says the family ("PLA") and the spool is one of it ("PLA+"), 2 another kind of the family, undefined: another material. */
function materialNaehe(datei: string, rolle: string): 0 | 1 | 2 | undefined {
  const a = datei.trim().toUpperCase(), b = rolle.trim().toUpperCase(); if (a === b) return 0;
  const f = materialfamilie(a); if (!f || f !== materialfamilie(b) || zusatz(a) !== zusatz(b)) return undefined; return a === f ? 1 : 2;
}
/** How far two colours lie apart for the eye (CIELAB, delta E 1976); undefined without two colours. */
export function farbabstand(a: string | undefined, b: string | undefined): number | undefined {
  const lab = (h: string | undefined) => {
    const s = farbe(h); if (!s) return undefined; const [r, g, bl] = [1, 3, 5].map((i) => { const c = parseInt(s.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), x = f((0.4124 * r + 0.3576 * g + 0.1805 * bl) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * bl), z = f((0.0193 * r + 0.1192 * g + 0.9505 * bl) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  };
  const x = lab(a), y = lab(b); return x && y ? Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) : undefined;
}
/** Rules of thumb of the app: up to here the same colour (the hex value of a black spool is hardly ever #000000), up to there a near one. */
const GLEICH = 12, NAH = 28;

/**
 * Where each part of a plate should come from. First the material, then the colour, then whether enough is on it, then the AMS of
 * this printer: there the slot with the number the filament has in the slicer, then the slots in their order. The pairs that fit best
 * are settled first, so no part takes the spool that fits another one better. Two parts only share a spool when they are the same
 * material and colour. In another colour a spool is only named when it is the one and only that could be meant, and it is said.
 */
export function rollenVorschlag(parts: readonly Dateiteil[], w: Rollenlager): Rollenvorschlag[] {
  const alle = imRegal(w.spools), ams = (w.devices ?? []).filter((d) => w.printerId && d.parentId === w.printerId), drucker = w.devices?.find((d) => d.id === w.printerId);
  /** its slot in the AMS of this printer, counted over all of them (from 1): from the slots of the workshop, else as the printer reported it */
  const fach = (s: Spool): { nr: number; name: string } | undefined => {
    const f = fachVon(s.id, ams); if (f) return { nr: ams.findIndex((d) => d.id === f.deviceId) * 4 + f.index, name: f.name };
    const [ort, an] = (s.tray ?? '').split(' · '), m = /^AMS ([A-Z])(\d{1,2})$/.exec(ort); return m && (!an || an === drucker?.name) ? { nr: (m[1].charCodeAt(0) - 65) * 4 + Number(m[2]), name: ort } : undefined;
  };
  const rollen = alle.map((s) => ({ s, frei: freiGramm(s), fach: fach(s) })), vergeben = new Map<string, { gramm: number; an: Dateiteil }>();
  type Paar = { i: number; r: (typeof rollen)[number]; mat: 0 | 1 | 2; ab: number | undefined };
  const paare: Paar[] = parts.flatMap((p, i) => rollen.flatMap((r) => { const mat = p.material ? materialNaehe(p.material, r.s.material) : undefined; return mat === undefined ? [] : [{ i, r, mat, ab: farbabstand(p.color, r.s.colorHex) }]; }));
  const frei = (x: Paar) => { const v = vergeben.get(x.r.s.id), p = parts[x.i]; return !v || (v.an.color === p.color && v.an.material === p.material); };
  const rest = (x: Paar) => x.r.frei - (vergeben.get(x.r.s.id)?.gramm ?? 0), reicht = (x: Paar) => rest(x) >= (parts[x.i].grams ?? 0) && x.r.s.remainingGrams >= 0.5;
  const stufe = (x: Paar) => (x.ab === undefined ? 3 : x.ab <= GLEICH ? 0 : x.ab <= NAH ? 1 : 2);
  const rang = (x: Paar): number[] => [x.mat === 2 ? 1 : 0, stufe(x), reicht(x) ? 0 : 1, vergeben.has(x.r.s.id) ? 1 : 0, x.r.fach ? 0 : 1, x.r.fach && x.r.fach.nr === parts[x.i].filament ? 0 : 1, x.r.fach?.nr ?? 0];
  /** … and where all that is equal: the exact name, the nearer colour, the spool that is further used up */
  const fein = (x: Paar) => [...rang(x), x.mat, Math.round(x.ab ?? 0), x.r.frei];
  const vor = (a: number[], b: number[]) => { for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] - b[k]; return 0; };
  const erste = (l: Paar[]) => l.map((x) => ({ x, r: fein(x) })).sort((a, b) => vor(a.r, b.r) || a.x.i - b.x.i || a.x.r.s.label.localeCompare(b.x.r.s.label, 'de')).map((y) => y.x);
  const out = new Map<number, Rollenvorschlag>(), farbeIn = (p: Dateiteil) => (p.color ? farbwort(p.color) : '');
  const andere = (i: number, ohne?: string) => erste(paare.filter((x) => x.i === i && x.r.s.id !== ohne)).slice(0, 5).map((x) => x.r.s.id);
  const nimm = (x: Paar, zusatzgrund = '') => {
    const p = parts[x.i], st = stufe(x), genug = reicht(x), gleichauf = zusatzgrund ? [] : paare.filter((y) => y !== x && y.i === x.i && frei(y) && vor(rang(x), rang(y)) === 0), passtNummer = x.r.fach?.nr === p.filament;
    // (two spools in the AMS that both fit: only the number of the filament could decide, and it need not be the slot)
    const nochEine = gleichauf.length > 0 || (!!x.r.fach && !passtNummer && paare.some((y) => y !== x && y.i === x.i && frei(y) && !!y.r.fach && y.mat !== 2 && stufe(y) === st && reicht(y)));
    const satz = [zusatzgrund || (x.mat === 2 ? `andere Sorte ${materialfamilie(x.r.s.material)} (in der Datei ${p.material})` : 'gleiches Material'), st === 0 ? 'gleiche Farbe' : st === 1 ? 'ähnliche Farbe' : st === 2 ? `andere Farbe als in der Datei${farbeIn(p) ? ` (${farbeIn(p)})` : ''}` : 'die Datei nennt keine Farbe', x.r.fach ? `liegt in ${x.r.fach.name}` : '', p.grams === undefined ? 'wie viel sie braucht, steht nicht in der Datei' : genug ? 'genug Filament' : `nur ${fmtGrams(Math.max(0, rest(x)))} frei, gebraucht werden ${fmtGrams(p.grams)}`, nochEine ? 'eine zweite Rolle passt genauso' : ''].filter(Boolean).join(', ');
    out.set(x.i, { teil: x.i, spoolId: x.r.s.id, sicher: !zusatzgrund && x.mat !== 2 && st === 0 && genug && p.grams !== undefined && !nochEine, grund: `${x.r.s.label}: ${satz}.`, andere: andere(x.i, x.r.s.id) });
    const v = vergeben.get(x.r.s.id); vergeben.set(x.r.s.id, { gramm: (v?.gramm ?? 0) + (p.grams ?? 0), an: p });
  };
  for (;;) { const [x] = erste(paare.filter((y) => !out.has(y.i) && stufe(y) <= 1 && frei(y))); if (!x) break; nimm(x); }
  parts.forEach((p, i) => {
    if (out.has(i)) return;
    if (!p.material) {
      const id = parts.length === 1 && w.printerId ? eingelegt(w.printerId, { spools: alle, devices: [...(w.devices ?? [])], prints: [...(w.prints ?? [])] }) : undefined, s = alle.find((y) => y.id === id);
      out.set(i, s ? { teil: i, spoolId: s.id, sicher: false, grund: `${s.label}: war zuletzt an diesem Drucker, die Datei nennt kein Material.`, andere: [] } : { teil: i, sicher: false, grund: 'Die Datei nennt kein Material. Wähle die Rolle selbst.', andere: [] }); return;
    }
    const l = paare.filter((x) => x.i === i && x.mat !== 2 && frei(x) && !vergeben.has(x.r.s.id)), da = l.filter((x) => x.r.fach), eine = da.length === 1 ? da[0] : l.length === 1 ? l[0] : undefined;
    if (eine) { nimm(eine, da.length === 1 ? `einzige Rolle ${p.material} im AMS` : `einzige Rolle ${p.material}`); return; }
    out.set(i, { teil: i, sicher: false, grund: l.length ? (p.color ? `Kein ${p.material} in ${farbeIn(p) || 'dieser Farbe'} da. Welche Rolle soll es sein?` : `Die Datei nennt keine Farbe. Welche Rolle ${p.material} soll es sein?`) : `Keine Rolle ${p.material} mehr da.`, andere: andere(i) });
  });
  return parts.map((_, i) => out.get(i)!);
}

// ---- which printer ----
const modellwort = (t: string) => { const m = t.toLowerCase().replace(/bambu\s*lab|bambulab|bambu/g, '').replace(/[^a-z0-9]/g, ''); return m === 'x1c' ? 'x1carbon' : m; };
/** The printers of the workshop this file was sliced for. Empty: none, or the file does not say. */
export const druckerFuer = (d: Pick<Druckdatei, 'printerModel'>, devices: readonly Device[]): Device[] => { const m = d.printerModel ? modellwort(d.printerModel) : ''; return m ? devices.filter((x) => x.kind === 'drucker' && modellwort(x.model || x.name) === m) : []; };

// ---- the values of the form ----
/** What a plate is called in a choice: "Deckel" or "Platte 2". */
export const plattenName = (p: Pick<Platte, 'index' | 'name'>): string => p.name ?? `Platte ${p.index}`;
export interface Druckwerte {
  /** to lay over the state of the form (`{ ...d, ...felder }`): only what the file says stands in it */ felder: Partial<Pick<Druckstart, 'name' | 'printerId' | 'teile' | 'minutes'>>;
  /** one proposal per part, in the order of `felder.teile` */ rollen: Rollenvorschlag[];
  /** what has to be shown: every guess, what is missing, a printer or nozzle that is another one */ hinweise: string[];
}
/**
 * The start values of "Druck planen" (src/forms/NeuerDruckSheet.tsx, src/lib/druckform.ts) from one plate. `index`: the number of the plate, missing: the
 * first. `printerId`: the printer that is chosen in the form; it stays when the file fits it or does not say. What the file does not
 * say is missing in `felder`, the form keeps its own value or asks for it.
 */
export function druckwerte(d: Druckdatei, w: { spools: readonly Spool[]; devices: readonly Device[]; prints?: readonly PrintJob[]; defaultPrinterId?: string }, o: { index?: number; printerId?: string } = {}): Druckwerte {
  const p = d.plates.find((x) => x.index === o.index) ?? d.plates[0], hinweise = d.hinweis ? [d.hinweis] : [];
  const zusatzName = d.plates.length > 1 && p ? ` · ${plattenName(p)}` : '', name = `${Array.from(d.name).slice(0, MAX_NAME - Array.from(zusatzName).length).join('').trim()}${zusatzName}`;
  if (!p || d.kind === 'projekt') return { felder: { name }, rollen: [], hinweise };
  const fuer = druckerFuer(d, w.devices), bisher = o.printerId ?? w.defaultPrinterId, geraet = fuer.find((x) => x.id === bisher) ?? fuer[0], ist = geraet ?? w.devices.find((x) => x.id === bisher && x.kind === 'drucker');
  if (d.printerModel && !geraet) hinweise.push(`Geschnitten für ${d.printerModel}. So einen Drucker gibt es in dieser Werkstatt nicht.`);
  const spitze = ist?.nozzle ? ueberNull(Number((/\d+(?:[.,]\d+)?/.exec(ist.nozzle)?.[0] ?? '').replace(',', '.'))) : undefined;
  if (d.nozzle && spitze && Math.abs(spitze - d.nozzle) > 0.01) hinweise.push(`Geschnitten für eine Düse mit ${String(d.nozzle).replace('.', ',')} mm, bei ${ist!.name} steht ${String(spitze).replace('.', ',')} mm.`);
  // one filament without grams of its own takes the weight of the plate; without a word about filaments one line carries the sum
  const alle: Dateiteil[] = p.parts.length ? p.parts.map((x) => (p.parts.length === 1 && x.grams === undefined && p.grams !== undefined ? { ...x, grams: p.grams } : x)) : p.grams !== undefined ? [{ grams: p.grams }] : [], parts = alle.slice(0, TEILE_HOECHSTENS);
  if (alle.length > parts.length) hinweise.push(`Die Datei nennt ${alle.length} Filamente, ein Druck fasst hier höchstens ${TEILE_HOECHSTENS}.`);
  const rollen = rollenVorschlag(parts, { spools: w.spools, devices: w.devices, prints: w.prints, printerId: ist?.id });
  hinweise.push(...rollen.filter((x) => !x.sicher).map((x) => x.grund));
  if (parts.some((x) => x.grams === undefined)) hinweise.push('Wie viel Gramm der Druck braucht, steht nicht in der Datei.');
  if (p.minutes === undefined) hinweise.push('Wie lange der Druck dauert, steht nicht in der Datei.');
  const teile: Teilzeile[] = parts.map((x, i) => ohneLuecken<Teilzeile>({ spoolId: rollen[i].spoolId, grams: x.grams === undefined ? undefined : Math.max(1, Math.round(x.grams)) }));
  return { felder: ohneLuecken({ name, printerId: geraet?.id, minutes: p.minutes, teile: teile.length ? teile : undefined }), rollen, hinweise };
}
