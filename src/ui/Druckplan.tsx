import { memo, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { druckenergie, druckhistorie, druckplan, fensterText, WARTUNG_UEBER, type Druckfenster, type Druckfolge, type Ergebnis } from '../lib/druckplan';
import { useBambu } from '../lib/bambu';
import { laeufe } from '../lib/tagwerk';
import { fmtDate, fmtDuration, fmtEur, fmtGrams, fmtNum, mehr } from '../lib/format';
import { navigate } from '../router';
import { useStore } from '../store';
import type { Device, PrintJob } from '../types';
import { Seg } from './Glass';
import { IDown, IGear, IUp, IX } from './Icons';
import { leer, weich } from './gehen';
import { Druckband } from './Druckband';
import { grundSatz } from '../lib/druckgrund.ts';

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
    <button className="btn btn--sm" onClick={() => useStore.getState().openSheet({ kind: 'neuerDruck', projectId: job.projectId, aendern: job.id })}>Ändern</button>
    <button className="btn btn--icon btn--danger" title="Aus Warteschlange entfernen" aria-label="Aus Warteschlange entfernen"
      onClick={remove}><IX width={15} height={15} /></button>
    {filtered ? <span>Zum Verschieben „Alle Drucker“ wählen.</span> : null}
  </div>;
}

export type Planansicht = 'plan' | 'historie';
interface View {
  now: number;
  /** a field of the desktop world 3D-Druck: its head holds the two views, its foot „Druck planen“, and the bench beside it says what is due at a printer */
  feld?: boolean;
  printerId: string;
  names: Map<string, string>;
}

function Schedule({ plan, now, names, printerId, devices, prints, feld }: View & { plan: Druckfolge; devices: Device[]; prints: PrintJob[] }) {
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
    {feld ? null : <button className="btn btn--sm" onClick={() => navigate({ world: 'projekte' })}>Zu den Projekten</button>}
  </div></>;

  const row = ({ job, window, reason: grund }: Druckfenster, index: number) => {
    const active = job.status === 'läuft', reason = feld && (grund === WARTUNG_UEBER || (active && job.resultDue)) ? undefined : grund;   // (one place per fact: the bench has the point and its tick, and the button that books)
    // (round 3c) one line per job: when, what, where. A second line only for a reason, never cut. How long it takes is the length
    // of its block in the band; duration and grams stand in the job's sheet and in the title.
    const wo = [printerId || names.size < 2 ? '' : names.get(job.printerId) ?? 'Drucker fehlt', active && !reason && !feld ? 'läuft' : ''].filter(Boolean).join(' · ');
    const editing = edit === job.id;
    const tools = 'Reihenfolge und Wartegrund für ' + job.name;
    return <div key={job.id} className={`dp-job${hell === job.id ? ' dp-job--hell' : ''}`} onPointerEnter={event => { if (event.pointerType === 'mouse') setHell(job.id); }} onPointerLeave={() => setHell('')} data-status={grund ? 'hinweis' : active ? 'aktiv' : 'plan'}
      {...weich(job.id, () => !useStore.getState().prints.some(p => p.id === job.id && (p.status === 'wartend' || p.status === 'läuft')))}>
      <div className="dp-row">
        <button className="dp-details" title={[job.name, fmtDuration(job.estimatedMinutes), fmtGrams(job.gramsPlanned)].join(' · ')} onClick={() => open(job.id)}>
          <span className="dp-line">
            <b>{active && feld && job.resultDue ? 'fertig' : !window ? 'Zeit offen' : active && feld && window.end > now ? `bis ${fensterText(window, now).split(' – ')[1]}` : fensterText(window, now)}</b>
            <span className="ellipsis dp-was">{job.name}</span>
            {wo ? <span className="muted">{wo}</span> : null}
          </span>
          {reason ? <span className="dp-note">{reason}</span> : null}
        </button>
        {!active ? <button className={`btn btn--icon${feld ? ' btn--ghost' : ''}`} aria-expanded={editing} title={tools} aria-label={tools}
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
    {queue.length && (falte || !feld) ? <div className="dp-fuss">
      {falte ? <button className="link xs" aria-expanded={ganz} onClick={() => setGanz(!ganz)}>{ganz ? 'weniger zeigen' : 'und ' + (versteckt === 1 ? 'ein weiterer' : versteckt + ' weitere')}</button> : null}
      {feld ? null : <span className="dp-caption muted">{falte && !ganz ? '' : mehr(queue.length, 'Druck', 'Drucke') + ' in der Warteschlange · '}Schätzung ohne Autostart</span>}
    </div> : null}
  </>;
}

function History({ prints, now, names, printerId, devices, feld }: View & { prints: PrintJob[]; devices: Device[] }) {
  const [days, setDays] = useState(30);
  const [result, setResult] = useState<Ergebnis | ''>('');
  const erst = feld ? 3 : 10, [limit, setLimit] = useState(erst);   // (three stand in the field without rolling, more on request)
  const history = useMemo(() => druckhistorie(prints, now, { printerId, days, result: result || undefined }),
    [prints, now, printerId, days, result]);
  const { rows, counts, rated, success, measured, grams, minutes, failedGrams } = history;
  // what the printing cost: what a meter measured in this time, else the print time times the printer's power
  const { energy, preis, watt } = useStore(useShallow(s => ({ energy: s.energy, preis: s.settings.pricePerKwh, watt: s.settings.printerWatts })));
  const gemessen = printerId || result ? 0 : (energy ?? []).filter(e => e.source === 'messung' && (!days || Date.parse(e.at) >= now - days * 86400_000)).reduce((a, e) => a + e.wh, 0) / 1000;
  const kwh = gemessen || druckenergie(rows, devices, watt);
  return <>
    <div className="dp-filters">
      <select className="select" aria-label="Zeitraum" value={days}
        onChange={event => { setDays(Number(event.target.value)); setLimit(erst); }}>
        {[7, 30, 90].map(n => <option key={n} value={n}>{n} Tage</option>)}
        <option value={0}>Gesamt</option>
      </select>
      <select className="select" aria-label="Druckergebnis" value={result}
        onChange={event => { setResult(event.target.value as Ergebnis | ''); setLimit(erst); }}>
        <option value="">Alle Ergebnisse</option>
        {Object.entries(labels).map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </div>
    {!rows.length ? <span className="muted">Keine abgeschlossenen Drucke für diese Auswahl.</span> : <>
      <div className="dp-summary">
        <b>{!result && rated ? counts.erfolg + ' von ' + rated + ' erfolgreich · ' + success + ' %' : mehr(rows.length, 'Druck', 'Drucke')}</b>
        <span>{minutes ? fmtDuration(minutes) + ' Druckzeit · ' : ''}{measured ? fmtGrams(grams) + ' erfasst' : 'Kein Verbrauch erfasst'}</span>
        {kwh > 0 ? <span>{gemessen ? '' : '≈ '}{fmtNum(kwh, 2)} kWh{gemessen ? ' gemessen' : ''} · ≈ {fmtEur(kwh * preis)}</span> : null}
        {!result && counts.fehldruck ? <span>{mehr(counts.fehldruck, 'Fehldruck', 'Fehldrucke')}{failedGrams ? ' · ' + fmtGrams(failedGrams) + ' verbraucht' : ''}</span> : null}
      </div>
      <div>{rows.slice(0, limit).map(({ job, result }) => (
        <button key={job.id} className="dp-details dp-history" title={feld ? grundSatz(job) || undefined : undefined} onClick={() => open(job.id)}>
          <span className="dp-line"><b className="ellipsis">{job.name}</b><span>{labels[result]}</span></span>
          <span className="muted">{[fmtDate(job.finishedAt), names.get(job.printerId) ?? 'Drucker entfernt',
            job.gramsUsed !== undefined && job.gramsUsed >= 0 ? fmtGrams(job.gramsUsed) : ''].filter(Boolean).join(' · ')}</span>
          {!feld && grundSatz(job) ? <span className="ellipsis">{grundSatz(job)}</span> : null}
        </button>
      ))}</div>
      {rows.length > limit ? <button className="btn btn--sm" onClick={() => setLimit(limit + 10)}>Weitere Drucke</button> : null}
    </>}
  </>;
}

// Keep the app's one-second clock outside this list. Stored edits update the projection immediately.
const Overview = memo(function Overview({ plan, now, devices, prints, ansicht }: {
  plan: Druckfolge; now: number; devices: Device[]; prints: PrintJob[]; ansicht?: Planansicht;
}) {
  const [eigen, select] = useState<Planansicht>('plan'), feld = !!ansicht, tab = ansicht ?? eigen;
  const [selected, setSelected] = useState('');
  const names = useMemo(() => new Map(devices.filter(d => d.kind === 'drucker').map(d => [d.id, d.name])), [devices]);
  const printerId = names.has(selected) ? selected : '';
  // (two or three printers are lines of the band and need no filter in the plan; the history of one printer is still a question)
  const filter = names.size > (feld && tab === 'plan' ? 3 : 1);
  return <div className="druckplan">
    {feld && !filter ? null : <div className="dp-head">
      {feld ? null : <Planwahl value={tab} onChange={select} />}
      {filter ? <select className="select" value={printerId} aria-label="Drucker filtern"
        onChange={event => setSelected(event.target.value)}>
        <option value="">Alle Drucker</option>
        {[...names].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select> : null}
    </div>}
    {tab === 'plan' ? <Schedule now={now} feld={feld} names={names} printerId={filter ? printerId : ''} plan={plan} devices={devices} prints={prints} />
      : <History now={now} feld={feld} names={names} printerId={printerId} prints={prints} devices={devices} />}
  </div>;
});

/** The two views of the plan as a row of options; in the world 3D-Druck it stands in the head of the field. */
export const Planwahl = ({ value, onChange }: { value: Planansicht; onChange: (v: Planansicht) => void }) => <Seg value={value} onChange={onChange} options={[{ v: 'plan', l: 'Plan' }, { v: 'historie', l: 'Historie' }]} />;

/** `ansicht`: given by a field whose head holds `Planwahl` (desktop); without it the plan has its own row of options (phone). */
export function Druckplan({ now, plan, ansicht }: { now: Date; plan?: Druckfolge; ansicht?: Planansicht }) {
  const { devices, prints, spools } = useStore(useShallow(s => ({ devices: s.devices, prints: s.prints, spools: s.spools })));
  const minute = Math.floor(now.getTime() / 60_000); const bambu = useBambu();
  // A freshly recorded start or finish can be a fraction of a second newer than the last clock tick.
  const at = useMemo(() => Date.now(), [minute, prints, devices, spools]);
  const schedule = useMemo(() => plan ?? druckplan({ devices, prints, spools, laeufe: laeufe({ devices, prints }, at, bambu.linked ? bambu.devices : []) }, at),
    [plan, devices, prints, spools, at, bambu.linked, bambu.devices]);
  return <Overview now={at} plan={schedule} devices={devices} prints={prints} ansicht={ansicht} />;
}
