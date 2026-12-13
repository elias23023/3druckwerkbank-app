import { useSyncExternalStore } from 'react';
import { firstStart, markWelcomed, switchWorkspace } from '../lib/workspace';

// One answer for both shells (a window that is made narrower changes from the desktop to the phone shell).
let open = firstStart; const subs = new Set<() => void>();
const close = () => { open = false; markWelcomed(); subs.forEach((f) => f()); };

/**
 * The very first start in a fresh browser lands in the example workshop: one sentence says so, with the two ways on.
 * „Umsehen“ puts the sentence away for good, „Mit meiner Werkstatt anfangen“ changes to the own, empty workshop (where the
 * card „Erste Schritte“ takes over). Shown on Start: at the desktop beside the card of the day (where the first steps stand in
 * the own workshop), on the phone as the first card.
 * Rules: block „Erster Start“ in src/styles/global.css.
 */
export function Erststart({ variant }: { variant: 'desktop' | 'mobil' }) {
  const on = useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l); }, () => open);
  if (!on) return null;
  return (
    <section className={`glass erststart${variant === 'mobil' ? ' m-card' : ' panel'}`} aria-label="Willkommen">
      <p className="erststart__satz">Das ist die Beispiel-Werkstatt mit erfundenen Daten.</p>
      <div className="erststart__wahl">
        <button className="btn btn--sm" onClick={close}>Umsehen</button>
        <button className="btn btn--sm btn--primary" onClick={() => { close(); switchWorkspace('echt'); }}>Mit meiner Werkstatt anfangen</button>
      </div>
    </section>
  );
}
