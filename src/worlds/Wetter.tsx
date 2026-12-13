import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { useNow } from '../lib/time';
import { sunTurn } from '../lib/sun';
import { fmtDayShort, fmtDuration, fmtNum, fmtTime, relTime } from '../lib/format';
import { bestPvWindow, bestHours, comfort, dailyPvKwh, dryWindow, hasPlace, hoursFrom, pvKw, todayDaily, uvLabel, weatherAlerts, wmo } from '../lib/weather';
import { KeinOrt, OrtKnopf } from '../ui/Ort';
import { resolveSeason, SEASON_META, daysUntilNextSeason } from '../lib/season';
import { Weltkopf, Spruchfeld } from '../ui/Felder';
import { PanelColumn, Panel, Stat } from '../ui/Glass';
import { WeatherIcon } from '../ui/WeatherIcon';
import { LuftVerlauf, NiederschlagVerlauf, Saeulen, SolarVerlauf, Sonnenbogen, Spanne, TemperaturVerlauf, UvVerlauf, WindVerlauf, naechteAus, niederschlagSumme, spanneBereich, tagesReihen, windAus, zahl } from '../ui/WetterDiagramme';
import { ISun, IClock, ICal, IEnergy, IRefresh, IWind, IDrop, IThermo, IBolt, IInfo } from '../ui/Icons';

/** The views of the large panel: what was always there (the next 24 hours, now with the temperature as a diagram), and the diagrams of src/ui/WetterDiagramme.tsx. */
type Reiter = 'stunden' | 'regen' | 'wind' | 'tage' | 'sonne';
const REITER: { id: Reiter; label: string; title: string }[] = [
  { id: 'stunden', label: 'Stunden', title: 'Nächste 24 Stunden' }, { id: 'regen', label: 'Temperatur & Regen', title: 'Nächste 48 Stunden' }, { id: 'wind', label: 'Wind & Luft', title: 'Nächste 48 Stunden' },
  { id: 'tage', label: '7 Tage', title: 'Die Woche' }, { id: 'sonne', label: 'Sonne & Strom', title: 'Sonne & Strom' },
];
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function Wetter() {
  const now = useNow(1000);
  const { weather, settings, prints } = useStore(useShallow((s) => ({ weather: s.weather, settings: s.settings, prints: s.prints })));
  const setWeather = useStore((s) => s.setWeather);
  const [sortBy, setSortBy] = useState<'pv' | 'zeit'>('pv');
  const [reiter, setReiter] = useState<Reiter>('stunden');
  // what the mouse points at in the diagrams of a view: diagrams over the same hours or days share one choice
  const [wahl, setWahl] = useState<number | null>(null); const [wahl2, setWahl2] = useState<number | null>(null);
  const zeige = (r: Reiter) => { setReiter(r); setWahl(null); setWahl2(null); };
  const d = weather?.data; const cur = d?.hourly.length ? d.current : undefined; const today = todayDaily(d, now);
  // they follow the clock by the minute, their hours change with the hour (not with every tick of the clock)
  const minute = Math.floor(now.getTime() / 60_000), hour = Math.floor(now.getTime() / 3600_000);
  const hours = useMemo(() => (d?.hourly ?? []).filter((h) => new Date(h.time).getTime() >= now.getTime() - 3600_000).slice(0, 24), [d, hour]); // eslint-disable-line react-hooks/exhaustive-deps
  const maxPv = Math.max(0.01, ...hours.map((h) => pvKw(h.ghi, settings.pvKwp)));
  const queued = prints.filter((p) => p.status === 'wartend');
  const dur = Math.max(2, Math.ceil((queued[0]?.estimatedMinutes ?? 120) / 60));
  const pv = d?.hourly.length ? bestPvWindow(d.hourly, settings.pvKwp, dur, now) : null;
  const dry = d?.hourly.length ? dryWindow(d.hourly, 3, now) : null;
  const best = useMemo(() => { const b = d?.hourly.length ? bestHours(d.hourly, settings.pvKwp, 8, now) : []; return sortBy === 'zeit' ? [...b].sort((a, c) => a.time.localeCompare(c.time)) : b; }, [d, settings.pvKwp, minute, sortBy]); // eslint-disable-line react-hooks/exhaustive-deps
  const alerts = d?.hourly.length ? weatherAlerts(d, now) : [];
  const refresh = () => { if (weather) setWeather({ ...weather, fetchedAt: new Date(0).toISOString() }); };
  const turn = sunTurn(d, now);   // "Sonnenuntergang in …": the same helper as the ring of the Heute island and the card of the day
  const jetzt = useMemo(() => new Date(minute * 60_000), [minute]);
  const heute = dayKey(now);
  const naechte = useMemo(() => naechteAus(d?.daily ?? []), [d]);
  const h24 = useMemo(() => (d?.hourly.length ? hoursFrom(d.hourly, new Date(hour * 3600_000), 25, 1) : []), [d, hour]);
  const h48 = useMemo(() => (d?.hourly.length ? hoursFrom(d.hourly, new Date(hour * 3600_000), 49, 1) : []), [d, hour]);
  const dreiTage = useMemo(() => { const bis = dayKey(new Date(new Date(heute + 'T12:00').getTime() + 2 * 86400_000)); return (d?.hourly ?? []).filter((h) => h.time.slice(0, 10) >= heute && h.time.slice(0, 10) <= bis); }, [d, heute]);
  const heuteStunden = useMemo(() => dreiTage.filter((h) => h.time.startsWith(heute)), [dreiTage, heute]);
  const tage = useMemo(() => (d?.daily ?? []).filter((x) => x.date >= heute).slice(0, 7), [d, heute]);
  const kwh = useMemo(() => dailyPvKwh(d?.hourly ?? [], settings.pvKwp), [d, settings.pvKwp]);
  const je = useMemo(() => tagesReihen(tage, kwh), [tage, kwh]);
  const fenster = useMemo(() => { if (!pv) return null; const von = dreiTage.findIndex((h) => h.time === pv.start), bis = dreiTage.findIndex((h) => h.time === pv.end); return von >= 0 && bis >= von ? { von, bis: bis + 1, text: 'bestes Fenster' } : null; }, [pv?.start, pv?.end, dreiTage]); // eslint-disable-line react-hooks/exhaustive-deps
  const [spLo, spHi] = spanneBereich(d?.daily ?? []);
  const kopf = REITER.find((r) => r.id === reiter)!;
  // no solar plant entered (0 kWp): nothing here speaks of solar power - no bars, no estimate, no best hours by yield
  const solar = settings.pvKwp > 0;
  const jahreszeit = (
    <Panel title={`Jahreszeit · ${SEASON_META[resolveSeason(settings.season, now)].label}`} icon={<ISun />} delay={160} right={<span className="xs faint">noch {daysUntilNextSeason(now)} Tage</span>}>
      <div className="col" style={{ gap: 6 }}>{SEASON_META[resolveSeason(settings.season, now)].tips.map((t) => <span key={t} className="small">• {t}</span>)}</div>
    </Panel>
  );
  // no place chosen yet (a new workshop): one field that says so and leads to the search; the season needs no place
  if (!hasPlace(settings.location)) return (
    <>
      <Weltkopf title="Wetter" sub="Aktuell. Präzise. Lokal." />
      <PanelColumn side="left" top="38%" bottom="2.5%" width="22%">{jahreszeit}</PanelColumn>
      <Panel title="Noch kein Ort gewählt" icon={<ISun />} strong className="panel--haupt wx-haupt wx-ohne-ort" style={{ left: '27%', top: '60%', bottom: '10.5%', width: '43.5%' }} delay={100}>
        <p className="small">Wetter, Tageslicht und Zeitfenster gelten für einen Ort. Such deinen Ort nach Name oder Postleitzahl, oder nimm deinen Standort.</p>
        <KeinOrt text="Danach zeigt diese Welt die Vorhersage für deinen Ort." />
      </Panel>
      <Spruchfeld />
    </>
  );
  const chip = (dx: number, dy: number, icon: React.ReactNode, v: string, l: string, delay: number) => <div className="glass wchip" style={{ left: `calc(50% + ${dx}cqw)`, top: `calc(50% + ${dy}cqw)`, ['--delay' as string]: `${delay}ms` }}>{icon}<b>{v}</b><span className="muted">{l}</span></div>;

  return (
    <>
      <Weltkopf title="Wetter" sub="Aktuell. Präzise. Lokal." />

      {cur ? (
        <>
          {chip(-15.6, -15.2, <IWind />, `${fmtNum(cur.wind)} km/h`, cur.windDir !== undefined ? `Wind ${windAus(cur.windDir)}` : 'Wind', 80)}
          {chip(-12.9, -7.0, <IDrop />, `${cur.humidity} %`, 'Luftfeuchte', 140)}
          {chip(6.8, -19.3, <IThermo />, cur.pressure ? `${fmtNum(cur.pressure)} hPa` : '–', 'Luftdruck', 200)}
          {chip(10.9, -11.1, <ISun />, cur.uv !== undefined ? `UV ${fmtNum(cur.uv, 1)}` : 'UV –', 'UV-Index', 260)}
          {chip(-5.4, -19.3, <IDrop />, `${fmtNum(cur.precip, 1)} mm`, 'Niederschlag', 320)}
        </>
      ) : null}

      <PanelColumn side="left" top="38%" bottom="2.5%" width="22%">
      <Panel title="Aktuell" icon={<ISun />} delay={60}
        foot={<><span className="xs faint">Quelle: Open-Meteo{weather ? ` · ${relTime(weather.fetchedAt, now.getTime())}` : ''}</span><button className="btn btn--sm btn--ghost" style={{ marginLeft: 'auto' }} onClick={refresh} title="Aktualisieren"><IRefresh width={13} height={13} /></button></>}>
        {cur ? (
          <>
            <div className="row"><WeatherIcon code={cur.code} isDay={cur.isDay} size={44} /><div className="col"><b style={{ fontSize: 32, lineHeight: 1 }}>{fmtNum(cur.temp, 1)} °C</b><span className="small muted">{wmo(cur.code).label} · gefühlt {fmtNum(cur.feels)} °C</span></div></div>
            <div className="row small" style={{ gap: 10 }}><span className="pill xs">Wohlfühlfaktor {comfort(cur.temp, cur.humidity)} %</span><span className="muted">Bewölkung {cur.cloud} %</span></div>
            <p className="xs muted"><OrtKnopf name={settings.location.name} /> · Stand {fmtTime(cur.time)}</p>
          </>
        ) : <p className="muted small">{weather?.error ? `Wetter nicht verfügbar (${weather.error}).` : 'Wetter wird geladen …'}</p>}
      </Panel>

      <Panel title="Tageslicht" icon={<IClock />} delay={120}>
        {today ? (
          <>
            <Sonnenbogen tag={today} lat={settings.location.lat} jetzt={jetzt} hoehe={50} />
            {turn ? <p className="small feld-sonne"><ISun width={13} height={13} />{turn.text}</p> : null}
            <div className="grid2"><Stat value={fmtDuration(today.daylightSec / 60)} label="Tageslicht" />{today.uvMax !== undefined ? <Stat value={`UV ${zahl(today.uvMax, 1)}`} label={`höchstens heute · ${uvLabel(today.uvMax)}`} /> : <Stat value={`${fmtNum(today.ghiSum, 1)} MJ/m²`} label="Einstrahlung heute" />}</div>
          </>
        ) : <p className="muted small">–</p>}
      </Panel>
      {jahreszeit}
      </PanelColumn>

      <Panel title={kopf.title} icon={<IClock />} className="panel--haupt wx-haupt" style={{ left: '27%', top: '60%', bottom: '10.5%', width: '43.5%' }} delay={100}
        right={<div className="tabs wx-tabs" role="tablist" aria-label="Ansicht der Diagramme">{REITER.map((r) => <button key={r.id} role="tab" aria-selected={reiter === r.id} className={reiter === r.id ? 'on' : ''} onClick={() => zeige(r.id)}>{r.id === 'sonne' && !solar ? 'Sonne' : r.label}</button>)}</div>}>
        {!hours.length ? <p className="muted small">{weather?.error ? 'Die Wetterdaten sind gerade nicht erreichbar. Ein neuer Versuch folgt automatisch in wenigen Minuten.' : 'Wetter wird geladen …'}</p> : null}
        {hours.length && reiter === 'stunden' ? (
          <>
            <div className="wx-zelle wx-zelle--stunden"><span className="xs faint wx-notiz">{solar ? `Kacheln: Regenrisiko in % · Balken: Solarstrom-Schätzung (${settings.pvKwp} kWp)` : 'Kacheln: Regenrisiko in %'}</span><TemperaturVerlauf stunden={h24} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} naechte={naechte} hoehe={56} /></div>
        <div className="hours">
          {hours.map((h, i) => (
            <div key={h.time} className={`hour${i === 0 ? ' now' : ''}${reiter === 'stunden' && wahl !== null && h24[wahl]?.time === h.time ? ' wx-gewaehlt' : ''}`} onMouseEnter={() => { const k = h24.findIndex((x) => x.time === h.time); if (k >= 0) setWahl(k); }} onMouseLeave={() => setWahl(null)} title={`${wmo(h.code).label}, ${h.precipProb} % Regen${solar ? `, ${fmtNum(pvKw(h.ghi, settings.pvKwp), 1)} kW PV (Schätzung)` : ''}`}>
              <span className="muted">{i === 0 ? 'jetzt' : fmtTime(h.time)}</span>
              <WeatherIcon code={h.code} isDay={h.isDay} size={18} />
              <b>{fmtNum(h.temp)}°</b>
              <span className="muted" style={{ color: h.precipProb >= 50 ? '#9fd4ff' : undefined }}>{h.precipProb} %</span>
              {solar ? <div className="pvbar"><i style={{ height: `${(pvKw(h.ghi, settings.pvKwp) / maxPv) * 100}%` }} /></div> : null}
            </div>
          ))}
        </div>
          </>
        ) : null}
        {hours.length && reiter === 'regen' ? (
          <div className="wx-raster wx-raster--2">
            <div className="wx-zelle"><h4>Temperatur</h4><TemperaturVerlauf stunden={h48} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} naechte={naechte} hoehe={140} /></div>
            <div className="wx-zelle"><h4>Niederschlag<span>{zahl(niederschlagSumme(h48.slice(1)), 1)} mm in 48 h</span></h4><NiederschlagVerlauf stunden={h48} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} naechte={naechte} hoehe={62} /></div>
          </div>
        ) : null}
        {hours.length && reiter === 'wind' ? (
          <div className="wx-raster wx-raster--2">
            <div className="wx-zelle"><h4>Wind<span>Pfeile: wohin der Wind weht</span></h4><WindVerlauf stunden={h48} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} naechte={naechte} hoehe={112} /></div>
            <div className="wx-zelle"><h4>Luftdruck & Luftfeuchte</h4><LuftVerlauf stunden={h48} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} naechte={naechte} hoehe={56} /></div>
          </div>
        ) : null}
        {hours.length && reiter === 'tage' ? (
          <div className={`wx-raster ${solar ? 'wx-raster--3' : 'wx-raster--2'}`}>
            <div className="wx-zelle"><h4>Niederschlag<span>mm je Tag</span></h4><Saeulen titel="Niederschlag je Tag in Millimetern" tage={tage} heute={heute} werte={je.regen} ton="wasser" name="Niederschlag" einheit="mm" stellen={1} hoehe={116} still="kein Niederschlag erwartet" zeile={je.risiko} aktiv={wahl} onAktiv={setWahl} /></div>
            <div className="wx-zelle"><h4>Wind<span>km/h, Tagesmaximum</span></h4><Saeulen titel="Wind je Tag in Kilometern pro Stunde" tage={tage} heute={heute} werte={je.wind} auf={je.boeen} ton="luft" name="Wind" nameAuf="Böen" einheit="km/h" hoehe={116} zeile={je.richtung}
              leer="Wind und Böen je Tag fehlen in der gespeicherten Vorhersage." aktiv={wahl} onAktiv={setWahl} /></div>
            {solar ? <div className="wx-zelle"><h4>Solarstrom<span>kWh je Tag, Schätzung</span></h4><Saeulen titel="Solarstrom je Tag in Kilowattstunden" tage={tage} heute={heute} werte={je.strom} ton="warm" name="Solarstrom" einheit="kWh" stellen={1} hoehe={116} still="keine Sonne erwartet" aktiv={wahl} onAktiv={setWahl} /></div> : null}
          </div>
        ) : null}
        {hours.length && reiter === 'sonne' ? (
          <div className={`wx-raster ${solar ? 'wx-raster--21' : ''}`}>
            {solar ? <div className="wx-zelle"><h4>Solarstrom<span>Schätzung · {settings.pvKwp} kWp × Einstrahlung / 1000 × 0,82</span></h4><SolarVerlauf stunden={dreiTage} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} kwp={settings.pvKwp} fenster={fenster} hoehe={128} /></div> : null}
            <div className="wx-zelle"><h4>UV-Index heute{today?.uvMax !== undefined ? <span>höchstens {zahl(today.uvMax, 1)} · {uvLabel(today.uvMax)}</span> : null}</h4><UvVerlauf stunden={heuteStunden} jetzt={jetzt} aktiv={wahl2} onAktiv={setWahl2} hoehe={142} /></div>
          </div>
        ) : null}
      </Panel>

      <PanelColumn side="right" top="38%" bottom="2.5%" width="24%">
      <Panel title="7 Tage" icon={<ICal />} delay={140}>
        {!(d?.daily ?? []).length ? <p className="muted small">{weather?.error ? 'Keine Vorhersage verfügbar.' : 'Wird geladen …'}</p> : null}
        <div className="days days--spanne">
          {(d?.daily ?? []).map((day, i) => <div key={day.date}><span className="muted">{i === 0 ? 'Heute' : fmtDayShort(day.date)}</span><WeatherIcon code={day.code} size={18} /><span className="xs muted ellipsis">{wmo(day.code).label}</span><span className="muted wx-grad">{zahl(day.tmin)}°</span><Spanne tmin={day.tmin} tmax={day.tmax} lo={spLo} hi={spHi} jetzt={day.date === heute ? cur?.temp : undefined} /><b className="wx-grad">{zahl(day.tmax)}°</b><span className="xs muted" style={{ textAlign: 'right' }}>{fmtNum(day.precipSum, 1)} mm</span></div>)}
        </div>
      </Panel>

      <Panel title={solar ? 'Beste Stunden & Zeitfenster' : 'Zeitfenster & Hinweise'} icon={<IEnergy />} right={!solar ? undefined : <div className="tabs" style={{ padding: 2 }}><button aria-pressed={sortBy === 'pv'} className={sortBy === 'pv' ? 'on' : ''} style={{ padding: '2px 8px' }} onClick={() => setSortBy('pv')}>nach PV</button><button aria-pressed={sortBy === 'zeit'} className={sortBy === 'zeit' ? 'on' : ''} style={{ padding: '2px 8px' }} onClick={() => setSortBy('zeit')}>nach Zeit</button></div>} delay={200}>
        {!solar ? null : best.length ? <div className="pills">{best.map((h) => <span key={h.time} className={`pill xs ${h.q === 'sehr gut' ? 'pill--ok' : h.q === 'gut' ? 'pill--acc' : ''}`} title={h.q}>{fmtDayShort(h.time)} {fmtTime(h.time)} · {fmtNum(h.kw, 1)} kW</span>)}</div> : <p className="small muted">Keine geeigneten Stunden (≥ 0,5 kW, ≤ 60 % Regen) in 48 h.</p>}
        {pv ? <div className="col" style={{ gap: 2 }}><b className="small">Druck mit Solarstrom</b><span className="small">{fmtTime(pv.start)}–{fmtTime(new Date(new Date(pv.end).getTime() + 3600_000))} Uhr ({fmtDayShort(pv.start)}), ≈ {fmtNum(pv.kwh, 1)} kWh</span><span className="xs muted">für {queued[0] ? `„${queued[0].name}“ (${fmtDuration(queued[0].estimatedMinutes)})` : `einen ${dur}-h-Druck`}, gesamte Druckdauer berücksichtigt</span></div> : null}
        {dry ? <div className="col" style={{ gap: 2 }}><b className="small">Trocken & windstill für Außenarbeit</b><span className="small">{fmtDayShort(dry.start)} {fmtTime(dry.start)}–{fmtTime(new Date(new Date(dry.end).getTime() + 3600_000))} Uhr</span></div> : null}
        {alerts.map((al, i) => <div key={i} className={`alert ${al.level}`}>{al.level === 'warn' ? <IBolt width={16} height={16} style={{ color: '#ffb547', flex: 'none' }} /> : <IInfo width={16} height={16} style={{ flex: 'none' }} />}<div className="col" style={{ gap: 0 }}><b className="small">{al.title}</b><span className="xs muted">{al.detail}</span></div></div>)}
        {solar ? <span className="pill pill--warn xs" style={{ alignSelf: 'flex-start' }}>PV = kWp × Einstrahlung / 1000 × 0,82 · Schätzung</span> : !dry && !alerts.length ? <p className="small muted">{cur ? 'Kein trockenes, ruhiges Fenster in Sicht.' : '–'}</p> : null}
      </Panel>
      </PanelColumn>
      <Spruchfeld />
    </>
  );
}
