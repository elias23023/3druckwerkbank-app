import { Projektaufgabe } from '../ui/Projektaufgabe';
import { TagebuchVorschau, useProjektverlauf } from '../ui/Projekttagebuch';
import { useLayoutEffect, useState, type ReactNode } from 'react';
import type { Project } from '../types';
import { STAGES } from '../types';
import { useStore, availableGrams, printProgress } from '../store';
import { weich, leer } from '../ui/gehen';
import { haltLeser } from '../ui/Lesen';
import { navigate } from '../router';
import { Panel, Progress, Stack } from '../ui/Glass';
import { Weltkopf, Spruchfeld } from '../ui/Felder';
import { IArrowL, IEdit, IPlus, IFlag, ICheck, IGit, IPrinter, IFile, ILayers, IHistory, ICopy, IArchive, IImage, IWrench, ISparkle, IChevR, IPlay } from '../ui/Icons';
import { fmtDate, fmtDuration, fmtGrams } from '../lib/format';
import { useNow } from '../lib/time';
import { VSTAT, useAddPhoto, type DetailTab } from '../forms/ProjektDetail';
import { Check } from '../ui/Glass';
import { naechsterSchritt, ohneSchritt, type Schritt } from '../lib/naechsterSchritt';
import { projektBedarf, bedarfSatz } from '../lib/bedarf';
import { useStartSperre } from '../lib/startsperre';
import { projektbilanz, bilanzZeile, druckStunden } from '../lib/buchung';
import { BILANZ_FORMAT } from '../ui/Bilanz';
import { endMarke } from '../lib/projektreihe';

// The panels that are rarely needed are folded into their header line (title and count); which of them stand open is
// remembered for this session, the same for every project.
type Falt = 'versionen' | 'dateien' | 'werkzeuge' | 'historie';
const FALT_KEY = '3druckwerkbank:innen-auf';
const readFalt = (): Falt[] => { try { const v: unknown = JSON.parse(sessionStorage.getItem(FALT_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is Falt => typeof x === 'string') : []; } catch { return []; } };

export function ProjektInnen({ project: p }: { project: Project }) {
  const now = useNow(10_000);   // (Runde 3, T9) percent and rest time of a print move every ten seconds (the full minute is one of the steps); it was every second
  const s = useStore();
  const tasks = s.tasks.filter((t) => t.projectId === p.id).sort((a, b) => a.order - b.order);
  const prints = s.prints.filter((pr) => pr.projectId === p.id).sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? '') || a.queueOrder - b.queueOrder);
  const [tab, setTab] = useState<'bilder' | '3d' | 'notizen'>('bilder');
  const [auf, setAuf] = useState<Falt[]>(readFalt);
  const toggle = (k: Falt) => { const n = auf.includes(k) ? auf.filter((x) => x !== k) : [...auf, k]; setAuf(n); try { sessionStorage.setItem(FALT_KEY, JSON.stringify(n)); } catch { /* private mode: it is then remembered until the page is left */ } };
  const addPhoto = useAddPhoto(p);
  const verlauf = useProjektverlauf(p);
  const ms = [...p.milestones].sort((a, b) => a.order - b.order);
  const curMs = ms.find((m) => !m.done && !m.skipped);
  const open = (t: DetailTab) => s.openSheet({ kind: 'projektDetail', projectId: p.id, tab: t });
  // the one next step (src/lib/naechsterSchritt.ts): the main button of the head names it and opens the place where it is done
  const sperre = useStartSperre();   // (the plan of the print world: a locked start is named with its reason, not as "Start eintragen")
  const schritt = naechsterSchritt(p, s.tasks, s.prints, sperre), ruhe = schritt ? undefined : ohneSchritt(p, s.tasks, s.prints);
  // The left column starts under the head: the head grows with a long name and with the line of the next step. Its lower edge
  // is measured as a share of the stage (the column's own place plus the head's height: the head rises in when it appears,
  // its height does not move), so an opened "Versionen" never lies on the head.
  const [unterKopf, setUnterKopf] = useState<string>();
  useLayoutEffect(() => {
    const kopf = document.querySelector<HTMLElement>('.stage .feld-kopf--projekt'), ui = kopf?.closest('.ui');
    if (!kopf || !ui) return;
    // (on a narrow window the panels flow as a page and the columns are no boxes: then there is nothing to keep apart)
    const mess = () => { const u = ui.getBoundingClientRect(), c = kopf.parentElement?.getBoundingClientRect(); setUnterKopf(c && c.height > 0 && u.height > 0 ? `${(((c.top - u.top + kopf.getBoundingClientRect().height + 12) / u.height) * 100).toFixed(2)}%` : undefined); };
    mess(); const ro = new ResizeObserver(mess); ro.observe(kopf); ro.observe(ui);
    return () => ro.disconnect();
  }, [p.id]);
  const neueVersion = () => s.openSheet({ kind: 'version', projectId: p.id });
  // the numbers of the project: what is still to be printed against the stock (src/lib/bedarf.ts), what it has cost so far (src/lib/buchung.ts)
  const bedarf = projektBedarf(p.id, s.projects, s.spools, s.prints);
  const kosten = bilanzZeile(projektbilanz(p.id, s.prints, s.spools, s.devices, s.settings), BILANZ_FORMAT);
  const geh = (x: Schritt) => { if (x.art === 'planen') s.openSheet({ kind: 'neuerDruck', projectId: p.id, vorlage: x.printId }); else if (x.art === 'abschliessen') s.openSheet({ kind: 'abschliessen', projectId: p.id }); else if (x.art === 'aufgabe' || !x.printId) open('aufgaben'); else if (x.rolle) s.openSheet({ kind: 'neuerDruck', projectId: p.id, aendern: x.printId }); else s.openSheet({ kind: 'druck', printId: x.printId }); };
  // a plain function, not a component: a component defined in here would be a new one at every render (the clock ticks every second), and its button would be mounted anew and lose the focus
  const more = (t: DetailTab) => <button className="btn btn--icon btn--ghost" style={{ width: 24, height: 24 }} title="Alles anzeigen" onClick={() => open(t)}><IChevR width={14} height={14} /></button>;
  // a folding panel (a plain function as well): the header line is the button, the content is only there while it is open
  const falt = (k: Falt, title: string, icon: ReactNode, count: number, tab: DetailTab, delay: number, body: () => ReactNode, tun?: { label: string; go: () => void }) => { const on = auf.includes(k); return (
    <section className={`glass panel falt${on ? '' : ' falt--zu'}`} style={{ ['--delay' as string]: `${delay}ms` }}>
      <div className="panel__head">{icon}<h3><button className="falt__kopf" aria-expanded={on} aria-controls={on ? `falt-${k}` : undefined} title={on ? 'Einklappen' : 'Aufklappen'} onClick={() => toggle(k)}>{title}<span className="falt__zahl">{count}</span></button></h3>{on ? more(tab) : count === 0 && tun && !p.archivedAt ? <button className="btn btn--sm btn--ghost falt__tun" onClick={tun.go}><IPlus width={12} height={12} /> {tun.label}</button> : null}<IChevR className="falt__pfeil" width={14} height={14} aria-hidden="true" /></div>
      {on ? <div className="panel__body" id={`falt-${k}`}>{body()}</div> : null}
    </section>
  ); };
  const tools = s.devices.filter((d) => d.kind === 'werkzeug' && (p.toolIds ?? []).includes(d.id));
  const toolCol: Record<string, string> = { 'verfügbar': '#4ccf7a', 'im Einsatz': '#ffb547', fehlt: '#ff6b6b' };
  const docs = p.files.filter((f) => !f.dataUrl);   // the Dateien panel lists what is not a picture
  const photos = p.files.filter((f) => f.dataUrl || f.kind === 'foto' || f.kind === 'skizze');
  const ende = endMarke(p, now);

  return (
    <>
      <Weltkopf width="18%" className="feld-kopf--projekt" before={<button className="back" onClick={() => navigate({ world: p.archivedAt ? 'archiv' : 'projekte' })}><IArrowL width={14} height={14} /> {p.archivedAt ? 'Archiv' : 'Projekte'}</button>}
        title={<><span className="innen-name" title={p.name}>{p.name}</span>{p.favorite ? <span className="project-star" style={{ marginLeft: 8 }}>★</span> : null}</>} sub={p.description || undefined}>
        <div className="pills">
          <select className="glass select" style={{ width: 'auto', padding: '3px 8px', fontSize: 12 }} value={p.stage} disabled={!!p.archivedAt} title={p.archivedAt ? 'Archiviert: zum Ändern das Projekt wieder öffnen' : undefined} onChange={(e) => s.setStage(p.id, e.target.value as Project['stage'])} aria-label="Entwicklungsstation">{STAGES.map((st) => <option key={st}>{st}</option>)}</select>
          {/* (LW-2) the end date the owner gave, beside the station: "bis 18.11.", overdue in the warn colour */}
          {ende ? <span className={ende.late ? 'pill pill--warn xs innen-ende' : 'glass pill xs innen-ende'} title={`Endtermin: ${fmtDate(p.plannedEnd)}`}>{ende.text}</span> : null}
          <span className="glass pill xs">{p.type}</span>{p.areas.slice(0, 2).map((a) => <span key={a} className="glass pill xs">{a}</span>)}{p.areas.length > 2 ? <span className="glass pill xs" title={p.areas.slice(2).join(', ')}>+{p.areas.length - 2}</span> : null}
        </div>
        <div className="row project-tools" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button className="glass btn btn--sm" onClick={() => s.openSheet({ kind: 'projektForm', projectId: p.id })}><IEdit width={13} height={13} /> Bearbeiten</button>
          <button className="glass btn btn--sm" onClick={() => { const nid = s.duplicateProject(p.id); if (nid) navigate({ world: 'projekte', projectId: nid }); }}><ICopy width={13} height={13} /> Duplizieren</button>
          <button className="glass btn btn--sm" onClick={() => s.setTemplate(p.id, !p.isTemplate)}>{p.isTemplate ? '★ Vorlage' : 'Als Vorlage'}</button>
          {!p.archivedAt ? (schritt?.art === 'abschliessen' ? null : <button className="glass btn btn--sm" onClick={() => s.openSheet({ kind: 'abschliessen', projectId: p.id })}><IArchive width={13} height={13} /> Abschließen</button>) : <><span className="pill pill--acc">Archiviert {fmtDate(p.archivedAt)}</span><button className="btn btn--sm btn--primary" title="Das Projekt läuft wieder: Station und Fortschritt wie vor dem Abschluss" onClick={() => s.reopenProject(p.id)}>Wieder öffnen</button></>}
          {p.archivedAt ? null : schritt ? <>
            <p className="innen-schritt__satz" title={schritt.art === 'aufgabe' ? schritt.titel : schritt.hinweis}><span className="innen-schritt__marke">Als Nächstes:</span> {schritt.art === 'aufgabe' ? schritt.titel : schritt.hinweis}</p>
            <button className="btn btn--sm btn--primary innen-schritt__knopf" title={schritt.art === 'aufgabe' ? schritt.hinweis : undefined} onClick={() => geh(schritt)}>{schritt.art === 'planen' ? <IPlus width={13} height={13} /> : schritt.art === 'starten' ? <IPlay width={13} height={13} /> : schritt.art === 'abschliessen' ? <IArchive width={13} height={13} /> : <ICheck width={13} height={13} />} {schritt.art === 'aufgabe' ? 'Aufgabe öffnen' : schritt.titel}</button>
          </> : ruhe ? <p className="innen-schritt__satz" title={ruhe}>{ruhe}</p> : null}
        </div>
      </Weltkopf>

      {/* top centre: milestones */}
      <Panel title="Meilensteine" icon={<IFlag />} right={<><span className="xs muted">{p.progress} %</span>{more('meilensteine')}</>} style={{ left: '30%', top: '10%', width: '40%' }} delay={40}>
        <div className="milestone-path">
          {ms.map((m) => <div key={m.id} className={`ms${m.done ? ' done' : ''}${m.skipped ? ' skip' : ''}${curMs?.id === m.id ? ' cur' : ''}`}><button className="ms__btn" onClick={() => s.setMilestone(p.id, m.id, { done: !m.done, skipped: false })} title={m.done ? 'Als offen markieren' : 'Als erreicht markieren'} aria-label={`${m.title}: ${m.done ? 'als offen markieren' : 'als erreicht markieren'}`} aria-pressed={m.done}><i /></button><span style={{ textDecoration: m.skipped ? 'line-through' : undefined }}>{m.title}</span></div>)}
        </div>
        <Progress value={p.progress} />
      </Panel>

      {/* left column, standing on the bottom row: versions folded, material open */}
      <div className="panel-col panel-col--left innen-spalte" style={{ left: '3.2%', top: unterKopf ? `max(40%, ${unterKopf})` : '40%', bottom: '31.7%', width: '22%' }}>
        {falt('versionen', 'Versionen', <IGit />, p.versions.length, 'versionen', 80, () => <>
        {p.versions.length === 0 ? <p className="muted small">Noch keine Version.</p> : (
          <div className="row" style={{ gap: 6 }}>
            {p.versions.slice(-3).map((v) => <button key={v.id} className={`col glass${v.status === 'aktuell' ? ' col--aktuell' : ''}`} style={{ flex: 1, padding: 8, borderRadius: 10, alignItems: 'center', gap: 3 }} onClick={() => open('versionen')}><IGit width={18} height={18} /><b className="small">{v.label}</b><span className={`pill xs ${VSTAT[v.status]}`}>{v.status}</span></button>)}
          </div>
        )}
        {p.versions.length === 0 && !p.archivedAt ? <button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={neueVersion}><IPlus width={12} height={12} /> Version anlegen</button> : <button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => open('versionen')}>Versionen vergleichen <IChevR width={12} height={12} /></button>}
        </>, { label: 'Version anlegen', go: neueVersion })}
        <Panel title="Material" icon={<ILayers />} right={more('material')} delay={120}>
          {p.requiredSpools.length === 0 ? <div className="col" style={{ gap: 6 }}><p className="muted small">Kein Bedarf hinterlegt.</p>{p.archivedAt ? null : s.spools.length === 0 ? <button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => s.openSheet({ kind: 'spule' })}><IPlus width={12} height={12} /> Erste Rolle anlegen</button> : <button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => s.openSheet({ kind: 'projektForm', projectId: p.id })}><IPlus width={12} height={12} /> Bedarf eintragen</button>}</div> : bedarf.slice(0, 2).map((b) => { const sp = b.sp; const avail = availableGrams(sp); const satz = bedarfSatz(b, fmtGrams); return (
            <div key={sp.id} className="row small"><span className="swatch" style={{ background: sp.colorHex, width: 30, height: 30 }} /><div className="col grow" style={{ gap: 2 }}><b>{sp.label}</b><span className="xs muted">{b.printed > 0 ? `${fmtGrams(b.printed)} von ${fmtGrams(b.need)} gedruckt` : `${fmtGrams(b.need)} benötigt`} · {fmtGrams(b.free)} auf der Rolle frei</span><Stack parts={[{ value: avail, color: '#4ccf7a' }, { value: sp.reservedGrams, color: '#ffb547' }, { value: sp.initialGrams - sp.remainingGrams, color: 'rgba(255,255,255,.15)' }]} /><span className={`pill xs pill--${satz.ton}`} style={{ alignSelf: 'flex-start' }}>{satz.text}</span></div></div>
          ); })}
        </Panel>
      </div>

      {/* right column: files folded, prints open */}
      <div className="panel-col panel-col--right innen-spalte" style={{ right: '3.2%', top: '24%', bottom: '31.7%', width: '22%' }}>
        {falt('dateien', 'Dateien', <IFile />, docs.length, 'dateien', 140, () => <>
        {docs.length === 0 ? <p {...leer()} className="muted small">Noch keine Dateien.</p> : docs.slice(0, 3).map((f) => <div key={f.id} {...weich(f.id, () => !useStore.getState().projects.some((x) => x.files.some((y) => y.id === f.id)))} className="row small"><IFile width={14} height={14} className="muted" />{f.url ? <a className="grow ellipsis" href={f.url} download={f.name}>{f.name}</a> : <span className="grow ellipsis">{f.name}</span>}<span className="xs muted">{f.size ? `${(f.size / 1e6).toFixed(1)} MB` : f.kind}</span></div>)}
        <button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => open('dateien')}>Dateien &amp; 3D-Ansicht <IChevR width={12} height={12} /></button>
        </>)}
        <Panel title="Drucke" icon={<IPrinter />} right={more('drucke')} delay={100}
          foot={kosten || !p.archivedAt ? <>{kosten ? <span className="xs muted projekt-bilanz projekt-bilanz--fuss" title={`${kosten} · gebuchte Drucke, Kosten geschätzt`}>{kosten}</span> : null}{p.archivedAt ? null : <button className="btn btn--sm" onClick={() => s.openSheet({ kind: 'neuerDruck', projectId: p.id })}><IPlus width={12} height={12} /> Neuen Druck planen</button>}</> : undefined}>
          {prints.length === 0 ? <p className="muted small">Noch kein Druck.</p> : prints.slice(0, 3).map((pr) => (
            <div key={pr.id} className="row small item--click" style={{ gap: 8 }} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') s.openSheet({ kind: 'druck', printId: pr.id }); }} onClick={() => s.openSheet({ kind: 'druck', printId: pr.id })}>
              <span className="dot" style={{ background: pr.status === 'läuft' ? '#7cc6ff' : pr.result === 'erfolg' ? '#4ccf7a' : pr.result === 'fehldruck' ? '#ff6b6b' : pr.result === 'nacharbeit' ? '#ffb547' : '#8a8f96' }} />
              <span className="grow ellipsis">{pr.name}</span>
              <span className="xs muted" style={{ flex: 'none', whiteSpace: 'nowrap' }}>{pr.status === 'läuft' ? (pr.resultDue ? 'Ergebnis buchen' : `${Math.round(printProgress(pr, now.getTime()) * 100)} %`) : pr.status === 'fertig' ? fmtDate(pr.finishedAt).slice(0, 6) : pr.status}</span>
              <span className="xs faint" style={{ flex: 'none', whiteSpace: 'nowrap', textAlign: 'right' }}>{fmtDuration(pr.status === 'fertig' || pr.status === 'abgebrochen' ? druckStunden(pr) * 60 : pr.estimatedMinutes)}</span>
            </div>
          ))}
        </Panel>
      </div>

      {/* bottom row */}
      <div className={`bottom-row bottom-row--innen${auf.includes('werkzeuge') || auf.includes('historie') ? ' innen-auf' : ''}${auf.includes('werkzeuge') && auf.includes('historie') ? ' innen-beide' : ''}`}>
        <Panel title="Aufgaben" icon={<ICheck />} right={more('aufgaben')} delay={180}
          foot={<Projektaufgabe key={p.id} projectId={p.id} />}>
          {tasks.filter((t) => !t.done && !t.skipped).slice(0, 3).map((t) => <div key={t.id} {...weich(t.id, () => !useStore.getState().tasks.some((x) => x.id === t.id && !x.done && !x.skipped))} className="row small"><Check on={t.done} onClick={() => s.toggleTask(t.id)} /><span className="grow ellipsis">{t.title}</span>{t.due ? <span className="xs muted" style={{ flex: 'none' }}>{fmtDate(t.due).slice(0, 6)}</span> : null}</div>)}
          {tasks.filter((t) => !t.done && !t.skipped).length === 0 ? <p {...leer()} className="muted small">Keine offenen Aufgaben.</p> : null}
        </Panel>
        <Panel title={tab === 'bilder' ? 'Bilder' : tab === '3d' ? '3D-Ansicht' : 'Notizen'} icon={tab === 'notizen' ? <ISparkle /> : <IImage />} right={<div className="tabs" style={{ padding: 2 }}><button aria-pressed={tab === 'bilder'} className={tab === 'bilder' ? 'on' : ''} onClick={() => setTab('bilder')} style={{ padding: '2px 8px' }}>Bilder</button><button aria-pressed={tab === '3d'} className={tab === '3d' ? 'on' : ''} onClick={() => setTab('3d')} style={{ padding: '2px 8px' }}>3D</button><button aria-pressed={tab === 'notizen'} className={tab === 'notizen' ? 'on' : ''} onClick={() => setTab('notizen')} style={{ padding: '2px 8px' }}>Notizen</button></div>} delay={220}>
          <div className="col tab-ruhe">{tab === 'bilder' ? (
            <div className="row" style={{ gap: 6, overflow: 'auto' }}>
              {photos.slice(0, 4).map((f) => <div key={f.id} className="thumb" style={{ width: 50, height: 50 }} title={f.name}>{f.dataUrl ? <img src={f.dataUrl} alt="" /> : <IImage width={18} height={18} className="muted" />}</div>)}
              <label className="thumb thumb--neu" style={{ width: 50, height: 50, cursor: 'pointer' }} title="Foto hinzufügen"><IPlus width={18} height={18} /><input type="file" accept="image/*" className="datei-leise" aria-label="Foto hinzufügen" onClick={haltLeser} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.click(); } }} onChange={(e) => { const f = e.target.files?.[0]; if (f) addPhoto(f); e.currentTarget.value = ''; }} /></label>
            </div>
          ) : tab === '3d' ? <button type="button" className="btn btn--sm" onClick={() => open('dateien')}>Dateien &amp; 3D-Ansicht</button> : (
            <><p className="small ellipsis" style={{ whiteSpace: 'normal', maxHeight: 36, overflow: 'hidden' }}>{p.notes || 'Keine Notizen.'}</p><div className="row" style={{ gap: 8 }}>{p.experiences[0] ? <span className="xs muted grow ellipsis"><ISparkle width={11} height={11} style={{ color: '#ffe29a' }} /> {p.experiences[p.experiences.length - 1]}</span> : <span className="grow" />}<button className="btn btn--sm btn--ghost" style={{ flex: 'none' }} onClick={() => open('notizen')}>Bearbeiten</button></div></>
          )}</div>
        </Panel>
        {falt('werkzeuge', 'Werkzeuge', <IWrench />, tools.length, 'werkzeuge', 260, () => <>
          {tools.length === 0 ? <div className="col" style={{ gap: 4 }}><p className="muted small">Keine Werkzeuge zugeordnet.</p><button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => open('werkzeuge')}><IPlus width={12} height={12} /> Werkzeug zuordnen</button></div> : tools.slice(0, 3).map((t) => <div key={t.id} className="row small"><IWrench width={14} height={14} className="muted" /><span className="grow ellipsis">{t.name}</span><span className="row xs" style={{ gap: 4 }}><i className="dot" style={{ background: toolCol[t.status] ?? '#8a8f96' }} />{t.status}</span></div>)}
        </>)}
        {falt('historie', 'Tagebuch', <IHistory />, verlauf.length, 'historie', 300,
          () => <TagebuchVorschau items={verlauf} open={() => open('historie')} />)}
      </div>
      <Spruchfeld />
    </>
  );
}
