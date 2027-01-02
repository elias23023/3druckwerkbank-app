import { useLayoutEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useStore } from '../store';
import { navigate } from '../router';
import { reiseSchritt, stationen, stationsText } from '../lib/entdeckungsreise';
import { IChevL, IChevR, ISparkle } from './Icons';

// Keep the place on a visit across screen-size changes. No account or browser data.
export const useReise = create<number | null>(() => null);
const wechseln = (index: number) => useReise.setState(reiseSchritt(index), true);

export function reiseStarten() {
  const { ui, closeSheet } = useStore.getState();
  if (ui.sheet) closeSheet();
  wechseln(0);
  navigate({ world: 'start' });
}

export function ReiseStart({ kurz = false }: { kurz?: boolean }) {
  return <button type="button" className="btn btn--sm reise-start" onClick={reiseStarten}>
    <ISparkle width={15} height={15} aria-hidden />{kurz ? 'Tour starten' : 'Entdeckungsreise starten'}
  </button>;
}

/** Keep both cards and the six islands usable. The tour borrows the first-steps slot instead of opening a modal. */
export function Reisekarte({ index, variant }: { index: number; variant: 'desktop' | 'mobil' }) {
  const [tipp, setTipp] = useState(false);
  const karte = useRef<HTMLElement>(null);
  const ideen = useStore(s => s.settings.showQuote);
  const { ziel } = stationen[index];
  // (what the station says depends on the workshop: an island without anything of its own tells what will stand there)
  const { text, tipp: rat } = useStore(s => stationsText(stationen[index], s));
  const ende = index === stationen.length - 1;
  const versteckt = !ideen && ziel === 'ideen';
  const gehe = (nr: number) => { setTipp(false); wechseln(nr); };

  useLayoutEffect(() => {
    const feld = karte.current;
    if (!feld) return;
    feld.focus({ preventScroll: true });
    feld.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, []);

  useLayoutEffect(() => {
    const feld = karte.current;
    if (!feld) return;
    const welt = feld.closest('.stage, .m-main');
    const selektor = ziel === 'tag' ? '.tk' : ziel === 'ideen' ? '.feld-spruch,.tk__quote' :
      ziel === 'studio' ? null : '[data-insel="' + ziel + '"]';
    const ort = selektor ? welt?.querySelector<HTMLElement>(selektor) : null;
    if (!ort) return;
    ort.setAttribute('data-reise-licht', '');
    if (variant === 'mobil') {
      // Bring the chosen island into view even if the preferred island changed its position.
      // Keep the controls reachable on short screens.
      // The carousel snaps to its leading edge. "nearest" can snap a partly visible third island back out.
      ort.scrollIntoView({ block: 'nearest', inline: ort.hasAttribute('data-insel') ? 'start' : 'nearest',
        behavior: 'instant' });
      feld.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
    return () => ort.removeAttribute('data-reise-licht');
  }, [variant, ziel, versteckt]);

  return <section ref={karte} tabIndex={-1} aria-label="Entdeckungsreise"
    className={'glass reise ' + (variant === 'mobil' ? 'm-card' : 'panel')} data-ziel={ziel}
    onKeyDown={e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); wechseln(-1); }
    }}>
    <div className="reise__kopf">
      <span><ISparkle width={15} height={15} aria-hidden />{index + 1} von {stationen.length}</span>
      <button type="button" onClick={() => wechseln(-1)}>Tour überspringen</button>
    </div>
    <select className="select" aria-label="Station wählen oder überspringen" value={index}
      onChange={e => gehe(Number(e.target.value))}>
      {stationen.map((ort, i) => <option value={i} key={ort.ziel}>{ort.titel}</option>)}
    </select>
    <div aria-live="polite" aria-atomic="true" className="reise__text">
      <p key={ziel + String(tipp)}>{tipp ? rat : versteckt ?
        'Dein Ideenfeld ist ausgeblendet. In den Einstellungen kannst du „Spruch des Tages anzeigen“ aktivieren.' :
        text}</p>
    </div>
    <div className="reise__weg">
      <button type="button" className="btn btn--icon btn--ghost" disabled={!index} aria-label="Zurück"
        onClick={() => gehe(index - 1)}><IChevL /></button>
      <button type="button" className="btn btn--sm btn--ghost" aria-pressed={tipp}
        onClick={() => setTipp(!tipp)}>{tipp ? 'Zur Station' : 'Tipp'}</button>
      <button type="button" className="btn btn--sm btn--primary" aria-label={ende ? 'Fertig' : 'Weiter'}
        title={ende ? 'Entdeckungsreise beenden' : 'Weiter und diese Station überspringen'}
        onClick={() => gehe(index + 1)}>{ende ? 'Fertig' : 'Weiter'}<IChevR width={14} height={14} aria-hidden /></button>
    </div>
  </section>;
}
