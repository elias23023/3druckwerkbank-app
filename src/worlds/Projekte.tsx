import { type CSSProperties, useEffect, useMemo, useRef } from 'react';
import type { Project } from '../types';
import { projektBedarf } from '../lib/bedarf';
import { useStore, availableGrams, archivedProjects, printProgress, printRemainingMin, STAGE_COLOR, isProjectBlocked } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { navigate } from '../router';
import { Panel, ProgressDial } from '../ui/Glass';
import { Glaskante, spiegelung } from '../ui/Glaskante';
import { Weltkopf, Spruchfeld } from '../ui/Felder';
import { ICube, IEdit, IChevL, IChevR, IPlus, IStar, IArrowR, ICopy, IPrinter, ISpool, IClock, IGit, ICheck, ISun, IBolt, IArchive, IImage } from '../ui/Icons';
import { islandSrc } from '../scene/Island';
import { useNow } from '../lib/time';
import { fmtDuration, fmtGrams } from '../lib/format';
import { bestPvWindow } from '../lib/weather';
import { KEIN_FILTER, STATUS_WORT, andereWerkstatt, filterAn, filterZeigen, geplant, passt, platz, projektZustand, wahlZeigen, type ProjektFilter, type StatusF } from '../lib/projektreihe';
import { useProjektFilter } from '../lib/projektfilter';
import { useLive } from '../lib/live';

/** Up to this many islands every one has its own tick under the row; beyond, one track shows the place. */
const MARKEN_BIS = 12;

/** Where the middle island stands in the row: one tick per island (a click turns the row there) or, for a long row, a track. */
function Reihenmarken({ ids, at, onPick }: { ids: string[]; at: number; onPick: (id: string) => void }) {
  if (ids.length < 2) return null;
  if (ids.length > MARKEN_BIS) return <div className="reihe-marken reihe-marken--spur desktop-only" aria-hidden="true"><i style={{ left: `${(Math.max(0, at) / (ids.length - 1)) * 100}%` }} /></div>;
  return <div className="reihe-marken desktop-only" aria-hidden="true">{ids.map((id, i) => <button key={id} type="button" tabIndex={-1} className={i === at ? 'on' : ''} onClick={() => onPick(id)} />)}</div>;
}

export function Projekte({ index, setIndex, projects }: { index: number; setIndex: (i: number) => void; projects: Project[] }) {
  const now = useNow(10_000);   // (Runde 3, T9) percent and rest time of a print move every ten seconds (the full minute is one of the steps); it was every second
  const { tasks, prints, spools, devices, settings, weather } = useStore(useShallow((s) => ({ tasks: s.tasks, prints: s.prints, spools: s.spools, devices: s.devices, settings: s.settings, weather: s.weather })));
  const toggleFavorite = useStore((s) => s.toggleFavorite); const openSheet = useStore((s) => s.openSheet); const duplicateProject = useStore((s) => s.duplicateProject);
  const archived = useStore((s) => archivedProjects(s.projects).length);   // (the list handed in holds the running projects only)
  const filter = useProjektFilter((s) => s.filter);   // (kept outside: the islands and the overview sheet follow the same choice)
  const werkstatt = useLive().activeId;
  const setFilter = (f: ProjektFilter) => useProjektFilter.getState().set(f, werkstatt);
  // a filter chosen in one shared workshop does not narrow another one (the store is swapped without a reload)
  useEffect(() => { const f = useProjektFilter.getState(); if (filterAn(f.filter) && andereWerkstatt(f.werkstatt, werkstatt)) f.reset(); }, [werkstatt]);
  const types = useMemo(() => [...new Set(projects.map((p) => p.type))], [projects]);
  const areas = useMemo(() => [...new Set(projects.flatMap((p) => p.areas))], [projects]);
  const isBlocked = (p: Project) => isProjectBlocked(p, { spools, prints, devices }, now.getTime());   // the one rule of the store: island, list, filter and pill agree
  const isPlanned = geplant;
  const matches = (p: Project) => passt(p, filter, isBlocked);
  const row = projects.filter(matches);   // what floats in the sky: the islands follow the filter (src/App.tsx hands the same ids to the layout)
  const mid = projects[index];
  const p = mid && matches(mid) ? mid : undefined;   // a middle that the filter excludes is no middle: no name sign, no buttons for it
  const at = p ? row.indexOf(p) : -1;
  const total = projects.length;
  const go = (dir: -1 | 1) => { if (!total) return; let i = index; for (let k = 0; k < total; k++) { i = (i + dir + total) % total; if (matches(projects[i])) break; } setIndex(i); };
  // the owner names THIS project (a similar project can be one the filter hides): the filter that would hide it is lifted
  const turnTo = (id: string) => { const i = projects.findIndex((x) => x.id === id); if (i < 0) return; if (!matches(projects[i])) setFilter(KEIN_FILTER); setIndex(i); };
  const showAll = () => openSheet({ kind: 'inseln' });
  const zeiger = useRef(false);   // the focus was last set with the pointer, not with Tab
  useEffect(() => {
    const on = (e: KeyboardEvent) => { const t = e.target as HTMLElement; const ui = useStore.getState().ui; if (ui.sheet || ui.commandOpen || e.ctrlKey || e.metaKey || e.altKey) return;
      // (Runde 3) the row answers when the focus is on nothing, on an island or on the two arrows. A field keeps its keys, and so
      // does a pill or button the KEYBOARD walked to (Tab); one that was only clicked with the pointer does not hold the row.
      // (:focus-visible cannot tell: the browser sets it on the clicked button with the first key pressed)
      if (e.key === 'Tab') zeiger.current = false;
      const frei = !t || t === document.body || t === document.documentElement || !!t.closest?.('.island, .carousel-nav');
      if (!frei && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable || !zeiger.current)) return;
      if (e.key === 'Enter' && t?.closest?.('button, a, [role="button"]')) return;
      if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1);
      if (e.key === 'Home' && row[0]) { e.preventDefault(); turnTo(row[0].id); } if (e.key === 'End' && row.length) { e.preventDefault(); turnTo(row[row.length - 1].id); }
      if (e.key.toLowerCase() === 'a' && total >= 2) { e.preventDefault(); showAll(); }
      if (e.key === 'Enter' && p) navigate({ world: 'projekte', projectId: p.id });
    };
    const press = () => { zeiger.current = true; };
    window.addEventListener('keydown', on); window.addEventListener('pointerdown', press, true);
    return () => { window.removeEventListener('keydown', on); window.removeEventListener('pointerdown', press, true); };
  });
  // The middle does not pass the filter (the filter was just chosen, or the list changed under the row: a project was deleted,
  // archived, or arrived by sync): turn to the next island that passes. The filter is NEVER lifted here: who chooses a project
  // from outside lifts it there (turnTo, Duplizieren, the overview sheet, an opened and a new project in src/App.tsx).
  useEffect(() => { if (!mid || matches(mid)) return; if (row.length) go(1); }, [filter, mid?.id, row.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // Duplizieren puts the copy in the middle (it stands at the front of the list). „Rückgängig“ takes the copy away again:
  // the row returns to the project it was made from. The note is dropped as soon as the owner moves on from the copy.
  const quelle = useRef<{ kopie: string; von: string } | undefined>(undefined);
  const copy = (src: Project) => {
    const nid = duplicateProject(src.id); if (!nid) return;   // (a reader: the store stops it, the row stays)
    const c = useStore.getState().projects.find((x) => x.id === nid);
    if (c && !matches(c)) setFilter(KEIN_FILTER);   // the copy is an idea and no favourite: „Favoriten“, „Aktiv“ or „Blockiert“ would hide it
    quelle.current = { kopie: nid, von: src.id }; setIndex(0);
  };
  useEffect(() => {
    const q = quelle.current; if (!q) return;
    if (!projects.some((x) => x.id === q.kopie)) { quelle.current = undefined; turnTo(q.von); }
    else if (mid && mid.id !== q.kopie) quelle.current = undefined;
  }, [projects, mid?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = { alle: projects.length, aktiv: projects.filter((x) => !isPlanned(x)).length, geplant: projects.filter(isPlanned).length, blockiert: projects.filter(isBlocked).length, fav: projects.filter((x) => x.favorite).length };
  const job = p ? prints.find((pr) => pr.projectId === p.id && (pr.status === 'läuft' || pr.status === 'wartend')) : undefined;
  const nextTask = p ? tasks.find((t) => t.projectId === p.id && !t.done && !t.skipped) : undefined;
  const curVersion = p?.versions.find((v) => v.status === 'aktuell') ?? p?.versions.find((v) => v.status === 'beste') ?? p?.versions[0];
  const needSpool = p?.requiredSpools[0] ? spools.find((s) => s.id === p.requiredSpools[0].spoolId) : undefined;
  // (Runde 3, buchung) the one reckoning of the material need (src/lib/bedarf.ts); the line names the spool that is short, not the first need
  const knapp = p ? projektBedarf(p.id, projects, spools, prints).filter((b) => b.missing > 0) : [];
  const shortage = knapp.length ? { sp: knapp[0].sp, free: knapp[0].free, missing: knapp.reduce((a, b) => a + b.missing, 0), mehr: knapp.length - 1 } : null;
  const pv = weather?.data.hourly.length ? bestPvWindow(weather.data.hourly, settings.pvKwp, Math.max(2, Math.ceil((job?.estimatedMinutes ?? 120) / 60)), now) : null;
  const similar = p ? projects.filter((x) => x.id !== p.id && (x.type === p.type || x.areas.some((a) => p.areas.includes(a)))).slice(0, 3) : [];
  const zu = p ? projektZustand(p, prints, isBlocked(p), now.getTime()) : undefined;   // the same answer as the wooden sign of a neighbour
  const pillOn = (s: StatusF) => filter.status === s ? ' pill--on' : '';

  return (
    <>
      <Weltkopf title="Projekte" sub="Deine Ideen. Schritt für Schritt.">
        {/* (the controls stay while a filter is on, however few projects are left: there must be a way to take it away) */}
        {filterZeigen(total, filter) ? <div className="pills" style={{ marginTop: 4 }}>
          {(['alle', 'aktiv', 'geplant', 'blockiert', 'fav'] as StatusF[]).map((k) => <button key={k} aria-pressed={!!pillOn(k)} className={`pill${pillOn(k)}`} style={{ padding: '6px 12px', fontSize: 13 }} onClick={() => setFilter({ ...filter, status: k })}>{k === 'fav' ? <IStar width={12} height={12} fill={pillOn(k) ? 'currentColor' : 'none'} /> : null}{STATUS_WORT[k]} <span className="pill xs" style={{ padding: '0 6px', background: 'rgba(255,255,255,.14)' }}>{counts[k]}</span></button>)}
        </div> : null}
        {filterZeigen(total, filter) && (wahlZeigen(types.length, filter.typ) || wahlZeigen(areas.length, filter.bereich)) ? <div className="pills">
          {wahlZeigen(types.length, filter.typ) ? <select className={`glass select filter-select${filter.typ ? ' on' : ''}`} title={filter.typ} value={filter.typ ?? ''} aria-label="Nach Projektart filtern" onChange={(e) => setFilter({ ...filter, typ: e.target.value || undefined })}><option value="">Alle Arten</option>{types.map((t) => <option key={t} value={t}>{t}</option>)}{filter.typ && !types.includes(filter.typ) ? <option value={filter.typ}>{filter.typ}</option> : null}</select> : null}
          {wahlZeigen(areas.length, filter.bereich) ? <select className={`glass select filter-select${filter.bereich ? ' on' : ''}`} title={filter.bereich} value={filter.bereich ?? ''} aria-label="Nach Bereich filtern" onChange={(e) => setFilter({ ...filter, bereich: e.target.value || undefined })}><option value="">Alle Bereiche</option>{areas.map((a) => <option key={a} value={a}>{a}</option>)}{filter.bereich && !areas.includes(filter.bereich) ? <option value={filter.bereich}>{filter.bereich}</option> : null}</select> : null}
        </div> : null}
        {/* the place in the row ("3 von 20", with a filter "2 von 5 Favoriten") and the way to all islands at once */}
        {total > 0 && row.length > 0 ? <div className="reihe-ort">
          <p className="reihe-ort__platz" aria-live="polite" title={total > 1 ? '← → blättern · Pos1 und Ende springen · Enter öffnet' : 'Enter öffnet'}><b>{platz(at, row.length, total, filter)}</b>{total > 1 ? <span className="xs muted"> · ← → blättern</span> : null}</p>
          {total >= 2 ? <button type="button" className="btn btn--sm reihe-ort__alle" onClick={showAll} title="Alle Inseln auf einen Blick (Taste A)"><IImage width={13} height={13} /> Alle Inseln</button> : null}
        </div> : null}
      </Weltkopf>
      {row.length > 1 ? <><button className="glass carousel-nav desktop-only" style={{ left: '29%' }} onClick={() => go(-1)} aria-label="Vorheriges Projekt"><IChevL /></button>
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
                      <span className={`pill ${zu?.art === 'druckt' ? 'pill--ok' : zu?.art === 'ergebnis' ? 'pill--warn' : zu?.art === 'blockiert' ? 'pill--bad' : 'pill--acc'}`}
                        style={{ '--etikett-punkt': zu?.art === 'druckt' ? '#4ccf7a' : zu?.art === 'ergebnis' ? '#ffb547' : zu?.art === 'blockiert' ? '#ff8b82' : STAGE_COLOR[p.stage] } as CSSProperties}>
                        {zu?.wort ?? p.stage}{zu?.art === 'druckt' && zu.restMin !== undefined ? ` · noch ${fmtDuration(zu.restMin)}` : ''}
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
                  onClick={() => copy(p)}><ICopy /></button>
                <button className="btn btn--sm btn--icon" title="Favorit" aria-label={p.favorite ? 'Favorit entfernen' : 'Als Favorit merken'}
                  aria-pressed={p.favorite} onClick={() => toggleFavorite(p.id)}>
                  <IStar fill={p.favorite ? 'currentColor' : 'none'} />
                </button>
                <button className="btn btn--sm" onClick={() => openSheet({ kind: 'projektForm' })}><IPlus /> Neu</button>
              </div>
            </div>
            <Reihenmarken ids={row.map((x) => x.id)} at={at} onPick={turnTo} />
          </div>

          <Panel title="Aktuelles im Projekt" icon={<IBolt />} className="side-panel-l reihe-ruhe" delay={120}>
            {job ? <div className="row small"><span className="thumb" style={{ width: 32, height: 32, background: 'rgba(76,207,122,.2)', color: 'var(--sym-ok, #4ccf7a)' }}><IPrinter width={16} height={16} /></span><div className="col" style={{ gap: 0 }}><b>{job.status === 'läuft' ? `Druck läuft auf ${devices.find((d) => d.id === job.printerId)?.name}` : `Druck geplant: ${job.name}`}</b><span className="xs muted">{job.status === 'läuft' ? `${Math.round(printProgress(job, now.getTime()) * 100)} % – noch ${fmtDuration(printRemainingMin(job, now.getTime()))}` : fmtDuration(job.estimatedMinutes)}</span></div></div> : null}
            {nextTask ? <div className="row small"><span className="thumb thumb--naechstes" style={{ width: 32, height: 32 }}><ICheck width={16} height={16} /></span><div className="col" style={{ gap: 0 }}><b>Nächstes: {nextTask.title}</b><span className="xs muted">{nextTask.kind}</span></div></div> : null}
            {needSpool ? <div className="row small"><span className="thumb" style={{ width: 32, height: 32, background: shortage ? 'rgba(255,107,107,.2)' : 'rgba(197,155,255,.2)', color: shortage ? 'var(--sym-fehlt, #ff6b6b)' : 'var(--sym-material, #c59bff)' }}><ISpool width={16} height={16} /></span><div className="col" style={{ gap: 0 }}><b>{shortage ? `Material fehlt: ${fmtGrams(shortage.missing)}` : 'Material ausreichend'}</b><span className="xs muted">{shortage ? `${shortage.sp.label}${shortage.mehr ? ` und ${shortage.mehr === 1 ? '1 weitere' : `${shortage.mehr} weitere`}` : ''} – ${fmtGrams(shortage.free)} auf der Rolle frei` : `${needSpool.label} – ${fmtGrams(availableGrams(needSpool))} verfügbar`}</span></div></div> : null}
            {settings.pvKwp > 0 && weather?.data.hourly.length ? <div className="row small"><span className="thumb" style={{ width: 32, height: 32, background: 'rgba(255,215,122,.2)', color: 'var(--wx-sonne, #ffd77a)' }}><ISun width={16} height={16} /></span><div className="col" style={{ gap: 0 }}><b>{pv ? 'Wetter passt' : 'Kein Solarfenster'}</b><span className="xs muted">{pv ? `Ideales Druckfenster ab ${new Date(pv.start).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' })} Uhr` : 'Druck über Netzstrom möglich'}</span></div></div> : null}
            {!job && !nextTask && !needSpool && !(settings.pvKwp > 0 && weather?.data.hourly.length) ? <p className="muted small">Noch nichts geplant: kein Druck, keine offene Aufgabe, kein Materialbedarf.</p> : null}
          </Panel>

          {/* (no panel that only says "Keine ähnlichen Projekte") */}
          {similar.length === 0 ? null : <Panel title="Ähnliche Projekte" icon={<IStar />} className="side-panel-r reihe-ruhe reihe-ruhe--3" delay={160}>
            {similar.map((x) => <div key={x.id} className="sim-item" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); turnTo(x.id); } }} onClick={() => turnTo(x.id)}><img src={islandSrc(x.island.libraryId, 256)} alt="" /><div className="col grow" style={{ gap: 0 }}><b className="small ellipsis">{x.name}</b><span className="xs muted">{x.areas[0] ?? x.type} · {x.stage}</span></div><IChevR width={14} height={14} className="muted" /></div>)}
          </Panel>}
        </>
      ) : total > 0 ? (
        /* the filter leaves no island: say so where the name sign stands, with the way out */
        <Panel className="project-card project-card--mitte" strong><h2>Kein Projekt passt</h2><p className="small">{filterAn(filter) ? 'Zu diesem Filter gibt es gerade kein Projekt.' : 'Die Reihe ist leer.'}</p><div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button className="btn btn--primary" onClick={() => setFilter(KEIN_FILTER)}>Filter zurücksetzen</button><button className="btn" onClick={showAll}><IImage width={14} height={14} /> Alle Inseln</button></div></Panel>
      ) : (
        <>
        {/* the place where the first island will stand: a quiet silhouette, the whole island opens the form */}
        {archived ? null : <button type="button" className="baustelle desktop-only" onClick={() => openSheet({ kind: 'projektForm' })} aria-label="Dein erstes Projekt anlegen">
          <img src={islandSrc('ideen', 640)} alt="" />
          <span className="island__label island__label--big island__label--schild"><span className="island__name"><b>Dein erstes Projekt</b></span></span>
        </button>}
        <Panel className="project-card" strong>{archived ? <><h2>Kein laufendes Projekt</h2><p className="small">{archived === 1 ? '1 Projekt liegt' : `${archived} Projekte liegen`} im Archiv.</p></> : <><p className="small">Jedes Projekt bekommt eine eigene Insel. Eine Idee und ein Name reichen für den Anfang.</p></>}<div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><button className="btn btn--primary" onClick={() => openSheet({ kind: 'projektForm' })}><IPlus width={14} height={14} /> Neues Projekt</button>{archived ? <button className="btn" onClick={() => navigate({ world: 'archiv' })}><IArchive width={14} height={14} /> Zum Archiv</button> : null}</div></Panel>
        </>
      )}
      <Spruchfeld />
    </>
  );
}
