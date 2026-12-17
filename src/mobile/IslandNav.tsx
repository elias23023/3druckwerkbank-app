import { useState } from 'react';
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

export function IslandNav({ look }: { look: Look }) {
  const night = NIGHT_LOOKS.has(look);
  const qualitaet = useBildqualitaet();
  const ziel = lieblingsinsel.useWahl();
  return <nav className="m-islands" aria-label="Inseln" key={ziel}>
    {inselReihenfolge(ORDER, ziel).map(world => {
      // The carousel slots are 152 and 132 CSS px. A 264 px target still looks good at 256 px.
      const pixels = (world === ziel ? 152 : 132) * window.devicePixelRatio;
      const fein = qualitaet === 'fein' || (qualitaet === 'auto' && pixels > 288);
      return <button key={world} data-insel={world} onClick={() => navigate({ world })}
        onKeyDown={e => {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
          e.preventDefault();
          const next = e.key === 'ArrowRight' ? e.currentTarget.nextElementSibling : e.currentTarget.previousElementSibling;
          if (next instanceof HTMLButtonElement) next.focus();
        }}>
        <Inselbild key={`${night}-${fein}`} world={world} night={night} fein={fein} />
        <span className="island__label--schild island__label--big"><span className="island__name"><b>{LABELS[world][0]}</b></span></span>
      </button>;
    })}
  </nav>;
}
