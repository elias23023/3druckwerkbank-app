import { projektweg } from '../lib/projektweg';
import { useStore } from '../store';
import { STAGES, type Project } from '../types';
import { waehleStation } from './stationWahl';
import { useNurLesen, leseGrund } from './Lesen';

/**
 * The way of the project as one line of stops (src/lib/projektweg.ts): what is behind, where it stands today, what is still to
 * come. A stop is a button: a milestone is ticked or opened again, a station becomes the project's station, the last one opens the sheet that finishes the project.
 * `platz`: how many names fit side by side. Sizes: src/styles/runde/projekt.css (.weg).
 */
export function Projektweg({ p, platz }: { p: Project; platz: number }) {
  const setMilestone = useStore((s) => s.setMilestone), nurLesen = useNurLesen();
  const w = projektweg(p, STAGES, platz);
  return (
    <ol className="weg" data-knapp={w.halte.some((h) => !h.name) ? '' : undefined} aria-label={w.art === 'meilensteine' ? 'Meilensteine' : 'Stationen'}>
      {w.halte.map((h) => {
        const da = h.stand === 'fertig', sagt = w.art === 'stationen' ? `Station ${h.titel}` : `${h.titel}: ${da ? 'als offen markieren' : 'als erreicht markieren'}`;
        return (
          <li key={h.id} className={`ms${da ? ' done' : h.stand === 'aus' ? ' skip' : h.stand === 'jetzt' ? ' cur' : ''}`} aria-current={h.stand === 'jetzt' ? 'step' : undefined}>
            <button className="ms__btn" title={h.name ? sagt.replace(`${h.titel}: a`, 'A') : sagt} aria-label={sagt} aria-pressed={w.art === 'meilensteine' ? da : undefined} disabled={nurLesen || !!p.archivedAt} {...leseGrund(nurLesen)}
              onClick={() => (w.art === 'meilensteine' ? setMilestone(p.id, h.id, { done: !da, skipped: false }) : waehleStation(p.id, h.id))}><i /></button>
            {h.name ? <span className="weg__name">{h.titel}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}
