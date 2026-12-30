import type { ReactNode } from 'react';
import { useStore } from '../store';
import { useNow } from '../lib/time';
import { PanelColumn } from './Glass';
import { useBlatt, Abendsonne, Blattlandschaft, Blattfuss, Blatttext, blattname, Ideenknopf } from './Tagwerk';
import { spiegelung } from './Glaskante';

/**
 * Desktop fields for what used to stand loose on the landscape (block „Felder“ in src/styles/global.css).
 * Both are `.glass.panel` in a `PanelColumn`, so the Wasser-Look draws them as basins like every other panel and they
 * scale with the screen (--ui-scale) like the side columns. The phone does not use them.
 */

/**
 * The head of a world: title, one line about it and (optional) the world's own controls (filters, actions of a project).
 * Same place in every world: top left, under the top bar, where the card of the day stands on Start.
 * `width` is the column's width (percent of the stage); keep it clear of the small islands top left (measured: docs/NACHSEHEN-FABLE-felder.md).
 */
export function Weltkopf({ title, sub, children, width = '17.5%', className, before }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; width?: string; className?: string; before?: ReactNode }) {
  return (
    <PanelColumn side="left" top="max(7.7%, calc(68px / var(--ui-scale, 1)))" bottom="auto" width={width}>
      <div className={`glass panel feld-kopf${className ? ' ' + className : ''}`}>
        {before}
        <h1>{title}</h1>
        {sub ? <p className="feld-kopf__sub">{sub}</p> : null}
        {children}
      </div>
    </PanelColumn>
  );
}

/**
 * The sentence of the day as a field of its own at the right edge, in the same place in every world (top right, under the
 * buttons of the top bar). It replaces the handwritten notes (.hand) the worlds used to carry. Only with „Spruch des Tages
 * anzeigen“ on; without it there is no field at all (never an empty one).
 * From the blue hour until the morning the sheet shows the Tagwerk instead (what was done today, src/ui/Tagwerk.tsx); on a day
 * without any event the quote stays. A click on the sheet turns it.
 */
export function Spruchfeld({ start = false }: { start?: boolean }) {
  const show = useStore((s) => s.settings.showQuote);
  const now = useNow(10_000);   // (the sheet turns within seconds of the blue hour, after the lanterns have gone on)
  const blatt = useBlatt(now);
  if (!show) return null;
  const tw = blatt.seite === 'tagwerk';
  return (
    <PanelColumn side="right" top={start ? 'max(8%, calc(74px / var(--ui-scale, 1)))' : 'max(7.7%, calc(68px / var(--ui-scale, 1)))'} bottom="auto" width={start ? 'min(23.5cqw, 480px)' : '17cqw'}>
      <aside className={`glass panel feld-spruch${tw ? ' feld-spruch--tw' : ''}${blatt.wendbar ? ' blatt--wendbar' : ''}`} data-turn={blatt.mal ? blatt.seite : undefined} aria-label={blattname(blatt)}
        onPointerMove={spiegelung} onPointerDown={spiegelung}>
        <Blattlandschaft abend={blatt.abend} />
        {tw ? <Abendsonne className="feld-spruch__marke tw-sonne" /> : <span className="feld-spruch__marke" aria-hidden>“</span>}
        <p className={`feld-spruch__text${tw && !blatt.woche && blatt.tw.satz.length > 46 ? ' feld-spruch__text--lang' : ''}${blatt.mal ? ' blatt--weich' : ''}`} key={blatt.mal} aria-live="polite"><Blatttext blatt={blatt} /></p>
        <Blattfuss blatt={blatt} className="feld-spruch__fuss" />
        {start && <Ideenknopf />}
      </aside>
    </PanelColumn>
  );
}
