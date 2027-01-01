// The app in parts: everything the start does not need comes as its own file (dynamic import), is fetched when the browser
// is idle after the first picture, and is rendered at once when it is already there.
//
// Rules for a part:
// - It must not import a stylesheet. All stylesheets come with the first file (src/wasser/wasser.ts imports them in the order
//   app -> look); a stylesheet in a late file would be appended AFTER the look and win against it.
// - Parts are made here, at module level, never inside a component.
// - The service worker precaches every script of the build (pwaBuild in vite.config.ts), so parts also work offline.
import { Component, useEffect, useState, type ComponentType, type ReactElement, type ReactNode } from 'react';
import { standWeg } from '../lib/pwa';
import { amSchreibtisch, type Route } from '../router';
import { neuLaden } from './neuLaden';

type Shell = 'handy' | 'desktop';

/** What a part shows when it cannot be fetched or throws while drawing: a small notice above the rest of the app, which stays. */
function TeilFehler({ text, again, knopf = 'Noch einmal' }: { text: string; again: () => void; knopf?: string }) {
  return <div className="teil-fehler" role="alert"><span>{text}</span><button className="btn btn--sm" onClick={again}>{knopf}</button></div>;
}
/** One boundary per part: an error in one world or sheet takes only that part away, header, dock and the other worlds stay. */
class TeilGrenze extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  componentDidCatch(error: Error) { console.error('3Druckwerkbank (Teil):', error); }
  render() { return this.state.error ? <TeilFehler text="Dieser Bereich konnte nicht dargestellt werden." again={() => this.setState({ error: false })} /> : this.props.children; }
}
type Loader = { load: () => Promise<unknown>; shell?: Shell };
const loaders: Loader[] = [];

/**
 * A component that lives in its own file. Already loaded (idle preload, or used before): it renders in the same pass, nothing
 * flickers. Not loaded yet: nothing is shown until the file is there (no placeholder that could push anything), then the part
 * comes in with its own entrance. `shell`: only this shell needs the part; the other one does not fetch it in advance.
 */
function part<P extends object>(load: () => Promise<ComponentType<P>>, shell?: Shell) {
  let ready: ComponentType<P> | undefined;
  let job: Promise<ComponentType<P>> | undefined;
  // a failed fetch (no connection) is forgotten, so the idle preload or the next start can try again
  const preload = () => (job ??= load().then((c) => (ready = c), (e) => { job = undefined; throw e; }));
  // No React.lazy: it keeps a failed fetch for good and would take the whole app down (connection gone for a moment, file of an
  // older build gone after a deploy). Here a failed fetch is tried again every 3 s; until the file is there nothing is shown,
  // from the second failure on a small notice with „Noch einmal“.
  // The type is set once per mount (nothing -> C), a mounted part is never swapped for another type.
  function Part(props: P): ReactElement | null {
    const [C, setC] = useState<ComponentType<P> | undefined>(() => ready);
    const [failed, setFailed] = useState(0);   // fetches that failed in a row; from the second on the notice shows
    const [round, setRound] = useState(0);     // „Noch einmal“: try at once
    const [alt, setAlt] = useState(false);     // (the app was renewed while this page stood open: the file is gone, only loading the page again helps)
    useEffect(() => {
      if (C) return;
      let live = true; let timer = 0;
      const go = () => { preload().then((c) => { if (live) { setFailed(0); setC(() => c); } }, () => { if (!live) return; setFailed((n) => n + 1); timer = window.setTimeout(go, 3000); void standWeg().then((weg) => { if (live && weg) setAlt(true); }); }); };
      go();
      return () => { live = false; window.clearTimeout(timer); };
    }, [C, round]);
    if (C) return <TeilGrenze><C {...props} /></TeilGrenze>;
    // (a sheet may be typed in while another part is missing; only the missing sheet itself has nothing to lose)
    if (alt) return <TeilFehler text="Die App wurde inzwischen erneuert. Lade sie neu, dann ist dieser Teil da." knopf="Neu laden" again={() => void neuLaden(!document.querySelector('.sheet'))} />;
    return failed >= 2 ? <TeilFehler text="Ein Teil der App konnte nicht geladen werden. Besteht eine Verbindung?" again={() => setRound((n) => n + 1)} /> : null;
  }
  loaders.push({ load: preload, shell });
  return Object.assign(Part, { preload });
}

/** A late file of plain functions (the search): `jetzt()` is there once it was fetched, `hole()` fetches it and may be called again after a failure. */
function modul<T>(load: () => Promise<T>) {
  let ready: T | undefined; let job: Promise<T> | undefined;
  const hole = () => (job ??= load().then((m) => (ready = m), (e) => { job = undefined; throw e; }));
  loaders.push({ load: hole });
  return { jetzt: () => ready, hole };
}

// The script of the look (src/wasser/wasser.ts): it only adds movement (the wandering bubble of the tabs, the light, the rest after
// 30 s), the look itself is CSS. So the first picture does not wait for it.
export const wasserskript = modul(() => import('../wasser/wasser-skript.js'));
// What the search finds and answers. First in the queue: „/“ and Strg+K open its field at once (src/ui/CommandBar.tsx), only the rows wait for this file.
export const suchwerk = modul(() => import('../lib/search'));

// Sheets and forms (both shells)
export const SheetHost = part(() => import('./SheetHost').then((m) => m.SheetHost));

// Worlds of the desktop
export const Start = part(() => import('../worlds/Start').then((m) => m.Start), 'desktop');
export const Heute = part(() => import('../worlds/Heute').then((m) => m.Heute), 'desktop');
export const Projekte = part(() => import('../worlds/Projekte').then((m) => m.Projekte), 'desktop');
export const ProjektInnen = part(() => import('../worlds/ProjektInnen').then((m) => m.ProjektInnen), 'desktop');
export const Druck = part(() => import('../worlds/Druck').then((m) => m.Druck), 'desktop');
export const Material = part(() => import('../worlds/Material').then((m) => m.Material), 'desktop');
export const Wetter = part(() => import('../worlds/Wetter').then((m) => m.Wetter), 'desktop');
export const Archiv = part(() => import('../worlds/Archiv').then((m) => m.Archiv), 'desktop');

// The phone shell and what only some of its pages need
export const Mobile = part(() => import('../mobile/Mobile').then((m) => m.Mobile), 'handy');
export const MWetter = part(() => import('../mobile/MWetter').then((m) => m.MWetter), 'handy');
export const BambuKarte = part(() => import('./BambuLive').then((m) => m.BambuKarte), 'handy');
export const BambuWerte = part(() => import('./BambuLive').then((m) => m.BambuWerte), 'handy');
export const BambuAmsFeld = part(() => import('./BambuLive').then((m) => m.BambuAmsFeld), 'handy');
export const BambuNeu = part(() => import('./BambuLive').then((m) => m.BambuNeu), 'handy');
export const BambuBibliothek = part(() => import('./BambuLive').then((m) => m.BambuBibliothek), 'handy');

/** The same question App() asks: phone shell or desktop stage. */
export const MOBILE_QUERY = '(max-width: 900px), (orientation: portrait) and (max-width: 1100px), (orientation: landscape) and (max-height: 500px) and (max-width: 1000px) and (pointer: coarse)';
const isMobile = () => window.matchMedia(MOBILE_QUERY).matches;

/**
 * What the first picture needs besides the first file: the phone shell with its weather page, or the world of the address.
 * main.tsx waits for it before it renders, so the first picture is complete. Never rejects, and never waits long: without
 * an answer the app starts anyway and the part comes in late.
 */
export function firstParts(adresse: Route): Promise<unknown> {
  const route = amSchreibtisch(adresse);
  const need: Array<{ preload: () => Promise<unknown> }> = [];
  if (isMobile()) { need.push(Mobile); if (route.world === 'wetter') need.push(MWetter); if (route.world === 'druck') need.push(BambuKarte); }
  else if (route.world === 'projekte' && route.projectId) need.push(ProjektInnen, Projekte); // (an unknown project shows the list)
  else need.push({ start: Start, heute: Heute, projekte: Projekte, druck: Druck, material: Material, wetter: Wetter, archiv: Archiv }[route.world]);
  const all = Promise.all(need.map((p) => p.preload())).catch(() => {});
  return Promise.race([all, new Promise((done) => setTimeout(done, 4000))]);
}

/**
 * Fetches all other parts of this shell while the browser is idle, one after the other, so the first opening of a sheet or a
 * world has no delay. Not with "save data": then a part is fetched when it is first used.
 */
export function preloadParts() {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const idle = (cb: () => void) => { if (w.requestIdleCallback) w.requestIdleCallback(cb, { timeout: 3000 }); else window.setTimeout(cb, 200); };
  const other: Shell = isMobile() ? 'desktop' : 'handy';
  const queue = loaders.filter((l) => l.shell !== other);
  const next = () => { const l = queue.shift(); if (l) void l.load().then(() => idle(next), () => idle(next)); }; // (a failed one is fetched when it is used)
  // after the first picture and its images
  window.setTimeout(() => idle(next), 800);
}
