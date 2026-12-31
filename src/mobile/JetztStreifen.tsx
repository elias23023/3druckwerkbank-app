// The "Jetzt-Streifen" of the phone (Runde 3): while a print runs, a slim strip above the bar of tabs names it on every page
// but Start (there the card „Läuft gerade“ stands right under the card of the day and the sign of the Druck island says the
// same). A tap opens the print's sheet; a print only the Bambu printer itself knows opens its device, or „3D-Druck“. When the time
// is up the strip turns amber and says „Ergebnis buchen“. Nothing moves but the bar, and it only with the minute.
// Which print: src/lib/jetzt.ts; sizes: src/styles/runde/handy.css, colours: the look (bogenglas.css).
import { useLayoutEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useStore } from '../store';
import { useNow } from '../lib/time';
import { useBambu } from '../lib/bambu';
import { laeufe } from '../lib/tagwerk';
import { fertigUm, jetztSatz, jetztStreifen, jetztZeile, nurDrucker, type Jetzt } from '../lib/jetzt';
import { navigate } from '../router';
import { IChevR, IPrinter } from '../ui/Icons';

/** The print the strip names, or null. Renewed with the minute and with every change of the prints.
 *  On Start it speaks only of prints a printer alone knows (nobody entered them): the card „Läuft gerade“ there lists the others. */
function useJetzt(start: boolean): Jetzt | null {
  const { prints, devices } = useStore(useShallow((st) => ({ prints: st.prints, devices: st.devices })));
  const now = useNow('minute').getTime(), meldungen = useBambu().devices;
  const laeuft = laeufe({ prints, devices }, now, meldungen);
  return start ? jetztStreifen([], devices, nurDrucker(prints, laeuft)) : jetztStreifen(prints, devices, laeuft);
}

/** Its own component, so that the clock and the printer's reports renew the strip alone and not the whole shell. */
export function JetztStreifen({ start }: { start: boolean }) {
  const j = useJetzt(start);
  return j ? <Streifen j={j} /> : null;
}

function Streifen({ j }: { j: Jetzt }) {
  // it stands on the bar of tabs as the look places it (the bar floats): how far the bar's top is above the end of the shell
  const el = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const sh = el.current?.closest<HTMLElement>('.m-shell'), bar = sh?.querySelector<HTMLElement>('.m-tabs'); if (!sh || !bar) return;
    const set = () => sh.style.setProperty('--m-leiste', `${Math.round(sh.getBoundingClientRect().bottom - bar.getBoundingClientRect().top)}px`);
    set(); const ro = new ResizeObserver(set); ro.observe(bar); ro.observe(sh);
    sh.dataset.jetzt = '';   // the page and the notice make room (runde/handy.css, runde/handy-breit.css)
    return () => { ro.disconnect(); delete sh.dataset.jetzt; };
  }, []);
  const openSheet = useStore((st) => st.openSheet);
  const due = j.zustand === 'ergebnis', fertig = fertigUm(j.ende, Date.now());
  const auf = () => (j.printId ? openSheet({ kind: 'druck', printId: j.printId }) : j.deviceId ? openSheet({ kind: 'geraet', deviceId: j.deviceId }) : navigate({ world: 'druck' }));
  return (
    <button ref={el} className={`glass m-jetzt${due ? ' m-jetzt--due' : ''}`} onClick={auf} aria-label={jetztSatz(j, fertig)}>
      <IPrinter className="m-jetzt__zeichen" aria-hidden />
      <span className="m-jetzt__text"><b>{j.name}</b><span>{jetztZeile(j, fertig)}</span></span>
      <span className="m-jetzt__stand">{due ? 'Ergebnis buchen' : `${j.pct} %`}</span>
      <IChevR className="m-jetzt__pfeil" aria-hidden />
      <span className="m-jetzt__bahn" aria-hidden><i style={{ width: `${j.pct}%` }} /></span>
    </button>
  );
}
