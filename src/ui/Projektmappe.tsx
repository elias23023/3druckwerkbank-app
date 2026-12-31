import type { ReactNode } from 'react';
import type { DetailTab } from '../forms/ProjektDetail';
import { fmtDate, kurzTag } from '../lib/format';
import { modellquelle, projektmappe, type Fach } from '../lib/projektmappe';
import { useStore } from '../store';
import type { Project } from '../types';
import { ICube, IFile, IGit, IHistory, IList, IPlus, ISparkle, IWrench } from './Icons';
import { useNurLesen } from './Lesen';
import { useProjektverlauf } from './Projekttagebuch';

const ZEICHEN: Record<Fach, ReactNode> = { versionen: <IGit aria-hidden />, dateien: <IFile aria-hidden />, notizen: <IList aria-hidden />, gelernt: <ISparkle aria-hidden />, werkzeuge: <IWrench aria-hidden />, historie: <IHistory aria-hidden /> };
const REITER: Record<Fach, DetailTab> = { versionen: 'versionen', dateien: 'dateien', notizen: 'notizen', gelernt: 'notizen', werkzeuge: 'werkzeuge', historie: 'historie' };
const NEU: Partial<Record<Fach, string>> = { notizen: 'Notiz', versionen: 'Version', dateien: 'Datei', werkzeuge: 'Werkzeug' };
const REIHE: Fach[] = ['notizen', 'versionen', 'dateien', 'werkzeuge'];

/** What lies in the folder of the project: one line per kind of thing, with its content (src/lib/projektmappe.ts). A line opens it. */
export function Mappenzeilen({ p }: { p: Project }) {
  const devices = useStore((s) => s.devices), openSheet = useStore((s) => s.openSheet);
  const verlauf = useProjektverlauf(p).filter((h) => h.type !== 'aufgabe' && h.type !== 'bild' && h.at);   // (the diary's line names what happened; tasks and pictures have their own fields)
  const quelle = modellquelle(p);
  return (
    <div className="mappe">
      {quelle ? <a className="mappe__zeile mappe__zeile--weg" href={quelle.url} target="_blank" rel="noreferrer noopener" title="Seite des Modells in einem neuen Fenster"><ICube aria-hidden /><span className="mappe__was">Modell</span><span className="mappe__text">{quelle.name} ↗</span>{quelle.lizenz ? <span className="mappe__neben ellipsis">{quelle.lizenz}</span> : null}</a> : null}
      {projektmappe(p, devices, verlauf, (iso) => kurzTag(iso)).zeilen.map((z) => (
        <button key={z.fach} type="button" className="mappe__zeile" data-fach={z.fach} onClick={() => openSheet({ kind: 'projektDetail', projectId: p.id, tab: REITER[z.fach] })}>
          {ZEICHEN[z.fach]}<span className="mappe__was">{z.label}</span>
          <span className={`mappe__text${z.lang ? ' mappe__text--lang' : ''}`}>{z.text}</span>
          {z.neben ? <span className={`mappe__neben${z.warn ? ' mappe__neben--warn' : ''}`}>{z.neben}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Everything that is still empty, as one quiet row: "+ Bild  + Notiz  + Version". `bild`: the tile that takes a picture, handed in
 *  by the shell (a file chooser on the desktop, the camera on the phone). Nobody who only reads sees it; an archived project takes
 *  pictures and notes, no more. */
export function Leerreihe({ p, bild }: { p: Project; bild?: ReactNode }) {
  const devices = useStore((s) => s.devices), openSheet = useStore((s) => s.openSheet), nurLesen = useNurLesen();
  const leer = projektmappe(p, devices, [], fmtDate).leer, bedarf = !p.archivedAt && p.requiredSpools.length === 0;
  const fehlt = REIHE.filter((f) => leer.includes(f) && (!p.archivedAt || f === 'notizen'));
  if (nurLesen || (!bild && !fehlt.length && !bedarf)) return null;
  const auf = (f: Fach) => (f === 'versionen' ? openSheet({ kind: 'version', projectId: p.id }) : openSheet({ kind: 'projektDetail', projectId: p.id, tab: REITER[f] }));
  return (
    <div className="leerreihe" role="group" aria-label="Zum Projekt legen">
      {bild}
      {fehlt.map((f) => <button key={f} type="button" className="btn btn--sm btn--ghost" onClick={() => auf(f)}><IPlus aria-hidden />{NEU[f]}</button>)}
      {bedarf ? <button type="button" className="btn btn--sm btn--ghost" title="Welche Rolle und wie viel davon" onClick={() => openSheet({ kind: 'projektForm', projectId: p.id })}><IPlus aria-hidden />Material</button> : null}
    </div>
  );
}
