import type { ReactNode } from 'react';
import { Druckuhr } from './Messing';
import { IPlay, IPlus } from './Icons';
import type { Platz } from '../lib/werkbank';

/**
 * The bench of printers in the main panel of the 3D-Druck world, from two printers on: one tile each, side by side, with its
 * brass ring, what lies on it, one line about now and ONE button. The rest of a tile chooses it; what belongs to the chosen
 * printer (spool, start, temperatures) stands under the row (`children`). The reckoning is src/lib/werkbank.ts, the sizes are
 * the block „Druckerbank“ in src/styles/runde/druck.css. With one printer the panel keeps its one wide tile (Druck.tsx).
 */
export function Druckerbank({ plaetze, wahl, rest, onWahl, onTat, onRest, children }: { plaetze: Platz[]; wahl?: string; rest: number; onWahl: (id: string) => void; onTat: (p: Platz) => void; onRest: () => void; children?: ReactNode }) {
  const eng = plaetze.length > 3;
  return (
    <div className="bank">
      <div className={`bank__reihe${eng ? ' bank__reihe--eng' : ''}`} role="group" aria-label="Drucker" data-n={plaetze.length}>
        {plaetze.map((p) => (
          <div key={p.id} className={`bank__platz${p.id === wahl ? ' on' : ''}`} data-tat={p.tat}>
            <button className="bank__wahl" aria-pressed={p.id === wahl} onClick={() => onWahl(p.id)}
              aria-label={[p.name, p.was, p.pct !== undefined && !p.wort ? `${p.pct} %` : p.wort, p.stand].filter(Boolean).join(', ')} title={`${p.name}: ${p.was}`}>
              <span className="bank__uhr"><Druckuhr pct={p.pct ?? 0} ton={p.ton} wort={p.wort} /></span>
              <span className="bank__text">
                <span className="bank__name"><b className="ellipsis">{p.name}</b>{p.live ? <small title="Fortschritt und Restzeit meldet der Drucker">live</small> : eng && p.wort ? <small>{p.wort}</small> : null}</span>
                <span className="bank__was ellipsis">{p.was}</span>
                <span title={p.stand} className={`bank__stand${p.warn ? ' bank__stand--warn' : ''}`}>{p.stand}</span>
              </span>
            </button>
            <span className="bank__tat"><button className={`btn btn--sm${p.primary ? ' btn--primary' : ''}${p.tat === 'planen' ? ' btn--ghost' : ''}${p.tat === 'buchen' ? ' druck-oeffnen' : ''}`} onClick={() => onTat(p)} aria-label={`${p.name}: ${p.knopf}`}>
              {p.tat === 'start' ? <IPlay width={12} height={12} /> : p.tat === 'planen' ? <IPlus width={12} height={12} /> : null}{p.tat === 'start' && plaetze.length > 2 ? 'Start eintragen' : p.knopf}
            </button></span>
          </div>
        ))}
      </div>
      {rest ? <button className="link xs bank__rest" onClick={onRest}>und {rest === 1 ? 'ein weiterer Drucker' : `${rest} weitere Drucker`}</button> : null}
      {children}
    </div>
  );
}
