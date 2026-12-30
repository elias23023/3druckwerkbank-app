import { useId, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { firstStart, markWelcomed, switchWorkspace } from '../lib/workspace';
import { useAuth } from '../lib/cloud';
import { kontoSatz } from '../lib/erstertag';
import { ReiseStart, useReise } from './Entdeckungsreise';

// One answer for both shells (a window that is made narrower changes from the desktop to the phone shell).
let open = firstStart; const subs = new Set<() => void>();
const close = () => { open = false; markWelcomed(); subs.forEach((f) => f()); };
const eigene = () => { close(); switchWorkspace('echt'); };
// The wide scene: the six islands fill the window and the panels stand around them. In a narrower or lower window the desktop
// is a page that rolls, its panels one under the other (src/styles/global.css, block „Narrow desktop“, says the same the
// other way round).
const WEIT = '(min-width: 1600px) and (min-height: 906px)';
const useWeit = () => useSyncExternalStore((l) => { const m = matchMedia(WEIT); m.addEventListener('change', l); return () => m.removeEventListener('change', l); }, () => matchMedia(WEIT).matches && !document.documentElement.hasAttribute('data-schrift-gross'));   // (large type: the page flows on a wide screen as well, src/lib/schriftgroesse.ts)

/**
 * The first start in a fresh browser lands in the example workshop. The welcome says in one sentence what the app is, shows
 * the two ways on and has one line about the account. „Umsehen“ puts it away for good, „Meine Werkstatt einrichten“ changes
 * to the own, empty workshop (where the card „Erste Schritte“ takes over); the tour answers nothing, the welcome is back
 * when it ends. The choice is kept under `3druckwerkbank:willkommen` (src/lib/workspace.ts).
 * Desktop, the wide scene: a window over the scene, in the middle. It lies over the Heute island, but only until the choice
 * is made: the sky beside the card of the day is 250 px wide, too narrow for more than a slip of paper (the welcome was one
 * until 29.12.).
 * Phone, and the desktop in a narrow window (a page that rolls): a card in the flow of the page, it covers nothing.
 * Rules: src/styles/runde/erstertag.css (sizes) on top of the block „Erster Start“ in src/styles/global.css.
 */
export function Erststart({ variant }: { variant: 'desktop' | 'mobil' }) {
  const on = useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => open);
  const reise = useReise(); const weit = useWeit();
  if (!on || reise !== null) return null;
  return variant === 'desktop' && weit ? <Fenster /> : <Karte variant={variant} />;
}

function Karte({ variant }: { variant: 'desktop' | 'mobil' }) {
  const id = useId();
  return <section className={`glass ${variant === 'mobil' ? 'm-card' : 'panel'} erststart willkommen`} aria-labelledby={`${id}t`}><Inhalt id={id} /></section>;
}

/** The welcome over the wide scene: a modal <dialog>. The browser makes the page behind it inert (Tab goes through the window's
 *  buttons, then to the browser's own controls and back) and lifts it over everything (top layer), wherever it stands in
 *  the document. */
function Fenster() {
  const ref = useRef<HTMLDialogElement>(null); const id = useId();
  // before the first picture: a <dialog> that is not open yet would stand in the column as an ordinary panel for one frame
  useLayoutEffect(() => {
    const d = ref.current; if (!d) return;
    if (!d.open) d.showModal();
    // The browser gives the focus to the first button. Nothing is chosen for the visitor: the window itself takes the focus
    // (a screen reader says its title and its sentence), Tab goes to the first choice.
    d.focus({ preventScroll: true });
    // The page behind is inert, its listeners on the window are not: while the welcome is open no key changes the world
    // or opens the search under it (also when the focus has gone on to the browser's controls and the page itself gets the
    // key). Caught on the way down; what a key does by itself (Tab, Enter on a button, Escape) is not touched.
    const key = (e: KeyboardEvent) => e.stopPropagation();
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('keydown', key, true); if (d.open) d.close(); };
  }, []);
  return (
    <dialog ref={ref} className="glass panel erststart willkommen" aria-labelledby={`${id}t`} aria-describedby={`${id}s`} tabIndex={-1}
      // Escape and a click beside the window mean „Umsehen“: the visitor stays where he is, in the example
      onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === e.currentTarget) close(); }}
      // (the wheel over the window or beside it must not leave Start: src/worlds/Start.tsx listens on the window)
      onWheel={(e) => e.stopPropagation()}>
      {/* (the window has no padding of its own: every click inside lands on this sheet, only one beside it on the dialog) */}
      <div className="willkommen__blatt"><Inhalt id={id} /></div>
    </dialog>
  );
}

function Inhalt({ id }: { id: string }) {
  const konto = kontoSatz(useAuth());
  return (
    <>
      <h2 className="willkommen__titel" id={`${id}t`}>Willkommen in der 3Druckwerkbank</h2>
      <p className="willkommen__was erststart__satz" id={`${id}s`}>Deine Werkstatt für den 3D-Druck: Projekte, Rollen, Drucker und jeder Druck an einem Ort.</p>
      <div className="willkommen__wege">
        <div className="willkommen__weg" role="group" aria-labelledby={`${id}a`}>
          <h3 id={`${id}a`}>Erst umsehen</h3>
          <p className="erststart__satz">Du bist in der Beispiel-Werkstatt. Ihre Daten sind erfunden, du kannst alles ausprobieren.</p>
          <div className="willkommen__taten"><button className="btn" onClick={close}>Umsehen</button><ReiseStart kurz /></div>
        </div>
        <div className="willkommen__weg" role="group" aria-labelledby={`${id}b`}>
          <h3 id={`${id}b`}>Gleich anfangen</h3>
          <p className="erststart__satz">Deine eigene Werkstatt ist noch leer. Du legst deine Drucker, Rollen und Projekte selbst an.</p>
          <div className="willkommen__taten"><button className="btn btn--primary" onClick={eigene}>Meine Werkstatt einrichten</button></div>
        </div>
      </div>
      {/* (the line keeps its room while the server is asked, so the window does not grow under the pointer) */}
      <p className="willkommen__konto erststart__satz">{konto}</p>
    </>
  );
}
