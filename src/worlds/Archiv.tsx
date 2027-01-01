import { useMemo, useState } from 'react';
import type { Project } from '../types';
import { useStore, activeProjects, archivedProjects, liveProjects } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { fmtDate, fmtNum, mehr } from '../lib/format';
import { PanelColumn, Panel } from '../ui/Glass';
import { Jahresfeld } from '../ui/Jahresfeld';
import { Blass, Werkbild, Werkschau } from '../ui/Werkschau';
import { archiveReports } from '../lib/jahrbuch';
import { archivHeu, findet, wiederentdeckt } from '../lib/projektreihe';
import { alsReihe, lehren, naechstes } from '../lib/werkschau';
import { archivSatz } from '../lib/weltsatz';
import { SPALTE } from '../ui/spalten';
import { useNow } from '../lib/time';
import { Weltkopf, Spruchfeld } from '../ui/Felder';
import { IArchive, ICopy, IHistory, IImage, IPlus, IStar, IX } from '../ui/Icons';
import { navigate } from '../router';
import { materialVon } from '../lib/druckteile.ts';

type Wahl = { typ?: string; bereich?: string; material?: string; drucker?: string; tag?: string };
/** From this many pieces on the shelf has filters: a handful is seen at a glance. */
const FILTER_AB = 6;

/** Nothing is finished yet: what will stand here, and the running projects on their way. */
function ImWerden({ running }: { running: Project[] }) {
  const openSheet = useStore((s) => s.openSheet);
  const vorn = [...running].sort((a, b) => b.progress - a.progress).slice(0, 4);
  return (
    <div className="archiv-leer">
      <Blass />
      {vorn.length ? <p>Auf dem Weg hierher:</p> : null}
      {vorn.length ? <div className="archiv-leer__reihe">
        {vorn.map((p) => <button key={p.id} type="button" className="item item--click werk werk--klein" onClick={() => navigate({ world: 'projekte', projectId: p.id })}>
          <Werkbild p={p} />
          <span className="werk__text"><b className="werk__name">{p.name}</b><span className="werk__wann">{p.stage}, {p.progress} %</span><span className="werk__weit" aria-hidden="true"><i style={{ width: `${Math.max(3, Math.min(100, p.progress))}%` }} /></span></span>
        </button>)}
      </div> : <div className="archiv-leer__los"><p>Das erste beginnt mit einer Idee.</p><button className="btn btn--primary" onClick={() => openSheet({ kind: 'projektForm' })}><IPlus width={14} height={14} /> Neues Projekt</button></div>}
    </div>
  );
}

/** One piece to meet again today: finished on this day in an earlier year, else another one every day. */
function Wiedersehen({ p, anlass, satz, onOpen }: { p: Project; anlass: string; satz?: string; onOpen: () => void }) {
  return (
    <Panel title={anlass} icon={<IHistory />} className="archiv-fund" delay={120}>
      <button type="button" className="item item--click archiv-fund__stueck" onClick={onOpen}>
        <Werkbild p={p} />
        <span className="werk__text"><b className="werk__name">{p.name}</b><span className="werk__wann">{fmtDate(p.archivedAt)}</span>{satz ? <span className="werk__satz">{satz}</span> : null}</span>
      </button>
    </Panel>
  );
}

export function Archiv() {
  const { projects, savedReports, spools, prints, devices } = useStore(useShallow((s) => ({ projects: s.projects, savedReports: s.reports, spools: s.spools, prints: s.prints, devices: s.devices })));
  // the report lies open over the shelf: its piece (the shelf walks along while the album is turned)
  const offen = useStore((s) => (s.ui.sheet?.kind === 'bericht' ? s.reports.find((r) => r.id === (s.ui.sheet as { reportId: string }).reportId)?.projectId : undefined));
  const openSheet = useStore((s) => s.openSheet); const toggleFavorite = useStore((s) => s.toggleFavorite);
  const today = useNow('minute');
  const [q, setQ] = useState(''); const [fav, setFav] = useState(false); const [f, setF] = useState<Wahl>({});
  const all = useMemo(() => alsReihe(archivedProjects(projects)), [projects]);
  const running = useMemo(() => activeProjects(projects).filter((p) => !p.isTemplate), [projects]);
  const vorlagen = useMemo(() => liveProjects(projects).filter((p) => p.isTemplate).length, [projects]);
  const byProject = useMemo(() => archiveReports({ projects: all, reports: savedReports }), [all, savedReports]);
  const openMemory = (projectId: string) => {
    const report = byProject.get(projectId);
    if (report) openSheet({ kind: 'bericht', reportId: report.id });
    else navigate({ world: 'projekte', projectId });
  };
  // materials and printers of a project, from its prints (reckoned once: search and the two selects read them)
  const von = useMemo(() => { const m = new Map<string, { mat: string[]; dev: string[] }>(); for (const p of all) { const mine = prints.filter((x) => x.projectId === p.id); m.set(p.id, { mat: [...new Set(mine.flatMap((x) => materialVon(x, spools)))] as string[], dev: [...new Set(mine.map((x) => devices.find((d) => d.id === x.printerId)?.name).filter(Boolean))] as string[] }); } return m; }, [all, prints, spools, devices]);
  const heu = useMemo(() => new Map(all.map((p) => [p.id, archivHeu(p, byProject.get(p.id), von.get(p.id)?.mat ?? [], von.get(p.id)?.dev ?? [])])), [all, byProject, von]);
  const reihe = useMemo(() => all.filter((p) =>
    (!fav || p.favorite) && (!f.tag || p.tags.includes(f.tag)) &&
    (!f.typ || p.type === f.typ) && (!f.bereich || p.areas.includes(f.bereich)) &&
    (!f.material || !!von.get(p.id)?.mat.includes(f.material)) && (!f.drucker || !!von.get(p.id)?.dev.includes(f.drucker)) &&
    (!q.trim() || findet(heu.get(p.id) ?? '', q))), [all, q, fav, f, von, heu]);
  const tags = useMemo(() => { const m = new Map<string, number>(); all.forEach((p) => p.tags.forEach((t) => m.set(t, (m.get(t) ?? 0) + 1))); return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t); }, [all]);
  const tagKey = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;
  // one find a day, and only when the shelf cannot show the whole archive at once anyway
  const fund = useMemo(() => { const w = wiederentdeckt(all, today); return w && (all.length >= FILTER_AB || w.anlass !== 'Wiederentdecken') ? w : undefined; }, [all, tagKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const opts = (xs: string[]) => [...new Set(xs)].filter(Boolean);
  // a select appears only when there is a choice (two values or more); a chosen value always keeps its select
  const sel = (label: string, key: keyof Wahl, values: string[], vor = '') => (values.length < 2 && !f[key] ? null : <select className={`glass select filter-select${f[key] ? ' on' : ''}`} aria-label={label} value={f[key] ?? ''} onChange={(e) => setF({ ...f, [key]: e.target.value || undefined })}><option value="">{label}</option>{values.map((v) => <option key={v} value={v}>{vor}{v}</option>)}</select>);
  const reset = () => { setQ(''); setFav(false); setF({}); };
  const gefiltert = fav || !!q.trim() || Object.values(f).some(Boolean);
  const leer = all.length === 0, viele = all.length >= FILTER_AB;

  return (
    <>
      <Weltkopf title="Archiv" sub={archivSatz(projects, today)} />

      <PanelColumn side="left" top="auto" bottom="43.6%" width={SPALTE}><Jahresfeld /></PanelColumn>

      {fund ? <PanelColumn side="right" top="auto" bottom="43.6%" width={SPALTE}>
        <Wiedersehen p={fund.project} anlass={fund.anlass} satz={lehren(fund.project, byProject.get(fund.project.id))[0]} onOpen={() => openMemory(fund.project.id)} />
      </PanelColumn> : null}

      <Panel title={leer ? 'Bald im Archiv' : 'Werkschau'} icon={<IArchive />} className={`panel--haupt panel--werkschau${leer ? ' panel--werkschau-leer' : ''}`} delay={60}
        right={<div className="archiv-kopf">
          {leer ? null : <span className="archiv-kopf__zahl" aria-live="polite">{gefiltert ? `${fmtNum(reihe.length)} von ${fmtNum(all.length)}` : ''}</span>}{/* (how many there are in all says the sentence under the name of the world) */}
          {gefiltert ? <button type="button" className="btn btn--sm btn--ghost" onClick={reset}><IX width={12} height={12} /> Alle zeigen</button> : null}
          <span className="grow" />
          {leer ? null : <input className="input archiv-suche" placeholder="Name, Material, Erfahrung …" aria-label="Im Archiv suchen" value={q} onChange={(e) => setQ(e.target.value)} />}
          {viele ? <div className="archiv-filter">
            {sel('Art', 'typ', opts(all.map((p) => p.type)))}
            {sel('Bereich', 'bereich', opts(all.flatMap((p) => p.areas)))}
            {sel('Material', 'material', opts(all.flatMap((p) => von.get(p.id)?.mat ?? [])))}
            {sel('Drucker', 'drucker', opts(all.flatMap((p) => von.get(p.id)?.dev ?? [])))}
            {sel('Tag', 'tag', tags, '#')}
          </div> : null}
          {leer ? null : <div className="pills pills--frei archiv-fav"><button aria-pressed={fav} className={`pill${fav ? ' pill--on' : ''}`} onClick={() => setFav(!fav)}><IStar width={13} height={13} fill={fav ? 'currentColor' : 'none'} /> Favoriten</button></div>}
          {vorlagen ? <button type="button" className="btn btn--sm" title="Neues Projekt aus einer Vorlage" onClick={() => openSheet({ kind: 'inseln', archiv: true, vorlagen: true })}><ICopy width={14} height={14} /> {mehr(vorlagen, 'Vorlage', 'Vorlagen')}</button> : null}
          {viele ? <button type="button" className="btn btn--sm" title="Das ganze Archiv auf einen Blick" onClick={() => openSheet({ kind: 'inseln', archiv: true })}><IImage width={14} height={14} /> Ganzes Archiv</button> : null}
        </div>}>
        {leer ? <ImWerden running={running} />
          : <Werkschau reihe={reihe} gesamt={all.length} berichte={byProject} bald={all.length < 3 && !gefiltert ? naechstes(running) : undefined} offen={offen} onOpen={openMemory} onFav={toggleFavorite}
              leer={<p className="muted">Nichts gefunden. <button className="link" onClick={reset}>Suche und Filter zurücksetzen</button></p>} />}
      </Panel>
      <Spruchfeld />
    </>
  );
}
