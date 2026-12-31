// The small islands of the phone: beside a running print, on the corner of a page, on the tiles of „Mehr“, in the rows of the projects.
import { ProjektInselBild } from './MProjektBilder';
import { islandSrc, islandNightSrc } from '../scene/Island';
import type { Project, WorldId } from '../types';
import type { Scene } from './Szene';

/** „Läuft gerade“: the small Druck island with its lights on beside a running print (light where work is done). By day its own
 *  night picture lies over the day picture and only what is brighter shows; by night the night picture stands alone (mobile.css, block „Lebenszeichen“). */
export function Werkstattlicht() {
  return <span className="m-licht" aria-hidden><img src={islandSrc('druck', 256)} alt="" width={256} height={167} /><img className="m-licht__an" src={islandNightSrc('druck', 256)} alt="" width={256} height={167} /></span>;
}
/** (Runde 3c) The island of a page at its top right corner, where the page has room for it: beside "← Mehr" on Material and Archiv,
 *  in the empty corner of the weather card. A picture only: it takes no height, no tap and no words, and rolls away with the
 *  page (.m-seiteninsel, runde/handy.css). Heute and Projekte have no free corner (count, "+") and go without, Mehr
 *  shows its islands on the tiles; the weather page goes without while it has no forecast (its words stand in that corner then). */
const SEITENINSEL: Partial<Record<Scene, WorldId>> = { material: 'material', archiv: 'archiv', wetter: 'wetter' };
export function Seiteninsel({ scene, night }: { scene: Scene; night: boolean }) {
  const w = SEITENINSEL[scene]; if (!w) return null;
  return <img className={`m-seiteninsel m-seiteninsel--${w}`} src={(night ? islandNightSrc : islandSrc)(w, 256)} alt="" aria-hidden draggable={false} decoding="async" onError={(e) => { e.currentTarget.hidden = true; }} />;
}
/** The tiles of "Mehr" that lead to a page show the island that stands on it. */
export const Kachelinsel = ({ w, night }: { w: 'druck' | 'material' | 'archiv'; night: boolean }) => <img className="m-kachel__insel" src={(night ? islandNightSrc : islandSrc)(w, 256)} alt="" aria-hidden draggable={false} decoding="async" />;
/** The small island of a row (project list, archive): the project's own photo, or its library island. */
export function InselMini({ p }: { p: Project }) {
  return p.island.kind === 'eigenes' && p.island.photoDataUrl ? <div className="thumb m-insel-mini m-insel-mini--foto"><img src={p.island.photoDataUrl} alt="" /></div> : <div className="m-insel-mini"><ProjektInselBild id={p.island.libraryId} w={256} /></div>;
}
