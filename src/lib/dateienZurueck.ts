/**
 * Stores the pictures and files of a backup again, before its entries go in (src/ui/Sicherung.tsx). No store, no React, and the way
 * to the server is handed in (scripts/sicherung-test.mjs).
 * What has been stored is remembered in this browser per account and workshop: a second attempt goes on where the first one
 * stopped, and reading the same backup in once more stores nothing twice. The number of a stored file never gets another content, so
 * the memory stays right; what the server does not hold any more is simply stored again.
 */
import type { Beilage } from './sicherung';

export const MERK_KEY = '3druckwerkbank:einlesen';
export interface Merk { /** "account/workshop" */ ort: string; /** number in the backup -> number of the copy stored for it */ neu: Record<string, string>; /** stored by an attempt that did not finish: no entry has ever named them */ offen: string[] }
const NR = /^[a-f0-9]{32}$/; const URL = '/api/files/';
export function merk(ort: string): Merk {
  try {
    const m = JSON.parse(localStorage.getItem(MERK_KEY) ?? 'null') as Merk | null;
    if (m?.ort === ort && m.neu && typeof m.neu === 'object' && Array.isArray(m.offen)) return { ort, neu: Object.fromEntries(Object.entries(m.neu).filter(([a, b]) => NR.test(a) && NR.test(b))), offen: m.offen.filter((x) => typeof x === 'string' && NR.test(x)) };
  } catch { /* no storage, or not ours */ }
  return { ort, neu: {}, offen: [] };
}
const merke = (m: Merk) => { try { localStorage.setItem(MERK_KEY, JSON.stringify(m)); } catch { /* storage full: then a second attempt starts anew */ } };

interface Weg {
  ort: string; /** the numbers of the files the workshop holds */ da: Set<string>; signal: AbortSignal;
  /** stores one file and answers its address, `null` when the server wants a pause; an error with a `status` below 500 is final */
  lege: (file: Blob, name: string) => Promise<string | null>;
  /** still the same account and workshop? throws when not */ gleich: () => void;
  sagt: (satz: string) => void; warte: (ms: number, signal: AbortSignal) => Promise<void>;
}
/** A connection that drops for a moment must not end an import of ten minutes. */
const NOCHMAL = [2_000, 5_000, 15_000];
/** Stores what is missing. `neu`: old number -> new address; `kaputt`: names of the files whose content in the archive is damaged. */
export async function bringeDateien(ids: string[], dateien: Map<string, Beilage>, w: Weg): Promise<{ neu: Map<string, string>; kaputt: string[] }> {
  const m = merk(w.ort); const neu = new Map<string, string>(); const kaputt: string[] = []; const fehlt: string[] = [];
  for (const id of ids) if (!w.da.has(id) && dateien.has(id)) { const alt = m.neu[id]; if (alt && w.da.has(alt)) neu.set(id, URL + alt); else fehlt.push(id); }
  for (const [n, id] of fehlt.entries()) {
    const b = dateien.get(id)!; let blob: Blob;
    try { blob = await b.lies(); } catch (e) { if (e instanceof Error && e.name === 'Error') { kaputt.push(b.name); continue; } throw e; }   // (anything else: the chosen file itself cannot be read any more)
    let url: string | null = null; let versuch = 0;
    while (!url) {
      w.signal.throwIfAborted(); w.gleich(); w.sagt(`Datei ${n + 1} von ${fehlt.length} wird hochgeladen`);
      try { url = await w.lege(blob, b.name); if (!url) { w.sagt(`${n} von ${fehlt.length} Dateien, gleich geht es weiter`); await w.warte(10_000, w.signal); } }
      catch (e) {
        const status = (e as { status?: number }).status; if (w.signal.aborted || (status !== undefined && status < 500) || versuch >= NOCHMAL.length) throw e;
        w.sagt(`${n} von ${fehlt.length} Dateien, die Verbindung stockt`); await w.warte(NOCHMAL[versuch++], w.signal);
      }
    }
    const nr = url.slice(URL.length); neu.set(id, url); m.neu[id] = nr; m.offen.push(nr); merke(m);
  }
  w.gleich(); return { neu, kaputt };
}
/** The entries are in: these files have a place now. */
export function verwendet(ort: string, neu: Map<string, string>) { const m = merk(ort); const da = new Set([...neu.values()].map((u) => u.slice(URL.length))); if (m.offen.some((x) => da.has(x))) merke({ ...m, offen: m.offen.filter((x) => !da.has(x)) }); }
/** Removes what an unfinished attempt left on the server. `weg` answers false when the server wants a pause. */
export async function raeumeAuf(ort: string, weg: (nr: string) => Promise<boolean>, w: Pick<Weg, 'signal' | 'sagt' | 'warte'>) {
  const m = merk(ort); const alle = m.offen.length;
  while (m.offen.length) {
    w.signal.throwIfAborted(); w.sagt(`${alle - m.offen.length} von ${alle} Dateien entfernt`);
    if (await weg(m.offen[0])) { m.offen.shift(); merke(m); } else await w.warte(10_000, w.signal);
  }
}
