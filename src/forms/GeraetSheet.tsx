import { inTagen } from '../lib/termin';
import { useState } from 'react';
import { AmsFaecher } from '../ui/Fachwahl';
import { WartungFeld } from '../ui/Wartung';
import { druckhistorie } from '../lib/druckplan';
import { geraetReiter } from '../lib/wartungsplan';
import { Druckertagebuch } from '../ui/Druckertagebuch';
import { useBambu, bambuFor } from '../lib/bambu';
import { Druckprobe } from '../ui/Druckprobe';
import { BambuKarte, BambuWerte, BambuAmsFeld, BambuAuftraege } from '../ui/BambuLive';
import { useStore, printProgress, printRemainingMin } from '../store';
import { Sheet } from '../ui/Sheet';
import { Field, Progress, Stat } from '../ui/Glass';
import { CALIBRATIONS } from '../types';
import { fmtDate, fmtDuration, fmtGrams, fmtNum, resultLabel } from '../lib/format';
import { useNow } from '../lib/time';
import { DeviceIcon } from './GeraetForm';
import { druckStunden } from '../lib/buchung';
import { wieGemeldet } from '../lib/naechsterSchritt';
import { laeufe } from '../lib/tagwerk';

type GeraetTab = 'stand' | 'wartung' | 'verlauf';
const GERAET_TABS: { v: GeraetTab; l: string }[] = [{ v: 'stand', l: 'Stand' }, { v: 'wartung', l: 'Wartung' }, { v: 'verlauf', l: 'Verlauf' }];

/** (round 3) The sheet of a device in three parts instead of two screens of everything: what it does now, its maintenance, what it did.
 *  It opens on „Wartung“ when a point is overdue or due today. The running print stands once: in the live card where the printer reports, else as one block. */
export function GeraetSheet({ deviceId, reiter }: { deviceId: string; reiter?: 'stand' }) {
  const s = useStore(); const now = useNow(10_000); const bambu = useBambu();
  const [pick, setPick] = useState<GeraetTab | undefined>();
  // (fix) the opening tab is decided ONCE: ticking the last due point (or midnight) must not flip the open sheet to another tab
  const [auto] = useState<GeraetTab>(() => reiter ?? geraetReiter(useStore.getState().devices.find((x) => x.id === deviceId), Date.now()));
  const [kal, setKal] = useState(false);
  const d = s.devices.find((x) => x.id === deviceId); if (!d) return null;
  const t = Math.max(now.getTime(), Date.now());   // (the clock ticks every ten seconds: what was booked or ticked since then counts too)
  const job = wieGemeldet(s.prints, laeufe(s, t, bambu.devices)).find((p) => p.printerId === d.id && p.status === 'läuft');   // (while the printer still works on it there is no result to book)
  const verlauf = druckhistorie(s.prints, t, { printerId: d.id });
  const parent = d.parentId ? s.devices.find((x) => x.id === d.parentId) : undefined;
  const bd = d.kind === 'drucker' && bambu.linked ? bambuFor(bambu, d) : undefined;
  const inWeek = () => inTagen(7);
  const offen = d.maintenance.filter((m) => !m.done);
  const tabs = d.kind === 'werkzeug' ? [] : GERAET_TABS.filter((x) => x.v !== 'verlauf' || d.kind === 'drucker');
  const tab: GeraetTab = pick && tabs.some((x) => x.v === pick) ? pick : tabs.length ? auto : 'stand';
  // what the printer did since its maintenance was last ticked (the totals of the idea „Druckertagebuch“)
  const zuletzt = d.maintenance.reduce((m, x) => Math.max(m, x.doneAt ? Date.parse(x.doneAt) || 0 : 0), 0);
  const seit = zuletzt ? verlauf.rows.filter((r) => r.at >= zuletzt && r.result !== 'abgebrochen') : [];
  const seitGut = seit.filter((r) => r.result === 'erfolg').length;
  const gedruckt = verlauf.rows.length - verlauf.counts.abgebrochen;
  const minuten = (n: number) => fmtNum(n, Number.isInteger(n) ? 0 : 1);
  return (
    <Sheet title={d.model ? `${d.name} · ${d.model}` : d.name} icon={<DeviceIcon kind={d.kind} />} onClose={s.closeSheet} sofort
      foot={<>{job?.resultDue ? <button className="btn btn--primary" onClick={() => s.openSheet({ kind: 'druck', printId: job.id })}>Ergebnis buchen</button> : null}<button className={`btn${job?.resultDue ? '' : ' btn--primary'}`} onClick={() => s.openSheet({ kind: 'geraetForm', deviceId: d.id })}>Bearbeiten</button><button className="btn" data-lesen="frei" onClick={() => s.openSheet({ kind: 'geraete', tab: d.kind === 'werkzeug' ? 'werkzeuge' : 'geraete' })}>Alle Geräte</button></>}>
      {tabs.length ? <div className="tabs geraet-tabs">{tabs.map((x) => <button key={x.v} type="button" aria-pressed={tab === x.v} className={tab === x.v ? 'on' : ''} onClick={() => setPick(x.v)}>{x.l}{x.v === 'wartung' && offen.length ? ` · ${fmtNum(offen.length)}` : ''}</button>)}</div> : null}
      {tab === 'stand' ? <>
        <div className="grid3"><Stat value={d.status} label="Status" />{d.kind === 'werkzeug' ? <Stat value={d.location || '–'} label="Ort" /> : <Stat value={`${fmtNum(d.hoursTotal)} h`} label="Betriebsstunden" />}{d.kind === 'drucker' ? <Stat value={d.nozzle ?? '–'} label="Düse" /> : d.kind === 'ams' ? <Stat value={parent?.name ?? '–'} label="Drucker" /> : null}</div>
        <p className="small muted">{[d.location ? `Standort: ${d.location}` : '', d.wattage ? `≈ ${d.wattage} W im Druck` : '', d.notes ?? ''].filter(Boolean).join(' · ') || 'Noch keine weiteren Angaben. Über „Bearbeiten“ ergänzen.'}</p>
        {bd ? <Field label="Live vom Drucker (Bambu-Cloud)"><BambuKarte b={bambu} d={bd} kompakt /><BambuWerte l={bd.live} /></Field> : null}
        {job && bd ? <button className="btn btn--sm" data-lesen="frei" style={{ alignSelf: 'flex-start' }} onClick={() => s.openSheet({ kind: 'druck', printId: job.id })}>{job.resultDue ? 'Ergebnis buchen' : 'Druck ansehen'}</button> : null}
        {job && !bd ? <div className="col" style={{ gap: 4 }}><b className="small">{job.resultDue ? 'Wartet auf Ergebnis' : 'Läuft'}: {job.name}</b><Progress value={printProgress(job, t) * 100} /><span className="xs muted">{job.resultDue ? 'Druckzeit abgelaufen, Ergebnis noch nicht gebucht' : `noch ${fmtDuration(printRemainingMin(job, t))} (Schätzung aus der Druckzeit)`}</span><button className="btn btn--sm" data-lesen="frei" style={{ alignSelf: 'flex-start' }} onClick={() => s.openSheet({ kind: 'druck', printId: job.id })}>{job.resultDue ? 'Ergebnis buchen' : 'Druck ansehen'}</button></div> : null}
        {bd?.live?.ams?.length || bd?.live?.ext ? <Field label="Rollen im AMS (vom Drucker gemeldet)"><BambuAmsFeld d={bd} /></Field> : null}
        {d.slots ? (
          <Field label="Was liegt in den Slots?"><AmsFaecher device={d} /></Field>
        ) : null}
        {d.kind === 'drucker' && bd ? <p className="xs faint">Der Live-Stand kommt aus der Bambu-Cloud und wird nur gelesen: Gesteuert wird nichts, das Ergebnis eines Drucks buchst du weiter selbst.</p> : d.kind === 'drucker' ? <p className="xs faint">Es besteht keine Verbindung zum Drucker. Der Fortschritt wird aus der geschätzten Druckzeit berechnet, das Ergebnis buchst du selbst.</p> : null}
        {d.kind === 'drucker' ? <Druckprobe /> : null}
      </> : null}
      {tab === 'wartung' ? <>
        <WartungFeld d={d} />
        {d.kind === 'drucker' ? <div className="col" style={{ gap: 6 }}>
          <button type="button" className="link xs" style={{ alignSelf: 'flex-start' }} aria-expanded={kal} onClick={() => setKal(!kal)}>{kal ? 'Kalibrierungen ausblenden' : '+ Kalibrierung einplanen'}</button>
          {kal ? <><span className="xs muted">Fällig in einer Woche, mit der Referenzzeit des Herstellers.</span><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{CALIBRATIONS.map((c) => <button key={c.title} type="button" className="btn btn--sm" onClick={() => { s.addMaintenance(d.id, `${c.title} (≈ ${minuten(c.minutes)} min)`, inWeek()); s.toast('Kalibrierung eingeplant'); }}>+ {c.title} · {minuten(c.minutes)} min</button>)}</div></> : null}
        </div> : null}
      </> : null}
      {tab === 'verlauf' ? <>
        {verlauf.rows.length === 0 ? <p className="small muted">Noch kein Druck auf diesem Drucker gebucht. Sobald du ein Ergebnis buchst, steht er hier.</p> : <>
          <div className="grid3"><Stat value={gedruckt} label={gedruckt === 1 ? 'Druck' : 'Drucke'} /><Stat value={fmtDuration(verlauf.minutes)} label="Druckzeit laut Plan" /><Stat value={verlauf.success !== undefined ? `${verlauf.success} %` : '–'} label="gelungen" /></div>
          {zuletzt ? <p className="small muted">Seit der letzten Wartung am {fmtDate(new Date(zuletzt).toISOString())}: {seit.length ? `${fmtDuration(seit.reduce((n, r) => n + druckStunden(r.job) * 60, 0))} · ${fmtGrams(seit.reduce((n, r) => n + Math.max(0, r.job.gramsUsed ?? (r.result === 'abgebrochen' ? 0 : r.job.gramsPlanned) ?? 0), 0))} · ${seitGut} von ${fmtNum(seit.length)} gelungen` : 'noch nichts gedruckt'}</p> : null}
          <Druckertagebuch d={d} prints={s.prints} now={t} />
          <Field label="Letzte Drucke">{verlauf.rows.slice(0, 8).map(({ job: p, result }) => <div key={p.id} className="row small"><span className={`pill xs ${result === 'erfolg' ? 'pill--ok' : result === 'fehldruck' ? 'pill--bad' : 'pill--warn'}`}>{result === 'abgebrochen' ? 'abgebrochen' : result === 'offen' ? 'ohne Ergebnis' : resultLabel(result)}</span><span className="grow ellipsis">{p.name}</span><span className="xs muted">{fmtDate(p.finishedAt)}</span></div>)}{verlauf.rows.length > 8 ? <span className="xs muted">Alle {fmtNum(verlauf.rows.length)} stehen im Druckplan unter „Historie“.</span> : null}</Field>
        </>}
        {bd?.recent?.length ? <Field label="Letzte Aufträge (Bambu-Cloud)"><BambuAuftraege b={bambu} d={bd} printerId={d.id} /></Field> : null}
      </> : null}
    </Sheet>
  );
}
