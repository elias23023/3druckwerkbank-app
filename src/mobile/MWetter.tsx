import { tipp } from '../ui/tipp';
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { fmtDuration, fmtNum, fmtTime, relTime } from '../lib/format';
import { bestPvWindow, dailyPvKwh, hasPlace, hoursFrom, pressureTrend, pvKw, todayDaily, uvLabel, weatherAlerts, wmo } from '../lib/weather';
import { KeinOrt, OrtKnopf } from '../ui/Ort';
import { sunTurn } from '../lib/sun';
import { WeatherIcon } from '../ui/WeatherIcon';
import { WetterBild } from '../ui/WetterBild';
import { LuftVerlauf, NiederschlagVerlauf, Saeulen, SolarVerlauf, Sonnenbogen, TageZeilen, TemperaturVerlauf, UvVerlauf, WindPfeil, WindVerlauf, naechteAus, niederschlagSumme, tagesReihen, windAus, zahl } from '../ui/WetterDiagramme';
import { IBolt, ICal, IClock, IDrop, IEnergy, IInfo, IRefresh, ISun, IThermo, IWind } from '../ui/Icons';

/**
 * The weather page of the phone (tab „Wetter“). Always there: the weather right now on top and „Die nächsten Tage“; in
 * between the diagrams of the chosen view (src/ui/WetterDiagramme.tsx):
 *   24 h / 48 h      temperature, hour by hour, rain, wind, pressure and humidity
 *   7 Tage           the days' temperature spans, rain and wind per day
 *   Sonne & Strom    the sun's arc, UV index, the solar power estimate per hour and per day
 * Every part has a state without its values (an older stored forecast) and the page one without any weather (offline).
 */
type Ansicht = '24' | '48' | 'tage' | 'sonne';
const ANSICHTEN: { id: Ansicht; label: string }[] = [{ id: '24', label: '24 h' }, { id: '48', label: '48 h' }, { id: 'tage', label: '7 Tage' }, { id: 'sonne', label: 'Sonne & Strom' }];
let gemerkt: Ansicht = '24';   // the view stays while the app is open (the page is built anew on every change of tab)

function Karte({ title, icon, right, children }: { title: string; icon?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode }) {
  return <section className="glass m-card"><h3>{icon}{title}{right ? <span className="m-wx-rechts">{right}</span> : null}</h3>{children}</section>;
}
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function MWetter({ now }: { now: Date }) {
  const { weather, settings, prints } = useStore(useShallow((st) => ({ weather: st.weather, settings: st.settings, prints: st.prints })));
  const setWeather = useStore((st) => st.setWeather);
  const [ansicht, setAnsicht] = useState<Ansicht>(gemerkt);
  // what is chosen in the diagrams of the view: diagrams over the same hours or days share one choice (wahl), the others have their own
  const [wahl, setWahl] = useState<number | null>(null); const [wahl2, setWahl2] = useState<number | null>(null); const [wahl3, setWahl3] = useState<number | null>(null);
  const waehle = (a: Ansicht) => { gemerkt = a; setAnsicht(a); setWahl(null); setWahl2(null); setWahl3(null); };

  // the diagrams follow the clock by the minute, not by the second
  const minute = Math.floor(now.getTime() / 60_000), hour = Math.floor(now.getTime() / 3600_000);
  const jetzt = useMemo(() => new Date(minute * 60_000), [minute]);
  const d = weather?.data; const hat = !!d?.hourly.length;
  const cur = hat ? d!.current : undefined;
  const heute = key(now); const today = todayDaily(d, now);
  const naechte = useMemo(() => naechteAus(d?.daily ?? []), [d]);
  const lang = ansicht === '48';
  const stunden = useMemo(() => (d?.hourly.length ? hoursFrom(d.hourly, new Date(hour * 3600_000), lang ? 49 : 25, 1) : []), [d, hour, lang]);
  // solar power: today and the two days after it, whole days (the best window is looked for in the next 48 hours, so it always lies inside)
  const dreiTage = useMemo(() => { const bis = key(new Date(new Date(heute + 'T12:00').getTime() + 2 * 86400_000)); return (d?.hourly ?? []).filter((h) => h.time.slice(0, 10) >= heute && h.time.slice(0, 10) <= bis); }, [d, heute]);
  const heuteStunden = useMemo(() => dreiTage.filter((h) => h.time.startsWith(heute)), [dreiTage, heute]);
  const tage = useMemo(() => (d?.daily ?? []).filter((x) => x.date >= heute).slice(0, 7), [d, heute]);
  const kwh = useMemo(() => dailyPvKwh(d?.hourly ?? [], settings.pvKwp), [d, settings.pvKwp]);
  const je = useMemo(() => tagesReihen(tage, kwh), [tage, kwh]);
  const strip = useMemo(() => (d?.hourly.length ? hoursFrom(d.hourly, new Date(hour * 3600_000), lang ? 48 : 24, 0) : []), [d, hour, lang]);   // from the running hour: hour by hour, and the sum of the rain
  const maxPv = Math.max(0.01, ...strip.map((h) => pvKw(h.ghi, settings.pvKwp)));

  const trend = hat ? pressureTrend(d!.hourly, now) : null;
  const alerts = hat ? weatherAlerts(d!, now) : [];
  const queued = prints.filter((p) => p.status === 'wartend');
  const dur = Math.max(2, Math.ceil((queued[0]?.estimatedMinutes ?? 120) / 60));
  const pv = hat ? bestPvWindow(d!.hourly, settings.pvKwp, dur, now) : null;
  const fenster = useMemo(() => { if (!pv) return null; const von = dreiTage.findIndex((h) => h.time === pv.start); const bis = dreiTage.findIndex((h) => h.time === pv.end); return von >= 0 && bis >= von ? { von, bis: bis + 1, text: 'bestes Fenster' } : null; }, [pv?.start, pv?.end, dreiTage]); // eslint-disable-line react-hooks/exhaustive-deps
  const turn = sunTurn(d, now);
  const morgen = today && d ? d.daily[d.daily.indexOf(today) + 1] : undefined;
  const refresh = () => { if (weather) setWeather({ ...weather, fetchedAt: new Date(0).toISOString() }); };
  const sumMm = niederschlagSumme(strip);
  // a stored forecast that no longer reaches today (opened offline days later): one sentence instead of empty diagrams
  const reicht = strip.length >= 2;
  const stand = cur ? (cur.time.startsWith(heute) ? fmtTime(cur.time) : `${new Date(cur.time).toLocaleDateString('de-AT', { day: 'numeric', month: 'numeric' })} ${fmtTime(cur.time)}`) : '';
  const gemeinsam = { stunden, jetzt, aktiv: wahl, onAktiv: setWahl, naechte };
  // no solar plant entered (0 kWp): nothing here speaks of solar power
  const solar = settings.pvKwp > 0;

  // no place chosen yet (a new workshop): one card that says so and leads to the search
  if (!hasPlace(settings.location)) return (
    <Karte title="Wetter" icon={<ISun />}>
      <span className="small">Wetter, Tageslicht und Zeitfenster gelten für einen Ort. Such deinen Ort nach Name oder Postleitzahl, oder nimm deinen Standort.</span>
      <KeinOrt />
    </Karte>
  );

  return (
    <>
      <Karte title="Wetter" icon={<ISun />}>
        {cur ? (
          <>
            <div className="row" style={{ gap: 14 }}><WetterBild code={cur.code} isDay={cur.isDay} width={92} /><div className="col grow"><b className="m-big">{fmtNum(cur.temp)} °C</b><span className="small muted">{wmo(cur.code).label} · gefühlt {fmtNum(cur.feels)} °C</span></div></div>
            <div className="m-wx-werte">
              <div className="m-stat"><span><IWind />Wind</span><b>{fmtNum(cur.wind)} km/h</b><small>{cur.windDir !== undefined ? <><WindPfeil grad={cur.windDir} size={12} />{windAus(cur.windDir)}</> : null}{cur.windDir !== undefined && cur.gust !== undefined ? ' · ' : ''}{cur.gust !== undefined ? `Böen ${fmtNum(cur.gust)}` : cur.windDir === undefined ? 'in 10 m Höhe' : ''}</small></div>
              <div className="m-stat"><span><IDrop />Luftfeuchte</span><b>{cur.humidity} %</b><small>Bewölkung {cur.cloud} %</small></div>
              <div className="m-stat"><span><IThermo />Luftdruck</span><b>{cur.pressure !== undefined ? `${zahl(cur.pressure)} hPa` : '–'}</b><small>{trend ? (trend.label === 'gleichbleibend' ? 'bleibt gleich' : `${trend.label}, ${trend.delta > 0 ? '+' : ''}${zahl(trend.delta, 1)} in 3 h`) : 'am Ort'}</small></div>
              <div className="m-stat"><span><ISun />UV-Index</span><b>{cur.uv !== undefined ? zahl(cur.uv, 1) : '–'}</b><small>{cur.uv !== undefined ? uvLabel(cur.uv) : ''}{today?.uvMax !== undefined ? `${cur.uv !== undefined ? ' · ' : ''}heute bis ${zahl(today.uvMax, 1)}` : ''}</small></div>
            </div>
            <div className="m-wx-fuss xs faint"><span className="ellipsis">{weather?.error ? `Stand ${stand} · Wetterdienst nicht erreichbar` : <><OrtKnopf name={settings.location.name} /> · Stand {stand} · Open-Meteo</>}</span><button className="btn btn--icon btn--ghost" onClick={refresh} aria-label="Wetter aktualisieren"><IRefresh width={15} height={15} /></button></div>
          </>
        ) : <span className="muted small">{weather?.error ? `Wetter nicht verfügbar (${weather.error}). Ein neuer Versuch folgt automatisch in wenigen Minuten.` : weather ? 'Wetter nicht verfügbar' : 'Wetter wird geladen …'}</span>}
      </Karte>

      {hat && !reicht ? <Karte title="Vorhersage" icon={<IInfo />}><span className="muted small">Die gespeicherte Vorhersage reicht nicht mehr bis heute. Die Diagramme kommen zurück, sobald der Wetterdienst wieder erreichbar ist.</span></Karte> : null}
      {hat && reicht ? <div className="tabs wx-tabs" role="tablist" aria-label="Ansicht der Diagramme">{ANSICHTEN.map((a) => <button key={a.id} role="tab" aria-selected={ansicht === a.id} className={ansicht === a.id ? 'on' : ''} onClick={() => waehle(a.id)}>{a.id === 'sonne' && !solar ? 'Sonne' : a.label}</button>)}</div> : null}

      {hat && reicht && (ansicht === '24' || ansicht === '48') ? (
        <>
          <Karte title="Temperatur" icon={<IThermo />} right={lang ? '48 Stunden' : '24 Stunden'}><TemperaturVerlauf key={ansicht} {...gemeinsam} /></Karte>
          {!lang ? (
            <Karte title="Stunde für Stunde" icon={<IClock />}>
              <div className="m-hours hours">{strip.map((h, i) => <div key={h.time} className={`hour${i === 0 ? ' now' : ''}${wahl !== null && stunden[wahl]?.time === h.time ? ' wx-gewaehlt' : ''}`} {...tipp(() => { const k = stunden.findIndex((x) => x.time === h.time); setWahl(k >= 0 && k !== wahl ? k : null); })}><span className="muted">{i === 0 ? 'jetzt' : fmtTime(h.time)}</span><WeatherIcon code={h.code} isDay={h.isDay} size={16} /><b>{fmtNum(h.temp)}°</b><span className="muted wx-risiko" data-nass={h.precipProb >= 50 || undefined}>{h.precipProb} %</span>{solar ? <div className="pvbar"><i style={{ height: `${(pvKw(h.ghi, settings.pvKwp) / maxPv) * 100}%` }} /></div> : null}</div>)}</div>
              <span className="xs faint">{solar ? 'Prozent: Regenrisiko · Balken: Solarstrom-Schätzung' : 'Prozent: Regenrisiko'}</span>
            </Karte>
          ) : null}
          <Karte title="Niederschlag" icon={<IDrop />} right={`${zahl(sumMm, 1)} mm in ${lang ? 48 : 24} h`}><NiederschlagVerlauf key={ansicht} {...gemeinsam} /></Karte>
          <Karte title="Wind" icon={<IWind />}><WindVerlauf key={ansicht} {...gemeinsam} />{stunden.some((h) => h.windDir !== undefined) ? <span className="xs faint">Pfeile: wohin der Wind weht</span> : null}</Karte>
          <Karte title="Luftdruck & Luftfeuchte" icon={<IThermo />}><LuftVerlauf key={ansicht} {...gemeinsam} /></Karte>
          {alerts.length ? <Karte title="Hinweise aus der Vorhersage" icon={<IBolt />}>{alerts.map((al, i) => <div key={i} className="m-row">{al.level === 'warn' ? <IBolt width={18} height={18} style={{ color: '#ffb547', flex: 'none' }} /> : <IInfo width={18} height={18} style={{ flex: 'none' }} />}<div className="col grow" style={{ gap: 1 }}><b className="small">{al.title}</b><span className="xs muted">{al.detail}</span></div></div>)}<span className="xs faint">Einfache Regeln aus der Vorhersage, kein amtlicher Warndienst.</span></Karte> : null}
        </>
      ) : null}

      {hat && reicht && ansicht === 'sonne' ? (
        <>
          <Karte title="Sonne" icon={<ISun />}>
            <Sonnenbogen tag={today} lat={settings.location.lat} jetzt={jetzt} />
            {today ? (
              <div className="m-wx-werte">
                <div className="m-stat"><span><IClock />Tageslicht</span><b>{fmtDuration(today.daylightSec / 60)}</b><small>{morgen ? (() => { const diff = Math.round((morgen.daylightSec - today.daylightSec) / 60); return diff === 0 ? 'morgen gleich lang' : `morgen ${fmtDuration(Math.abs(diff))} ${diff > 0 ? 'länger' : 'kürzer'}`; })() : ''}</small></div>
                <div className="m-stat"><span><ISun />{turn ? turn.label : 'Sonne'}</span><b>{turn ? fmtTime(turn.at) : '–'}</b><small>{turn ? turn.rest : ''}</small></div>
              </div>
            ) : null}
            <UvVerlauf stunden={heuteStunden} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} />
            {today?.uvMax !== undefined ? <span className="xs faint">UV-Index heute höchstens {zahl(today.uvMax, 1)} ({uvLabel(today.uvMax)})</span> : null}
          </Karte>
          {solar ? <Karte title="Solarstrom" icon={<IEnergy />} right="Schätzung">
              <>
                <SolarVerlauf stunden={dreiTage} jetzt={jetzt} aktiv={wahl2} onAktiv={setWahl2} kwp={settings.pvKwp} fenster={fenster} />
                <div className="m-wx-werte">
                  <div className="m-stat"><span><IEnergy />Heute</span><b>≈ {zahl(kwh[heute] ?? 0, 1)} kWh</b><small>{morgen ? `morgen ≈ ${zahl(kwh[morgen.date] ?? 0, 1)} kWh` : ''}</small></div>
                  <div className="m-stat"><span><IClock />Bestes Fenster</span><b>{pv ? `${fmtTime(pv.start)}–${fmtTime(new Date(new Date(pv.end).getTime() + 3600_000))}` : '–'}</b><small>{pv ? `${pv.start.startsWith(heute) ? 'heute' : new Date(pv.start).toLocaleDateString('de-AT', { weekday: 'long' })}, ≈ ${zahl(pv.kwh, 1)} kWh` : 'keines in 48 h'}</small></div>
                </div>
                <span className="xs faint">{pv ? `Fenster für ${queued[0] ? `„${queued[0].name}“ (${fmtDuration(queued[0].estimatedMinutes)})` : `einen ${dur}-h-Druck`}. ` : ''}Anlage {zahl(settings.pvKwp, settings.pvKwp % 1 ? 1 : 0)} kWp × Einstrahlung / 1000 × 0,82.</span>
              </>
          </Karte> : null}
          {settings.pvKwp > 0 ? <Karte title="Solarstrom je Tag" icon={<ICal />} right="kWh"><Saeulen titel="Solarstrom je Tag in Kilowattstunden" tage={tage} heute={heute} werte={je.strom} ton="warm" name="Solarstrom" einheit="kWh" stellen={1} hoehe={84} still="keine Sonne erwartet" aktiv={wahl3} onAktiv={setWahl3} /></Karte> : null}
        </>
      ) : null}

      <Karte title="Die nächsten Tage" icon={<ICal />} right={weather && tage.length ? `Stand ${relTime(weather.fetchedAt, now.getTime())}` : undefined}>
        {tage.length === 0 ? <span className="muted small">Keine Vorhersage verfügbar.</span> : <TageZeilen tage={tage} heute={heute} jetztTemp={cur?.temp} />}
      </Karte>

      {hat && reicht && ansicht === 'tage' ? (
        <>
          <Karte title="Niederschlag je Tag" icon={<IDrop />} right="mm">
            <Saeulen titel="Niederschlag je Tag in Millimetern" tage={tage} heute={heute} werte={je.regen} ton="wasser" name="Niederschlag" einheit="mm" stellen={1} hoehe={84} still="kein Niederschlag erwartet" zeile={je.risiko} aktiv={wahl} onAktiv={setWahl} />
          </Karte>
          <Karte title="Wind je Tag" icon={<IWind />} right="km/h">
            <Saeulen titel="Wind je Tag in Kilometern pro Stunde" tage={tage} heute={heute} werte={je.wind} auf={je.boeen} ton="luft" name="Wind" nameAuf="Böen" einheit="km/h" hoehe={84} zeile={je.richtung}
              leer="Wind und Böen je Tag fehlen in der gespeicherten Vorhersage." aktiv={wahl} onAktiv={setWahl} />
          </Karte>
        </>
      ) : null}
    </>
  );
}
