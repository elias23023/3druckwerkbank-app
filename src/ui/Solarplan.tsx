import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useStore } from '../store';
import type { WeatherHour } from '../types';
import { energieBilanz, solarplan, solarVorgabe } from '../lib/solarplan';
import { laeufe } from '../lib/tagwerk';
import { useBambu } from '../lib/bambu';
import { fmtDayShort, fmtNum, fmtTime } from '../lib/format';

const numeric = (text: string) => /^\d+(?:[.,]\d+)?$/.test(text) ? Number(text.replace(',', '.')) : NaN;
const amount = (wh: number) => wh >= 1000 ? fmtNum(wh / 1000, 2) + ' kWh'
  : wh > 0 && wh < .1 ? '< 0,1 Wh' : fmtNum(wh, wh < 10 && wh % 1 ? 1 : 0) + ' Wh';
/** "bis zu 85 %": the share of a print the sun can carry */
const share = (usable: number, demand: number) => {
  const percent = Math.floor(100 * usable / demand + 1e-8);
  return !percent ? (usable ? 'unter 1 %' : '0 %') : 'bis zu ' + percent + ' %';
};
const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

function solarZeit(start: number, end: number, now: number) {
  const morgen = new Date(now); morgen.setDate(morgen.getDate() + 1);
  const day = (t: number) => sameDay(t, now) ? 'Heute' : sameDay(t, +morgen) ? 'Morgen' : fmtDayShort(new Date(t).toISOString());   // (the same words as the answer above it)
  return day(start) + ' ' + fmtTime(new Date(start)) + '–' +
    (sameDay(start, end) ? '' : day(end) + ' ') + fmtTime(new Date(end)) + ' Uhr';
}

/** One calculation for the recommendation, the graph and both layouts. Nothing writes to the queue. */
export function useSolarplan(clock: Date, hours: WeatherHour[]) {
  const { settings, devices, prints, spools, tasks, energy, weather } = useStore(useShallow(s => ({
    settings: s.settings, devices: s.devices, prints: s.prints, spools: s.spools, tasks: s.tasks, energy: s.energy, weather: s.weather,
  })));
  const [custom, change] = useState<{ minutes: string; watts: string } | null>(null);
  const bambu = useBambu();
  const now = Math.ceil(clock.getTime() / 60_000) * 60_000;
  const enabled = Number.isFinite(settings.pvKwp) && settings.pvKwp > 0;
  const preset = useMemo(() => enabled ? solarVorgabe({ settings, devices, prints, spools, tasks, laeufe: laeufe({ devices, prints }, now, bambu.linked ? bambu.devices : []) }, now) : null,
    [enabled, settings, devices, prints, spools, tasks, now, bambu.linked, bambu.devices]);
  const inputs = custom ?? { minutes: String(preset?.minutes ?? ''), watts: String(preset?.watts ?? '').replace('.', ',') };
  const minutes = numeric(inputs.minutes), watts = numeric(inputs.watts);
  const earliest = custom ? now : preset?.earliest;
  const result = useMemo(() => solarplan({ hours, kwp: settings.pvKwp, now, earliest, minutes, watts }),
    [hours, settings.pvKwp, now, earliest, minutes, watts]);
  const history = useMemo(() => energieBilanz(enabled ? energy ?? [] : [], now), [enabled, energy, now]);
  const cached = !!weather?.error || (weather && now - Date.parse(weather.fetchedAt) > 6 * 3600_000);
  return { inputs, custom, change, now, result, history, preset, cached, kwp: settings.pvKwp };
}

type Plan = ReturnType<typeof useSolarplan>;

export function Solarplan({ plan }: { plan: Plan }) {
  const { inputs, custom, change, now, result, history, preset, cached, kwp } = plan;
  const { best, first } = result;
  const consumption = (group: { wh: number; count: number }) =>
    group.count ? amount(group.wh) + ' (' + group.count + ')' : 'keine Einträge';
  return (
    <section className="solarplan" aria-label="Solarplanung">
      <div className="solarplan__werte" role="status">
        {best ? <>
          <div className="solarplan__zeile">
            <b className="small">{solarZeit(best.start, best.end, now)}</b>
            <strong>{share(best.usableWh, best.demandWh)}</strong>
          </div>
          <div className="progress" aria-hidden><i style={{ width: (100 * best.usableWh / best.demandWh) + '%' }} /></div>
          <span className="xs">Druck ≈ {amount(best.demandWh)} · davon bis zu {amount(best.usableWh)} Solarstrom</span>
          {first && first.start !== best.start && <span className="xs muted">Frühester Start · {solarZeit(first.start, first.end, now)}
            {' · '}{share(first.usableWh, first.demandWh)} solar</span>}
        </> : <span className="small">{result.problem}</span>}
      </div>
      <div className="solarplan__zeile">
        <span className="small ellipsis" title={custom ? undefined : preset?.name}>
          {custom ? 'Eigene Werte · freie Startzeit' : preset?.name ? 'Druckplan · ' + preset.name : 'Beispiel · freie Startzeit'}
        </span>
        {custom && <button className="btn btn--sm" type="button" onClick={() => change(null)}>Vorgabe</button>}
      </div>
      <div className="solarplan__felder">
        <label className="xs">Dauer (min)
          <input className="input" type="text" inputMode="numeric" maxLength={5} value={inputs.minutes}
            onChange={e => change({ ...inputs, minutes: e.target.value })} />
        </label>
        <label className="xs">Ø Leistung (W)
          <input className="input" type="text" inputMode="decimal" maxLength={9} value={inputs.watts}
            onChange={e => change({ ...inputs, watts: e.target.value })} />
        </label>
      </div>
      <p className="xs muted">{cached ? 'Gespeicherte Prognose' : 'Wetterprognose'} für 48 h. Schätzung ohne Hausverbrauch oder Akku.</p>
      <details>
        <summary className="small">Verbrauch &amp; Rechenweg</summary>
        <div className="solarplan__details xs">
          <b>Werkstatt · letzte 30 Tage</b>
          <span>Gemessen · {consumption(history.messung)}</span>
          <span>Geschätzt · {consumption(history.schaetzung)}</span>
          <p>Die Einträge erfassen Verbrauch. Es gibt keine Live-Messung der Solaranlage.</p>
          <p>{custom ? 'Eigene Leistung' : 'Leistung · ' + preset?.source}. Mittlere Watt × Stunden ergeben den geschätzten Bedarf in Wh. Beim Aufheizen kann die Leistung höher liegen.</p>
          <p>{kwp.toLocaleString('de-AT')} kWp × Einstrahlung in W/m² × 0,82 ergibt die geschätzte Leistung in Watt.
            {best ? ' Im Druckfenster erzeugt die Anlage ungefähr ' + amount(best.generatedWh) + '.' : ''}</p>
          <p>Pro Stunde zählt nur der gleichzeitig nutzbare Anteil. Bei gleichem Anteil gewinnt der frühere Start. Die Planung reserviert kein Gerät.</p>
        </div>
      </details>
    </section>
  );
}
