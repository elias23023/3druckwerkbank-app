import { useEffect, useState } from 'react';
import { laeufe } from '../lib/tagwerk';
import { archivHeu, falte, filterAn, filterZeigen, findet, geplant, andereWerkstatt, passt, projektZustand, STATUS_WORT, type StatusF } from '../lib/projektreihe';
import { useProjektFilter } from '../lib/projektfilter';
import { dringendZuerst } from '../lib/handy';
import { useWerkstattNr } from '../ui/Bereich';
import { tipp } from '../ui/tipp';
import { useBambu } from '../lib/bambu';
import { useStore, activeProjects, archivedProjects, STAGE_COLOR, isProjectBlocked } from '../store';
import { navigate } from '../router';
import { useNow } from '../lib/time';
import { Progress } from '../ui/Glass';
import type { Project } from '../types';
import { IFlag, IArchive, IChevR, IPlus } from '../ui/Icons';
import { Card } from './Karte';
import { InselMini } from './Inselbilder';
import { materialVon } from '../lib/druckteile.ts';

let zuletzt = '';   // the words of the search stay while a project is opened and left again
export function MProjekte() {
  const projects = useStore((st) => st.projects); const spools = useStore((st) => st.spools); const prints = useStore((st) => st.prints); const devices = useStore((st) => st.devices); const openSheet = useStore((st) => st.openSheet);
  const now = useNow(10_000).getTime(), lauf = laeufe({ prints, devices }, now, useBambu().devices);   // (what the printer reports counts before the estimate)
  const blocked = (p: Project) => isProjectBlocked(p, { spools, prints, devices }, now);   // the one rule of the store, as on the desktop
  // the filter is the one of the desktop's world (src/lib/projektfilter.ts), without its kind and area: the phone has no room to show those
  const { filter, werkstatt: gewaehltIn } = useProjektFilter(), werkstatt = useWerkstattNr(), [q, setQ] = useState(zuletzt);
  useEffect(() => { zuletzt = q; }, [q]);
  useEffect(() => { const f = useProjektFilter.getState(); if (filterAn(f.filter) && andereWerkstatt(gewaehltIn, werkstatt)) { f.reset(); setQ(''); } }, [gewaehltIn, werkstatt]);
  const all = activeProjects(projects), arch = archivedProjects(projects).length, f = { status: filter.status }, suchen = filterZeigen(all.length, f) || !!q;
  const zustand = new Map(all.map((p) => [p.id, projektZustand(p, prints, blocked(p), now, lauf)]));   // the same answer as the signs of the desktop
  const n: Record<StatusF, number> = { alle: all.length, aktiv: all.filter((p) => !geplant(p)).length, geplant: all.filter(geplant).length, blockiert: all.filter(blocked).length, fav: all.filter((p) => p.favorite).length };
  const heu = (p: Project) => `${archivHeu(p, undefined, prints.filter((x) => x.projectId === p.id).flatMap((x) => materialVon(x, spools)), [])} ${falte(p.stage)}`;
  const list = dringendZuerst(all.filter((p) => !suchen || (passt(p, f, blocked) && (!q.trim() || findet(heu(p), q)))), (p) => zustand.get(p.id)?.art ?? 'station');
  return (
    <Card title="Projekte" icon={<IFlag />} count={all.length || undefined} onAdd={all.length ? () => openSheet({ kind: 'projektForm' }) : undefined} addLabel="Neues Projekt">
      {all.length === 0 ? <span className="muted small">{arch ? `Kein laufendes Projekt. ${arch === 1 ? '1 Projekt liegt' : `${arch} Projekte liegen`} im Archiv.` : 'Noch kein Projekt. Leg dein erstes Projekt an: eine Idee und ein Name reichen für den Anfang.'}</span> : null}
      {suchen ? <>
        <input className="input m-rollensuche" type="search" enterKeyHint="search" placeholder="Name, Art, Material …" aria-label="Projekte durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="pills m-projektwahl">{(['alle', 'aktiv', 'geplant', 'blockiert', 'fav'] as StatusF[]).filter((k) => n[k] || k === filter.status || k === 'alle').map((k) => <button key={k} className={`pill${filter.status === k ? ' pill--on' : ''}`} aria-pressed={filter.status === k} onClick={() => useProjektFilter.getState().set({ status: k }, werkstatt)}>{STATUS_WORT[k]} {n[k]}</button>)}</div>
      </> : null}
      {list.map(p => {
        const zu = zustand.get(p.id) as NonNullable<ReturnType<typeof zustand.get>>, stopped = zu.art === 'blockiert';
        return (
          <div key={p.id} className="m-row m-row--click project-preview" {...tipp(() => navigate({ world: 'projekte', projectId: p.id }))}>
            <InselMini p={p} />
            <div className="project-preview__body">
              <div className="row">
                <b className="small">{p.name}</b>
                {p.favorite && <span className="project-star" role="img" aria-label="Favorit">★</span>}
              </div>
              <Progress value={p.progress} />
              <span className={stopped ? 'xs project-blocked' : 'xs muted'}>
                <i className="dot" style={{ background: stopped ? '#ff6b6b' : zu.art === 'druckt' ? '#4ccf7a' : zu.art === 'ergebnis' ? '#ffb547' : STAGE_COLOR[p.stage] }} />
                {zu.art === 'druckt' ? zu.schild : `${zu.wort} · ${p.progress} %`}
              </span>
            </div>
            <IChevR className="muted" />
          </div>
        );
      })}
      {all.length && !list.length ? <span className="muted small" role="status">{q.trim() ? `Nichts gefunden zu „${q.trim()}“.` : 'Hier ist gerade kein Projekt.'} <button className="link" onClick={() => { setQ(''); useProjektFilter.getState().reset(); }}>Alle zeigen</button></span> : null}
      {all.length === 0 ? <button className="btn btn--primary" onClick={() => openSheet({ kind: 'projektForm' })}><IPlus width={14} height={14} /> Neues Projekt</button> : null}
      {all.length === 0 && arch ? <button className="btn" onClick={() => navigate({ world: 'archiv' })}><IArchive width={14} height={14} /> Zum Archiv</button> : null}
    </Card>
  );
}
