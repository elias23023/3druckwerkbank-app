import { laeufe, ueberfaellig } from '../lib/tagwerk';
import { useMemo, useState } from 'react';
import { Druckprobe } from '../ui/Druckprobe';
import { Druckplan } from '../ui/Druckplan';
import { druckenergie, druckhistorie, druckplan, hauptdruck, hauptstand, statistikZeigen, trocknerZeile, zeilenquelle } from '../lib/druckplan';
import { trocknende } from '../lib/material';
import { Rollenfront } from '../ui/Filamentrolle';
import { seitText, seitWartung } from '../lib/wartungsplan';
import { tipp } from '../ui/tipp';
import { useBambu, bambuLine, bambuFor, bambuPhase, isBusy, STATUS_TEXT, type BambuDevice } from '../lib/bambu';
import { BambuKarte, BambuWerte, BambuAmsFeld, BambuNeu } from '../ui/BambuLive';
import { Druckuhr } from '../ui/Messing';
import { Druckerbank } from '../ui/Druckerbank';
import { aufDerBank, gewaehlterPlatz, werkbank, type Platz } from '../lib/werkbank';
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
      <span className="xs muted ellipsis">{[devices.find((d) => d.id === p.printerId)?.name, fmtDuration(p.estimatedMinutes), fmtGrams(p.gramsUsed ?? p.gramsPlanned), wann ? relTime(wann, Math.max(now, Date.now())) : ''].filter(Boolean).join(' · ')}</span>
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
  const now = useNow(10_000);   // (Runde 3, T9) percent and rest time of a print move every ten seconds (the full minute is one of the steps); it was every second
  const { devices, prints, spools, projects, settings, energy, tasks } = useStore(useShallow((s) => ({ devices: s.devices, prints: s.prints, spools: s.spools, projects: s.projects, settings: s.settings, energy: s.energy ?? [], tasks: s.tasks })));
  const a = useStore(useShallow((s) => ({ openSheet: s.openSheet, startNextPrint: s.startNextPrint, toggleMaintenance: s.toggleMaintenance })));
  const [inboxTab, setInboxTab] = useState<InboxTab>('neu');
  const [inboxAll, setInboxAll] = useState(false);
  const printers = devices.filter((d) => d.kind === 'drucker');
  const bambu = useBambu();
  const running = prints.filter((p) => p.status === 'läuft');
  const minute = Math.floor(now.getTime() / 60_000);
  const at = useMemo(() => Date.now(), [minute, prints, devices, spools]);
  const plan = useMemo(() => druckplan({ devices, prints, spools, laeufe: laeufe({ devices, prints }, at, bambu.linked ? bambu.devices : []) }, at), [devices, prints, spools, at, bambu.linked, bambu.devices]);
  const queue = plan.queue;
  // (round 3) the world follows the print that needs the person: a result that is due comes before a print that still runs.
  // A pick by hand holds until another result falls due.
  // (round 3c) from two printers on they stand side by side (src/ui/Druckerbank.tsx) and the pick is a printer
  const [pick, setPick] = useState<{ id: string; due: number } | undefined>();
  // (11.12., design check: "3D-Druck is overloaded") while a print is shown, the statistics wait behind their heading; undefined = follow that rule
  const [statsOpen, setStatsOpen] = useState<boolean | undefined>();
  const dueCount = running.filter((p) => p.resultDue).length;
  const alle = useMemo(() => werkbank({ devices, prints }, queue, now.getTime(), bambu.linked ? bambu.devices : []), [devices, prints, queue, now, bambu.linked, bambu.devices]);
  const bank = printers.length > 1; const platz = bank ? gewaehlterPlatz(alle, settings.defaultPrinterId, pick && pick.due >= dueCount ? pick.id : undefined) : undefined;
  const { zeigen, rest: bankRest } = aufDerBank(alle, platz?.id);
  const main = hauptdruck(platz ? running.filter((p) => p.printerId === platz.id) : running, settings.defaultPrinterId);
  const mainSpool = main ? spools.find((sp) => sp.id === main.spoolId) : undefined;
  const mainDev = devices.find((d) => d.id === (main?.printerId ?? platz?.id));
  // the printer whose live state (Bambu cloud) this world shows: the one of the running print, else the standard printer, else whichever prints or reports
  const mainLive = bambu.linked ? bambuFor(bambu, mainDev) : undefined;
  const liveDev = platz ? mainLive : bambu.linked ? mainLive ?? bambuFor(bambu, devices.find((d) => d.id === settings.defaultPrinterId)) ?? bambu.devices.find((x) => isBusy(x.live)) ?? bambu.devices.find((x) => x.live) ?? bambu.devices[0] : undefined;
  // (round 3) where the printer itself reports, ring, percent and rest are its numbers; the estimate from the print time only without it
  const lv = mainLive?.live; const liveRun = !!main && !!lv && isBusy(lv) && typeof lv.percent === 'number';
  // (fix) ring and pill keep the printer's numbers, the call follows the print: sign, plan and button all say "Ergebnis buchen"
  const { faellig, buchen } = hauptstand(!!main?.resultDue, liveRun);
  const prog = !main ? 0 : liveRun ? Math.min(1, Math.max(0, (lv?.percent ?? 0) / 100)) : printProgress(main, now.getTime());
  const restMin = !main ? 0 : liveRun && typeof lv?.remainingMin === 'number' ? lv.remainingMin : printRemainingMin(main, now.getTime());
  const amsAll = devices.filter((d) => d.kind === 'ams');
  // (round 3c) a printer without an AMS leaves the field to the one that has one: choosing a tile must not swap the column on the left
  const hatFaecher = (x?: BambuDevice) => !!(x?.live?.ams?.length || x?.live?.ext);
  const amsLive = !bambu.linked || hatFaecher(liveDev) ? liveDev : bank ? printers.map((d) => bambuFor(bambu, d)).find(hatFaecher) : liveDev;
  const ams = amsAll.find((d) => d.parentId && d.parentId === (main?.printerId ?? platz?.id ?? settings.defaultPrinterId)) ?? amsAll[0];
  const others = devices.filter((d) => d.kind === 'trockner' || (d.kind === 'ams' && d.id !== ams?.id));
  // a dryer's row says what dries in it and until when (the open drying tasks of the material world), else its note or status
  const trocknet = useMemo(() => [...trocknende(tasks).values()], [tasks]);
  const ersterTrockner = devices.find((d) => d.kind === 'trockner')?.id;
  const geraetZeile = (d: Device) => (d.kind === 'trockner' ? trocknerZeile(trocknet, spools, d.id, d.id === ersterTrockner, now.getTime()) : undefined) ?? d.notes ?? d.status;
  const maint = devices.flatMap((d) => d.maintenance.filter((m) => !m.done).map((m) => ({ d, m }))).sort((x, y) => x.m.due.localeCompare(y.m.due));
  const live = liveProjects(projects);
  const runningProjects = live.filter((x) => !x.archivedAt);   // a print is planned in a project: the way there, while nothing waits
  const planPrint = () => { const one = runningProjects.length === 1 ? runningProjects[0] : undefined; if (one) { navigate({ world: 'projekte', projectId: one.id }); a.openSheet({ kind: 'neuerDruck', projectId: one.id }); } else navigate({ world: 'projekte' }); };
  // The ONE thing to do at a printer (src/lib/werkbank.ts). A start entered here records the job locally, it never sends a command
  // to a printer; blocked = the reason stands in the tile and the button leads to the print; a warning does not block.
  const ohneProjekt = runningProjects.length === 0;
  const tun = (p: Platz) => {
    if (p.tat === 'start') a.startNextPrint(p.id);
    else if (p.tat === 'geraet') a.openSheet({ kind: 'geraet', deviceId: p.id });
    else if (p.tat === 'planen') { if (ohneProjekt) a.openSheet({ kind: 'projektForm' }); else planPrint(); }
    else if (p.printId) a.openSheet({ kind: 'druck', printId: p.printId });
  };
  const planText = ohneProjekt ? 'Neues Projekt' : 'Druck planen';
  const next = main || !queue.length ? undefined : queue.find((q) => q.job.printerId === (platz?.id ?? printers[0]?.id))?.job;
  const nextSpool = next ? spools.find((sp) => sp.id === next.spoolId) : undefined;
  // statistics (30 days) incl. energy
  const since = now.getTime() - 30 * 86400_000;
  const stats = useMemo(() => druckhistorie(prints, at, { days: 30 }), [prints, at]);
  const statsDa = statistikZeigen(stats);   // (round 3) not drawn until a print was really printed or grams were booked: a first cancelled start draws no zeros
  const statsShown = statsOpen ?? (!(bank ? running.length || bambu.linked : main || liveDev) && statsDa);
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
  const leerDrucker = printers.length === 0 && !liveDev;   // no printer yet: two sentences and the way to the first one
  const maintMore = maint.slice(2);
  const openDevice = (d: Device) => a.openSheet({ kind: 'geraet', deviceId: d.id });
  const werte = mainLive?.live ?? (main ? undefined : liveDev?.live) ?? undefined;   // the live values that belong to what is shown
  const einer = !bank && !main ? alle[0] : undefined;   // the one printer while the app has no running print for it
  const einerKnopf = einer ? <button className={`btn btn--sm${einer.primary || (einer.tat === 'planen' && ohneProjekt) ? ' btn--primary' : ''}`} onClick={() => tun(einer)}>{einer.tat === 'start' ? <IPlay width={12} height={12} /> : einer.tat === 'planen' ? <IPlus width={12} height={12} /> : null} {einer.tat === 'planen' ? planText : einer.knopf}</button> : null;
  const karte = !main && !bank && liveDev && (isBusy(liveDev.live) || liveDev.live?.state === 'FINISH' || printers.length === 0) ? liveDev : undefined;   // the printer reports more than the app knows: its own card
  const kwh = (p: PrintJob) => `≈ ${fmtNum(((p.estimatedMinutes / 60) * (mainDev?.wattage ?? settings.printerWatts)) / 1000, 2)} kWh`;
  const statsKopf = printers.length > 0 && statsDa ? <button className="druck-stats__kopf" aria-expanded={statsShown} onClick={() => setStatsOpen(!statsShown)}><IBolt width={14} height={14} className="muted" /><b className="small">Statistiken (30 Tage)</b><IDown width={13} height={13} className="druck-stats__pfeil" /></button> : null;
  const statistik = statsShown ? <div className="druck-stats__inhalt"><div className="druck-stats__row">
    <Stat value={teile} label={teile === 1 ? 'Gedrucktes Teil' : 'Gedruckte Teile'} />
    <Stat value={fmtDuration(stats.minutes)} label="Druckzeit" />
    <Stat value={stats.measured ? fmtGrams(stats.grams) : '–'} label="Material erfasst" />
    <Stat value={stats.success !== undefined ? stats.success + ' %' : '–'} label="Erfolgsquote" />
    <div className="bars" style={{ height: 36 }} title="Fertige Drucke je Woche, letzte acht Wochen">{weeks.map((n, i) => <div key={i}><i style={{ height: `${Math.max(3, (n / Math.max(1, ...weeks)) * 28)}px` }} /><span>W{i + 1}</span></div>)}</div>
  </div>
  {energie.length ? <span className="xs muted">Energie: {energie.join(' · ')} · ≈ {fmtEur(kwhBest * settings.pricePerKwh)}</span> : null}</div> : null;
  // what belongs to the chosen printer of the bench: spool and amount, then what the print or the printer says of itself
  const rolle = main ? mainSpool : nextSpool;
  const fakten = !platz ? [] : [
    main ? `${fmtGrams(main.gramsPlanned * prog)} / ${fmtGrams(main.gramsPlanned)}` : next ? fmtGrams(next.gramsPlanned) : '',
    projects.find((p) => p.id === (main ?? next)?.projectId)?.name ?? '',
    main?.startedAt ? `Start ${relTime(main.startedAt)}` : '',
    isBusy(werte) ? [werte?.stage ? bambuPhase(werte) : '', werte?.layer !== undefined && werte.layers ? `Schicht ${werte.layer} / ${werte.layers}` : ''].filter(Boolean).join(' · ') : '',
    main ?? next ? kwh((main ?? next) as PrintJob) : '',
    main || next ? '' : [mainDev?.model, mainDev?.nozzle, mainDev?.location].filter(Boolean).join(' · '),
  ].filter(Boolean);

  return (
    <>
      <Weltkopf title="3D-Druck" sub="Deine Drucker. Immer im Blick." />

      <PanelColumn side="left" top="36.5%" bottom="2.5%" width="22%">
      <Panel title="Drucker & Geräte" className={printers.length > 3 ? 'druck-geraete--viele' : undefined} icon={<IPrinter />} delay={60} right={<><button className="btn btn--sm btn--ghost" style={{ fontSize: 12 }} onClick={() => a.openSheet({ kind: 'geraete' })}>verwalten</button><button className="btn btn--icon btn--ghost" style={{ width: 24, height: 24 }} aria-label="Gerät hinzufügen" title="Gerät hinzufügen" onClick={() => a.openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}><IPlus width={14} height={14} /></button></>}>
        {printers.length === 0 && bambu.linked && bambu.devices.length ? <p className="muted small">Aus der Bambu-Cloud. Mit „Übernehmen“ wird daraus ein Gerät deiner Werkstatt (für Wartung, Warteschlange und Eingang).</p> : null}
        {/* (round 3) one call per world: the button stands in the main panel and on the island's sign */}
        {printers.length === 0 && !(bambu.linked && bambu.devices.length) ? <p className="muted small">Noch kein Drucker.</p> : null}
        {printers.map((d) => {
          const job = prints.find((p) => p.printerId === d.id && p.status === 'läuft');
          const bd = bambu.linked ? bambuFor(bambu, d) : undefined; const cloud = bambu.linked && !!(d.bambuId || bd);
          const spaet = d.maintenance.some((m) => ueberfaellig(m, now.getTime()));
          // (round 3c) the bench says what a printer does: here a printer is one line, with a second one only for what stands nowhere
          // else (the link to the cloud is down) or for a printer that found no place on the bench
          const busy = isBusy(bd?.live); const wort = cloud ? bambuLine(bd) ?? STATUS_TEXT[bambu.status] : '';
          const quelle = zeilenquelle({ due: !!job?.resultDue, job: !!job, cloud, busy });
          const line = [zeigen.some((p) => p.id === d.id) ? (cloud && bambu.status !== 'verbunden' ? `Bambu-Cloud: ${STATUS_TEXT[bambu.status]}` : '')
            : quelle === 'buchen' && job ? `${job.name} · Ergebnis buchen` : quelle === 'cloud' ? wort
            : quelle === 'app' && job ? `${job.name} · ${fmtNum(printProgress(job, now.getTime()) * 100)} % · noch ${fmtDuration(printRemainingMin(job, now.getTime()))}`
            : spaet ? 'Wartung fällig' : [d.status, d.nozzle].filter(Boolean).join(' · ')].filter(Boolean).join(' · ');
          return (
          <div key={d.id} className="item item--click" {...tipp(() => openDevice(d))}>
            <span className="dot" style={{ background: stColor[d.status] }} />
            <div className="grow col" style={{ gap: 1, minWidth: 0 }}><div className="row"><b className="small">{d.name}</b><span className="xs muted ellipsis">{d.model}</span>{settings.defaultPrinterId === d.id ? <span className="pill xs">Standard</span> : null}</div>{line ? <span className="xs muted ellipsis" title={line}>{line}</span> : null}</div>
          </div>
        ); })}
        {bambu.linked ? <BambuNeu b={bambu} /> : null}
        <Druckprobe />
        {others.map((d) => <div key={d.id} className="item item--click" {...tipp(() => openDevice(d))}><span className="dot" style={{ background: stColor[d.status] }} /><div className="grow col" style={{ gap: 1, minWidth: 0 }}><b className="small">{d.name}</b><span className="xs muted ellipsis" title={geraetZeile(d)}>{geraetZeile(d)}</span></div></div>)}
      </Panel>
      {amsLive && hatFaecher(amsLive) ? (
        <Panel title={`AMS · ${amsLive.name}`} icon={<ILayers />} right={<span className="pill xs pill--ok" title="Gemeldet von der Bambu-Cloud">live</span>} delay={120}><BambuAmsFeld d={amsLive} /></Panel>
      ) : ams ? (
        <Panel title={ams.name || 'AMS'} icon={<ILayers />} right={<button className="btn btn--sm btn--ghost" style={{ fontSize: 12 }} onClick={() => a.openSheet({ kind: 'geraet', deviceId: ams.id })}>verwalten</button>} delay={120}>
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


      {/* (round 3c) as tall as what it says, from a fixed top edge: no empty half with one idle printer, nothing moves when a tile is chosen */}
      <Panel strong className={`panel--haupt druck-haupt${leerDrucker ? ' druck-haupt--leer' : ''}${faellig ? ' druck-haupt--faellig' : ''}`} style={{ left: '27%', top: leerDrucker ? 'auto' : '58%', bottom: leerDrucker ? '10.5%' : 'auto', maxHeight: '31.5%', width: '43.5%' }} delay={100}
        foot={leerDrucker ? <button className="btn btn--sm btn--primary" onClick={() => a.openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}><IPlus width={12} height={12} /> Drucker anlegen</button> : undefined}>
        {bank ? (
          <Druckerbank plaetze={zeigen.map((p) => (p.tat === 'planen' && ohneProjekt ? { ...p, knopf: planText } : p))} wahl={platz?.id} rest={bankRest} onWahl={(id) => setPick({ id, due: dueCount })} onTat={tun} onRest={() => a.openSheet({ kind: 'geraete' })}>
            <div className="bank__detail">
              {rolle ? <span className="bank__rolle"><span className="swatch" style={{ background: rolle.colorHex }} /><b className="ellipsis">{rolle.label}</b></span> : null}
              <span className="xs muted bank__fakten">{fakten.map((f, i) => <span key={i}>{f}</span>)}</span>
              {statsKopf}
            </div>
            {statistik ?? (werte ? <BambuWerte l={werte} /> : null)}
          </Druckerbank>
        ) : main ? (
          <div className="row druck-einer">
            {/* (Runde 3, T9) the ring moves in whole percents, like its text: fed with every tick its transition never came to rest */}
            <div className="mi-halter"><Druckuhr pct={prog * 100} ton={faellig ? 'faellig' : 'lauf'} zeile={faellig ? 'Zeit ist um' : `noch ${fmtDuration(restMin).replace(/(h \d\d) min$/, '$1')}`} label={faellig ? 'Zeit abgelaufen' : `${fmtNum(prog * 100)} %, noch ${fmtDuration(restMin)}`} /></div>
            <div className="col grow" style={{ gap: 6, minWidth: 0 }}>
              <div className="druck-einer__kopf"><div className="grow" style={{ minWidth: 0 }}><div className="row" style={{ gap: 8 }}><h2 className="ellipsis" style={{ fontSize: 18 }}>{main.name}</h2>{faellig ? <span className="pill pill--warn xs">wartet auf Ergebnis</span> : liveRun ? <span className="pill pill--ok xs" title="Fortschritt und Restzeit meldet der Drucker">live</span> : null}</div><span className="small muted">{projects.find((p) => p.id === main.projectId)?.name ?? 'ohne Projekt'} · {mainDev?.name ?? 'Drucker'}</span></div>
                {/* (round 3) the button gets heavy only when the print needs the person; cancelling a print lives in its sheet */}
                <button className={`btn btn--sm druck-oeffnen${buchen ? ' btn--primary' : ''}`} onClick={() => a.openSheet({ kind: 'druck', printId: main.id })}>{buchen ? 'Ergebnis buchen' : 'Druck ansehen'}</button></div>
              <div className="row small" style={{ gap: 8 }}><span className="swatch" style={{ background: mainSpool?.colorHex ?? '#888', width: 18, height: 18 }} /><span className="grow">{mainSpool?.label ?? 'Rolle unbekannt'}</span><span className="muted">{fmtGrams(main.gramsPlanned * prog)} / {fmtGrams(main.gramsPlanned)}</span></div>
              <div className="flow"><i /></div>
              <div className="row xs muted" style={{ gap: 12 }}><span>Start {main.startedAt ? relTime(main.startedAt) : '–'}</span><span>{kwh(main)} (Schätzung)</span>{liveRun || faellig ? null : <span>Fortschritt aus der geschätzten Druckzeit</span>}</div>
            </div>
          </div>
        ) : karte ? <div className="druck-einer__kopf"><div className="grow" style={{ minWidth: 0 }}><BambuKarte b={bambu} d={karte} /></div>{einerKnopf}</div> : einer ? (
          <div className="row druck-einer">
            <div className="mi-halter"><Druckuhr pct={einer.pct ?? 0} ton={einer.ton} wort={einer.wort} /></div>
            <div className="col grow" style={{ gap: 6, minWidth: 0 }}>
              <div className="druck-einer__kopf"><div className="grow" style={{ minWidth: 0 }}><h2 className="ellipsis" style={{ fontSize: 18 }}>{next ? next.name : 'Kein Druck läuft'}</h2><span className="small muted">{(next ? ['Als Nächstes', projects.find((p) => p.id === next.projectId)?.name, einer.name] : [einer.name, mainDev?.model ?? printers[0]?.model, printers[0]?.nozzle]).filter(Boolean).join(' · ')}</span></div>{einerKnopf}</div>
              {next ? <><div className="row small" style={{ gap: 8 }}><span className="swatch" style={{ background: nextSpool?.colorHex ?? '#888', width: 18, height: 18 }} /><span className="grow">{nextSpool?.label ?? 'Keine Rolle zugeordnet'}</span><span className="muted">{fmtGrams(next.gramsPlanned)}</span></div>
                <div className="row xs muted" style={{ gap: 12 }}>{einer.warn ? <span className="druck-grund" role="status">{einer.stand}</span> : null}<span>dauert {fmtDuration(next.estimatedMinutes)}</span><span>{kwh(next)} (Schätzung)</span></div></>
                : <p className="small muted">{ohneProjekt ? 'Ein Druck gehört zu einem Projekt. Leg zuerst ein Projekt an, daraus planst du deinen Druck.' : 'Drucke planst du im Projekt. Hier erscheinen sie, sobald sie warten.'}</p>}
            </div>
          </div>
        ) : <><h2 style={{ fontSize: 18 }}>Richte deine Druckecke ein</h2><p className="small muted">Leg zuerst deinen Drucker an. Danach kannst du aus jedem Projekt heraus Drucke planen, die hier in der Warteschlange erscheinen.</p></>}
        {!bank && werte && !statsShown ? <BambuWerte l={werte} /> : null}
        {!bank && statsKopf ? <div className="druck-stats">{statsKopf}{statistik}</div> : null}
      </Panel>

      {/* (round 3) the plan takes the room the two small panels leave; those two are not drawn while they have nothing to say */}
      <PanelColumn side="right" top="38%" bottom="2.5%" width="24%">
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
