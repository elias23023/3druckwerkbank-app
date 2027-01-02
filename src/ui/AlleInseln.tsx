import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { Project } from '../types';
import { useStore, activeProjects, archivedProjects, isProjectBlocked, liveProjects, STAGE_COLOR } from '../store';
import { Sheet } from './Sheet';
import { Seg } from './Glass';
import { ICopy, IImage, IStar } from './Icons';
import { islandSrc } from '../scene/Island';
import { navigate } from '../router';
import { fmtDate, mehr } from '../lib/format';
import { useNow } from '../lib/time';
import { archiveReports } from '../lib/jahrbuch';
import { archivHeu, archivStoff, falte, findet, passt, projektZustand, sortiere, type Ordnung, type Zustand } from '../lib/projektreihe';
import { useProjektFilter } from '../lib/projektfilter';
import { useBambu } from '../lib/bambu';
import { laeufe } from '../lib/tagwerk';

const REIHE: { v: Ordnung; l: string }[] = [{ v: 'reihe', l: 'Reihe' }, { v: 'neu', l: 'Zuletzt geändert' }, { v: 'name', l: 'Name' }, { v: 'station', l: 'Station' }];
const ARCHIV: { v: Ordnung; l: string }[] = [{ v: 'reihe', l: 'Zuletzt abgeschlossen' }, { v: 'name', l: 'Name' }];
const PUNKT: Record<Zustand['art'], string | undefined> = { ergebnis: 'var(--wx-sonne, #ffb547)', druckt: 'var(--sym-ok, #4ccf7a)', blockiert: 'var(--sym-fehlt, #ff6b6b)', station: undefined };
/** Up to eight islands get large tiles (four in a row); the class follows how many there ARE, not how many a search leaves: nothing grows while typing. */
const raum = (n: number) => `inseln${n <= 8 ? ' inseln--wenige' : ''}`;
const bild = (p: Project, wenige: boolean) => (p.island.kind === 'eigenes' && p.island.photoDataUrl ? p.island.photoDataUrl : islandSrc(p.island.libraryId, wenige ? 640 : 256));

/**
 * Every project island at one glance (Runde 3). In the Projekte world: all running projects as small islands with station,
 * progress and what runs; type to narrow, choose an order, a click turns the row to that island. In the Archiv
 * (`archiv`): the whole archive, many names per screen instead of three; a click opens the report.
 * `sofort`: the one field is a search, there is nothing to discard.
 */
export function AlleInselnSheet({ archiv }: { archiv?: boolean }) {
  const close = useStore((s) => s.closeSheet); const openSheet = useStore((s) => s.openSheet);
  const { projects, prints, spools, devices, reports } = useStore(useShallow((s) => ({ projects: s.projects, prints: s.prints, spools: s.spools, devices: s.devices, reports: s.reports })));
  const now = useNow('minute').getTime(), lauf = laeufe({ prints, devices }, now, useBambu().devices);   // (what the printers report counts before the estimate, as on the signs behind the sheet)
  const [q, setQ] = useState(''); const [wie, setWie] = useState<Ordnung>('reihe');
  const grid = useRef<HTMLDivElement>(null);
  const all = useMemo(() => (archiv ? archivedProjects(projects).sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? '')) : activeProjects(projects)), [projects, archiv]);
  const byProject = useMemo(() => archiveReports({ projects: all, reports }), [all, reports]);
  // materials and printers of a project, from its prints: the one reckoning of the archive and its phone page (archivStoff)
  const von = useMemo(() => archivStoff(all, prints, spools, devices), [all, prints, spools, devices]);
  const heu = useMemo(() => new Map(all.map((p) => [p.id, archivHeu(p, byProject.get(p.id), von.get(p.id)?.mat ?? [], von.get(p.id)?.dev ?? []) + ' ' + falte(p.stage)])), [all, byProject, von]);   // (the station folded like the rest: "Qualität" was the one station nobody could type)
  const list = useMemo(() => sortiere(all.filter((p) => !q.trim() || findet(heu.get(p.id) ?? '', q)), wie), [all, heu, q, wie]);

  const pick = (p: Project) => {
    if (archiv) { const r = byProject.get(p.id); if (r) openSheet({ kind: 'bericht', reportId: r.id }); else { close(); navigate({ world: 'projekte', projectId: p.id }); } return; }
    // the row turns to the island; a filter that would hide it is lifted (the owner asked for THIS project)
    const f = useProjektFilter.getState();
    if (!passt(p, f.filter, (x) => isProjectBlocked(x, { spools, prints, devices }, now))) f.reset();
    f.zeige(p.id); close();
  };
  // arrow keys walk the tiles (row by row); from the search field ↓ steps into the grid, Enter takes the first hit
  const walk = (e: KeyboardEvent<HTMLDivElement>) => {
    const tiles = Array.from(grid.current?.querySelectorAll<HTMLButtonElement>('.inseln__kachel') ?? []); const i = tiles.indexOf(e.target as HTMLButtonElement); if (i < 0 || !tiles.length) return;
    const top = tiles[0].offsetTop; const cols = Math.max(1, tiles.findIndex((t) => t.offsetTop !== top) < 0 ? tiles.length : tiles.findIndex((t) => t.offsetTop !== top));
    const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'ArrowDown' ? i + cols : e.key === 'ArrowUp' ? i - cols : e.key === 'Home' ? 0 : e.key === 'End' ? tiles.length - 1 : -2;
    if (to === -2) return; e.preventDefault();
    if (to < 0 && e.key === 'ArrowUp') { grid.current?.closest('.inseln')?.querySelector<HTMLInputElement>('input')?.focus(); return; }
    tiles[Math.min(tiles.length - 1, Math.max(0, to))]?.focus();
  };
  const fromSearch = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); grid.current?.querySelector<HTMLButtonElement>('.inseln__kachel')?.focus(); }
    if (e.key === 'Enter' && list[0]) { e.preventDefault(); pick(list[0]); }
  };

  return (
    <Sheet title={archiv ? 'Ganzes Archiv' : 'Alle Inseln'} icon={<IImage />} onClose={close} sofort>
      <div className={raum(all.length)}>
        <div className="inseln__kopf">
          <input className="input inseln__suche" autoFocus placeholder={archiv ? 'Name, Material, Erfahrung, Jahr …' : 'Name, Art, Bereich, Station …'} aria-label={archiv ? 'Im Archiv suchen' : 'In den Projekten suchen'} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={fromSearch} />
          <Seg value={wie} onChange={setWie} options={archiv ? ARCHIV : REIHE} />
          <span className="inseln__zahl muted small" aria-live="polite">{q.trim() ? `${list.length} von ${all.length}` : mehr(all.length, archiv ? 'Projekt im Archiv' : 'Projekt', archiv ? 'Projekte im Archiv' : 'Projekte')}</span>
        </div>
        {all.length === 0 ? <p className="muted small">{archiv ? 'Noch nichts abgeschlossen. Fertige Projekte landen mit Bericht hier.' : 'Noch kein Projekt. Jedes Projekt bekommt hier seine Insel.'}</p>
          : list.length === 0 ? <p className="muted small">Nichts gefunden. <button className="link" onClick={() => setQ('')}>Suche leeren</button></p>
          : <div className="inseln__raster" ref={grid} onKeyDown={walk}>
            {list.map((p) => {
              const zu = archiv ? undefined : projektZustand(p, prints, isProjectBlocked(p, { spools, prints, devices }, now), now, lauf); const r = byProject.get(p.id);
              return (
                <button key={p.id} type="button" className={`inseln__kachel${zu && zu.art !== 'station' ? ` inseln__kachel--${zu.art}` : ''}`} onClick={() => pick(p)} title={p.name}>
                  <img src={bild(p, all.length <= 8)} alt="" loading="lazy" />
                  <b>{p.favorite ? <IStar width={11} height={11} fill="currentColor" aria-label="Favorit" /> : null}{p.name}</b>
                  {zu ? <span className="inseln__stand"><i style={{ background: PUNKT[zu.art] ?? STAGE_COLOR[p.stage] ?? '#8a8f96' }} />{zu.schild}</span>
                    : <span className="inseln__stand">{fmtDate(p.archivedAt)}</span>}
                  {zu ? <span className="inseln__weit" role="img" aria-label={`${p.progress} % fertig`}><i style={{ width: `${Math.max(0, Math.min(100, p.progress))}%` }} /></span>
                    : r?.result ? <span className="inseln__satz">{r.result}</span> : null}
                </button>
              );
            })}
          </div>}
      </div>
    </Sheet>
  );
}

/** The templates of the workshop: a click begins a new project from one, with its milestones, tasks and material. */
export function VorlagenSheet() {
  const close = useStore((s) => s.closeSheet); const projects = useStore((s) => s.projects); const projectFromTemplate = useStore((s) => s.projectFromTemplate);
  const list = useMemo(() => liveProjects(projects).filter((p) => p.isTemplate), [projects]);
  const begin = (p: Project) => { const nid = projectFromTemplate(p.id); if (nid) navigate({ world: 'projekte', projectId: nid }); };   // (a reader: the store stops it and says why, the sheet stays)
  return (
    <Sheet title="Vorlagen" icon={<ICopy />} onClose={close} sofort>
      <div className={raum(list.length)}>
        <p className="muted small" style={{ margin: 0 }}>{list.length ? 'Ein Klick beginnt ein neues Projekt daraus, mit Meilensteinen, Aufgaben und Material.' : 'Noch keine Vorlage. So entsteht eine: Projekt öffnen, dann im Menü „Mehr“ auf „Als Vorlage“ tippen.'}</p>
        {list.length ? null : <button type="button" className="btn btn--sm" style={{ justifySelf: 'start', alignSelf: 'flex-start' }} onClick={() => { close(); navigate({ world: 'projekte' }); }}>Zu den Projekten</button>}
        <div className="inseln__raster">
          {list.map((p) => <button key={p.id} type="button" className="inseln__kachel" onClick={() => begin(p)} title={p.name}>
            <img src={bild(p, list.length <= 8)} alt="" loading="lazy" /><b>{p.name}</b>
            <span className="inseln__stand">{mehr(p.milestones.length, 'Meilenstein', 'Meilensteine')}</span>
          </button>)}
        </div>
      </div>
    </Sheet>
  );
}
