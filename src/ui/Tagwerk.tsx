import { useMemo, useState, useSyncExternalStore } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useStore } from '../store';
import { quoteOfDay } from '../lib/time';
import { todayDaily } from '../lib/weather';
import { timeLook, NIGHT_LOOKS } from '../scene/looks';
import { tagwerk, tagBeginn, wochenblatt, type Tagwerk, type Woche } from '../lib/tagwerk';
import { bilanz } from '../lib/buchung';
import { navigate } from '../router';
import { useBambu } from '../lib/bambu';
import { IChevR, ISparkle } from './Icons';
import { Glaskante, spiegelung } from './Glaskante';
import { useNurLesen } from './Lesen';
import { ersteBlattseite } from '../lib/geraetegrafik';
import { ersteSeite, type Blattwahl, type Blattwechsel } from '../lib/designprofile';

/**
 * The quote sheet has a back (design direction A, 13 Dec 2026): from the blue hour at the place until the morning it shows the
 * Tagwerk in the same hand - what was done today and what still runs (src/lib/tagwerk.ts). On a day without any event the quote
 * stays. A tap or click on the sheet turns it; the choice holds until the evening or the morning turns the sheet again.
 * From Sunday evening to Monday noon the back tells the week instead (`woche`), with a way to the yearbook; a week without a print has none.
 * Desktop: `Spruchfeld` (src/ui/Felder.tsx); phone: `SpruchMobil` below, in the card of the day (src/ui/Tageskarte.tsx).
 * Rules: block „Tagwerk“ in src/styles/global.css.
 */
export type Seite = 'spruch' | 'tagwerk';

// the side the owner turned the sheet to: one choice for every world and both shells, for this visit only
let wahl: Blattwechsel | null = null; const subs = new Set<() => void>();
const waehlen = (next: typeof wahl) => { wahl = next; subs.forEach((f) => f()); };
const useWahl = () => useSyncExternalStore((l) => { subs.add(l); return () => { subs.delete(l); }; }, () => wahl);

/** Choosing a profile starts on its chosen side, even after turning the previous sheet by hand. */
export function blattVorgeben(vorgabe: Blattwahl) {
  waehlen(null);
  return ersteBlattseite.waehle(vorgabe);
}

export interface Blatt {
  seite: Seite; spruch: string; tw: Tagwerk; abend: boolean;
  /** Sunday evening to Monday noon: the week, in the place of the day */
  woche?: Woche;
  /** there is something on the other side (a day without any event has only the quote) */
  wendbar: boolean; wenden: () => void;
  /** counts the turns since the sheet was drawn: a new number means the contents come in softly */
  mal: number;
}

/**
 * What the sheet shows now. The blue hour is the look of the hour (src/scene/looks.ts: the sun times of the place, or 7 and
 * 17 o'clock without a place). In the hours before sunrise it is still the evening of the day before.
 */
export function useBlatt(now: Date): Blatt {
  const { prints, devices, weather, projects, spools, settings } = useStore(useShallow((s) => ({ prints: s.prints, devices: s.devices, weather: s.weather, projects: s.projects, spools: s.spools, settings: s.settings })));
  const bambu = useBambu();
  const today = todayDaily(weather?.data, now);
  const abend = NIGHT_LOOKS.has(timeLook(now, today?.sunrise, today?.sunset));
  const minute = Math.floor(now.getTime() / 60_000), frueh = abend && now.getHours() < 12;
  const tw = useMemo(() => { const t = new Date(minute * 60_000); return tagwerk({ prints, devices }, t, { seit: tagBeginn(t, frueh), meldungen: bambu.devices }); }, [prints, devices, bambu.devices, minute, frueh]);
  const woche = useMemo(() => wochenblatt({ prints, projects }, new Date(minute * 60_000), (p) => bilanz(p, spools, devices, settings)), [prints, projects, spools, devices, settings, minute]);
  const zeigtTag = abend || !!woche;   // (on Monday morning too the sheet starts with its back)
  const gewaehlt = useWahl();
  const vorgabe = ersteBlattseite.useWahl();
  const wendbar = !tw.leer || !!woche;
  const seite = ersteSeite(vorgabe, zeigtTag, wendbar, gewaehlt);
  // (derived state: a new side, by a tap or by the hour, is a new turn)
  const [gezeigt, setGezeigt] = useState({ seite, mal: 0 });
  if (gezeigt.seite !== seite) setGezeigt({ seite, mal: gezeigt.mal + 1 });
  return { seite, spruch: quoteOfDay(now), tw, abend, wendbar, woche,
    wenden: () => waehlen({ seite: seite === 'tagwerk' ? 'spruch' : 'tagwerk', abend: zeigtTag, vorgabe }),
    mal: gezeigt.mal };
}

/** The mark of the Tagwerk: an evening sun on the line of the horizon, in the amber of the quote mark. */
export function Abendsonne({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 34 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
      <path d="M8.5 19a8.5 8.5 0 0 1 17 0" fill="currentColor" fillOpacity=".28" /><path d="M2 19h30" /><path d="M17 4.2v2.6M6.3 8.6l1.9 1.9M27.7 8.6l-1.9 1.9" />
    </svg>
  );
}

/** what the side on top is called (its caption and its label) */
export const blattname = (b: Blatt) => (b.seite !== 'tagwerk' ? 'Spruch des Tages' : b.woche ? 'Deine Woche' : 'Tagwerk');

/**
 * The foot of the sheet. With something on the other side it is the button that turns the sheet (its hit area is the whole
 * sheet: `.blatt__wende::after`); without, the plain caption as before.
 */
export function Blattfuss({ blatt, className }: { blatt: Blatt; className: string }) {
  const name = blattname(blatt), zurueck = blatt.woche ? 'Deine Woche' : 'Tagwerk';
  if (!blatt.wendbar) return <span className={className} aria-hidden>{name}</span>;
  return (
    <button type="button" className={`${className} blatt__wende`} onClick={blatt.wenden} aria-label={blatt.seite === 'tagwerk' ? 'Spruch des Tages zeigen' : `${zurueck} zeigen`}>
      {name}
      <svg className="blatt__pfeil" viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2.5 6.2h9.2L9.2 3.6M13.5 9.8H4.3l2.5 2.6" /></svg>
    </button>
  );
}

/** The sentence of the sheet: the quote, or the Tagwerk with its small facts below. */
export function Blatttext({ blatt }: { blatt: Blatt }) {
  if (blatt.seite !== 'tagwerk') return <>{blatt.spruch}</>;
  if (blatt.woche) return <>{blatt.woche.satz}{blatt.woche.fakten.length ? <span className="tw-fakten">{blatt.woche.fakten.join(' · ')}</span> : null}
    <button type="button" className="tw-fakten tw-jahrbuch" title="Zum Werkstattjahrbuch" onClick={() => navigate({ world: 'archiv' })}><span className="ellipsis">{blatt.woche.abgeschlossen ?? 'Zum Jahrbuch'}</span><IChevR width={12} height={12} aria-hidden />{blatt.woche.abgeschlossen ? <span className="m-nur-sr">: zum Jahrbuch</span> : null}</button></>;
  return <>{blatt.tw.satz}{blatt.tw.fakten.length ? <span className="tw-fakten">{blatt.tw.fakten.join(' · ')}</span> : null}</>;
}

/** The small workshop remains on the right so that the quote can wrap on the left. */
export function Blattlandschaft({ abend }: { abend: boolean }) {
  return <>
    <span className="blatt-landschaft" aria-hidden>
      <span className="blatt-fenster" data-abend={abend} />
    </span>
    <Glaskante />
  </>;
}

export function Ideenknopf() {
  const open = useStore(s => s.openSheet), nurLesen = useNurLesen(); if (nurLesen) return null;   // (a reader has no place to put an idea)
  return <button type="button" className="idee-merken" onClick={() => open({kind: 'projektForm'})}>
    <ISparkle width={17} height={17} /> Idee festhalten
  </button>;
}

/** Phone: a separate window under the card of the day. */
export function SpruchMobil({ now }: { now: Date }) {
  const blatt = useBlatt(now); const tw = blatt.seite === 'tagwerk';
  return (
    <div className={`tk__quote${tw ? ' tk__quote--tw' : ''}${blatt.wendbar ? ' blatt--wendbar' : ''}`} data-turn={blatt.mal ? blatt.seite : undefined} role="group" aria-label={blattname(blatt)}
      onPointerMove={spiegelung} onPointerDown={spiegelung}>
      <Blattlandschaft abend={blatt.abend} />
      {tw ? <Abendsonne className="tk__quote-marke tw-sonne" /> : <span className="tk__quote-marke" aria-hidden>“</span>}
      <p className={`tk__quote-text${blatt.mal ? ' blatt--weich' : ''}`} key={blatt.mal} aria-live="polite"><Blatttext blatt={blatt} /></p>
      <Blattfuss blatt={blatt} className="tk__quote-fuss" />
      <Ideenknopf />
    </div>
  );
}
