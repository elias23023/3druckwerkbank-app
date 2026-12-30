/**
 * The way back on the phone: the chips "← Projekte" and "← Mehr" go BACK when the page they name is the entry before this one,
 * instead of pushing it as a new entry (the browser's back button then led into the page that was just left). Otherwise
 * (a deep link, the Material island on Start) the page they name REPLACES this entry: the browser's back button still
 * leads to where the person came from.
 *
 * How: every entry of the history that a change of the address made carries the address it came from in its state
 * (`wbVor`), written once when the entry is new; an entry that already carries it was reached with back or forward.
 * The state of an entry keeps what else is in it (the mark of an open sheet, src/lib/verlauf.ts). Nothing is kept in
 * memory, so a reload changes nothing. Where the history cannot be written (sandboxed frame) the chips navigate as before.
 *
 * The same listener tells the phone shell whether the page was reached with back or forward (`kamZurueck`): only then a
 * page gets its scroll position back (`merkeRollstand`, `rollstand`).
 */
const VOR = 'wbVor';
const hashOf = (url: string): string => { const i = url.indexOf('#'); return i < 0 ? '' : url.slice(i); };
const mark = (): string | undefined => { try { const st: unknown = history.state; const v = st && typeof st === 'object' ? (st as Record<string, unknown>)[VOR] : undefined; return typeof v === 'string' ? v : undefined; } catch { return undefined; } };

/** Is this the entry of an open sheet? (the mark of src/lib/verlauf.ts, read here without the store) */
const bogen = (): boolean => { try { const st: unknown = history.state; return !!st && typeof st === 'object' && (st as Record<string, unknown>).wbBogen === 1; } catch { return false; } };

/** 'zurueck': one step back in the history reaches `ziel`; 'ersetzen': the page replaces this entry. */
export const rueckweg = (vor: string | undefined, ziel: string): 'zurueck' | 'ersetzen' => (vor !== undefined && vor === ziel ? 'zurueck' : 'ersetzen');

let started = false;
let traversal = false;                      // the last change of the address was a step back or forward
let offen: { hash: string; vor: string } | null = null;   // a sheet opened together with the page took the page's mark: the page gets it when the sheet goes
let erbe: string | null = null;             // set while our own replace is on its way: the entry inherits where it came from
const stand = new Map<string, number>();    // scroll position per address (this visit of the app)

export function startZurueck() {
  if (started || typeof window === 'undefined') return; started = true;
  const write = (vor: string) => { try { history.replaceState({ ...(history.state && typeof history.state === 'object' ? history.state as object : {}), [VOR]: vor }, ''); } catch { /* no history */ } };
  if (mark() === undefined) write('');   // the entry the app started on came from nowhere
  window.addEventListener('hashchange', (e) => {
    const known = mark();
    traversal = known !== undefined;
    if (known !== undefined) { erbe = null; offen = null; return; }
    const vor = erbe !== null ? erbe : hashOf(e.oldURL);
    erbe = null;
    write(vor);
    offen = bogen() ? { hash: location.hash, vor } : null;
  });
  window.addEventListener('popstate', () => { if (!offen) return; if (location.hash === offen.hash && !bogen() && mark() === undefined) write(offen.vor); if (location.hash !== offen.hash || !bogen()) offen = null; });
}

/** The chip: back to `ziel` (an address as routeHash writes it). */
export function zurueckZu(ziel: string) {
  if (location.hash === ziel) return;
  if (rueckweg(mark(), ziel) === 'zurueck') { history.back(); return; }
  erbe = mark() ?? '';   // ('': this entry came from nowhere, the one that replaces it too)
  try { location.replace(ziel); } catch { erbe = null; location.hash = ziel; }
}

/** Was the page that shows now reached with back or forward? */
export const kamZurueck = (): boolean => traversal;
export const merkeRollstand = (hash: string, top: number) => { stand.set(hash, top); };
export const rollstand = (hash: string): number => stand.get(hash) ?? 0;
