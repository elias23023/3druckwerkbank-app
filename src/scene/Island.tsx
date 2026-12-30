import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { NachtContext } from './nacht';
import { useBildqualitaet } from '../lib/geraetegrafik';
import { Haengeschild, WarmeLuft, LUFT_BOX, LATERNE_TAKT } from './Lebenszeichen';
import type { LibraryIsland } from '../types';
import { IArrowR } from '../ui/Icons';

export const ISLAND_META: Record<LibraryIsland, { w: number; h: number; disc?: { cx: number; cy: number; rx: number; ry: number } }> = {
  werkstatt: { w: 1536, h: 1728 }, elektronik: { w: 1772, h: 1488 }, ideen: { w: 1836, h: 1632 },
  rahmen: { w: 1704, h: 1676 }, staffelei: { w: 1760, h: 1788 },
  // Higgsfield, December 2026. Bounds measured on the shared alpha masks after trimming.
  heute: { w: 2048, h: 1362 }, projekte: { w: 2048, h: 1532 }, druck: { w: 2048, h: 1548 }, material: { w: 2040, h: 1708 }, wetter: { w: 2048, h: 1608 }, archiv: { w: 2048, h: 1656 },
  drucker: { w: 1780, h: 1352 },
  'projekt-garten': { w: 1732, h: 1624 }, 'projekt-haushalt': { w: 1736, h: 1652 }, 'projekt-fahrzeug': { w: 1696, h: 1668 }, 'projekt-buero': { w: 1604, h: 1464 },
  'projekt-hobby': { w: 1736, h: 1480 }, 'projekt-technik': { w: 1796, h: 1604 }, 'projekt-deko': { w: 1752, h: 1436 }, 'projekt-modell': { w: 1788, h: 1696 },
  haus: { w: 1692, h: 1600 }, vitrine: { w: 1796, h: 1704 }, druckhuette: { w: 1656, h: 1344 }, pergola: { w: 1792, h: 1696 }, holz: { w: 1792, h: 1736 }, it: { w: 1824, h: 1740 },
  labor: { w: 1740, h: 1364 }, spulen: { w: 1544, h: 1352 }, solar: { w: 1796, h: 1604 }, metall: { w: 1800, h: 1560 }, atelier: { w: 1596, h: 1660 }, observatorium: { w: 1784, h: 1660 },
  planung: { w: 1772, h: 1564 }, 'garten-ring': { w: 2048, h: 1340 }, pavillon: { w: 2048, h: 1433 },
  // project islands by type and by area (wide format, waterfall fades out at the lower end)
  'art-gehaeuse': { w: 1988, h: 1384 }, 'art-halterung': { w: 2048, h: 1279 }, 'art-organizer': { w: 2048, h: 1434 }, 'art-reparatur': { w: 2048, h: 1278 },
  'bereich-smarthome': { w: 1848, h: 1200 }, 'bereich-garten': { w: 2048, h: 1294 }, 'bereich-haushalt': { w: 2048, h: 1425 }, 'bereich-technik': { w: 2048, h: 1335 }, 'bereich-werkstatt': { w: 2048, h: 1469 },
};
/** Inner edge of the six name panels, measured on the final trimmed day and night images, 17 Dec 2026.
 *  The app writes the name onto the glass in Fraunces. `--fs` sets the
 *  letters to 3.1 % of the island's width on every island (cqw of the panel box), so all six names have the same size. */
const schild = (left: number, top: number, width: number, height: number): CSSProperties => ({ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`, ['--fs' as string]: `${(310 / width).toFixed(2)}cqw` });
export const SCHILD_BOX: Partial<Record<LibraryIsland, CSSProperties>> = {
  heute: schild(38.96, 69.9, 21.88, 9.03), projekte: schild(36.87, 73.3, 25.73, 10.38), druck: schild(36.52, 72.8, 27.1, 6.98),
  material: schild(34.02, 66.16, 33.53, 7.2), wetter: schild(33.94, 73.88, 32.08, 7.71), archiv: schild(34.38, 71.14, 31.69, 7.91),
};
/** Where the small sign of an island hangs (src/scene/Lebenszeichen.tsx): centred under the glass of its name panel, a little below its frame. */
const unterTafel = (box: CSSProperties): CSSProperties => ({ left: `${(parseFloat(String(box.left)) + parseFloat(String(box.width)) / 2).toFixed(2)}%`, top: `calc(${(parseFloat(String(box.top)) + parseFloat(String(box.height))).toFixed(2)}% + var(--u) * 1.7)` });
/** The painted dial is slightly elliptical. Leave the bezel visible and cover the printed numerals
 *  with one extra source pixel. Stretch the entire SVG, including its hands, around the same centre. */
const zifferblatt = (x: number, y: number, rx: number, ry: number): CSSProperties => ({
  left: `${100 * x / ISLAND_META.heute.w}%`, top: `${100 * y / ISLAND_META.heute.h}%`,
  width: `${200 * rx / ISLAND_META.heute.w}%`, aspectRatio: '1',
  transform: `translate(-50%, -50%) scaleY(${ry / rx})`,
});
export const UHR_BOX = zifferblatt(800, 306, 66, 75);
/** below this width (cqw of the stage) the name on the panel would be smaller than about 11 px: the drawn sign below the island takes over */
const TAFEL_AB = 19;
/** Where a photo goes on the two frame islands (percent of the sprite box): the board face / the opening of the easel frame. */
export const FRAME_BOX: Partial<Record<LibraryIsland, CSSProperties>> = {
  rahmen: { left: '26.7%', right: '26.64%', top: '6.09%', bottom: '58.65%' },
  staffelei: { left: '30.34%', right: '28.13%', top: '17.45%', bottom: '53.58%' },
};
/** Bump when an image under /img changes its content (islands, landscapes, phone backgrounds): the CDN and browsers cache
 *  /img/* for a year (immutable), so the URL must change; it also names the image cache of the installed app (sw.js). */
export const ASSET_VERSION = '20261217a';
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
  label?: string; sub?: string; status?: { text: string; color: string; zeichen?: boolean; /** (Runde 3) how far a project is, 0 to 100: a thin scale under the line of a wooden sign */ weit?: number }; labelSize?: 'big' | 'small';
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
  const [da, setDa] = useState(0); const [nachtDa, setNachtDa] = useState(0);   // (Runde 3) the file width (256 / 640 / 1254) whose day / night picture is on the screen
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
  // (Runde 3) a large island is never a hole in the sky while its large file is on the way: its 256 px file (21 kB, the one
  // lists and the row already use) shows through in the same frame until the picture has arrived
  // The same when the row is stepped and an island grows into a larger file (`da` = the width whose day file has arrived):
  // the browser drops the old picture at once when the address changes.
  const vorschau = w > 256 && opacity !== 0 && (night ? nachtDa !== w : da !== w) ? { backgroundImage: `url(${(night ? islandNightSrc : islandSrc)(image, 256)})`, backgroundSize: '100% 100%', backgroundRepeat: 'no-repeat' } : null;
  return (
    <div className={`island${active ? ' island--active' : ''}${onClick ? ' island--click' : ''}${halo ? ' island--halo' : ''}${spotlight ? ' island--spot' : ''}${lichtAn && night ? ' island--hof' : ''}`} style={style} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick && opacity !== 0 ? 0 : -1} aria-hidden={opacity === 0 ? true : undefined} aria-label={title ?? label}
      data-insel={image}
      onKeyDown={(e) => { if (onClick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onClick(); } }}>
      <div className={`island__body${nachtZeit && !night ? ' island__body--dunkel' : ''}${night && wartet ? ' island__body--wartet' : ''}`} style={{ position: 'relative', width: '100%', aspectRatio: `${meta.w} / ${meta.h}`, ...vorschau }}>
        {dayWanted ? <img className={`island__img${neu ? ' island__img--neu' : ''}${night && lit ? ' island__img--weg' : ''}`} src={src} srcSet={srcSet} sizes={gross ? `${Math.round(size * 1.1)}vw` : sizes} alt="" width={meta.w} height={meta.h} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} ref={(el) => { if (el && el.complete && el.naturalWidth) { setDayReady(true); setDa(w); } }} onLoad={() => { setDayReady(true); setDa(w); }} /> : null}
        {/* light where work is done: the island's own night picture over the day picture, only what is brighter shows (global.css, block „Lebenszeichen“) */}
        {lichtAn && dayWanted && (!night || lichtReady) ? <img className={`island__img island__licht${neu ? ' island__img--neu' : ''}${lichtReady ? ' is-da' : ''}${night && lit ? ' island__img--weg' : ''}`} src={islandNightSrc(image, w)} srcSet={nightSet} sizes={sizes} alt="" aria-hidden width={meta.w} height={meta.h} decoding="async" draggable={false} ref={(el) => { if (el && el.complete && el.naturalWidth) setLichtReady(true); }} onLoad={() => setLichtReady(true)} /> : null}
        {showNight ? <img className={`island__img island__img--nacht${neu ? ' island__img--neu' : ''}${lit ? ' is-da' : ''}${bornNight ? ' island__img--sofort' : ''}`} src={islandNightSrc(image, w)} srcSet={nightSet} sizes={sizes} alt="" width={meta.w} height={meta.h} decoding="async" draggable={false} ref={(el) => { if (el && el.complete && el.naturalWidth) { setNightReady(true); setNachtDa(w); } }} onLoad={() => { setNightReady(true); setNachtDa(w); }} onError={() => setDayWanted(true)} /> : null}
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
            {status && typeof status.weit === 'number' ? <i className="island__weit" aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, status.weit))}%` }} /></i> : null}
          </div>
          {cta ? <span className="btn btn--sm island__cta">{cta} <IArrowR width={12} height={12} /></span> : null}
        </div>
      ) : null}
    </div>
  );
}
