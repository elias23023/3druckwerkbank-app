/**
 * What lies in the folder of a project ("Mappe"), one line per kind of thing with its most telling content, and what is still
 * empty (pure; scripts/projektmappe-test.mjs). A thing that is empty is never a panel of its own: it is offered as "+ Notiz".
 */
import type { Device, FileRef, Project, Version } from '../types';

export type Fach = 'versionen' | 'dateien' | 'notizen' | 'gelernt' | 'werkzeuge' | 'historie';
export interface Mappenzeile { fach: Fach; label: string; text: string; /** what stands behind the text, small: a state, a number, a date */ neben?: string; warn?: boolean; /** may take two lines */ lang?: boolean }

/** A picture that can be shown (an entry without picture data is only a name: it stands with the files). */
export const istBild = (f: Pick<FileRef, 'dataUrl'>) => !!f.dataUrl;
/** The pictures of a project, newest first. */
export const bilderVon = (p: Pick<Project, 'files'>) => p.files.filter(istBild).map((f, i) => ({ f, i, t: Date.parse(f.createdAt) || 0 })).sort((a, b) => b.t - a.t || b.i - a.i).map((x) => x.f);

const RANG: Record<Version['status'], number> = { final: 3, aktuell: 2, beste: 1, verworfen: 0 };
/** The version that counts now: final before current before best; of two alike the later one. */
export function geltendeVersion(vs: readonly Version[]): Version | undefined {
  return vs.map((v, i) => ({ v, i })).sort((a, b) => (RANG[b.v.status] ?? 0) - (RANG[a.v.status] ?? 0) || b.i - a.i)[0]?.v;
}

const QUELLEN: readonly [string, string][] = [['makerworld.com', 'MakerWorld'], ['printables.com', 'Printables'], ['thingiverse.com', 'Thingiverse'], ['thangs.com', 'Thangs'], ['cults3d.com', 'Cults'], ['github.com', 'GitHub']];
/** What a typed address becomes: "makerworld.com/x" gets its https, anything that is no web page is nothing. */
export function modellAdresse(text: string | undefined): string | undefined {
  const t = (text ?? '').trim(); if (!t || /\s/.test(t)) return undefined;
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : undefined; } catch { return undefined; }
}
/** The page a found model comes from, with the name one knows it by, and the note about its licence. */
export function modellquelle(p: Pick<Project, 'modelUrl' | 'modelLicence'>): { url: string; name: string; lizenz?: string } | undefined {
  const url = modellAdresse(p.modelUrl); if (!url) return undefined;
  const host = new URL(url).hostname.replace(/^www\./, '');
  return { url, name: QUELLEN.find(([h]) => host === h || host.endsWith(`.${h}`))?.[1] ?? host, lizenz: p.modelLicence?.trim() || undefined };
}

export function projektmappe(p: Pick<Project, 'versions' | 'files' | 'notes' | 'experiences' | 'toolIds'>, devices: readonly Pick<Device, 'id' | 'kind' | 'name' | 'status'>[], verlauf: readonly { title: string; at?: string }[], tag: (iso?: string) => string): { zeilen: Mappenzeile[]; leer: Fach[] } {
  const zeilen: Mappenzeile[] = [], leer: Fach[] = [];
  const mehr = (n: number) => (n > 1 ? `+${n - 1}` : undefined);
  const v = geltendeVersion(p.versions);
  if (v) { const was = v.changes.filter(Boolean).slice(0, 2).join(', '); zeilen.push({ fach: 'versionen', label: 'Version', text: was ? `${v.label}: ${was}` : v.label, neben: v.status }); } else leer.push('versionen');
  const dateien = p.files.filter((f) => !istBild(f));
  if (dateien.length) zeilen.push({ fach: 'dateien', label: 'Dateien', text: dateien[0].name, neben: mehr(dateien.length) }); else leer.push('dateien');
  if (p.notes.trim()) zeilen.push({ fach: 'notizen', label: 'Notiz', text: p.notes.trim(), lang: true }); else leer.push('notizen');
  const ex = p.experiences.filter((x) => typeof x === 'string' && x.trim());
  if (ex.length) zeilen.push({ fach: 'gelernt', label: 'Gelernt', text: ex[ex.length - 1], neben: mehr(ex.length), lang: true });
  const tools = devices.filter((d) => d.kind === 'werkzeug' && (p.toolIds ?? []).includes(d.id)), fehlt = tools.filter((t) => t.status === 'fehlt');
  if (tools.length) zeilen.push(fehlt.length ? { fach: 'werkzeuge', label: 'Werkzeug', text: fehlt.map((t) => t.name).join(', '), neben: 'fehlt', warn: true } : { fach: 'werkzeuge', label: 'Werkzeug', text: tools.map((t) => t.name).join(', ') }); else leer.push('werkzeuge');
  if (verlauf.length) zeilen.push({ fach: 'historie', label: 'Tagebuch', text: verlauf[0].title, neben: verlauf[0].at ? tag(verlauf[0].at) : undefined });
  return { zeilen, leer };
}
