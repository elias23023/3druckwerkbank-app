import { druckzeilen, laeufe, tagwerk } from '../lib/tagwerk';
import { useBambu } from '../lib/bambu';
import { useMemo, useState } from 'react';
import { useStore, currentTasks, activeProjects } from '../store';
import { weich, leer } from '../ui/gehen';
import { useShallow } from 'zustand/react/shallow';
import { useNow, greeting } from '../lib/time';
import { fmtNum, fmtTime } from '../lib/format';
import { wmo, hasPlace } from '../lib/weather';
import { OrtKnopf, openPlace } from '../ui/Ort';
import { AufgabeNeu } from '../ui/AufgabeNeu';
import { starteDruck } from '../ui/druckStarten';
import { Druckfrage, useDruckfragen } from '../ui/Druckfrage';
import { SPALTE } from '../ui/spalten';
import { PanelColumn, Panel, Check, Progress } from '../ui/Glass';
import { WeatherIcon } from '../ui/WeatherIcon';
import { ICheck, IPlay, IPrinter, ISun, IWind, IDrop, IChevR, IInfo } from '../ui/Icons';
import { navigate } from '../router';
import { Weltkopf, Spruchfeld } from '../ui/Felder';
import { Abendsonne } from '../ui/Tagwerk';
import { Tagesfeld, TerminKnopf, useTagesband } from '../ui/Tagesband';
import { tipp } from '../ui/tipp';
import { schrittreihe, type Vorhaben } from '../lib/naechste';
import { naechsterSchritt, ruhelage } from '../lib/naechsterSchritt';
import { useStartSperre, useStartWarnung } from '../lib/startsperre';
import { heuteErledigt, kindWort, tagesAufgaben, tagessatz, verschiebbar, type Aufgabenzeile } from '../lib/heuteplan';
import { laufsatz } from '../lib/startsatz';
import { jetztWerte, standText } from '../lib/wetterlage';
import { regenAussicht } from '../lib/wettersatz';
import type { Device, PrintJob, Project, Task } from '../types';
import { jetzigeRolle } from '../lib/druckteile.ts';

/** One open task: the tick, the title (it opens the task list of its project, or the device it belongs to, as on the phone), where
 *  it belongs and when it is due, "Auf morgen" (not for a drying: its hour is the end of the drying on the spool, not a plan).
 *  `geraet`: the device of a task without a project, given only while that device exists. */
function Zeile({ z, wo, geraet }: { z: Aufgabenzeile; wo: string; geraet?: string }) {
  const { t } = z;
  const toggleTask = useStore((s) => s.toggleTask); const postponeTask = useStore((s) => s.postponeTask); const openSheet = useStore((s) => s.openSheet);
  const inhalt = <><span className="heute-zeile__titel ellipsis">{t.title}</span>{wo ? <span className="heute-zeile__wo ellipsis">{wo}</span> : null}</>;
  return (
    <div {...weich(t.id, () => !useStore.getState().tasks.some((x) => x.id === t.id && !x.done && !x.skipped))} className="heute-zeile" data-lage={z.lage} data-aufgabe={t.id}>
      <Check on={false} label={`${t.title}: als erledigt markieren`} onClick={() => toggleTask(t.id)} />
      {t.projectId
        ? <button type="button" className="heute-zeile__text" title={`${t.title} · Aufgaben im Projekt öffnen`} aria-label={`${t.title}${wo ? `, ${wo}` : ''}: Aufgaben im Projekt öffnen`} onClick={() => openSheet({ kind: 'projektDetail', projectId: t.projectId as string, tab: 'aufgaben' })}>{inhalt}</button>
        : geraet
          ? <button type="button" className="heute-zeile__text" title={`${t.title} · Gerät öffnen`} aria-label={`${t.title}${wo ? `, ${wo}` : ''}: Gerät öffnen`} onClick={() => openSheet({ kind: 'geraet', deviceId: geraet })}>{inhalt}</button>
          : <span className="heute-zeile__text" title={t.title}>{inhalt}</span>}
      {z.wann ? <span className={z.lage === 'ueber' ? 'pill pill--warn xs heute-zeile__wann' : 'xs muted heute-zeile__wann'}>{z.wann}</span> : null}
      {z.lage === 'spaeter' || !verschiebbar(t) ? null : <button type="button" className="btn btn--icon btn--ghost btn--sm heute-zeile__morgen" title="Auf morgen verschieben" aria-label={`${t.title}: auf morgen verschieben`} onClick={() => postponeTask(t.id)}><IChevR width={14} height={14} aria-hidden /></button>}
    </div>
  );
}

/** A task ticked today: the tick takes it back among the open ones. */
function Erledigt({ t }: { t: Task }) {
  const toggleTask = useStore((s) => s.toggleTask);
  return <div className="heute-zeile heute-zeile--erledigt"><Check on label={`${t.title}: wieder öffnen`} onClick={() => toggleTask(t.id)} /><span className="heute-zeile__text"><span className="heute-zeile__titel ellipsis">{t.title}</span></span><span className="xs muted heute-zeile__wann">{t.doneAt ? fmtTime(t.doneAt) : ''}</span></div>;
}

/** The next step of one running project, with the one button that takes it (the same ways as the head of the opened project). Without a step the milestone that is open is named. */
function Schrittzeile({ v: { p, s, ruhe }, haupt }: { v: Vorhaben<Project>; haupt: boolean }) {
  const openSheet = useStore((st) => st.openSheet); const toggleTask = useStore((st) => st.toggleTask);
  const geh = () => {
    if (!s) navigate({ world: 'projekte', projectId: p.id });
    else if (s.art === 'planen') openSheet({ kind: 'neuerDruck', projectId: p.id, vorlage: s.printId });   // ("Druck neu planen": the form opens with the failed print's fields)
    else if (s.art === 'abschliessen') openSheet({ kind: 'abschliessen', projectId: p.id });
    else if (s.art === 'aufgabe') { if (s.taskId) toggleTask(s.taskId); }
    else if (s.art === 'starten' && s.printId && !s.gesperrt) starteDruck(s.printId);   // (nothing is in the way: it runs with this tap)
    else if (s.printId) openSheet({ kind: 'druck', printId: s.printId });
  };
  const satz = !s ? ruhe?.satz : s.art === 'aufgabe' ? s.titel : s.warnung ? `${s.hinweis} ${s.warnung}.` : s.hinweis;
  const knopf = !s ? 'Öffnen' : s.art === 'aufgabe' ? 'Abhaken' : s.art === 'abschliessen' ? 'Abschließen' : s.titel;
  return (
    <div className="heute-schritt">
      <button type="button" className="heute-schritt__text" title={`${p.name} öffnen`} onClick={() => navigate({ world: 'projekte', projectId: p.id })}>
        <b className="small ellipsis">{p.name}</b><span className="xs muted heute-schritt__satz">{satz}</span>
      </button>
      <button type="button" className={`btn btn--sm${haupt && !s?.warnung ? ' btn--primary' : ''}`} aria-label={`${knopf}: ${s?.art === 'aufgabe' ? s.titel : p.name}`} onClick={geh}>{knopf}</button>
    </div>
  );
}

/** The rows "Aufgaben heute" holds without rolling at 1920x1080 and 2000x993. */
const ZEILEN = 6;
/** ... and so many prints on the wide scene (heute.css): whole rows, the button in the head says how many there are. */
const DRUCKE = 3;
export function Heute() {
  const now = useNow(10_000);   // (Runde 3, T9) percent and rest time of a print move every ten seconds (the full minute is one of the steps); it was every second
  const { tasks, appointments, prints, projects, devices, settings, weather, spools } = useStore(useShallow((s) => ({ tasks: s.tasks, appointments: s.appointments, prints: s.prints, projects: s.projects, devices: s.devices, settings: s.settings, weather: s.weather, spools: s.spools })));
  const sperre = useStartSperre(), warnung = useStartWarnung();   // (the plan of the print world decides what can start, here too)
  const openSheet = useStore((s) => s.openSheet);
  const [zeigErledigt, setZeigErledigt] = useState(false);
  const minute = Math.floor(now.getTime() / 60_000);   // lists and windows move with the minute, not with every tick of the clock
  // (tasks of archived or deleted projects rest with their project)
  const mine = useMemo(() => currentTasks(tasks, projects), [tasks, projects]);
  const [alle, setAlle] = useState(false);
  const plan = useMemo(() => tagesAufgaben(mine, now), [mine, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const lang = !alle && plan.zeilen.length > ZEILEN;   // more tasks than stand in the panel: the pressing ones first, the rest on one tap
  const erledigt = useMemo(() => heuteErledigt(mine, now), [mine, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const place = hasPlace(settings.location);
  // what runs or waits for its result, as the band at the foot and the island's sign see it: the printer's own numbers where it
  // reports, and a print started at the printer without the app is one of them
  const gemeldet = useBambu().devices;
  const zeilen = druckzeilen({ prints, devices }, now.getTime(), gemeldet);
  // a print only the printer knows: one question at a time, the next one follows (two would fill the column)
  const druckfragen = useDruckfragen(now.getTime()), frage = druckfragen[0];
  const queued = prints.filter((p) => p.status === 'wartend').sort((a, b) => a.queueOrder - b.queueOrder);
  const printers = devices.filter((d) => d.kind === 'drucker');
  const pname = (id?: string) => projects.find((p) => p.id === id)?.name;
  const laufend = useMemo(() => activeProjects(projects).filter((p) => !p.isTemplate), [projects]);
  // nothing prints: what the running projects wait for, three at most, the one somebody last worked on before the rest (src/lib/naechste.ts)
  const { schritte, ideen } = useMemo(() => {
    if (zeilen.length) return { schritte: [], ideen: [] };
    const { reihe, ideen } = schrittreihe(laufend.map((p) => { const s = naechsterSchritt(p, mine, prints, sperre, warnung), ruhe = s ? undefined : ruhelage(p, mine, prints); return { p, s, ruhe: ruhe?.milestoneId ? ruhe : undefined }; }), tasks, prints);
    return reihe.length ? { schritte: reihe.slice(0, 3), ideen: [] } : ideen.length === 1 ? { schritte: ideen, ideen: [] } : { schritte: [], ideen };
  }, [zeilen.length, laufend, mine, tasks, prints, sperre, warnung]);
  // a printer that is free while its next print waits: one tap enters the start (the label names the print, not only the printer)
  const startbar = printers.filter((d) => d.status === 'bereit' && !prints.some((p) => p.printerId === d.id && p.status === 'läuft') && !druckfragen.some((f) => f.g.printerId === d.id)).map((d) => ({ d, p: queued.find((p) => p.printerId === d.id) })).filter((x) => !!x.p && !sperre(x.p) && !schritte.some((z) => z.s?.art === 'starten' && z.s.printId === x.p?.id)).slice(0, 1);   // (not twice: a row of "Als Nächstes" may offer this start already)

  // the weather right now: measured while fresh, else the running hour of the stored forecast (and the field says so), never an old value as the present
  const jetzt = useMemo(() => new Date(minute * 60_000), [minute]);
  const cur = useMemo(() => jetztWerte(weather?.data, jetzt), [weather, jetzt]);
  const aussicht = regenAussicht(weather?.data.hourly ?? [], jetzt, cur?.code);   // (the rule and the word of the band)
  // the day as one line at the foot: everything with an hour, day and night, rain, the solar window (src/ui/Tagesband.tsx)
  const band = useTagesband(now);
  // the greeting says the next thing; in the evening the Tagwerk speaks (what was done today)
  const satz = useMemo(() => tagessatz({ tasks: mine, prints, appointments }, now, { druck: laufsatz(laeufe({ prints, devices }, now.getTime(), gemeldet), now.getTime()), abend: now.getHours() >= 18 ? tagwerk({ prints, devices }, now, { meldungen: gemeldet }).satz || undefined : undefined, amWerk: new Set(laeufe({ prints, devices }, now.getTime(), gemeldet).flatMap((l) => l.printId ?? [])) }), [mine, prints, devices, appointments, gemeldet, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const wo = (t: Task) => pname(t.projectId) ?? (t.deviceId ? devices.find((d) => d.id === t.deviceId)?.name : undefined) ?? (t.kind && t.kind !== 'allgemein' ? kindWort(t.kind) : '');   // ("Aufgabe" behind a task says nothing)
  const geraet = (t: Task) => (t.projectId ? undefined : devices.find((d) => d.id === t.deviceId)?.id);   // (as on the phone: without a project the words open the device)
  // the next start has a row of its own under the prints, its name cut to half in the head; only beside three prints there is no row left for it
  const zeile = zeilen.length < DRUCKE;
  const startknopf = (d: Device, p: PrintJob) => { const grund = warnung(p), wort = `Start eintragen: ${p.name} auf ${d.name}${grund ? `. ${grund}` : ''}`;   // (with a warning the print's sheet opens and says it, as in the print world)
    return <button key={d.id} className="btn btn--sm heute-start" title={wort} aria-label={wort} onClick={() => starteDruck(p.id)}>{grund ? <IInfo width={13} height={13} aria-hidden /> : <IPlay width={12} height={12} aria-hidden />}{zeile ? 'Starten' : `${d.name} starten`}</button>; };

  const gedraengt = !!frage && zeilen.length > 1;   // (a question beside other prints: its buttons stood half under the edge)

  return (
    <>
      {/* head of the world: the greeting and one sentence about what comes next (the quote of the day has its own field at the right edge) */}
      <Weltkopf title={`${greeting(now)}${settings.userName ? `, ${settings.userName}` : ''}`} sub={satz} className="feld-kopf--gruss feld-kopf--tagessatz" />

      {/* (30.12., wave C) the tasks have the left column to themselves: six rows and the line for a new one stand without rolling.
          The prints moved to the right, under the 3D-Druck island; the next hours of the weather went into the band at the foot. */}
      <PanelColumn side="left" top="36.5%" bottom="29.8%" width={SPALTE}>
      <Panel className="heute-aufgaben" title="Aufgaben heute" icon={<ICheck />} delay={120}
        right={<span className="heute-zahl xs" aria-label={`${plan.heute ? `${plan.heute} für heute, ` : ''}${plan.offen} offen`}>{plan.heute ? `${plan.heute} heute · ` : ''}{plan.offen} offen</span>}
        foot={<><AufgabeNeu />{erledigt.length ? <button type="button" className="btn btn--sm btn--ghost heute-erledigt" aria-expanded={zeigErledigt} onClick={() => setZeigErledigt((v) => !v)}>Heute erledigt: {erledigt.length}</button> : null}{/* (without a band nothing has an hour: the way to an appointment stands here then) */}{band ? null : <TerminKnopf className="heute-termin-neu" />}</>}>
        {plan.offen === 0 ? (mine.some((t) => t.done)
          ? <div {...leer()} className="heute-fertig"><Abendsonne className="heute-fertig__sonne" /><b>Alles erledigt.</b></div>
          : <p {...leer()} className="muted small">Noch keine Aufgaben. Schreib unten die erste auf, oder leg sie in einem Projekt an.</p>)
          : (lang ? plan.zeilen.slice(0, ZEILEN - 1) : plan.zeilen).map((z) => <Zeile key={z.t.id} z={z} wo={wo(z.t)} geraet={geraet(z.t)} />)}
        {lang ? <button type="button" className="link small heute-weitere" onClick={() => setAlle(true)}>{plan.zeilen.length - ZEILEN + 1} weitere Aufgaben zeigen</button> : null}
        {zeigErledigt && erledigt.length ? <div className="heute-erledigte" role="group" aria-label="Heute erledigt">{erledigt.map((t) => <Erledigt key={t.id} t={t} />)}</div> : null}
      </Panel>
      </PanelColumn>

      <PanelColumn side="right" top="36.5%" bottom={gedraengt ? '26.5%' : '29.8%'} width={SPALTE}>
      <Panel className={`heute-drucke${zeilen.length > 2 ? ' heute-drucke--dicht' : ''}${gedraengt ? ' heute-drucke--frage' : ''}`} title={zeilen.length ? 'Aktive Drucke' : 'Als Nächstes'} icon={zeilen.length ? <IPrinter /> : <IPlay />} delay={60}
        right={<span className="heute-kopf">
          {zeile ? null : startbar.map(({ d, p }) => (p ? startknopf(d, p) : null))}
          {printers.length ? <button className="btn btn--sm btn--ghost" aria-label={zeilen.length > DRUCKE ? `Alle ${zeilen.length} Drucke ansehen` : 'Alle Drucke ansehen'} onClick={() => navigate({ world: 'druck' })}>{zeilen.length > DRUCKE ? `Alle ${zeilen.length}` : 'Alle'}</button> : null}
        </span>}>
        {zeilen.map(({ key, name, print, printerId, pct, stand }) => (frage && !print && printerId === frage.g.printerId
          ? <div key={frage.key} className="heute-frage"><div className="heute-frage__stand"><Progress value={pct} /><b className="zahl-gross">{fmtNum(pct)} %</b></div><Druckfrage f={frage} now={now.getTime()} /></div>
          : <div key={key} className="item item--click heute-druck" {...tipp(() => (print ? openSheet({ kind: 'druck', printId: print.id }) : navigate({ world: 'druck' })))}>
            <div className="grow col" style={{ gap: 4 }}>
              <div className="row row--between"><b className="small ellipsis">{name}</b><b className="zahl-gross">{fmtNum(pct)} %</b></div>
              <Progress value={pct} />
              <span className="xs muted ellipsis">{[stand, devices.find((d) => d.id === printerId)?.name, print ? spools.find((s) => s.id === jetzigeRolle(print))?.label ?? pname(print.projectId) : ''].filter((x) => !!x && x !== name).join(' · ')}</span>
            </div>
          </div>
        ))}
        {zeile ? startbar.map(({ d, p }) => (p ? <div key={d.id} className="heute-schritt heute-naechster"><button type="button" className="heute-schritt__text" title="Druck öffnen" onClick={() => openSheet({ kind: 'druck', printId: p.id })}><b className="small ellipsis">{p.name}</b><span className="xs muted ellipsis">{`${d.name} ist frei${warnung(p) ? ` · ${warnung(p)}` : ''}`}</span></button>{startknopf(d, p)}</div> : null)) : null}
        {zeilen.length ? null : schritte.map((v, i) => <Schrittzeile key={v.p.id} v={v} haupt={i === 0} />)}
        {ideen.length ? <div className="heute-schritt"><button type="button" className="heute-schritt__text" title="Projekte ansehen" onClick={() => navigate({ world: 'projekte' })}><b className="small ellipsis">{fmtNum(ideen.length)} Ideen warten</b><span className="xs muted ellipsis">Zuletzt notiert: {ideen[0].p.name}</span></button><button type="button" className="btn btn--sm btn--primary" onClick={() => navigate({ world: 'projekte' })}>Ansehen</button></div> : null}
        {zeilen.length || schritte.length || ideen.length ? null : <>
          {printers.length === 0
            ? <div className="heute-schritt"><span className="heute-schritt__text"><b className="small">Noch kein Drucker angelegt.</b><span className="xs muted">Mit ihm beginnt die Werkstatt.</span></span><button className="btn btn--sm btn--primary" onClick={() => openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}>Drucker anlegen</button></div>
            : <p className="muted small">{`Kein Druck läuft gerade.${queued[0] ? ` Nächster: ${queued[0].name}.` : ''}`}</p>}
          {laufend.length === 0 ? <div className="heute-schritt"><span className="heute-schritt__text"><b className="small">Noch kein Projekt.</b><span className="xs muted">Eine Idee reicht für den Anfang.</span></span><button className={`btn btn--sm${printers.length ? ' btn--primary' : ''}`} onClick={() => openSheet({ kind: 'projektForm' })}>Neues Projekt</button></div> : null}
        </>}
      </Panel>

      <Panel className="heute-wetter" title="Wetter" icon={<ISun />} delay={100}
        right={place ? <span className="heute-kopf"><OrtKnopf name={settings.location.name} kurz /><button className="btn btn--sm btn--ghost" aria-label="Wetter: mehr" onClick={() => navigate({ world: 'wetter' })}>Mehr</button></span> : undefined}>
        {!place ? <div className="heute-schritt"><span className="heute-schritt__text"><b className="small">Noch kein Ort gewählt.</b><span className="xs muted">Wetter und Druckfenster kommen vom Ort.</span></span><button className="btn btn--sm" onClick={openPlace}>Ort wählen</button></div> : cur ? (
            <div className="row" title={`Open-Meteo · ${standText(weather?.fetchedAt ?? '', now)}`}><WeatherIcon code={cur.code} isDay={cur.isDay} size={36} /><div className="col"><b className="heute-grad">{fmtNum(cur.temp)} °C</b><span className="small muted">{[wmo(cur.code).label, cur.art === 'vorhersage' ? 'laut Vorhersage' : '', aussicht].filter(Boolean).join(' · ')}</span></div>
              <div className="col xs muted heute-werte">{cur.humidity === undefined ? null : <span><IDrop width={13} height={13} />Feuchte {cur.humidity} %</span>}<span><IWind width={13} height={13} />Wind {fmtNum(cur.wind)} km/h</span></div></div>
        ) : <p className="muted small">{weather?.data.hourly.length ? 'Die gespeicherte Vorhersage reicht nicht mehr bis jetzt.' : weather?.error ? 'Wetter nicht verfügbar.' : 'Wetter wird geladen …'}</p>}
      </Panel>
      </PanelColumn>

      {/* the foot of the day: one line from now into the night (an empty workshop without a place has none) */}
      {band ? <div className="bottom-row heute-unten"><Tagesfeld now={now} b={band} /></div> : null}
      <Spruchfeld />
    </>
  );
}
