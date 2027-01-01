import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { eingang, passendeProjekte } from '../lib/druckecke';
import { fmtDuration, fmtGrams, relTime, resultLabel } from '../lib/format';
import { useNow } from '../lib/time';
import { liveProjects, useStore } from '../store';
import type { Device, PrintJob } from '../types';
import { weich } from '../ui/gehen';
import { IDownload } from '../ui/Icons';
import { Sheet } from '../ui/Sheet';

type Fach = 'neu' | 'zugeordnet' | 'ignoriert';

/** Where a print from outside belongs: ONE select (the likely projects first), which only chooses, and two buttons, the first one named after the choice. Used in the inbox and in the sheet of the print itself (src/forms/DruckSheet.tsx). */
export function Eingangstaten({ p }: { p: PrintJob }) {
  const a = useStore(useShallow((s) => ({ projects: s.projects, prints: s.prints, assignPrint: s.assignPrint, ignorePrint: s.ignorePrint, projectFromPrint: s.projectFromPrint })));
  const projects = liveProjects(a.projects).filter((x) => !x.archivedAt), passt = passendeProjekte(p, projects, a.prints), rest = projects.filter((x) => !passt.includes(x));
  const [wahl, setWahl] = useState(''), ziel = projects.some((x) => x.id === wahl) ? wahl : '';
  return (
    <div className="row eingang__taten">
      {projects.length ? <select className="select" data-sofort value={ziel} aria-label={`„${p.name}“ einem Projekt zuordnen`} onChange={(e) => setWahl(e.target.value)}>
        <option value="">Projekt wählen …</option>
        {passt.length ? <optgroup label="Passt wohl zu">{passt.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup> : null}
        {rest.length ? <optgroup label={passt.length ? 'Andere Projekte' : 'Projekte'}>{rest.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup> : null}
      </select> : null}
      <button className={`btn btn--sm${ziel ? ' btn--primary' : ''}`} onClick={() => (ziel ? a.assignPrint(p.id, ziel) : a.projectFromPrint(p.id))}>{ziel ? 'Zuordnen' : 'Neues Projekt'}</button>
      <button className="btn btn--sm btn--ghost" onClick={() => a.ignorePrint(p.id, !p.ignored)}>{p.ignored ? 'Zurückholen' : 'Ignorieren'}</button>
    </div>
  );
}

/** One print of the inbox: name and result, what is known of it, and what to do with it. */
function Eingangszeile({ p, devices, now }: { p: PrintJob; devices: Device[]; now: number }) {
  const wann = p.finishedAt ?? p.startedAt;
  return (
    <div {...weich(p.id)} className="eingang__zeile">
      <div className="row"><b className="grow ellipsis" title={p.name}>{p.name}</b><span className={`pill xs ${p.result === 'erfolg' ? 'pill--ok' : 'pill--warn'}`}>{resultLabel(p.result) || 'ohne Ergebnis'}</span></div>
      <span className="small muted">{[devices.find((d) => d.id === p.printerId)?.name, fmtDuration(p.estimatedMinutes), fmtGrams(p.gramsUsed ?? p.gramsPlanned), wann ? relTime(wann, now) : ''].filter(Boolean).join(' · ')}</span>
      <Eingangstaten p={p} />
    </div>
  );
}

/** The inbox as a sheet: the world 3D-Druck shows one line, and only while something waits in it. Everything here is written at once. */
export function EingangSheet() {
  const { prints, projects, devices, closeSheet } = useStore(useShallow((s) => ({ prints: s.prints, projects: s.projects, devices: s.devices, closeSheet: s.closeSheet })));
  const now = Math.max(useNow('minute').getTime(), Date.now());
  const [fach, setFach] = useState<Fach>('neu');
  const e = eingang(prints), liste = fach === 'neu' ? e.neu : e.ignoriert;
  const name = (id?: string) => projects.find((x) => x.id === id)?.name ?? 'Projekt entfernt';
  return (
    <Sheet title="Eingang" icon={<IDownload />} sofort onClose={closeSheet}>
      <p className="muted small">Drucke, die von außen kamen. Ordne sie einem Projekt zu, dann stehen Zeit und Material dort.</p>
      <div className="tabs eingang__tabs" role="group" aria-label="Eingang">
        {([['neu', `Neu ${e.neu.length}`], ['zugeordnet', 'Zugeordnet'], ['ignoriert', `Ignoriert ${e.ignoriert.length}`]] as [Fach, string][]).map(([k, l]) => <button key={k} type="button" aria-pressed={fach === k} className={fach === k ? 'on' : ''} onClick={() => setFach(k)}>{l}</button>)}
      </div>
      <div className="eingang tab-ruhe">
        {fach === 'zugeordnet'
          ? e.zugeordnet.length ? e.zugeordnet.slice(0, 12).map((p) => <div key={p.id} className="row eingang__fertig"><span className="grow ellipsis">{p.name}</span><span className="small muted ellipsis">{name(p.projectId)}</span></div>) : <p className="muted">Noch nichts zugeordnet.</p>
          : liste.length ? liste.map((p) => <Eingangszeile key={p.id} p={p} devices={devices} now={now} />)
          : <p className="muted">{fach === 'neu' ? 'Alles zugeordnet. Hier wartet nichts mehr.' : 'Nichts ignoriert.'}</p>}
      </div>
    </Sheet>
  );
}
