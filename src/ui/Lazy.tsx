// The app in parts: everything the start does not need comes as its own file (dynamic import), is fetched when the browser
// is idle after the first picture, and is rendered at once when it is already there.
//
// Rules for a part:
// - It must not import a stylesheet. All stylesheets come with the first file (src/wasser/wasser.ts imports them in the order
//   app -> look); a stylesheet in a late file would be appended AFTER the look and win against it.
// - Parts are made here, at module level, never inside a component.
// - The service worker precaches every script of the build (pwaBuild in vite.config.ts), so parts also work offline.
import { useEffect, useState, type ComponentType, type ReactElement } from 'react';
import type { Route } from '../router';

type Shell = 'handy' | 'desktop';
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
  // older build gone after a deploy). Here a failed fetch is tried again every 3 s; until the file is there nothing is shown.
  // The type is set once per mount (nothing -> C), a mounted part is never swapped for another type.
  function Part(props: P): ReactElement | null {
    const [C, setC] = useState<ComponentType<P> | undefined>(() => ready);
    useEffect(() => {
      if (C) return;
      let live = true; let timer = 0;
      const go = () => { preload().then((c) => { if (live) setC(() => c); }, () => { if (live) timer = window.setTimeout(go, 3000); }); };
      go();
      return () => { live = false; window.clearTimeout(timer); };
    }, [C]);
    return C ? <C {...props} /> : null;
  }
  loaders.push({ load: preload, shell });
  return Object.assign(Part, { preload });
}

// Sheets and forms (both shells)
export const SheetHost = part(() => import('./SheetHost').then((m) => m.SheetHost));

// Worlds of the desktop (the start comes with the first file)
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
export const NotesField = part(() => import('../forms/ProjektDetail').then((m) => m.NotesField), 'handy');
export const BambuKarte = part(() => import('./BambuLive').then((m) => m.BambuKarte), 'handy');
export const BambuWerte = part(() => import('./BambuLive').then((m) => m.BambuWerte), 'handy');
export const BambuAmsFeld = part(() => import('./BambuLive').then((m) => m.BambuAmsFeld), 'handy');
export const BambuNeu = part(() => import('./BambuLive').then((m) => m.BambuNeu), 'handy');
export const BambuBibliothek = part(() => import('./BambuLive').then((m) => m.BambuBibliothek), 'handy');

/** The same question App() asks: phone shell or desktop stage. */
export const MOBILE_QUERY = '(max-width: 900px), (orientation: portrait) and (max-width: 1100px)';
const isMobile = () => window.matchMedia(MOBILE_QUERY).matches;

/**
 * What the first picture needs besides the first file: the phone shell with its weather page, or the world of the address.
 * main.tsx waits for it before it renders, so the first picture is complete. Never rejects, and never waits long: without
 * an answer the app starts anyway and the part comes in late.
 */
export function firstParts(route: Route): Promise<unknown> {
  const need: Array<{ preload: () => Promise<unknown> }> = [];
  if (isMobile()) { need.push(Mobile); if (route.world === 'wetter') need.push(MWetter); if (route.world === 'druck') need.push(BambuKarte); if (route.world === 'projekte' && route.projectId) need.push(NotesField); }
  else if (route.world === 'projekte' && route.projectId) need.push(ProjektInnen, Projekte); // (an unknown project shows the list)
  else if (route.world !== 'start') need.push({ heute: Heute, projekte: Projekte, druck: Druck, material: Material, wetter: Wetter, archiv: Archiv }[route.world]);
  if (!need.length) return Promise.resolve();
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
