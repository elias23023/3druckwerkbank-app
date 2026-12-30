// Parts of the opened project on the phone (MProjekt in Mobile.tsx): the island by day and by night, the line „Als Nächstes“
// with the main button, and the card „Bilder“. Sizes and layout: src/styles/runde/handy-projekt.css.
import { useEffect, useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { useNow } from '../lib/time';
import { todayDaily } from '../lib/weather';
import { jetztCode } from '../lib/wetterlage';
import { NIGHT_LOOKS, sceneLook } from '../scene/looks';
import { islandSrc, islandNightSrc, knownIsland, ISLAND_META } from '../scene/Island';
import { naechsterSchritt, ohneSchritt, type Schritt } from '../lib/naechsterSchritt';
import { useStartSperre } from '../lib/startsperre';
import { leer } from '../ui/gehen';
import { haltLeser } from '../ui/Lesen';
import { endMarke } from '../lib/projektreihe';
import { fmtDate } from '../lib/format';
import { IArchive, ICheck, IChevR, IClock, IImage, IPlay, IPrinter } from '../ui/Icons';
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

const SCHRITT_ZEICHEN: Record<Schritt['art'], ReactNode> = {
  planen: <IPrinter width={15} height={15} />, starten: <IPlay width={15} height={15} />, buchen: <ICheck width={15} height={15} />,
  aufgabe: <IClock width={15} height={15} />, abschliessen: <IArchive width={15} height={15} />,
};

/** The step the main button of the opened project names (reckoned in src/lib/naechsterSchritt.ts); the store's lists as they are. */
export function useProjektSchritt(p: Project): Schritt | undefined {
  const tasks = useStore((st) => st.tasks); const prints = useStore((st) => st.prints); const sperre = useStartSperre();
  return naechsterSchritt(p, tasks, prints, sperre);
}

/** „Als Nächstes“: one line that says what is due and the main button that opens the place where it is done. Without a step
 *  the line says why (a print runs, a milestone is open) and there is no main button. Nothing is started or booked from here. */
export function MProjektSchritt({ p }: { p: Project }) {
  const tasks = useStore((st) => st.tasks); const prints = useStore((st) => st.prints); const openSheet = useStore((st) => st.openSheet);
  const sperre = useStartSperre();   // (a start the plan of the print world locks is named with its reason)
  if (p.archivedAt) return null;
  const s = naechsterSchritt(p, tasks, prints, sperre);
  if (!s) {
    const grund = ohneSchritt(p, tasks, prints);
    return grund ? <p className="m-schritt__zeile"><b>Gerade nichts zu tun</b> {grund}</p> : null;
  }
  const oeffnen = () => {
    if (s.art === 'planen') openSheet({ kind: 'neuerDruck', projectId: p.id, vorlage: s.printId });
    else if (s.art === 'starten' && s.rolle && s.printId) openSheet({ kind: 'neuerDruck', projectId: p.id, aendern: s.printId });
    else if ((s.art === 'buchen' || s.art === 'starten') && s.printId) openSheet({ kind: 'druck', printId: s.printId });
    else if (s.art === 'abschliessen') openSheet({ kind: 'abschliessen', projectId: p.id });
    else openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'aufgaben' });
  };
  return (
    <div className="m-schritt" data-schritt={s.art}>
      <p className="m-schritt__zeile"><b>Als Nächstes</b> {s.hinweis}</p>
      <button type="button" className="btn btn--primary m-schritt__knopf" onClick={oeffnen}>{SCHRITT_ZEICHEN[s.art]}<span>{s.titel}</span></button>
    </div>
  );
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

const MEHR_AB = 8;   // two rows of four; more pictures stand behind the last tile

/** The card „Bilder“ of the opened project: the project's pictures as the desktop panel shows them (files with picture data or
 *  a file address, photos and sketches), newest first. A tap opens the files of the project; „Foto aufnehmen“ asks the camera. */
export function MProjektBilder({ p }: { p: Project }) {
  const openSheet = useStore((st) => st.openSheet);
  const [mit, setMit] = useState(teil);
  const [runde, setRunde] = useState(0);
  useEffect(() => {
    if (mit) return;
    let live = true;
    holen().then((m) => { if (live) setMit(m); }, () => { /* no connection: the next tap on the button tries again */ });
    return () => { live = false; };
  }, [mit, runde]);
  const bilder = p.files.filter((f) => f.dataUrl || f.kind === 'foto' || f.kind === 'skizze');
  const zeigen = () => openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'dateien' });
  const rest = bilder.length > MEHR_AB ? bilder.length - (MEHR_AB - 1) : 0;
  return (
    <section className="glass m-card m-bilder-karte">
      {/* (Runde 3) the whole head is the button, as in every card of the phone (Card in Mobile.tsx; sizes: runde/handy.css) */}
      <h3 className="m-kopfzeile"><IImage /><span className="m-kopf__titel">Bilder</span>{bilder.length ? <span className="cnt pill xs">{bilder.length}</span> : null}<button className="m-kopf" onClick={zeigen} aria-label="Bilder: alles anzeigen"><IChevR aria-hidden /></button></h3>
      {bilder.length === 0 ? <span {...leer()} className="muted small">Noch kein Bild. Halte fest, wie das Teil aussieht.</span> : (
        <div className="m-bilder">
          {bilder.slice(0, rest ? MEHR_AB - 1 : MEHR_AB).map((f) => (
            <button key={f.id} type="button" className="thumb m-bild" onClick={zeigen} aria-label={`Bild ${f.name} bei den Dateien zeigen`}>
              {f.dataUrl ? <img src={f.dataUrl} alt="" loading="lazy" decoding="async" /> : <IImage width={20} height={20} className="muted" />}
            </button>
          ))}
          {rest ? <button type="button" className="thumb m-bild m-bild--mehr" onClick={zeigen} aria-label={`${rest} weitere Bilder zeigen`}>+{rest}</button> : null}
        </div>
      )}
      <label className="btn btn--sm m-bilder__neu" onClick={mit ? undefined : () => setRunde((n) => n + 1)}>
        <IImage width={14} height={14} /> Foto aufnehmen{mit ? <Aufnahme p={p} mit={mit} /> : null}
      </label>
    </section>
  );
}

/** (LW-2) The end date the owner gave the project, as a flat mark beside the station: "bis 18.11.", overdue in the warn colour. */
export function MProjektEnde({ p, now }: { p: Project; now: Date }) {
  const ende = endMarke(p, now);
  return ende ? <span className={`pill xs m-projekt-ende${ende.late ? ' pill--warn' : ''}`} title={`Endtermin: ${fmtDate(p.plannedEnd)}`}>{ende.text}</span> : null;
}
