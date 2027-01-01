/**
 * The form "Druck planen" and the sheet of a print, as far as they can be reckoned (pure: no store, no React, the clock is handed
 * in; scripts/druckform-test.mjs). One rule stands behind the start values: the form never offers a number nobody measured. What
 * it fills in comes from the need of the project, from its last print ("wie zuletzt") or from the print it repeats; everything
 * else is empty, and the button says what is missing.
 */
import type { Device, PrintJob, Project, Spool } from '../types';
import { projektBedarf } from './bedarf.ts';
import { nochmal, wieZuletzt, gutesVorbild, ohnePlan } from './buchung.ts';
import type { Ausgang } from './druckbuchung.ts';
import { jetzigeRolle, reserviert, teileVon } from './druckteile.ts';
import { fachVon } from './rollenort.ts';
import { zuLang } from './zahl.ts';

const pos = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);
/** One line of the form: a spool, or said to be without one (`ohne`), or not chosen yet (neither). `grams`: undefined while the field is empty. */
export interface Teilzeile { spoolId?: string; ohne?: boolean; grams?: number; /** its spool was deleted: what the print kept of it */ weg?: { material?: string; colorHex?: string }; /** why this spool was proposed from a print file, or why none: gone with the first choice of one's own (never stored) */ grund?: string }
/** The rows of a print that ran. A row whose spool was deleted says so: "ohne Rolle" looked as if the material were lost, and invited to pick another one. */
export const teilzeile = (x: { spoolId?: string; material?: string; colorHex?: string }, grams: number | undefined): Teilzeile => ({ spoolId: x.spoolId, ohne: !x.spoolId || undefined, grams, ...(!x.spoolId && x.material ? { weg: { material: x.material, colorHex: x.colorHex } } : {}) });
/** In die Reihe, Gleich starten, War schon fertig. */
export type Wann = 'reihe' | 'jetzt' | 'fertig';

type Lager = { projects: readonly Project[]; prints: readonly PrintJob[]; spools: readonly Spool[]; devices: readonly Device[]; defaultPrinterId?: string };
export interface Druckstart {
  name: string; kind: PrintJob['kind']; printerId: string; versionId?: string; teile: Teilzeile[]; minutes?: number;
  /** these values are the ones of the last print of this project */ zuletzt?: boolean;
  /** why the spool is another one than last time, or does not hold enough: has to be shown */ hinweis?: string;
}

/** What a waiting print holds back itself counts as free while its own fields are open. */
export function freieSpulen(spools: readonly Spool[], eigener?: PrintJob): Spool[] {
  const r = eigener ? reserviert(eigener) : undefined;
  return r?.size ? spools.map((s) => (r.has(s.id) ? { ...s, reservedGrams: Math.max(0, s.reservedGrams - (r.get(s.id) as number)) } : s)) : (spools as Spool[]);
}
const zeit = (p: PrintJob) => Date.parse(p.finishedAt ?? p.startedAt ?? '') || 0;
/** The spool that most likely hangs on a printer: the only one in its AMS, else the one of its last print. Nothing where neither says it. */
export function eingelegt(printerId: string, w: Pick<Lager, 'prints' | 'spools' | 'devices'>): string | undefined {
  const da = (id?: string) => w.spools.some((s) => s.id === id && !s.emptiedAt);
  const faecher = w.devices.filter((d) => d.parentId === printerId).flatMap((d) => d.slots ?? []).map((s) => s.spoolId).filter((x): x is string => da(x));
  if (faecher.length) return faecher.length === 1 ? faecher[0] : undefined;
  let last: PrintJob | undefined; for (const p of w.prints) if (p.printerId === printerId && zeit(p) && !p.imported && jetzigeRolle(p) && (!last || zeit(p) >= zeit(last))) last = p;
  const id = last && jetzigeRolle(last); return da(id) ? id : undefined;
}

const zeilen = (n: { spoolId?: string; grams: number; parts?: { spoolId?: string; grams: number }[] }, ohne: boolean): Teilzeile[] =>
  (n.parts ?? [{ spoolId: n.spoolId, grams: n.grams }]).map((x) => ({ spoolId: x.spoolId, grams: x.grams, ...(ohne && !x.spoolId ? { ohne: true } : {}) }));

/** What the form starts with. `aendern`: the waiting print that is changed; `vorlage`: a print that is done again. */
export function druckstart(w: Lager, o: { projectId?: string; printerId?: string; vorlage?: string; aendern?: string }): Druckstart {
  const drucker = w.devices.filter((d) => d.kind === 'drucker'), ids = drucker.map((d) => d.id);
  const printerId = [o.printerId, w.defaultPrinterId, ids[0]].find((x): x is string => !!x && ids.includes(x)) ?? '';
  const alt = o.aendern ? w.prints.find((x) => x.id === o.aendern && x.status === 'wartend') : undefined, von = alt ?? (o.vorlage ? w.prints.find((x) => x.id === o.vorlage) : undefined);
  if (von) {
    const leer = ohnePlan(von), gut = leer ? gutesVorbild(von, w.prints) : undefined;
    const n = nochmal(gut ? { ...gut, name: von.name, kind: von.kind, printerId: von.printerId, versionId: von.versionId } : von, freieSpulen(w.spools, alt), ids);
    if (leer && !gut) return { name: n.name, kind: n.kind, printerId: n.printerId ?? printerId, versionId: n.versionId, teile: zeilen(n, !teileVon(von).some((x) => x.spoolId || x.material)).map((x) => ({ ...x, grams: undefined })), minutes: undefined, hinweis: n.hinweis };
    // (a print that was planned without a spool stays without one; a spool that is gone has to be chosen anew)
    return { name: n.name, kind: n.kind, printerId: n.printerId ?? printerId, versionId: n.versionId, teile: zeilen(n, !teileVon(gut ?? von).some((x) => x.spoolId || x.material)), minutes: n.minutes, hinweis: n.hinweis };
  }
  const p = w.projects.find((x) => x.id === o.projectId);
  if (!p) { const id = eingelegt(printerId, w); return { name: '', kind: 'final', printerId, teile: [{ spoolId: id }] }; }
  const version = p.versions.find((v) => v.status === 'aktuell') ?? p.versions[0], letzter = wieZuletzt(p.id, w.prints, w.spools, ids);
  const b = offenerBedarf(p.id, w, []);
  return {
    name: `${p.name} ${p.versions.find((v) => v.status === 'aktuell')?.label ?? ''}`.trim(), versionId: version?.id, kind: letzter?.kind ?? 'test', printerId: o.printerId && ids.includes(o.printerId) ? o.printerId : letzter?.printerId ?? printerId,
    teile: b ? [b] : letzter ? zeilen(letzter, true) : [{ spoolId: eingelegt(printerId, w) }], minutes: letzter?.minutes, ...(letzter ? { zuletzt: true, ...(b ? {} : { hinweis: letzter.hinweis }) } : {}),
  };
}

/** The next need of a project that is still to be printed and stands in no line yet: its spool, and the grams as far as the spool holds them. */
export function offenerBedarf(projectId: string | undefined, w: Pick<Lager, 'projects' | 'spools' | 'prints'>, teile: readonly Teilzeile[]): Teilzeile | undefined {
  if (!projectId) return undefined;
  const b = projektBedarf(projectId, w.projects, w.spools, w.prints).find((x) => !x.sp.emptiedAt && x.open - x.own > 0 && !teile.some((t) => t.spoolId === x.sp.id)); if (!b) return undefined;
  const rest = Math.round(b.open - b.own), frei = Math.round(Math.max(0, b.free - b.own)); return { spoolId: b.sp.id, grams: frei > 0 ? Math.min(rest, frei) : rest };
}

/** A spool that does not hold what the lines take from it, and another one of the same material and colour that does. */
export interface Knapp { spool: Spool; frei: number; braucht: number; ersatz?: Spool }
export function knapp(teile: readonly Teilzeile[], spools: readonly Spool[]): Knapp[] {
  const frei = (s: Spool) => Math.max(0, pos(s.remainingGrams) - pos(s.reservedGrams)), farbe = (s: Spool) => s.colorHex.trim().toLowerCase(), out: Knapp[] = [];
  for (const id of new Set(teile.map((x) => x.spoolId))) {
    const spool = spools.find((s) => s.id === id), braucht = teile.filter((x) => x.spoolId === id).reduce((n, x) => n + pos(x.grams), 0);
    if (!spool || spool.emptiedAt || frei(spool) >= braucht) continue;
    out.push({ spool, frei: frei(spool), braucht, ersatz: spools.find((s) => s.id !== id && !s.emptiedAt && s.material === spool.material && farbe(s) === farbe(spool) && frei(s) >= braucht && !teile.some((x) => x.spoolId === s.id)) });
  }
  return out;
}

/** The spools in the order one looks for them: what lies in the AMS of this printer first, then by material and name. A spool put away as used up is only there while it is chosen. */
export function wahlfolge(spools: readonly Spool[], devices: readonly Device[], printerId?: string, gewaehlt?: string): { sp: Spool; fach?: string }[] {
  const ams = devices.filter((d) => printerId && d.parentId === printerId);
  return spools.filter((s) => !s.emptiedAt || s.id === gewaehlt).map((sp) => ({ sp, f: fachVon(sp.id, ams) }))
    .sort((a, b) => (a.f ? 0 : 1) - (b.f ? 0 : 1) || (a.f && b.f ? a.f.index - b.f.index : a.sp.material.localeCompare(b.sp.material, 'de') || a.sp.label.localeCompare(b.sp.label, 'de'))).map(({ sp, f }) => ({ sp, ...(f ? { fach: f.name } : {}) }));
}

/** Why nothing can start on a printer right now; undefined: it is free. `bis`: the end of the running print in words. */
export function belegt(printerId: string, prints: readonly PrintJob[], name: string, bis: (p: PrintJob) => string | undefined): string | undefined {
  const p = prints.find((x) => x.printerId === printerId && x.status === 'läuft'); if (!p) return undefined;
  const b = bis(p); return b ? `Auf ${name} läuft noch „${p.name}“, ${b}` : `Auf ${name} fehlt noch das Ergebnis von „${p.name}“`;
}

/**
 * "Ändern" was opened for a waiting print, and it waits no more (started on another device, taken out of the queue, "Rückgängig").
 * The form must not go on as one for a new print: its button would plan the same print a second time. What it says instead, and
 * whether the print is still there to be looked at; undefined while it waits (and for a form that changes nothing).
 */
export function nichtMehrZuAendern(aendern: string | undefined, prints: readonly Pick<PrintJob, 'id' | 'status'>[]): { satz: string; da: boolean } | undefined {
  if (!aendern) return undefined;
  const p = prints.find((x) => x.id === aendern);
  if (!p) return { satz: 'Diesen Druck gibt es nicht mehr.', da: false };
  return p.status === 'wartend' ? undefined : { satz: p.status === 'läuft' ? 'Dieser Druck läuft schon.' : 'Dieser Druck wartet nicht mehr.', da: true };
}
/**
 * Does the print file lie at the chosen project? `abgelegt`: the project it was put to, or fetched from, in this form. Another
 * project chosen since: it does not lie there, unless a file of the same name and size does.
 */
export function dateiLiegt(abgelegt: string | undefined, projekt: { id: string; files: readonly { name: string; size?: number }[] } | undefined, file: { name: string; size: number } | undefined): boolean {
  return !!projekt && (abgelegt === projekt.id || (!!file && projekt.files.some((x) => x.name === file.name && x.size === file.size)));
}

export interface Druckeingabe { name: string; printerId: string; teile: readonly Teilzeile[]; minutes?: number; ende?: string; ergebnis?: Ausgang | null }
/** The one thing that is missing before the button works; '' when nothing is. In the order of the form. */
export function formGrund(d: Druckeingabe, wann: Wann, spools: readonly Pick<Spool, 'id' | 'emptiedAt'>[], now: number, besetzt?: string): string {
  if (!d.name.trim()) return 'Schreib, was du druckst';
  const t = teileGrund(d.teile, spools); if (t) return t;
  if (d.minutes === undefined || !(d.minutes > 0)) return 'Dauer fehlt';
  if (zuLang(d.minutes)) return 'Dauer zu lang';
  if (!d.printerId) return 'Drucker fehlt';
  if (wann === 'jetzt' && besetzt) return besetzt;
  if (wann === 'fertig') { const e = Date.parse(d.ende ?? ''); if (!Number.isFinite(e)) return 'Wann war er fertig?'; if (e > now + 60_000) return 'Das Ende liegt in der Zukunft'; if (!d.ergebnis) return 'Ergebnis wählen'; }
  return '';
}
export function teileGrund(teile: readonly Teilzeile[], spools: readonly Pick<Spool, 'id' | 'emptiedAt'>[], /** a booking may name a spool that was put away since */ gebucht = false): string {
  if (teile.some((x) => !x.ohne && (!x.spoolId || (!gebucht && spools.find((s) => s.id === x.spoolId)?.emptiedAt)))) return 'Rolle wählen';
  if (teile.some((x) => x.grams === undefined || !Number.isFinite(x.grams) || x.grams < 0)) return 'Gramm fehlen';
  return '';
}

// ---- a moment in a field of the browser (datetime-local speaks the time of the wall, without a zone) ----
const zwei = (n: number) => String(n).padStart(2, '0');
export function feldzeit(at: string | number | undefined): string { const d = new Date(at ?? NaN); return Number.isFinite(d.getTime()) ? `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}T${zwei(d.getHours())}:${zwei(d.getMinutes())}` : ''; }
/** The moment such a text means, as ISO; undefined for an empty or half-typed one. `war`: the moment the field was filled with: untouched it keeps its seconds. */
export function vonFeldzeit(text: string, war?: string): string | undefined { if (war && feldzeit(war) === text) return war; const t = /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(text) ? new Date(text).getTime() : NaN; return Number.isFinite(t) ? new Date(t).toISOString() : undefined; }

/** The colours of a print as one picture: a disc in one colour, or in equal pieces of several. */
export function farbbild(farben: readonly (string | undefined)[]): string | undefined {
  const l = [...new Set(farben.filter((x): x is string => !!x))]; if (l.length < 2) return l[0];
  return `conic-gradient(${l.map((c, i) => `${c} ${((i / l.length) * 100).toFixed(1)}% ${(((i + 1) / l.length) * 100).toFixed(1)}%`).join(', ')})`;
}
