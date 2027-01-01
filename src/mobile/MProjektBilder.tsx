// Parts of the opened project on the phone (MProjekt in Mobile.tsx): the island by day and by night, the camera button
// and the card „Bilder“. Sizes and layout: src/styles/runde/handy-projekt.css.
import { useEffect, useId, useState } from 'react';
import { useStore } from '../store';
import { useNow } from '../lib/time';
import { todayDaily } from '../lib/weather';
import { jetztCode } from '../lib/wetterlage';
import { NIGHT_LOOKS, sceneLook } from '../scene/looks';
import { islandSrc, islandNightSrc, knownIsland, ISLAND_META } from '../scene/Island';
import { haltLeser } from '../ui/Lesen';
import { bilderVon } from '../lib/projektmappe';
import { IChevR, IImage } from '../ui/Icons';
import type { LibraryIsland, Project } from '../types';

/** Night on the phone as the islands of the start see it (IslandNav: the looks „blau“ and „nacht“), worked out as the shell does.
 *  The shell draws every second and so does this; the own minute tick only makes sure it also follows without the shell. */
function useNacht() {
  const weather = useStore((st) => st.weather);
  useNow(60_000);
  const now = new Date();
  const today = todayDaily(weather?.data, now);
  return NIGHT_LOOKS.has(sceneLook(now, today?.sunrise, today?.sunset, jetztCode(weather?.data, now)));
}

/** The library island of a project: by night its night picture (same frame as the day picture). An island without one, or a
 *  night picture that cannot be loaded (no connection, not in the cache), keeps the day picture. */
export function ProjektInselBild({ id, w }: { id: LibraryIsland; w: 640 | 256 }) {
  const nacht = useNacht();
  const [ohne, setOhne] = useState(false);
  const zeigtNacht = nacht && !ohne;
  // (Runde 3) width and height of the picture (the night picture has the same frame): the browser keeps its place free
  // before it arrives; the opened project jumped 183 px when it came
  const m = ISLAND_META[knownIsland(id)];
  return <img src={zeigtNacht ? islandNightSrc(id, w) : islandSrc(id, w)} width={m.w} height={m.h} alt="" data-nachtbild={zeigtNacht ? '' : undefined} onError={zeigtNacht ? () => setOhne(true) : undefined} />;
}

// „Foto aufnehmen“ saves through the hook the desktop panel „Bilder“ and the files tab use (useAddPhoto: a file on the server
// with an account, a small embedded picture without). It lives in the part with the project sheet, which the phone fetches for
// the notes card of this page anyway, so it is taken from there instead of pulling that part into the phone shell.
type Teil = typeof import('../forms/ProjektDetail');
let teil: Teil | undefined;
const holen = () => import('../forms/ProjektDetail').then((m) => (teil = m));

function Aufnahme({ p, mit }: { p: Project; mit: Teil }) {
  const addPhoto = mit.useAddPhoto(p);
  return <input type="file" accept="image/*" capture="environment" className="datei-leise" aria-label="Foto aufnehmen" onClick={haltLeser}
    onChange={(e) => { const f = e.target.files?.[0]; if (f) addPhoto(f); e.currentTarget.value = ''; }} />;
}

/** „Foto aufnehmen“: a label drawn as a button around the hidden file field, which asks the camera. */
export function FotoKnopf({ p, text = 'Foto' }: { p: Project; text?: string }) {
  const [mit, setMit] = useState(teil);
  const [runde, setRunde] = useState(0);
  useEffect(() => {
    if (mit) return;
    let live = true;
    holen().then((m) => { if (live) setMit(m); }, () => { /* no connection: the next tap on the button tries again */ });
    return () => { live = false; };
  }, [mit, runde]);
  return <label className="btn btn--sm btn--ghost m-bilder__neu" onClick={mit ? undefined : () => setRunde((n) => n + 1)}><IImage width={14} height={14} aria-hidden /> {text}{mit ? <Aufnahme p={p} mit={mit} /> : null}</label>;
}

const KLEINE = 4;   // small pictures under the large one

/** The card „Bilder“ of the opened project (only when there are some): the newest one large, the others small under it.
 *  A tap opens the files of the project. */
export function MProjektBilder({ p }: { p: Project }) {
  const openSheet = useStore((st) => st.openSheet), bilder = bilderVon(p), [gross, ...weitere] = bilder, kopf = useId();
  const zeigen = () => openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'dateien' });
  const rest = weitere.length > KLEINE ? weitere.length - (KLEINE - 1) : 0;
  const bild = (f: Project['files'][number], klasse: string) => <button key={f.id} type="button" className={`thumb m-bild${klasse}`} onClick={zeigen} aria-label={`Bild ${f.name} bei den Dateien zeigen`}><img src={f.dataUrl} alt="" loading="lazy" decoding="async" /></button>;
  return (
    <section className="glass m-card m-bilder-karte" aria-labelledby={kopf}>
      {/* (Runde 3) the whole head is the button, as in every card of the phone (Card in Mobile.tsx; sizes: runde/handy.css) */}
      <h3 aria-level={2} className="m-kopfzeile"><IImage /><span className="m-kopf__titel" id={kopf}>Bilder</span>{bilder.length > 1 ? <span className="cnt pill xs">{bilder.length}</span> : null}<button className="m-kopf" onClick={zeigen} aria-label="Bilder: alles anzeigen"><IChevR aria-hidden /></button></h3>
      {gross ? bild(gross, ' m-bild--gross') : null}
      {weitere.length ? <div className="m-bilder">
        {weitere.slice(0, rest ? KLEINE - 1 : KLEINE).map((f) => bild(f, ''))}
        {rest ? <button type="button" className="thumb m-bild m-bild--mehr" onClick={zeigen} aria-label={`${rest} weitere Bilder zeigen`}>+{rest}</button> : null}
      </div> : null}
      <FotoKnopf p={p} text="Foto aufnehmen" />
    </section>
  );
}
