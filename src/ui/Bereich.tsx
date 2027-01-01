import { useEffect, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useStore } from '../store';
import { gemerkterLeser, setLeser, type Leser } from '../lib/lesen';
import { IChevR } from './Icons';
import { workspace, WORKSPACE_META, isDemo } from '../lib/workspace';
import { useAuth } from '../lib/cloud';
import { einladungOffen, useEinladung } from './Einladung';
import type { LiveState, Role, Workshop } from '../lib/live';

// ---- the open workshop, as the head knows it ----
// The live sync (src/lib/live.ts) is a late file and stays one: the head must not pull it into the first file. The chip fetches it
// once someone is signed in and keeps what it says here, for everything in the first file that names the open workshop
// (chip, the sheet behind it, the phone's menu) and for the store's reader guard.
type LiveMod = typeof import('../lib/live');
const ROLLE: Record<Role, string> = { owner: 'Eigentümer', editor: 'Bearbeiter', reader: 'Leser' };
export interface Werkstaetten { live: LiveState; mod: LiveMod }
let stand: Werkstaetten | null = null;
const lauscher = new Set<() => void>();
const melde = () => lauscher.forEach((l) => l());
const horche = (l: () => void) => { lauscher.add(l); return () => { lauscher.delete(l); }; };
/** The workshops of the signed-in account in „Meine Werkstatt“; `null` without an account, in the example workshop, or before the sync has loaded. */
export function useWerkstaetten(): Werkstaetten | null { return useSyncExternalStore(horche, () => stand); }

/** The number of the open workshop, `null` without one. For pages that must not pull the live sync into what the first picture waits for. */
export function useWerkstattNr(): number | null { return useSyncExternalStore(horche, () => stand?.live.activeId ?? null); }

/** Who owns a workshop, as far as this browser has seen it (the list of workshops does not say; the members of an opened one do).
 *  Kept in the browser, so a workshop that was opened once keeps its name in the list after a reload. */
const EIGNER = '3druckwerkbank:werkstatt-eigner';
const eigner = new Map<number, string>();
export const eignerVon = (live: LiveState) => { const o = live.members.find((m) => m.role === 'owner'); return o ? o.name || o.email : ''; };
/**
 * The workshop that is open, as the list has it. The list says the role per workshop. (`live.role` still holds the role of the
 * workshop before for a moment after a switch; going by it alone, every switch between two roles looked like a change of role.)
 * Whether someone only reads: `rolleOffen` below.
 */
export const offeneWerkstatt = (live: LiveState): Workshop | undefined => (live.on ? live.workshops.find((w) => w.id === live.activeId) : undefined);
/**
 * The role in the open workshop, for everything that tells a reader apart (the store's guard, „Nur lesen“, the sheet). The list is
 * asked for less often than the sync's own answer: `live.role` comes with every fetch of the entries and after a refused change
 * (src/lib/live.ts), the list only with a notice about the members, and such a notice can be missed (a sleeping laptop). Where the
 * two differ, the sync's answer is the newer one, once it is this workshop's: `live.members` is emptied with every switch, and
 * until they are back `live.role` may still be the role of the workshop before.
 */
export const rolleOffen = (live: LiveState): Role | null => { const w = offeneWerkstatt(live); return !w ? null : live.members.length && live.role ? live.role : w.role; };
/**
 * The name a workshop is shown under. Every account has a personal workshop called „Meine Werkstatt“: a guest in someone else's
 * would see two of that name, so the personal workshop of another person is named after its owner.
 */
export function werkstattName(w: Workshop): string {
  if (!w.personal || w.role === 'owner') return w.name;
  const von = (w as Workshop & { owner?: string | null }).owner || eigner.get(w.id);   // (a newer server may name the owner in the list)
  return von ? `Werkstatt von ${von}` : w.name === 'Meine Werkstatt' ? 'Persönliche Werkstatt einer anderen Person' : w.name;
}
/** Role and size in one short line: „Eigentümer · nur du“, „Leser · 3 Mitglieder“. */
export const werkstattZeile = (w: Workshop) => `${w.personal && w.role === 'owner' ? 'Deine eigene' : ROLLE[w.role]} · ${w.members > 1 ? `${w.members} Mitglieder` : 'nur du'}`;
/** Where one is now, for a sentence: „deine eigene Werkstatt“ or the name in quotes. */
const ortSatz = (w: Workshop) => (w.personal && w.role === 'owner' ? 'deine eigene Werkstatt' : `„${werkstattName(w)}“`);

// ---- a sentence that stays ----
// Removed, deleted, left: until now a hint of 3.2 s, then an empty workshop that looked like lost data. The sentence is kept in the
// browser until it is read (the workshop sheet shows it with „Verstanden“); it also survives a reload.
// It is kept with the account it was written for (the next account in this browser must never read it), with the workshop that
// went (`weg`: once that one is back in the list, the sentence is not true any more) and with the one that was open then (`ort`:
// „Du siehst jetzt …“ is only said while that one is open).
const HINWEIS = '3druckwerkbank:werkstatt-hinweis';
const ZULETZT = '3druckwerkbank:werkstatt-zuletzt';
const KOPIE = '3druckwerkbank:live';   // the record of the sync (META_KEY in src/lib/live.ts): whose copy this browser holds, and of which workshop
const lies = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null; } catch { return null; } };
const merke = (key: string, value: unknown) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); } catch { /* no storage: the sentence then lives as long as the page */ } };
for (const [id, name] of Object.entries(lies<Record<string, string>>(EIGNER) ?? {})) if (typeof name === 'string') eigner.set(Number(id), name);
interface Hinweis { userId: number; weg: number; ort: number; /** what happened */ was: string; /** where one is now */ wo: string }
/** What the browser kept, read with care: anything that does not say whose sentence it is counts as none. */
const hinweisAus = (x: unknown): Hinweis | null => {
  const h = x as Partial<Hinweis> | null;
  return h && typeof h === 'object' && typeof h.was === 'string' && !!h.was && typeof h.userId === 'number' ? { userId: h.userId, weg: Number(h.weg) || 0, ort: Number(h.ort) || 0, was: h.was, wo: typeof h.wo === 'string' ? h.wo : '' } : null;
};
let hinweis: Hinweis | null = hinweisAus(lies<unknown>(HINWEIS)); let hinweisSeit = 0;
const hinweisText = (userId: number): string | null => (!hinweis || hinweis.userId !== userId ? null : hinweis.wo && stand?.live.activeId === hinweis.ort ? `${hinweis.was} ${hinweis.wo}` : hinweis.was);
/** The sentence that waits for this account, `null` when there is none. */
export function useWerkstattHinweis(userId: number): string | null { return useSyncExternalStore(horche, () => hinweisText(userId)); }
export function hinweisGelesen() { if (hinweis === null) return; hinweis = null; merke(HINWEIS, null); melde(); }
function hinweisSetzen(h: Hinweis) { hinweis = h; hinweisSeit = Date.now(); merke(HINWEIS, h); melde(); }
/**
 * The sheet that shows the sentence was closed. That counts as read, unless the sentence had only just appeared: when the open
 * workshop goes, the app itself leaves the page of a project of that workshop, and that closes the sheet too. Then the sentence
 * waits on, and the sheet opens again with it.
 */
export function hinweisGeschlossen() { if (Date.now() - hinweisSeit > 1500) hinweisGelesen(); }
/** The workshop that was open last, with its name: once it is gone, the server does not tell the name any more. */
interface Zuletzt { userId: number; id: number; name: string; role: Role }
let zuletzt: Zuletzt | null = lies<Zuletzt>(ZULETZT);
/** Workshops this browser gave up itself („Verlassen“, „Werkstatt löschen“ in src/ui/Werkstatt.tsx): the sentence then says so. */
const selbst = new Map<number, 'verlassen' | 'geloescht'>();
export function sageWeg(id: number, wie: 'verlassen' | 'geloescht' | null) { if (wie) selbst.set(id, wie); else selbst.delete(id); }
/** Everything this browser kept about the workshops of an account: the sentence that stays, the workshop opened last, who owns which. */
function vergiss() { hinweis = null; zuletzt = null; eigner.clear(); selbst.clear(); merke(HINWEIS, null); merke(ZULETZT, null); merke(EIGNER, null); melde(); }

/** The part that needs the live sync. It shows nothing: it keeps `stand`, the reader guard and the sentence that stays. */
function LiveTeil({ mod, userId }: { mod: LiveMod; userId: number }) {
  const live = mod.useLive();
  const toast = useStore((s) => s.toast); const openSheet = useStore((s) => s.openSheet); const sheetOpen = useStore((s) => !!s.ui.sheet);
  const offen = offeneWerkstatt(live);
  const von = eignerVon(live);
  // (noted while drawing, so the name below is already the right one; a cache, the same answer every time)
  if (offen && von && eigner.get(offen.id) !== von) eigner.set(offen.id, von);
  useEffect(() => { if (offen && von) merke(EIGNER, Object.fromEntries(eigner)); }, [offen?.id, von]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = offen ? werkstattName(offen) : '';
  useEffect(() => { stand = live.on ? { live, mod } : null; melde(); }, [live, mod]);
  useEffect(() => () => { stand = null; melde(); }, []);
  // (The title of the tab is not written here: the app writes it, src/App.tsx, and two writers that each set the whole title
  // took turns wiping the other's half. `useOffenerName` below hands the name over.)
  // A sentence written for another account that never read it (it signed out with the sheet replaced, its session ran out): not this one's.
  useEffect(() => { if (hinweis && hinweis.userId !== userId) hinweisGelesen(); }, [userId]);
  useEffect(() => {
    if (!offen) return;   // between two workshops (the sync starts anew) nothing is known yet
    // The workshop the sentence names is among this account's again (a new invitation was accepted): the sentence is not true any more.
    const alt = hinweis; if (alt && alt.weg && live.workshops.some((w) => w.id === alt.weg)) hinweisGelesen();
    const vor = zuletzt && zuletzt.userId === userId ? zuletzt : null;
    if (vor && vor.id !== offen.id && !live.workshops.some((w) => w.id === vor.id)) {
      // The workshop that was open is not among this account's any more. Why, only the live channel knew: the sync says it in a
      // short hint (src/lib/live.ts, `onmessage`) that is read here while it is up; without it the sentence names both possible
      // reasons. Only the sync's two whole sentences count: the hint on the screen may be another one („Rolle gelöscht“ with
      // „Rückgängig“ - the sync then puts its own behind it), and a word like „gelöscht“ in it says nothing about the workshop.
      const wie = selbst.get(vor.id); selbst.delete(vor.id);
      const kurz = useStore.getState().ui.toast?.text ?? '';
      const was = wie === 'verlassen' ? `Du hast „${vor.name}“ verlassen.` : wie === 'geloescht' ? `„${vor.name}“ ist gelöscht.`
        : kurz === 'Diese Werkstatt wurde gelöscht.' ? `„${vor.name}“ wurde gelöscht.` : kurz === 'Du bist nicht mehr Mitglied dieser Werkstatt.' ? `Du bist nicht mehr Mitglied von „${vor.name}“.`
          : `„${vor.name}“ gibt es für dich nicht mehr: Die Werkstatt wurde gelöscht, oder du bist dort kein Mitglied mehr.`;
      hinweisSetzen({ userId, weg: vor.id, ort: offen.id, was, wo: `Du siehst jetzt ${ortSatz(offen)}.` });
    } else if (vor && vor.id === offen.id && vor.role && vor.role !== offen.role) toast(`Deine Rolle in „${name}“ ist jetzt ${ROLLE[offen.role]}.`);
    if (!vor || vor.id !== offen.id || vor.name !== name || vor.role !== offen.role) { zuletzt = { userId, id: offen.id, name, role: offen.role }; merke(ZULETZT, zuletzt); }
  }, [offen, live.workshops, name, userId, toast]);
  // The sentence that stays is shown in the workshop sheet. It opens by itself, but never over another sheet (typed input there would be lost).
  // While a link from an invitation waits, that sheet shows the invitation and not the sentence: opened by itself then, it came
  // back after every closing, with no way out but an answer to the invitation. The sentence waits until the link is answered.
  const wartet = useWerkstattHinweis(userId) !== null; const link = useEinladung();
  useEffect(() => { if (wartet && offen && !sheetOpen && link === null) openSheet({ kind: 'werkstatt' }); }, [wartet, !!offen, sheetOpen, link, openSheet]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
/** The shown name of the open workshop, '' without one: for the title of the tab (src/App.tsx). A string, so whoever reads it is
 *  drawn anew only when the name changes, not with every step of the sync. */
export function useOffenerName(): string { return useSyncExternalStore(horche, () => { const w = stand ? offeneWerkstatt(stand.live) : undefined; return w ? werkstattName(w) : ''; }); }

/**
 * The chip of the head (desktop and phone). Without an account, and in the example workshop, it names the area as before. Signed in
 * in „Meine Werkstatt“ it names the workshop that is open, says „Nur lesen“ to a reader and shows how many work in it.
 * `children`: the phone puts the app's name into the chip.
 */
export function WerkstattChip({ children }: { children?: ReactNode }) {
  const openSheet = useStore((s) => s.openSheet);
  const { user, last, ready } = useAuth();
  // Signed out by hand, or the account is deleted (`last` is empty only then; a session that ran out keeps it, the same person
  // comes back): what this browser kept about that account's workshops goes too. Otherwise the next account here was shown the
  // sentence of the one before, and the name or address of other owners stayed in the browser.
  useEffect(() => { if (ready && !user && !last) vergiss(); }, [ready, user, last]);
  const area = WORKSPACE_META[workspace];
  const mit = !isDemo && !!user;
  const [mod, setMod] = useState<LiveMod | null>(null);
  // (fetched here and not with React.lazy: a fetch that failed once would stay failed, and the head would go with it)
  useEffect(() => {
    if (!mit || mod) return; let on = true; let again: ReturnType<typeof setTimeout> | undefined;
    const load = () => { import('../lib/live').then((m) => { if (on) setMod(m); }, () => { if (on) again = setTimeout(load, 3000); }); };
    load(); return () => { on = false; clearTimeout(again); };
  }, [mit, mod]);
  // A link from an invitation waits for the sign-in (and for the reload into „Meine Werkstatt“): then the sheet asks again.
  useEffect(() => { if (!isDemo && einladungOffen() !== null) openSheet({ kind: 'werkstatt' }); }, [user?.id, openSheet]);
  const ws = useWerkstaetten();
  const offen = mit && ws ? offeneWerkstatt(ws.live) : undefined;
  const name = offen ? werkstattName(offen) : '';
  // Who only reads is said in ONE place (src/lib/lesen.ts): the store stops a reader's change before it shows and says why
  // (src/store.ts, reader guard), a sheet that would edit locks its writing parts (src/ui/Sheet.tsx), controls ask `useNurLesen`.
  // While the list of workshops is not there (the first moment, no connection), what this browser remembers of its copy counts.
  const rolle = ws && offen ? rolleOffen(ws.live) : null; const von = ws && offen ? eignerVon(ws.live) || eigner.get(offen.id) || '' : '';
  const konto = isDemo ? undefined : (user ?? last)?.id;
  const gemerkt = !offen && konto && zuletzt?.role === 'reader' ? gemerkterLeser(konto, lies(KOPIE), zuletzt, eigner.get(zuletzt.id)) : null;
  const liest: Leser | null = rolle === 'reader' ? { name, von } : gemerkt; const leser = liest !== null; const liestName = liest?.name; const liestVon = liest?.von;
  useLayoutEffect(() => { setLeser(liestName === undefined ? null : { name: liestName, von: liestVon ?? '' }); }, [liestName, liestVon]);
  useLayoutEffect(() => () => setLeser(null), []);   // (layout, not passive: when the shell changes, the chip that goes must be done before the new one says who reads)
  // (whether the connection stands is said by the sign at the account, src/ui/KontoZeichen.tsx: one sign for it in the head, not two)
  const sagt = offen ? `Werkstatt: ${name}${leser ? ', nur lesen' : offen.members > 1 ? `, ${offen.members} Mitglieder` : ''}. Wechseln` : gemerkt ? `Werkstatt: ${gemerkt.name}, nur lesen. Wechseln` : `Werkstatt: ${area.label}. Wechseln`;
  return (
    <>
      <button type="button" className={`ws-chip ws-chip--${workspace}${offen ? ' ws-chip--werkstatt' : ''}`}
        onClick={() => openSheet({ kind: 'bereich' })} title={offen ? `${name}${leser ? ' · nur lesen' : ''}` : gemerkt ? `${gemerkt.name} · nur lesen` : area.hint}
        aria-label={sagt} aria-haspopup="dialog">
        {children}
        <span className="workshop-area">
          <i className="dot" /><span className="ws-chip__name">{offen ? name : gemerkt ? gemerkt.name : area.short}</span>
          {leser ? <span className="ws-chip__nur">Nur lesen</span> : offen && offen.members > 1 ? <span className="ws-chip__zahl" aria-hidden>{offen.members}</span> : null}
          <IChevR width={14} height={14} aria-hidden />
        </span>
      </button>
      {mit && mod && user ? <LiveTeil mod={mod} userId={user.id} /> : null}
    </>
  );
}
