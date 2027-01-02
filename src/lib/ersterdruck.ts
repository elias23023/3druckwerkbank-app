/**
 * "Druck planen" in a workshop that has no spool to choose yet (pure: no store, no React; scripts/ersterdruck-test.mjs). The row
 * said "Rolle wählen", its tiles offered nothing but "ohne Rolle", and no word told that no spool is there. The form now says
 * so and offers the one way on. Nothing is set by itself: "not chosen" is never "without a spool" (src/lib/druckform.ts).
 */
import type { Teilzeile } from './druckform.ts';

type Rolle = { id: string; emptiedAt?: string };
/** A row that still waits for a choice (the same rows `teileGrund` answers "Rolle wählen" for). */
const offen = (x: Teilzeile, spools: readonly Rolle[]) => !x.ohne && (!x.spoolId || spools.some((s) => s.id === x.spoolId && !!s.emptiedAt));

/** Why a row waits for a spool that cannot be chosen; undefined while a spool can be chosen, or no row waits for one. */
export function keineRolleSatz(teile: readonly Teilzeile[], spools: readonly Rolle[]): string | undefined {
  if (spools.some((s) => !s.emptiedAt) || !teile.some((x) => offen(x, spools))) return undefined;
  return !spools.length ? 'Noch keine Rolle angelegt.' : spools.length === 1 ? 'Deine Rolle ist aufgebraucht.' : 'Alle Rollen sind aufgebraucht.';
}
/** The answer of "Ohne Rolle planen": every row that waits is said to be without a spool. Its grams and the other rows stay. */
export function ohneRolle(teile: readonly Teilzeile[], spools: readonly Rolle[]): Teilzeile[] {
  return teile.map((x) => (offen(x, spools) ? { ...x, spoolId: undefined, ohne: true, grund: undefined } : x));
}
