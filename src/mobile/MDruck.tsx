// The page „3D-Druck“ of the phone (#/druck): first the printers, each with its brass dial, one line and at most one button, then
// what waits for a project, the plan and the other devices. The reckoning is the one of the desktop (src/lib/werkbank.ts).
import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useStore } from '../store';
import { useBambu, bambuFor, isBusy, STATUS_TEXT, type BambuDevice } from '../lib/bambu';
import { werkbank, type Platz } from '../lib/werkbank';
import { druckplan } from '../lib/druckplan';
import { eingang, offeneTrocknung, ohneWartung, pflegezeile, trocknerplatz, verbrauchWort } from '../lib/druckecke';
import { laeufe } from '../lib/tagwerk';
import type { Frage } from '../lib/unbekannterDruck';
import { Druckfrage, useDruckfragen } from '../ui/Druckfrage';
import { trocknende } from '../lib/material';
import { fmtGrams, relTime, resultLabel } from '../lib/format';
import { Druckplan } from '../ui/Druckplan';
import { Druckuhr } from '../ui/Messing';
import { BambuKarte, BambuWerte, BambuAmsFeld, BambuNeu } from '../ui/Lazy';
import { Rollenfront } from '../ui/Filamentrolle';
import { availableGrams } from '../store';
import { tipp } from '../ui/tipp';
import { weich } from '../ui/gehen';
import { leseGrund, useNurLesen } from '../ui/Lesen';
import { IBolt, IChevR, IDownload, IDrop, IPlay, IPlus, IPrinter, IWrench, ICheck } from '../ui/Icons';
import type { Device, PrintJob, Spool } from '../types';
import { Card } from './Karte';
import { jetzigeRolle, rollenVon } from '../lib/druckteile.ts';

const LIVE_KEY = '3druckwerkbank:live-auf';   // which printers show their values and spools: remembered for this session
const readLive = (): string[] => { try { const v: unknown = JSON.parse(sessionStorage.getItem(LIVE_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } };

/** The colours in the slots, side by side: what is loaded is seen before anything is read. */
function Farben({ farben }: { farben: (string | undefined)[] }) {
  return <span className="m-farben" aria-hidden>{farben.slice(0, 8).map((f, i) => <i key={i} style={f ? { background: f } : undefined} data-leer={f ? undefined : ''} />)}</span>;
}

/** One printer. Its head opens the print on it (or the device); the button is the one thing to do here, and there is none while
 *  there is only something to look at. Maintenance and spools are lines at its foot: what belongs to a printer stands on it. */
function Druckerkarte({ p: roh, d, job, rolle, live, ams, spools, now, auf, onAuf, frage }: { frage?: Frage; p: Platz; d?: Device; job?: PrintJob; rolle?: Spool; live?: BambuDevice; ams?: Device; spools: Spool[]; now: number; auf: boolean; onAuf: () => void }) {
  const a = useStore(useShallow((s) => ({ openSheet: s.openSheet, startNextPrint: s.startNextPrint }))), nurLesen = useNurLesen();
  const pflege = d ? pflegezeile(d, now) : undefined, p = ohneWartung(roh, pflege, d, job);
  const l = live?.live, trays = l ? [...(l.ams ?? []).flatMap((u) => u.trays), ...(l.ext ? [l.ext] : [])] : [];
  const faecher = ams?.slots?.map((s) => ({ index: s.index, rolle: spools.find((x) => x.id === s.spoolId) })) ?? [];
  const geraet = () => a.openSheet({ kind: 'geraet', deviceId: p.id });
  const ansehen = () => (p.printId ? a.openSheet({ kind: 'druck', printId: p.printId }) : geraet());
  const tun = () => { if (p.tat === 'start') a.startNextPrint(p.id); else if (p.tat === 'planen') a.openSheet({ kind: 'neuerDruck', printerId: p.id }); else ansehen(); };
  const knopf = p.tat !== 'druck' && p.tat !== 'geraet' && !(frage && p.tat === 'start'), zu = nurLesen && p.tat !== 'buchen';   // (looking at it is what the head does)
  const werte = l ? [l.nozzle !== undefined ? `Düse ${l.nozzle} °C` : '', l.bed !== undefined ? `Bett ${l.bed} °C` : ''].filter(Boolean).join(' · ') : '';
  return (
    <section className="glass m-card m-drucker" data-tat={p.tat} aria-label={p.name}>
      <button type="button" className="m-drucker__kopf" onClick={ansehen} aria-label={`${[p.name, p.was, p.wort ?? (p.pct !== undefined ? `${p.pct} %` : ''), p.stand].filter(Boolean).join(', ')}: ansehen`}>
        <span className="m-drucker__uhr"><Druckuhr pct={p.pct ?? 0} ton={p.ton} wort={p.wort} /></span>
        <span className="m-drucker__text">
          <span className="m-drucker__name">{p.name}{p.live ? <small>live</small> : null}</span>
          <b className="m-drucker__was">{p.was}</b>
          <span className={`m-drucker__stand${p.warn ? ' m-drucker__stand--warn' : ''}`}>{p.stand}</span>
          {rolle && job ? <span className="m-drucker__rolle"><i className="swatch" style={{ background: rolle.colorHex }} /><span>{[verbrauchWort(job.gramsPlanned), rollenVon(job).length > 1 ? `aus ${rollenVon(job).length} Rollen` : rolle.label].filter(Boolean).join(' ')}</span></span> : null}
        </span>
        <IChevR className="muted m-row__pfeil" aria-hidden />
      </button>
      {frage ? <Druckfrage key={frage.key} f={frage} now={now} className="m-druckfrage" /> : null}
      {knopf ? <button type="button" className={`btn m-drucker__tat${p.primary ? ' btn--primary' : ''}`} disabled={zu} {...leseGrund(zu)} onClick={tun}>
        {p.tat === 'start' ? <IPlay width={14} height={14} aria-hidden /> : p.tat === 'planen' ? <IPlus width={14} height={14} aria-hidden /> : <ICheck width={14} height={14} aria-hidden />} {p.knopf}</button> : null}
      {pflege ? <button type="button" className={`m-drucker__zeile${pflege.ueber ? ' m-drucker__zeile--warn' : ''}`} onClick={geraet}><IWrench aria-hidden /><span className="grow">{pflege.ueber ? 'Wartung überfällig: ' : `Wartung ${pflege.wann}: `}{pflege.m.title}{pflege.weitere ? ` und ${pflege.weitere} weitere` : ''}</span><IChevR className="muted m-row__pfeil" aria-hidden /></button> : null}
      {l || faecher.length ? <button type="button" className="m-drucker__zeile" aria-expanded={auf} onClick={onAuf}>
        {trays.length || faecher.length ? <Farben farben={trays.length ? trays.map((t) => (t.empty ? undefined : t.color ?? '#80868d')) : faecher.map((f) => f.rolle?.colorHex)} /> : <IBolt aria-hidden />}
        <span className="grow">{trays.length ? werte && !auf ? werte : 'Werte und Rollen' : l ? werte || 'Werte' : ams?.name || 'AMS'}</span><IChevR className="muted m-row__pfeil m-drucker__auf" aria-hidden /></button> : null}
      {auf && l && live ? <><BambuWerte l={l} /><BambuAmsFeld d={live} /></> : null}
      {auf && !trays.length && ams && faecher.length ? <div className="m-faecher">{faecher.map((f) => (
        <button key={f.index} type="button" className="m-fach" aria-label={`Slot ${f.index}: ${f.rolle?.label ?? "leer"}`} onClick={() => a.openSheet({ kind: 'fach', deviceId: ams.id, index: f.index })}>
          {f.rolle ? <Rollenfront spool={f.rolle} /> : <span className="m-fach__leer" aria-hidden><IPlus width={16} height={16} /></span>}<b>{f.rolle?.material ?? 'leer'}</b><span>{f.rolle ? fmtGrams(availableGrams(f.rolle)) : `Slot ${f.index}`}</span></button>))}</div> : null}
    </section>
  );
}

/** A finished print nobody gave a project yet. The inbox (src/forms/EingangBogen.tsx) takes it to a project, makes one of it, or ignores it. */
function Eingangszeile({ p, drucker, now }: { p: PrintJob; drucker?: string; now: number }) {
  const openSheet = useStore((s) => s.openSheet), wann = p.finishedAt ?? p.startedAt;
  return (
    <div {...weich(p.id)} className="m-row m-row--click" {...tipp(() => openSheet({ kind: 'eingang' }))}>
      <i className="dot" style={{ background: p.result === 'fehldruck' ? 'var(--sym-fehlt, #ff6b6b)' : 'var(--sym-ok, #4ccf7a)' }} />
      <div className="col grow" style={{ gap: 1, minWidth: 0 }}><b className="small m-zwei">{p.name}</b><span className="xs muted">{[resultLabel(p.result), drucker, wann ? relTime(wann, now) : ''].filter(Boolean).join(' · ')}</span></div>
      <span className="small m-eingang__tat">Zuordnen</span><IChevR className="muted m-row__pfeil" aria-hidden />
    </div>
  );
}

export function MDruck({ now }: { now: Date }) {
  const { devices, prints, spools, tasks } = useStore(useShallow((s) => ({ devices: s.devices, prints: s.prints, spools: s.spools, tasks: s.tasks })));
  const openSheet = useStore((s) => s.openSheet), toggleTask = useStore((s) => s.toggleTask), b = useBambu(), nurLesen = useNurLesen();
  const [auf, setAuf] = useState<string[]>(readLive); const toggle = (k: string) => { const n = auf.includes(k) ? auf.filter((x) => x !== k) : [...auf, k]; setAuf(n); try { sessionStorage.setItem(LIVE_KEY, JSON.stringify(n)); } catch { /* private mode: remembered until the page is left */ } };
  const minute = Math.floor(now.getTime() / 60_000), gemeldet = b.linked ? b.devices : [];
  const at = useMemo(() => Date.now(), [minute, prints, devices, spools]); // eslint-disable-line react-hooks/exhaustive-deps
  const plan = useMemo(() => druckplan({ devices, prints, spools, tasks, laeufe: laeufe({ devices, prints }, at, gemeldet) }, at), [devices, prints, spools, tasks, at, gemeldet]);
  const plaetze = werkbank({ devices, prints }, plan.queue, now.getTime(), gemeldet);
  const neu = eingang(prints).neu, leer = !plaetze.length && !gemeldet.length;
  const amsVon = (id: string) => devices.find((d) => d.kind === 'ams' && d.parentId === id) ?? (plaetze.length === 1 ? devices.find((d) => d.kind === 'ams' && !d.parentId) : undefined);
  const gezeigt = new Set(plaetze.map((p) => amsVon(p.id)?.id));
  const erster = devices.find((d) => d.kind === 'trockner')?.id, trocknet = [...trocknende(tasks).values()];
  const trockner = devices.filter((d) => d.kind === 'trockner').map((d) => trocknerplatz(d, trocknet, spools, d.id === erster, now.getTime())), kisten = devices.filter((d) => d.kind === 'ams' && !gezeigt.has(d.id));
  const druckfragen = useDruckfragen(at);
  const fremd = gemeldet.filter((x) => !devices.some((d) => bambuFor(b, d)?.id === x.id));   // (the cloud knows a printer the workshop has not taken over yet)
  return (
    <>
      {leer ? <Card title="3D-Druck" icon={<IPrinter />}><span className="muted small">Noch kein Drucker. Leg ihn an, dann siehst du hier, was er tut und was als Nächstes dran ist.</span><button className="btn btn--primary" onClick={() => openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}><IPlus width={14} height={14} aria-hidden /> Drucker anlegen</button></Card> : null}
      {plaetze.map((p) => { const d = devices.find((x) => x.id === p.id), job = prints.find((x) => x.id === p.printId); return <Druckerkarte key={p.id} p={p} d={d} job={job} rolle={job && spools.find((s) => s.id === jetzigeRolle(job))} live={b.linked ? bambuFor(b, d) : undefined} ams={amsVon(p.id)} spools={spools} now={now.getTime()} auf={auf.includes(p.id)} onAuf={() => toggle(p.id)} frage={druckfragen.find((f) => f.g.printerId === p.id)} />; })}
      {b.linked && (fremd.length || b.status !== 'verbunden') ? <Card title="Bambu-Cloud" icon={<IPrinter />}>
        {b.status !== 'verbunden' ? <span className="small muted">Bambu-Cloud: {STATUS_TEXT[b.status]}</span> : null}
        {fremd.map((d) => <div key={d.id} className="m-live"><BambuKarte b={b} d={d} kompakt />{isBusy(d.live) ? <BambuWerte l={d.live} /> : null}</div>)}
        <BambuNeu b={b} />
      </Card> : null}
      {neu.length || trockner.length || kisten.length ? <div className="m-spalte">
      {neu.length ? <Card title="Eingang" icon={<IDownload />} count={neu.length}>
        <span className="muted small">Gedruckt, aber noch keinem Projekt zugeordnet.</span>
        {neu.map((p) => <Eingangszeile key={p.id} p={p} drucker={devices.find((d) => d.id === p.printerId)?.name} now={now.getTime()} />)}
      </Card> : null}
      {trockner.length || kisten.length ? <Card title={kisten.length ? 'Weitere Geräte' : 'Trockner'} icon={<IDrop />}>
        {/* a drying that is through is ticked right here, as at the desk (the store brings „Rückgängig“); the row itself still opens the spool */}
        {trockner.map((d) => { const raus = d.ton === 'faellig' ? offeneTrocknung(tasks, d.spoolId) : undefined; return <div key={d.id} className="m-row m-row--click" {...tipp(() => openSheet(d.spoolId ? { kind: 'spule', spoolId: d.spoolId } : { kind: 'geraet', deviceId: d.id }))}>
          <div className="col grow" style={{ gap: 1 }}><b className="small m-zwei">{d.spoolId ? d.was : d.name}</b><span className={`xs ${d.warn ? 'm-drucker__stand--warn' : 'muted'}`}>{[d.spoolId ? d.name : '', d.stand].filter(Boolean).join(' · ')}</span></div>
          {raus ? <button type="button" className="btn btn--sm" disabled={nurLesen} {...leseGrund(nurLesen)} aria-label={`Herausgenommen: ${spools.find((x) => x.id === d.spoolId)?.label ?? d.was}`} onClick={(e) => { e.stopPropagation(); toggleTask(raus.id); }}><ICheck width={12} height={12} aria-hidden /> Herausgenommen</button>
            : <>{d.pct !== undefined ? <span className="m-drucker__pct">{d.pct} %</span> : null}<IChevR className="muted m-row__pfeil" aria-hidden /></>}</div>; })}
        {kisten.map((d) => <div key={d.id} className="m-row m-row--click" {...tipp(() => openSheet({ kind: 'geraet', deviceId: d.id }))}><Farben farben={d.slots?.map((s) => spools.find((x) => x.id === s.spoolId)?.colorHex) ?? []} /><b className="small grow">{d.name}</b><IChevR className="muted m-row__pfeil" aria-hidden /></div>)}
      </Card> : null}
      </div> : null}
      {/* (as at the desk: whoever deleted the only printer still finds what was printed, behind „Verlauf“) */}
      {leer && !prints.length ? null : <div className="m-spalte"><Card title="Druckplan" icon={<IPrinter />} onAdd={() => openSheet({ kind: 'neuerDruck' })} addLabel="Druck planen"><Druckplan now={now} plan={plan} /></Card></div>}
    </>
  );
}
