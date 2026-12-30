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
const klein = (s: string) => s.trim().toLowerCase();
/** Is this spool on the list already? By its id, or by its name at the beginning of what was written ("ABS Grau 1 kg", "ABS Grau nachkaufen"; not "ABS Graublau"). */
export function eintragFuer<I extends Pick<ShoppingItem, 'done' | 'title' | 'spoolId'>>(rolle: { id: string; label: string }, liste: readonly I[], zaehlt: (x: I) => boolean = (x) => !x.done): I | undefined {
  const name = klein(rolle.label); const offen = liste.filter(zaehlt);
  return offen.find((x) => x.spoolId === rolle.id) ?? (name ? offen.find((x) => !x.spoolId && klein(x.title).startsWith(name) && !/^(?:[\p{L}\p{N}]|\s*#)/u.test(klein(x.title).slice(name.length))) : undefined);
}

/** One spool that runs out: `fehlt` grams for the projects named, or only little left (`gramm`: what is free). */
export interface Bedarf<R> { rolle: R; art: 'fehlt' | 'wenig'; gramm: number; projekte: string[]; projectId?: string }
/**
 * What there is to buy, each spool once: first what a project is short of (several projects on one spool: one row, the sum), then
 * what is nearly used up. A spool on the list stays out of `vorschlaege`; its reason goes to the entry (`gruende`, by entry id), so
 * nothing is said twice in one field. What was ticked in the last weeks is on its way: it is not suggested again either.
 */
export function einkaufsbedarf<R extends { id: string; label: string }, I extends Pick<ShoppingItem, 'id' | 'done' | 'doneAt' | 'title' | 'spoolId'>>(
  fehlt: readonly { sp: R; missing: number; p: { id: string; name: string } }[], wenig: readonly { rolle: R; frei: number }[], liste: readonly I[], now: number,
): { vorschlaege: Bedarf<R>[]; gruende: Map<string, Bedarf<R>> } {
  const alle = new Map<string, Bedarf<R>>();
  for (const f of fehlt) { const b = alle.get(f.sp.id); if (b) { b.gramm += f.missing; if (!b.projekte.includes(f.p.name)) b.projekte.push(f.p.name); } else alle.set(f.sp.id, { rolle: f.sp, art: 'fehlt', gramm: f.missing, projekte: [f.p.name], projectId: f.p.id }); }
  for (const w of wenig) if (!alle.has(w.rolle.id)) alle.set(w.rolle.id, { rolle: w.rolle, art: 'wenig', gramm: w.frei, projekte: [] });
  const vorschlaege: Bedarf<R>[] = [], gruende = new Map<string, Bedarf<R>>();
  for (const b of alle.values()) { const e = eintragFuer(b.rolle, liste); if (e) { if (!gruende.has(e.id)) gruende.set(e.id, b); } else if (!eintragFuer(b.rolle, liste, (x) => x.done && !!x.doneAt && now - Date.parse(x.doneAt) < UNTERWEGS)) vorschlaege.push(b); }
  return { vorschlaege, gruende };
}
