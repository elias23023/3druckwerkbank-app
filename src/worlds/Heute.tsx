import { tagwerk, wartungsTermine } from '../lib/tagwerk';
import { useMemo, useState } from 'react';
import { useStore, printProgress, printRemainingMin, availableGrams, currentTasks, activeProjects } from '../store';
import { weich, leer } from '../ui/gehen';
import { useShallow } from 'zustand/react/shallow';
import { useNow, greeting, sameDay, type DayPhase } from '../lib/time';
import { fmtDuration, fmtNum, fmtTime, fmtGrams } from '../lib/format';
import { bestPvWindow, todayDaily, wmo, dryWindow, hasPlace } from '../lib/weather';
import { OrtKnopf, openPlace } from '../ui/Ort';
import { useNurLesen, leseGrund } from '../ui/Lesen';
import { PanelColumn, Panel, Check, Progress } from '../ui/Glass';
import { WeatherIcon } from '../ui/WeatherIcon';
import { IMoon, ICal, ICheck, IEnergy, IPlay, IPrinter, ISun, IWind, IDrop, ISpool, IPlus, IChevR } from '../ui/Icons';
import { navigate } from '../router';
import { Weltkopf, Spruchfeld } from '../ui/Felder';
import { Abendsonne } from '../ui/Tagwerk';
import { tipp } from '../ui/tipp';
import { sunTurn } from '../lib/sun';
import { naechsterSchritt, type Schritt } from '../lib/naechsterSchritt';
import { ansteht, heuteErledigt, kindWort, naechstesEreignis, spaetWort, tagesAufgaben, tagessatz, trockenfenster, verschiebbar, type Aufgabenzeile } from '../lib/heuteplan';
import { jetztWerte, standText } from '../lib/wetterlage';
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
    <div {...weich(t.id, () => !useStore.getState().tasks.some((x) => x.id === t.id && !x.done && !x.skipped))} className="heute-zeile" data-lage={z.lage}>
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

export function Heute({ phase }: { phase: DayPhase }) {
  const now = useNow(10_000);   // (Runde 3, T9) percent and rest time of a print move every ten seconds (the full minute is one of the steps); it was every second
  const { tasks, prints, projects, devices, appointments, settings, weather, spools } = useStore(useShallow((s) => ({ tasks: s.tasks, prints: s.prints, projects: s.projects, devices: s.devices, appointments: s.appointments, settings: s.settings, weather: s.weather, spools: s.spools })));
  const startNextPrint = useStore((s) => s.startNextPrint); const openSheet = useStore((s) => s.openSheet); const toggleMaintenance = useStore((s) => s.toggleMaintenance);
  const [zeigErledigt, setZeigErledigt] = useState(false);
  const today = todayDaily(weather?.data, now);
  const minute = Math.floor(now.getTime() / 60_000);   // lists and windows move with the minute, not with every tick of the clock
  // (tasks of archived or deleted projects rest with their project)
  const mine = useMemo(() => currentTasks(tasks, projects), [tasks, projects]);
  const plan = useMemo(() => tagesAufgaben(mine, now), [mine, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const erledigt = useMemo(() => heuteErledigt(mine, now), [mine, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const place = hasPlace(settings.location); const solar = settings.pvKwp > 0;
  const running = prints.filter((p) => p.status === 'läuft');
  const queued = prints.filter((p) => p.status === 'wartend').sort((a, b) => a.queueOrder - b.queueOrder);
  const printers = devices.filter((d) => d.kind === 'drucker');
  const pname = (id?: string) => projects.find((p) => p.id === id)?.name;
  const laufend = useMemo(() => activeProjects(projects).filter((p) => !p.isTemplate), [projects]);
  // nothing prints: what each running project waits for, the most pressing first, three at most
  const schritte = useMemo(() => (running.length ? [] : laufend.map((p) => ({ p, s: naechsterSchritt(p, mine, prints) })).filter((x): x is { p: Project; s: Schritt } => !!x.s).sort((a, b) => RANG[a.s.art] - RANG[b.s.art]).slice(0, 3)), [running.length, laufend, mine, prints]);
  // a printer that is free while its next print waits: one tap enters the start (the label names the print, not only the printer)
  const startbar = printers.filter((d) => d.status === 'bereit' && !prints.some((p) => p.printerId === d.id && p.status === 'läuft')).map((d) => ({ d, p: queued.find((p) => p.printerId === d.id) })).filter((x) => !!x.p).slice(0, 1);

  const pv = useMemo(() => (weather?.data.hourly.length ? bestPvWindow(weather.data.hourly, settings.pvKwp, 3, now) : null), [weather, settings.pvKwp, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const dry = useMemo(() => (weather?.data.hourly.length ? dryWindow(weather.data.hourly, 3, now) : null), [weather, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  // the weather right now: measured while fresh, else the running hour of the stored forecast (and the field says so), never an old value as the present
  const jetzt = useMemo(() => new Date(minute * 60_000), [minute]);
  const cur = useMemo(() => jetztWerte(weather?.data, jetzt), [weather, jetzt]);
  const turn = sunTurn(weather?.data, now);   // "Sonnenuntergang in …": the same helper as the ring
  const nextHours = (weather?.data.hourly ?? []).filter((h) => new Date(h.time).getTime() >= now.getTime() - 3600_000).slice(0, 6);
  const rainSoon = nextHours.find((h) => h.precipProb >= 50);
  const reicht = nextHours.length > 0;   // the stored forecast still reaches now
  // appointments, the dates of the projects and maintenance in one list (overdue first)
  const kommt = useMemo(() => ansteht({ appointments, projects, wartung: wartungsTermine(devices, now, 7 * 24) }, now), [appointments, projects, devices, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const matJob = running[0] ?? queued[0];
  const matSpool = matJob ? spools.find((s) => s.id === matJob.spoolId) : undefined;
  const windowText = pv ? (sameDay(new Date(pv.start), now) ? `Heute gutes Druckfenster` : `Morgen gutes Druckfenster`) : 'Kein Solarfenster in Sicht';
  // without a solar plant the panel names the weather only: the next dry, calm hours of daylight
  const trocken = trockenfenster(dry?.start, now);
  // the greeting says the next thing; in the evening the Tagwerk speaks (what was done today)
  const satz = useMemo(() => tagessatz({ tasks: mine, prints }, now, { abend: now.getHours() >= 18 ? tagwerk({ prints, devices }, now).satz || undefined : undefined }), [mine, prints, devices, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const ereignis = useMemo(() => naechstesEreignis({ prints, tasks: mine, appointments }, now), [prints, mine, appointments, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const wo = (t: Task) => pname(t.projectId) ?? (t.deviceId ? devices.find((d) => d.id === t.deviceId)?.name : undefined) ?? kindWort(t.kind);
  const unten = [kommt.length > 0, !!matSpool, place].filter(Boolean).length;

  return (
    <>
      {/* head of the world: the greeting and one sentence about what comes next (the quote of the day has its own field at the right edge) */}
      <Weltkopf title={`${greeting(now)}${settings.userName ? `, ${settings.userName}` : ''}`} sub={satz} className="feld-kopf--gruss feld-kopf--tagessatz" />

      {/* the strip under the island says what stands nowhere else: the hour and the next thing with an hour */}
      <div className="heute-time">
        <div className="feld-etikett tagesstand">
          <span>
            {phase === 'nacht' || phase === 'abend' ? <IMoon aria-hidden /> : <ISun aria-hidden />}
            {fmtTime(now)}
          </span>
          {ereignis ? <span>{ereignis.art === 'druck' || ereignis.art === 'ergebnis' ? <IPrinter aria-hidden /> : ereignis.art === 'aufgabe' ? <ICheck aria-hidden /> : <ICal aria-hidden />}{ereignis.text}</span> : null}
        </div>
      </div>

      {/* both fields are as high as their content; the tasks may take the rest and scroll (30.12.: both the same height cut the third task in half);
          the column reaches from under the label of the small Projekte island to just above the bottom row */}
      <PanelColumn side="left" top="36.5%" bottom="26%" width="24.5%">
      <Panel className="heute-drucke" title={running.length ? 'Aktive Drucke' : 'Als Nächstes'} icon={running.length ? <IPrinter /> : <IPlay />} delay={60}
        right={<span className="heute-kopf">
          {startbar.map(({ d, p }) => <button key={d.id} className="btn btn--sm heute-start" title={`Start eintragen: ${p?.name} auf ${d.name}`} onClick={() => startNextPrint(d.id)}><IPlay width={12} height={12} aria-hidden /><span className="ellipsis">Start: {p?.name}</span></button>)}
          {printers.length ? <button className="btn btn--sm btn--ghost" aria-label="Alle Drucke ansehen" onClick={() => navigate({ world: 'druck' })}>Alle</button> : null}
        </span>}>
        {running.map((p) => (
          <div key={p.id} className="item item--click heute-druck" {...tipp(() => openSheet({ kind: 'druck', printId: p.id }))}>
            <div className="grow col" style={{ gap: 4 }}>
              <div className="row row--between"><b className="small ellipsis">{p.name}</b><b className="zahl-gross">{fmtNum(printProgress(p, now.getTime()) * 100)} %</b></div>
              <Progress value={printProgress(p, now.getTime()) * 100} />
              <span className="xs muted ellipsis">{[p.resultDue ? 'Ergebnis buchen' : `noch ${fmtDuration(printRemainingMin(p, now.getTime()))}`, devices.find((d) => d.id === p.printerId)?.name, spools.find((s) => s.id === p.spoolId)?.label ?? pname(p.projectId)].filter(Boolean).join(' · ')}</span>
            </div>
          </div>
        ))}
        {running.length ? null : schritte.map(({ p, s }, i) => <Schrittzeile key={p.id} p={p} s={s} haupt={i === 0} />)}
        {running.length || schritte.length ? null : <>
          {printers.length === 0
            ? <div className="heute-schritt"><span className="heute-schritt__text"><b className="small">Noch kein Drucker angelegt.</b><span className="xs muted">Mit ihm beginnt die Werkstatt.</span></span><button className="btn btn--sm btn--primary" onClick={() => openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}>Drucker anlegen</button></div>
            : <p className="muted small">{`Kein Druck läuft gerade.${queued[0] ? ` Nächster: ${queued[0].name}.` : ''}`}</p>}
          {laufend.length === 0 ? <div className="heute-schritt"><span className="heute-schritt__text"><b className="small">Noch kein Projekt.</b><span className="xs muted">Eine Idee reicht für den Anfang.</span></span><button className={`btn btn--sm${printers.length ? ' btn--primary' : ''}`} onClick={() => openSheet({ kind: 'projektForm' })}>Neues Projekt</button></div> : null}
        </>}
      </Panel>

      <Panel className="heute-aufgaben" title="Aufgaben heute" icon={<ICheck />} delay={120}
        right={<span className="heute-zahl xs" aria-label={`${plan.heute ? `${plan.heute} für heute, ` : ''}${plan.offen} offen`}>{plan.heute ? `${plan.heute} heute · ` : ''}{plan.offen} offen</span>}
        foot={<><AufgabeNeu />{erledigt.length ? <button type="button" className="btn btn--sm btn--ghost heute-erledigt" aria-expanded={zeigErledigt} onClick={() => setZeigErledigt((v) => !v)}>Heute erledigt: {erledigt.length}</button> : null}</>}>
        {plan.offen === 0 ? (mine.some((t) => t.done)
          ? <div {...leer()} className="heute-fertig"><Abendsonne className="heute-fertig__sonne" /><b>Alles erledigt.</b></div>
          : <p {...leer()} className="muted small">Noch keine Aufgaben. Schreib unten die erste auf, oder leg sie in einem Projekt an.</p>)
          : plan.zeilen.map((z) => <Zeile key={z.t.id} z={z} wo={wo(z.t)} />)}
        {zeigErledigt && erledigt.length ? <div className="heute-erledigte" role="group" aria-label="Heute erledigt">{erledigt.map((t) => <Erledigt key={t.id} t={t} />)}</div> : null}
      </Panel>
      </PanelColumn>

      {/* one field for the weather: now, and the next hours below (they were a field of their own until 30.12.) */}
      <PanelColumn side="right" top="38%" bottom="27%" width="23%">
      <Panel className="heute-wetter" title="Wetter" icon={<ISun />} delay={100} right={place ? <OrtKnopf name={settings.location.name} kurz /> : undefined}
        foot={place ? <><span className="xs faint">{weather ? `Open-Meteo · ${standText(weather.fetchedAt, now) || '–'}` : ''}</span><button className="btn btn--sm btn--ghost" style={{ marginLeft: 'auto' }} onClick={() => navigate({ world: 'wetter' })}>Mehr</button></> : undefined}>
        {!place ? <div className="heute-schritt"><span className="heute-schritt__text"><b className="small">Noch kein Ort gewählt.</b><span className="xs muted">Wetter und Druckfenster kommen vom Ort.</span></span><button className="btn btn--sm" onClick={openPlace}>Ort wählen</button></div> : cur ? (
          <>
            <div className="row"><WeatherIcon code={cur.code} isDay={cur.isDay} size={40} /><div className="col"><b style={{ fontSize: 28, lineHeight: 1 }}>{fmtNum(cur.temp)} °C</b><span className="small muted">{wmo(cur.code).label}{cur.art === 'vorhersage' ? ' · laut Vorhersage' : ''}</span></div>
              <div className="col xs muted" style={{ marginLeft: 'auto', gap: 3 }}>{cur.humidity === undefined ? null : <span className="row" style={{ gap: 4 }}><IDrop width={13} height={13} />Luftfeuchte {cur.humidity} %</span>}<span className="row" style={{ gap: 4 }}><IWind width={13} height={13} />Wind {fmtNum(cur.wind)} km/h</span>{today ? <span className="row" style={{ gap: 4 }}><ISun width={13} height={13} />{fmtTime(today.sunrise)}–{fmtTime(today.sunset)}</span> : null}</div></div>
            <p className="small feld-sonne">{turn ? <><ISun width={13} height={13} />{turn.text}{' · '}</> : null}{rainSoon ? `Regen wahrscheinlich ab ${fmtTime(rainSoon.time)} (${rainSoon.precipProb} %)` : nextHours.length ? 'vorerst trocken' : ''}</p>
            {nextHours.length ? <div className="hours-mini heute-stunden" aria-label="Die nächsten Stunden: zur Wetterwelt" {...tipp(() => navigate({ world: 'wetter' }))}>{nextHours.map((h, i) => <div key={h.time}><span className="muted">{i === 0 ? 'jetzt' : fmtTime(h.time).slice(0, 5)}</span><WeatherIcon code={h.code} isDay={h.isDay} size={16} /><b>{fmtNum(h.temp)}°</b><span className="muted">{h.precipProb} %</span></div>)}</div> : null}
          </>
        ) : <p className="muted small">{weather?.data.hourly.length ? 'Die gespeicherte Vorhersage reicht nicht mehr bis jetzt.' : weather?.error ? 'Wetter nicht verfügbar.' : 'Wetter wird geladen …'}</p>}
      </Panel>
      </PanelColumn>

      {/* the foot of the day: only fields that have something to say (an empty workshop has none) */}
      {unten ? <div className={`bottom-row heute-unten heute-unten--${unten}`}>
        {kommt.length ? <Panel className="heute-kommt" title="Was ansteht" icon={<ICal />} delay={200} right={<span className="heute-zahl xs">{kommt.length}</span>}>
          {kommt.slice(0, 6).map((a) => a.art === 'wartung' ? (
            <div key={a.key} {...weich(a.key, () => !useStore.getState().devices.some((x) => x.maintenance.some((y) => y.id === a.wartungId && !y.done)))} className="heute-termin">
              <Check on={false} label={`${a.text}: als erledigt markieren`} onClick={() => toggleMaintenance(a.deviceId as string, a.wartungId as string)} />
              <button type="button" className="heute-termin__text ellipsis" title="Wartung des Geräts öffnen" onClick={() => openSheet({ kind: 'geraet', deviceId: a.deviceId as string })}>{a.text}</button>
              <span className={a.late ? 'pill pill--warn xs' : 'xs muted'}>{a.wann}</span>
            </div>
          ) : (
            <div key={a.key} className="heute-termin">
              <span className="heute-termin__punkt" data-art={a.art} aria-hidden />
              {a.projectId ? <button type="button" className="heute-termin__text ellipsis" title="Projekt öffnen" onClick={() => navigate({ world: 'projekte', projectId: a.projectId })}>{a.text}</button> : <span className="heute-termin__text ellipsis">{a.text}</span>}
              <span className={a.late ? 'pill pill--warn xs' : 'xs muted'}>{a.late ? spaetWort(a.wann) : a.wann}</span>
            </div>
          ))}
        </Panel> : null}
        {matSpool ? <Panel title="Materialhinweis" icon={<ISpool />} delay={240}
          right={<button className="btn btn--sm btn--ghost" style={{ marginLeft: 'auto' }} onClick={() => navigate({ world: 'material' })}>Material</button>}>
          <div className="row heute-material" title={`${matSpool.label} öffnen`} {...tipp(() => openSheet({ kind: 'spule', spoolId: matSpool.id }))}><span className="swatch" style={{ background: matSpool.colorHex, width: 28, height: 28 }} /><div className="col grow" style={{ gap: 2 }}><b className="small">{matSpool.label}</b><span className="xs muted">{fmtGrams(availableGrams(matSpool))} frei · für {matJob?.name}</span><Progress value={(availableGrams(matSpool) / Math.max(1, matSpool.initialGrams)) * 100} /></div></div>
        </Panel> : null}
        {place ? <Panel title="Druckfenster" icon={<IEnergy />} delay={320}>
          <div className="row heute-fenster" title="Zur Wetterwelt" {...tipp(() => navigate({ world: 'wetter' }))}>
            <ISun width={30} height={30} style={{ color: 'var(--wx-sonne, #ffd77a)' }} />
            {solar
              ? <div className="col" style={{ gap: 1 }}><b className="small">{windowText}</b><span className="xs muted">{pv ? `ab ${fmtTime(pv.start)} Uhr · ≈ ${fmtNum(pv.kwh, 1)} kWh Solar` : dry ? `Trocken ab ${fmtTime(dry.start)}` : 'PV-Schätzung aus Globalstrahlung'}</span></div>
              : <div className="col" style={{ gap: 1 }}><b className="small">{reicht ? trocken.titel : weather?.error ? 'Wetter nicht verfügbar' : weather ? 'Vorhersage nicht mehr aktuell' : 'Wetter wird geladen …'}</b><span className="xs muted">{reicht ? trocken.zeile : ''}</span></div>}
          </div>
          {solar ? <span className="pill pill--warn xs" style={{ alignSelf: 'flex-start' }}>Schätzung · {settings.pvKwp} kWp</span> : null}
        </Panel> : null}
      </div> : null}
      <Spruchfeld />
    </>
  );
}
