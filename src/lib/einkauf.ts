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
