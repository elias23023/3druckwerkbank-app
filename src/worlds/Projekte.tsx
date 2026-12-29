import { type CSSProperties, useEffect, useMemo, useState } from 'react';
import type { Project } from '../types';
import { useStore, availableGrams, archivedProjects, printProgress, printRemainingMin, STAGE_COLOR, isProjectBlocked } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { navigate } from '../router';
import { Panel, ProgressDial } from '../ui/Glass';
import { Glaskante, spiegelung } from '../ui/Glaskante';
import { Weltkopf, Spruchfeld } from '../ui/Felder';
import { ICube, IEdit, IChevL, IChevR, IPlus, IStar, IArrowR, ICopy, IPrinter, ISpool, IClock, IGit, ICheck, ISun, IBolt, IArchive } from '../ui/Icons';
import { islandSrc } from '../scene/Island';
import { useNow } from '../lib/time';
import { fmtDuration, fmtGrams } from '../lib/format';
import { bestPvWindow } from '../lib/weather';

type StatusF = 'alle' | 'aktiv' | 'geplant' | 'blockiert' | 'fav';
type Filter = { status: StatusF; typ?: string; bereich?: string };

export function Projekte({ index, setIndex, projects }: { index: number; setIndex: (i: number) => void; projects: Project[] }) {
  const now = useNow(1000);
  const { tasks, prints, spools, devices, settings, weather } = useStore(useShallow((s) => ({ tasks: s.tasks, prints: s.prints, spools: s.spools, devices: s.devices, settings: s.settings, weather: s.weather })));
  const toggleFavorite = useStore((s) => s.toggleFavorite); const openSheet = useStore((s) => s.openSheet); const duplicateProject = useStore((s) => s.duplicateProject);
  const archived = useStore((s) => archivedProjects(s.projects).length);   // (the list handed in holds the running projects only)
  const [filter, setFilter] = useState<Filter>({ status: 'alle' });
  const types = useMemo(() => [...new Set(projects.map((p) => p.type))], [projects]);
  const areas = useMemo(() => [...new Set(projects.flatMap((p) => p.areas))], [projects]);
  const isBlocked = (p: Project) => isProjectBlocked(p, { spools, prints, devices }, now.getTime());   // the one rule of the store: island, list, filter and pill agree
  const isPlanned = (p: Project) => p.stage === 'Idee' || p.stage === 'Planung';
  const matches = (p: Project) => (filter.status === 'alle' ? true : filter.status === 'fav' ? p.favorite : filter.status === 'blockiert' ? isBlocked(p) : filter.status === 'geplant' ? isPlanned(p) : !isPlanned(p)) && (!filter.typ || p.type === filter.typ) && (!filter.bereich || p.areas.includes(filter.bereich));
  const p = projects[index];
  const total = projects.length;
  const go = (dir: -1 | 1) => { if (!total) return; let i = index; for (let k = 0; k < total; k++) { i = (i + dir + total) % total; if (matches(projects[i])) break; } setIndex(i); };
  useEffect(() => {
    const on = (e: KeyboardEvent) => { const t = e.target as HTMLElement; const ui = useStore.getState().ui; if (ui.sheet || ui.commandOpen) return; if (t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || (e.key === 'Enter' && t.closest?.('button, a, [role="button"]')))) return; if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); if (e.key === 'Enter' && p) navigate({ world: 'projekte', projectId: p.id }); };
    window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on);
  });
  useEffect(() => { if (p && !matches(p)) go(1); }, [filter]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = { alle: projects.length, aktiv: projects.filter((x) => !isPlanned(x)).length, geplant: projects.filter(isPlanned).length, blockiert: projects.filter(isBlocked).length, fav: projects.filter((x) => x.favorite).length };
  const job = p ? prints.find((pr) => pr.projectId === p.id && (pr.status === 'läuft' || pr.status === 'wartend')) : undefined;
  const nextTask = p ? tasks.find((t) => t.projectId === p.id && !t.done && !t.skipped) : undefined;
  const curVersion = p?.versions.find((v) => v.status === 'aktuell') ?? p?.versions.find((v) => v.status === 'beste') ?? p?.versions[0];
  const needSpool = p?.requiredSpools[0] ? spools.find((s) => s.id === p.requiredSpools[0].spoolId) : undefined;
  const shortage = p ? p.requiredSpools.map((r) => { const sp = spools.find((x) => x.id === r.spoolId); return sp && availableGrams(sp) < r.grams ? { sp, missing: r.grams - availableGrams(sp) } : null; }).find(Boolean) : null;
  const pv = weather?.data.hourly.length ? bestPvWindow(weather.data.hourly, settings.pvKwp, Math.max(2, Math.ceil((job?.estimatedMinutes ?? 120) / 60)), now) : null;
  const similar = p ? projects.filter((x) => x.id !== p.id && (x.type === p.type || x.areas.some((a) => p.areas.includes(a)))).slice(0, 3) : [];
  const printing = p && prints.some(pr => pr.projectId === p.id && pr.status === 'läuft');
  const blocked = p && isBlocked(p);
  const pillOn = (s: StatusF) => filter.status === s ? ' pill--on' : '';

  return (
    <>
      <Weltkopf title="Projekte" sub="Deine Ideen. Schritt für Schritt.">
        {total > 0 ? <div className="pills" style={{ marginTop: 4 }}>
          {([['alle', 'Alle'], ['aktiv', 'Aktiv'], ['geplant', 'Geplant'], ['blockiert', 'Blockiert'], ['fav', 'Favoriten']] as [StatusF, string][]).map(([k, l]) => <button key={k} aria-pressed={!!pillOn(k)} className={`pill${pillOn(k)}`} style={{ padding: '6px 12px', fontSize: 13 }} onClick={() => setFilter({ ...filter, status: k })}>{k === 'fav' ? <IStar width={12} height={12} fill={pillOn(k) ? 'currentColor' : 'none'} /> : null}{l} <span className="pill xs" style={{ padding: '0 6px', background: 'rgba(255,255,255,.14)' }}>{counts[k]}</span></button>)}
        </div> : null}
        {types.length + areas.length > 1 ? <div className="pills">
          {types.length > 1 ? <select className={`glass select filter-select${filter.typ ? ' on' : ''}`} title={filter.typ} value={filter.typ ?? ''} aria-label="Nach Projektart filtern" onChange={(e) => setFilter({ ...filter, typ: e.target.value || undefined })}><option value="">Alle Arten</option>{types.map((t) => <option key={t} value={t}>{t}</option>)}</select> : null}
          {areas.length > 1 ? <select className={`glass select filter-select${filter.bereich ? ' on' : ''}`} title={filter.bereich} value={filter.bereich ?? ''} aria-label="Nach Bereich filtern" onChange={(e) => setFilter({ ...filter, bereich: e.target.value || undefined })}><option value="">Alle Bereiche</option>{areas.map((a) => <option key={a} value={a}>{a}</option>)}</select> : null}
        </div> : null}
        {total > 0 ? (projects.some(matches) ? <p className="xs muted">{projects.filter(matches).length} von {total}{total > 1 ? ' · ← → blättern · Enter öffnen' : ' · Enter öffnen'}</p> : <p className="xs">Kein Projekt passt zu diesem Filter. <button className="link" onClick={() => setFilter({ status: 'alle' })}>Filter zurücksetzen</button></p>) : null}
      </Weltkopf>
      {total > 1 ? <><button className="glass carousel-nav desktop-only" style={{ left: '29%' }} onClick={() => go(-1)} aria-label="Vorheriges Projekt"><IChevL /></button>
      <button className="glass carousel-nav desktop-only" style={{ right: '29%' }} onClick={() => go(1)} aria-label="Nächstes Projekt"><IChevR /></button></> : null}
      <div className="mobile-only carousel-mobile"><button className="btn" onClick={() => go(-1)}><IChevL /> Zurück</button><button className="btn" onClick={() => go(1)}>Weiter <IChevR /></button></div>

      {p ? (
        <>
          <div className="project-hero">
            <div className="project-hero__schild feld-etikett" onPointerMove={spiegelung}>
              <Glaskante />
              <div key={p.id} className="project-hero__details">
                <div className="status-row">
                  <div className="project-hero__copy">
                    <div className="project-hero__stage">
                      <span className={`pill ${printing ? 'pill--ok' : blocked ? 'pill--bad' : 'pill--acc'}`}
                        style={{ '--etikett-punkt': printing ? '#4ccf7a' : blocked ? '#ff8b82' : STAGE_COLOR[p.stage] } as CSSProperties}>
                        {printing ? 'Wird gedruckt' : blocked ? 'Blockiert' : p.stage}
                      </span>
                    </div>
                    <h2 className={p.name.length > 44 ? 'project-hero__long' : undefined}>{p.name}</h2>
                    {p.description && <p className="desc">{p.description}</p>}
                  </div>
                  <ProgressDial value={p.progress} />
                </div>
                <div className="chips">
                  {job && <span className="chip"><IPrinter />{devices.find(d => d.id === job.printerId)?.name}</span>}
                  {needSpool && <span className="chip"><ISpool />{needSpool.material}</span>}
                  {job && <span className="chip"><IClock />{job.status === 'läuft' ? `noch ${fmtDuration(printRemainingMin(job, now.getTime()))}` : fmtDuration(job.estimatedMinutes)}</span>}
                  {curVersion && <span className="chip"><IGit />{curVersion.label}</span>}
                  <span className="chip"><ICube />{p.type}</span>
                </div>
              </div>
            </div>
            <div className="project-hero__actions">
              <button className="btn btn--primary" onClick={() => navigate({ world: 'projekte', projectId: p.id })}>
                Projekt öffnen <IArrowR />
              </button>
              <div className="project-hero__tools" role="group" aria-label="Projektaktionen">
                <button className="btn btn--sm" onClick={() => openSheet({ kind: 'projektForm', projectId: p.id })}>
                  <IEdit /> Bearbeiten
                </button>
                <button className="btn btn--sm btn--icon" title="Duplizieren" aria-label="Projekt duplizieren"
                  onClick={() => { duplicateProject(p.id); setIndex(0); }}><ICopy /></button>
                <button className="btn btn--sm btn--icon" title="Favorit" aria-label={p.favorite ? 'Favorit entfernen' : 'Als Favorit merken'}
                  aria-pressed={p.favorite} onClick={() => toggleFavorite(p.id)}>
                  <IStar fill={p.favorite ? 'currentColor' : 'none'} />
                </button>
                <button className="btn btn--sm" onClick={() => openSheet({ kind: 'projektForm' })}><IPlus /> Neu</button>
              </div>
            </div>
          </div>

          <Panel title="Aktuelles im Projekt" icon={<IBolt />} className="side-panel-l" delay={120}>
            {job ? <div className="row small"><span className="thumb" style={{ width: 32, height: 32, background: 'rgba(76,207,122,.2)', color: 'var(--sym-ok, #4ccf7a)' }}><IPrinter width={16} height={16} /></span><div className="col" style={{ gap: 0 }}><b>{job.status === 'läuft' ? `Druck läuft auf ${devices.find((d) => d.id === job.printerId)?.name}` : `Druck geplant: ${job.name}`}</b><span className="xs muted">{job.status === 'läuft' ? `${Math.round(printProgress(job, now.getTime()) * 100)} % – noch ${fmtDuration(printRemainingMin(job, now.getTime()))}` : fmtDuration(job.estimatedMinutes)}</span></div></div> : null}
            {nextTask ? <div className="row small"><span className="thumb thumb--naechstes" style={{ width: 32, height: 32 }}><ICheck width={16} height={16} /></span><div className="col" style={{ gap: 0 }}><b>Nächstes: {nextTask.title}</b><span className="xs muted">{nextTask.kind}</span></div></div> : null}
            {needSpool ? <div className="row small"><span className="thumb" style={{ width: 32, height: 32, background: shortage ? 'rgba(255,107,107,.2)' : 'rgba(197,155,255,.2)', color: shortage ? 'var(--sym-fehlt, #ff6b6b)' : 'var(--sym-material, #c59bff)' }}><ISpool width={16} height={16} /></span><div className="col" style={{ gap: 0 }}><b>{shortage ? `Material fehlt: ${fmtGrams(shortage.missing)}` : 'Material ausreichend'}</b><span className="xs muted">{needSpool.label} – {fmtGrams(availableGrams(needSpool))} verfügbar</span></div></div> : null}
            {settings.pvKwp > 0 && weather?.data.hourly.length ? <div className="row small"><span className="thumb" style={{ width: 32, height: 32, background: 'rgba(255,215,122,.2)', color: 'var(--wx-sonne, #ffd77a)' }}><ISun width={16} height={16} /></span><div className="col" style={{ gap: 0 }}><b>{pv ? 'Wetter passt' : 'Kein Solarfenster'}</b><span className="xs muted">{pv ? `Ideales Druckfenster ab ${new Date(pv.start).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' })} Uhr` : 'Druck über Netzstrom möglich'}</span></div></div> : null}
            {!job && !nextTask && !needSpool && !(settings.pvKwp > 0 && weather?.data.hourly.length) ? <p className="muted small">Noch nichts geplant: kein Druck, keine offene Aufgabe, kein Materialbedarf.</p> : null}
          </Panel>

          <Panel title="Ähnliche Projekte" icon={<IStar />} className="side-panel-r" delay={160}>
            {similar.length === 0 ? <p className="muted small">Keine ähnlichen Projekte.</p> : similar.map((x) => <div key={x.id} className="sim-item" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); setIndex(projects.findIndex((y) => y.id === x.id)); } }} onClick={() => setIndex(projects.findIndex((y) => y.id === x.id))}><img src={islandSrc(x.island.libraryId, 256)} alt="" /><div className="col grow" style={{ gap: 0 }}><b className="small ellipsis">{x.name}</b><span className="xs muted">{x.areas[0] ?? x.type} · {x.stage}</span></div><IChevR width={14} height={14} className="muted" /></div>)}
          </Panel>
        </>
      ) : (
        <Panel className="project-card" strong>{archived ? <><h2>Kein laufendes Projekt</h2><p className="small">{archived === 1 ? '1 Projekt liegt' : `${archived} Projekte liegen`} im Archiv.</p></> : <><h2>Dein erstes Projekt</h2><p className="small">Jedes Projekt bekommt eine eigene Insel: mit Meilensteinen, Versionen, Drucken, Material und Notizen. Eine Idee und ein Name reichen für den Anfang.</p></>}<div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button className="btn btn--primary" onClick={() => openSheet({ kind: 'projektForm' })}><IPlus width={14} height={14} /> Neues Projekt</button>{archived ? <button className="btn" onClick={() => navigate({ world: 'archiv' })}><IArchive width={14} height={14} /> Zum Archiv</button> : null}{devices.every((d) => d.kind !== 'drucker') ? <button className="btn" onClick={() => openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}><IPrinter width={14} height={14} /> Drucker anlegen</button> : null}</div></Panel>
      )}
      <Spruchfeld />
    </>
  );
}
