import { ueberfaellig } from '../lib/tagwerk';
import { useMemo, useState } from 'react';
import { Druckprobe } from '../ui/Druckprobe';
import { Druckplan } from '../ui/Druckplan';
import { druckenergie, druckhistorie, druckplan, hauptdruck, hauptstand, startknopf, statistikZeigen, trocknerZeile, zeilenquelle } from '../lib/druckplan';
import { trocknende } from '../lib/material';
import { Rollenfront } from '../ui/Filamentrolle';
import { seitText, seitWartung } from '../lib/wartungsplan';
import { tipp } from '../ui/tipp';
import { useBambu, bambuLine, bambuFor, isBusy, STATUS_TEXT } from '../lib/bambu';
import { BambuKarte, BambuWerte, BambuAmsFeld, BambuNeu } from '../ui/BambuLive';
import { useStore, printProgress, printRemainingMin, liveProjects } from '../store';
import { weich } from '../ui/gehen';
import { useShallow } from 'zustand/react/shallow';
import { useNow } from '../lib/time';
import { fmtDuration, fmtEur, fmtNum, relTime, fmtGrams, fold, resultLabel } from '../lib/format';
import { Weltkopf, Spruchfeld } from '../ui/Felder';
import { PanelColumn, Panel, Check, Stat } from '../ui/Glass';
import { IPrinter, IList, IWrench, IDown, IPlay, ILayers, IDownload, IBolt, IPlus } from '../ui/Icons';
import { STATUS_COLOR as stColor } from '../forms/GeraetForm';
import type { Device, PrintJob, Project } from '../types';
import { navigate } from '../router';

const R = 54, C = 2 * Math.PI * R;
const LEERES_FACH = { initialGrams: 1000, remainingGrams: 0, reservedGrams: 0, colorHex: '' };   // an AMS slot without a spool: the empty disc
type InboxTab = 'neu' | 'zugeordnet' | 'ignoriert';
const INBOX_TABS: InboxTab[] = ['neu', 'zugeordnet', 'ignoriert'];

/** Projects a finished print without a project may belong to, by the words of its name; at most three, the likeliest first. */
function vorschlaege(p: PrintJob, projects: Project[], prints: PrintJob[]) {
  const toks = fold(p.name).split(/[^a-z0-9]+/).filter((t) => t.length > 2);
  return projects.map((x) => { const hay = fold(`${x.name} ${x.tags.join(' ')} ${x.description}`); const hits = toks.filter((t) => hay.includes(t)).length; return { x, score: hits + (prints.some((o) => o.projectId === x.id && o.printerId === p.printerId) ? .5 : 0) }; })
    .filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);
}

/** One print in the inbox: its name and result, then ONE select (the likely projects first) and two buttons. */
function Eingangszeile({ p, projects, prints, devices, now }: { p: PrintJob; projects: Project[]; prints: PrintJob[]; devices: Device[]; now: number }) {
  const a = useStore(useShallow((s) => ({ assignPrint: s.assignPrint, ignorePrint: s.ignorePrint, projectFromPrint: s.projectFromPrint })));
  const sug = vorschlaege(p, projects, prints); const rest = projects.filter((x) => !sug.some((r) => r.x.id === x.id));
  const wann = p.finishedAt ?? p.startedAt;
  return (
    <div className="eingang__zeile">
      <div className="row small"><b className="grow ellipsis">{p.name}</b><span className={`pill xs ${p.result === 'erfolg' ? 'pill--ok' : 'pill--warn'}`}>{resultLabel(p.result)}</span></div>
      <span className="xs muted ellipsis">{[devices.find((d) => d.id === p.printerId)?.name, fmtDuration(p.estimatedMinutes), fmtGrams(p.gramsUsed ?? p.gramsPlanned), wann ? relTime(wann, now) : ''].filter(Boolean).join(' · ')}</span>
      <div className="row eingang__taten">
        {projects.length ? <select className="select" value="" aria-label={`„${p.name}“ einem Projekt zuordnen`} onChange={(e) => { if (e.target.value) a.assignPrint(p.id, e.target.value); }}>
          <option value="">Zuordnen …</option>
          {sug.length ? <optgroup label="Passt wohl zu">{sug.map((r) => <option key={r.x.id} value={r.x.id}>{r.x.name}</option>)}</optgroup> : null}
          {rest.length ? <optgroup label={sug.length ? 'Andere Projekte' : 'Projekte'}>{rest.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup> : null}
        </select> : null}
        <button className="btn btn--sm" onClick={() => a.projectFromPrint(p.id)}>Neues Projekt</button>
        <button className="btn btn--sm btn--ghost" onClick={() => a.ignorePrint(p.id, !p.ignored)}>{p.ignored ? 'Zurückholen' : 'Ignorieren'}</button>
      </div>
    </div>
  );
}

export function Druck() {
  const now = useNow(1000);
  const { devices, prints, spools, projects, settings, energy, tasks } = useStore(useShallow((s) => ({ devices: s.devices, prints: s.prints, spools: s.spools, projects: s.projects, settings: s.settings, energy: s.energy ?? [], tasks: s.tasks })));
  const a = useStore(useShallow((s) => ({ openSheet: s.openSheet, startNextPrint: s.startNextPrint, toggleMaintenance: s.toggleMaintenance })));
  const [inboxTab, setInboxTab] = useState<InboxTab>('neu');
  const [inboxAll, setInboxAll] = useState(false);
  const printers = devices.filter((d) => d.kind === 'drucker');
  const bambu = useBambu();
  const running = prints.filter((p) => p.status === 'läuft');
  const minute = Math.floor(now.getTime() / 60_000);
  const at = useMemo(() => Date.now(), [minute, prints, devices, spools]);
  const plan = useMemo(() => druckplan({ devices, prints, spools }, at), [devices, prints, spools, at]);
  const queue = plan.queue;
  // (round 3) the world follows the print that needs the person: a result that is due comes before a print that still runs.
  // A pick by hand holds until another result falls due.
  const [pick, setPick] = useState<{ id: string; due: number } | undefined>();
  // (11.12., design check: "3D-Druck is overloaded") while a print is shown, the statistics wait behind their heading; undefined = follow that rule
  const [statsOpen, setStatsOpen] = useState<boolean | undefined>();
  const dueCount = running.filter((p) => p.resultDue).length;
  const main = hauptdruck(running, settings.defaultPrinterId, pick && pick.due >= dueCount ? pick.id : undefined);
  const mainSpool = main ? spools.find((sp) => sp.id === main.spoolId) : undefined;
  const mainDev = main ? devices.find((d) => d.id === main.printerId) : undefined;
  // the printer whose live state (Bambu cloud) this world shows: the one of the running print, else the standard printer, else whichever prints or reports
  const mainLive = bambu.linked ? bambuFor(bambu, mainDev) : undefined;
  const liveDev = bambu.linked ? mainLive ?? bambuFor(bambu, devices.find((d) => d.id === settings.defaultPrinterId)) ?? bambu.devices.find((x) => isBusy(x.live)) ?? bambu.devices.find((x) => x.live) ?? bambu.devices[0] : undefined;
  // (round 3) where the printer itself reports, ring, percent and rest are its numbers; the estimate from the print time only without it
  const lv = mainLive?.live; const liveRun = !!main && !!lv && isBusy(lv) && typeof lv.percent === 'number';
  // (fix) ring and pill keep the printer's numbers, the call follows the print: sign, plan and button all say "Ergebnis buchen"
  const { faellig, buchen } = hauptstand(!!main?.resultDue, liveRun);
  const prog = !main ? 0 : liveRun ? Math.min(1, Math.max(0, (lv?.percent ?? 0) / 100)) : printProgress(main, now.getTime());
  const restMin = !main ? 0 : liveRun && typeof lv?.remainingMin === 'number' ? lv.remainingMin : printRemainingMin(main, now.getTime());
  const amsAll = devices.filter((d) => d.kind === 'ams');
  const ams = amsAll.find((d) => d.parentId && d.parentId === (main?.printerId ?? settings.defaultPrinterId)) ?? amsAll[0];
  const others = devices.filter((d) => d.kind === 'trockner' || (d.kind === 'ams' && d.id !== ams?.id));
  // a dryer's row says what dries in it and until when (the open drying tasks of the material world), else its note or status
  const trocknet = useMemo(() => [...trocknende(tasks).values()], [tasks]);
  const ersterTrockner = devices.find((d) => d.kind === 'trockner')?.id;
  const geraetZeile = (d: Device) => (d.kind === 'trockner' ? trocknerZeile(trocknet, spools, d.id, d.id === ersterTrockner, now.getTime()) : undefined) ?? d.notes ?? d.status;
  const maint = devices.flatMap((d) => d.maintenance.filter((m) => !m.done).map((m) => ({ d, m }))).sort((x, y) => x.m.due.localeCompare(y.m.due));
  const live = liveProjects(projects);
  const runningProjects = live.filter((x) => !x.archivedAt);   // a print is planned in a project: the way there, while nothing waits
  const planPrint = () => { const one = runningProjects.length === 1 ? runningProjects[0] : undefined; if (one) { navigate({ world: 'projekte', projectId: one.id }); a.openSheet({ kind: 'neuerDruck', projectId: one.id }); } else navigate({ world: 'projekte' }); };
  const nameOf = (id: string) => devices.find((d) => d.id === id)?.name ?? 'Drucker';

  // A start entered here records the job locally. It never sends a command to a printer.
  // (round 3) every idle printer with a waiting job has its button: blocked = matt with the reason beside it; a warning (maintenance overdue) does not block.
  const starts = printers.flatMap((d) => {
    const slot = queue.find((q) => q.job.printerId === d.id);
    if (!slot || running.some((p) => p.printerId === d.id)) return [];
    const reason = slot.reason ?? (slot.ready ? undefined : 'Noch nicht an der Reihe');
    const knopf = startknopf(slot, dueCount);   // (fix) heavy only for a clean start: a start against a warning is plain, the warning stands beside it
    return [<span key={d.id} className="row druck-start">
      <button className={`btn btn--sm${knopf.primary ? ' btn--primary' : ''}`} disabled={!slot.ready}
        title={slot.ready ? `„${slot.job.name}“: nur in der Werkstatt vermerken` : reason}
        onClick={() => a.startNextPrint(d.id)}><IPlay width={12} height={12} /> {printers.length > 1 ? `${d.name} · ` : ''}{knopf.text}</button>
      {reason ? <span className="xs muted grund" role="status">{reason}</span> : null}
    </span>];
  });
  // statistics (30 days) incl. energy
  const since = now.getTime() - 30 * 86400_000;
  const stats = useMemo(() => druckhistorie(prints, at, { days: 30 }), [prints, at]);
  const statsDa = statistikZeigen(stats);   // (round 3) not drawn until a print was really printed or grams were booked: a first cancelled start draws no zeros
  const statsShown = statsOpen ?? (!(main || liveDev) && statsDa);
  const e30 = energy.filter((e) => new Date(e.at).getTime() >= since);
  const kwhMeasured = e30.filter((e) => e.source === 'messung').reduce((a, e) => a + e.wh, 0) / 1000;
  const kwhNoted = e30.filter((e) => e.source === 'schaetzung').reduce((a, e) => a + e.wh, 0) / 1000;
  // (round 3) the estimate is the one of the print's sheet (print time x power) over the booked prints; with no number at all the line is not drawn
  const kwhEst = Math.max(druckenergie(stats.rows, devices, settings.printerWatts), kwhNoted);
  const kwhBest = kwhMeasured > 0 ? kwhMeasured : kwhEst;
  const energie = [kwhMeasured > 0 ? `${fmtNum(kwhMeasured, 2)} kWh gemessen` : '', kwhEst > 0 ? `≈ ${fmtNum(kwhEst, 2)} kWh aus den Druckzeiten geschätzt` : ''].filter(Boolean);
  const weeks = useMemo(() => Array.from({ length: 8 }, (_, i) => { const t0 = now.getTime() - (8 - i) * 7 * 86400_000, t1 = t0 + 7 * 86400_000; return prints.filter((p) => p.status === 'fertig' && p.finishedAt && new Date(p.finishedAt).getTime() >= t0 && new Date(p.finishedAt).getTime() < t1).length; }), [prints, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const teile = stats.rows.length - stats.counts.abgebrochen;
  // inbox
  const inbox = prints.filter((p) => p.imported || (!p.projectId && p.status === 'fertig'));
  const assigned = prints.filter((p) => p.projectId && p.imported === false);
  const inboxList = inbox.filter((p) => !!p.ignored === (inboxTab === 'ignoriert'));
  const inboxShown = inboxAll ? inboxList : inboxList.slice(0, 1);
  const leerDrucker = !main && !liveDev && !statsDa;   // nothing to show yet: the panel is as tall as its two sentences, the island keeps the room
  const maintMore = maint.slice(2);
  const openDevice = (d: Device) => a.openSheet({ kind: 'geraet', deviceId: d.id });

  return (
    <>
      <Weltkopf title="3D-Druck" sub="Deine Drucker. Immer im Blick." />

      <PanelColumn side="left" top="38%" bottom="10.5%" width="22%">
      <Panel title="Drucker & Geräte" icon={<IPrinter />} delay={60} right={<><button className="btn btn--sm btn--ghost" style={{ fontSize: 11 }} onClick={() => a.openSheet({ kind: 'geraete' })}>verwalten</button><button className="btn btn--icon btn--ghost" style={{ width: 24, height: 24 }} aria-label="Gerät hinzufügen" title="Gerät hinzufügen" onClick={() => a.openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}><IPlus width={14} height={14} /></button></>}>
        {printers.length === 0 && bambu.linked && bambu.devices.length ? <p className="muted small">Aus der Bambu-Cloud. Mit „Übernehmen“ wird daraus ein Gerät deiner Werkstatt (für Wartung, Warteschlange und Eingang).</p> : null}
        {/* (round 3) one call per world: the button stands in the main panel and on the island's sign */}
        {printers.length === 0 && !(bambu.linked && bambu.devices.length) ? <p className="muted small">Noch kein Drucker.</p> : null}
        {printers.map((d) => {
          const job = prints.find((p) => p.printerId === d.id && p.status === 'läuft');
          const bd = bambu.linked ? bambuFor(bambu, d) : undefined; const cloud = bambu.linked && !!(d.bambuId || bd);
          const spaet = d.maintenance.some((m) => ueberfaellig(m, now.getTime()));
          // (round 3) ONE line per printer: what the printer reports where it reports, else the estimate of the app
          // (fix) a print entered in the app keeps its line while the link is down or the printer reports idle; the cloud's word stands behind it
          const busy = isBusy(bd?.live); const wort = cloud ? bambuLine(bd) ?? STATUS_TEXT[bambu.status] : '';
          const quelle = zeilenquelle({ due: !!job?.resultDue, job: !!job, cloud, busy });
          const line = quelle === 'buchen' && job ? `${job.name} · Ergebnis buchen`
            : quelle === 'cloud' ? [wort, !busy && spaet ? 'Wartung fällig' : ''].filter(Boolean).join(' · ')
            : quelle === 'app' && job ? [`${job.name} · ${fmtNum(printProgress(job, now.getTime()) * 100)} % · noch ${fmtDuration(printRemainingMin(job, now.getTime()))}`, wort].filter(Boolean).join(' · ')
            : spaet ? 'Wartung fällig' : [d.status, d.nozzle].filter(Boolean).join(' · ');
          return (
          <div key={d.id} className="item item--click" {...tipp(() => openDevice(d))}>
            <span className="dot" style={{ background: stColor[d.status] }} />
            <div className="grow col" style={{ gap: 1, minWidth: 0 }}><div className="row"><b className="small">{d.name}</b><span className="xs muted ellipsis">{d.model}</span>{settings.defaultPrinterId === d.id ? <span className="pill xs">Standard</span> : null}{cloud && bd?.live ? <span className="xs muted" title="Gemeldet von der Bambu-Cloud">live</span> : null}</div><span className="xs muted ellipsis" title={line}>{line}</span></div>
          </div>
        ); })}
        {bambu.linked ? <BambuNeu b={bambu} /> : null}
        <Druckprobe />
        {others.map((d) => <div key={d.id} className="item item--click" {...tipp(() => openDevice(d))}><span className="dot" style={{ background: stColor[d.status] }} /><div className="grow col" style={{ gap: 1, minWidth: 0 }}><b className="small">{d.name}</b><span className="xs muted ellipsis" title={geraetZeile(d)}>{geraetZeile(d)}</span></div></div>)}
      </Panel>
      {liveDev?.live?.ams?.length || liveDev?.live?.ext ? (
        <Panel title={`AMS · ${liveDev.name}`} icon={<ILayers />} right={<span className="pill xs pill--ok" title="Gemeldet von der Bambu-Cloud">live</span>} delay={120}><BambuAmsFeld d={liveDev} /></Panel>
      ) : ams ? (
        <Panel title={ams.name || 'AMS'} icon={<ILayers />} right={<button className="btn btn--sm btn--ghost" style={{ fontSize: 11 }} onClick={() => a.openSheet({ kind: 'geraet', deviceId: ams.id })}>verwalten</button>} delay={120}>
          <div className="ams">
            {(ams.slots ?? []).map((sl) => { const sp = spools.find((x) => x.id === sl.spoolId); const fill = sp ? Math.min(1, sp.remainingGrams / Math.max(1, sp.initialGrams)) : 0; return (
              <div key={sl.index}>
                <span className="ams-front"><Rollenfront spool={sp ?? LEERES_FACH} /></span>
                <b>{sl.index}</b><span>{sp ? sp.material : 'leer'}</span><span className="muted">{sp ? `${Math.round(fill * 100)} %` : '–'}</span>
              </div>
            ); })}
          </div>
        </Panel>
      ) : null}
      </PanelColumn>


      <Panel strong className={`panel--haupt druck-haupt${leerDrucker ? ' druck-haupt--leer' : ''}${faellig ? ' druck-haupt--faellig' : ''}`} style={{ left: '27%', top: leerDrucker ? 'auto' : '60%', bottom: '10.5%', width: '43.5%' }} delay={100}
        foot={main ? <>
          {/* (round 3) the button gets heavy only when the print needs the person; cancelling a print lives in its sheet */}
          <button className={`btn btn--sm druck-oeffnen${buchen ? ' btn--primary' : ''}`} onClick={() => a.openSheet({ kind: 'druck', printId: main.id })}>{buchen ? 'Ergebnis buchen' : 'Druck ansehen'}</button>
          {running.filter((p) => p.id !== main.id).map((p) => (p.resultDue
            ? <button key={p.id} className="btn btn--sm btn--primary" onClick={() => a.openSheet({ kind: 'druck', printId: p.id })}>{nameOf(p.printerId)} · Ergebnis buchen</button>
            : <button key={p.id} className="btn btn--sm" onClick={() => setPick({ id: p.id, due: dueCount })}>{nameOf(p.printerId)} zeigen</button>))}
          {starts}
        </> : printers.length === 0 ? (liveDev ? undefined :
          <button className="btn btn--sm btn--primary" onClick={() => a.openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}>
            <IPlus width={12} height={12} /> Drucker anlegen
          </button>) : starts.length ? starts : runningProjects.length === 0 ?
          <button className="btn btn--sm btn--primary" onClick={() => a.openSheet({ kind: 'projektForm' })}>
            <IPlus width={12} height={12} /> Neues Projekt
          </button> :
          <button className="btn btn--sm btn--primary" onClick={planPrint}>
            <IPlus width={12} height={12} /> {runningProjects.length === 1 ? 'Druck planen' : 'Druck im Projekt planen'}
          </button>}>
        {main ? (<>
          <div className="row" style={{ gap: 16 }}>
            <svg className="druck-ring" width="118" height="118" viewBox="0 0 128 128" style={{ flex: 'none' }} role="img" aria-label={faellig ? 'Zeit abgelaufen' : `${fmtNum(prog * 100)} %, noch ${fmtDuration(restMin)}`}>
              <circle cx="64" cy="64" r={R} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="9" />
              <circle cx="64" cy="64" r={R} fill="none" stroke={faellig ? 'var(--sym-warn, #ffb547)' : 'url(#pg)'} strokeWidth="9" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - prog)} transform="rotate(-90 64 64)" style={{ transition: 'stroke-dashoffset 1s linear' }} />
              <defs><linearGradient id="pg" x1="0" x2="1"><stop offset="0" stopColor="#7cc6ff" /><stop offset="1" stopColor="#4ccf7a" /></linearGradient></defs>
              <text x="64" y="60" textAnchor="middle" fontSize="22" fontWeight="600" fill="currentColor">{fmtNum(prog * 100)} %</text>
              <text x="64" y="78" textAnchor="middle" fontSize="10" fill="currentColor" opacity=".7">{faellig ? 'Zeit abgelaufen' : `noch ${fmtDuration(restMin)}`}</text>
            </svg>
            <div className="col grow" style={{ gap: 6, minWidth: 0 }}>
              <div><div className="row" style={{ gap: 8 }}><h2 className="ellipsis" style={{ fontSize: 18 }}>{main.name}</h2>{faellig ? <span className="pill pill--warn xs">wartet auf Ergebnis</span> : liveRun ? <span className="pill pill--ok xs" title="Fortschritt und Restzeit meldet der Drucker">live</span> : null}</div><span className="small muted">{projects.find((p) => p.id === main.projectId)?.name ?? 'ohne Projekt'} · {mainDev?.name ?? 'Drucker'}</span></div>
              <div className="row small" style={{ gap: 8 }}><span className="swatch" style={{ background: mainSpool?.colorHex ?? '#888', width: 18, height: 18 }} /><span className="grow">{mainSpool?.label ?? 'Rolle unbekannt'}</span><span className="muted">{fmtGrams(main.gramsPlanned * prog)} / {fmtGrams(main.gramsPlanned)}</span></div>
              <div className="flow"><i /></div>
              <div className="row xs muted" style={{ gap: 12 }}><span>Start {main.startedAt ? relTime(main.startedAt, now.getTime()) : '–'}</span><span>≈ {fmtNum(((main.estimatedMinutes / 60) * (mainDev?.wattage ?? settings.printerWatts)) / 1000, 2)} kWh (Schätzung)</span>{liveRun || faellig ? null : <span>Fortschritt aus der geschätzten Druckzeit</span>}</div>
            </div>
          </div>
          {mainLive?.live && !statsShown ? <BambuWerte l={mainLive.live} /> : null}
        </>) : liveDev ? <><BambuKarte b={bambu} d={liveDev} />{statsShown ? null : <BambuWerte l={liveDev.live} />}</> : <><h2 style={{ fontSize: 18 }}>{printers.length === 0 ? 'Richte deine Druckecke ein' : 'Kein Druck läuft'}</h2><p className="small muted">{printers.length === 0 ? 'Leg zuerst deinen Drucker an. Danach kannst du aus jedem Projekt heraus Drucke planen, die hier in der Warteschlange erscheinen.' : queue.length ? `${queue.length} in der Warteschlange.` : runningProjects.length === 0 ? 'Ein Druck gehört zu einem Projekt. Leg zuerst ein Projekt an, daraus planst du deinen Druck.' : 'Plane einen Druck aus einem Projekt heraus: Projekt öffnen, dann „Neuen Druck planen“.'}</p></>}
        {printers.length > 0 && statsDa ? (
          <div className="druck-stats">
            <button className="druck-stats__kopf" aria-expanded={statsShown} onClick={() => setStatsOpen(!statsShown)}><IBolt width={14} height={14} className="muted" /><b className="small">Statistiken (30 Tage)</b><IDown width={13} height={13} className="druck-stats__pfeil" />{statsShown && (mainLive?.live || (!main && liveDev?.live)) ? <span className="xs muted">statt der Druckerwerte</span> : null}</button>
            {statsShown ? <><div className="druck-stats__row">
              <Stat value={teile} label={teile === 1 ? 'Gedrucktes Teil' : 'Gedruckte Teile'} />
              <Stat value={fmtDuration(stats.minutes)} label="Druckzeit" />
              <Stat value={stats.measured ? fmtGrams(stats.grams) : '–'} label="Material erfasst" />
              <Stat value={stats.success !== undefined ? stats.success + ' %' : '–'} label="Erfolgsquote" />
              <div className="bars" style={{ height: 36 }} title="Fertige Drucke je Woche, letzte acht Wochen">{weeks.map((n, i) => <div key={i}><i style={{ height: `${Math.max(3, (n / Math.max(1, ...weeks)) * 28)}px` }} /><span>W{i + 1}</span></div>)}</div>
            </div>
            {energie.length ? <span className="xs muted">Energie: {energie.join(' · ')} · ≈ {fmtEur(kwhBest * settings.pricePerKwh)}</span> : null}</> : null}
          </div>
        ) : null}
      </Panel>

      {/* (round 3) the plan takes the room the two small panels leave; those two are not drawn while they have nothing to say */}
      <PanelColumn side="right" top="38%" bottom="10.5%" width="24%">
      <Panel title="Druckplan" className="dp-panel" icon={<IList />} delay={140}>
        <Druckplan now={now} plan={plan} />
      </Panel>

      {maint.length ? (
      <Panel title="Wartung & Status" className="druck-fest" icon={<IWrench />} delay={200}>
        {maint.slice(0, 2).map(({ d, m }) => { const seit = d.kind === 'drucker' ? seitText(seitWartung(m, d.maintenance, prints, d.id, now.getTime())) : undefined; return <div key={m.id} {...weich(m.id, () => !useStore.getState().devices.some((x) => x.maintenance.some((y) => y.id === m.id && !y.done)))} className="row small" title={seit}><Check on={m.done} label={`${d.name}: ${m.title}: als erledigt markieren`} onClick={() => a.toggleMaintenance(d.id, m.id)} /><span className="grow ellipsis">{d.name}: {m.title}</span>{ueberfaellig(m, now.getTime()) ? <span className="pill pill--warn xs">überfällig</span> : <span className="xs muted">{relTime(m.due, now.getTime())}</span>}</div>; })}
        {maintMore.length ? <button className="link xs druck-mehr" onClick={() => (maintMore.every((x) => x.d.id === maintMore[0].d.id) ? openDevice(maintMore[0].d) : a.openSheet({ kind: 'geraete' }))}>und {maintMore.length === 1 ? 'ein weiterer Punkt' : `${fmtNum(maintMore.length)} weitere`}</button> : null}
      </Panel>
      ) : null}
      {inbox.length || assigned.length ? (
      <Panel title="Eingang" className="druck-fest" icon={<IDownload />} right={<div className="tabs" style={{ padding: 2 }}>{INBOX_TABS.map((t) => <button key={t} aria-pressed={inboxTab === t} className={inboxTab === t ? 'on' : ''} style={{ padding: '2px 8px' }} onClick={() => setInboxTab(t)}>{t === 'neu' ? `Neu ${inbox.filter((p) => !p.ignored).length}` : t === 'zugeordnet' ? 'Zugeordnet' : `Ignoriert ${inbox.filter((p) => p.ignored).length}`}</button>)}</div>} delay={280}>
        {inboxTab === 'zugeordnet' ? (assigned.length === 0 ? <p className="muted small">Noch nichts zugeordnet.</p> : <>{assigned.slice(0, 2).map((p) => <div key={p.id} className="row small"><span className="dot" style={{ background: 'var(--sym-ok, #4ccf7a)' }} /><span className="grow ellipsis">{p.name}</span><span className="xs muted ellipsis">{projects.find((x) => x.id === p.projectId)?.name}</span></div>)}{assigned.length > 2 ? <span className="xs muted">und {fmtNum(assigned.length - 2)} weitere in ihren Projekten</span> : null}</>)
          : inboxList.length === 0 ? <p className="muted small">{inboxTab === 'neu' ? 'Keine neuen Drucke ohne Projekt.' : 'Nichts ignoriert.'}</p>
          : <>{inboxShown.map((p) => <Eingangszeile key={p.id} p={p} projects={runningProjects} prints={prints} devices={devices} now={now.getTime()} />)}
            {inboxList.length > 1 ? <button className="link xs druck-mehr" aria-expanded={inboxAll} onClick={() => setInboxAll(!inboxAll)}>{inboxAll ? 'weniger zeigen' : inboxList.length === 2 ? 'und ein weiterer Druck' : `und ${fmtNum(inboxList.length - 1)} weitere Drucke`}</button> : null}</>}
      </Panel>
      ) : null}
      </PanelColumn>

      <Spruchfeld />
    </>
  );
}
