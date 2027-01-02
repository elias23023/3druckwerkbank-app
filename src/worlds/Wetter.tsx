import { useMemo, useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { useNow } from '../lib/time';
import { sunTurn } from '../lib/sun';
import { fmtDayShort, fmtDuration, fmtNum, fmtTime } from '../lib/format';
import { hasPlace, todayDaily, wmo } from '../lib/weather';
import { dailyPvKwh, hoursFrom, pressureTrend, tagWort, uvLabel, weatherAlerts, type WeatherAlert } from '../lib/wetterrechnen';
import { jetztWerte } from '../lib/wetterlage';
import { naechsterRegen, nassWort, standZeile, wettersatz } from '../lib/wettersatz';
import type { Antwort } from '../lib/werkstattwetter';
import { useWetterLaeuft } from '../lib/wetterlauf';
import { Solarplan, useSolarplan } from '../ui/Solarplan';
import { FAUSTREGELN, Werkstattfragen, useWerkstattfragen } from '../ui/Werkstattfragen';
import { KeinOrt, OrtKnopf } from '../ui/Ort';
import { naechsteJahreszeit, resolveSeason, seasonOf, SEASON_META, tippDesTages } from '../lib/season';
import { Weltkopf, Spruchfeld } from '../ui/Felder';
import { PanelColumn, Panel } from '../ui/Glass';
import { barometerSkala, Feuchteuhr, Windrose, Zeigerblatt } from '../ui/Messing';
import { HAUPT_BREITE, HAUPT_LINKS, SPALTE, UNTEN } from '../ui/spalten';
import { WeatherIcon } from '../ui/WeatherIcon';
import { reiterTasten } from '../ui/reiterTasten';
import { LuftVerlauf, NiederschlagVerlauf, RECHTS, Saeulen, SolarVerlauf, Sonnenbogen, Spanne, TemperaturVerlauf, UvVerlauf, WindVerlauf, niederschlagSumme, spanneBereich, stundeSatz, tagesReihen, windAus, zahl } from '../ui/WetterDiagramme';
import { ISun, IClock, IDrop, ICal, IEnergy, IRefresh, IBolt, IInfo, IThermo, IWrench } from '../ui/Icons';

/** The views of the large panel: what was always there (the next 24 hours, now with the temperature as a diagram), and the diagrams of src/ui/WetterDiagramme.tsx. */
type Reiter = 'stunden' | 'regen' | 'wind' | 'tage' | 'sonne';
const REITER: { id: Reiter; label: string; title: string }[] = [
  { id: 'stunden', label: 'Stunden', title: 'Nächste 24 Stunden' }, { id: 'regen', label: 'Temperatur & Regen', title: 'Nächste 48 Stunden' }, { id: 'wind', label: 'Wind & Luft', title: 'Nächste 48 Stunden' },
  { id: 'tage', label: 'Woche', title: 'Die Woche' }, { id: 'sonne', label: 'Sonne & Strom', title: 'Sonne & Strom' },
];
const REITER_IDS = REITER.map((r) => r.id);
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** The axis margin of the temperature curve over the hour tiles: both stand on one grid (tile i under point i). */
const LINKS = 34;
/** Under this chance of rain a tile says nothing: twenty-four times "5 %" is no news. */
const RISIKO_AB = 20;

/** An instrument of the field "Jetzt": the dial, under it the reading and one word. */
function Instrument({ uhr, wert, wort, title }: { uhr: ReactNode; wert: string; wort: string; title?: string }) {
  return <div className="wx-uhr" title={title}><span className="wx-uhr__blatt">{uhr}</span><b>{wert}</b><span>{wort}</span></div>;
}

/** The sign of a hint: a bolt for a warning, an "i" for a note. Colours come from the look (light and dark tone). */
function HinweisZeichen({ level, size = 16 }: { level: WeatherAlert['level']; size?: number }) {
  return level === 'warn' ? <IBolt width={size} height={size} style={{ color: 'var(--wx-blitz, #ffb547)', flex: 'none' }} /> : <IInfo width={size} height={size} style={{ color: 'var(--wx-regen, #7cc6ff)', flex: 'none' }} />;
}

/**
 * The world Wetter, four fields on one line: "Jetzt" (what the instruments read, the daylight), the diagrams under the island, the
 * answers for the workshop and the week. Nothing hangs over the island any more: the picture is the reward for looking up.
 */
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
  const nassWo = hours.some((h) => h.precipProb >= RISIKO_AB);   // (a dry day has no row for it at all)
  const reicht = hours.length >= 2;   // the stored forecast still reaches now
  // what the dew point means stands in the answers for the workshop (right column): here the hints that nothing else says
  const alerts = useMemo(() => (reicht && d ? weatherAlerts(d, jetzt).filter((al) => al.kind !== 'trocken' && al.kind !== 'feucht') : []), [d, jetzt, reicht]);
  const satz = useMemo(() => wettersatz(d, jetzt), [d, jetzt]);
  const regen = useMemo(() => (reicht && d ? naechsterRegen(d.hourly, jetzt) : undefined), [d, jetzt, reicht]);
  const refresh = () => { if (weather && !laeuft) setWeather({ ...weather, fetchedAt: new Date(0).toISOString() }); };
  const turn = sunTurn(d, now);   // "Sonnenuntergang in …": the same helper as the ring of the Heute island and the card of the day
  const heute = dayKey(now);
  const alleTage = useMemo(() => d?.daily ?? [], [d]);   // sunrise and sunset for the band of the sky under the diagrams
  const h48 = useMemo(() => (d?.hourly.length ? hoursFrom(d.hourly, new Date(hour * 3600_000), 49, 1) : []), [d, hour]);
  const dreiTage = useMemo(() => { const bis = dayKey(new Date(new Date(heute + 'T12:00').getTime() + 2 * 86400_000)); return (d?.hourly ?? []).filter((h) => h.time.slice(0, 10) >= heute && h.time.slice(0, 10) <= bis); }, [d, heute]);
  const heuteStunden = useMemo(() => dreiTage.filter((h) => h.time.startsWith(heute)), [dreiTage, heute]);
  const tage = useMemo(() => (d?.daily ?? []).filter((x) => x.date >= heute).slice(0, 7), [d, heute]);
  const kwh = useMemo(() => dailyPvKwh(d?.hourly ?? [], settings.pvKwp), [d, settings.pvKwp]);
  const je = useMemo(() => tagesReihen(tage, kwh), [tage, kwh]);
  const plan = useSolarplan(now, dreiTage);
  const fenster = plan.result.best?.mark;
  const skala = useMemo(() => barometerSkala((d?.hourly ?? []).flatMap((h) => (h.pressure === undefined ? [] : [h.pressure]))), [d]);   // (over the whole forecast: it stays for days)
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
  const fragen = useWerkstattfragen(d, cur, plan, jetzt, reicht);
  // an answer leads to what it was read from: the solar plan, the humidity or the temperature at its hour
  const zuAntwort = (a: Antwort) => {
    if (a.id === 'sonne') { zeige('sonne'); return; }
    const k = a.at ? h48.findIndex((x) => x.time === a.at) : -1;
    setReiter(a.id === 'luft' ? 'wind' : k < 0 && a.at ? 'tage' : 'regen'); setWahl(k < 0 ? null : k); setWahl2(null);
  };
  const mitPlan = solar && reiter === 'sonne' && reicht;   // the solar plan stands on the right: it says the best hour itself, so that answer leaves the field over it
  const stand = standZeile(weather, now, laeuft);
  const laedt = laeuft || !weather;   // nothing there yet and a request on its way: say that, and nothing else
  const saison = resolveSeason(settings.season, now);
  // (the tip leaves when the sentence of the day needs two lines: the field would reach down to the small island under it)
  const jahr = <p className="wx-saison"><b>{SEASON_META[saison].label}</b>{saison === seasonOf(now) ? `, ${naechsteJahreszeit(now)}` : ''}{(satz ?? '').length > 44 ? '' : `. ${tippDesTages(saison, now)}`}</p>;
  // no place chosen yet (a new workshop): one field that says so and leads to the search; the season needs no place
  if (!hasPlace(settings.location)) return (
    <>
      <Weltkopf title="Wetter" sub="Für diese Werkstatt ist noch kein Ort gewählt." className="wx-kopf">{jahr}</Weltkopf>
      <Panel title="Wo steht deine Werkstatt?" icon={<ISun />} strong className="panel--haupt wx-ohne-ort" style={{ left: '32%', top: 'auto', bottom: UNTEN, width: '36%' }} delay={100}>
        <KeinOrt text="Wetter, Tageslicht und Zeitfenster gelten für einen Ort. Such ihn nach Name oder Postleitzahl, oder nimm deinen Standort." />
      </Panel>
      <Spruchfeld />
    </>
  );

  // one line of facts under the instruments: by day the UV index, and when the next rain comes (or how long it stays dry)
  const letzter = d?.hourly[d.hourly.length - 1];
  const regenWort = d && regen ? nassWort(d.hourly, regen) : 'Regen';   // (snow is not called rain)
  const fakten = !cur ? [] : [
    `Wolken ${zahl(cur.cloud)} %`,
    cur.isDay && cur.uv !== undefined && cur.uv >= 0.5 ? `UV ${zahl(cur.uv, 1)}, ${uvLabel(cur.uv)}` : '',
    cur.art === 'gemessen' && cur.precip > 0 ? `${zahl(cur.precip, 1)} mm Niederschlag` : regen ? (new Date(regen.time).getTime() <= jetzt.getTime() ? `${regenWort} in dieser Stunde` : `${regenWort} ab ${regen.time.startsWith(heute) ? '' : `${tagWort(regen.time, jetzt)}, `}${new Date(regen.time).getHours()} Uhr`) : letzter ? `trocken bis ${tagWort(letzter.time, jetzt)}` : '',
  ].filter(Boolean);
  const druck = d && reicht ? pressureTrend(d.hourly, jetzt) : null;
  // nothing to show in the large field: it says so in a few lines, keeps no tabs over an empty room, and offers the way to ask again
  const nochmal = laedt ? null : <button type="button" className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={refresh}><IRefresh width={14} height={14} /> Neu versuchen</button>;
  const ohneDaten = <p className="muted small">{laedt ? 'Wetter wird geladen …' : `Wetter nicht verfügbar${weather?.error ? `: ${weather.error}` : ''}. Ein neuer Versuch folgt in wenigen Minuten.`}</p>;
  const veraltet = <p className="muted small">Die gespeicherte Vorhersage reicht nicht mehr bis jetzt. Neue Werte kommen, sobald der Wetterdienst wieder erreichbar ist.</p>;

  return (
    <>
      <Weltkopf title="Wetter" sub={satz ?? `Vorhersage für ${settings.location.name.split(',')[0]}`} className="wx-kopf">{jahr}</Weltkopf>

      <PanelColumn side="left" top="36%" bottom={UNTEN} width={SPALTE}>
        <Panel title={cur?.art === 'vorhersage' ? 'Jetzt laut Vorhersage' : 'Jetzt'} icon={<IThermo />} delay={60} className="wx-jetztfeld">
          {cur ? (
            <>
              <div className="wx-grad-jetzt"><WeatherIcon code={cur.code} isDay={cur.isDay} size={52} /><b>{fmtNum(cur.temp, 1)} °C</b><span>{wmo(cur.code).label}{cur.feels !== undefined && Math.round(cur.feels) !== Math.round(cur.temp) ? <small>gefühlt {fmtNum(cur.feels)} °C</small> : null}</span></div>
              {alerts.map((al) => <button type="button" key={al.kind} className={`wx-warnzeile wx-warnzeile--${al.level}`} onClick={() => zuHinweis(al)} title={`${al.title}: ${al.detail}. Einfache Regel aus der Vorhersage, kein amtlicher Warndienst.`}><HinweisZeichen level={al.level} /><span className="ellipsis"><b>{al.title}</b> {al.detail}</span></button>)}
              <div className="wx-uhren">
                <Instrument uhr={<Windrose aus={cur.windDir ?? 0} ruhig={cur.windDir === undefined || cur.wind < 1} />} wert={`${fmtNum(cur.wind)} km/h`} wort={cur.windDir !== undefined ? `Wind ${windAus(cur.windDir)}` : 'Wind'} title={cur.gust !== undefined ? `Böen bis ${zahl(cur.gust)} km/h` : undefined} />
                {cur.humidity !== undefined ? <Instrument uhr={<Feuchteuhr wert={cur.humidity} />} wert={`${zahl(cur.humidity)} %`} wort="Luftfeuchte" title="Relative Luftfeuchte draußen" /> : null}
                {cur.pressure !== undefined ? <Instrument uhr={<Zeigerblatt wert={cur.pressure} {...skala} />} wert={`${zahl(cur.pressure)} hPa`} wort={!druck ? 'Luftdruck' : druck.label === 'gleichbleibend' ? 'Druck bleibt' : `Druck ${druck.label}`} title="Luftdruck am Ort, mit der Richtung der nächsten drei Stunden" /> : null}
              </div>
              <p className="wx-fakten">{fakten.map((x) => <span key={x}>{x}</span>)}</p>
            </>
          ) : !d?.hourly.length ? <p className="muted small">{laedt ? 'Wird geladen …' : 'Sobald der Wetterdienst antwortet, stehen hier die Werte.'}</p> : veraltet}
          {today ? (
            <div className="wx-licht">
              <p><b>{fmtDuration(today.daylightSec / 60)} hell</b>{turn ? <span>{turn.text}</span> : null}</p>
              {reiter === 'sonne' && !solar && reicht ? null : <Sonnenbogen tag={today} lat={settings.location.lat} jetzt={jetzt} hoehe={44} knapp />}
            </div>
          ) : null}
          {/* where and when the values are from, and the way to ask again */}
          <div className="wx-standzeile">
            <span className={`wx-stand${d?.hourly.length && weather?.error && !laeuft ? ' wx-stand--weg' : ''}`}><OrtKnopf name={settings.location.name} kurz />{d?.hourly.length && stand ? `, ${stand}` : ''}{weather?.error && !laeuft ? '' : ', Open-Meteo'}</span>
            <button className={`btn btn--icon btn--ghost wx-neu${laeuft ? ' wx-neu--laeuft' : ''}`} onClick={refresh} disabled={laeuft || !weather} aria-busy={laeuft} title={laeuft ? 'Wetter wird geholt …' : 'Aktualisieren'} aria-label={laeuft ? 'Wetter wird geholt' : 'Wetter aktualisieren'}><IRefresh width={14} height={14} /></button>
          </div>
        </Panel>
      </PanelColumn>

      <Panel title={reiter === 'sonne' && !solar ? 'Sonne' : kopf.title} icon={<IClock />} className={`panel--haupt wx-haupt${reicht ? '' : ' wx-haupt--leer'}`} style={{ left: HAUPT_LINKS, top: 'auto', bottom: UNTEN, width: HAUPT_BREITE }} delay={100}
        right={!reicht ? undefined : <div className="tabs wx-tabs" role="tablist" aria-label="Ansicht der Diagramme" onKeyDown={reiterTasten(REITER_IDS, reiter, zeige)}>{REITER.map((r) => <button key={r.id} role="tab" aria-selected={reiter === r.id} tabIndex={reiter === r.id ? 0 : -1} className={reiter === r.id ? 'on' : ''} onClick={() => zeige(r.id)}>{r.id === 'sonne' && !solar ? 'Sonne' : r.label}</button>)}</div>}>
        {!d?.hourly.length ? <>{ohneDaten}{nochmal}</> : !reicht ? <>{veraltet}{nochmal}</> : null}
        {reicht && reiter === 'stunden' ? (
          <>
            <div className="wx-zelle wx-zelle--stunden"><TemperaturVerlauf stunden={hours} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} tage={alleTage} hoehe={78} links={LINKS} ohneAchse /></div>
            <div className="hours wx-kacheln" style={{ gridTemplateColumns: `repeat(${hours.length}, minmax(0, 1fr))`, paddingLeft: LINKS, paddingRight: RECHTS }}>
              {nassWo ? <span className="wx-tropfen" title="Regenrisiko der Stunde in Prozent"><IDrop width={12} height={12} />%</span> : null}
              {hours.map((h, i) => (
                <div key={h.time} role="img" aria-label={stundeSatz(h, i === 0)} className={`hour${i === 0 ? ' now' : ''}${wahl === i ? ' wx-gewaehlt' : ''}`} onMouseEnter={() => setWahl(i)} onMouseLeave={() => setWahl(null)} title={`${fmtTime(h.time)} bis ${fmtTime(new Date(new Date(h.time).getTime() + 3600_000))}: ${wmo(h.code).label}, ${h.precipProb} % Regenrisiko${h.precip >= 0.1 ? `, ${zahl(h.precip, 1)} mm` : ''}`}>
                  <span className="muted">{i === 0 ? 'jetzt' : h.time.slice(11, 13) === '00' ? <b className="wx-tagname">{fmtDayShort(h.time).replace(/\.$/, '')}</b> : fmtTime(h.time).slice(0, 2)}</span>
                  <WeatherIcon code={h.code} isDay={h.isDay} size={22} />
                  <b>{fmtNum(h.temp)}°</b>
                  {nassWo ? <span className="wx-risiko" data-nass={h.precipProb >= 50 || undefined}>{h.precipProb >= RISIKO_AB ? h.precipProb : ''}</span> : null}
                </div>
              ))}
            </div>
          </>
        ) : null}
        {reicht && reiter === 'regen' ? (
          // (the heights of two diagrams side by side are chosen so that their bands of the sky stand level)
          <div className="wx-raster wx-raster--2">
            <div className="wx-zelle"><h4>Temperatur</h4><TemperaturVerlauf stunden={h48} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} tage={alleTage} hoehe={146} /></div>
            <div className="wx-zelle"><h4>Niederschlag<span>{zahl(niederschlagSumme(h48.slice(1)), 1)} mm in 48 h</span></h4><NiederschlagVerlauf stunden={h48} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} tage={alleTage} hoehe={62} /></div>
          </div>
        ) : null}
        {reicht && reiter === 'wind' ? (
          <div className="wx-raster wx-raster--2">
            <div className="wx-zelle"><h4>Wind<span>Pfeile: wohin der Wind weht</span></h4><WindVerlauf stunden={h48} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} tage={alleTage} hoehe={118} /></div>
            <div className="wx-zelle"><h4>Luftdruck & Luftfeuchte</h4><LuftVerlauf stunden={h48} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} tage={alleTage} hoehe={49} /></div>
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
            <div className="wx-zelle"><h4>Solarstrom<span>Schätzung · {zahl(settings.pvKwp, settings.pvKwp % 1 ? 1 : 0)} kWp × Einstrahlung / 1000 × 0,82</span></h4><SolarVerlauf stunden={dreiTage} jetzt={jetzt} aktiv={wahl} onAktiv={setWahl} kwp={settings.pvKwp} fenster={fenster} tage={alleTage} hoehe={118} /></div>
            <div className="wx-zelle"><h4>UV-Index heute{today?.uvMax !== undefined ? <span>höchstens {zahl(today.uvMax, 1)} · {uvLabel(today.uvMax)}</span> : null}</h4><UvVerlauf stunden={heuteStunden} jetzt={jetzt} aktiv={wahl2} onAktiv={setWahl2} tage={alleTage} hoehe={132} /></div>
          </div>
        ) : null}
        {reicht && reiter === 'sonne' && !solar ? (
          // without a solar plant this view is the sun itself: its way over the day, large, beside the UV index
          <div className="wx-raster wx-raster--2">
            <div className="wx-zelle"><h4>Sonnenbogen{today && morgen ? <span>{(() => { const diff = Math.round((morgen.daylightSec - today.daylightSec) / 60); return diff === 0 ? 'morgen gleich lang hell' : `morgen ${fmtDuration(Math.abs(diff))} ${diff > 0 ? 'länger' : 'kürzer'} hell`; })()}</span> : null}</h4><Sonnenbogen tag={today} lat={settings.location.lat} jetzt={jetzt} hoehe={104} /></div>
            <div className="wx-zelle"><h4>UV-Index heute{today?.uvMax !== undefined ? <span>höchstens {zahl(today.uvMax, 1)} · {uvLabel(today.uvMax)}</span> : null}</h4><UvVerlauf stunden={heuteStunden} jetzt={jetzt} aktiv={wahl2} onAktiv={setWahl2} tage={alleTage} hoehe={132} /></div>
          </div>
        ) : null}
      </Panel>

      <PanelColumn side="right" top="36%" bottom={UNTEN} width={SPALTE}>
      {/* the answers stand first and stay in every view; the panel under them is the week, or the solar plan where the sun is the topic */}
      <Panel title="Für die Werkstatt" icon={<IWrench />} className="wx-fragen" delay={140} right={fragen.length ? <span className="wx-regel" title={FAUSTREGELN}>Faustregeln</span> : undefined}>
        {reicht ? <Werkstattfragen antworten={mitPlan ? fragen.filter((a) => a.id !== 'sonne') : fragen} onZeige={zuAntwort} /> : <p className="muted">{!d?.hourly.length && laedt ? 'Wird geladen …' : 'Antworten kommen mit der nächsten Vorhersage.'}</p>}
      </Panel>

      {mitPlan ? (
        <Panel title="Solarplanung" icon={<IEnergy />} className="solarplan-panel" delay={200}>
          <Solarplan plan={plan} />
        </Panel>
      ) : (
      <Panel title="7 Tage" icon={<ICal />} className="wx-tage" delay={180}>
        {!tage.length ? <p className="muted">{d?.daily.length ? 'Die gespeicherte Vorhersage reicht nicht mehr bis heute.' : laedt ? 'Wird geladen …' : 'Noch keine Vorhersage.'}</p> : null}
        {/* a day leads to the diagrams of the week, with this day chosen */}
        {tage.map((day, i) => { const name = day.date === heute ? 'Heute' : fmtDayShort(day.date).replace(/\.$/, ''), an = reiter === 'tage' && wahl === i; return (
          <button type="button" key={day.date} className={`wx-tageszeile${an ? ' on' : ''}`} aria-pressed={an} title={wmo(day.code).label} onClick={() => { setReiter('tage'); setWahl(an ? null : i); setWahl2(null); }}
            aria-label={`${name}: ${wmo(day.code).label}, ${zahl(day.tmin)} bis ${zahl(day.tmax)} Grad${day.precipSum >= 0.1 ? `, ${fmtNum(day.precipSum, 1)} mm Niederschlag` : ''}. In den Diagrammen zeigen`}>
            <span>{name}</span><WeatherIcon code={day.code} size={20} /><span className="wx-grad">{zahl(day.tmin)}°</span><Spanne tmin={day.tmin} tmax={day.tmax} lo={spLo} hi={spHi} jetzt={day.date === heute ? cur?.temp : undefined} /><b className="wx-grad">{zahl(day.tmax)}°</b><span className="wx-mm">{day.precipSum >= 0.1 ? `${fmtNum(day.precipSum, 1)} mm` : ''}</span>
          </button>); })}
      </Panel>
      )}
      </PanelColumn>
      <Spruchfeld />
    </>
  );
}
