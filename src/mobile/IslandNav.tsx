import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useStore, currentTasks } from '../store';
import { useBambu } from '../lib/bambu';
import { inselschild, inselstand } from '../lib/inselstand';
import { lebenszeichen } from '../lib/tagwerk';
import { useNow } from '../lib/time';
import { lieblingsinsel, useBildqualitaet } from '../lib/geraetegrafik';
import { inselReihenfolge } from '../lib/designprofile';
import { navigate } from '../router';
import { islandSrc, islandNightSrc } from '../scene/Island';
import { NIGHT_LOOKS, type Look } from '../scene/looks';
import { LABELS, ORDER } from '../scene/worldLayouts';
import type { WorldId } from '../types';

// Keep the cached smaller image usable offline. Only try another size after an actual load error.
function Inselbild({ world, night, fein }: { world: WorldId; night: boolean; fein: boolean }) {
  const [versuch, setVersuch] = useState(0);
  const picture = night && versuch < 2 ? islandNightSrc : islandSrc;
  const gross = versuch % 2 === 0 ? fein : !fein;
  return <img src={picture(world, gross ? 640 : 256)} alt="" draggable={false} decoding="async"
    onError={versuch < (night ? 3 : 1) ? () => setVersuch(versuch + 1) : undefined} />;
}

/** The wooden signs of the islands, the same sentences as on the desktop (src/lib/inselstand.ts), and which island has its
 *  lights on (a print runs or waits for its result; a dryer runs). Renewed every ten seconds, like there. */
function useInselzeichen() {
  const w = useStore(useShallow((s) => ({ tasks: s.tasks, projects: s.projects, devices: s.devices, prints: s.prints, spools: s.spools, location: s.settings.location, wetter: s.weather?.data })));
  const now = useNow(10_000), meldungen = useBambu().devices;
  return useMemo(() => ({ lz: lebenszeichen({ ...w, tasks: currentTasks(w.tasks, w.projects) }, now.getTime(), meldungen), stand: inselstand(w, now) }), [w, now, meldungen]);
}

export function IslandNav({ look }: { look: Look }) {
  const night = NIGHT_LOOKS.has(look);
  const qualitaet = useBildqualitaet();
  const ziel = lieblingsinsel.useWahl();
  const { lz, stand } = useInselzeichen();
  return <nav className="m-islands" aria-label="Inseln" key={ziel}>
    {inselReihenfolge(ORDER, ziel).map(world => {
      // The carousel slots are 152 and 132 CSS px. A 264 px target still looks good at 256 px.
      const pixels = (world === ziel ? 152 : 132) * window.devicePixelRatio;
      const fein = qualitaet === 'fein' || (qualitaet === 'auto' && pixels > 288);
      const schild = inselschild(world, lz, stand);
      const licht = !night && (world === 'druck' || world === 'material' || world === 'heute') && lz.licht[world];
      return <button key={world} data-insel={world} aria-label={schild ? `${LABELS[world][0]}: ${schild.text}` : LABELS[world][0]} onClick={() => navigate({ world })}
        onKeyDown={e => {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
          e.preventDefault();
          const next = e.key === 'ArrowRight' ? e.currentTarget.nextElementSibling : e.currentTarget.previousElementSibling;
          if (next instanceof HTMLButtonElement) next.focus();
        }}>
        <Inselbild key={`${night}-${fein}`} world={world} night={night} fein={fein} />
        {/* by day the lamps of the night picture over the day picture (as .island__licht on the desktop); by night they are on anyway */}
        {licht ? <span className="m-insel-licht" style={{ backgroundImage: `url("${islandNightSrc(world, 256)}")` }} aria-hidden /> : null}
        <span className="island__label--schild island__label--big"><span className="island__name"><b>{LABELS[world][0]}</b></span></span>
        {schild ? <span className="m-inselschild" aria-hidden>{schild.color ? <i className="dot" style={{ background: schild.color }} /> : null}<span>{schild.text.replace(/noch .+$/, (t) => t.replace(/ /g, '\u00a0'))}</span></span> : null}
      </button>;
    })}
  </nav>;
}
