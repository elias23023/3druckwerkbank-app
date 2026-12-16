import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { NachtContext } from './nacht';
import { useBildqualitaet } from '../lib/geraetegrafik';
import { Haengeschild, WarmeLuft, LUFT_BOX, LATERNE_TAKT } from './Lebenszeichen';
import type { LibraryIsland } from '../types';
import { IArrowR } from '../ui/Icons';

export const ISLAND_META: Record<LibraryIsland, { w: number; h: number; disc?: { cx: number; cy: number; rx: number; ry: number } }> = {
  werkstatt: { w: 1988, h: 2256 }, elektronik: { w: 2026, h: 2241 }, ideen: { w: 1994, h: 2263 },
  rahmen: { w: 2048, h: 2167 }, staffelei: { w: 2048, h: 1890 },
  // the six main islands (wide format): the user's pictures of Nov 2026, redone as photographs through his picture AI on 27 Nov (source 2048 px)
  // since 2 Dec 2026 ("Gipfelkronen", round 2): the flat top of a limestone summit with an alpine meadow and one landmark each, a blank name panel in the rock
  // (owner's Higgsfield account, Nano Banana Pro 4K; panels enlarged and the clock numerals of Heute set by script; prompts: docs/Prompts-Hauptinseln-2026-12.md)
  heute: { w: 2048, h: 1412 }, projekte: { w: 2048, h: 1590 }, druck: { w: 2048, h: 1335 }, material: { w: 2048, h: 1425 }, wetter: { w: 2048, h: 1583 }, archiv: { w: 2048, h: 1421 },
  drucker: { w: 2016, h: 2210 },
  'projekt-garten': { w: 2048, h: 2205 }, 'projekt-haushalt': { w: 2045, h: 2223 }, 'projekt-fahrzeug': { w: 1974, h: 2231 }, 'projekt-buero': { w: 2017, h: 2206 },
  'projekt-hobby': { w: 2002, h: 2211 }, 'projekt-technik': { w: 2006, h: 2214 }, 'projekt-deko': { w: 2035, h: 2206 }, 'projekt-modell': { w: 2005, h: 2209 },
  haus: { w: 1920, h: 1928 }, vitrine: { w: 1802, h: 1835 }, druckhuette: { w: 2048, h: 2139 }, pergola: { w: 2048, h: 1933 }, holz: { w: 2040, h: 2108 }, it: { w: 1916, h: 1960 },
  labor: { w: 2048, h: 2061 }, spulen: { w: 2047, h: 2046 }, solar: { w: 2044, h: 1993 }, metall: { w: 2048, h: 1947 }, atelier: { w: 1986, h: 2128 }, observatorium: { w: 1996, h: 1893 },
  planung: { w: 2025, h: 2034 }, 'garten-ring': { w: 2048, h: 1338 }, pavillon: { w: 2048, h: 1430 },
  // project islands by type and by area (wide format, waterfall fades out at the lower end)
  'art-gehaeuse': { w: 2048, h: 1391 }, 'art-halterung': { w: 2048, h: 1410 }, 'art-organizer': { w: 2048, h: 1383 }, 'art-reparatur': { w: 2048, h: 1427 },
  'bereich-smarthome': { w: 2048, h: 1407 }, 'bereich-garten': { w: 2048, h: 1386 }, 'bereich-haushalt': { w: 2048, h: 1392 }, 'bereich-technik': { w: 2048, h: 1404 }, 'bereich-werkstatt': { w: 2048, h: 1393 },
};
/** The blank glass of the name panel in the rock of each main island (percent of the sprite box, measured: scripts in the
 *  scratchpad of 2 Dec, see docs/Prompts-Hauptinseln-2026-12.md). The app writes the name onto it in Fraunces. `--fs` sets the
 *  letters to 3.1 % of the island's width on every island (cqw of the panel box), so all six names have the same size. */
const schild = (left: number, top: number, width: number, height: number): CSSProperties => ({ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`, ['--fs' as string]: `${(310 / width).toFixed(2)}cqw` });
export const SCHILD_BOX: Partial<Record<LibraryIsland, CSSProperties>> = {
  heute: schild(40.04, 61.9, 19.14, 7.58), projekte: schild(40.53, 61.45, 21.09, 7.55), druck: schild(39.6, 57.75, 21.14, 9.06),
  material: schild(39.6, 60.21, 21.29, 6.81), wetter: schild(38.09, 62.22, 21.14, 8.28), archiv: schild(39.79, 64.11, 21.09, 7.32),
};
/** Where the small sign of an island hangs (src/scene/Lebenszeichen.tsx): centred under the glass of its name panel, a little below its frame. */
const unterTafel = (box: CSSProperties): CSSProperties => ({ left: `${(parseFloat(String(box.left)) + parseFloat(String(box.width)) / 2).toFixed(2)}%`, top: `calc(${(parseFloat(String(box.top)) + parseFloat(String(box.height))).toFixed(2)}% + var(--u) * 1.7)` });
/** The clock face of the Heute island: centre 35.89 % / 18.83 % of the sprite, radius 4.86 % of its width (up to the painted brass bezel). */
export const UHR_BOX: CSSProperties = { left: `${35.89 - 4.86}%`, top: `${18.83 - 4.86 * 2048 / 1412}%`, width: `${2 * 4.86}%`, aspectRatio: '1' };
/** below this width (cqw of the stage) the name on the panel would be smaller than about 11 px: the drawn sign below the island takes over */
const TAFEL_AB = 19;
/** Where a photo goes on the two frame islands (percent of the sprite box): the board face / the opening of the easel frame. */
export const FRAME_BOX: Partial<Record<LibraryIsland, CSSProperties>> = {
  rahmen: { left: '26.2%', right: '22.9%', top: '5%', bottom: '65.3%' },
  staffelei: { left: '29%', right: '29.3%', top: '22.5%', bottom: '47%' },
};
/** Bump when an image under /img changes its content (islands, landscapes, phone backgrounds): the CDN and browsers cache
 *  /img/* for a year (immutable), so the URL must change; it also names the image cache of the installed app (sw.js). */
export const ASSET_VERSION = '20261202c';
/** Stored projects may name an island this build does not know (data from a newer or older app version): draw the
 *  default island instead of a missing image or a crash. The stored id stays untouched, so nothing is overwritten. */
export const knownIsland = (id: LibraryIsland): LibraryIsland => (Object.prototype.hasOwnProperty.call(ISLAND_META, id) ? id : 'werkstatt');
export const islandSrc = (id: LibraryIsland, w: 1254 | 640 | 256) => `/img/insel-${knownIsland(id)}-${w}.webp?v=${ASSET_VERSION}`;
/** The main islands that have a picture of their own for the night (same frame as the day picture: scripts/island-nacht.mjs). */
// the six main islands and, since 29 Nov, the 38 library islands; an island without a night picture is only dimmed
// an island listed here has no night picture: by night it is only dimmed (global.css, .island__body--dunkel); since the
// evening of 2 Dec 2026 the six main islands have theirs again (lit with lanterns, scripts/island-nacht.mjs)
const OHNE_NACHT = new Set<string>([]);
const NACHT_INSELN = { has: (id: string) => !OHNE_NACHT.has(id) };
export const islandNightSrc = (id: LibraryIsland, w: 1254 | 640 | 256) => `/img/insel-${knownIsland(id)}-nacht-${w}.webp?v=${ASSET_VERSION}`;

export interface IslandProps {
  image: LibraryIsland; x: number; y: number; size: number; depth: number; active?: boolean; opacity?: number;
  /** a line on the wooden sign under the name. `zeichen`: a sign of life (src/lib/tagwerk.ts): a little stronger, and on an
   *  island whose name stands on its glass panel it hangs as a small sign of its own under that panel */
  label?: string; sub?: string; status?: { text: string; color: string; zeichen?: boolean }; labelSize?: 'big' | 'small';
  onClick?: () => void; cta?: string; tafel?: string; children?: ReactNode; filter?: string; eager?: boolean; title?: string; halo?: string; spotlight?: boolean;
  /** work is being done here: by day the lit windows and lanterns of the island's own night picture show, by night it stands in an amber glow */
  licht?: boolean;
  /** warm air rises above the roof (only an island with a place for it, LUFT_BOX) */
  luft?: boolean;
  /** the island's turn when the lanterns go on at nightfall (0 = first); not given: at once, as before */
  laterne?: number;
}

export function Island({ image: imageIn, x, y, size, depth, active, opacity, label, status, labelSize = 'big', onClick, cta, tafel, children, filter, eager, title, halo, spotlight, licht, luft, laterne }: IslandProps) {
  const s = 1 - 0.35 * depth;
  const par = (1 - depth) * 26 + 6;
  const image = knownIsland(imageIn);
  const meta = ISLAND_META[image];
  const style: CSSProperties = {
    left: `${x}%`, top: `${y}%`, width: `${size}cqw`, zIndex: Math.round((1 - depth) * 100),
    // no haze on islands further back (2.12., owner: "die Inseln sind so blass"): size alone tells the distance, every island keeps its full colour
    opacity: opacity ?? 1, filter: filter || undefined, pointerEvents: opacity === 0 ? 'none' : undefined,
    ['--s' as string]: s, ['--par' as string]: `${par}px`, ['--halo' as string]: halo ?? 'transparent',
    ['--u' as string]: `${(size / 100).toFixed(4)}cqw`,   // one percent of the island's width (sign, warm air, glow)
  };
  const w = size > 22 ? 1254 : size > 9 ? 640 : 256;
  const src = islandSrc(image, w);
  // The six main islands share a 16:9 frame. Match its actual width and depth at each pixel density.
  const mainIsland = !!SCHILD_BOX[image];
  const qualitaet = useBildqualitaet();
  const sizes = mainIsland ? `min(${size * s}vw, ${size * s * 16 / 9}vh)` : undefined;
  const variants = (night: boolean) => {
    if (!mainIsland) return undefined;
    const min = qualitaet === 'fein' ? (size > 22 ? 1254 : 640) : 256;
    const max = qualitaet === 'sparsam' ? 640 : 2048;
    const files = ([256, 640, 1254] as const).filter(width => width >= min && width <= max)
      .map(width => `${(night ? islandNightSrc : islandSrc)(image, width)} ${width}w`);
    if (max === 2048) files.push(`/img/insel-${image}${night ? '-nacht' : ''}-2048.webp?v=${ASSET_VERSION} 2048w`);
    return files.join(', ');
  };
  const gross = !mainIsland && w === 1254 && meta.w >= 2048;
  const srcSet = gross ? `${src} 1254w, /img/insel-${image}-2048.webp?v=${ASSET_VERSION} 2048w` : variants(false);
  const nightSet = variants(true);
  // by night the island's night picture fades in over the day picture, which goes once the night picture has loaded
  // the name stands on the painted board when the island has one and is large enough to read it
  const aufTafel = !!tafel && !!SCHILD_BOX[image] && size >= TAFEL_AB;
  // the pictures of 2 Dec 2026 are strong in colour and well lit by night on their own: they get no boost (global.css, .island__img--neu)
  const neu = mainIsland;
  const nachtZeit = useContext(NachtContext);
  const night = nachtZeit && NACHT_INSELN.has(image);
  const [nightReady, setNightReady] = useState(false);
  useEffect(() => { if (!night) setNightReady(false); }, [night]);
  // An island that is first drawn by night fetches only its night picture (the day picture would lie under it unseen, 200 kB
  // and more per island). The day picture comes when the day does, or when the night picture cannot be loaded; until it has
  // arrived the night picture stays, so the island is never empty.
  const bornNight = useRef(night).current;
  const [dayWanted, setDayWanted] = useState(!night);
  const [dayReady, setDayReady] = useState(false);
  useEffect(() => { if (!night) setDayWanted(true); }, [night]);
  const showNight = night || (bornNight && !dayReady);
  // The lanterns: when night falls while the app is open, the islands with a turn (`laterne`) light up one after the other.
  // Until its turn an island waits with its day picture in the shade of the dusk. Not when the app is opened at night, not
  // with reduced motion: then every island is lit at once, as before.
  const warNacht = useRef(night);
  const [wartet, setWartet] = useState(false);
  useLayoutEffect(() => {
    const vorher = warNacht.current; warNacht.current = night;
    if (!night || vorher || !laterne || document.documentElement.dataset.motion === 'reduziert') { setWartet(false); return; }
    setWartet(true); const t = window.setTimeout(() => setWartet(false), laterne * LATERNE_TAKT);
    return () => window.clearTimeout(t);
  }, [night, laterne]);
  const lit = nightReady && !wartet;
  // light where work is done: only an island that has a night picture, and only over a day picture that is there
  const lichtAn = !!licht && NACHT_INSELN.has(image) && opacity !== 0;
  const [lichtReady, setLichtReady] = useState(false);
  useEffect(() => { if (!lichtAn) setLichtReady(false); }, [lichtAn]);
  const zeichen = status?.zeichen ? status : undefined;
  return (
    <div className={`island${active ? ' island--active' : ''}${onClick ? ' island--click' : ''}${halo ? ' island--halo' : ''}${spotlight ? ' island--spot' : ''}${lichtAn && night ? ' island--hof' : ''}`} style={style} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick && opacity !== 0 ? 0 : -1} aria-hidden={opacity === 0 ? true : undefined} aria-label={title ?? label}
      onKeyDown={(e) => { if (onClick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onClick(); } }}>
      <div className={`island__body${nachtZeit && !night ? ' island__body--dunkel' : ''}${night && wartet ? ' island__body--wartet' : ''}`} style={{ position: 'relative', width: '100%', aspectRatio: `${meta.w} / ${meta.h}` }}>
        {dayWanted ? <img className={`island__img${neu ? ' island__img--neu' : ''}${night && lit ? ' island__img--weg' : ''}`} src={src} srcSet={srcSet} sizes={gross ? `${Math.round(size * 1.1)}vw` : sizes} alt="" width={meta.w} height={meta.h} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} ref={(el) => { if (el && el.complete && el.naturalWidth) setDayReady(true); }} onLoad={() => setDayReady(true)} /> : null}
        {/* light where work is done: the island's own night picture over the day picture, only what is brighter shows (global.css, block „Lebenszeichen“) */}
        {lichtAn && dayWanted && (!night || lichtReady) ? <img className={`island__img island__licht${neu ? ' island__img--neu' : ''}${lichtReady ? ' is-da' : ''}${night && lit ? ' island__img--weg' : ''}`} src={islandNightSrc(image, w)} srcSet={nightSet} sizes={sizes} alt="" aria-hidden width={meta.w} height={meta.h} decoding="async" draggable={false} ref={(el) => { if (el && el.complete && el.naturalWidth) setLichtReady(true); }} onLoad={() => setLichtReady(true)} /> : null}
        {showNight ? <img className={`island__img island__img--nacht${neu ? ' island__img--neu' : ''}${lit ? ' is-da' : ''}${bornNight ? ' island__img--sofort' : ''}`} src={islandNightSrc(image, w)} srcSet={nightSet} sizes={sizes} alt="" width={meta.w} height={meta.h} decoding="async" draggable={false} ref={(el) => { if (el && el.complete && el.naturalWidth) setNightReady(true); }} onLoad={() => setNightReady(true)} onError={() => setDayWanted(true)} /> : null}
        {children ? <div className="island__props" style={FRAME_BOX[image]}>{children}</div> : null}
        {luft && LUFT_BOX[image] && opacity !== 0 ? <WarmeLuft style={LUFT_BOX[image]!} /> : null}
        {aufTafel ? <div className="island__tafel" style={SCHILD_BOX[image]}><b>{tafel}</b></div> : null}
        {aufTafel && zeichen ? <Haengeschild text={zeichen.text} color={zeichen.color} style={unterTafel(SCHILD_BOX[image]!)} /> : null}
      </div>
      {label && !aufTafel ? (
        <div className={`island__label island__label--${labelSize} island__label--schild`}>
          <div className="island__name">
            <b>{label}</b>
            {status ? <span className={`island__status${status.zeichen ? ' island__status--zeichen' : ''}`}><i className="dot" style={{ background: status.color }} />{status.text}</span> : null}
          </div>
          {cta ? <span className="btn btn--sm island__cta">{cta} <IArrowR width={12} height={12} /></span> : null}
        </div>
      ) : null}
    </div>
  );
}
