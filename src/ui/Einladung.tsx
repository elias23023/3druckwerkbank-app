import { useSyncExternalStore } from 'react';
import { useStore } from '../store';
import { isDemo, switchWorkspace } from '../lib/workspace';

/**
 * The link from an invitation mail (`#/einladung/<token>`). Nothing is accepted by itself any more: the sheet first says which
 * workshop it is and who invites, and which account is signed in. Until now the link was used at once by whoever was signed in;
 * with the wrong account the browser forgot it without a word, and the invited person had to find the mail again.
 * The token waits in the tab (it survives the reload into „Meine Werkstatt“ and a sign-in) until it is accepted or put aside.
 * No import of the live sync up here: this file is part of the first one (the chip of the head asks whether a link waits).
 */
const KEY = '3druckwerkbank:einladung-offen';
let token: string | null = (() => { try { return sessionStorage.getItem(KEY); } catch { return null; } })();
const lauscher = new Set<() => void>();
function setze(t: string | null) {
  token = t;
  try { if (t === null) sessionStorage.removeItem(KEY); else sessionStorage.setItem(KEY, t); } catch { /* no storage: the link then lives as long as the page */ }
  lauscher.forEach((l) => l());
}
/** The link is answered, or put aside. */
export const einladungAblegen = () => setze(null);
/** The token of a link that still waits for an answer, `null` when there is none. */
export const einladungOffen = () => token;
export function useEinladung(): string | null { return useSyncExternalStore((l) => { lauscher.add(l); return () => { lauscher.delete(l); }; }, () => token); }
/** A link was opened. Shared workshops live in „Meine Werkstatt“ only: from the example workshop the page loads anew there, and the chip of the head opens the sheet. */
export function einladungZeigen(t: string) {
  setze(t);
  if (isDemo) { switchWorkspace('echt'); return; }
  useStore.getState().openSheet({ kind: 'werkstatt' });
}
