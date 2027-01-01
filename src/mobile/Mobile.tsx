// The phone shell: head, background, bar of tabs, the strip of the running print. One file per page beside it (MStart, MHeute, …).
import { useLayoutEffect, useRef } from 'react';
import './mobile.css';
import { useWasser } from '../wasser/wasser'; // nach mobile.css: die Stylesheets des Looks kommen zuletzt
import { useStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { navigate, routeHash, useRoute, type Route } from '../router';
import { kamZurueck, merkeRollstand, rollstand, startZurueck, zurueckZu } from '../lib/zurueck';
import { JetztStreifen } from './JetztStreifen';
import { useNow } from '../lib/time';
import { hasPlace, todayDaily } from '../lib/weather';
import { jetztCode } from '../lib/wetterlage';
import { NIGHT_LOOKS, sceneLook, type Look } from '../scene/looks';
import { HeaderTools, WorkshopMark } from '../ui/TopBar';
import { SheetHost, MWetter } from '../ui/Lazy';
import { Netz, SUCHNETZ } from '../ui/Netz';
import { CommandBar } from '../ui/CommandBar';
import { Toast } from '../ui/Toast';
import { Dateiablage } from '../ui/Dateiablage';
import { IHome, IClock, IFlag, IList, ISun, IArrowL, IPlus } from '../ui/Icons';
import { SceneBg, sceneSrc, sceneSrcSet, usePreloadScenes, type Scene } from './Szene';
import { Seiteninsel } from './Inselbilder';
import { MStart } from './MStart';
import { MHeute } from './MHeute';
import { MProjekte } from './MProjekte';
import { MProjekt } from './MProjekt';
import { MMaterial } from './MMaterial';
import { MMehr } from './MMehr';
import { MDruck } from './MDruck';
import { useNurLesen } from '../ui/Lesen';

startZurueck();   // the way back of the chips and the scroll position of a page reached with back (src/lib/zurueck.ts)

type Tab = 'start' | 'heute' | 'projekte' | 'wetter' | 'mehr';   // the weather has its own tab (owner, 1.12.: more important than the material, which is behind "Mehr" now)

export function Mobile() {
  const route = useRoute();
  const now = useNow(10_000);   // (Runde 3, T9) nothing on the phone shows seconds: percent and rest time move every ten seconds, the clock at the full minute (one of the steps)
  const s = useStore(useShallow((st) => ({ settings: st.settings, weather: st.weather, sheet: st.ui.sheet, commandOpen: st.ui.commandOpen, projects: st.projects })));
  useWasser('handy');
  const today = todayDaily(s.weather?.data, now);
  const look: Look = sceneLook(now, today?.sunrise, today?.sunset, jetztCode(s.weather?.data, now));
  const tab: Tab = route.world === 'heute' ? 'heute' : route.world === 'projekte' ? 'projekte' : route.world === 'wetter' ? 'wetter' : route.world === 'start' ? 'start' : 'mehr';
  const project = route.world === 'projekte' && route.projectId ? s.projects.find((p) => p.id === route.projectId && !p.deletedAt) : undefined;
  const main = useRef<HTMLElement>(null);
  // a tap on the tab that is open already rolls its page to the top (softly; at once with reduced motion)
  const go = (t: Tab) => {
    const ziel: Route = { world: t };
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
  const hinten = route.world === 'druck' ? '3D-Druck' : route.world === 'material' ? 'Material' : route.world === 'archiv' ? 'Archiv' : undefined;   // the pages behind „Mehr“, each with its way back
  const night = look === 'nacht', nurLesen = useNurLesen(), openSheet = useStore((st) => st.openSheet);
  usePreloadScenes(scene, night);
  const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [{ id: 'start', label: 'Start', icon: <IHome /> }, { id: 'heute', label: 'Heute', icon: <IClock /> }, { id: 'projekte', label: 'Projekte', icon: <IFlag /> }, { id: 'wetter', label: 'Wetter', icon: <ISun /> }, { id: 'mehr', label: 'Mehr', icon: <IList /> }];

  return (
    <div className="m-shell" data-plus={nurLesen ? undefined : ''} data-wasser="mobil" data-look={look} data-nacht={look === 'blau' || look === 'daemmerung' ? 'daemmer' : undefined}>
      <SceneBg src={sceneSrc(scene, night)} srcSet={sceneSrcSet(scene, night)} />
      <header className="m-head">
        <Netz text=""><WorkshopMark mobile /></Netz>
        <Netz text="Die Kopfzeile konnte nicht dargestellt werden." wo={hash}><HeaderTools now={now} mobile /></Netz>
      </header>
      {/* the name of the page as its first heading (seen it stands in the bar of tabs) */}
      <h1 className="m-nur-sr">{project ? 'Projekt' : hinten ?? TABS.find((t) => t.id === tab)?.label}</h1>
      <main className="m-main" ref={main} data-seite={scene} key={(tab === 'mehr' ? route.world : scene) + (project?.id ?? '')} onScroll={(e) => merkeRollstand(hash, e.currentTarget.scrollTop)}>
        {scene === 'wetter' && !(hasPlace(s.settings.location) && s.weather?.data?.hourly.length) ? null : <Netz text=""><Seiteninsel key={`${scene}${NIGHT_LOOKS.has(look)}`} scene={scene} night={NIGHT_LOOKS.has(look)} /></Netz>}
        {hinten ? <button className="m-back" onClick={() => zurueckZu(routeHash({ world: 'mehr' }))}><IArrowL width={16} height={16} aria-hidden /> Mehr</button> : null}
        {/* (each page in its net: on the phone a page that cannot be drawn took head, tabs and account with it) */}
        <Netz wo={hash}>{tab === 'start' ? <MStart now={now} look={look} /> : tab === 'heute' ? <MHeute now={now} /> : tab === 'projekte' ? (project ? <MProjekt p={project} now={now} /> : <MProjekte />) : tab === 'wetter' ? <MWetter now={now} /> : route.world === 'material' ? <MMaterial /> : route.world === 'druck' ? <MDruck now={now} /> : <MMehr now={now} world={route.world} night={NIGHT_LOOKS.has(look)} />}</Netz>
      </main>
      {/* the running print above the bar of tabs (JetztStreifen.tsx); on Start the card „Läuft gerade“ says it, on Mehr and 3D-Druck their own tiles */}
      {scene === 'druck' ? null : <Netz text=""><JetztStreifen start={tab === 'start'} /></Netz>}
      <nav className="glass glass--strong m-tabs" aria-label="Bereiche">
        {TABS.map((t) => <button key={t.id} className={t.id === tab ? 'on' : ''} onClick={() => go(t.id)} aria-current={t.id === tab ? 'page' : undefined}>{t.icon}<span>{t.label}</span></button>)}
      </nav>
      {/* what one enters while standing in the workshop, from every page; beside the bar, so it covers nothing. Nobody who only reads can use it. */}
      {nurLesen ? null : <button className="glass glass--strong m-neu-knopf" onClick={() => openSheet({ kind: 'neu' })} aria-label="Neu anlegen"><IPlus aria-hidden /></button>}
      {s.sheet ? <SheetHost sheet={s.sheet} /> : null}
      {s.commandOpen ? <Netz {...SUCHNETZ}><CommandBar mobile /></Netz> : null}
      <Netz text=""><Toast /></Netz>
      <Netz text=""><Dateiablage /></Netz>
    </div>
  );
}
