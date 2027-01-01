// A picture or a file goes to a project: from its sheet, from the page of the project, dropped on it, or kept beside a print that is
// planned from it (src/ui/Dateiablage.tsx, src/forms/NeuerDruckSheet.tsx). No hook: what was dropped outlives the page it was dropped on.
import { dateiart } from '../lib/dateiablage';
import { id, klarname, nowIso } from '../lib/format';
import { leserJetzt, leserSatz } from '../lib/lesen';
import { useStore } from '../store';
import type { FileRef } from '../types';

/** Mit Konto landen Fotos und Dateien als echte Dateien auf dem Server, sonst als kleines Bild im Browser. */
const upload = async (file: Blob, name: string) => (await import('../lib/live')).uploadFile(file, name);
/** The server is not there (no network, or it is down), as opposed to a server that says no. */
const serverFehlt = (e: unknown) => { const x = e as { kind?: string; status?: number } | null; return x?.kind === 'netz' || e instanceof TypeError || (x?.status ?? 0) >= 500; };
const KIND: Record<string, FileRef['kind']> = { stl: 'stl', '3mf': '3mf', mp4: 'zeitraffer', webm: 'zeitraffer', mov: 'zeitraffer' };
const sagt = (text: string) => useStore.getState().toast(text);
/** The limit of the server for one file (server/files.js). */
export const DATEI_HOECHSTENS = 25 * 1024 * 1024;

export function legeFotoAb(pid: string, file: File) {
  // (a member who only reads: said before the picture is read and sent, not after the server refused it)
  const nur = leserJetzt(); if (nur) { sagt(leserSatz(nur)); return; }
  const url = URL.createObjectURL(file), name = klarname(file.name) || 'Foto'; const img = new Image();
  img.onerror = () => { URL.revokeObjectURL(url); sagt('Das Bild konnte nicht gelesen werden.'); };
  img.onload = async () => {
    const draw = (max: number) => { const c = document.createElement('canvas'); const k = Math.min(1, max / Math.max(img.width, img.height)); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); return c; };
    const add = (dataUrl: string, size: number) => { const s = useStore.getState(); s.addFile(pid, { id: id('f'), name, kind: 'foto', createdAt: nowIso(), dataUrl, size }); s.addHistory(pid, 'notiz', `Foto hinzugefügt: ${name}`); };
    try {
      const big = await new Promise<Blob | null>((ok) => draw(2000).toBlob(ok, 'image/jpeg', .86));
      // Without a network the picture is kept in the browser, small, as without an account. The sync makes a file of it later (`moveNext`, src/lib/live.ts).
      let weg = false; const up = big ? await upload(big, name).catch((e: unknown) => { if (!serverFehlt(e)) throw e; weg = true; return null; }) : null;
      if (up) add(up.url, up.size); else add(draw(640).toDataURL('image/jpeg', .8), file.size);
      if (weg) sagt('Keine Verbindung. Das Foto ist verkleinert gespeichert.');
    } catch (e) { sagt(e instanceof Error ? e.message : 'Das Foto konnte nicht gespeichert werden.'); }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

/** A .3mf shows only inside whether it is sliced. Looked at once, here, where the file is at hand: later it lies on the server. */
async function istGeschnitten(file: File): Promise<boolean> {
  if (dateiart(file.name) !== 'offen') return false;
  try { const d = await (await import('../lib/druckdateiform')).liesDruckdatei(file); return typeof d !== 'string' && d.kind === 'geschnitten'; } catch { return false; }
}
/** Sends the file; its entry for the project, or the German sentence why not. Nothing is written yet. */
export async function ladeDateiHoch(file: File): Promise<FileRef | string> {
  if (file.size > DATEI_HOECHSTENS) return 'Die Datei ist zu groß (über 25 MB).';
  const name = klarname(file.name) || 'Datei';
  // (a folder, or a file the slicer wrote again since it was chosen: the browser would only say "no connection" while sending it)
  try { await file.slice(0, 1).arrayBuffer(); } catch { return `„${name}“ lässt sich nicht mehr lesen. Öffne die Datei noch einmal.`; }
  try {
    const geschnitten = await istGeschnitten(file), up = await upload(file, name);
    if (!up) return 'Dateien lassen sich nur speichern, wenn du angemeldet und verbunden bist.';
    const ext = name.split('.').pop()?.toLowerCase() ?? '';
    return { id: id('f'), name, kind: up.image ? 'foto' : KIND[ext] ?? 'sonstiges', createdAt: nowIso(), ...(up.image ? { dataUrl: up.url } : {}), url: up.url, size: up.size, ...(geschnitten ? { geschnitten } : {}) };
  } catch (e) { return serverFehlt(e) ? `Keine Verbindung. „${name}“ wurde nicht gespeichert, versuche es später noch einmal.` : e instanceof Error ? e.message : 'Die Datei konnte nicht hochgeladen werden.'; }
}
export function schreibeDatei(pid: string, f: FileRef) { const s = useStore.getState(); s.addFile(pid, f); s.addHistory(pid, 'notiz', `Datei hinzugefügt: ${f.name}`); }
/** Sends it and writes it down. Answers whether it lies at the project now; why not is said in a hint. */
export async function legeDateiAb(pid: string, file: File): Promise<boolean> {
  const nur = leserJetzt(); if (nur) { sagt(leserSatz(nur)); return false; }   // (before anything is sent)
  const f = await ladeDateiHoch(file); if (typeof f === 'string') { sagt(f); return false; }
  schreibeDatei(pid, f); return true;
}
