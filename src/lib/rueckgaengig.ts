/**
 * "Rückgängig" as a small stack of steps (src/store.ts `undoable`, `undo`). Pure: no store, no React, so it can be tested without a
 * browser (scripts/rueckgaengig-test.mjs).
 *
 * A step remembers, per list of the workshop it touched, the list before and the list after (immutable lists, so only references).
 * Taking it back restores exactly what the step itself changed:
 *  - Nothing else touched the list since: the list from before comes back as it was (order included).
 *  - Something else did (a later step that is still in force, an own edit, another member over the live channel): only the
 *    entries of this step go back, each one only if it is still as the step left it. The other entries stay as they are now.
 *  - One of its entries was changed since: the step cannot be taken back (all or nothing per step). It would throw that change
 *    away, and the live sync would send the old entry to everybody as an own change.
 * So the order does not matter: step 1 may go back while step 2 stays, as long as they do not share an entry.
 */
export interface Teil { key: string; before: unknown; after: unknown }
export interface Schritt { label: string; teile: Teil[]; drafts?: [Record<string, unknown>, Record<string, unknown>] }

/** How many steps are kept. The oldest one falls out. */
export const SCHRITTE_MAX = 8;

type Eintrag = { id: string };
const istListe = (v: unknown): v is Eintrag[] => Array.isArray(v) && v.every((x) => !!x && typeof x === 'object' && typeof (x as Eintrag).id === 'string');
const istObjekt = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** The same entry: the same object, or the same content (the live sync and `normalizeState` build equal entries anew). */
const gleich = (a: unknown, b: unknown): boolean => { if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === (b as unknown[]).length && a.every((x, i) => gleich(x, (b as unknown[])[i]));
  const A = a as Record<string, unknown>, B = b as Record<string, unknown>;   // (the order of the fields does not count, a field without a value is no field)
  return [...new Set([...Object.keys(A), ...Object.keys(B)])].every((k) => gleich(A[k], B[k]));
};

/** What a step changed: the keys whose value is another one afterwards. Empty: the action did nothing (it was refused). */
export function unterschied(keys: readonly string[], before: Record<string, unknown>, after: Record<string, unknown>): Teil[] {
  const out: Teil[] = [];
  for (const key of keys) if (before[key] !== after[key]) out.push({ key, before: before[key], after: after[key] });
  return out;
}

/** A list with ids: only the step's own entries go back. `null`: one of them is not as the step left it. */
function listeZurueck(before: Eintrag[], after: Eintrag[], cur: Eintrag[]): Eintrag[] | null {
  const B = new Map(before.map((x) => [x.id, x])), A = new Map(after.map((x) => [x.id, x])), C = new Map(cur.map((x) => [x.id, x]));
  let out = cur.slice(); let own = 0; // own: entries this step added, changed or removed
  for (const [id, a] of A) {
    const b = B.get(id); if (b === a) continue;            // not this step's entry
    const c = C.get(id);
    if (b === undefined) {                                  // the step added it
      own += 1;
      if (c === undefined) continue;                        // gone meanwhile: nothing left to take back
      if (!gleich(c, a)) return null;
      out = out.filter((x) => x.id !== id);
    } else {                                                // the step changed it
      if (gleich(b, a)) continue;
      own += 1;
      if (c === undefined || !gleich(c, a)) return null;
      out = out.map((x) => (x.id === id ? b : x));
    }
  }
  for (let i = 0; i < before.length; i += 1) {              // the step removed it: back to its place (behind its nearest former neighbour that is there)
    const b = before[i]; if (A.has(b.id)) continue;
    own += 1;
    if (C.has(b.id)) { if (gleich(C.get(b.id), b)) continue; return null; } // it is back already (by another hand): the same entry is fine, another one is not ours to replace
    let at = 0;
    for (let j = i - 1; j >= 0; j -= 1) { const k = out.findIndex((x) => x.id === before[j].id); if (k >= 0) { at = k + 1; break; } }
    out.splice(at, 0, b);
  }
  if (!own) {                                           // only the order changed
    const ids = (l: Eintrag[]) => l.map((x) => x.id).join('\n');
    if (ids(before) === ids(after)) return out;
    if (ids(cur) !== ids(after)) return null;
    return before.map((x) => C.get(x.id) ?? x);
  }
  return out;
}

/** An object without ids (the settings): field by field, by the same rule. */
function felderZurueck(before: Record<string, unknown>, after: Record<string, unknown>, cur: Record<string, unknown>): Record<string, unknown> | null {
  const out = { ...cur };
  for (const f of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (gleich(before[f], after[f])) continue;
    if (!gleich(cur[f], after[f])) return null;
    if (f in before) out[f] = before[f]; else delete out[f];
  }
  return out;
}

/**
 * The patch that takes the step back from the state as it is now, or `null` when something of the step was changed since.
 * Keys the step did not touch are not in the patch.
 */
export function zurueck(step: Schritt, now: Record<string, unknown>): Record<string, unknown> | null {
  const patch: Record<string, unknown> = {};
  for (const { key, before, after } of step.teile) {
    const cur = now[key];
    if (cur === after) { patch[key] = before; continue; }
    if (istListe(before) && istListe(after) && istListe(cur)) { const l = listeZurueck(before, after, cur); if (!l) return null; patch[key] = l; continue; }
    if (istObjekt(before) && istObjekt(after) && istObjekt(cur)) { const o = felderZurueck(before, after, cur); if (!o) return null; patch[key] = o; continue; }
    if (gleich(cur, after)) { patch[key] = before; continue; }
    return null;
  }
  return patch;
}

/** Puts a step on the stack; the oldest falls out beyond `SCHRITTE_MAX`. Answers the new stack. */
export const merke = (stack: readonly Schritt[], step: Schritt): Schritt[] => [...stack, step].slice(-SCHRITTE_MAX);

/** Which one it was, for the hint: with several steps "Aufgabe gelöscht" alone does not say what comes back. Long names are cut. */
export const genannt = (name: string | undefined, sonst: string): string => { const n = name?.trim(); return n ? `„${n.length > 32 ? n.slice(0, 31).trimEnd() + '…' : n}“` : sonst; };

/** The words after a step went back: what is offered next, if anything. */
export function nachSatz(done: boolean, rest: readonly Schritt[]): string {
  const next = rest[rest.length - 1]?.label;
  if (done) return next ? `Wiederhergestellt. Davor: ${next}` : 'Wiederhergestellt';
  return next ? `Inzwischen geändert: nicht mehr zurückzunehmen. Davor: ${next}` : 'Inzwischen geändert: Rückgängig ist nicht mehr möglich';
}
