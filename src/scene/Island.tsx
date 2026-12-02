import { useContext, useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { NachtContext } from './nacht';
import type { LibraryIsland } from '../types';
import { IArrowR } from '../ui/Icons';

export const ISLAND_META: Record<LibraryIsland, { w: number; h: number; disc?: { cx: number; cy: number; rx: number; ry: number } }> = {
  werkstatt: { w: 1988, h: 2256 }, elektronik: { w: 2026, h: 2241 }, ideen: { w: 1994, h: 2263 },
  rahmen: { w: 2048, h: 2167 }, staffelei: { w: 2048, h: 1890 },
  // the six main islands (wide format): the user's pictures of Nov 2026, redone as photographs through his picture AI on 27 Nov (source 2048 px)
  heute: { w: 2048, h: 1531 }, projekte: { w: 2048, h: 1506 }, druck: { w: 2048, h: 1385 }, material: { w: 2048, h: 1493 }, wetter: { w: 2048, h: 1386 }, archiv: { w: 2048, h: 1523 },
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
/** Where a photo goes on the two frame islands (percent of the sprite box): the board face / the opening of the easel frame. */
export const FRAME_BOX: Partial<Record<LibraryIsland, CSSProperties>> = {
  rahmen: { left: '26.2%', right: '22.9%', top: '5%', bottom: '65.3%' },
  staffelei: { left: '29%', right: '29.3%', top: '22.5%', bottom: '47%' },
};
/** Bump when an image under /img changes its content (islands, landscapes, phone backgrounds): the CDN and browsers cache
 *  /img/* for a year (immutable), so the URL must change; it also names the image cache of the installed app (sw.js). */
export const ASSET_VERSION = '20261130a';
/** Desktop: name and subtitle under an island stand on a small label of smoke glass (block „Felder“ in global.css, class
 *  `island__label--feld`). false = the names stand free on the landscape as before (only the text shadow). */
const LABEL_FIELD = true;
/** Stored projects may name an island this build does not know (data from a newer or older app version): draw the
 *  default island instead of a missing image or a crash. The stored id stays untouched, so nothing is overwritten. */
export const knownIsland = (id: LibraryIsland): LibraryIsland => (Object.prototype.hasOwnProperty.call(ISLAND_META, id) ? id : 'werkstatt');
export const islandSrc = (id: LibraryIsland, w: 1254 | 640 | 256) => `/img/insel-${knownIsland(id)}-${w}.webp?v=${ASSET_VERSION}`;
/** The main islands that have a picture of their own for the night (same frame as the day picture: scripts/island-nacht.mjs). */
// the six main islands and, since 29 Nov, the 38 library islands; an island without a night picture is only dimmed
const OHNE_NACHT = new Set<string>([]);
const NACHT_INSELN = { has: (id: string) => !OHNE_NACHT.has(id) };
const islandNightSrc = (id: LibraryIsland, w: 1254 | 640 | 256) => `/img/insel-${knownIsland(id)}-nacht-${w}.webp?v=${ASSET_VERSION}`;

export interface IslandProps {
  image: LibraryIsland; x: number; y: number; size: number; depth: number; active?: boolean; opacity?: number;
  label?: string; sub?: string; status?: { text: string; color: string }; labelSize?: 'big' | 'small';
  onClick?: () => void; cta?: string; sign?: boolean; children?: ReactNode; filter?: string; eager?: boolean; title?: string; halo?: string; spotlight?: boolean;
}

export function Island({ image: imageIn, x, y, size, depth, active, opacity, label, sub, status, labelSize = 'big', onClick, cta, sign = true, children, filter, eager, title, halo, spotlight }: IslandProps) {
  const s = 1 - 0.35 * depth;
  const par = (1 - depth) * 26 + 6;
  const image = knownIsland(imageIn);
  const meta = ISLAND_META[image];
  const style: CSSProperties = {
    left: `${x}%`, top: `${y}%`, width: `${size}cqw`, zIndex: Math.round((1 - depth) * 100),
    // no haze on islands further back (2.12., owner: "die Inseln sind so blass"): size alone tells the distance, every island keeps its full colour
    opacity: opacity ?? 1, filter: filter || undefined, pointerEvents: opacity === 0 ? 'none' : undefined,
    ['--s' as string]: s, ['--par' as string]: `${par}px`, ['--halo' as string]: halo ?? 'transparent',
  };
  const w = size > 22 ? 1254 : size > 9 ? 640 : 256;
  const src = islandSrc(image, w);
  // an island whose source is 2048 px wide also has insel-<name>-2048.webp (scripts/optimize-island.mjs): the browser takes
  // it where the island is drawn wider than 1254 device pixels
  const gross = w === 1254 && meta.w >= 2048;
  const srcSet = gross ? `${src} 1254w, /img/insel-${image}-2048.webp?v=${ASSET_VERSION} 2048w` : undefined;
  const sizes = gross ? `${Math.round(size * 1.1)}vw` : undefined;
  // by night the island's night picture fades in over the day picture, which goes once the night picture has loaded
  const night = useContext(NachtContext) && NACHT_INSELN.has(image);
  const [nightReady, setNightReady] = useState(false);
  useEffect(() => { if (!night) setNightReady(false); }, [night]);
  return (
    <div className={`island${active ? ' island--active' : ''}${onClick ? ' island--click' : ''}${halo ? ' island--halo' : ''}${spotlight ? ' island--spot' : ''}`} style={style} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick && opacity !== 0 ? 0 : -1} aria-hidden={opacity === 0 ? true : undefined} aria-label={title ?? label}
      onKeyDown={(e) => { if (onClick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onClick(); } }}>
      <div className="island__body" style={{ position: 'relative', width: '100%', aspectRatio: `${meta.w} / ${meta.h}` }}>
        <img className={`island__img${night && nightReady ? ' island__img--weg' : ''}`} src={src} srcSet={srcSet} sizes={sizes} alt="" width={meta.w} height={meta.h} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} />
        {night ? <img className={`island__img island__img--nacht${nightReady ? ' is-da' : ''}`} src={islandNightSrc(image, w)} alt="" width={meta.w} height={meta.h} decoding="async" draggable={false} ref={(el) => { if (el && el.complete && el.naturalWidth) setNightReady(true); }} onLoad={() => setNightReady(true)} /> : null}
        {children ? <div className="island__props" style={FRAME_BOX[image]}>{children}</div> : null}
      </div>
      {label ? (
        <div className={`island__label island__label--${labelSize}${sign ? ' island__label--schild' : LABEL_FIELD ? ' island__label--feld' : ''}`}>
          <div className="island__name">
            <b>{label}</b>
            {sub && !sign ? <span>{sub}</span> : null}
            {status ? <span className="island__status"><i className="dot" style={{ background: status.color }} />{status.text}</span> : null}
          </div>
          {cta ? <span className="btn btn--sm island__cta">{cta} <IArrowR width={12} height={12} /></span> : null}
        </div>
      ) : null}
    </div>
  );
}
