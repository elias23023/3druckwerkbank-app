import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useStore, activeProjects, archivedProjects, liveProjects } from '../store';
import type { Project } from '../types';
import { mehr } from '../lib/format';
import { archiveReports } from '../lib/jahrbuch';
import { archivHeu, archivStoff, findet } from '../lib/projektreihe';
import { alsReihe, naechstes } from '../lib/werkschau';
import { navigate } from '../router';
import { IArrowR, ICopy, IStar } from '../ui/Icons';
import { tipp } from '../ui/tipp';
import { Blass, Werkbild, Werktext } from '../ui/Werkschau';

/** From this many pieces on the page has a search. */
const SUCHE_AB = 6;
const jahrVon = (p: Project) => { const j = new Date(p.archivedAt ?? '').getFullYear(); return Number.isFinite(j) ? j : undefined; };

/**
 * The shelf of the phone (Runde 3d): the finished pieces with their picture and what was learned with them, the newest on top,
 * a line with the year where a year begins. Rows inside the card of the page (MMehr in Mobile.tsx).
 */
export function MArchiv() {
  const { projects, reports, prints, spools, devices } = useStore(useShallow((s) => ({ projects: s.projects, reports: s.reports, prints: s.prints, spools: s.spools, devices: s.devices })));
  const openSheet = useStore((s) => s.openSheet);
  const [q, setQ] = useState(''); const [fav, setFav] = useState(false);
  const all = useMemo(() => alsReihe(archivedProjects(projects)).reverse(), [projects]);
  const berichte = useMemo(() => archiveReports({ projects: all, reports }), [all, reports]);
  const bald = useMemo(() => (all.length < 3 ? naechstes(activeProjects(projects).filter((p) => !p.isTemplate)) : undefined), [projects, all]);
  const vorlagen = useMemo(() => liveProjects(projects).filter((p) => p.isTemplate).length, [projects]);
  // the search reads material and printer too, as on the desktop: here it is the only way to them (no selects)
  const von = useMemo(() => archivStoff(all, prints, spools, devices), [all, prints, spools, devices]);
  const sicht = all.filter((p) => (!fav || p.favorite) && (!q.trim() || findet(archivHeu(p, berichte.get(p.id), von.get(p.id)?.mat ?? [], von.get(p.id)?.dev ?? []), q)));
  const auf = (p: Project) => { const r = berichte.get(p.id); if (r) openSheet({ kind: 'bericht', reportId: r.id }); else navigate({ world: 'projekte', projectId: p.id }); };
  const jahre = new Set(all.map(jahrVon)).size > 1;
  return (
    <div className="m-regal">
      {all.length >= SUCHE_AB ? <div className="m-regal__suche">
        <input className="input" type="search" placeholder="Name, Material, Erfahrung …" aria-label="Im Archiv suchen" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="pills pills--frei"><button type="button" aria-pressed={fav} className={`pill${fav ? ' pill--on' : ''}`} onClick={() => setFav(!fav)}><IStar width={14} height={14} fill={fav ? 'currentColor' : 'none'} /> Favoriten</button></div>
      </div> : null}
      {all.length === 0 ? <Blass /> : null}
      {all.length > 0 && !sicht.length ? <p className="muted">Nichts gefunden. <button type="button" className="link" onClick={() => { setQ(''); setFav(false); }}>Alle zeigen</button></p> : null}
      {sicht.map((p, i) => {
        const j = jahrVon(p), neu = jahre && j !== undefined && (i === 0 || jahrVon(sicht[i - 1]) !== j);
        return <div key={p.id} className="m-regal__fach">
          {neu ? <h4 className="m-regal__jahr">{j}</h4> : null}
          <div className="werk m-werk m-row--click" {...tipp(() => auf(p))} aria-label={`${p.name}${p.favorite ? ', Favorit' : ''}`}><Werkbild p={p} breit /><Werktext p={p} report={berichte.get(p.id)} />{p.favorite ? <IStar className="m-werk__stern" width={15} height={15} fill="currentColor" aria-hidden /> : null}</div>
        </div>;
      })}
      {bald ? <div className="werk m-werk werk--bald m-row--click" {...tipp(() => navigate({ world: 'projekte', projectId: bald.id }))}>
        <Werkbild p={bald} breit />
        <span className="werk__text"><b className="werk__name">{bald.name}</b><span className="werk__wann">Bald hier · {bald.stage}, {bald.progress}{'\u00a0'}%</span><span className="werk__weit" aria-hidden="true"><i style={{ width: `${Math.max(3, Math.min(100, bald.progress))}%` }} /></span></span>
      </div> : null}
      {vorlagen ? <button type="button" className="btn" onClick={() => openSheet({ kind: 'inseln', archiv: true, vorlagen: true })}><ICopy width={15} height={15} /> {mehr(vorlagen, 'Vorlage', 'Vorlagen')} <IArrowR width={14} height={14} /></button> : null}
    </div>
  );
}
