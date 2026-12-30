import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { useNow } from '../lib/time';
import { sunTurn } from '../lib/sun';
import { fmtDayShort, fmtDuration, fmtNum, fmtTime } from '../lib/format';
import { DRAUSSEN, dailyPvKwh, drinnen, dryWindow, hasPlace, hoursFrom, pvKw, tagWort, taupunkt, todayDaily, uvLabel, weatherAlerts, wmo, type WeatherAlert } from '../lib/weather';
import { besteSpannen, jetztWerte, naechsterRegen, solarQuelle, spanneText, standZeile, wettersatz } from '../lib/wetterlage';
import { useWetterLaeuft } from '../lib/wetterlauf';
import { Solarplan, useSolarplan, solarZeit, share } from '../ui/Solarplan';
import { KeinOrt, OrtKnopf } from '../ui/Ort';
import { resolveSeason, SEASON_META, daysUntilNextSeason } from '../lib/season';
import { Weltkopf, Spruchfeld } from '../ui/Felder';
import { PanelColumn, Panel, Stat } from '../ui/Glass';
import { WeatherIcon } from '../ui/WeatherIcon';
import { reiterTasten } from '../ui/reiterTasten';
import { LuftVerlauf, NiederschlagVerlauf, RECHTS, Saeulen, SolarVerlauf, Sonnenbogen, Spanne, TemperaturVerlauf, UvVerlauf, WindVerlauf, naechteAus, niederschlagSumme, spanneBereich, tagesReihen, windAus, zahl } from '../ui/WetterDiagramme';
import { ISun, IClock, ICal, IEnergy, IRefresh, IWind, IDrop, IThermo, IBolt, IInfo } from '../ui/Icons';

/** The views of the large panel: what was always there (the next 24 hours, now with the temperature as a diagram), and the diagrams of src/ui/WetterDiagramme.tsx. */
type Reiter = 'stunden' | 'regen' | 'wind' | 'tage' | 'sonne';
const REITER: { id: Reiter; label: string; title: string }[] = [
  { id: 'stunden', label: 'Stunden', title: 'Nächste 24 Stunden' }, { id: 'regen', label: 'Temperatur & Regen', title: 'Nächste 48 Stunden' }, { id: 'wind', label: 'Wind & Luft', title: 'Nächste 48 Stunden' },
  { id: 'tage', label: '7 Tage', title: 'Die Woche' }, { id: 'sonne', label: 'Sonne & Strom', title: 'Sonne & Strom' },
];
const REITER_IDS = REITER.map((r) => r.id);
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** The axis margin of the temperature curve over the hour tiles: both stand on one grid (tile i under point i). */
const LINKS = 34;

/** The sign of a hint: a bolt for a warning, an "i" for a note. Colours come from the look (light and dark tone). */
function HinweisZeichen({ level, size = 16 }: { level: WeatherAlert['level']; size?: number }) {
  return level === 'warn' ? <IBolt width={size} height={size} style={{ color: 'var(--wx-blitz, #ffb547)', flex: 'none' }} /> : <IInfo width={size} height={size} style={{ color: 'var(--wx-regen, #7cc6ff)', flex: 'none' }} />;
}

export function Wetter() {
  const now = useNow('minute');   // (Runde 3, T9) nothing here shows seconds: 113 component runs a second went into the same picture
  const { weather, settings } = useStore(useShallow((s) => ({ weather: s.weather, settings: s.settings })));
  const setWeather = useStore((s) => s.setWeather);
  const laeuft = useWetterLaeuft();
  const [reiter, setReiter] = useState<Reiter>('stunden');
  // what the mouse points at in the diagrams of a view: diagrams over the same hours or days share one choice
  const [wahl, setWahl] = useState<number | null>(null); const [wahl2, setWahl2] = useState<number | null>(null);
  const zeige = (r: Reiter) => { setReiter(r); setWahl(null); setWahl2(null); };
  const d = weather?.data; const today = todayDaily(d, now);
  // they follow the clock by the minute, their hours change with the hour (not with every tick of the clock)
  const minute = Math.floor(now.getTime() / 60_000), hour = Math.floor(now.getTime() / 3600_000);
  const jetzt = useMemo(() => new Date(minute * 60_000), [minute]);
  // the weather right now: measured while fresh, else the running hour of the stored forecast (and it says so), never an old value as the present
  const cur = useMemo(() => jetztWerte(d, jetzt), [d, jetzt]);
  // the 24 hours from the running one: the tiles AND the curve over them (one grid)
  const hours = useMemo(() => (d?.hourly.length ? hoursFrom(d.hourly, new Date(hour * 3600_000), 24, 0) : []), [d, hour]);
  const reicht = hours.length >= 2;   // the stored forecast still reaches now
  const maxPv = Math.max(0.01, ...hours.map((h) => pvKw(h.ghi, settings.pvKwp)));
  const dry = useMemo(() => (reicht && d ? dryWindow(d.hourly, 3, jetzt) : null), [d, jetzt, reicht]);
  const spannen = useMemo(() => (reicht && d ? besteSpannen(d.hourly, settings.pvKwp, jetzt) : []), [d, settings.pvKwp, jetzt, reicht]);
  const alerts = useMemo(() => (reicht && d ? weatherAlerts(d, jetzt) : []), [d, jetzt, reicht]);
  const satz = useMemo(() => wettersatz(d, jetzt), [d, jetzt]);
  const regen = useMemo(() => (reicht && d ? naechsterRegen(d.hourly, jetzt) : undefined), [d, jetzt, reicht]);
  const refresh = () => { if (weather && !laeuft) setWeather({ ...weather, fetchedAt: new Date(0).toISOString() }); };
  const turn = sunTurn(d, now);   // "Sonnenuntergang in …": the same helper as the ring of the Heute island and the card of the day
  const heute = dayKey(now);
  const naechte = useMemo(() => naechteAus(d?.daily ?? []), [d]);
  const h48 = useMemo(() => (d?.hourly.length ? hoursFrom(d.hourly, new Date(hour * 3600_000), 49, 1) : []), [d, hour]);
  const dreiTage = useMemo(() => { const bis = dayKey(new Date(new Date(heute + 'T12:00').getTime() + 2 * 86400_000)); return (d?.hourly ?? []).filter((h) => h.time.slice(0, 10) >= heute && h.time.slice(0, 10) <= bis); }, [d, heute]);
  const heuteStunden = useMemo(() => dreiTage.filter((h) => h.time.startsWith(heute)), [dreiTage, heute]);
  const tage = useMemo(() => (d?.daily ?? []).filter((x) => x.date >= heute).slice(0, 7), [d, heute]);
  const kwh = useMemo(() => dailyPvKwh(d?.hourly ?? [], settings.pvKwp), [d, settings.pvKwp]);
  const je = useMemo(() => tagesReihen(tage, kwh), [tage, kwh]);
  const plan = useSolarplan(now, dreiTage);
  const fenster = plan.result.best?.mark;
  const [spLo, spHi] = spanneBereich(tage);
  // no solar plant entered (0 kWp): nothing here speaks of solar power - no bars, no estimate, no best hours by yield
  const solar = !!plan.preset;
  const kopf = REITER.find((r) => r.id === reiter)!;
  const morgen = today && d ? d.daily[d.daily.indexOf(today) + 1] : undefined;
  // a hint leads to its hour in the diagrams (storm: wind, damp air: humidity, rain: rain), a hint of a day to the week
  const zuHinweis = (al: WeatherAlert) => {
    const k = al.at ? h48.findIndex((x) => x.time === al.at) : -1;
    if (k < 0) { zeige('tage'); return; }
    setReiter(al.kind === 'regen' ? 'regen' : 'wind'); setWahl(k); setWahl2(null);
  };
  const stand = standZeile(weather, now, laeuft);
  const laedt = laeuft || !weather;   // nothing there yet and a request on its way: say that, and nothing else
  const jahreszeit = (
    <Panel title={`Jahreszeit · ${SEASON_META[resolveSeason(settings.season, now)].label}`} icon={<ISun />} delay={160} right={<span className="xs faint">noch {daysUntilNextSeason(now)} Tage</span>}>
      <div className="col wx-tipps">{SEASON_META[resolveSeason(settings.season, now)].tips.map((t) => <span key={t} className="small">• {t}</span>)}</div>
    </Panel>
  );
  // no place chosen yet (a new workshop): one field that says so and leads to the search; the season needs no place
  if (!hasPlace(settings.location)) return (
    <>
      <Weltkopf title="Wetter" sub="Aktuell. Präzise. Lokal." />
      <PanelColumn side="left" top="36.5%" bottom="2.5%" width="22%">{jahreszeit}</PanelColumn>
      <Panel title="Noch kein Ort gewählt" icon={<ISun />} strong className="panel--haupt wx-ohne-ort" style={{ left: '27%', top: '60%', width: '43.5%' }} delay={100}>
        <p className="small">Wetter, Tageslicht und Zeitfenster gelten für einen Ort. Such deinen Ort nach Name oder Postleitzahl, oder nimm deinen Standort.</p>
        <KeinOrt text="Danach zeigt diese Welt die Vorhersage für deinen Ort." />
      </Panel>
      <Spruchfeld />
    </>
  );
  const chip = (dx: number, dy: number, icon: React.ReactNode, v: string, l: string, delay: number) => <div className="glass wchip" style={{ left: `calc(50% + ${dx}cqw)`, top: `calc(50% + ${dy}cqw)`, ['--delay' as string]: `${delay}ms` }}>{icon}<b>{v}</b><span className="muted">{l}</span></div>;

  // the signs around the island: each says something or stays away. By night the next sunrise instead of "UV 0,0",
  // on a dry day when the rain comes (or that none is in sight) instead of "0,0 mm".
  const uvChip = cur && cur.isDay && cur.uv !== undefined && cur.uv >= 0.5 ? chip(10.9, -11.1, <ISun />, `UV ${zahl(cur.uv, 1)}`, `UV-Index · ${uvLabel(cur.uv)}`, 260)
    : turn ? chip(10.9, -11.1, <ISun />, fmtTime(turn.at), turn.label, 260) : null;
  const letzter = d?.hourly[d.hourly.length - 1];
  const regenChip = !cur ? null : cur.art === 'gemessen' && cur.precip > 0 ? chip(-5.4, -19.3, <IDrop />, `${zahl(cur.precip, 1)} mm`, 'Niederschlag', 320)
    : regen ? chip(-5.4, -19.3, <IDrop />, new Date(regen.time).getTime() <= jetzt.getTime() ? 'Regen' : `${new Date(regen.time).getHours()} Uhr`, new Date(regen.time).getTime() <= jetzt.getTime() ? 'in dieser Stunde' : `Regen ab ${tagWort(regen.time, jetzt)}`, 320)
    : letzter ? chip(-5.4, -19.3, <IDrop />, 'trocken', `bis ${tagWort(letzter.time, jetzt)}`, 320) : null;
  const warn = alerts[0];
  const ohneDaten = <p className="muted small">{laedt ? 'Wetter wird geladen …' : `Wetter nicht verfügbar${weather?.error ? `: ${weather.error}` : ''}. Ein neuer Versuch folgt in wenigen Minuten.`}</p>;
  const veraltet = <p className="muted small">Die gespeicherte Vorhersage reicht nicht mehr bis jetzt. Neue Werte kommen, sobald der Wetterdienst wieder erreichbar ist.</p>;

  return (
    <>
      <Weltkopf title="Wetter" sub={satz ?? `Vorhersage für ${settings.location.name.split(',')[0]}`} className="wx-kopf" />

      {cur ? (
        <>
          {chip(-15.6, -15.2, <IWind />, `${fmtNum(cur.wind)} km/h`, cur.windDir !== undefined ? `Wind ${windAus(cur.windDir)}` : 'Wind', 80)}
          {cur.humidity !== undefined ? chip(-12.9, -7.0, <IDrop />, `${zahl(cur.humidity)} %`, 'Luftfeuchte draußen', 140) : null}
          {cur.pressure !== undefined ? chip(6.8, -19.3, <IThermo />, `${zahl(cur.pressure)} hPa`, 'Luftdruck', 200) : null}
          {uvChip}
          {regenChip}
        </>
      ) : null}

      <PanelColumn side="left" top="36.5%" bottom="2.5%" width="22%">
      <Panel title={cur?.art === 'vorhersage' ? 'Jetzt laut Vorhersage' : 'Aktuell'} icon={<ISun />} delay={60} className="wx-aktuell">
        {cur ? (
          <>
            <div className="row"><WeatherIcon code={cur.code} isDay={cur.isDay} size={44} /><div className="col"><b style={{ fontSize: 32, lineHeight: 1 }}>{fmtNum(cur.temp, 1)} °C</b><span className="small muted">{wmo(cur.code).label}{cur.feels !== undefined ? ` · gefühlt ${fmtNum(cur.feels)} °C` : ''}</span></div></div>
            {cur.humidity !== undefined ? <p className="xs muted wx-luft" title="Der Taupunkt sagt, wie viel Wasser die Luft trägt. Dieselbe Luft hat in einem 20 °C warmen Raum die genannte Luftfeuchte.">Taupunkt {zahl(taupunkt(cur.temp, cur.humidity))} °C · bei 20 °C drinnen {zahl(drinnen(cur.temp, cur.humidity))} % · Wolken {zahl(cur.cloud)} %</p> : <p className="xs muted wx-luft">Bewölkung {fmtNum(cur.cloud)} %</p>}
            {warn ? <button type="button" className={`wx-warnzeile wx-warnzeile--${warn.level}`} onClick={() => zuHinweis(warn)} title={`${warn.title}: ${warn.detail}`}><HinweisZeichen level={warn.level} size={14} /><span className="ellipsis"><b>{warn.title}</b> {warn.detail}</span>{alerts.length > 1 ? <span className="xs faint">+{alerts.length - 1}</span> : null}</button> : null}
          </>
        ) : !d?.hourly.length ? ohneDaten : veraltet}
        {/* where and when the values are from, and the way to ask again: one line, so the column keeps its room for the season */}
        <div className="wx-standzeile">
          <span className={`xs wx-stand${d?.hourly.length && weather?.error && !laeuft ? ' wx-stand--weg' : ' muted'}`}><OrtKnopf name={settings.location.name} kurz />{d?.hourly.length && stand ? ` · ${stand}` : ''}{weather?.error && !laeuft ? '' : ' · Open-Meteo'}</span>
          <button className={`btn btn--sm btn--ghost wx-neu${laeuft ? ' wx-neu--laeuft' : ''}`} onClick={refresh} disabled={laeuft || !weather} aria-busy={laeuft} title={laeuft ? 'Wetter wird geholt …' : 'Aktualisieren'} aria-label={laeuft ? 'Wetter wird geholt' : 'Wetter aktualisieren'}><IRefresh width={13} height={13} /></button>
        </div>
      </Panel>

      <Panel title="Tageslicht" icon={<IClock />} delay={120}>
        {today ? (
          <>
            {reiter === 'sonne' && !solar && reicht ? null : <Sonnenbogen tag={today} lat={settings.location.lat} jetzt={jetzt} hoehe={40} />}
            {turn ? <p className="small feld-sonne"><ISun width={13} height={13} />{turn.text}</p> : null}
            <div className="grid2"><Stat value={fmtDuration(today.daylightSec / 60)} label="Tageslicht" />{today.uvMax !== undefined ? <Stat value={`UV ${zahl(today.uvMax, 1)}`} label={`höchstens heute · ${uvLabel(today.uvMax)}`} /> : <Stat value={`${fmtNum(today.ghiSum, 1)} MJ/m²`} label="Einstrahlung heute" />}</div>
          </>
        ) : <p className="muted small">{d?.daily.length ? 'Für heute liegt kein Tageslicht in der gespeicherten Vorhersage.' : laedt ? 'Wird geladen …' : '–'}</p>}
      </Panel>
      {jahreszeit}
      </PanelColumn>

      <Panel title={reiter === 'sonne' && !solar ? 'Sonne' : kopf.title} icon={<IClock />} className="panel--haupt wx-haupt" style={{ left: '27%', top: '58%', bottom: '10.5%', width: '43.5%' }} delay={100}
        right={<div className="tabs wx-tabs" role="tablist" aria-label="Ansicht der Diagramme" onKeyDown={reiterTasten(REITER_IDS, reiter, zeige)}>{REITER.map((r) => <button key={r.id} role="tab" aria-selected={reiter === r.id} tabIndex={reiter === r.id ? 0 : -1} className={reiter === r.id ? 'on' : ''} onClick={() => zeige(r.id)}>{r.id === 'sonne' && !solar ? 'Sonne' : r.label}</button>)}</div>}>
        {!d?.hourly.length ? ohneDaten : !reicht ? veraltet : null}
        {reicht && reiter === 'stunden' ? (
          <>
            <div className="wx-zelle wx-zelle--stunden"><span className="xs faint wx-notiz">{solar ? `Kacheln: Regenrisiko der Stunde · Balken: Solarstrom-Schätzung (${zahl(settings.pvKwp, settings.pvKwp % 1 ? 1 : 0)} kWp)` : 'Kacheln: Regenrisiko der Stunde'}</span><TemperaturVerlauf stunden={hours} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} naechte={naechte} hoehe={56} links={LINKS} /></div>
            <div className="hours wx-kacheln" style={{ gridTemplateColumns: `repeat(${hours.length}, minmax(0, 1fr))`, paddingLeft: LINKS, paddingRight: RECHTS }}>
              {hours.map((h, i) => (
                <div key={h.time} className={`hour${i === 0 ? ' now' : ''}${wahl === i ? ' wx-gewaehlt' : ''}`} onMouseEnter={() => setWahl(i)} onMouseLeave={() => setWahl(null)} title={`${fmtTime(h.time)} bis ${fmtTime(new Date(new Date(h.time).getTime() + 3600_000))}: ${wmo(h.code).label}, ${h.precipProb} % Regenrisiko${h.precip >= 0.1 ? `, ${zahl(h.precip, 1)} mm` : ''}${solar ? `, ${fmtNum(pvKw(h.ghi, settings.pvKwp), 1)} kW Solarstrom (Schätzung)` : ''}`}>
                  <span className="muted">{i === 0 ? 'jetzt' : fmtTime(h.time).slice(0, 2)}</span>
                  <WeatherIcon code={h.code} isDay={h.isDay} size={18} />
                  <b>{fmtNum(h.temp)}°</b>
                  <span className="muted wx-risiko" data-nass={h.precipProb >= 50 || undefined}>{h.precipProb}{'\u202f'}%</span>
                  {solar ? <div className="pvbar"><i style={{ height: `${(pvKw(h.ghi, settings.pvKwp) / maxPv) * 100}%` }} /></div> : null}
                </div>
              ))}
            </div>
          </>
        ) : null}
        {reicht && reiter === 'regen' ? (
          <div className="wx-raster wx-raster--2">
            <div className="wx-zelle"><h4>Temperatur</h4><TemperaturVerlauf stunden={h48} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} naechte={naechte} hoehe={140} /></div>
            <div className="wx-zelle"><h4>Niederschlag<span>{zahl(niederschlagSumme(h48.slice(1)), 1)} mm in 48 h</span></h4><NiederschlagVerlauf stunden={h48} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} naechte={naechte} hoehe={62} /></div>
          </div>
        ) : null}
        {reicht && reiter === 'wind' ? (
          <div className="wx-raster wx-raster--2">
            <div className="wx-zelle"><h4>Wind<span>Pfeile: wohin der Wind weht</span></h4><WindVerlauf stunden={h48} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} naechte={naechte} hoehe={112} /></div>
            <div className="wx-zelle"><h4>Luftdruck & Luftfeuchte</h4><LuftVerlauf stunden={h48} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} naechte={naechte} hoehe={56} /></div>
          </div>
        ) : null}
        {reicht && reiter === 'tage' ? (
          <div className={`wx-raster ${solar ? 'wx-raster--3' : 'wx-raster--2'}`}>
            <div className="wx-zelle"><h4>Niederschlag<span>mm je Tag</span></h4><Saeulen titel="Niederschlag je Tag in Millimetern" tage={tage} heute={heute} werte={je.regen} ton="wasser" name="Niederschlag" einheit="mm" stellen={1} hoehe={116} still="kein Niederschlag erwartet" zeile={je.risiko} aktiv={wahl} onAktiv={setWahl} /></div>
            <div className="wx-zelle"><h4>Wind<span>km/h, Tagesmaximum</span></h4><Saeulen titel="Wind je Tag in Kilometern pro Stunde" tage={tage} heute={heute} werte={je.wind} auf={je.boeen} ton="luft" name="Wind" nameAuf="Böen" einheit="km/h" hoehe={116} zeile={je.richtung}
              leer="Wind und Böen je Tag fehlen in der gespeicherten Vorhersage." aktiv={wahl} onAktiv={setWahl} /></div>
            {solar ? <div className="wx-zelle"><h4>Solarstrom<span>kWh je Tag, Schätzung</span></h4><Saeulen titel="Solarstrom je Tag in Kilowattstunden" tage={tage} heute={heute} werte={je.strom} ton="warm" name="Solarstrom" einheit="kWh" stellen={1} hoehe={116} still="keine Sonne erwartet" aktiv={wahl} onAktiv={setWahl} /></div> : null}
          </div>
        ) : null}
        {reicht && reiter === 'sonne' && solar ? (
          <div className="wx-raster wx-raster--21">
            <div className="wx-zelle"><h4>Solarstrom<span>Schätzung · {zahl(settings.pvKwp, settings.pvKwp % 1 ? 1 : 0)} kWp × Einstrahlung / 1000 × 0,82</span></h4><SolarVerlauf stunden={dreiTage} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} kwp={settings.pvKwp} fenster={fenster} hoehe={128} /></div>
            <div className="wx-zelle"><h4>UV-Index heute{today?.uvMax !== undefined ? <span>höchstens {zahl(today.uvMax, 1)} · {uvLabel(today.uvMax)}</span> : null}</h4><UvVerlauf stunden={heuteStunden} jetzt={jetzt} aktiv={wahl2} onAktiv={setWahl2} hoehe={142} /></div>
          </div>
        ) : null}
        {reicht && reiter === 'sonne' && !solar ? (
          // without a solar plant this view is the sun itself: its way over the day, large, beside the UV index
          <div className="wx-raster wx-raster--2">
            <div className="wx-zelle"><h4>Sonnenbogen{today && morgen ? <span>{(() => { const diff = Math.round((morgen.daylightSec - today.daylightSec) / 60); return diff === 0 ? 'morgen gleich lang hell' : `morgen ${fmtDuration(Math.abs(diff))} ${diff > 0 ? 'länger' : 'kürzer'} hell`; })()}</span> : null}</h4><Sonnenbogen tag={today} lat={settings.location.lat} jetzt={jetzt} hoehe={104} /></div>
            <div className="wx-zelle"><h4>UV-Index heute{today?.uvMax !== undefined ? <span>höchstens {zahl(today.uvMax, 1)} · {uvLabel(today.uvMax)}</span> : null}</h4><UvVerlauf stunden={heuteStunden} jetzt={jetzt} aktiv={wahl2} onAktiv={setWahl2} hoehe={142} /></div>
          </div>
        ) : null}
      </Panel>

      <PanelColumn side="right" top="38%" bottom="2.5%" width="24%">
      <Panel title="7 Tage" icon={<ICal />} delay={140}>
        {!tage.length ? <p className="muted small">{d?.daily.length ? 'Die gespeicherte Vorhersage reicht nicht mehr bis heute.' : laedt ? 'Wird geladen …' : 'Keine Vorhersage: Der Wetterdienst ist nicht erreichbar.'}</p> : null}
        <div className="days days--spanne">
          {tage.map((day) => <div key={day.date}><span className="muted">{day.date === heute ? 'Heute' : fmtDayShort(day.date)}</span><WeatherIcon code={day.code} size={18} /><span className="xs muted ellipsis">{wmo(day.code).label}</span><span className="muted wx-grad">{zahl(day.tmin)}°</span><Spanne tmin={day.tmin} tmax={day.tmax} lo={spLo} hi={spHi} jetzt={day.date === heute ? cur?.temp : undefined} /><b className="wx-grad">{zahl(day.tmax)}°</b><span className="xs muted" style={{ textAlign: 'right' }}>{fmtNum(day.precipSum, 1)} mm</span></div>)}
        </div>
      </Panel>

      {solar && reiter === 'sonne' && reicht ? (
        <Panel title="Solarplanung" icon={<IEnergy />} className="solarplan-panel" delay={200}>
          <Solarplan plan={plan} />
        </Panel>
      ) : (
      <Panel title={solar ? 'Sonne nutzen & Zeitfenster' : 'Zeitfenster & Hinweise'} icon={<IEnergy />} className="wx-fenster-panel" delay={200} right={alerts.length ? <span className="xs faint" title="Einfache Regeln aus der Vorhersage, kein amtlicher Warndienst.">kein Warndienst</span> : undefined}>
        {!reicht ? <p className="small muted">{!d?.hourly.length && laedt ? 'Wird geladen …' : 'Zeitfenster und Hinweise kommen mit der nächsten Vorhersage.'}</p> : (
          <>
            {solar ? <div className="solarplan__zeile">
              <span className="xs wx-druckfenster">{plan.result.best ? <><b>{solarQuelle(!!plan.custom, plan.preset)}</b> · {solarZeit(plan.result.best.start, plan.result.best.end, plan.now).replace(/^Heute/, 'heute')} · {share(plan.result.best.usableWh, plan.result.best.demandWh)} Sonne</> : plan.result.problem}</span>
              <button type="button" className="btn btn--sm" onClick={() => zeige('sonne')}>Solarfenster planen</button>
            </div> : null}
            {!solar ? null : spannen.length ? <div className="wx-spannen">{spannen.slice(0, 3).map((sp) => <span key={sp.start} className={`pill xs ${sp.q === 'sehr gut' ? 'pill--ok' : sp.q === 'gut' ? 'pill--acc' : ''}`} title={`Solarstrom ${sp.q} (Schätzung: kWp × Einstrahlung / 1000 × 0,82)`}>{spanneText(sp, jetzt)}</span>)}</div> : <p className="small muted">In den nächsten 48 Stunden bringt die Sonne keine Stunde mit mindestens 0,5 kW ohne Regen.</p>}
            {dry ? <p className="small wx-draussen" title={`Mindestens 3 Stunden bei Tageslicht: kein Regen, ab ${DRAUSSEN.temp} °C, höchstens ${DRAUSSEN.humidity} % Luftfeuchte, Wind unter ${DRAUSSEN.wind} km/h`}><b>Draußen arbeiten:</b> {tagWort(dry.start, jetzt)} {new Date(dry.start).getHours()}–{new Date(dry.end).getHours() + 1} Uhr trocken, mild und ruhig</p> : <p className="small muted wx-draussen">Draußen arbeiten: kein trockenes, mildes und ruhiges Fenster in Sicht.</p>}
            {alerts.map((al) => <button type="button" key={al.kind} className={`alert ${al.level} wx-hinweis`} onClick={() => zuHinweis(al)}><HinweisZeichen level={al.level} /><span className="col" style={{ gap: 0 }}><b className="small">{al.title}</b><span className="xs muted">{al.detail}</span></span></button>)}
          </>
        )}
      </Panel>
      )}
      </PanelColumn>
      <Spruchfeld />
    </>
  );
}
