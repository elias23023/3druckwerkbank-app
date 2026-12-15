import { useStore } from '../store';

/**
 * An open sheet is an entry in the browser's history: the back button (on the phone the back gesture) closes the sheet instead of
 * leaving the page or changing the world behind it.
 *
 * - A sheet opens: one entry is pushed, with the same address and a mark in its state. Changing from one sheet to another keeps
 *   that one entry.
 * - Back: the browser leaves the entry, `popstate` arrives without the mark while a sheet is still open, the sheet closes. A sheet
 *   with unsaved typed input asks first (src/ui/Sheet.tsx); then its entry is pushed again.
 * - The sheet closes by itself (saved, cancelled, Escape): the entry is taken back out with `history.back()`, a moment later,
 *   because code often closes a sheet and at once opens the next one or navigates.
 * - A sheet that navigates when it closes: `navigate()` (src/router.ts) replaces a sheet entry instead of pushing behind it, so
 *   the history reads "world before, world after" as it always did.
 * - A sheet entry without a sheet (the forward button after closing, a reload): stepped over, or made a plain entry at the start.
 * The address never changes here: hash routing and deep links stay as they are.
 */
const MARK = 'wbBogen';
export const onSheetEntry = (): boolean => { try { const st: unknown = history.state; return !!st && typeof st === 'object' && (st as Record<string, unknown>)[MARK] === 1; } catch { return false; } };

// how the open sheet wants to be left: it closes and answers true, or it asks about typed input, stays and answers false
let leave: (() => boolean) | null = null;
/** Search actions can replace a form, too. Use the same guard as the back button. */
export const leaveSheetForCommand = () => !useStore.getState().ui.sheet || !!leave?.();
export const setSheetLeave = (fn: () => boolean) => { leave = fn; };
export const clearSheetLeave = (fn: () => boolean) => { if (leave === fn) leave = null; };

let started = false;
export function startSheetHistory() {
  if (started) return; started = true;
  const push = () => { try { history.pushState({ [MARK]: 1 }, ''); } catch { /* no history (sandboxed frame): the sheets work as before */ } };
  // our own steps back raise popstate as well: those are not the user's (counted, and only for a moment)
  let own = 0, ownAt = 0;
  const back = () => { own += 1; ownAt = Date.now(); history.back(); };
  // the page was reloaded on a sheet entry (change of the workspace, sign-in): the entry is there, the sheet is not
  if (onSheetEntry() && !useStore.getState().ui.sheet) { try { history.replaceState(null, ''); } catch { /* see above */ } }
  const ensure = () => { if (useStore.getState().ui.sheet && !onSheetEntry()) push(); };
  let open = !!useStore.getState().ui.sheet; ensure();
  useStore.subscribe((s) => {
    const now = !!s.ui.sheet; if (now === open) return; open = now;
    if (now) { ensure(); return; }
    window.setTimeout(() => { if (!useStore.getState().ui.sheet && onSheetEntry()) back(); }, 0);
  });
  window.addEventListener('popstate', () => {
    if (own > 0 && Date.now() - ownAt < 2000) { own -= 1; return; }
    own = 0;
    const sheet = !!useStore.getState().ui.sheet;
    if (sheet && !onSheetEntry()) { const gone = leave ? leave() : (useStore.getState().closeSheet(), true); if (!gone) push(); }
    else if (!sheet && onSheetEntry()) back();
  });
  // the address changed while a sheet stays open (search, a link): the sheet gets its entry again
  window.addEventListener('hashchange', ensure);
}
