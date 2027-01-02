import { useMemo } from 'react';
import type { WeatherData } from '../types';
import type { Jetzt } from '../lib/wetterlage';
import { TAU } from '../lib/wetterrechnen';
import { DRAUSSEN_REGEL, draussenAntwort, luftAntwort, sonneAntwort, type Antwort } from '../lib/werkstattwetter';
import type { useSolarplan } from './Solarplan';
import { IDrop, ISun } from './Icons';

/**
 * The weather as answers for the workshop: print with the sun, air the room and keep the spools closed, paint and glue
 * outdoors (rules: src/lib/werkstattwetter.ts). Both shells show the same rows (desktop: right column of the world
 * Wetter, phone: second card of MWetter.tsx); a row leads to the diagram and the hour it speaks of.
 * Sizes: src/styles/runde/wetter.css, block "Werkstattfragen".
 */
export function useWerkstattfragen(d: WeatherData | undefined, cur: Jetzt | null, plan: ReturnType<typeof useSolarplan>, jetzt: Date, reicht: boolean): Antwort[] {
  const { result, custom, preset } = plan;
  return useMemo(() => {
    if (!d || !reicht) return [];
    const sonne = sonneAntwort({ best: result.best, problem: result.problem, custom: !!custom, preset }, jetzt);
    return [sonne, luftAntwort(d.hourly, cur, jetzt), draussenAntwort(d.hourly, jetzt, d.daily)].filter((a): a is Antwort => !!a);
  }, [d, cur, result, custom, preset, jetzt, reicht]);
}

/** A brush: paint and glue (the same line as the signs in Icons.tsx). */
function IPinsel(p: { width: number; height: number }) {
  return <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}><path d="M20.5 3.5c-3.6 1.3-7.6 4.6-10.4 8.2l2.2 2.2c3.6-2.8 6.9-6.8 8.2-10.4Z" /><path d="M8.7 13.2c-2.3-.2-3.6 1.2-3.9 3-.2 1.5-.8 2.6-2 3.3 2.9 1.2 7.6.6 7.7-3.6" /></svg>;
}
const ZEICHEN = { sonne: ISun, luft: IDrop, draussen: IPinsel };
export function Werkstattfragen({ antworten, onZeige }: { antworten: Antwort[]; onZeige: (a: Antwort) => void }) {
  return (
    <div className="wf-liste">
      {antworten.map((a) => {
        const Zeichen = ZEICHEN[a.id];
        return (
          <button key={a.id} type="button" className="wf" data-stand={a.stand} title={a.regel} onClick={() => onZeige(a)}>
            <span className="wf__zeichen"><Zeichen width={17} height={17} /></span>
            <span className="wf__text"><span className="wf__frage">{a.frage}</span><b className="wf__antwort">{a.antwort}</b><span className="wf__detail">{a.detail}</span></span>
            {a.zahl ? <span className="wf__zahl"><b>{a.zahl}</b><small>{a.zahlWort}</small></span> : null}
          </button>
        );
      })}
    </div>
  );
}
/** Said where the answers stand: these are the app's own rules of thumb. The rule for outdoors is the one the answer reckons with, every limit of it
 *  (on a phone this line is the only place where it can be read: the rule of a row is a tooltip). */
export const FAUSTREGELN = `Faustregeln der App: Rollen zu ab ${TAU.feucht} °C Taupunkt; draußen: ${DRAUSSEN_REGEL}.`;
