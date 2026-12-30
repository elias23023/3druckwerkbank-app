import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Landscape } from './Landscape';
import { LOOK_META, NIGHT_LOOKS, type Look } from './looks';
import { NachtContext } from './nacht';
import { setRahmen } from './rahmen';
import { FLUG_MS, KAMERA, flug, unterwegs, type Ort } from './kamera';
import { Clouds } from './Clouds';
import { WeatherFx } from './WeatherFx';
import { SeasonFx } from './SeasonFx';
import { SEASON_META, type Season } from '../lib/season';
import type { DayPhase } from '../lib/time';
import type { WorldId } from '../types';

const TINTS: Record<WorldId | 'start', string> = {
  start: 'none',
  heute: 'radial-gradient(70% 60% at 50% 60%, rgba(255,180,90,.6), transparent 70%)',
  projekte: 'none',
  druck: 'radial-gradient(70% 60% at 50% 60%, rgba(255,200,140,.5), transparent 70%)',
  material: 'radial-gradient(70% 60% at 50% 60%, rgba(140,200,120,.55), transparent 70%)',
  wetter: 'radial-gradient(70% 60% at 50% 60%, rgba(120,190,255,.6), transparent 70%)',
  archiv: 'radial-gradient(70% 60% at 50% 60%, rgba(220,180,110,.55), transparent 70%)',
};

/** PROTOTYPE, off (KAMERA in ./kamera.ts): after every render, an island whose place or width has changed flies there with transform only. */
function useKamera(ref: RefObject<HTMLDivElement | null>, an: boolean) {
  const orte = useRef(new Map<HTMLElement, { von: Ort; nach: Ort; seit: number; lauf: Animation[] }>());
  useLayoutEffect(() => {
    const f = an ? ref.current?.querySelector<HTMLElement>('.islands') : null; if (!f) return;
    ref.current!.toggleAttribute('data-kamera', true);
    const m = orte.current, now = performance.now(); let mass: { w: number; h: number } | null = null;
    for (const el of m.keys()) if (!el.isConnected) m.delete(el);
    for (const el of f.querySelectorAll<HTMLElement>(':scope > .island')) {
      // (places are kept in percent of the frame, as the inline style names them: comparing them costs no layout)
      const neu = { x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: parseFloat(el.style.width) }, alt = m.get(el);
      if (alt && alt.nach.x === neu.x && alt.nach.y === neu.y && alt.nach.w === neu.w) continue;
      if (!alt) { m.set(el, { von: neu, nach: neu, seit: -1e9, lauf: [] }); continue; }
      const von = unterwegs(alt.von, alt.nach, (now - alt.seit) / FLUG_MS); alt.lauf.forEach((a) => a.cancel());   // (a second change on the way: on from where it is)
      mass ??= { w: f.clientWidth, h: f.clientHeight };
      const px = (o: Ort): Ort => ({ x: o.x / 100 * mass!.w, y: o.y / 100 * mass!.h, w: o.w / 100 * mass!.w });
      const bild = flug(px(von), px(neu), el.offsetHeight), opt = { duration: FLUG_MS, easing: 'linear' };
      const lauf = [el.animate(bild.insel, opt)]; const schild = el.querySelector('.island__label'); if (schild) lauf.push(schild.animate(bild.schild, opt));
      m.set(el, { von, nach: neu, seit: now, lauf });
    }
  });
}

/** Who moves with the mouse: exactly the elements whose transform reads --px/--py in global.css. */
const MOVED = '.land img, .clouds, .sun-glow, .island';

export function Stage({ phase, look, world, parallax, islands, children, weatherCode, parallaxStrength = 1, season = 'herbst', still }: { phase: DayPhase; look: Look; world: WorldId | 'start'; parallax: boolean; islands: ReactNode; children: ReactNode; weatherCode?: number; parallaxStrength?: number; season?: Season; /** particles stand still (reduced motion); not given: as before, they follow `parallax` */ still?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const m = LOOK_META[look]; const night = NIGHT_LOOKS.has(look);
  // The parallax numbers go only to the elements that read them (MOVED; global.css registers --px/--py as not inherited).
  // Written on the stage they reached every descendant: each mouse move restyled the whole page. An element that appears
  // later (an island, the landscape of the next look) gets the current numbers at once, so it does not start in the middle.
  useEffect(() => {
    const el = ref.current; if (!el) return;
    let x = '0', y = '0';
    const write = () => {
      for (const t of el.querySelectorAll<HTMLElement>(MOVED)) {
        if ((t.style.getPropertyValue('--px') || '0') !== x) t.style.setProperty('--px', x);
        if ((t.style.getPropertyValue('--py') || '0') !== y) t.style.setProperty('--py', y);
      }
    };
    if (!parallax) { el.style.removeProperty('--px'); el.style.removeProperty('--py'); write(); return; }
    let raf = 0; let px = 0, py = 0;
    const move = (e: PointerEvent) => {
      px = (e.clientX / window.innerWidth) * 2 - 1; py = (e.clientY / window.innerHeight) * 2 - 1;
      if (!raf) raf = requestAnimationFrame(() => { x = (px * parallaxStrength).toFixed(3); y = (py * parallaxStrength).toFixed(3); write(); raf = 0; });
    };
    window.addEventListener('pointermove', move, { passive: true });
    const seen = new MutationObserver(() => { if (x !== '0' || y !== '0') write(); });
    for (const part of el.querySelectorAll('.stage__bg, .islands')) seen.observe(part, { childList: true, subtree: true });
    return () => { window.removeEventListener('pointermove', move); if (raf) cancelAnimationFrame(raf); seen.disconnect(); };
  }, [parallax, parallaxStrength]);
  // the islands pick their file by the frame's real width (src/scene/rahmen.ts, src/lib/inselbild.ts)
  useLayoutEffect(() => {
    const f = ref.current?.querySelector('.frame'); if (!f) return;
    setRahmen(f.clientWidth);
    const ro = new ResizeObserver(() => setRahmen(f.clientWidth)); ro.observe(f);
    return () => { ro.disconnect(); setRahmen(0); };
  }, []);
  useKamera(ref, !still && KAMERA);
  useEffect(() => { if (ref.current) ref.current.scrollTop = 0; }, [world]);
  return (
    <div className="stage" data-world={world} data-wasser="desktop" ref={ref} data-scene-ready={ready ? 'true' : 'false'} data-phase={phase} data-look={look} data-night={night ? 'true' : 'false'} data-season={season} style={{ ['--sx' as string]: m.sx, ['--sy' as string]: m.sy, ['--season-filter' as string]: SEASON_META[season].islandFilter }}>
      <div className="stage__bg">
        <Landscape look={look} season={season} onReady={onReady} />
        <Clouds look={look} />
        <div className="rays" style={{ opacity: m.rays }} />
        <div className="tint" style={{ background: TINTS[world] }} />
        <div className="season-tint" style={{ background: SEASON_META[season].tint }} />
        <SeasonFx season={season} night={night} reduced={still ?? !parallax} />
        <WeatherFx code={weatherCode} reduced={still ?? !parallax} look={look} />
      </div>
      <div className="ground-mist" />
      <div className="vignette" />
      {children}
      {/* (Runde 3) last in the document, so the Tab key reaches head, dock and panels before the islands; where it is painted is its z-index */}
      <div className="frame"><div className="islands"><NachtContext.Provider value={night}>{islands}</NachtContext.Provider></div></div>
    </div>
  );
}
