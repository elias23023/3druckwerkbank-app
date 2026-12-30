import { memo, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { druckhistorie, druckplan, fensterText, type Druckfenster, type Druckfolge, type Ergebnis } from '../lib/druckplan';
import { useBambu } from '../lib/bambu';
import { laeufe } from '../lib/tagwerk';
import { fmtDate, fmtDuration, fmtGrams, mehr } from '../lib/format';
import { navigate } from '../router';
import { useStore } from '../store';
import type { Device, PrintJob } from '../types';
import { Seg } from './Glass';
import { IDown, IGear, IUp, IX } from './Icons';
import { leer, weich } from './gehen';
import { Druckband } from './Druckband';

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

function Schedule({ plan, now, names, printerId, devices, prints }: View & { plan: Druckfolge; devices: Device[]; prints: PrintJob[] }) {
  const [edit, setEdit] = useState('');
  const [hell, setHell] = useState('');   // the job under the pointer, in the band or in the list: both light up
  const [ganz, setGanz] = useState(false);
  const matches = ({ job }: Druckfenster) => !printerId || job.printerId === printerId;
  const running = plan.running.filter(matches).sort((a, b) => Number(!!b.job.resultDue) - Number(!!a.job.resultDue));   // what waits for its result stands first
  const queue = plan.queue.filter(matches);
  const band = <Druckband plan={plan} devices={devices} prints={prints} now={now} nur={printerId || undefined} hell={hell} onHell={setHell} onOpen={open} />;
  // (an empty plan has a band too when a printer reports work the app does not know; else the band draws nothing)
  if (!running.length && !queue.length) return <>{band}<div {...leer()} className="dp-empty">
    <span>{printerId ? 'Für diesen Drucker ist nichts geplant.' : 'Noch kein Druck geplant.'}</span>
    <button className="btn btn--sm" onClick={() => navigate({ world: 'projekte' })}>Zu den Projekten</button>
  </div></>;

  const row = ({ job, window, reason }: Druckfenster, index: number) => {
    const active = job.status === 'läuft';
    // (round 3c) one line per job: when, what, where. A second line only for a reason, never cut. How long it takes is the length
    // of its block in the band; duration and grams stand in the job's sheet and in the title.
    const wo = [printerId || names.size < 2 ? '' : names.get(job.printerId) ?? 'Drucker fehlt', active && !reason ? 'läuft' : ''].filter(Boolean).join(' · ');
    const editing = edit === job.id;
    const tools = 'Reihenfolge und Wartegrund für ' + job.name;
    return <div key={job.id} className={`dp-job${hell === job.id ? ' dp-job--hell' : ''}`} onPointerEnter={event => { if (event.pointerType === 'mouse') setHell(job.id); }} onPointerLeave={() => setHell('')} data-status={reason ? 'hinweis' : active ? 'aktiv' : 'plan'}
      {...weich(job.id, () => !useStore.getState().prints.some(p => p.id === job.id && (p.status === 'wartend' || p.status === 'läuft')))}>
      <div className="dp-row">
        <button className="dp-details" title={[job.name, fmtDuration(job.estimatedMinutes), fmtGrams(job.gramsPlanned)].join(' · ')} onClick={() => open(job.id)}>
          <span className="dp-line">
            <b>{window ? fensterText(window, now) : 'Zeit offen'}</b>
            <span className="ellipsis dp-was">{job.name}</span>
            {wo ? <span className="muted">{wo}</span> : null}
          </span>
          {reason ? <span className="dp-note">{reason}</span> : null}
        </button>
        {!active ? <button className="btn btn--icon" aria-expanded={editing} title={tools} aria-label={tools}
          onClick={() => setEdit(editing ? '' : job.id)}><IGear width={16} height={16} /></button> : null}
      </div>
      {!active && editing ? <QueueTools job={job} index={index} length={queue.length} filtered={!!printerId} /> : null}
    </div>;
  };
  // (round 3) the note stands under the rows: when the room is short, the list scrolls and no job is the line that gets cut;
  // with nothing waiting there is no count to give (it read "0 Drucke in der Warteschlange" over a running print)
  // (round 3c) four rows stand under the band (three when it has more than two lines), the rest folds away: the panel does not
  // roll and the band shows all of them anyway. What runs or waits for its result never folds away; an opened row stays too
  const spuren = new Set([...running, ...queue].map(q => q.job.printerId)).size;
  const platz = Math.max(1, (spuren > 2 ? 3 : 4) - running.length);
  const falte = queue.length > platz + (spuren > 2 ? 0 : 1);
  const sicht = ganz || !falte ? queue : queue.filter((q, i) => i < platz || q.job.id === edit);
  const versteckt = queue.length - sicht.length;
  return <>
    {band}
    <div>{running.map(row)}{sicht.map(q => row(q, queue.indexOf(q)))}</div>
    {queue.length ? <div className="dp-fuss">
      {falte ? <button className="link xs" aria-expanded={ganz} onClick={() => setGanz(!ganz)}>{ganz ? 'weniger zeigen' : 'und ' + (versteckt === 1 ? 'ein weiterer' : versteckt + ' weitere')}</button> : null}
      <span className="dp-caption muted">{falte && !ganz ? '' : mehr(queue.length, 'Druck', 'Drucke') + ' in der Warteschlange · '}Schätzung ohne Autostart</span>
    </div> : null}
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
    {tab === 'plan' ? <Schedule now={now} names={names} printerId={printerId} plan={plan} devices={devices} prints={prints} />
      : <History now={now} names={names} printerId={printerId} prints={prints} />}
  </div>;
});

export function Druckplan({ now, plan }: { now: Date; plan?: Druckfolge }) {
  const { devices, prints, spools } = useStore(useShallow(s => ({ devices: s.devices, prints: s.prints, spools: s.spools })));
  const minute = Math.floor(now.getTime() / 60_000); const bambu = useBambu();
  // A freshly recorded start or finish can be a fraction of a second newer than the last clock tick.
  const at = useMemo(() => Date.now(), [minute, prints, devices, spools]);
  const schedule = useMemo(() => plan ?? druckplan({ devices, prints, spools, laeufe: laeufe({ devices, prints }, at, bambu.linked ? bambu.devices : []) }, at),
    [plan, devices, prints, spools, at, bambu.linked, bambu.devices]);
  return <Overview now={at} plan={schedule} devices={devices} prints={prints} />;
}
