import { tipp } from '../ui/tipp';
import { useId, useMemo, useState } from 'react';
import { useStore } from '../store';
import type { WeatherDay } from '../types';
import { useShallow } from 'zustand/react/shallow';
import { fmtDayShort, fmtDuration, fmtNum, fmtTime } from '../lib/format';
import { hasPlace, todayDaily, wmo } from '../lib/weather';
import { dailyPvKwh, hoursFrom, pressureTrend, pvKw, uvLabel, weatherAlerts, type WeatherAlert } from '../lib/wetterrechnen';
import { jetztWerte } from '../lib/wetterlage';
import { nass, standZeile, wettersatz } from '../lib/wettersatz';
import { useWetterLaeuft } from '../lib/wetterlauf';
import { reiterTasten } from '../ui/reiterTasten';
import { Solarplan, useSolarplan } from '../ui/Solarplan';
import { FAUSTREGELN, Werkstattfragen, useWerkstattfragen } from '../ui/Werkstattfragen';
import type { Antwort } from '../lib/werkstattwetter';
import { KeinOrt, OrtKnopf } from '../ui/Ort';
import { sunTurn } from '../lib/sun';
import { WeatherIcon } from '../ui/WeatherIcon';
import { WetterBild } from '../ui/WetterBild';
import { LuftVerlauf, NiederschlagVerlauf, Saeulen, SolarVerlauf, Sonnenbogen, TageZeilen, TemperaturVerlauf, UvVerlauf, WindPfeil, WindVerlauf, niederschlagSumme, stundeSatz, tagesReihen, windAus, zahl } from '../ui/WetterDiagramme';
import { IBolt, ICal, IClock, IDrop, IEnergy, IInfo, IRefresh, ISun, IThermo, IWind, IWrench } from '../ui/Icons';

/**
 * The weather page of the phone (tab „Wetter“), about two screens long: the weather right now with one sentence, the week as a strip,
 * what it means for the workshop, then the diagrams of the chosen view (src/ui/WetterDiagramme.tsx):
 *   24 h / 48 h      temperature (24 h: with the hours under it), rain, wind; pressure and humidity behind „Mehr Werte“
 *   7 Tage           the days with their temperature spans, rain and wind per day
 *   Sonne & Strom    the sun's arc, UV index, the solar power estimate per hour and per day
 * Every part has a state without its values (an older stored forecast) and the page one without any weather (offline).
 */
type Ansicht = '24' | '48' | 'tage' | 'sonne';
const ANSICHTEN: { id: Ansicht; label: string }[] = [{ id: '24', label: '24 h' }, { id: '48', label: '48 h' }, { id: 'tage', label: '7 Tage' }, { id: 'sonne', label: 'Sonne & Strom' }];
const ANSICHT_IDS = ANSICHTEN.map((a) => a.id);
let mehrGemerkt = false;       // „Mehr Werte“ is open: kept like the view
let gemerkt: Ansicht = '24';   // the view stays while the app is open (the page is built anew on every change of tab)

function Karte({ title, icon, right, children, id }: { title: string; icon?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; id?: string }) {
  const kopf = useId();   // (the card is a named region; its name is the title alone, not the words at the right)
  return <section className="glass m-card" id={id} aria-labelledby={kopf}><h3 aria-level={2}>{icon}<span id={kopf}>{title}</span>{right ? <span className="m-wx-rechts">{right}</span> : null}</h3>{children}</section>;
}
/** The sign of a hint: a bolt for a warning, an "i" for a note. Colours come from the look (light and dark tone). */
function HinweisZeichen({ level, size = 18 }: { level: WeatherAlert['level']; size?: number }) {
  return level === 'warn' ? <IBolt width={size} height={size} style={{ color: 'var(--wx-blitz, #ffb547)', flex: 'none' }} /> : <IInfo width={size} height={size} style={{ color: 'var(--wx-regen, #7cc6ff)', flex: 'none' }} />;
}
/** The week at one glance: weekday, sign, highest and lowest value. The whole strip is one button to the view „7 Tage“, where the days have their words. */
function Woche({ tage, heute, onOeffne }: { tage: WeatherDay[]; heute: string; onOeffne: () => void }) {
  const wort = (d: WeatherDay) => (d.date === heute ? 'Heute' : fmtDayShort(d.date + 'T12:00').replace(/\.$/, ''));
  return (
    <button type="button" className="wx-woche" onClick={onOeffne} aria-label={`Die nächsten Tage: ${tage.map((d) => `${wort(d)} ${zahl(d.tmin)} bis ${zahl(d.tmax)} Grad, ${wmo(d.code).label}`).join('; ')}. Ansicht 7 Tage öffnen`}>
      {tage.map((d) => <span key={d.date} className="wx-woche__tag" data-heute={d.date === heute || undefined}><span>{wort(d)}</span><WeatherIcon code={d.code} isDay size={24} /><b>{zahl(d.tmax)}°</b><i>{zahl(d.tmin)}°</i></span>)}
    </button>
  );
}
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function MWetter({ now }: { now: Date }) {
  const { weather, settings } = useStore(useShallow((st) => ({ weather: st.weather, settings: st.settings })));
  const setWeather = useStore((st) => st.setWeather);
  const laeuft = useWetterLaeuft();
  const [ansicht, setAnsicht] = useState<Ansicht>(gemerkt);
  // what is chosen in the diagrams of the view: diagrams over the same hours or days share one choice (wahl), the others have their own
  const [wahl, setWahl] = useState<number | null>(null); const [wahl2, setWahl2] = useState<number | null>(null); const [wahl3, setWahl3] = useState<number | null>(null);
  const [mehrWerte, setMehrWerte] = useState(mehrGemerkt); const zeigeMehr = (an: boolean) => { mehrGemerkt = an; setMehrWerte(an); };
  const waehle = (a: Ansicht) => { gemerkt = a; setAnsicht(a); setWahl(null); setWahl2(null); setWahl3(null); };

  // the diagrams follow the clock by the minute, not by the second
  const minute = Math.floor(now.getTime() / 60_000), hour = Math.floor(now.getTime() / 3600_000);
  const jetzt = useMemo(() => new Date(minute * 60_000), [minute]);
  const d = weather?.data; const hat = !!d?.hourly.length;
  // the weather right now: measured while fresh, else the running hour of the stored forecast (and it says so), never an old value as the present
  const cur = useMemo(() => jetztWerte(d, jetzt), [d, jetzt]);
  const heute = key(now); const today = todayDaily(d, now);
  const alleTage = useMemo(() => d?.daily ?? [], [d]);   // sunrise and sunset for the band of the sky under the diagrams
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

  // a stored forecast that no longer reaches today (opened offline days later): one sentence instead of empty diagrams
  const reicht = strip.length >= 2;
  const trend = hat && reicht ? pressureTrend(d!.hourly, now) : null;
  const alerts = useMemo(() => (d?.hourly.length && reicht ? weatherAlerts(d, jetzt).filter((al) => al.kind !== 'trocken' && al.kind !== 'feucht') : []), [d, jetzt, reicht]);   // (what the dew point means stands in the answers for the workshop)
  const satz = useMemo(() => wettersatz(d, jetzt, true), [d, jetzt]);   // (the warnings stand right under it)
  const warnungen = alerts.filter((al) => al.level === 'warn').slice(0, 2);   // these stand in the first card; one note stands there too, several follow at the end of the page
  const weitere = alerts.filter((al) => !warnungen.includes(al));
  const plan = useSolarplan(now, dreiTage);
  const fenster = plan.result.best?.mark;
  const turn = sunTurn(d, now);
  const morgen = today && d ? d.daily[d.daily.indexOf(today) + 1] : undefined;
  const refresh = () => { if (weather && !laeuft) setWeather({ ...weather, fetchedAt: new Date(0).toISOString() }); };
  const sumMm = niederschlagSumme(strip);
  const stand = standZeile(weather, now, laeuft);
  // a hint or an answer leads to its hour: the view that holds it, the hour chosen in its diagrams, the diagram scrolled into sight
  const rolle = (id: string, block: ScrollLogicalPosition = 'center') => window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ block, behavior: document.documentElement.dataset.motion === 'reduziert' ? 'auto' : 'smooth' }), 60);
  const zuStunde = (at: string | undefined, ziel: string) => {
    const t = at ? new Date(at).getTime() : NaN; const h = (t - hour * 3600_000) / 3600_000;
    if (!at || !(h >= -1 && h < 48)) { waehle('tage'); return; }
    const a: Ansicht = h < 24 ? '24' : '48'; const liste = hoursFrom(d!.hourly, new Date(hour * 3600_000), a === '48' ? 49 : 25, 1);
    if (ziel === 'wx-karte-luft') zeigeMehr(true);
    gemerkt = a; setAnsicht(a); setWahl(liste.findIndex((x) => x.time === at)); setWahl2(null); setWahl3(null); rolle(ziel);
  };
  const zuHinweis = (al: WeatherAlert) => zuStunde(al.at, al.kind === 'regen' ? 'wx-karte-regen' : al.kind === 'sturm' ? 'wx-karte-wind' : 'wx-karte-luft');
  const fragen = useWerkstattfragen(d, cur, plan, jetzt, reicht);
  const zuAntwort = (a: Antwort) => {
    if (a.id === 'sonne') { waehle('sonne'); rolle('wx-karte-solar'); }
    else if (a.at) zuStunde(a.at, a.id === 'luft' ? 'wx-karte-luft' : 'wx-karte-temperatur');
    else { if (a.id === 'luft') zeigeMehr(true); waehle('48'); rolle(a.id === 'luft' ? 'wx-karte-luft' : 'wx-karte-temperatur'); }
  };
  const neu = <button className={`btn btn--icon btn--ghost wx-neu${laeuft ? ' wx-neu--laeuft' : ''}`} onClick={refresh} disabled={laeuft || !weather} aria-busy={laeuft} aria-label={laeuft ? 'Wetter wird geholt' : 'Wetter aktualisieren'}><IRefresh width={15} height={15} /></button>;
  const gemeinsam = { stunden, jetzt, aktiv: wahl, onAktiv: setWahl, tage: alleTage };
  // no solar plant entered (0 kWp): nothing here speaks of solar power
  const solar = !!plan.preset;

  // no place chosen yet (a new workshop): one card that says so and leads to the search
  if (!hasPlace(settings.location)) return (
    <Karte title="Wetter" icon={<ISun />}>
      <KeinOrt text="Noch kein Ort gewählt. Wetter, Tageslicht und Zeitfenster gelten für einen Ort: Such ihn nach Name oder Postleitzahl, oder nimm deinen Standort." />
    </Karte>
  );

  return (
    <>
      <Karte title="Wetter" icon={<ISun />} right={cur?.art === 'vorhersage' ? 'laut Vorhersage' : undefined}>
        {cur ? (
          <>
            <div className="row" style={{ gap: 14 }}><WetterBild code={cur.code} isDay={cur.isDay} width={92} /><div className="col grow"><b className="m-big">{fmtNum(cur.temp)} °C</b><span className="small muted">{wmo(cur.code).label}{cur.feels !== undefined ? <> · <span className="m-wx-gefuehlt">gefühlt {fmtNum(cur.feels)} °C</span></> : null}</span></div></div>
            <p className="small m-wx-satz">{satz ? `${satz} ` : ''}Jetzt {zahl(cur.cloud)}{'\u00a0'}% Wolken.</p>
            {warnungen.map((al) => <div key={al.kind} className="m-wx-warn" {...tipp(() => zuHinweis(al))}><HinweisZeichen level={al.level} size={16} /><span className="small"><b>{al.title}</b> {al.detail}</span></div>)}
            {weitere.length === 1 ? <div className="m-wx-warn m-wx-warn--mehr" {...tipp(() => zuHinweis(weitere[0]))}><HinweisZeichen level="info" size={16} /><span className="small"><b>{weitere[0].title}</b> {weitere[0].detail}</span></div> : null}
            {weitere.length > 1 ? <div className="m-wx-warn m-wx-warn--mehr" {...tipp(() => document.getElementById('wx-karte-hinweise')?.scrollIntoView({ block: 'start' }))}><HinweisZeichen level="info" size={16} /><span className="small">{warnungen.length ? `und ${weitere.length} weitere Hinweise` : `${weitere.length} Hinweise aus der Vorhersage`}</span></div> : null}
            <div className="m-wx-werte m-wx-werte--drei">
              <div className="m-stat"><span>Wind</span><b>{fmtNum(cur.wind)} km/h</b><small>{cur.windDir !== undefined ? <><WindPfeil grad={cur.windDir} size={12} />{windAus(cur.windDir)}</> : null}{cur.windDir !== undefined && cur.gust !== undefined ? ' · ' : ''}{cur.gust !== undefined ? `Böen ${fmtNum(cur.gust)}` : cur.windDir === undefined ? 'in 10\u00a0m Höhe' : ''}</small></div>
              <div className="m-stat"><span>Luftfeuchte</span><b>{cur.humidity !== undefined ? `${zahl(cur.humidity)} %` : '–'}</b><small>{cur.humidity !== undefined ? 'draußen' : ''}</small></div>
              <div className="m-stat"><span>UV-Index</span><b>{cur.uv !== undefined ? zahl(cur.uv, 1) : '–'}</b><small>{today?.uvMax !== undefined ? `heute bis ${zahl(today.uvMax, 1)}` : cur.uv !== undefined ? uvLabel(cur.uv) : ''}</small></div>
            </div>
          </>
        ) : !hat ? (
          <div className="col" style={{ gap: 8, alignItems: 'flex-start' }}>
            <span className="muted small">{laeuft || !weather ? 'Wetter wird geladen …' : `Wetter nicht verfügbar${weather.error ? `: ${weather.error}` : ''}. Ein neuer Versuch folgt in wenigen Minuten.`}</span>
            {weather && !laeuft ? <button type="button" className="btn btn--sm" onClick={refresh}>Noch einmal versuchen</button> : null}
          </div>
        ) : <span className="muted small">Die gespeicherte Vorhersage reicht nicht mehr bis jetzt. Neue Werte kommen, sobald der Wetterdienst wieder erreichbar ist.</span>}
        {hat ? <div className={`m-wx-fuss xs${weather?.error && !laeuft ? ' wx-stand--weg' : ' faint'}`}><span className="ellipsis"><OrtKnopf name={settings.location.name} kurz /> · {stand}{weather?.error || laeuft ? '' : ' · Open-Meteo'}</span>{neu}</div> : null}
      </Karte>

      {hat && reicht && tage.length > 1 ? <section className="glass m-card m-wx-woche"><Woche tage={tage} heute={heute} onOeffne={() => { waehle('tage'); rolle('wx-karte-tage', 'nearest'); }} /></section> : null}

      {hat && reicht ? <Karte id="wx-karte-werkstatt" title="Für die Werkstatt" icon={<IWrench />}>
        <Werkstattfragen antworten={fragen} onZeige={zuAntwort} />
        <span className="xs faint">{FAUSTREGELN}</span>
      </Karte> : null}

      {hat && reicht ? <div className="tabs wx-tabs" role="tablist" aria-label="Ansicht der Diagramme" onKeyDown={reiterTasten(ANSICHT_IDS, ansicht, waehle)}>{ANSICHTEN.map((a) => <button key={a.id} role="tab" aria-selected={ansicht === a.id} tabIndex={ansicht === a.id ? 0 : -1} className={ansicht === a.id ? 'on' : ''} onClick={() => waehle(a.id)}>{a.id === 'sonne' && !solar ? 'Sonne' : a.label}</button>)}</div> : null}

      {hat && reicht && (ansicht === '24' || ansicht === '48') ? (
        <>
          <Karte id="wx-karte-temperatur" title="Temperatur" icon={<IThermo />} right={lang ? '48 Stunden' : '24 Stunden'}><TemperaturVerlauf key={ansicht} {...gemeinsam} />
            {!lang ? <>
              <div className="m-hours hours wx-kacheln">{strip.map((h, i) => <div key={h.time} aria-label={stundeSatz(h, i === 0)} aria-pressed={wahl !== null && stunden[wahl]?.time === h.time} className={`hour${i === 0 ? ' now' : ''}${wahl !== null && stunden[wahl]?.time === h.time ? ' wx-gewaehlt' : ''}`} {...tipp(() => { const k = stunden.findIndex((x) => x.time === h.time); setWahl(k >= 0 && k !== wahl ? k : null); })}><span className="muted">{i === 0 ? 'jetzt' : fmtTime(h.time)}</span><WeatherIcon code={h.code} isDay={h.isDay} size={16} /><b>{fmtNum(h.temp)}°</b><span className="muted wx-risiko" data-nass={h.precipProb >= 50 || undefined}>{h.precipProb}{'\u202f'}%</span>{solar ? <div className="pvbar"><i style={{ height: `${(pvKw(h.ghi, settings.pvKwp) / maxPv) * 100}%` }} /></div> : null}</div>)}</div>
              <span className="xs faint">{solar ? 'Prozent: Regenrisiko · Balken: Solarstrom, geschätzt' : 'Prozent: Regenrisiko der Stunde'}</span>
            </> : null}
          </Karte>
          {sumMm < .05 && !strip.some(nass) ? <section className="glass m-card m-wx-zeile" id="wx-karte-regen"><IDrop /><span>Kein Niederschlag in {lang ? 48 : 24}{'\u00a0'}h</span></section>
            : <Karte id="wx-karte-regen" title="Niederschlag" icon={<IDrop />} right={`${zahl(sumMm, 1)} mm in ${lang ? 48 : 24} h`}><NiederschlagVerlauf key={ansicht} {...gemeinsam} /></Karte>}
          <Karte id="wx-karte-wind" title="Wind" icon={<IWind />}><WindVerlauf key={ansicht} {...gemeinsam} />{stunden.some((h) => h.windDir !== undefined) ? <span className="xs faint">Pfeile: wohin der Wind weht</span> : null}</Karte>
          {!mehrWerte ? <button type="button" className="btn btn--ghost m-wx-mehr" onClick={() => zeigeMehr(true)}>Luftdruck und Luftfeuchte zeigen</button> : <Karte id="wx-karte-luft" title="Luftdruck & Luftfeuchte" icon={<IThermo />} right={trend ? (trend.label === 'gleichbleibend' ? 'Druck bleibt gleich' : `Druck ${trend.label}`) : undefined}><LuftVerlauf key={ansicht} {...gemeinsam} /></Karte>}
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
            <UvVerlauf stunden={heuteStunden} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} tage={alleTage} />
            {today?.uvMax !== undefined ? <span className="xs faint">UV-Index heute höchstens {zahl(today.uvMax, 1)} ({uvLabel(today.uvMax)})</span> : null}
          </Karte>
          {solar ? <Karte id="wx-karte-solar" title="Solarplanung" icon={<IEnergy />} right="Schätzung"><Solarplan plan={plan} /></Karte> : null}
          {solar ? <Karte title="Solarstrom" icon={<IEnergy />} right="Schätzung">
              <>
                <SolarVerlauf stunden={dreiTage} jetzt={jetzt} aktiv={wahl2} onAktiv={setWahl2} kwp={settings.pvKwp} fenster={fenster} tage={alleTage} />
                <div className="m-wx-werte">
                  <div className="m-stat"><span><IEnergy />Heute</span><b>≈ {zahl(kwh[heute] ?? 0, 1)} kWh</b><small>{morgen ? `morgen ≈ ${zahl(kwh[morgen.date] ?? 0, 1)} kWh` : ''}</small></div>
                  <div className="m-stat"><span><IEnergy />PV-Anlage</span><b>{zahl(settings.pvKwp, settings.pvKwp % 1 ? 1 : 0)} kWp</b><small>Wetterprognose</small></div>
                </div>
              </>
          </Karte> : null}
          {settings.pvKwp > 0 ? <Karte title="Solarstrom je Tag" icon={<ICal />} right="kWh"><Saeulen titel="Solarstrom je Tag in Kilowattstunden" tage={tage} heute={heute} werte={je.strom} ton="warm" name="Solarstrom" einheit="kWh" stellen={1} hoehe={84} still="keine Sonne erwartet" aktiv={wahl3} onAktiv={setWahl3} /></Karte> : null}
        </>
      ) : null}

      {hat && reicht && ansicht === 'tage' ? (
        <>
          <Karte id="wx-karte-tage" title="Die nächsten Tage" icon={<ICal />}><TageZeilen tage={tage} heute={heute} jetztTemp={cur?.temp} /></Karte>
          <Karte title="Niederschlag je Tag" icon={<IDrop />} right="mm">
            <Saeulen titel="Niederschlag je Tag in Millimetern" tage={tage} heute={heute} werte={je.regen} ton="wasser" name="Niederschlag" einheit="mm" stellen={1} hoehe={84} still="kein Niederschlag erwartet" zeile={je.risiko} aktiv={wahl} onAktiv={setWahl} />
          </Karte>
          <Karte title="Wind je Tag" icon={<IWind />} right="km/h">
            <Saeulen titel="Wind je Tag in Kilometern pro Stunde" tage={tage} heute={heute} werte={je.wind} auf={je.boeen} ton="luft" name="Wind" nameAuf="Böen" einheit="km/h" hoehe={84} zeile={je.richtung}
              leer="Wind und Böen je Tag fehlen in der gespeicherten Vorhersage." aktiv={wahl} onAktiv={setWahl} />
          </Karte>
        </>
      ) : null}
      {weitere.length > 1 ? <Karte id="wx-karte-hinweise" title="Hinweise aus der Vorhersage" icon={<IBolt />}>{weitere.map((al) => <div key={al.kind} className="m-row" {...tipp(() => zuHinweis(al))}><HinweisZeichen level={al.level} /><div className="col grow" style={{ gap: 1 }}><b className="small">{al.title}</b><span className="xs muted">{al.detail}</span></div></div>)}<span className="xs faint">Einfache Regeln aus der Vorhersage, kein amtlicher Warndienst.</span></Karte> : null}
    </>
  );
}
