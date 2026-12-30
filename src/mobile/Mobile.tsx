import { Projektaufgabe } from '../ui/Projektaufgabe';
import { druckzeilen, FAST_LEER_G, ueberfaellig, wartungsTermine } from '../lib/tagwerk';
import { alsNaechstes, kindWort, projektTermine, tagesAufgaben } from '../lib/heuteplan';
import { tipp } from '../ui/tipp';
import { useBambu, isBusy } from '../lib/bambu';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import './mobile.css';
import { useWasser } from '../wasser/wasser'; // nach mobile.css: die Stylesheets des Looks kommen zuletzt
import { projektBedarf } from '../lib/bedarf';
import { useStore, availableGrams, activeProjects, archivedProjects, currentTasks, printProgress, printRemainingMin, STAGE_COLOR, isProjectBlocked } from '../store';
import { useMaterialbestand, useTrocknung } from '../lib/material';
import { knappe, rollenschild, type Marke } from '../lib/rollensuche';
import { useShallow } from 'zustand/react/shallow';
import { navigate, routeHash, useRoute } from '../router';
import { kamZurueck, merkeRollstand, rollstand, startZurueck, zurueckZu } from '../lib/zurueck';
import { JetztStreifen } from './JetztStreifen';
import { useNow, sameDay } from '../lib/time';
import { fmtTime, fmtNum, fmtGrams, fmtDuration, relTime, fmtDate, fmtDayShort, resultLabel } from '../lib/format';
import { STATUS_COLOR } from '../forms/GeraetForm';
import { bestPvWindow, hasPlace, todayDaily } from '../lib/weather';
import { jetztCode } from '../lib/wetterlage';
import { IslandNav } from './IslandNav';
import { MProjektBilder, MProjektEnde, MProjektSchritt, ProjektInselBild, useProjektSchritt } from './MProjektBilder';
import { NIGHT_LOOKS, sceneLook, type Look } from '../scene/looks';
import type { Route } from '../router';
import { islandSrc, islandNightSrc, ASSET_VERSION } from '../scene/Island';
import { HeaderTools, WorkshopMark } from '../ui/TopBar';
import { Check, Progress, ProgressDial, Stack } from '../ui/Glass';
import { Jahrbuch } from '../ui/Jahrbuch';
import { archiveReports } from '../lib/jahrbuch';
import { Rollenkarte, Aufgebrauchte } from '../ui/Filamentrolle';
import { Druckplan } from '../ui/Druckplan';
import { Druckprobe } from '../ui/Druckprobe';
import { Tageskarte } from '../ui/Tageskarte';
import { Tagesstrich, useTagesband } from '../ui/Tagesband';
import { ErsteSchritte } from '../ui/ErsteSchritte';
import { Erststart } from '../ui/Erststart';
// parts that come as their own files: sheets, weather page, notes, Bambu cards (src/ui/Lazy.tsx)
import { SheetHost, MWetter, NotesField, BambuKarte, BambuWerte, BambuAmsFeld, BambuNeu, BambuBibliothek } from '../ui/Lazy';
import { CommandBar } from '../ui/CommandBar';
import { leseGrund, useNurLesen } from '../ui/Lesen';
import { Toast } from '../ui/Toast';
import { weich, leer } from '../ui/gehen';
import { Einkaufszeilen, hakeEinkauf } from '../ui/Einkaufszeilen';
import { STAGES, type Device, type Project, type Task, type WorldId } from '../types';
import type { SheetKind } from '../store';
import { IEdit, IHome, IClock, IFlag, ILayers, IList, IBolt, IGear, IPrinter, ISun, IArchive, IArrowL, IChevR, IPlus, ISkip, IPlay, ISpool, IWrench, ICal, ICart, ITrash } from '../ui/Icons';

startZurueck();   // the way back of the chips and the scroll position of a page reached with back (src/lib/zurueck.ts)

type Tab = 'start' | 'heute' | 'projekte' | 'wetter' | 'mehr';   // the weather has its own tab (owner, 1.12.: more important than the material, which is behind "Mehr" now)
/** Uhrzeit für heute, „Morgen“ für den Folgetag, sonst Wochentag und Datum. */
function dayLabel(iso: string, now: Date): string {
  const d = new Date(iso); if (sameDay(d, now)) return fmtTime(iso);
  return sameDay(d, new Date(now.getTime() + 86400_000)) ? 'Morgen' : `${fmtDayShort(iso)} ${d.getDate()}.${d.getMonth() + 1}.`;
}

/** A card of the phone. `onMore`: the whole head opens everything (the button at its end reaches over the head: runde/handy.css,
 *  .m-kopf; sign, title and count stay direct children of the h3, the look draws them there).
 *  `onAdd`: a round "+" in the head, beside the count, so that adding is not at the end of a long list (its name is `addLabel`,
 *  also as text for tools that look for the button by its words). */
function Card({ title, icon, count, children, onMore, onAdd, addLabel }: { title?: string; icon?: React.ReactNode; count?: number | string; children: React.ReactNode; onMore?: () => void; onAdd?: () => void; addLabel?: string }) {
  return <section className="glass m-card">{title ? <h3 className={onMore ? 'm-kopfzeile' : undefined}>
    {icon}<span className="m-kopf__titel">{title}</span>{count !== undefined ? <span className="cnt pill xs">{count}</span> : null}
    {onAdd ? <button className="btn btn--icon btn--ghost m-plus" onClick={onAdd} title={addLabel}><IPlus aria-hidden /><span className="m-nur-sr">{addLabel}</span></button> : null}
    {onMore ? <button className="m-kopf" onClick={onMore} aria-label={`${title}: alles anzeigen`}><IChevR aria-hidden /></button> : null}
  </h3> : null}{children}</section>;
}

/** Where a row of „Als Nächstes“ leads (its key says what it is: src/lib/heuteplan.ts, alsNaechstes): a print to its sheet,
 *  maintenance to its device, a task to its project (or its device), a project date to the project, an appointment to Heute. */
function naechstesZiel(key: string, w: { tasks: Task[]; devices: Device[]; projects: Project[] }, openSheet: (sh: SheetKind) => void): () => void {
  const id = key.slice(2), heute = () => navigate({ world: 'heute' });
  const projekt = (pid?: string) => (pid && w.projects.some((p) => p.id === pid && !p.deletedAt) ? () => navigate({ world: 'projekte', projectId: pid }) : undefined);
  if (key.startsWith('d:')) return () => openSheet({ kind: 'druck', printId: id });
  if (key.startsWith('w:')) { const d = w.devices.find((x) => x.maintenance.some((m) => m.id === id)); return d ? () => openSheet({ kind: 'geraet', deviceId: d.id }) : heute; }
  if (key.startsWith('t:')) { const t = w.tasks.find((x) => x.id === id); const d = t?.deviceId && w.devices.some((x) => x.id === t.deviceId) ? t.deviceId : undefined; return projekt(t?.projectId) ?? (d ? () => openSheet({ kind: 'geraet', deviceId: d }) : heute); }
  if (key.startsWith('p:')) return projekt(id.replace(/:(start|ende)$/, '')) ?? heute;
  return heute;
}

/** The small island of a row (project list, archive): the project's own photo, or its library island. */
/** „Läuft gerade“: the small Druck island with its lights on beside a running print (light where work is done). By day its own
 *  night picture lies over the day picture and only what is brighter shows; by night the night picture stands alone (mobile.css, block „Lebenszeichen“). */
function Werkstattlicht() {
  return <span className="m-licht" aria-hidden><img src={islandSrc('druck', 256)} alt="" width={256} height={167} /><img className="m-licht__an" src={islandNightSrc('druck', 256)} alt="" width={256} height={167} /></span>;
}
/** (Runde 3c) The island of a page at its top right corner, where the page has room for it: beside "← Mehr" on Material and Archiv,
 *  in the empty corner of the weather card. A picture only: it takes no height, no tap and no words, and rolls away with the
 *  page (.m-seiteninsel, runde/handy.css). Heute and Projekte have no free corner (count, "+") and go without, Mehr
 *  shows its two on the tiles; the weather page goes without while it has no forecast (its words stand in that corner then). */
const SEITENINSEL: Partial<Record<Scene, WorldId>> = { material: 'material', archiv: 'archiv', wetter: 'wetter' };
function Seiteninsel({ scene, night }: { scene: Scene; night: boolean }) {
  const w = SEITENINSEL[scene]; if (!w) return null;
  return <img className={`m-seiteninsel m-seiteninsel--${w}`} src={(night ? islandNightSrc : islandSrc)(w, 256)} alt="" aria-hidden draggable={false} decoding="async" onError={(e) => { e.currentTarget.hidden = true; }} />;
}
/** The two tiles of "Mehr" that lead to a page show the island that stands on it. */
const Kachelinsel = ({ w, night }: { w: 'material' | 'archiv'; night: boolean }) => <img className="m-kachel__insel" src={(night ? islandNightSrc : islandSrc)(w, 256)} alt="" aria-hidden draggable={false} decoding="async" />;
function InselMini({ p }: { p: Project }) {
  return p.island.kind === 'eigenes' && p.island.photoDataUrl ? <div className="thumb m-insel-mini m-insel-mini--foto"><img src={p.island.photoDataUrl} alt="" /></div> : <div className="m-insel-mini"><ProjektInselBild id={p.island.libraryId} w={256} /></div>;
}

/** The picture behind the phone shell: one per page, by day and by night (seite-<key>-nacht), whatever the weather (the user's own portrait
 *  pictures, 830x1896; scripts/optimize-scenes.mjs makes the widths). The same address in the page and in the preloading
 *  below (the browser picks one candidate of the srcset for both). ?v= because the CDN and browsers keep /img/* for a year
 *  (ASSET_VERSION, Island.tsx). Keys also in scripts/check-hintergruende.mjs. */
type Scene = 'start' | 'heute' | 'projekte' | 'innen' | 'druck' | 'material' | 'wetter' | 'archiv';
/** By night every page has its own picture of the same place under the moon (seite-<key>-nacht). */
const sceneFile = (k: Scene, night: boolean, w: number) => `/img/seite-${k}${night ? '-nacht' : ''}-${w}.webp?v=${ASSET_VERSION}`;
const sceneSrc = (k: Scene, night = false) => sceneFile(k, night, 830);
const sceneSrcSet = (k: Scene, night = false) => `${sceneFile(k, night, 540)} 540w, ${sceneSrc(k, night)} 830w, ${sceneFile(k, night, 1290)} 1290w`;
const TAB_SCENES: Scene[] = ['start', 'heute', 'projekte', 'material', 'druck', 'wetter', 'archiv'];   // the pictures of the five tabs ("Mehr" opens on "druck") and of material and archive behind "Mehr"
/** Loads the pictures of the other tabs AHEAD, but only once the page is done with its own: the window has loaded, every picture
 *  and film in view has arrived (the page's background, the islands, the sky of the card of the day), nothing else has come
 *  in for a moment (pictures the stylesheet asks for cannot be seen any other way) and the browser is idle. Then one picture
 *  after the other, the likeliest next page first; before each one the page is looked at again (another tab opened
 *  meanwhile: its pictures go first). Once per start of the phone view and once more when day turns to night or back. Not
 *  at all when the connection asks to save data or reports 2g. Each picture is handed to the water look, which makes it
 *  ready for its drops (Wasser.warm). So the first visit of a tab waits neither for the network nor for the picture inside
 *  the drops, and the first visit of the app does not share its line with pictures nobody sees.
 *  (Until 29.12.: all six at once, 1.2 s after the start; on a slow line that was in the middle of the page's own pictures.) */
function usePreloadScenes(current: Scene, night: boolean) {
  useEffect(() => {
    const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
    if (nav.connection?.saveData || /2g$/.test(nav.connection?.effectiveType ?? '')) return;   // ("slow-2g" and "2g")
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const BAR: Scene[] = ['start', 'heute', 'projekte', 'wetter', 'druck', 'material', 'archiv'];   // the order of the tab bar, then what lies behind "Mehr"
    const queue = TAB_SCENES.filter((k) => k !== current).sort((a, b) => BAR.indexOf(a) - BAR.indexOf(b));
    const EVENTS = ['load', 'error', 'canplaythrough', 'suspend', 'abort', 'emptied'];   // (none of them bubbles: caught on the way down)
    const QUIET = 1500;                                           // ms without anything arriving before the line counts as free
    let stopped = false, timer = 0, idle = 0, since = 0, last = performance.now();
    // whatever arrives moves the quiet moment on; the scene pictures do not (the store's own, and the page's is an <img> below)
    let seen: PerformanceObserver | null = null;
    try { seen = new PerformanceObserver((l) => { if (l.getEntries().some((e) => !e.name.includes('/img/seite-'))) last = performance.now(); }); seen.observe({ type: 'resource' }); } catch { /* no such observer: pictures and films in view still count */ }
    // what the page itself is still fetching: a picture in view that has not arrived, a film in view that is still coming
    const busy = () => {
      const inView = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight; };
      return [...document.querySelectorAll('img')].some((i) => !i.complete && inView(i)) || [...document.querySelectorAll('video')].some((v) => v.networkState === 2 && inView(v));
    };
    const unwait = () => { if (!since) return; since = 0; EVENTS.forEach((n) => document.removeEventListener(n, look, true)); window.removeEventListener('load', look); };
    const fetchOne = () => {
      idle = 0; const k = queue.shift(); if (stopped || !k) return;
      const img = new Image(); img.decoding = 'async'; img.setAttribute('fetchpriority', 'low');
      img.onload = img.onerror = () => { img.onload = img.onerror = null; look(); };   // (a broken address does not hold up the ones behind it)
      img.sizes = '100vw'; img.srcset = sceneSrcSet(k, night); img.src = sceneSrc(k, night);   // (sizes before srcset, as the page has them)
      window.Wasser?.warm?.(img);
    };
    function look() {
      if (stopped || idle) return;
      window.clearTimeout(timer); timer = 0;
      if (!queue.length) { unwait(); seen?.disconnect(); return; }
      // (a picture that left the page takes its events with it, and a film says nothing when its last piece has come: look again soon)
      const wait = document.readyState !== 'complete' || busy() ? QUIET : QUIET - (performance.now() - last);
      if (wait > 0) {
        if (!since) { since = Date.now(); EVENTS.forEach((n) => document.addEventListener(n, look, true)); window.addEventListener('load', look); }
        if (Date.now() - since > 60_000) { unwait(); seen?.disconnect(); return; }   // a line this slow has no room for pictures ahead
        timer = window.setTimeout(look, wait + 20);
        return;
      }
      unwait();
      idle = w.requestIdleCallback ? w.requestIdleCallback(fetchOne, { timeout: 1500 }) : window.setTimeout(fetchOne, 200);
    }
    timer = window.setTimeout(look, 1200);   // (parts that come a little later, as the sky after the forecast, are on the page by then)
    return () => { stopped = true; window.clearTimeout(timer); unwait(); seen?.disconnect(); if (idle) { if (w.cancelIdleCallback) w.cancelIdleCallback(idle); else window.clearTimeout(idle); } };
  }, [night]); // eslint-disable-line react-hooks/exhaustive-deps
}

type Bg = { src: string; srcSet?: string };
/** CSS time ("0.62s", "620ms") in ms. */
const cssMs = (v: string) => { const n = parseFloat(v); return !(n > 0) ? 0 : /ms\s*$/.test(v) ? n : n * 1000; };
/** The picture behind the phone shell. A new ADDRESS (another page's picture) is not cut in:
 *  the new picture lies over the old one, invisible while it loads (data-szene="laedt", mobile.css), fades in once it is loaded
 *  and decoded (data-szene="kommt": the look's --wa-t-szene and --wa-ease-szene, mobil.css), and only then the old one goes.
 *  Never more than two pictures: a newer address replaces one that is still on its way. Where the fade has no animation (no
 *  look, reduced motion) the new one replaces the old one as soon as it has loaded. Nothing shows dark or empty in between.
 *  The look's drops take the newest picture and blend the two as the page does (wasser.js, option "scene"). */
function SceneBg({ src, srcSet }: Bg) {
  const [base, setBase] = useState<Bg>({ src, srcSet });
  const [next, setNext] = useState<(Bg & { on: boolean; bad?: boolean }) | null>(null);
  // follow the wanted address (state adjusted while rendering: React's way for state derived from props)
  if (src === base.src) { if (next) setNext(null); }
  else if (!next || next.src !== src) setNext({ src, srcSet, on: false });
  const img = useRef<HTMLImageElement | null>(null);
  const cur = useRef(next); cur.current = next;
  const finish = (want: string) => { const n = cur.current; if (!n || n.src !== want) return; setBase({ src: n.src, srcSet: n.srcSet }); setNext(null); };
  const ready = (el: HTMLImageElement, want: string) => {
    const go = () => setNext((n) => (n && n.src === want && !n.on ? { ...n, on: true } : n));
    (el.decode ? el.decode() : Promise.resolve()).then(go, go);
  };
  // already in the cache: no load event may come
  useEffect(() => { const el = img.current; if (next && !next.on && el && el.complete && el.naturalWidth) ready(el, next.src); }, [next?.src]); // eslint-disable-line react-hooks/exhaustive-deps
  // fading: wait for its end (at the latest its time and a little more); no fade at all: done at once
  useLayoutEffect(() => {
    const el = img.current; if (!next?.on || !el) return;
    const cs = getComputedStyle(el), t = cssMs(cs.animationDuration) + cssMs(cs.animationDelay);
    if (cs.animationName === 'none' || !t) { finish(next.src); return; }
    const want = next.src, timer = window.setTimeout(() => finish(want), t + 250);
    return () => window.clearTimeout(timer);
  }, [next?.on, next?.src]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="m-bg" aria-hidden>
      {/* the page's own background goes first on the line (the store pictures of usePreloadScenes ask with "low") */}
      <img key={base.src} fetchPriority="high" src={base.src} srcSet={base.srcSet} sizes="100vw" alt="" />
      {next && !next.bad ? <img key={next.src} ref={img} fetchPriority="high" src={next.src} srcSet={next.srcSet} sizes="100vw" alt="" decoding="async" data-szene={next.on ? 'kommt' : 'laedt'}
        onLoad={(e) => ready(e.currentTarget, next.src)} onError={() => setNext((n) => (n && n.src === next.src ? { ...n, bad: true } : n))}
        onAnimationEnd={(e) => { if (e.target === e.currentTarget) finish(next.src); }} /> : null}
    </div>
  );
}

export function Mobile() {
  const route = useRoute();
  const now = useNow(10_000);   // (Runde 3, T9) nothing on the phone shows seconds: percent and rest time move every ten seconds, the clock at the full minute (one of the steps)
  const s = useStore(useShallow((st) => ({ settings: st.settings, weather: st.weather, sheet: st.ui.sheet, commandOpen: st.ui.commandOpen, projects: st.projects })));
  useWasser();
  const today = todayDaily(s.weather?.data, now);
  const look: Look = sceneLook(now, today?.sunrise, today?.sunset, jetztCode(s.weather?.data, now));
  const tab: Tab = route.world === 'heute' ? 'heute' : route.world === 'projekte' ? 'projekte' : route.world === 'wetter' ? 'wetter' : route.world === 'start' ? 'start' : 'mehr';
  const project = route.world === 'projekte' && route.projectId ? s.projects.find((p) => p.id === route.projectId && !p.deletedAt) : undefined;
  const main = useRef<HTMLElement>(null);
  // a tap on the tab that is open already rolls its page to the top (softly; at once with reduced motion)
  const go = (t: Tab) => {
    const ziel: Route = { world: t === 'mehr' ? 'druck' : t };
    if (route.world === ziel.world && !route.projectId) { main.current?.scrollTo({ top: 0, behavior: document.documentElement.dataset.motion === 'reduziert' || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
    navigate(ziel);
  };
  // a page reached with the browser's back or forward opens where it was left; a page opened anew starts at the top
  const hash = routeHash(route);
  useLayoutEffect(() => {
    const el = main.current; if (!el) return;
    if (!kamZurueck()) { merkeRollstand(hash, 0); return; }
    const want = rollstand(hash); if (!want) return;
    let n = 0, raf = 0;   // (parts that arrive a moment later make the page long enough: tried again for half a second)
    const set = () => { el.scrollTop = want; if (Math.abs(el.scrollTop - want) > 2 && n++ < 30) raf = requestAnimationFrame(set); };
    set();
    return () => cancelAnimationFrame(raf);
  }, [hash]);
  // background: one picture per page (tab, the open project, the worlds behind "Mehr"); a new one fades in (SceneBg)
  const scene: Scene = project ? 'innen' : tab === 'mehr' ? (route.world === 'material' ? 'material' : route.world === 'archiv' ? 'archiv' : 'druck') : tab;
  const night = look === 'nacht';
  usePreloadScenes(scene, night);
  const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [{ id: 'start', label: 'Start', icon: <IHome /> }, { id: 'heute', label: 'Heute', icon: <IClock /> }, { id: 'projekte', label: 'Projekte', icon: <IFlag /> }, { id: 'wetter', label: 'Wetter', icon: <ISun /> }, { id: 'mehr', label: 'Mehr', icon: <IList /> }];

  return (
    <div className="m-shell" data-wasser="mobil" data-look={look} data-nacht={look === 'blau' || look === 'daemmerung' ? 'daemmer' : undefined}>
      <SceneBg src={sceneSrc(scene, night)} srcSet={sceneSrcSet(scene, night)} />
      <header className="m-head">
        <WorkshopMark mobile />
        <HeaderTools now={now} mobile />
      </header>
      <main className="m-main" ref={main} data-seite={scene} key={scene + (project?.id ?? '')} onScroll={(e) => merkeRollstand(hash, e.currentTarget.scrollTop)}>
        {scene === 'wetter' && !(hasPlace(s.settings.location) && s.weather?.data) ? null : <Seiteninsel key={`${scene}${NIGHT_LOOKS.has(look)}`} scene={scene} night={NIGHT_LOOKS.has(look)} />}
        {tab === 'start' ? <MStart now={now} look={look} /> : tab === 'heute' ? <MHeute now={now} /> : tab === 'projekte' ? (project ? <MProjekt p={project} now={now} /> : <MProjekte />) : tab === 'wetter' ? <MWetter now={now} /> : route.world === 'material' ? <><button className="m-back" onClick={() => zurueckZu(routeHash({ world: 'druck' }))}><IArrowL width={16} height={16} /> Mehr</button><MMaterial /></> : <MMehr now={now} world={route.world} night={NIGHT_LOOKS.has(look)} />}
      </main>
      {/* the running print above the bar of tabs (JetztStreifen.tsx); on Start the card „Läuft gerade“ says it */}
      <JetztStreifen start={tab === 'start'} />
      <nav className="glass glass--strong m-tabs" aria-label="Bereiche">
        {TABS.map((t) => <button key={t.id} className={t.id === tab ? 'on' : ''} onClick={() => go(t.id)} aria-current={t.id === tab ? 'page' : undefined}>{t.icon}<span>{t.label}</span></button>)}
      </nav>
      {s.sheet ? <SheetHost sheet={s.sheet} /> : null}
      {s.commandOpen ? <CommandBar mobile /> : null}
      <Toast />
    </div>
  );
}

function MStart({ now, look }: { now: Date; look: Look }) {
  const { settings, weather, prints, devices, appointments, tasks, projects } = useStore(useShallow((st) => ({ settings: st.settings, weather: st.weather, prints: st.prints, devices: st.devices, appointments: st.appointments, tasks: st.tasks, projects: st.projects })));
  const openSheet = useStore((st) => st.openSheet);
  const running = druckzeilen({ prints, devices }, now.getTime(), useBambu().devices);   // (the same rows and numbers as on Heute)
  const pv = weather?.data.hourly.length ? bestPvWindow(weather.data.hourly, settings.pvKwp, 3, now) : null;
  // (30.12.) what has a date within a week, of every kind: dated tasks, project dates and maintenance were missing here (src/lib/heuteplan.ts)
  const FARBE = { druck: '#7cc6ff', termin: '#c59bff', wartung: '#ffb547', aufgabe: '#4ccf7a', projekt: '#7cc6ff' } as const;
  const events = alsNaechstes({ prints, appointments, wartung: wartungsTermine(devices, now, 7 * 24), tasks: currentTasks(tasks, projects), projects }, now).slice(0, 3).map((e) => ({ ...e, color: FARBE[e.art] }));
  const ziel = (key: string) => naechstesZiel(key, { tasks, devices, projects }, openSheet);
  // (Runde 3) while a print runs or a result waits, it stands right under the card of the day; the quote follows the islands
  const laeuft = (
    <Card title="Läuft gerade" icon={<IPrinter />} count={running.length} onMore={() => navigate({ world: 'druck' })}>
      {running.length === 0 ? <span className="muted small">Kein Druck läuft.</span> : running.map((z) => (
        <div key={z.key} className="m-row m-row--click" {...tipp(() => (z.print ? openSheet({ kind: 'druck', printId: z.print.id }) : navigate({ world: 'druck' })))}>
          <Werkstattlicht />
          <div className="col grow" style={{ gap: 5 }}><div className="row row--between"><b className="small">{z.name}</b><b className="small" style={{ flex: 'none' }}>{fmtNum(z.pct)} %</b></div><Progress value={z.pct} /><span className="xs muted">{[z.stand === 'Ergebnis buchen' ? 'Zeit abgelaufen, Ergebnis buchen' : z.stand, devices.find((d) => d.id === z.printerId)?.name, projects.find((x) => x.id === z.print?.projectId)?.name].filter(Boolean).join(' · ')}</span></div>
          <IChevR className="muted m-row__pfeil" aria-hidden />
        </div>
      ))}
    </Card>
  );
  const vorn = running.length > 0;
  return (
    <>
      {/* the very first start: one sentence about the example workshop */}
      <Erststart variant="mobil" />
      <Tageskarte now={now} pvStart={pv?.start} variant="mobil" danach={vorn ? <>{laeuft}<ErsteSchritte variant="mobil" /><IslandNav look={look} /></> : undefined} />
      {/* the way into an empty workshop of one's own (never in the example) */}
      {vorn ? null : <><ErsteSchritte variant="mobil" /><IslandNav look={look} />{laeuft}</>}
      <Card title="Als Nächstes" icon={<ICal />} onMore={() => navigate({ world: 'heute' })}>
        {events.length === 0 ? <span className="muted small">Nichts anstehend.</span> : events.map((e) => <div key={e.key} className="m-row m-row--click" {...tipp(ziel(e.key))}><i className="dot" style={{ background: e.color }} /><span className="muted" style={{ width: 52, flex: 'none' }}>{e.t}</span><span className="grow m-zwei">{e.text}</span><IChevR className="muted m-row__pfeil" aria-hidden /></div>)}
      </Card>
    </>
  );
}

/** The words of a task on „Heute“. A task of a project (or of a device) opens it with a tap on its words; the tick and
 *  „überspringen“ beside it stay their own buttons. */
function Aufgabenziel({ t, projects, devices, now }: { t: Task; projects: Project[]; devices: Device[]; now: Date }) {
  const openSheet = useStore((st) => st.openSheet);
  const p = projects.find((x) => x.id === t.projectId && !x.deletedAt), d = p ? undefined : devices.find((x) => x.id === t.deviceId);
  const text = <span className="col grow" style={{ gap: 1 }}><span>{t.title}</span><span className="xs muted">{p?.name ?? d?.name ?? kindWort(t.kind)}{t.due ? ` · ${relTime(t.due, now.getTime())}` : ''}</span></span>;
  if (!p && !d) return text;
  return <button className="m-row__ziel grow" onClick={() => (p ? navigate({ world: 'projekte', projectId: p.id }) : d ? openSheet({ kind: 'geraet', deviceId: d.id }) : undefined)} aria-label={`${t.title}: ${p ? `Projekt ${p.name}` : d?.name} öffnen`}>{text}<IChevR className="muted m-row__pfeil" aria-hidden /></button>;
}

function MHeute({ now }: { now: Date }) {
  const { tasks, appointments, devices, projects, prints } = useStore(useShallow((st) => ({ tasks: st.tasks, appointments: st.appointments, devices: st.devices, projects: st.projects, prints: st.prints })));
  const a = useStore(useShallow((st) => ({ toggleTask: st.toggleTask, skipTask: st.skipTask, toggleMaintenance: st.toggleMaintenance, startNextPrint: st.startNextPrint, openSheet: st.openSheet })));
  const mine = currentTasks(tasks, projects);   // tasks of archived or deleted projects rest with their project
  const open = tagesAufgaben(mine, now).zeilen.map((z) => z.t);   // (30.12.) in the order of the day: overdue, today, without a date, later
  const done = mine.filter((t) => t.done).length;
  const due = wartungsTermine(devices, now, 72);
  const dates = projektTermine(projects, now);   // (30.12.) the dates a person gave a project
  const upcoming = appointments.filter((x) => new Date(x.at).getTime() > now.getTime() - 3600_000).sort((x, y) => x.at.localeCompare(y.at)).slice(0, 3);
  const queued = prints.filter((p) => p.status === 'wartend');
  const printers = devices.filter((d) => d.kind === 'drucker');
  const [alle, setAlle] = useState(false);
  const kurz = !alle && open.length > 9;   // a long list shows the pressing ones first, the rest on one tap
  const band = useTagesband(now);   // (wave C) the day as one line; the solar window stands on it
  const zeilen = druckzeilen({ prints, devices }, now.getTime(), useBambu().devices);   // (what the band knows: a print only the printer reports too)
  return (
    <>
      {band ? <Card title="Dein Tag" icon={<ICal />}><Tagesstrich b={band} /></Card> : null}
      <Card title="Aufgaben" icon={<IClock />} count={`${open.length} offen`}>
        {open.length === 0 ? <span {...leer()} className="muted small">{done ? `Alles erledigt (${done}).` : 'Noch keine Aufgaben. Aufgaben legst du im Projekt an.'}</span> : (kurz ? open.slice(0, 8) : open).map((t) => (
          <div key={t.id} {...weich(t.id)} className="m-row"><Check on={t.done} label={`${t.title}: als erledigt markieren`} onClick={() => a.toggleTask(t.id)} /><Aufgabenziel t={t} projects={projects} devices={devices} now={now} /><button className="btn btn--icon btn--ghost" onClick={() => a.skipTask(t.id)} aria-label={`${t.title}: überspringen`}><ISkip width={16} height={16} /></button></div>
        ))}
        {kurz ? <button className="btn btn--ghost" onClick={() => setAlle(true)}>{open.length - 8} weitere Aufgaben zeigen</button> : null}
      </Card>
      <Card title="Drucker" icon={<IPrinter />}>
        {printers.length === 0 ? <div className="col" style={{ gap: 8 }}><span className="muted small">Noch kein Drucker angelegt.</span><button className="btn btn--primary" onClick={() => a.openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}><IPlus width={14} height={14} /> Drucker anlegen</button></div> : null}
        {printers.map((d) => { const z = zeilen.find((x) => x.printerId === d.id), job = z?.print; return <div key={d.id} className="m-row m-row--click" {...tipp(() => a.openSheet(job ? { kind: 'druck', printId: job.id } : { kind: 'geraet', deviceId: d.id }))}><i className="dot" style={{ background: z ? '#7cc6ff' : STATUS_COLOR[d.status] ?? '#4ccf7a' }} /><div className="col grow" style={{ gap: 1 }}><b className="small">{d.name}</b><span className="xs muted">{z ? [z.name === d.name ? '' : z.name, z.stand === 'Ergebnis buchen' ? '' : `${fmtNum(z.pct)} %`, z.stand].filter(Boolean).join(' · ') : d.status}</span></div>{!job && d.status === 'bereit' && queued.some((q) => q.printerId === d.id) ? <button className="btn btn--sm btn--primary" onClick={(e) => { e.stopPropagation(); a.startNextPrint(d.id); }}><IPlay width={12} height={12} /> Start</button> : null}<IChevR className="muted m-row__pfeil" aria-hidden /></div>; })}
        {zeilen.filter((z) => !z.print && !z.printerId).map((z) => <div key={z.key} className="m-row m-row--click" {...tipp(() => navigate({ world: 'druck' }))}><i className="dot" style={{ background: '#7cc6ff' }} /><div className="col grow" style={{ gap: 1 }}><b className="small">{z.name}</b><span className="xs muted">{fmtNum(z.pct)} % · {z.stand}</span></div><IChevR className="muted m-row__pfeil" aria-hidden /></div>)}
      </Card>
      <Card title="Termine & Wartung" icon={<ICal />}>
        {upcoming.map((x) => <div key={x.id} className="m-row"><i className="dot" style={{ background: '#c59bff' }} /><span className="muted" style={{ width: 62 }}>{dayLabel(x.at, now)}</span><span className="grow m-zwei">{x.title}</span></div>)}
        {dates.map((x) => <div key={x.key} className="m-row m-row--click" {...tipp(() => navigate({ world: 'projekte', projectId: x.projectId }))}><i className="dot" style={{ background: x.late ? '#ffb547' : '#7cc6ff' }} /><span className="muted" style={{ width: 62 }}>{x.late ? 'Überfällig' : x.wann.charAt(0).toUpperCase() + x.wann.slice(1)}</span><span className="grow m-zwei">{x.text}</span><IChevR className="muted m-row__pfeil" aria-hidden /></div>)}
        {due.map(({ d, m, wann }) => (
          <div key={m.id} {...weich(m.id)} className="m-row">
            <Check on={m.done} label={`${d.name}: ${m.title}: als erledigt markieren`} onClick={() => a.toggleMaintenance(d.id, m.id)} />
            <div className="col grow" style={{ gap: 1 }}>
              <span>{d.name}: {m.title}</span>
              <span className="xs muted">{wann}</span>
            </div>
          </div>
        ))}
        {upcoming.length + due.length + dates.length === 0 ? <span {...leer()} className="muted small">Nichts anstehend.</span> : null}
      </Card>
    </>
  );
}

function MProjekte() {
  const projects = useStore((st) => st.projects); const spools = useStore((st) => st.spools); const prints = useStore((st) => st.prints); const devices = useStore((st) => st.devices); const openSheet = useStore((st) => st.openSheet);
  const list = activeProjects(projects); const arch = archivedProjects(projects).length;
  const blocked = (p: Project) => isProjectBlocked(p, { spools, prints, devices }, Date.now());   // the one rule of the store, as on the desktop
  return (
    <Card title="Projekte" icon={<IFlag />} count={list.length} onAdd={list.length ? () => openSheet({ kind: 'projektForm' }) : undefined} addLabel="Neues Projekt">
      {list.length === 0 ? <span className="muted small">{arch ? `Kein laufendes Projekt. ${arch === 1 ? '1 Projekt liegt' : `${arch} Projekte liegen`} im Archiv.` : 'Noch kein Projekt. Leg dein erstes Projekt an: eine Idee und ein Name reichen für den Anfang.'}</span> : null}
      {list.map(p => {
        const stopped = blocked(p);
        return (
          <div key={p.id} className="m-row m-row--click project-preview" {...tipp(() => navigate({ world: 'projekte', projectId: p.id }))}>
            <InselMini p={p} />
            <div className="project-preview__body">
              <div className="row">
                <b className="small">{p.name}</b>
                {p.favorite && <span className="project-star">★</span>}
              </div>
              <Progress value={p.progress} />
              <span className={stopped ? 'xs project-blocked' : 'xs muted'}>
                <i className="dot" style={{ background: stopped ? '#ff6b6b' : STAGE_COLOR[p.stage] }} />
                {stopped ? 'Blockiert' : p.stage} · {p.progress} %
              </span>
            </div>
            <IChevR className="muted" />
          </div>
        );
      })}
      {list.length === 0 ? <button className="btn btn--primary" onClick={() => openSheet({ kind: 'projektForm' })}><IPlus width={14} height={14} /> Neues Projekt</button> : null}
      {list.length === 0 && arch ? <button className="btn" onClick={() => navigate({ world: 'archiv' })}><IArchive width={14} height={14} /> Zum Archiv</button> : null}
    </Card>
  );
}

function MProjekt({ p, now }: { p: Project; now: Date }) {
  const st = useStore();
  const tasks = st.tasks.filter((t) => t.projectId === p.id).sort((a, b) => a.order - b.order);
  const prints = st.prints.filter((pr) => pr.projectId === p.id).sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? ''));
  const ms = [...p.milestones].sort((a, b) => a.order - b.order);
  const schritt = useProjektSchritt(p);   // the main button follows the next step (src/lib/naechsterSchritt.ts); „Abschließen“ stays as a quiet button
  return (
    <>
      <button className="m-back" onClick={() => zurueckZu(routeHash({ world: 'projekte' }))}><IArrowL width={16} height={16} /> Projekte</button>
      <div className={`m-insel${p.island.kind === 'eigenes' && p.island.photoDataUrl ? ' m-insel--foto' : ''}`} aria-hidden>{p.island.kind === 'eigenes' && p.island.photoDataUrl ? <img src={p.island.photoDataUrl} alt="" /> : <ProjektInselBild id={p.island.libraryId} w={640} />}</div>
      <Card>
        <div className="m-hero project-summary">
          <div className="col grow">
            <h2>{p.name}</h2>
            {p.description && <span className="small muted">{p.description}</span>}
          </div>
          <ProgressDial value={p.progress} />
        </div>
        {/* an archived project rests: its station stays „Abgeschlossen“ and no print is planned until it is opened again */}
        {p.archivedAt ? <span className="pill pill--acc xs" style={{ alignSelf: 'flex-start' }}>Archiviert {fmtDate(p.archivedAt)}</span> : null}
        <MProjektSchritt p={p} />
        <div className="row project-stage">
          <select className="select" style={{ flex: 1 }} value={p.stage} disabled={!!p.archivedAt}
            aria-label="Entwicklungsstation" title={p.archivedAt ? 'Archiviert: zum Ändern das Projekt wieder öffnen' : undefined}
            onChange={(e) => st.setStage(p.id, e.target.value as Project['stage'])}>
            {STAGES.map(x => <option key={x}>{x}</option>)}
          </select>
          <MProjektEnde p={p} now={now} />
        </div>
        <div className="project-actions">
          <button className="btn btn--sm" onClick={() => st.openSheet({ kind: 'projektForm', projectId: p.id })}>
            <IEdit width={15} height={15} /> Bearbeiten
          </button>
          {!p.archivedAt && schritt?.art !== 'planen' ? <button className="btn btn--sm" onClick={() => st.openSheet({ kind: 'neuerDruck', projectId: p.id })}>
            <IPrinter width={13} height={13} /> Druck planen
          </button> : null}
          {!p.archivedAt ? (schritt?.art === 'abschliessen' ? null : <button className="btn btn--sm" onClick={() => st.openSheet({ kind: 'abschliessen', projectId: p.id })}>
            <IArchive width={13} height={13} /> Abschließen
          </button>) : <button className="btn btn--sm btn--primary" onClick={() => st.reopenProject(p.id)}>
            Wieder öffnen
          </button>}
        </div>
      </Card>
      <button className="btn" type="button" onClick={() => st.openSheet({ kind: 'projektDetail', projectId:p.id, tab:'dateien' })}>
        <ILayers width={16} height={16} /> Dateien &amp; 3D-Ansicht
      </button>
      <MProjektBilder p={p} />
      <Card title="Meilensteine" icon={<IFlag />} onMore={() => st.openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'meilensteine' })}>
        <div className="m-ms">{ms.map((m) => <div key={m.id} className="m-row"><Check on={m.done} skip={m.skipped} onClick={() => st.setMilestone(p.id, m.id, { done: !m.done, skipped: false })} /><span className={m.done || m.skipped ? 'grow muted' : 'grow'} style={{ textDecoration: m.skipped ? 'line-through' : undefined }}>{m.title}</span></div>)}</div>
      </Card>
      <Card title="Aufgaben" icon={<IClock />} count={tasks.filter((t) => !t.done && !t.skipped).length} onMore={() => st.openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'aufgaben' })}>
        <Projektaufgabe key={p.id} projectId={p.id} />
        {tasks.filter((t) => !t.done && !t.skipped).map((t) => <div key={t.id} {...weich(t.id)} className="m-row"><Check on={t.done} onClick={() => st.toggleTask(t.id)} /><span className="grow">{t.title}</span></div>)}
      </Card>
      <Card title="Drucke" icon={<IPrinter />} count={prints.length} onMore={() => st.openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'drucke' })}>
        {prints.length === 0 ? <span className="muted small">Noch kein Druck.</span> : prints.slice(0, 4).map((pr) => <div key={pr.id} className="m-row m-row--click" {...tipp(() => st.openSheet({ kind: 'druck', printId: pr.id }))}><i className="dot" style={{ background: pr.status === 'läuft' ? '#7cc6ff' : pr.result === 'erfolg' ? '#4ccf7a' : pr.result === 'fehldruck' ? '#ff6b6b' : pr.result === 'nacharbeit' ? '#ffb547' : '#8a8f96' }} /><div className="col grow" style={{ gap: 1 }}><span className="small">{pr.name}</span><span className="xs muted">{pr.status === 'läuft' ? `${Math.round(printProgress(pr, now.getTime()) * 100)} % · noch ${fmtDuration(printRemainingMin(pr, now.getTime()))}` : pr.status === 'fertig' ? `${resultLabel(pr.result) || 'fertig'} · ${fmtDate(pr.finishedAt)}` : pr.status}</span></div><IChevR className="muted m-row__pfeil" aria-hidden /></div>)}
      </Card>
      <Card title="Material" icon={<ILayers />} onMore={() => st.openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'material' })}>
        {p.requiredSpools.length === 0 ? <span className="muted small">Kein Bedarf hinterlegt.</span> : projektBedarf(p.id, st.projects, st.spools, st.prints).map((b) => { const sp = b.sp; const avail = availableGrams(sp); return <div key={sp.id} className="m-row"><span className="swatch" style={{ background: sp.colorHex }} /><div className="col grow" style={{ gap: 3 }}><div className="row row--between small"><span>{sp.label}</span><b>{b.printed > 0 ? `${fmtGrams(b.printed)} von ${fmtGrams(b.need)}` : fmtGrams(b.need)}</b></div><Stack parts={[{ value: avail, color: '#4ccf7a' }, { value: sp.reservedGrams, color: '#ffb547' }, { value: sp.initialGrams - sp.remainingGrams, color: 'rgba(255,255,255,.15)' }]} /><span className={`xs ${b.missing > 0 ? 'pill pill--bad' : 'muted'}`} style={{ alignSelf: 'flex-start' }}>{b.missing > 0 ? `fehlen ${fmtGrams(b.missing)}` : b.open <= 0 ? 'gedruckt' : `${fmtGrams(b.free)} auf der Rolle frei`}</span></div></div>; })}
      </Card>
      <Card title="Notizen" icon={<IList />} onMore={() => st.openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'notizen' })}>
        <NotesField p={p} key={p.id} />
      </Card>
    </>
  );
}

/** From this many spools on the phone offers the search over them (fewer are seen at a glance). */
const SUCHE_AB = 6;

function MMaterial() {
  const { spools, projects, shopping } = useStore(useShallow((st) => ({ spools: st.spools, projects: st.projects, shopping: st.shopping })));
  const openSheet = useStore((st) => st.openSheet);
  const sh = useStore(useShallow((st) => ({ add: st.addShopping, remove: st.deleteShopping })));
  const [buy, setBuy] = useState('');
  const addBuy = () => { if (!buy.trim()) return; sh.add({ title: buy.trim(), qty: '1' }); setBuy(''); };
  const openItems = shopping.filter((x) => !x.done).length;
  const trocknet = useTrocknung();   // (Runde 3) a drying spool says so on its card
  // (Runde 3) search and the marks "Wenig"/"Leer", by the rules of the desktop (src/lib/rollensuche.ts)
  const [q, setQ] = useState(''); const [marken, setMarken] = useState<Marke[]>([]);
  const trockenIds = useMemo(() => new Set(trocknet.keys()), [trocknet]);
  const { mats, mat: wahl, setMat, list, shortages, spools: imRegal } = useMaterialbestand(spools, projects, 'material', q, { marken, trocknet: trockenIds });   // (Runde 3) imRegal: without the spools put away as used up
  const knapp = useMemo(() => knappe(imRegal, FAST_LEER_G, 0), [imRegal]);
  const marke = (m: Marke, text: string, n: number) => (n || marken.includes(m) ? <button aria-pressed={marken.includes(m)} className={`pill${marken.includes(m) ? ' pill--on' : ''}`} onClick={() => setMarken((x) => (x.includes(m) ? x.filter((y) => y !== m) : [...x, m]))}>{text} · {n}</button> : null);
  const nurLesen = useNurLesen();   // (a member who only reads: the shopping list says so before anything is typed)
  return (
    <>
      <div className="m-grid2"><div className="glass m-stat"><b>{imRegal.length}</b><span>{imRegal.length === 1 ? 'Rolle' : 'Rollen'}</span></div><div className="glass m-stat"><b>{fmtGrams(imRegal.reduce((a, x) => a + availableGrams(x), 0))}</b><span>verfügbar</span></div></div>
      {shortages.length ? <Card title="Fehlmengen" icon={<IBolt />}>{shortages.map((x, i) => { const title = `${x.sp.label} nachkaufen`; const listed = shopping.some((it) => !it.done && it.title === title); return <div key={i} className="m-row"><div className="col grow" style={{ gap: 1 }}><span className="small material-fehlmenge">{x.sp.label}: fehlen {fmtGrams(x.missing)}</span><span className="xs muted">{x.p.name}</span></div><button className="btn btn--sm" disabled={listed} onClick={() => sh.add({ title, qty: '1', price: x.sp.price, projectId: x.p.id, url: x.sp.reorderUrl, spoolId: x.sp.id })}>{listed ? 'Auf der Liste' : '+ Liste'}</button></div>; })}</Card> : null}
      <Card title="Rollen" icon={<ISpool />} onAdd={imRegal.length ? () => openSheet({ kind: 'spule' }) : undefined} addLabel="Neue Rolle">
        {imRegal.length >= SUCHE_AB || q ? <input className="input m-rollensuche" type="search" enterKeyHint="search" placeholder="Suchen: Material, Farbe, Ort …" aria-label="Rollen durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} /> : null}
        {mats.length > 1 ? <div className="pills"><button aria-pressed={wahl === 'alle'} className={`pill${wahl === 'alle' ? ' pill--on' : ''}`} onClick={() => setMat('alle')}>Alle</button>{mats.map((m) => <button key={m} aria-pressed={wahl === m} className={`pill${wahl === m ? ' pill--on' : ''}`} onClick={() => setMat(m)}>{m}</button>)}</div> : null}
        {imRegal.length === 0 ? <span className="muted small">{spools.length === 0 ? 'Noch keine Rolle angelegt. Mit deinen Rollen behältst du Bestand und Verbrauch im Blick.' : 'Alle Rollen sind aufgebraucht. Lege eine neue an oder sieh unter „Aufgebraucht“ nach.'}</span> : null}
        {knapp.weitere + knapp.leer > 0 || marken.length ? <div className="pills pills--frei" role="group" aria-label="Nur zeigen">{marke('wenig', 'Wenig', knapp.weitere)}{marke('leer', 'Leer', knapp.leer)}</div> : null}
        {imRegal.length > 0 && list.length === 0 ? <div {...leer()} className="row small" style={{ gap: 8, flexWrap: 'wrap' }}><span className="muted grow">Keine Rolle passt zu Suche und Filter.</span><button className="btn btn--sm btn--ghost" onClick={() => { setQ(''); setMarken([]); setMat('alle'); }}>Alle zeigen</button></div> : null}
        {list.map(x => <Rollenkarte key={x.id} spool={x} mobil trocknet={trocknet.get(x.id)} onOpen={() => openSheet({kind:'spule', spoolId:x.id})} />)}
        <Aufgebrauchte spools={spools} onOpen={(id) => openSheet({ kind: 'spule', spoolId: id })} />
        {imRegal.length === 0 ? <button className="btn" onClick={() => openSheet({ kind: 'spule' })}><IPlus width={14} height={14} /> Neue Rolle</button> : null}
        <BambuBibliothek />
      </Card>
      <Card title="Einkaufsliste" icon={<ICart />} count={openItems}>
        {/* (Runde 3) the field stands first: at the end of the page the notice above the bar covered it, and a long list pushed it away */}
        <div className="row" style={{ gap: 8 }}><input className="input grow" placeholder={nurLesen ? 'Nur lesen' : 'z. B. PETG Schwarz'} readOnly={nurLesen} {...leseGrund(nurLesen)} aria-label="Auf die Einkaufsliste" value={buy} maxLength={80} onChange={(e) => setBuy(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addBuy(); }} /><button className="btn" disabled={!buy.trim()} onClick={addBuy}><IPlus width={14} height={14} /> Dazu</button></div>
        {openItems === 0 ? <span {...leer()} className="muted small">{shopping.length ? 'Alles besorgt.' : 'Noch nichts auf der Liste.'}</span> : null}
        <Einkaufszeilen shopping={shopping} knopf="rollenfuss__weg rollenweg" zeile={(it) => <div key={it.id} {...weich(it.id)} className="m-row m-shop"><Check on={it.done} onClick={() => hakeEinkauf(it.id)} label={it.done ? `${it.title}: erledigt` : `${it.title}: offen`} /><div className="col grow" style={{ gap: 1, minWidth: 0 }}><span className={it.done ? 'ellipsis muted' : 'ellipsis'} style={{ textDecoration: it.done ? 'line-through' : undefined }}>{it.title}</span><span className="xs muted">{[it.qty && it.qty !== '1' ? `× ${it.qty}` : '', it.price ? `${fmtNum(it.price, 2)} €` : '', projects.find((p) => p.id === it.projectId)?.name ?? ''].filter(Boolean).join(' · ') || 'ohne Angaben'}</span></div>{it.url && /^https?:\/\//i.test(it.url) ? <a className="btn btn--sm btn--ghost" href={it.url} target="_blank" rel="noreferrer noopener">Link</a> : null}<button className="btn btn--icon btn--ghost" aria-label={`${it.title} von der Liste entfernen`} onClick={() => sh.remove(it.id)}><ITrash width={18} height={18} /></button></div>} />
        <span className="xs faint">Produktlinks lösen keine Bestellung aus.</span>
      </Card>
    </>
  );
}

function MMehr({ now, world, night }: { now: Date; world: Route['world']; night: boolean }) {
  const { devices, projects, reports } = useStore(useShallow((st) => ({ devices: st.devices, projects: st.projects, reports: st.reports })));
  const openSheet = useStore((st) => st.openSheet); const rollen = useStore((st) => rollenschild(st.spools));   // (Runde 3) without the spools put away as used up
  const arch = archivedProjects(projects).sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? ''));
  const byProject = archiveReports({ projects: arch, reports });
  if (world === 'archiv') return (
    <>
      <button className="m-back" onClick={() => zurueckZu(routeHash({ world: 'druck' }))}><IArrowL width={16} height={16} /> Mehr</button>
      <Card title="Werkstattjahrbuch" icon={<ICal />}><Jahrbuch /></Card>
      <Card title="Archiv" icon={<IArchive />} count={arch.length}>
        {arch.length === 0 ? <span className="muted small">Noch nichts abgeschlossen. Fertige Projekte landen mit Bericht hier.</span> : null}
        {arch.map((p) => { const r = byProject.get(p.id); return <div key={p.id} className="m-row m-row--click" {...tipp(() => r ? openSheet({ kind: 'bericht', reportId: r.id }) : navigate({ world: 'projekte', projectId: p.id }))}><InselMini p={p} /><div className="col grow" style={{ gap: 1 }}><b className="small">{p.name}</b><span className="xs muted">{fmtDate(p.archivedAt)}{r ? ` · ${r.result}` : ''}</span></div><IChevR className="muted" /></div>; })}
      </Card>
    </>
  );
  return (
    <>
      {/* (11.12., design check: "Mehr is a catch-all") the pages behind "Mehr" first, as four tiles; what belongs to printing follows below */}
      <nav className="m-kacheln" aria-label="Weitere Seiten">
        <button className="glass m-kachel m-row--click" onClick={() => navigate({ world: 'material' })}><Kachelinsel w="material" night={night} /><b>Material</b><span>{rollen ?? 'Noch leer'}</span></button>
        <button className="glass m-kachel m-row--click" onClick={() => navigate({ world: 'archiv' })}><Kachelinsel w="archiv" night={night} /><b>Archiv</b><span>{arch.length === 0 ? 'Noch leer' : `${arch.length} ${arch.length === 1 ? 'Projekt' : 'Projekte'}`}</span></button>
        <button className="glass m-kachel" onClick={() => openSheet({ kind: 'geraete' })}><IPrinter /><b>Geräte</b><span>{devices.length === 0 ? 'Noch keines' : `${devices.length} angelegt`}</span></button>
        <button className="glass m-kachel" onClick={() => openSheet({ kind: 'einstellungen' })}><IGear /><b>Einstellungen</b><span>Ort, Ansicht, Daten</span></button>
      </nav>
      <BambuCard />
      <Card title="Druckplan" icon={<IPrinter />}><Druckplan now={now} /></Card>
      <Card><Druckprobe /></Card>
      <Card title="Drucker & Warteschlange" icon={<IPrinter />} onMore={() => openSheet({ kind: 'geraete' })} onAdd={devices.some((d) => d.kind !== 'werkzeug') ? () => openSheet({ kind: 'geraetForm', deviceKind: 'drucker' }) : undefined} addLabel="Gerät hinzufügen">
        {devices.every((d) => d.kind === 'werkzeug') ? <span className="muted small">Noch kein Gerät angelegt.</span> : null}
        {devices.filter((d) => d.kind !== 'werkzeug').map((d) => <div key={d.id} className="m-row m-row--click" {...tipp(() => openSheet({ kind: 'geraet', deviceId: d.id }))}><i className="dot" style={{ background: STATUS_COLOR[d.status] ?? '#ffb547' }} /><div className="col grow" style={{ gap: 1 }}><b className="small">{d.name}</b><span className="xs muted">{[d.model, d.status].filter(Boolean).join(' · ')}{d.maintenance.some((m) => ueberfaellig(m, now.getTime())) ? ' · Wartung fällig' : ''}</span></div><IChevR className="muted" /></div>)}
        {devices.every((d) => d.kind === 'werkzeug') ? <button className="btn" onClick={() => openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}><IPlus width={14} height={14} /> Gerät hinzufügen</button> : null}
      </Card>
      <Card title="Werkzeuge" icon={<IWrench />} onMore={() => openSheet({ kind: 'geraete', tab: 'werkzeuge' })} onAdd={devices.some((d) => d.kind === 'werkzeug') ? () => openSheet({ kind: 'geraetForm', deviceKind: 'werkzeug' }) : undefined} addLabel="Werkzeug anlegen">
        {devices.every((d) => d.kind !== 'werkzeug') ? <span className="muted small">Noch kein Werkzeug angelegt.</span> : null}
        {devices.filter((d) => d.kind === 'werkzeug').map((t) => <div key={t.id} className="m-row m-row--click" {...tipp(() => openSheet({ kind: 'geraetForm', deviceId: t.id }))}><i className="dot" style={{ background: STATUS_COLOR[t.status] ?? '#ffb547' }} /><span className="grow small">{t.name}</span><span className="xs muted">{t.status}</span><IChevR className="muted" /></div>)}
        {devices.every((d) => d.kind !== 'werkzeug') ? <button className="btn" onClick={() => openSheet({ kind: 'geraetForm', deviceKind: 'werkzeug' })}><IPlus width={14} height={14} /> Werkzeug anlegen</button> : null}
      </Card>
      <button className="btn btn--ghost" onClick={() => openSheet({ kind: 'ueber' })}>Über diesen Entwurf</button>
      <p className="xs faint" style={{ textAlign: 'center', padding: '4px 0' }}>Mobiler Begleiter: Status, Aufgaben, Projekte, Material. Die vollständige räumliche Werkstatt gibt es am Desktop.</p>
    </>
  );
}

const LIVE_KEY = '3druckwerkbank:live-auf';   // which printers show their values and spools: remembered for this session
const readLive = (): string[] => { try { const v: unknown = JSON.parse(sessionStorage.getItem(LIVE_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } };
/** Der Live-Stand der Bambu-Drucker (Reiter „Mehr“): je Drucker zuerst Zustand und Zeit (die Karte), Werte und Rollen hinter einem Tipp; nichts, solange keine Bambu-Cloud verbunden ist. */
function BambuCard() {
  const b = useBambu(); const [auf, setAuf] = useState<string[]>(readLive);
  if (!b.linked || !b.devices.length) return null;
  const toggle = (k: string) => { const n = auf.includes(k) ? auf.filter((x) => x !== k) : [...auf, k]; setAuf(n); try { sessionStorage.setItem(LIVE_KEY, JSON.stringify(n)); } catch { /* private mode: remembered until the page is left */ } };
  return (
    <Card title="Drucker live" icon={<IPrinter />}>
      {b.devices.map((d) => {
        const l = d.live; const on = auf.includes(d.id); const rollen = l ? [...(l.ams ?? []).flatMap((u) => u.trays), ...(l.ext ? [l.ext] : [])].filter((t) => !t.empty).length : 0;
        // the line under the card says in short what is behind it (what the card itself already shows is left out)
        const zeigtTemp = !!l && !isBusy(l) && l.state !== 'FINISH';   // an idle printer's card already names nozzle and bed
        const kurz = l ? [!zeigtTemp && l.nozzle !== undefined ? `Düse ${l.nozzle} °C` : null, !zeigtTemp && l.bed !== undefined ? `Bett ${l.bed} °C` : null, l.chamber !== undefined ? `Kammer ${l.chamber} °C` : null, rollen ? `${rollen} ${rollen === 1 ? 'Rolle' : 'Rollen'}` : null].filter(Boolean) : [];
        return (
          <div key={d.id} className="m-live">
            <BambuKarte b={b} d={d} kompakt />
            {l ? <button className="m-row m-row--click m-live__mehr" aria-expanded={on} onClick={() => toggle(d.id)}><span className="col grow" style={{ gap: 1 }}><b className="small">Werte und Rollen</b>{kurz.length && !on ? <span className="xs muted">{kurz.join(' · ')}</span> : null}</span><IChevR className="muted" /></button> : null}
            {on ? <><BambuWerte l={l} /><BambuAmsFeld d={d} /></> : null}
          </div>
        );
      })}
      <BambuNeu b={b} />
    </Card>
  );
}
