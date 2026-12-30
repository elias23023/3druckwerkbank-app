import { memo, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { druckhistorie, druckplan, fensterText, type Druckfenster, type Druckfolge, type Ergebnis } from '../lib/druckplan';
import { fmtDate, fmtDuration, fmtGrams, mehr } from '../lib/format';
import { navigate } from '../router';
import { useStore } from '../store';
import type { Device, PrintJob } from '../types';
import { Seg } from './Glass';
import { IDown, IGear, IUp, IX } from './Icons';
import { leer, weich } from './gehen';

const reasons = ['Material fehlt', 'Drucker belegt', 'Wartung überfällig', 'Werkzeug fehlt', 'Wetter / PV abwarten', 'Komplexität', 'Eigener Grund'];
const labels: Record<Ergebnis, string> = {
  erfolg: 'Erfolg', fehldruck: 'Fehldruck', nacharbeit: 'Nacharbeit', abgebrochen: 'Abbruch', offen: 'Ohne Ergebnis',
};
const open = (id: string) => useStore.getState().openSheet({ kind: 'druck', printId: id });

function QueueTools({ job, index, length, filtered }: { job: PrintJob; index: number; length: number; filtered: boolean }) {
  const { movePrint, setWaitReason, cancelPrint } = useStore.getState();
  // (round 3) no browser dialog: the hint "Aus der Warteschlange entfernt · Rückgängig" is the safety (wrap('cancelPrint'))
  const remove = () => cancelPrint(job.id);
  return <div className="dp-tools">
    <select className="select" aria-label="Wartegrund" value={job.waitReason ?? ''}
      onChange={event => setWaitReason(job.id, event.target.value || undefined)}>
      <option value="">Kein Wartegrund</option>
      {job.waitReason && !reasons.includes(job.waitReason) ? <option>{job.waitReason}</option> : null}
      {reasons.map(reason => <option key={reason}>{reason}</option>)}
    </select>
    {!filtered ? <>
      <button className="btn btn--icon" title="Nach vorne" aria-label="Nach vorne" disabled={index === 0}
        onClick={() => movePrint(job.id, -1)}><IUp width={15} height={15} /></button>
      <button className="btn btn--icon" title="Nach hinten" aria-label="Nach hinten" disabled={index === length - 1}
        onClick={() => movePrint(job.id, 1)}><IDown width={15} height={15} /></button>
    </> : null}
    {/* (fix, asked by the booking part) a waiting print is changed in the sheet that planned it: spool, grams, time, printer */}
    {job.projectId ? <button className="btn btn--sm" onClick={() => useStore.getState().openSheet({ kind: 'neuerDruck', projectId: job.projectId as string, aendern: job.id })}>Ändern</button> : null}
    <button className="btn btn--icon btn--danger" title="Aus Warteschlange entfernen" aria-label="Aus Warteschlange entfernen"
      onClick={remove}><IX width={15} height={15} /></button>
    {filtered ? <span>Zum Verschieben „Alle Drucker“ wählen.</span> : null}
  </div>;
}

interface View {
  now: number;
  printerId: string;
  names: Map<string, string>;
}

function Schedule({ plan, now, names, printerId }: View & { plan: Druckfolge }) {
  const [edit, setEdit] = useState('');
  const matches = ({ job }: Druckfenster) => !printerId || job.printerId === printerId;
  const running = plan.running.filter(matches);
  const queue = plan.queue.filter(matches);
  if (!running.length && !queue.length) return <div {...leer()} className="dp-empty">
    <span>{printerId ? 'Für diesen Drucker ist nichts geplant.' : 'Noch kein Druck geplant.'}</span>
    <button className="btn btn--sm" onClick={() => navigate({ world: 'projekte' })}>Zu den Projekten</button>
  </div>;

  const row = ({ job, window, ready, reason }: Druckfenster, index: number) => {
    const active = job.status === 'läuft';
    // (round 3) the reason stands where "Wartet" stood: a row is two lines, so the reason is never the line that gets cut
    const status = reason ?? (active ? 'Läuft' : ready ? 'Bereit' : window ? 'Geplant' : 'Wartet');
    const editing = edit === job.id;
    const tools = 'Reihenfolge und Wartegrund für ' + job.name;
    return <div key={job.id} className="dp-job" data-status={reason ? 'hinweis' : active ? 'aktiv' : 'plan'}
      {...weich(job.id, () => !useStore.getState().prints.some(p => p.id === job.id && (p.status === 'wartend' || p.status === 'läuft')))}>
      <div className="dp-row">
        <button className="dp-details" onClick={() => open(job.id)}>
          <span className="dp-line">
            <b>{window ? fensterText(window, now) : 'Zeit offen'}</b>
            <span className="ellipsis" title={reason}>{names.get(job.printerId) ?? 'Drucker fehlt'} · {reason ? <span className="dp-note">{status}</span> : status}</span>
          </span>
          <span className="dp-line">
            <span className="ellipsis">{job.name}</span>
            <span className="muted">{fmtDuration(job.estimatedMinutes)} · {fmtGrams(job.gramsPlanned)}</span>
          </span>
        </button>
        {!active ? <button className="btn btn--icon" aria-expanded={editing} title={tools} aria-label={tools}
          onClick={() => setEdit(editing ? '' : job.id)}><IGear width={16} height={16} /></button> : null}
      </div>
      {!active && editing ? <QueueTools job={job} index={index} length={queue.length} filtered={!!printerId} /> : null}
    </div>;
  };
  // (round 3) the note stands under the rows: when the room is short, the list scrolls and no job is the line that gets cut;
  // with nothing waiting there is no count to give (it read "0 Drucke in der Warteschlange" over a running print)
  return <>
    <div>{running.map(row)}{queue.map(row)}</div>
    {queue.length ? <span className="dp-caption muted">{mehr(queue.length, 'Druck', 'Drucke')} in der Warteschlange · Schätzung ohne Autostart</span> : null}
  </>;
}

function History({ prints, now, names, printerId }: View & { prints: PrintJob[] }) {
  const [days, setDays] = useState(30);
  const [result, setResult] = useState<Ergebnis | ''>('');
  const [limit, setLimit] = useState(10);
  const history = useMemo(() => druckhistorie(prints, now, { printerId, days, result: result || undefined }),
    [prints, now, printerId, days, result]);
  const { rows, counts, rated, success, measured, grams, minutes, failedGrams } = history;
  return <>
    <div className="dp-filters">
      <select className="select" aria-label="Zeitraum" value={days}
        onChange={event => { setDays(Number(event.target.value)); setLimit(10); }}>
        {[7, 30, 90].map(n => <option key={n} value={n}>{n} Tage</option>)}
        <option value={0}>Gesamt</option>
      </select>
      <select className="select" aria-label="Druckergebnis" value={result}
        onChange={event => { setResult(event.target.value as Ergebnis | ''); setLimit(10); }}>
        <option value="">Alle Ergebnisse</option>
        {Object.entries(labels).map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </div>
    {!rows.length ? <span className="muted">Keine abgeschlossenen Drucke für diese Auswahl.</span> : <>
      <div className="dp-summary">
        <b>{!result && rated ? counts.erfolg + ' von ' + rated + ' erfolgreich · ' + success + ' %' : mehr(rows.length, 'Druck', 'Drucke')}</b>
        <span>{minutes ? fmtDuration(minutes) + ' Druckzeit · ' : ''}{measured ? fmtGrams(grams) + ' erfasst' : 'Kein Verbrauch erfasst'}</span>
        {!result && counts.fehldruck ? <span>{mehr(counts.fehldruck, 'Fehldruck', 'Fehldrucke')}{failedGrams ? ' · ' + fmtGrams(failedGrams) + ' verbraucht' : ''}</span> : null}
      </div>
      <div>{rows.slice(0, limit).map(({ job, result }) => (
        <button key={job.id} className="dp-details dp-history" onClick={() => open(job.id)}>
          <span className="dp-line"><b className="ellipsis">{job.name}</b><span>{labels[result]}</span></span>
          <span className="muted">{[fmtDate(job.finishedAt), names.get(job.printerId) ?? 'Drucker entfernt',
            job.gramsUsed !== undefined && job.gramsUsed >= 0 ? fmtGrams(job.gramsUsed) : ''].filter(Boolean).join(' · ')}</span>
          {job.notes ? <span className="ellipsis">{job.notes}</span> : null}
        </button>
      ))}</div>
      {rows.length > limit ? <button className="btn btn--sm" onClick={() => setLimit(limit + 10)}>Weitere Drucke</button> : null}
    </>}
  </>;
}

// Keep the app's one-second clock outside this list. Stored edits update the projection immediately.
const Overview = memo(function Overview({ plan, now, devices, prints }: {
  plan: Druckfolge; now: number; devices: Device[]; prints: PrintJob[];
}) {
  const [tab, select] = useState<'plan' | 'historie'>('plan');
  const [selected, setSelected] = useState('');
  const names = useMemo(() => new Map(devices.filter(d => d.kind === 'drucker').map(d => [d.id, d.name])), [devices]);
  const printerId = names.has(selected) ? selected : '';
  return <div className="druckplan">
    <div className="dp-head">
      <Seg value={tab} onChange={select} options={[{ v: 'plan', l: 'Plan' }, { v: 'historie', l: 'Historie' }]} />
      {names.size > 1 || printerId ? <select className="select" value={printerId} aria-label="Drucker filtern"
        onChange={event => setSelected(event.target.value)}>
        <option value="">Alle Drucker</option>
        {[...names].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select> : null}
    </div>
    {tab === 'plan' ? <Schedule now={now} names={names} printerId={printerId} plan={plan} />
      : <History now={now} names={names} printerId={printerId} prints={prints} />}
  </div>;
});

export function Druckplan({ now, plan }: { now: Date; plan?: Druckfolge }) {
  const { devices, prints, spools } = useStore(useShallow(s => ({ devices: s.devices, prints: s.prints, spools: s.spools })));
  const minute = Math.floor(now.getTime() / 60_000);
  // A freshly recorded start or finish can be a fraction of a second newer than the last clock tick.
  const at = useMemo(() => Date.now(), [minute, prints, devices, spools]);
  const schedule = useMemo(() => plan ?? druckplan({ devices, prints, spools }, at),
    [plan, devices, prints, spools, at]);
  return <Overview now={at} plan={schedule} devices={devices} prints={prints} />;
}
