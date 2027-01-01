import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth, useSyncState, askHealth, workshopAway } from '../lib/cloud';
import { isDemo } from '../lib/workspace';
import { zeichen, type Zeichen, type ZeichenArt } from '../lib/verbindung';

/**
 * The one small sign at the account button (top bar and head of the phone): is everything saved, is it being saved, is there
 * no connection (changes wait here), or does something need the user (two stands, a refused entry, a session that ended).
 * Signed out and "no account service here" show no sign. Which sign and which sentence: `zeichen` in src/lib/verbindung.ts.
 * Nothing moves; the shape tells the state, the colour only supports it (sizes and colours: src/styles/runde/zugang.css).
 */

type LiveInfo = { refused: number; waiting: number };
const KEINE: LiveInfo = { refused: 0, waiting: 0 };
// The live sync (src/lib/live.ts) is a late file and must stay one: the head is in the first file. Once somebody is signed in,
// cloud.ts fetches it anyway; this part then listens to it. If the file cannot be fetched the sign does without its numbers.
// `rejected` and `waiting` are read carefully: an older live.ts has neither.
const Horcher = lazy(() => import('../lib/live').then(({ useLive }) => ({
  default: function Horcher({ melde }: { melde: (i: LiveInfo) => void }) {
    const l = useLive() as unknown as { rejected?: unknown; waiting?: unknown; online?: unknown };
    const refused = Array.isArray(l.rejected) ? l.rejected.length : 0; const waiting = typeof l.waiting === 'number' ? l.waiting : 0;
    useEffect(() => { melde({ refused, waiting }); }, [refused, waiting, melde]);
    // The live channel broke: ask the server whether it is there at all. Otherwise "no connection" would show only after the
    // next change failed to save.
    const online = l.online === true; const was = useRef(online);
    useEffect(() => { if (was.current && !online) void askHealth(); was.current = online; }, [online]);
    return null;
  },
})).catch(() => ({ default: function Ohne() { return null; } })));

/** The state of account and connection as one sign and one sentence. `horcher` must be rendered somewhere (it shows nothing). */
export function useKontoZeichen(): { z: Zeichen; horcher: ReactNode } {
  const auth = useAuth(); const sync = useSyncState();
  const [info, setInfo] = useState(KEINE);
  const mit = !!auth.user && !isDemo;
  useEffect(() => { if (!mit) setInfo(KEINE); }, [mit]);
  const z = zeichen({ ready: auth.ready, reach: auth.reach, user: !!auth.user, known: !!auth.last, leer: workshopAway(), demo: isDemo, status: sync.status, error: sync.error, refused: mit ? info.refused : 0, waiting: mit ? info.waiting : 0 });
  return { z, horcher: mit ? <Suspense fallback={null}><Horcher melde={setInfo} /></Suspense> : null };
}

// 12 x 12, drawn with the colour of the sign's paper: a tick, three dots, two bars (it waits), an exclamation mark
const BILD: Record<Exclude<ZeichenArt, 'kein'>, ReactNode> = {
  gespeichert: <path d="M2.7 6.4 5 8.6 9.3 3.7" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />,
  speichert: <><circle cx="2.6" cy="6" r="1.15" fill="currentColor" /><circle cx="6" cy="6" r="1.15" fill="currentColor" /><circle cx="9.4" cy="6" r="1.15" fill="currentColor" /></>,
  getrennt: <path d="M4.1 3.2v5.6M7.9 3.2v5.6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />,
  braucht: <><path d="M6 2.6v4.3" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /><circle cx="6" cy="9.4" r="1.15" fill="currentColor" /></>,
};
/** The sign itself. Hidden from screen readers: the sentence is given with `aria-describedby` (the button) or stands beside it (the sheet). */
export function KontoZeichenBild({ art, ruhig = false }: { art: ZeichenArt; /** inside the account sheet: it stands in a line of text, not on a corner */ ruhig?: boolean }) {
  if (art === 'kein') return null;
  return <span className={`konto-zeichen konto-zeichen--${art}${ruhig ? ' konto-zeichen--zeile' : ''}`} aria-hidden="true"><svg viewBox="0 0 12 12" width="12" height="12">{BILD[art]}</svg></span>;
}
/**
 * For screen readers: the sentence of the state as the description of the account button (`id` goes into its
 * `aria-describedby`), and an announcement when the connection is lost or something needs the user. "Saved" and "saving"
 * change with every entry and are not announced.
 */
export function KontoAnsage({ z, id }: { z: Zeichen; id: string }) {
  return <><span id={id} hidden>{z.satz}</span><span className="konto-ansage" role="status">{z.laut ? z.satz : ''}</span></>;
}
