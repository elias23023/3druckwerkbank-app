import type { CSSProperties } from 'react';
import type { LibraryIsland, WorldId } from '../types';

/**
 * Signs of life on the main islands (design direction A, 13 Dec 2026): a small wooden sign with one sentence under the name
 * panel, warm air above the workshop of the Druck island, and the order in which the lanterns go on at nightfall.
 * What is going on is reckoned once (`lebenszeichen` in src/lib/tagwerk.ts, called in App.tsx); the parts here only draw it
 * inside the picture box of an island (src/scene/Island.tsx), measured in percent of the picture like the clock and the name
 * panel. Rules: block „Lebenszeichen“ in src/styles/global.css. Nothing here runs a timer; the warm air is a CSS loop that
 * sleeps with the water and does not exist with reduced motion.
 */

/** Where the warm air leaves the roof (percent of the picture): above the printer in the workshop of the Druck island.
 *  A new picture of that island needs this measured again, like the clock of Heute. */
export const LUFT_BOX: Partial<Record<LibraryIsland, CSSProperties>> = { druck: { left: '39.5%', top: '0.9%' } };

/** At nightfall the lanterns of the main islands go on in this order (Heute first, then round the start world), one every
 *  `LATERNE_TAKT` ms. Only when night falls while the app is open (Island.tsx). */
export const LATERNEN: WorldId[] = ['heute', 'projekte', 'druck', 'archiv', 'wetter', 'material'];
export const LATERNE_TAKT = 850;

const WOLKEN = [0, 1, 2, 3, 4, 5];

/** Fine warm air rising above a roof: six soft wisps on one way, moved by transform and opacity only. */
export function WarmeLuft({ style }: { style: CSSProperties }) {
  return <div className="lz-luft" style={style} aria-hidden>{WOLKEN.map((k) => <i key={k} style={{ ['--k' as string]: k }} />)}</div>;
}

/** The small wooden sign that hangs under the name panel of a main island: a dot in the colour of the state and one sentence.
 *  Not a control of its own: the island stays the one target for pointer and keyboard and carries the sentence in its label. */
export function Haengeschild({ text, color, style }: { text: string; color: string; style: CSSProperties }) {
  return <div className="lz-schild" style={style} aria-hidden><i className="dot" style={{ background: color }} /><span>{text}</span></div>;
}
