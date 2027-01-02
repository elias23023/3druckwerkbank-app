// „Heute“ of the phone: the next thing in one sentence over the band of the day, the tasks, then what comes next (or the running
// prints), then the appointments. Which tasks and in which order: src/lib/heuteplan.ts and aufgabenSicht in src/lib/handy.ts.
import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useStore, currentTasks, activeProjects } from '../store';
import { navigate } from '../router';
import { useBambu } from '../lib/bambu';
import { druckplan, WARTUNG_UEBER } from '../lib/druckplan';
import { werkbank, type Platz } from '../lib/werkbank';
import { useStartSperre, useStartWarnung } from '../lib/startsperre';
import { druckzeilen, laeufe, tagwerk, wartungsTermine } from '../lib/tagwerk';
import { naechsterSchritt, ruhelage, wieGemeldet } from '../lib/naechsterSchritt';
import { schrittreihe, type Vorhaben } from '../lib/naechste';
import { ansteht, heuteErledigt, kindWort, tagesAufgaben, tagessatz, verschiebbar, type Aufgabenzeile } from '../lib/heuteplan';
import { aufgabenSicht } from '../lib/handy';
import { fmtNum, fmtTime } from '../lib/format';
import { STATUS_COLOR } from '../lib/geraetefarbe';
import { AufgabeNeu } from '../ui/AufgabeNeu';
import { starteDruck } from '../ui/druckStarten';
import { Druckfrage, useDruckfragen } from '../ui/Druckfrage';
import { leseGrund, useNurLesen } from '../ui/Lesen';
import { Check } from '../ui/Glass';
import { Tagesstrich, useTagesband } from '../ui/Tagesband';
import { tipp } from '../ui/tipp';
import { weich, leer } from '../ui/gehen';
import type { Project } from '../types';
import { ICheck, IPrinter, IChevR, IPlus, IPlay, ICal, IArrowR } from '../ui/Icons';
import { Card } from './Karte';
import { useWischen } from './wischen';

/** One task: tick, words (a tap opens its project or its device), hour, „Auf morgen“. A finger that pulls the row to the right
 *  ticks it, to the left puts it off; the buttons do the same. The list shows only a part (aufgabenSicht): the row leaves softly
 *  only when its task is ticked, skipped, deleted or got another day, not when a new task pushes it behind "n weitere". */
function Aufgabe({ z, wo, auf }: { z: Aufgabenzeile; wo: string; auf?: () => void }) {
  const a = useStore(useShallow((st) => ({ toggleTask: st.toggleTask, postponeTask: st.postponeTask }))), nurLesen = useNurLesen(), t = z.t;
  const morgen = z.lage !== 'spaeter' && verschiebbar(t);   // (a drying ends when it ends: it cannot be put off)
  const wischen = useWischen({ frei: !nurLesen, morgen, tu: (w) => (w === 'erledigt' ? a.toggleTask(t.id) : a.postponeTask(t.id)) });
  const text = <span className="col grow" style={{ gap: 1 }}><span className="m-zwei">{t.title}</span><span className="xs muted">{wo}</span></span>;
  return (
    <div {...weich(t.id, () => { const x = useStore.getState().tasks.find((y) => y.id === t.id); return !x || x.done || !!x.skipped || x.due !== t.due; })} className="m-row m-wisch" {...wischen}>
      <span className="m-wisch__grund" aria-hidden><span><ICheck width={18} height={18} />Erledigt</span><span>Auf morgen<IArrowR width={18} height={18} /></span></span>
      <div className="m-wisch__blatt">
        <Check on={t.done} zu={nurLesen} label={`${t.title}: als erledigt markieren`} onClick={() => a.toggleTask(t.id)} />
        {auf ? <button className="m-row__ziel grow" onClick={auf} aria-label={`${t.title}: ${wo} öffnen`}>{text}</button> : text}
        {z.wann ? <span className={z.lage === 'ueber' ? 'pill pill--warn xs m-wann' : 'small muted m-wann'}>{z.wann}</span> : null}
        {morgen ? <button className="btn btn--icon btn--ghost" title="Auf morgen verschieben" aria-label={`${t.title}: auf morgen verschieben`} disabled={nurLesen} onClick={() => a.postponeTask(t.id)}><IArrowR width={16} height={16} aria-hidden /></button> : null}
      </div>
    </div>
  );
}

/** The next step of one project with the one button that takes it (the ways of the desktop, src/worlds/Heute.tsx). */
function Schrittzeile({ v: { p, s, ruhe }, haupt }: { v: Vorhaben<Project>; haupt: boolean }) {
  const a = useStore(useShallow((st) => ({ openSheet: st.openSheet, toggleTask: st.toggleTask }))), nurLesen = useNurLesen(), auf = () => navigate({ world: 'projekte', projectId: p.id });
  const geh = () => {
    if (!s) auf();
    else if (s.art === 'planen') a.openSheet({ kind: 'neuerDruck', projectId: p.id, vorlage: s.printId });
    else if (s.art === 'abschliessen') a.openSheet({ kind: 'abschliessen', projectId: p.id });
    else if (s.art === 'aufgabe') { if (s.taskId) a.toggleTask(s.taskId); }
    else if (s.art === 'starten' && s.printId && !s.gesperrt) starteDruck(s.printId);
    else if (s.printId) a.openSheet({ kind: 'druck', printId: s.printId });
  };
  const satz = !s ? ruhe?.satz : s.art === 'aufgabe' ? s.titel : s.warnung ? `${s.hinweis} ${s.warnung}.` : s.hinweis, knopf = !s ? 'Öffnen' : s.art === 'aufgabe' ? 'Abhaken' : s.art === 'abschliessen' ? 'Abschließen' : s.titel, zu = nurLesen && !!s && (!s.printId || (s.art === 'starten' && !s.gesperrt));
  return (
    <div className="m-row m-naechst">
      <button className="m-row__ziel grow" onClick={auf} aria-label={`Projekt ${p.name} öffnen`}><span className="col grow" style={{ gap: 1 }}><b className="small m-zwei">{p.name}</b><span className="xs muted">{satz}</span></span></button>
      <button className={`btn btn--sm${haupt && !s?.warnung ? ' btn--primary' : ''}`} disabled={zu} {...leseGrund(zu)} aria-label={`${knopf}: ${s?.art === 'aufgabe' ? s.titel : p.name}`} onClick={geh}>{knopf}</button>
    </div>
  );
}

/** A printer that prints nothing: what waits for it, and the start. An overdue maintenance is said and makes the button a plain one. */
function Ruhezeile({ p, dot }: { p: Platz; dot: string }) {
  const a = useStore(useShallow((st) => ({ openSheet: st.openSheet, startNextPrint: st.startNextPrint }))), nurLesen = useNurLesen(), wartet = !!p.printId;
  const pflege = p.stand === WARTUNG_UEBER, warn = pflege || p.warn;
  return (
    <div className="m-row m-row--click" {...tipp(() => a.openSheet(p.printId ? { kind: 'druck', printId: p.printId } : { kind: 'geraet', deviceId: p.id }))}><i className="dot" style={{ background: dot }} />
      <div className="col grow" style={{ gap: 1 }}><b className="small m-zwei">{p.name}</b><span className="xs muted">{[p.wort ?? 'bereit', wartet ? `Nächster: ${p.was}` : 'nichts geplant'].join(' · ')}</span>{warn ? <span className="xs m-drucker__stand--warn">{pflege ? 'Wartung überfällig' : p.stand}</span> : null}</div>
      {p.tat === 'start' ? <button className={`btn btn--sm${p.primary && !warn ? ' btn--primary' : ''}`} disabled={nurLesen} {...leseGrund(nurLesen)} aria-label={`Start eintragen: ${p.was} auf ${p.name}`} onClick={(e) => { e.stopPropagation(); a.startNextPrint(p.id); }}><IPlay width={12} height={12} aria-hidden /> Start</button> : <IChevR className="muted m-row__pfeil" aria-hidden />}
    </div>
  );
}

export function MHeute({ now }: { now: Date }) {
  const { tasks, appointments, devices, projects, prints, spools } = useStore(useShallow((st) => ({ tasks: st.tasks, appointments: st.appointments, devices: st.devices, projects: st.projects, prints: st.prints, spools: st.spools })));
  const a = useStore(useShallow((st) => ({ toggleTask: st.toggleTask, toggleMaintenance: st.toggleMaintenance, tickTermin: st.tickTermin, openSheet: st.openSheet })));
  const minute = Math.floor(now.getTime() / 60_000), gemeldet = useBambu().devices, sperre = useStartSperre(), warnung = useStartWarnung(), nurLesen = useNurLesen();
  const mine = useMemo(() => currentTasks(tasks, projects), [tasks, projects]);   // tasks of archived or deleted projects rest with their project
  const [alle, setAlle] = useState(false), [zeigErledigt, setZeigErledigt] = useState(false), [alleTermine, setAlleTermine] = useState(false);
  const plan = tagesAufgaben(mine, now), sicht = aufgabenSicht(plan.zeilen, alle), erledigt = heuteErledigt(mine, now);
  const lauf = laeufe({ prints, devices }, now.getTime(), gemeldet), zeilen = druckzeilen({ prints, devices }, now.getTime(), gemeldet);   // (what the band knows: a print only the printer reports too)
  const frage = useDruckfragen(now.getTime())[0];   // (a print only the printer knows: one question at a time)
  // the sentence of the day, as on the desktop: the next thing, in the evening what was done
  const satz = useMemo(() => tagessatz({ tasks: mine, prints, appointments }, now, { abend: now.getHours() >= 18 ? tagwerk({ prints, devices }, now, { meldungen: gemeldet }).satz || undefined : undefined, amWerk: new Set(lauf.flatMap((l) => l.printId ?? [])) }), [mine, prints, devices, appointments, gemeldet, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const drucker = devices.filter((d) => d.kind === 'drucker'), laufend = activeProjects(projects).filter((p) => !p.isTemplate), wahre = wieGemeldet(prints, lauf);
  // nothing prints: what each running project waits for, the most pressing first, three at most (a task the card above shows is not said twice)
  const oben = new Set(sicht.zeigen.map((z) => z.t.id));
  const reihe = zeilen.length ? { reihe: [], ideen: [] } : schrittreihe(laufend.map((p) => { const s = naechsterSchritt(p, mine, wahre, sperre, warnung), ruhe = s ? undefined : ruhelage(p, mine, wahre); return { p, s, ruhe: ruhe?.milestoneId ? ruhe : undefined }; }).filter((v) => !(v.s?.taskId && oben.has(v.s.taskId))), tasks, prints);
  const schritte = reihe.reihe.length ? reihe.reihe.slice(0, 3) : reihe.ideen.length === 1 ? reihe.ideen : [], ideen = reihe.reihe.length || reihe.ideen.length < 2 ? [] : reihe.ideen;
  // printers beside it: all of them while something prints; else only one whose waiting print no step above names already
  const plaetze = werkbank({ devices, prints }, druckplan({ devices, prints, spools, tasks, laeufe: lauf }, now.getTime()).queue, now.getTime(), gemeldet);
  const ruhend = plaetze.filter((p) => !zeilen.some((z) => z.printerId === p.id) && (zeilen.length > 0 || !!p.printId && !schritte.some((x) => x.s?.printId === p.printId)));
  const termine = ansteht({ appointments, projects, wartung: wartungsTermine(devices, now, 72) }, now), neuerTermin = () => a.openSheet({ kind: 'termin' });
  const band = useTagesband(now);   // (wave C) the day as one line; the solar window stands on it
  const ziel = (z: Aufgabenzeile) => {
    const p = projects.find((x) => x.id === z.t.projectId && !x.deletedAt), d = p ? undefined : devices.find((x) => x.id === z.t.deviceId);
    return { wo: p?.name ?? d?.name ?? (z.t.kind === 'allgemein' ? '' : kindWort(z.t.kind)), auf: p ? () => navigate({ world: 'projekte', projectId: p.id }) : d ? () => a.openSheet({ kind: 'geraet', deviceId: d.id }) : undefined };
  };
  return (
    <>
      <section className="glass m-card m-tag" aria-label="Dein Tag"><p className="m-tag__satz">{satz}</p>{band ? <Tagesstrich b={band} /> : null}</section>
      <div className="m-spalte">
        <Card title="Aufgaben" icon={<ICheck />} count={plan.offen ? (plan.heute ? `${plan.heute} heute` : `${plan.offen} offen`) : undefined}>
          {plan.offen === 0 ? <span {...leer()} className="muted small">{mine.some((t) => t.done) ? 'Alles erledigt.' : 'Noch keine Aufgaben. Schreib die erste gleich hier auf.'}</span>
            : sicht.zeigen.map((z) => <Aufgabe key={z.t.id} z={z} {...ziel(z)} />)}
          {plan.offen > 0 && !sicht.zeigen.length ? <span className="muted small">Für heute ist nichts offen.</span> : null}
          {sicht.rest ? <button className="m-leise" onClick={() => setAlle(true)}>{sicht.spaeter ? `${sicht.rest} für später zeigen` : `${sicht.rest} weitere Aufgaben zeigen`}</button> : null}
          <AufgabeNeu />
          {erledigt.length ? <button className="m-leise" aria-expanded={zeigErledigt} onClick={() => setZeigErledigt((v) => !v)}>Heute erledigt: {erledigt.length}</button> : null}
          {zeigErledigt ? erledigt.map((t) => <div key={t.id} className="m-row m-row--erledigt"><Check on zu={nurLesen} label={`${t.title}: wieder öffnen`} onClick={() => a.toggleTask(t.id)} /><span className="grow m-zwei">{t.title}</span><span className="small muted m-wann">{t.doneAt ? fmtTime(t.doneAt) : ''}</span></div>) : null}
        </Card>
      </div>
      <div className="m-spalte">
        {schritte.length || ideen.length ? <Card title="Als Nächstes" icon={<IPlay />}>
          {schritte.map((v, i) => <Schrittzeile key={v.p.id} v={v} haupt={i === 0 && !!v.s && v.s.art !== 'aufgabe'} />)}
          {ideen.length ? <div className="m-row m-row--click" {...tipp(() => navigate({ world: 'projekte' }))}><div className="col grow" style={{ gap: 1 }}><b className="small">{fmtNum(ideen.length)} Ideen warten</b><span className="xs muted">Zuletzt notiert: {ideen[0].p.name}</span></div><IChevR className="muted m-row__pfeil" aria-hidden /></div> : null}
        </Card> : null}
        {zeilen.length || ruhend.length || !drucker.length ? <Card title="Drucker" icon={<IPrinter />} onMore={drucker.length ? () => navigate({ world: 'druck' }) : undefined}>
          {drucker.length || zeilen.length ? null : <div className="col" style={{ gap: 8 }}><span className="muted small">Noch kein Drucker angelegt.</span><button className="btn" onClick={() => a.openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}><IPlus width={14} height={14} aria-hidden /> Drucker anlegen</button></div>}
          {zeilen.map((z) => { const d = devices.find((x) => x.id === z.printerId), due = z.stand === 'Ergebnis buchen'; return (
            <div key={z.key} className="m-row m-row--click" {...tipp(() => (z.print ? a.openSheet({ kind: 'druck', printId: z.print.id }) : d ? a.openSheet({ kind: 'geraet', deviceId: d.id }) : navigate({ world: 'druck' })))}><i className="dot" style={{ background: due ? 'var(--jz-faellig, #ffb547)' : 'var(--jz-lauf, #7cc6ff)' }} />
              <div className="col grow" style={{ gap: 1 }}><b className="small m-zwei">{z.name}</b><span className="xs muted">{[d && d.name !== z.name ? d.name : '', due ? '' : z.stand].filter(Boolean).join(' · ')}</span></div>
              {due ? <span className="btn btn--sm btn--primary" aria-hidden>Ergebnis buchen</span> : <span className="m-drucker__pct">{fmtNum(z.pct)} %</span>}<IChevR className="muted m-row__pfeil" aria-hidden /></div>); })}
          {frage ? <Druckfrage key={frage.key} f={frage} now={now.getTime()} className="m-druckfrage" /> : null}
          {ruhend.map((p) => <Ruhezeile key={p.id} p={p} dot={STATUS_COLOR[devices.find((d) => d.id === p.id)?.status ?? 'bereit'] ?? '#4ccf7a'} />)}
        </Card> : null}
        <Card title="Termine & Wartung" icon={<ICal />} addLabel="Termin eintragen" onAdd={termine.length ? neuerTermin : undefined}>
          {(alleTermine || termine.length < 7 ? termine : termine.slice(0, 5)).map((x) => (   // (30.12., wave D) one list as on the desktop: what is overdue first, then by time
            <div key={x.key} {...weich(x.key, () => { const st = useStore.getState(); return x.terminId ? !st.appointments.some((y) => y.id === x.terminId && !y.doneAt) : !!x.wartungId && !st.devices.some((y) => y.maintenance.some((m) => m.id === x.wartungId && !m.done)); })} className="m-row m-row--click m-termin" {...tipp(() => (x.terminId ? a.openSheet({ kind: 'termin', terminId: x.terminId }) : x.deviceId ? a.openSheet({ kind: 'geraet', deviceId: x.deviceId }) : navigate({ world: 'projekte', projectId: x.projectId })))}>
              {x.hakbar || x.wartungId ? <Check on={false} zu={nurLesen} label={`${x.text}: als erledigt markieren`} onClick={() => (x.terminId ? a.tickTermin(x.terminId) : a.toggleMaintenance(x.deviceId as string, x.wartungId as string))} /> : <i className="dot" style={{ background: x.projectId ? 'var(--sym-druck, #7cc6ff)' : 'var(--sym-material, #c59bff)' }} />}
              <span className="grow m-zwei">{x.text}</span><span className={x.late ? 'pill pill--warn xs m-wann' : 'small muted m-wann'}>{x.wann.charAt(0).toUpperCase() + x.wann.slice(1)}</span>
            </div>))}
          {termine.length > 6 && !alleTermine ? <button className="m-leise" onClick={() => setAlleTermine(true)}>{termine.length - 5} weitere zeigen</button> : null}
          {termine.length ? null : <><span {...leer()} className="muted small">Nichts anstehend.</span><button className="btn" onClick={neuerTermin}><IPlus width={14} height={14} aria-hidden /> Termin eintragen</button></>}
        </Card>
      </div>
    </>
  );
}
