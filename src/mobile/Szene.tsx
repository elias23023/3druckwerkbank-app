// The picture behind the phone shell: which one, loaded ahead, blended when the page changes.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ASSET_VERSION } from '../scene/Island';

/** The picture behind the phone shell: one per page, by day and by night (seite-<key>-nacht), whatever the weather (the user's own portrait
 *  pictures, 830x1896; scripts/optimize-scenes.mjs makes the widths). The same address in the page and in the preloading
 *  below (the browser picks one candidate of the srcset for both). ?v= because the CDN and browsers keep /img/* for a year
 *  (ASSET_VERSION, Island.tsx). Keys also in scripts/check-hintergruende.mjs. */
export type Scene = 'start' | 'heute' | 'projekte' | 'innen' | 'druck' | 'material' | 'wetter' | 'archiv';
/** By night every page has its own picture of the same place under the moon (seite-<key>-nacht). */
const sceneFile = (k: Scene, night: boolean, w: number) => `/img/seite-${k}${night ? '-nacht' : ''}-${w}.webp?v=${ASSET_VERSION}`;
export const sceneSrc = (k: Scene, night = false) => sceneFile(k, night, 830);
export const sceneSrcSet = (k: Scene, night = false) => `${sceneFile(k, night, 540)} 540w, ${sceneSrc(k, night)} 830w, ${sceneFile(k, night, 1290)} 1290w`;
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
export function usePreloadScenes(current: Scene, night: boolean) {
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
export function SceneBg({ src, srcSet }: Bg) {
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
