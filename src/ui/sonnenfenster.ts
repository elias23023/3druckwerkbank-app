import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useStore } from '../store';
import { useBambu } from '../lib/bambu';
import { sonnenfenster, type Sonnenfenster } from '../lib/solarplan';
import { laeufe } from '../lib/tagwerk';
import { hasPlace } from '../lib/weather';

/** When the next print of the plan gets its sun (src/lib/solarplan.ts), for the card of the day and the band of Heute. Moves with the minute. */
export function useSonnenfenster(now: Date): Sonnenfenster | null {
  const s = useStore(useShallow((st) => ({ settings: st.settings, devices: st.devices, prints: st.prints, spools: st.spools, tasks: st.tasks, stunden: hasPlace(st.settings.location) ? st.weather?.data.hourly : undefined })));
  const gemeldet = useBambu().devices, minute = Math.floor(now.getTime() / 60_000);
  return useMemo(() => s.stunden ? sonnenfenster({ ...s, laeufe: laeufe(s, minute * 60_000, gemeldet) }, s.stunden, minute * 60_000) : null, [s, gemeldet, minute]);
}
