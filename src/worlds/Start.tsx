import { useEffect } from 'react';
import { useStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { useNow } from '../lib/time';
import { bestPvWindow } from '../lib/weather';
import { PanelColumn } from '../ui/Glass';
import { Tageskarte } from '../ui/Tageskarte';
import { ErsteSchritte } from '../ui/ErsteSchritte';
import { Erststart } from '../ui/Erststart';
import { Spruchfeld } from '../ui/Felder';
import { navigate } from '../router';
import { IDown } from '../ui/Icons';

/** Start / Hero world: the card of the day (clock, date, greeting, weather, daylight, season), the quote of the day at the right edge, the landscape and a subtle hint at the worlds below. No lists, no status cards. */
export function Start() {
  const now = useNow(1000);
  const { settings, weather } = useStore(useShallow((s) => ({ settings: s.settings, weather: s.weather })));
  const pv = weather?.data.hourly.length ? bestPvWindow(weather.data.hourly, settings.pvKwp, 3, now) : null;
  // "Scrollen = erkunden": a wheel gesture on the start world dives into Heute.
  useEffect(() => {
    let acc = 0; let armed = true; let last = 0;
    const on = (e: WheelEvent) => { const ui = useStore.getState().ui; if (!armed || ui.sheet || ui.commandOpen) return; if (e.timeStamp - last > 600) acc = 0; last = e.timeStamp; acc += e.deltaY; if (acc > 260) { armed = false; navigate({ world: 'heute' }); } if (acc < 0) acc = 0; };
    window.addEventListener('wheel', on, { passive: true }); return () => window.removeEventListener('wheel', on);
  }, []);
  return (
    <>
      {/* The card of the day stands in a column top left; the column ends above the Projekte island (its top edge: 35 % of the stage in both formats). */}
      <PanelColumn side="left" top="max(7.7%, calc(68px / var(--ui-scale, 1)))" bottom="66%" width="17cqw">
        <Tageskarte now={now} pvStart={pv?.start} variant="desktop" />
      </PanelColumn>
      {/* The way into an empty workshop of one's own (never in the example). Under the card of the day there is no room: its column
          ends where the Projekte island begins, and the card fills it as soon as it shows the weather. So the steps stand in a
          column of their own right beside it, in the sky left of the Heute island; it ends above the tree of the Projekte island
          (measured in both formats, 1920x1080 and 2000x993). */}
      <div className="panel-col panel-col--left es-spalte" style={{ left: 'calc(3.2% + 17cqw + 12px)', top: 'max(7.7%, calc(68px / var(--ui-scale, 1)))', bottom: '70%', width: '13.5cqw' }}>
        <ErsteSchritte variant="desktop" />
      </div>
      {/* the very first start: one sentence about the example workshop */}
      <Erststart variant="desktop" />
      <button className="scroll-hint feld-etikett" onClick={() => navigate({ world: 'heute' })}><span>Scrollen zum Erkunden</span><IDown /></button>
      {/* the quote of the day: its own field at the right edge (it replaced the handwritten note bottom right) */}
      <Spruchfeld />
    </>
  );
}
