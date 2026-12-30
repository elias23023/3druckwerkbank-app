import { druckzeilen, laeufe, tagwerk } from '../lib/tagwerk';
import { useBambu } from '../lib/bambu';
import { useMemo, useState } from 'react';
import { useStore, currentTasks, activeProjects } from '../store';
import { weich, leer } from '../ui/gehen';
import { useShallow } from 'zustand/react/shallow';
import { useNow, greeting, type DayPhase } from '../lib/time';
import { fmtNum, fmtTime } from '../lib/format';
import { wmo, hasPlace } from '../lib/weather';
import { OrtKnopf, openPlace } from '../ui/Ort';
import { useNurLesen, leseGrund } from '../ui/Lesen';
import { PanelColumn, Panel, Check, Progress } from '../ui/Glass';
import { WeatherIcon } from '../ui/WeatherIcon';
import { IMoon, ICheck, IPlay, IPrinter, ISun, IWind, IDrop, IPlus, IChevR } from '../ui/Icons';
import { navigate } from '../router';
import { Weltkopf, Spruchfeld } from '../ui/Felder';
import { Abendsonne } from '../ui/Tagwerk';
import { Tagesfeld, TerminKnopf, useTagesband } from '../ui/Tagesband';
import { tipp } from '../ui/tipp';
import { naechsterSchritt, type Schritt } from '../lib/naechsterSchritt';
import { useStartSperre } from '../lib/startsperre';
import { heuteErledigt, kindWort, tagesAufgaben, tagessatz, verschiebbar, type Aufgabenzeile } from '../lib/heuteplan';
import { jetztWerte, regenAussicht, standText } from '../lib/wetterlage';
import type { Project, Task } from '../types';

/** The one line at the foot of the task panel: a task for today, without a project (a project's tasks are written in the project). */
function AufgabeNeu() {
  const [text, setText] = useState('');
  const nurLesen = useNurLesen();   // (a member who only reads: the line says so before anything is typed, src/ui/Lesen.tsx)
  const add = () => { const title = text.trim(); if (!title) return; const vor = useStore.getState().tasks; useStore.getState().addTask({ title, kind: 'allgemein' }); if (useStore.getState().tasks !== vor) setText(''); };   // (a reader's task is stopped by the guard of the store: the words stay in the line)
  return (
    <div className="heute-neu">
      <input className="input" aria-label="Neue Aufgabe" placeholder={nurLesen ? 'Nur lesen: Aufgaben legen Eigentümer und Bearbeiter an' : 'Aufgabe hinzufügen …'} readOnly={nurLesen} {...leseGrund(nurLesen)} value={text} enterKeyHint="done" maxLength={160}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.repeat) return; e.preventDefault(); add(); }} />
      <button type="button" className="btn btn--icon btn--sm" title="Aufgabe hinzufügen" aria-label="Aufgabe hinzufügen" disabled={!text.trim()} onClick={add}><IPlus width={14} height={14} aria-hidden /></button>
    </div>
  );
}

/** One open task: the tick, the title (it opens the task list of its project), where it belongs and when it is due, "Auf morgen"
 *  (not for a drying: its hour is the end of the drying on the spool, not a plan). */
function Zeile({ z, wo }: { z: Aufgabenzeile; wo: string }) {
  const { t } = z;
  const toggleTask = useStore((s) => s.toggleTask); const postponeTask = useStore((s) => s.postponeTask); const openSheet = useStore((s) => s.openSheet);
  const inhalt = <><span className="heute-zeile__titel ellipsis">{t.title}</span><span className="heute-zeile__wo ellipsis">{wo}</span></>;
  return (
    <div {...weich(t.id, () => !useStore.getState().tasks.some((x) => x.id === t.id && !x.done && !x.skipped))} className="heute-zeile" data-lage={z.lage} data-aufgabe={t.id}>
      <Check on={false} label={`${t.title}: als erledigt markieren`} onClick={() => toggleTask(t.id)} />
      {t.projectId
        ? <button type="button" className="heute-zeile__text" title={`${t.title} · Aufgaben im Projekt öffnen`} aria-label={`${t.title}, ${wo}: Aufgaben im Projekt öffnen`} onClick={() => openSheet({ kind: 'projektDetail', projectId: t.projectId as string, tab: 'aufgaben' })}>{inhalt}</button>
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

const RANG: Record<Schritt['art'], number> = { buchen: 0, starten: 1, aufgabe: 2, planen: 3, abschliessen: 4 };
/** The next step of one running project, with the one button that takes it (the same ways as the head of the opened project). */
function Schrittzeile({ p, s, haupt }: { p: Project; s: Schritt; haupt: boolean }) {
  const openSheet = useStore((st) => st.openSheet); const toggleTask = useStore((st) => st.toggleTask);
  const geh = () => {
    if (s.art === 'planen') openSheet({ kind: 'neuerDruck', projectId: p.id, vorlage: s.printId });   // ("Druck neu planen": the form opens with the failed print's fields)
    else if (s.art === 'abschliessen') openSheet({ kind: 'abschliessen', projectId: p.id });
    else if (s.art === 'aufgabe') { if (s.taskId) toggleTask(s.taskId); }
    else if (s.printId) openSheet({ kind: 'druck', printId: s.printId });
  };
  const knopf = s.art === 'aufgabe' ? 'Abhaken' : s.art === 'abschliessen' ? 'Abschließen' : s.titel;
  return (
    <div className="heute-schritt">
      <button type="button" className="heute-schritt__text" title={`${p.name} öffnen`} onClick={() => navigate({ world: 'projekte', projectId: p.id })}>
        <b className="small ellipsis">{s.art === 'aufgabe' ? s.titel : s.hinweis}</b><span className="xs muted ellipsis">{p.name}</span>
      </button>
      <button type="button" className={`btn btn--sm${haupt ? ' btn--primary' : ''}`} aria-label={`${knopf}: ${s.art === 'aufgabe' ? s.titel : p.name}`} onClick={geh}>{knopf}</button>
    </div>
  );
}

/** The rows "Aufgaben heute" holds without rolling at 1920x1080 and 2000x993. */
const ZEILEN = 6;
export function Heute({ phase }: { phase: DayPhase }) {
  const now = useNow(10_000);   // (Runde 3, T9) percent and rest time of a print move every ten seconds (the full minute is one of the steps); it was every second
  const { tasks, appointments, prints, projects, devices, settings, weather, spools } = useStore(useShallow((s) => ({ tasks: s.tasks, appointments: s.appointments, prints: s.prints, projects: s.projects, devices: s.devices, settings: s.settings, weather: s.weather, spools: s.spools })));
  const sperre = useStartSperre();   // (the plan of the print world decides what can start, here too)
  const startNextPrint = useStore((s) => s.startNextPrint); const openSheet = useStore((s) => s.openSheet);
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
  const queued = prints.filter((p) => p.status === 'wartend').sort((a, b) => a.queueOrder - b.queueOrder);
  const printers = devices.filter((d) => d.kind === 'drucker');
  const pname = (id?: string) => projects.find((p) => p.id === id)?.name;
  const laufend = useMemo(() => activeProjects(projects).filter((p) => !p.isTemplate), [projects]);
  // nothing prints: what each running project waits for, the most pressing first, three at most
  const schritte = useMemo(() => (zeilen.length ? [] : laufend.map((p) => ({ p, s: naechsterSchritt(p, mine, prints, sperre) })).filter((x): x is { p: Project; s: Schritt } => !!x.s).sort((a, b) => RANG[a.s.art] - RANG[b.s.art]).slice(0, 3)), [zeilen.length, laufend, mine, prints, sperre]);
  // a printer that is free while its next print waits: one tap enters the start (the label names the print, not only the printer)
  const startbar = printers.filter((d) => d.status === 'bereit' && !prints.some((p) => p.printerId === d.id && p.status === 'läuft')).map((d) => ({ d, p: queued.find((p) => p.printerId === d.id) })).filter((x) => !!x.p && !sperre(x.p) && !schritte.some((z) => z.s.art === 'starten' && z.s.printId === x.p?.id)).slice(0, 1);   // (not twice: a row of "Als Nächstes" may offer this start already)

  // the weather right now: measured while fresh, else the running hour of the stored forecast (and the field says so), never an old value as the present
  const jetzt = useMemo(() => new Date(minute * 60_000), [minute]);
  const cur = useMemo(() => jetztWerte(weather?.data, jetzt), [weather, jetzt]);
  const aussicht = regenAussicht(weather?.data.hourly ?? [], jetzt, cur?.code);   // (the rule and the word of the band)
  // the day as one line at the foot: everything with an hour, day and night, rain, the solar window (src/ui/Tagesband.tsx)
  const band = useTagesband(now);
  // the greeting says the next thing; in the evening the Tagwerk speaks (what was done today)
  const satz = useMemo(() => tagessatz({ tasks: mine, prints, appointments }, now, { abend: now.getHours() >= 18 ? tagwerk({ prints, devices }, now, { meldungen: gemeldet }).satz || undefined : undefined, amWerk: new Set(laeufe({ prints, devices }, now.getTime(), gemeldet).flatMap((l) => l.printId ?? [])) }), [mine, prints, devices, appointments, gemeldet, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const jung = !printers.length && !laufend.length && !tasks.length && !appointments.length;   // (a workshop with nothing in it yet: the greeting is the one calm sentence)
  const wo = (t: Task) => pname(t.projectId) ?? (t.deviceId ? devices.find((d) => d.id === t.deviceId)?.name : undefined) ?? kindWort(t.kind);

  return (
    <>
      {/* head of the world: the greeting and one sentence about what comes next (the quote of the day has its own field at the right edge) */}
      <Weltkopf title={`${greeting(now)}${settings.userName ? `, ${settings.userName}` : ''}`} sub={satz} className="feld-kopf--gruss feld-kopf--tagessatz" />

      {/* the strip under the island: the hour. What comes next stands on the band at the foot; without a band it says so in one sentence */}
      <div className="heute-time">
        <div className="feld-etikett tagesstand">
          <span>
            {phase === 'nacht' || phase === 'abend' ? <IMoon aria-hidden /> : <ISun aria-hidden />}
            {fmtTime(now)}
          </span>
          {band || jung ? null : <span>Heute steht nichts mit Uhrzeit an.</span>}
        </div>
        {band ? null : <TerminKnopf className="heute-termin-neu" />}
      </div>

      {/* (30.12., wave C) the tasks have the left column to themselves: six rows and the line for a new one stand without rolling.
          The prints moved to the right, under the 3D-Druck island; the next hours of the weather went into the band at the foot. */}
      <PanelColumn side="left" top="36.5%" bottom="29.8%" width="24.5%">
      <Panel className="heute-aufgaben" title="Aufgaben heute" icon={<ICheck />} delay={120}
        right={<span className="heute-zahl xs" aria-label={`${plan.heute ? `${plan.heute} für heute, ` : ''}${plan.offen} offen`}>{plan.heute ? `${plan.heute} heute · ` : ''}{plan.offen} offen</span>}
        foot={<><AufgabeNeu />{erledigt.length ? <button type="button" className="btn btn--sm btn--ghost heute-erledigt" aria-expanded={zeigErledigt} onClick={() => setZeigErledigt((v) => !v)}>Heute erledigt: {erledigt.length}</button> : null}</>}>
        {plan.offen === 0 ? (mine.some((t) => t.done)
          ? <div {...leer()} className="heute-fertig"><Abendsonne className="heute-fertig__sonne" /><b>Alles erledigt.</b></div>
          : <p {...leer()} className="muted small">Noch keine Aufgaben. Schreib unten die erste auf, oder leg sie in einem Projekt an.</p>)
          : (lang ? plan.zeilen.slice(0, ZEILEN - 1) : plan.zeilen).map((z) => <Zeile key={z.t.id} z={z} wo={wo(z.t)} />)}
        {lang ? <button type="button" className="link small heute-weitere" onClick={() => setAlle(true)}>{plan.zeilen.length - ZEILEN + 1} weitere Aufgaben zeigen</button> : null}
        {zeigErledigt && erledigt.length ? <div className="heute-erledigte" role="group" aria-label="Heute erledigt">{erledigt.map((t) => <Erledigt key={t.id} t={t} />)}</div> : null}
      </Panel>
      </PanelColumn>

      <PanelColumn side="right" top="38%" bottom="29.8%" width="23.5%">
      <Panel className="heute-drucke" title={zeilen.length ? 'Aktive Drucke' : 'Als Nächstes'} icon={zeilen.length ? <IPrinter /> : <IPlay />} delay={60}
        right={<span className="heute-kopf">
          {startbar.map(({ d, p }) => <button key={d.id} className="btn btn--sm heute-start" title={`Start eintragen: ${p?.name} auf ${d.name}`} onClick={() => startNextPrint(d.id)}><IPlay width={12} height={12} aria-hidden /><span className="ellipsis">Start: {p?.name}</span></button>)}
          {printers.length ? <button className="btn btn--sm btn--ghost" aria-label="Alle Drucke ansehen" onClick={() => navigate({ world: 'druck' })}>Alle</button> : null}
        </span>}>
        {zeilen.map(({ key, name, print, printerId, pct, stand }) => (
          <div key={key} className="item item--click heute-druck" {...tipp(() => (print ? openSheet({ kind: 'druck', printId: print.id }) : navigate({ world: 'druck' })))}>
            <div className="grow col" style={{ gap: 4 }}>
              <div className="row row--between"><b className="small ellipsis">{name}</b><b className="zahl-gross">{fmtNum(pct)} %</b></div>
              <Progress value={pct} />
              <span className="xs muted ellipsis">{[stand, devices.find((d) => d.id === printerId)?.name, print ? spools.find((s) => s.id === print.spoolId)?.label ?? pname(print.projectId) : ''].filter((x) => !!x && x !== name).join(' · ')}</span>
            </div>
          </div>
        ))}
        {zeilen.length ? null : schritte.map(({ p, s }, i) => <Schrittzeile key={p.id} p={p} s={s} haupt={i === 0} />)}
        {zeilen.length || schritte.length ? null : <>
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
