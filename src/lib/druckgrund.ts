/**
 * Why a print failed or needed rework (PrintJob.reasons, since 31.12.2026): the marks of the result sheet, their words, and what
 * they add up to. Pure, types only: scripts/druckteile-test.mjs. The free words to a reason stand in `PrintJob.notes`.
 */
import type { PrintJob, PrintReason, Spool } from '../types';
import { teileVon } from './druckteile.ts';

/** The marks in the order the sheet shows them. A new one goes in here and into `PrintReason` (src/types.ts); one nobody knows is dropped when it is read. */
export const GRUENDE: readonly { grund: PrintReason; wort: string }[] = [
  { grund: 'haftung', wort: 'Haftung' }, { grund: 'ecken', wort: 'Ecken hoch' }, { grund: 'faeden', wort: 'Fäden' },
  { grund: 'duese', wort: 'Düse zu' }, { grund: 'leer', wort: 'Filament leer' }, { grund: 'anderes', wort: 'anderes' },
];
/** The note to a reason is a remark, not a diary. */
export const NOTIZ_HOECHSTENS = 300;
type Mit = Partial<Pick<PrintJob, 'reasons' | 'notes'>>;

/** Foreign data: the known marks, each once, in their order; none: undefined. */
export function gruendeLesen(v: unknown): PrintReason[] | undefined { const l = Array.isArray(v) ? GRUENDE.filter((g) => v.includes(g.grund)).map((g) => g.grund) : []; return l.length ? l : undefined; }
/** A print taken over from the cloud carries the number of its job in its notes: it says that the job is here already (src/ui/BambuLive.tsx) and must outlive every note, and nobody wants to read it. */
const AUFTRAG = /^Bambu-Auftrag \S+$/;
const zeilen = (pr: Mit) => (typeof pr.notes === 'string' ? pr.notes.split('\n') : []);
/** The note of a print as a person wrote it. */
export const notizVon = (pr: Mit): string => zeilen(pr).filter((z) => !AUFTRAG.test(z.trim())).join('\n').trim();
/** `notes` with another note in it (undefined: nothing is left to keep). */
export const mitNotiz = (pr: Mit, notiz: string): string | undefined => [...zeilen(pr).filter((z) => AUFTRAG.test(z.trim())), notiz.trim().slice(0, NOTIZ_HOECHSTENS)].filter(Boolean).join('\n') || undefined;
/** The numbers a print has in the cloud: more than one where cloud and printer count differently. Whole lines are compared: 77 is not 771. */
export const auftraegeVon = (pr: Mit): string[] => zeilen(pr).map((z) => z.trim()).filter((z) => AUFTRAG.test(z)).map((z) => z.slice(14));
/** `notes` with these numbers in front, each once; the note of a person stays as it is. */
export const mitAuftraegen = (pr: Mit, nummern: readonly string[]): string | undefined => [...new Set([...auftraegeVon(pr), ...nummern.filter((n) => /^\S{1,60}$/.test(n))])].map((n) => `Bambu-Auftrag ${n}`).concat(notizVon(pr) || []).join('\n') || undefined;
/** "Haftung, Düse zu"; '' without a mark. */
export const grundWorte = (pr: Mit): string => GRUENDE.filter((g) => Array.isArray(pr.reasons) && pr.reasons.includes(g.grund)).map((g) => g.wort).join(', ');
/** What went wrong in one line, for the old print and at "Nochmal drucken": "Haftung, Düse zu. Bett war kalt"; '' when nothing was said. */
export const grundSatz = (pr: Mit): string => { const w = grundWorte(pr), n = notizVon(pr); return [w === 'anderes' && n ? '' : w, n].filter(Boolean).join('. '); };

/** One material and what went wrong with it. */
export interface Lehre { material: string; /** failed prints and prints with rework */ drucke: number; /** of them with a reason named */ mitGrund: number; /** all booked prints of the material, to say "3 von 20" */ von: number; gruende: { grund: PrintReason; wort: string; n: number }[] }
/**
 * What the reasons add up to, per material, the material with the most trouble first and in it the most frequent reason first.
 * A print from several spools counts once for each MATERIAL in it, not once per spool. A material nobody knows (no spool, or a
 * print from before the deleted spools were kept) is left out: a lesson about "something" teaches nothing.
 */
export function lehren(prints: readonly PrintJob[], spools: readonly Pick<Spool, 'id' | 'material'>[]): Lehre[] {
  const art = new Map(spools.map((s) => [s.id, s.material])), out = new Map<string, Lehre & { m: Map<PrintReason, number> }>();
  for (const pr of prints) {
    if (pr.ignored || !(pr.result || pr.status === 'fehlgeschlagen' || (pr.status === 'abgebrochen' && pr.startedAt))) continue;
    const schlecht = pr.result !== 'erfolg', gruende = schlecht ? gruendeLesen(pr.reasons) ?? [] : [];
    for (const material of new Set(teileVon(pr).map((x) => (x.spoolId ? art.get(x.spoolId) : undefined) ?? x.material))) {
      if (!material) continue; let l = out.get(material); if (!l) out.set(material, (l = { material, drucke: 0, mitGrund: 0, von: 0, gruende: [], m: new Map() }));
      l.von += 1; if (!schlecht || (pr.status === 'abgebrochen' && !gruende.length)) continue;   // (cancelled without a reason: a change of mind is no failure)
      l.drucke += 1; if (gruende.length) l.mitGrund += 1; for (const g of gruende) l.m.set(g, (l.m.get(g) ?? 0) + 1);
    }
  }
  return [...out.values()].filter((l) => l.drucke > 0).sort((a, b) => b.drucke - a.drucke || a.material.localeCompare(b.material))
    .map(({ m, ...l }) => ({ ...l, gruende: GRUENDE.filter((g) => m.has(g.grund)).map((g) => ({ ...g, n: m.get(g.grund) as number })).sort((a, b) => b.n - a.n) }));
}
