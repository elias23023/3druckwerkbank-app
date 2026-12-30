import { useEffect } from 'react';
import { useStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { fmtLongDate } from '../lib/format';
import { useNow } from '../lib/time';
import { bestPvWindow } from '../lib/weather';
import { PanelColumn } from '../ui/Glass';
import { Tageskarte } from '../ui/Tageskarte';
import { ErsteSchritte } from '../ui/ErsteSchritte';
import { Erststart } from '../ui/Erststart';
import { Spruchfeld } from '../ui/Felder';
import { Startsatz } from '../ui/Startsatz';
import { navigate } from '../router';
import { IDown } from '../ui/Icons';
import { lieblingsinsel } from '../lib/geraetegrafik';
import { LABELS } from '../scene/worldLayouts';

/** Start / Hero world: the card of the day (clock, date, greeting, weather, daylight, season), the quote of the day at the right edge, the landscape and, under the weekday, one sentence about the workshop (src/lib/startsatz.ts). No lists, no status cards. */
export function Start() {
  const now = useNow('minute');   // (Runde 3, T9) weekday, card of the day and the solar window move with the minute; it was every second
  const ziel = lieblingsinsel.useWahl();
  const { settings, weather } = useStore(useShallow((s) => ({ settings: s.settings, weather: s.weather })));
  const pv = weather?.data.hourly.length ? bestPvWindow(weather.data.hourly, settings.pvKwp, 3, now) : null;
  // The chosen shortcut changes the destination, never the positions of the six islands.
  useEffect(() => {
    let acc = 0; let armed = true; let last = 0;
    const on = (e: WheelEvent) => { const ui = useStore.getState().ui; if (!armed || ui.sheet || ui.commandOpen || e.ctrlKey || e.metaKey) return;
      const stage = document.querySelector('.stage');
      if (stage && getComputedStyle(stage).overflowY === 'auto') return;
      if (e.timeStamp - last > 600) acc = 0;
      last = e.timeStamp; acc += e.deltaY;
      if (acc > 260) { armed = false; navigate({ world: ziel }); }
      if (acc < 0) acc = 0;
    };
    window.addEventListener('wheel', on, { passive: true }); return () => window.removeEventListener('wheel', on);
  }, [ziel]);
  return (
    <>
      <div className="start-weekday"><span>{fmtLongDate(now).split(', ')[0]}</span></div>
      <Startsatz now={now} className="start-satz" />
      {/* The wider card ends just above the path to the project island. */}
      <PanelColumn side="left" top="max(8%, calc(74px / var(--ui-scale, 1)))" bottom="60.5%" width="min(calc(23.5% * var(--ui-scale, 1)), 480px)">
        <Tageskarte now={now} pvStart={pv?.start} variant="desktop" />
      </PanelColumn>
      {/* Beside the card of the day, in the sky left of the Heute island: the way into an empty workshop of one's own (never in
          the example), or at the very first start the one sentence about the example workshop. Under the card of the day there
          is no room: its column ends where the Projekte island begins, and the card fills it as soon as it shows the weather.
          This column ends above the tree of the Projekte island and left of the Heute island in every format (rule .start-neben). */}
      <div className="panel-col panel-col--left start-neben">
        <ErsteSchritte variant="desktop" />
        <Erststart variant="desktop" />
      </div>
      {/* (Runde 3d) only for a chosen favourite island: "Weiter zu Heute" floated alone in the corner and said nothing the island and the dock do not say */}
      {ziel === 'heute' ? null : <button className="scroll-hint feld-etikett" onClick={() => navigate({ world: ziel })}>
        <span>{'Scrollen · ' + LABELS[ziel][0]}</span><IDown />
      </button>}
      {/* the quote of the day: its own field at the right edge (it replaced the handwritten note bottom right) */}
      <Spruchfeld start />
    </>
  );
}
