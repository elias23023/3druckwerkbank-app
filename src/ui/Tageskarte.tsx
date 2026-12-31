import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { greeting } from '../lib/time';
import { SpruchMobil } from './Tagwerk';   // the quote of the day, in the evening the Tagwerk (phone)
import { fmtLongDate, fmtTime, fmtNum } from '../lib/format';
import { sonnenWort, tageslicht, type Tageslicht } from '../lib/tageslicht';
import { useWetterLaeuft } from '../lib/wetterlauf';
import { todayDaily, wmo, hasPlace } from '../lib/weather';
import { fensterAb } from '../lib/solarplan';
import { resolveSeason, SEASON_META, naechsteJahreszeit } from '../lib/season';
import { LOOK_PHASE, NIGHT_LOOKS, sceneLook } from '../scene/looks';
import { sunTurn } from '../lib/sun';
import { jetztCode, jetztWerte } from '../lib/wetterlage';
import { WetterBild } from './WetterBild';
import { wmo as wmoKind } from '../lib/weather';
import { ASSET_VERSION } from '../scene/Island';
import { KeinOrt, OrtKnopf } from './Ort';
import { Glaskante, spiegelung } from './Glaskante';
import { tipp } from './tipp';
import { navigate } from '../router';

/** The living sky behind the card: one short silent loop per kind of weather (the user's films, public/img/wetter/himmel-<kind>.mp4
 *  with a still picture .webp of its first frame; made by scripts/optimize-himmel.mjs). Kinds without a film keep the drawn
 *  picture (WetterBild). Where motion is not wanted only the still picture shows; at rest the film pauses with the water (Himmel below). */
const HIMMEL = new Set<string>(['sonne', 'teils', 'wolke', 'nebel', 'regen', 'schnee', 'gewitter', 'nacht', 'nacht-teils']);
export const himmelKind = (code: number, isDay: boolean): string | null => {
  const i = wmoKind(code).icon; const k = i === 'schauer' ? 'regen' : i === 'sonne' && !isDay ? 'nacht' : i === 'teils' && !isDay ? 'nacht-teils' : ['sonne', 'teils', 'wolke', 'nebel', 'regen', 'schnee'].includes(i) ? i : 'gewitter';
  return HIMMEL.has(k) ? k : null;
};
export function Himmel({ kind }: { kind: string }) {
  const src = `/img/wetter/himmel-${kind}`;
  const box = useRef<HTMLDivElement>(null);
  const [still, setStill] = useState(() => document.documentElement.dataset.motion === 'reduziert');
  const [broken, setBroken] = useState('');   // the kind whose film could not be loaded (no network): its still picture shows instead
  // Motion is not wanted (the app's switch or the system): only the still picture, the film is not even fetched.
  // The water rests (data-wa-ruht on the root of the look, about 30 s without input): the film pauses with everything
  // else and goes on with the next touch.
  useEffect(() => {
    const html = document.documentElement; const root = box.current?.closest('[data-wasser]') ?? null;
    const sync = () => {
      setStill(html.dataset.motion === 'reduziert');
      const v = box.current?.querySelector('video'); if (!v) return;
      if (root?.hasAttribute('data-wa-ruht')) v.pause(); else void v.play().catch(() => { /* not allowed to play: the poster stays */ });
    };
    const mo = new MutationObserver(sync);
    mo.observe(html, { attributes: true, attributeFilter: ['data-motion'] });
    if (root) mo.observe(root, { attributes: true, attributeFilter: ['data-wa-ruht'] });
    sync();
    return () => mo.disconnect();
  }, [kind, still]);
  const poster = `${src}.webp?v=${ASSET_VERSION}`;
  return (
    <div className="tk-himmel" aria-hidden ref={box} data-weather={kind}>
      {still || broken === kind
        ? <img className="tk-himmel__weit" src={poster} alt="" draggable={false} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        : <video key={kind} className="tk-himmel__weit" src={`${src}.mp4?v=${ASSET_VERSION}`} poster={poster} autoPlay muted loop playsInline preload="auto" disablePictureInPicture onError={() => setBroken(kind)} />}
      {kind === 'regen' || kind === 'gewitter' ? <span className="tk-rain"><i /><i /><i /></span> : null}
    </div>
  );
}
import { ISun, IEnergy, IChevR } from './Icons';

/** Fraction of the day (0–1) of an ISO time or Date. */
const dayFrac = (t: string | Date) => { const d = typeof t === 'string' ? new Date(t) : t; return (d.getHours() * 60 + d.getMinutes()) / 1440; };

/** The day as a curve (24 hours from left to right): the sun's way rises from sunrise to its height at noon and sinks to sunset;
 *  the field under it is lit hour by hour as much as the sun really shines (`marks`, from the forecast's cloud cover); the night
 *  runs on as a low line with a few stars. What is past is bright, what is to come is fainter; the sun (by night the moon) stands
 *  on the curve at the hour it is. Drawn in a fixed field 320 wide that scales with the card. Rules `.tb*` in styles/runde/tageskarte.css. */
const W = 320, H = 32, B = 12 + H, D = 6, T = B + 16;   // width, height of the day's curve, ground line, depth of the night's curve below it, total height. (B / T is where tageskarte.css lays the edge of the clouds: change both together.)
function Tagesbogen({ rise, set, at, marks, matt }: { rise: number; set: number; at: number; marks?: Tageslicht['marks']; /** the sun is behind clouds, rain or snow now: a pale disc, no golden glow */ matt?: boolean }) {
  const id = useId().replace(/:/g, '');
  const day = at >= rise && at <= set;
  const y = (f: number) => (f >= rise && f <= set ? B - H * Math.sin(Math.PI * (f - rise) / (set - rise)) : B + D * Math.sin(Math.PI * (f < rise ? (f + 1 - set) : (f - set)) / (1 - (set - rise))));
  const line = (a: number, b: number) => { const n = Math.max(2, Math.round((b - a) * 96)); return Array.from({ length: n + 1 }, (_, i) => { const f = a + (b - a) * i / n; return `${i ? 'L' : 'M'}${(f * W).toFixed(1)} ${y(f).toFixed(1)}`; }).join(''); };
  const dayLine = line(rise, set), field = `${dayLine}L${(set * W).toFixed(1)} ${B}L${(rise * W).toFixed(1)} ${B}Z`;
  const stops = marks && marks.length > 1 ? marks : [{ pos: 0, color: 'rgb(255 138 60)' }, { pos: .2, color: 'rgb(255 204 51)' }, { pos: .8, color: 'rgb(255 204 51)' }, { pos: 1, color: 'rgb(255 138 60)' }];
  const x = at * W, yy = y(at);
  return (
    <svg className={`tb${day ? (matt ? ' tb--matt' : '') : ' tb--nacht'}`} viewBox={`0 0 ${W} ${T}`} aria-hidden>
      <defs>
        <linearGradient id={`${id}s`} gradientUnits="userSpaceOnUse" x1={rise * W} x2={set * W} y1="0" y2="0">{stops.map((m, i) => <stop key={i} offset={m.pos} stopColor={m.color} />)}</linearGradient>
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".9" /><stop offset=".55" stopColor="#fff" stopOpacity=".5" /><stop offset="1" stopColor="#fff" stopOpacity=".14" /></linearGradient>
        <mask id={`${id}m`}><rect x="0" y="0" width={W} height={T} fill={`url(#${id}f)`} /></mask>
        <clipPath id={`${id}p`}><rect x="0" y="0" width={x} height={T} /></clipPath>
        <filter id={`${id}g`} x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="3.2" /></filter>
        <radialGradient id={`${id}o`}><stop offset="0" stopColor="#fff" /><stop offset=".45" stopColor={!day ? '#eef3ff' : matt ? '#f4f7fb' : '#ffe9a6'} /><stop offset="1" stopColor={!day ? '#c9d8ff' : matt ? '#cfd9e6' : '#ffc247'} /></radialGradient>
      </defs>
      <line className="tb__grund" x1="0" x2={W} y1={B} y2={B} />
      {[.25, .5, .75].map((f) => <line key={f} className="tb__stunde" x1={f * W} x2={f * W} y1={B - 3} y2={B + 3} />)}
      <path className="tb__nacht" d={line(0, rise)} /><path className="tb__nacht" d={line(set, 1)} />
      {[[.05, 4], [.12, -3], [.2, 5], [.86, -2], [.92, 5], [.97, 1]].filter(([f]) => f < rise - .02 || f > set + .02).map(([f, dy], i) => <circle key={i} className="tb__stern" style={{ animationDelay: `${i * -.8}s` }} cx={f * W} cy={B - 9 + dy} r={i % 2 ? .9 : 1.2} />)}
      <g className="tb__kommt"><path d={field} fill={`url(#${id}s)`} mask={`url(#${id}m)`} /><path className="tb__weg" d={dayLine} stroke={`url(#${id}s)`} /></g>
      <g clipPath={`url(#${id}p)`}><path d={field} fill={`url(#${id}s)`} mask={`url(#${id}m)`} /><path className="tb__weg tb__weg--licht" d={dayLine} stroke={`url(#${id}s)`} filter={`url(#${id}g)`} /><path className="tb__weg" d={dayLine} stroke={`url(#${id}s)`} /></g>
      <circle className="tb__fuss" cx={rise * W} cy={B} r="2.6" /><circle className="tb__fuss" cx={set * W} cy={B} r="2.6" />
      <line className="tb__lot" x1={x} x2={x} y1={Math.min(yy, B) + 7} y2={Math.max(yy, B)} />
      <g className="tb__jetzt" transform={`translate(${x.toFixed(1)} ${yy.toFixed(1)})`}>
        <circle className="tb__hof" r="13" fill={!day ? '#b9ccff' : matt ? '#e4ebf3' : '#ffcf66'} />
        <circle r="8" fill={!day ? '#35537db0' : matt ? '#dbe4ee60' : '#ffbf4c50'} stroke="#ffffffbf" strokeWidth=".85" />
        {day ? <circle r="6.2" fill={`url(#${id}o)`} />
          : <path d="M2.4 -5.7 A6.2 6.2 0 1 0 5.85 2.1 A5.6 5.6 0 0 1 2.4 -5.7" fill="#fff9dc" />}
        <path d="M-5.8 -3.4 Q-4.1 -6.4 -.8 -6.6" stroke="white" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** The room of the daylight while there is nothing to draw in it: the same field, empty, over the same strip of clouds, with one line
 *  about why. It is exactly as high as the curve with its line, so the card never changes its size while the page is open: not when
 *  the forecast arrives, not when it does not (until 31.12. the room closed after 8 s and everything below jumped up by 109 px). */
function Tagesplatz() {
  const { weather, settings } = useStore(useShallow((st) => ({ weather: st.weather, settings: st.settings })));
  const setWeather = useStore((st) => st.setWeather); const laeuft = useWetterLaeuft();
  const ort = hasPlace(settings.location), fehlt = ort && !laeuft && !!weather;
  return (
    <div className="tk-day tk-day--wartet">
      <div className="tk-day__bild"><svg className="tb" viewBox={`0 0 ${W} ${T}`} aria-hidden /></div>
      <div className="tk-day__turn">
        {!ort ? <KeinOrt text="Noch kein Ort gewählt" /> : <span className="tk-day__event">{!fehlt ? 'Wetter wird geladen …' : weather.data.hourly.length ? 'Vorhersage nicht mehr aktuell' : 'Wetter nicht verfügbar'}</span>}
        {fehlt ? <button type="button" className="tk-day__neu" onClick={() => setWeather({ ...weather, fetchedAt: new Date(0).toISOString() })}>Neu versuchen</button> : null}
      </div>
    </div>
  );
}

/**
 * The card of the day, shared by the phone's start tab and the desktop start world. From top to bottom: the greeting; clock and
 * temperature on one base line; twice a line of words left and right (day and weather, date or season and place); the sun's way over
 * the sea of clouds with one line under it; the solar window (desktop) or the sentence about the workshop (phone, `satz`).
 * Figures are in the display face, all words in the text face, only the greeting is handwritten, like the quote beside it.
 * `variant="mobil"`: a `.glass.m-card`. `variant="desktop"`: a `.glass.panel`, meant for a `PanelColumn`. The quote of the day is not
 * in it on the desktop: there it has a field of its own at the right edge (`Spruchfeld` in `src/ui/Felder.tsx`).
 * Rules: `src/styles/runde/tageskarte.css` (sizes, both shells); colours: kern.css and bogenglas.css of the look.
 */
export function Tageskarte({ now, sonnenfenster, variant, danach, satz }: { now: Date; /** (desktop) when the next print gets its sun; null: not within 48 hours */ sonnenfenster?: { start: number } | null; variant: 'mobil' | 'desktop'; /** (phone) the sentence about the workshop, in the place of the solar window (it stands on Wetter and Heute) */ satz?: React.ReactNode; /** (phone) what stands between the card and the quote: a running print goes first (MStart) */ danach?: React.ReactNode }) {
  const { settings, weather } = useStore(useShallow((st) => ({ settings: st.settings, weather: st.weather })));
  const desktop = variant === 'desktop', data = weather?.data;
  // the weather right now: measured while fresh, else the running hour of the stored forecast, never an old value as the present (lib/wetterlage.ts)
  const cur = jetztWerte(data, now) ?? undefined;
  const today = todayDaily(data, now), tomorrow = today && data ? data.daily[data.daily.indexOf(today) + 1] : undefined;
  const season = resolveSeason(settings.season, now);
  const [hh, mm] = fmtTime(now).split(':');
  const [weekday, ...rest] = fmtLongDate(now).split(', ');
  const turn = sunTurn(data, now);   // "Sonnenuntergang in …": the same helper as the weather panels
  const licht = tageslicht(data?.hourly ?? [], today);
  // the sun of the day; once it has set, that of tomorrow (at 21:30 "7,5 h Sonne" is no forecast any more)
  const vorbei = !!today && now.getTime() >= new Date(today.sunset).getTime();
  const sonne = sonnenWort(vorbei ? tageslicht(data?.hourly ?? [], tomorrow) : licht, vorbei);
  const himmel = cur ? himmelKind(cur.code, cur.isDay) : null;
  // the strip under the sun's way is cut from the landscape that lies behind the whole app at this hour; the light tone takes the
  // dawn for the dark hours, so the card stays light
  const look = sceneLook(now, today?.sunrise, today?.sunset, jetztCode(data, now));
  const streifen = (phase: string) => `url("/img/sonnenpfad-${season}-${phase}.webp?v=${ASSET_VERSION}")`;
  const wolken = { '--tk-wolken': streifen(LOOK_PHASE[look]), '--tk-wolken-hell': streifen(NIGHT_LOOKS.has(look) ? 'daemmerung' : LOOK_PHASE[look]) } as CSSProperties;
  // Desktop: the column of the card is only as high as the stage leaves above the islands, and on a low window (a laptop, a
  // zoomed browser) that is less than the card needs. It never scrolls and never cuts: its contents are laid out wider and
  // shown smaller (CSS zoom) until they fit.
  const fitBody = useRef<HTMLDivElement>(null), fitInner = useRef<HTMLDivElement>(null);
  const fit = useCallback(() => {
    const body = fitBody.current, inner = fitInner.current; if (!desktop || !body || !inner) return;
    inner.style.zoom = '1'; const cs = getComputedStyle(body), need = inner.scrollHeight, have = body.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    inner.style.zoom = need > have + 1 ? String(Math.max(.55, have / need)) : '1';
  }, [desktop]);
  useLayoutEffect(() => { const body = fitBody.current; if (!desktop || !body) return; const ro = new ResizeObserver(fit); ro.observe(body); return () => ro.disconnect(); }, [desktop, fit]);
  // the card shows no seconds: its contents change with the minute, the weather, the settings - not with every tick of the clock
  useLayoutEffect(fit, [fit, hh, mm, weather, settings, sonnenfenster]);
  const zumWetter = () => navigate({ world: 'wetter' });
  const inner = (
    <>
      <div className="tk__top">
        <span className="tk__hello">{greeting(now)}{settings.userName ? `, ${settings.userName}` : ''}</span>
        <b className="tk__clock">{hh}<i>:</i>{mm}</b>
        {cur ? <div className="tk__temp" title="Zur Wetterwelt" aria-label={`${fmtNum(cur.temp)} °C, ${wmo(cur.code).label}${cur.art === 'vorhersage' ? ', laut Vorhersage' : ''}: zur Wetterwelt`} {...tipp(zumWetter)}>{himmel ? null : <WetterBild code={cur.code} isDay={cur.isDay} width={46} />}<b>{fmtNum(cur.temp)} °C</b></div> : null}
        <span className="tk__date"><b>{weekday}</b><span>{rest.join(', ')}</span></span>
        {desktop ? <span className="tk__saison">{SEASON_META[season].label} · {naechsteJahreszeit(now)}</span> : null}
        {cur ? <span className="tk__wort">{wmo(cur.code).label}</span> : null}
        {hasPlace(settings.location) ? <span className="tk__ort"><OrtKnopf name={settings.location.name} kurz />{cur ? ` · ${cur.art === 'vorhersage' ? 'Vorhersage' : 'Open-Meteo'}` : ''}</span> : null}
      </div>
      {today ? (
        <div className="tk-day" role="img" aria-label={`Tageslicht von ${fmtTime(today.sunrise)} bis ${fmtTime(today.sunset)} Uhr${turn ? `, ${turn.text}` : ''}${sonne ? `, ${vorbei ? 'Sonne ' : 'heute etwa '}${sonne}` : ''}`}>
          <div className="tk-day__bild">
            <Tagesbogen rise={dayFrac(today.sunrise)} set={dayFrac(today.sunset)} at={dayFrac(now)} marks={licht?.marks} matt={!!cur && cur.code >= 3} />
            <span className="tk-day__lbl" style={{ left: `${dayFrac(today.sunrise) * 100}%` }}>↑ {fmtTime(today.sunrise)}</span>
            <span className="tk-day__lbl" style={{ left: `${dayFrac(today.sunset) * 100}%` }}>↓ {fmtTime(today.sunset)}</span>
          </div>
          {turn ? <div className="tk-day__turn" aria-hidden>
            <span className="tk-day__event">{turn.kind === 'untergang' ? <>Noch <strong>{turn.rest.replace(/^in /, '')}</strong> hell</> : <>{turn.label} <strong>{turn.rest}</strong></>}</span>
            {sonne ? <span className="tk-day__sun"><ISun />{sonne}</span> : null}
          </div> : null}
        </div>
      ) : <Tagesplatz />}
      {satz ? <div className="tk-facts tk-facts--satz">{satz}</div> : desktop && settings.pvKwp > 0 && hasPlace(settings.location) ? <div className="tk-facts">
        <div className={`item tk-fact item--click${cur ? '' : ' tk-fact--wartet'}`} title="Zur Wetterwelt" aria-hidden={cur ? undefined : true} {...(cur ? tipp(zumWetter) : {})}><IEnergy /><b>Solarfenster</b><span>{sonnenfenster ? fensterAb(sonnenfenster.start, now) : 'keines in 48 h'}</span><IChevR aria-hidden /></div>
      </div> : null}
    </>
  );
  return desktop
    ? <section className={`glass panel tk tk--desk${himmel ? ' tk--himmel' : ''}`} style={wolken} aria-label="Heute"
        onPointerMove={spiegelung} onPointerDown={spiegelung}>
        {himmel ? <Himmel kind={himmel} /> : null}
        <Glaskante />
        <div className="panel__body" ref={fitBody}><div className="tk__fit" ref={fitInner}>{inner}</div></div>
      </section>
    : <><section className={`glass m-card m-today tk${himmel ? ' tk--himmel' : ''}`} style={wolken}
        onPointerMove={spiegelung} onPointerDown={spiegelung}>
        {himmel ? <Himmel kind={himmel} /> : null}
        <Glaskante />
        {inner}
      </section>
      {danach}{settings.showQuote && <SpruchMobil now={now} />}</>;
}
