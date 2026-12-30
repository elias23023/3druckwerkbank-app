import { useState, type ReactElement } from 'react';
import type { ShoppingItem } from '../types';
import { einkaufsreihen, nachbar } from '../lib/einkauf';
import { useStore } from '../store';
import { fokusNach } from './fokusNach';

/** The rows of the shopping list: the open ones, then the fold with what is bought (its rows are only built while it is open). `zeile` draws a row and gives it its key. */
export function Einkaufszeilen({ shopping, zeile, knopf }: { shopping: readonly ShoppingItem[]; zeile: (it: ShoppingItem) => ReactElement; /** the class of the fold's button */ knopf: string }) {
  const [auf, setAuf] = useState(false); const { offen, erledigt } = einkaufsreihen(shopping);
  // one list with keys: with the fold open, a ticked row moves below it instead of being built anew
  return <>{[...offen.map(zeile), ...(erledigt.length ? [<button key="einkauf-erledigt" type="button" data-einkauf-erledigt="" className={knopf} aria-expanded={auf} onClick={() => setAuf(!auf)}>Erledigt ({erledigt.length})</button>] : []), ...(auf ? erledigt.map(zeile) : [])]}</>;
}

/** Ticks an entry. Whoever does it with the keyboard goes on with the next open row, for the ticked one leaves. */
export function hakeEinkauf(id: string) {
  const { shopping, toggleShopping } = useStore.getState(), weiter = nachbar(shopping, id), war = shopping.find((x) => x.id === id)?.done;
  const taste = !!document.activeElement?.matches(':focus-visible') && !!document.activeElement.closest(`[data-gehen="${CSS.escape(id)}"]`);
  toggleShopping(id);
  if (taste && !war && useStore.getState().shopping.find((x) => x.id === id)?.done) fokusNach(weiter ? `[data-gehen="${CSS.escape(weiter.id)}"] :is(input, .check)` : '[data-einkauf-erledigt]');
}
