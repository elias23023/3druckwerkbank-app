import type { ShoppingItem } from '../types';

/**
 * The order of the shopping list, for both shells: what is still to buy, as it was written down; what is bought, the
 * newest first, waits behind the fold "Erledigt (n)" (src/ui/Einkaufszeilen.tsx). Pure: scripts/einkauf-test.mjs.
 */
export function einkaufsreihen<T extends Pick<ShoppingItem, 'done'>>(liste: readonly T[]): { offen: T[]; erledigt: T[] } {
  return { offen: liste.filter((x) => !x.done), erledigt: liste.filter((x) => x.done).reverse() };
}
/** The row the keyboard goes to when this one is ticked and leaves the open ones: the next, else the one before; undefined after the last. */
export function nachbar<T extends Pick<ShoppingItem, 'id' | 'done'>>(liste: readonly T[], id: string): T | undefined {
  const { offen } = einkaufsreihen(liste), i = offen.findIndex((x) => x.id === id);
  return i < 0 ? undefined : offen[i + 1] ?? offen[i - 1];
}

const UNTERWEGS = 21 * 86400_000;
/** How many spools an entry stands for: "2", "2 Rollen", "2x"; anything else ("1 kg") is one. */
export const stueck = (qty: string | undefined): number => { const m = /^\s*(\d{1,2})\s*(?:x|×|stk\.?|stück|rollen?)?\s*$/i.exec(qty ?? ''); return m ? Math.max(1, Number(m[1])) : 1; };
/** How many spools like this one cover what is missing. */
export const rollenFuer = (gramm: number, rolle: { initialGrams?: number }): number => Math.max(1, Math.ceil(gramm / (rolle.initialGrams || 1000)));
const klein = (s: string) => s.trim().toLowerCase();
/** Is this spool on the list already? By its id, or by its name at the beginning of what was written ("ABS Grau 1 kg", "ABS Grau nachkaufen"; not "ABS Graublau"). */
export function eintragFuer<I extends Pick<ShoppingItem, 'done' | 'title' | 'spoolId'>>(rolle: { id: string; label: string }, liste: readonly I[], zaehlt: (x: I) => boolean = (x) => !x.done): I | undefined {
  const name = klein(rolle.label); const offen = liste.filter(zaehlt);
  return offen.find((x) => x.spoolId === rolle.id) ?? (name ? offen.find((x) => !x.spoolId && klein(x.title).startsWith(name) && !/^(?:[\p{L}\p{N}]|\s*#)/u.test(klein(x.title).slice(name.length))) : undefined);
}

/** One spool that runs out: `fehlt` grams for the projects named, or only little left (`gramm`: what is free). */
export interface Bedarf<R> { rolle: R; art: 'fehlt' | 'wenig'; gramm: number; projekte: string[]; projectId?: string }
/** Why a spool is asked for, as the row says it: "1 g fehlt für Clip", "50 g fehlen für Clip und 1 weiteres", "fast leer, noch 40 g".
 *  The formatter is handed in (src/lib/format.ts); one gram and one more project are named in the singular. */
export function bedarfGrund(b: Pick<Bedarf<unknown>, 'art' | 'gramm' | 'projekte'>, grams: (n: number) => string): string {
  if (b.art !== 'fehlt') return `fast leer, noch ${grams(b.gramm)}`;
  const g = grams(b.gramm), mehr = b.projekte.length - 1;
  return `${g} ${g === grams(1) ? 'fehlt' : 'fehlen'}${b.projekte[0] ? ` für ${b.projekte[0]}` : ''}${mehr > 0 ? ` und ${mehr === 1 ? '1 weiteres' : `${mehr} weitere`}` : ''}`;
}
/**
 * What there is to buy, each spool once: first what a project is short of (several projects on one spool: one row, the sum), then
 * what is nearly used up. A spool on the list stays out of `vorschlaege`; its reason goes to the entry (`gruende`, by entry id), so
 * nothing is said twice in one field. What was ticked in the last weeks is on its way: it is not suggested again either, unless
 * the projects lack more than was bought. `unterwegs`: what a project still lacks although it was bought (the new spool is not on
 * the shelf yet), so the field does not call everything done while the project says it is blocked. `regal`: a spool of the same
 * material and colour that holds enough has arrived, then nothing is said.
 */
export function einkaufsbedarf<R extends { id: string; label: string; initialGrams?: number; material?: string; colorHex?: string }, I extends Pick<ShoppingItem, 'id' | 'done' | 'doneAt' | 'title' | 'spoolId'> & Partial<Pick<ShoppingItem, 'qty'>>>(
  fehlt: readonly { sp: R; missing: number; p: { id: string; name: string } }[], wenig: readonly { rolle: R; frei: number }[], liste: readonly I[], now: number, regal: readonly { rolle: R; frei: number }[] = [],
): { vorschlaege: Bedarf<R>[]; gruende: Map<string, Bedarf<R>>; unterwegs: Bedarf<R>[] } {
  const alle = new Map<string, Bedarf<R>>();
  for (const f of fehlt) { const b = alle.get(f.sp.id); if (b) { b.gramm += f.missing; if (!b.projekte.includes(f.p.name)) b.projekte.push(f.p.name); } else alle.set(f.sp.id, { rolle: f.sp, art: 'fehlt', gramm: f.missing, projekte: [f.p.name], projectId: f.p.id }); }
  for (const w of wenig) if (!alle.has(w.rolle.id)) alle.set(w.rolle.id, { rolle: w.rolle, art: 'wenig', gramm: w.frei, projekte: [] });
  const vorschlaege: Bedarf<R>[] = [], unterwegs: Bedarf<R>[] = [], gruende = new Map<string, Bedarf<R>>();
  const farbe = (r: R) => (r.colorHex ?? '').trim().toLowerCase();
  for (const b of alle.values()) {
    const e = eintragFuer(b.rolle, liste); if (e) { if (!gruende.has(e.id)) gruende.set(e.id, b); continue; }
    const gekauft = liste.reduce((n, x) => n + (x.done && !!x.doneAt && now - Date.parse(x.doneAt) < UNTERWEGS && eintragFuer(b.rolle, [x], () => true) ? stueck(x.qty) : 0), 0);
    if (!gekauft || (b.art === 'fehlt' && rollenFuer(b.gramm, b.rolle) > gekauft)) vorschlaege.push(b);
    else if (b.art === 'fehlt' && !regal.some((r) => r.rolle.id !== b.rolle.id && !!r.rolle.material && r.rolle.material === b.rolle.material && farbe(r.rolle) === farbe(b.rolle) && r.frei >= b.gramm)) unterwegs.push(b);
  }
  return { vorschlaege, gruende, unterwegs };
}
