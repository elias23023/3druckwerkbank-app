import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { ArchiveReport, Project } from '../types';
import { useStore, activeProjects, archivedProjects, liveProjects } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { fmtDate, fmtGrams, fmtNum, mehr } from '../lib/format';
import { PanelColumn, Panel, Stat } from '../ui/Glass';
import { Jahrbuch } from '../ui/Jahrbuch';
import { archiveReports, archiveYear } from '../lib/jahrbuch';
import { archivHeu, archivMonate, findet, monatKey, wiederentdeckt } from '../lib/projektreihe';
import { useNow } from '../lib/time';
import { Weltkopf, Spruchfeld } from '../ui/Felder';
import { islandSrc } from '../scene/Island';
import { ISparkle, IStar, IImage, IHistory, ICopy, ICal, IX, IPlus, IArrowR } from '../ui/Icons';
import { navigate } from '../router';

type Wahl = { typ?: string; bereich?: string; material?: string; drucker?: string; jahr?: string };
const bild = (p: Project) => (p.island.kind === 'eigenes' && p.island.photoDataUrl ? p.island.photoDataUrl : islandSrc(p.island.libraryId, 256));

/** One flat card of the gallery: picture on the left, name, kind and date, the result beside it. Nine fit where three stood. */
function Karte({ p, report, tab, onOpen, onFav }: { p: Project; report?: ArchiveReport; tab: boolean; onOpen: () => void; onFav: () => void }) {
  return (
    <div className="gcard gcard--flach" role="button" tabIndex={tab ? 0 : -1} data-id={p.id} aria-label={`${p.name}, ${p.type.split(' / ')[0]}, abgeschlossen ${fmtDate(p.archivedAt)}${p.favorite ? ', Favorit' : ''}`} aria-keyshortcuts="F" onClick={onOpen}>
      <img src={bild(p)} alt="" loading="lazy" />
      <div className="gcard__text">
        <b className="gcard__name">{p.name}</b>
        <span className="xs muted ellipsis">{p.type.split(' / ')[0]} · {fmtDate(p.archivedAt)}</span>
        {report?.result ? <span className="xs ellipsis">{report.result}</span> : null}
      </div>
      <button className="btn btn--icon btn--ghost gcard__stern" tabIndex={-1} aria-label={p.favorite ? 'Favorit entfernen' : 'Als Favorit merken'} aria-pressed={!!p.favorite} style={{ color: p.favorite ? 'var(--wx-sonne, #ffd77a)' : undefined }} onClick={(e) => { e.stopPropagation(); onFav(); }}><IStar width={13} height={13} fill={p.favorite ? 'currentColor' : 'none'} /></button>
    </div>
  );
}

/** Nothing is archived yet: the gallery shows what is on its way here, the running projects as quiet tiles. */
function ImWerden({ running, vorlageWie }: { running: Project[]; /** no template yet: one quiet line says how the first one is made */ vorlageWie: boolean }) {
  const openSheet = useStore((s) => s.openSheet);
  return (
    <div className="archiv-leer">
      <p className="small">Hier sammeln sich deine fertigen Projekte, jedes mit seinem Bericht: was gut ging, was du gelernt hast, was es gebraucht hat. {running.length ? 'Auf dem Weg hierher:' : 'Das erste beginnt mit einer Idee.'}</p>
      {running.length ? <div className="gallery gallery--flach">
        {running.slice(0, 6).map((p) => <button key={p.id} type="button" className="gcard gcard--flach gcard--werden" onClick={() => navigate({ world: 'projekte', projectId: p.id })}>
          <img src={bild(p)} alt="" loading="lazy" />
          <span className="gcard__text"><b className="gcard__name">{p.name}</b><span className="xs muted ellipsis">{p.stage} · {p.progress} %</span><span className="gcard__weit" aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, p.progress))}%` }} /></span></span>
        </button>)}
      </div> : <button className="btn btn--primary" style={{ alignSelf: 'flex-start' }} onClick={() => openSheet({ kind: 'projektForm' })}><IPlus width={14} height={14} /> Neues Projekt</button>}
      {running.length > 6 ? <button className="link small" style={{ alignSelf: 'flex-start' }} onClick={() => navigate({ world: 'projekte' })}>Alle {running.length} Projekte <IArrowR width={12} height={12} /></button> : null}
      {vorlageWie ? <p className="xs muted archiv-vorlage-wie">Auch Vorlagen stehen im Archiv: im geöffneten Projekt „Als Vorlage“ wählen.</p> : null}
    </div>
  );
}

const LEHREN = 12;
export function Archiv() {
  const { projects, savedReports, spools, prints, devices } = useStore(useShallow((s) => ({ projects: s.projects, savedReports: s.reports, spools: s.spools, prints: s.prints, devices: s.devices })));
  const openSheet = useStore((s) => s.openSheet); const toggleFavorite = useStore((s) => s.toggleFavorite); const projectFromTemplate = useStore((s) => s.projectFromTemplate);
  const today = useNow('minute');
  const [q, setQ] = useState(''); const [fav, setFav] = useState(false); const [tag, setTag] = useState<string | null>(null); const [f, setF] = useState<Wahl>({}); const [monat, setMonat] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null); const grid = useRef<HTMLDivElement>(null);
  const all = useMemo(() => archivedProjects(projects), [projects]);
  const running = useMemo(() => activeProjects(projects).filter((p) => !p.isTemplate), [projects]);
  const byProject = useMemo(() => archiveReports({ projects: all, reports: savedReports }), [all, savedReports]);
  const reports = [...byProject.values()];
  const openMemory = (projectId: string) => {
    const report = byProject.get(projectId);
    if (report) openSheet({ kind: 'bericht', reportId: report.id });
    else navigate({ world: 'projekte', projectId });
  };
  // materials and printers of a project, from its prints (reckoned once: search and the two selects read them)
  const von = useMemo(() => { const m = new Map<string, { mat: string[]; dev: string[] }>(); for (const p of all) { const mine = prints.filter((x) => x.projectId === p.id); m.set(p.id, { mat: [...new Set(mine.map((x) => spools.find((s) => s.id === x.spoolId)?.material ?? x.material).filter(Boolean))] as string[], dev: [...new Set(mine.map((x) => devices.find((d) => d.id === x.printerId)?.name).filter(Boolean))] as string[] }); } return m; }, [all, prints, spools, devices]);
  const heu = useMemo(() => new Map(all.map((p) => [p.id, archivHeu(p, byProject.get(p.id), von.get(p.id)?.mat ?? [], von.get(p.id)?.dev ?? [])])), [all, byProject, von]);
  const arch = useMemo(() => all.filter((p) =>
    (!fav || p.favorite) && (!tag || p.tags.includes(tag)) && (!monat || monatKey(p.archivedAt) === monat) &&
    (!f.typ || p.type === f.typ) && (!f.bereich || p.areas.includes(f.bereich)) &&
    (!f.material || !!von.get(p.id)?.mat.includes(f.material)) && (!f.drucker || !!von.get(p.id)?.dev.includes(f.drucker)) &&
    (!f.jahr || archiveYear(p.archivedAt) === f.jahr) &&
    (!q.trim() || findet(heu.get(p.id) ?? '', q))
  ).sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? '')),
  [all, q, fav, tag, monat, f, von, heu]);
  // the newest first, and the first dozen until all are asked for: after three years the panel drew 128 of them, 4900 px in a window of 290
  const lessons = useMemo(() => [...all].sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? '')).flatMap((p) => (byProject.get(p.id)?.lessons ?? []).map((l) => ({ l, p: p.name }))), [all, byProject]);
  const [alleLehren, setAlleLehren] = useState(false); const lehren = alleLehren ? lessons : lessons.slice(0, LEHREN);
  const totals = { prints: reports.reduce((a, r) => a + r.printsTotal, 0), g: reports.reduce((a, r) => a + r.gramsUsed, 0), h: reports.reduce((a, r) => a + r.hours, 0) };
  const tags = useMemo(() => { const m = new Map<string, number>(); all.forEach((p) => p.tags.forEach((t) => m.set(t, (m.get(t) ?? 0) + 1))); return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8); }, [all]);
  const tagKey = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;
  const months = useMemo(() => archivMonate(all, today), [all, tagKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const most = Math.max(1, ...months.map((m) => m.n));
  // one find a day, and only when the gallery cannot show the whole archive at once anyway
  const fund = useMemo(() => { const w = wiederentdeckt(all, today); return w && (all.length > 3 || w.anlass !== 'Wiederentdecken') ? w : undefined; }, [all, tagKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const templates = liveProjects(projects).filter((p) => p.isTemplate);
  const opts = (xs: string[]) => [...new Set(xs)].filter(Boolean);
  // a select appears only when there is a choice (two values or more); a chosen value always keeps its select
  const sel = (label: string, key: keyof Wahl, values: string[]) => (values.length < 2 && !f[key] ? null : <select className={`glass select filter-select${f[key] ? ' on' : ''}`} aria-label={label} value={f[key] ?? ''} onChange={(e) => setF({ ...f, [key]: e.target.value || undefined })}><option value="">{label}</option>{values.map((v) => <option key={v}>{v}</option>)}</select>);
  const reset = () => { setQ(''); setFav(false); setTag(null); setMonat(null); setF({}); };
  // what narrows the gallery right now, each as a mark that can be taken away (a tag or a month is chosen in another panel)
  const marken: { key: string; text: string; weg: () => void }[] = [
    ...(tag ? [{ key: 'tag', text: `#${tag}`, weg: () => setTag(null) }] : []),
    ...(monat ? [{ key: 'monat', text: months.find((m) => m.key === monat)?.lang ?? monat, weg: () => setMonat(null) }] : []),
    ...(fav ? [{ key: 'fav', text: 'Favoriten', weg: () => setFav(false) }] : []),
    ...(q.trim() ? [{ key: 'q', text: `„${q.trim()}“`, weg: () => setQ('') }] : []),
  ];
  const gefiltert = marken.length > 0 || Object.values(f).some(Boolean);
  // the gallery is ONE stop of the Tab key: the arrows walk the cards, Enter opens, F marks the favourite
  const tabId = arch.some((p) => p.id === focus) ? focus : arch[0]?.id;
  const walk = (e: KeyboardEvent<HTMLDivElement>) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('.gcard'); if (!card || e.target !== card) return;
    const cards = Array.from(grid.current?.querySelectorAll<HTMLElement>('.gcard') ?? []); const i = cards.indexOf(card); if (i < 0) return;
    const top = cards[0].offsetTop; const br = cards.findIndex((c) => c.offsetTop !== top); const cols = br < 0 ? cards.length : br;
    const id = card.dataset.id ?? '';
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMemory(id); return; }
    if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); toggleFavorite(id); return; }
    const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'ArrowDown' ? i + cols : e.key === 'ArrowUp' ? i - cols : e.key === 'Home' ? 0 : e.key === 'End' ? cards.length - 1 : -2;
    if (to === -2) return; e.preventDefault(); e.stopPropagation();
    const next = cards[Math.min(cards.length - 1, Math.max(0, to))]; if (next) { setFocus(next.dataset.id ?? null); next.focus(); }
  };
  const leer = all.length === 0;
  // a young archive (up to two rows of cards) gets a panel as high as its cards, not a slab; the height follows the size of the
  // archive, never the number of hits, so nothing hops while a filter narrows
  const reihen = Math.ceil(all.length / 3); const klein = leer || reihen <= 2;

  return (
    <>
      <Weltkopf title="Archiv" sub="Deine Projekte. Deine Ideen. Für später. Und für immer." />

      <PanelColumn side="left" top="36.5%" bottom="7%" width="22%">
      <Panel title="Werkstattjahrbuch" icon={<ICal />} className="jahrbuch-panel" delay={60}>
        <Jahrbuch />
      </Panel>

      {/* tags and the daily find appear with their first entry: never a heading with nothing under it */}
      {tags.length === 0 && !fund ? null : <Panel title={tags.length ? 'Beliebte Tags' : fund?.anlass ?? ''} icon={<IStar />} className="archiv-knapp" delay={120}>
        {tags.length ? <div className="pills pills--frei">{tags.map(([t, n]) => <button key={t} aria-pressed={tag === t} className={`pill xs${tag === t ? ' pill--on' : ''}`} onClick={() => setTag(tag === t ? null : t)}>#{t} <span className="faint">{n}</span></button>)}</div> : null}
        {fund ? <>
          {tags.length ? <b className="small" style={{ marginTop: 4 }}>{fund.anlass}</b> : null}
          <button type="button" className="sim-item archiv-fund" onClick={() => openMemory(fund.project.id)}>
            <img src={bild(fund.project)} alt="" />
            <span className="col grow" style={{ gap: 0, textAlign: 'left', minWidth: 0 }}>
              <b className="small ellipsis">{fund.project.name}</b><span className="xs muted">{fmtDate(fund.project.archivedAt)}</span>
              {byProject.get(fund.project.id)?.lessons[0] ? <span className="xs archiv-fund__satz">{byProject.get(fund.project.id)?.lessons[0]}</span> : null}
            </span>
          </button>
        </> : null}
      </Panel>}
      </PanelColumn>

      <Panel title={leer ? 'Bald im Archiv' : 'Galerie'} icon={<IImage />} className="panel--haupt panel--galerie" style={{ left: '27%', top: klein ? '60%' : '57%', bottom: klein ? 'auto' : '10.5%', width: '43.5%' }} delay={100}
        right={leer ? undefined : <div className="row archiv-kopf"><input className="input archiv-suche" placeholder="Name, Material, Erfahrung, Jahr …" aria-label="Im Archiv suchen" value={q} onChange={(e) => setQ(e.target.value)} /><div className="pills pills--frei" style={{ flex: 'none' }}><button aria-pressed={fav} className={`pill${fav ? ' pill--on' : ''}`} onClick={() => setFav(!fav)}><IStar width={12} height={12} fill={fav ? 'currentColor' : 'none'} /> Favoriten</button></div>{all.length > 9 ? <button type="button" className="btn btn--sm" title="Das ganze Archiv auf einen Blick" onClick={() => openSheet({ kind: 'inseln', archiv: true })}><IImage width={13} height={13} /> Ganzes Archiv</button> : null}</div>}>
        {leer ? <ImWerden running={running} vorlageWie={templates.length === 0} /> : <>
          {/* count, what narrows, and the selects stay in place; only the cards scroll */}
          <div className="archiv-leiste">
            <b className="small archiv-leiste__zahl" aria-live="polite">{gefiltert ? `${fmtNum(arch.length)} von ${fmtNum(all.length)}` : mehr(all.length, 'Projekt', 'Projekte')}</b>
            {marken.map((m) => <button key={m.key} type="button" className="pill xs archiv-marke" onClick={m.weg} aria-label={`${m.text}: Filter entfernen`}>{m.text} <IX width={10} height={10} /></button>)}
            <span className="grow" />
            <div className="pills archiv-filter">
              {sel('Projektart', 'typ', opts(all.map((p) => p.type)))}
              {sel('Bereich', 'bereich', opts(all.flatMap((p) => p.areas)))}
              {sel('Material', 'material', opts(all.flatMap((p) => von.get(p.id)?.mat ?? [])))}
              {sel('Drucker', 'drucker', opts(all.flatMap((p) => von.get(p.id)?.dev ?? [])))}
              {sel('Jahr', 'jahr', opts(all.map((p) => archiveYear(p.archivedAt))).sort().reverse())}
            </div>
          </div>
          <div className="archiv-feld" style={klein ? { minHeight: reihen * 70 + (reihen - 1) * 8 } : undefined}>
          {arch.length === 0 ? <p className="muted small">Nichts gefunden. <button className="link" onClick={reset}>Suche und Filter zurücksetzen</button></p> : (
            <div className="gallery gallery--flach gallery--rollt" ref={grid} onKeyDown={walk} role="group" aria-label="Galerie: Pfeiltasten wählen, Enter öffnet, F merkt als Favorit">
              {arch.map((p) => <Karte key={p.id} p={p} report={byProject.get(p.id)} tab={p.id === tabId} onOpen={() => { setFocus(p.id); openMemory(p.id); }} onFav={() => toggleFavorite(p.id)} />)}
            </div>
          )}
          </div>
        </>}
      </Panel>

      {/* the right column appears with the first archived project; each panel only with its first entry */}
      {leer && templates.length === 0 ? null : <PanelColumn side="right" top="38%" bottom="2.5%" width="24%">
      {/* (each panel is as high as its content; only the last one gives way when the column is full: no slab of nothing under the bars) */}
      {leer ? null : <Panel title="Zeitreise" icon={<IHistory />} className="archiv-knapp" delay={60}>
        <div className="bars bars--wahl" role="group" aria-label="Abgeschlossene Projekte je Monat: ein Monat filtert die Galerie">{months.map((m) => <button key={m.key} type="button" disabled={!m.n && monat !== m.key} aria-pressed={monat === m.key} className={monat === m.key ? 'on' : ''} title={`${m.lang} · ${mehr(m.n, 'Projekt', 'Projekte')}`} aria-label={`${m.lang}, ${mehr(m.n, 'Projekt', 'Projekte')}`} onClick={() => setMonat(monat === m.key ? null : m.key)}><i style={{ height: `${Math.max(3, (m.n / most) * 44)}px`, background: m.n ? undefined : 'rgba(255,255,255,.1)' }} /><span>{m.kurz}</span></button>)}</div>
        {/* (PA12) these sums count the archived projects only, from their reports, over all years; the yearbook's "Statistik" counts
            every print of the workshop that ended in one year. Two different counts: each label says which one it is. */}
        <b className="small">Nur das Archiv <span className="xs muted" style={{ fontWeight: 400 }}>· aus den Berichten der archivierten Projekte, alle Jahre</span></b>
        <div className="grid2"><Stat value={all.length} label="Projekte archiviert" /><Stat value={totals.prints} label="Drucke dieser Projekte" /><Stat value={fmtGrams(totals.g)} label="Material dieser Projekte" /><Stat value={`${fmtNum(totals.h)} h`} label="Druckzeit dieser Projekte" /></div>
        {/* (no panel "Vorlagen" while there is none: one quiet line keeps the way to the first one findable) */}
        {templates.length === 0 ? <p className="xs muted archiv-vorlage-wie">Vorlagen stehen hier, sobald es eine gibt: im geöffneten Projekt „Als Vorlage“ wählen oder beim Abschließen „Als Vorlage speichern“ ankreuzen.</p> : null}
      </Panel>}

      {templates.length === 0 ? null : <Panel title="Vorlagen" icon={<ICopy />} delay={140}>
        {templates.map((p) => <div key={p.id} className="sim-item" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) e.currentTarget.click(); }} onClick={() => { const nid = projectFromTemplate(p.id); if (nid) navigate({ world: 'projekte', projectId: nid }); /* (a reader: the store stops it and says why, the page stays) */ }}><img src={islandSrc(p.island.libraryId, 256)} alt="" /><div className="col grow" style={{ gap: 0 }}><b className="small ellipsis">{p.name}</b><span className="xs muted">{p.type.split(' / ')[0]} · {p.milestones.length} Meilensteine · {p.tags.length} Tags</span></div><span className="xs muted">Neu daraus</span></div>)}
      </Panel>}

      {lessons.length === 0 ? null : <Panel title="Erfahrungen" icon={<ISparkle />} delay={200}>
        {lehren.map((x, i) => <div key={i} className="col" style={{ gap: 0 }}><span className="small">{x.l}</span><span className="xs faint">{x.p}</span></div>)}
        {lessons.length > LEHREN ? <button type="button" className="link small" style={{ alignSelf: 'flex-start' }} onClick={() => setAlleLehren(!alleLehren)}>{alleLehren ? 'Weniger zeigen' : `Alle ${fmtNum(lessons.length)} zeigen`}</button> : null}
      </Panel>}
      </PanelColumn>}
      <Spruchfeld />
    </>
  );
}
