import { wartungsTermine } from '../lib/tagwerk';
import { useMemo } from 'react';
import { useStore, printProgress, printRemainingMin, availableGrams, currentTasks, activeProjects } from '../store';
import { weich, leer } from '../ui/gehen';
import { useShallow } from 'zustand/react/shallow';
import { useNow, greeting, sameDay, type DayPhase } from '../lib/time';
import { fmtDuration, fmtNum, fmtTime, relTime, fmtGrams, fmtDate } from '../lib/format';
import { bestPvWindow, todayDaily, wmo, dryWindow, hasPlace } from '../lib/weather';
import { KeinOrt, OrtKnopf } from '../ui/Ort';
import { PanelColumn, Panel, Check, Progress } from '../ui/Glass';
import { WeatherIcon } from '../ui/WeatherIcon';
import { IMoon, ICal, ICheck, IEnergy, IPlay, IPrinter, ISun, IWind, IDrop, ISkip, ISpool, IWrench, IClock, ICube } from '../ui/Icons';
import { navigate } from '../router';
import { Weltkopf, Spruchfeld } from '../ui/Felder';
import { sunTurn } from '../lib/sun';

export function Heute({ phase }: { phase: DayPhase }) {
  const now = useNow(1000);
  const { tasks, prints, projects, devices, appointments, settings, weather, spools } = useStore(useShallow((s) => ({ tasks: s.tasks, prints: s.prints, projects: s.projects, devices: s.devices, appointments: s.appointments, settings: s.settings, weather: s.weather, spools: s.spools })));
  const toggleTask = useStore((s) => s.toggleTask); const skipTask = useStore((s) => s.skipTask); const startNextPrint = useStore((s) => s.startNextPrint); const openSheet = useStore((s) => s.openSheet); const toggleMaintenance = useStore((s) => s.toggleMaintenance);
  const today = todayDaily(weather?.data, now);
  // (tasks of archived or deleted projects rest with their project)
  const mine = currentTasks(tasks, projects);
  const open = mine.filter((t) => !t.done && !t.skipped).sort((a, b) => a.order - b.order);
  const place = hasPlace(settings.location); const solar = settings.pvKwp > 0;
  const newest = activeProjects(projects)[0];
  const running = prints.filter((p) => p.status === 'läuft');
  const queued = prints.filter((p) => p.status === 'wartend').sort((a, b) => a.queueOrder - b.queueOrder);
  const printers = devices.filter((d) => d.kind === 'drucker');
  const pname = (id?: string) => projects.find((p) => p.id === id)?.name;

  const minute = Math.floor(now.getTime() / 60_000);   // the windows move with the minute, not with every tick of the clock
  const pv = useMemo(() => (weather?.data.hourly.length ? bestPvWindow(weather.data.hourly, settings.pvKwp, 3, now) : null), [weather, settings.pvKwp, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const dry = useMemo(() => (weather?.data.hourly.length ? dryWindow(weather.data.hourly, 3, now) : null), [weather, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = weather?.data.hourly.length ? weather.data.current : undefined;
  const turn = sunTurn(weather?.data, now);   // "Sonnenuntergang in …": the same helper as the ring
  const nextHours = (weather?.data.hourly ?? []).filter((h) => new Date(h.time).getTime() >= now.getTime() - 3600_000).slice(0, 6);
  const rainSoon = nextHours.find((h) => h.precipProb >= 50);
  const upcoming = appointments.filter((a) => new Date(a.at).getTime() > now.getTime() - 3600_000).sort((a, b) => a.at.localeCompare(b.at)).slice(0, 2);
  const due = wartungsTermine(devices, now, 72).slice(0, 2);
  const matJob = running[0] ?? queued[0];
  const matSpool = matJob ? spools.find((s) => s.id === matJob.spoolId) : undefined;
  const windowText = pv ? (sameDay(new Date(pv.start), now) ? `Heute gutes Druckfenster` : `Morgen gutes Druckfenster`) : 'Kein Solarfenster in Sicht';
  // without a solar plant the panel names the weather only: the next dry, calm hours of daylight
  const dryText = dry ? `${sameDay(new Date(dry.start), now) ? 'Heute' : 'Morgen'} trocken und ruhig` : 'Kein trockenes Fenster in Sicht';

  return (
    <>
      {/* head of the world: the greeting (the quote of the day has its own field at the right edge, the place is in the weather panel) */}
      <Weltkopf title={`${greeting(now)}${settings.userName ? `, ${settings.userName}` : ''}`} sub="Heute ist ein guter Tag, etwas zu erschaffen." className="feld-kopf--gruss" />

      <div className="heute-time">
        <div className="feld-etikett tagesstand">
          <span>
            {phase === 'nacht' || phase === 'abend' ? <IMoon aria-hidden /> : <ISun aria-hidden />}
            {phase === 'nacht' ? 'Nacht' : phase === 'tag' ? 'Tag' : phase === 'morgen' ? 'Morgen' : 'Abend'}
          </span>
          <span><ICheck aria-hidden />{open.length} offen</span>
          <span>
            <IPrinter aria-hidden />
            {running.length === 0 ? 'kein Druck läuft' : running.length === 1 ? '1 Druck läuft' : `${running.length} Drucke laufen`}
          </span>
        </div>
      </div>

      {/* both panels the same height (even); the column reaches from under the label of the small Projekte island to just above the bottom row,
          and as wide as the Heute island allows (measured 14.11.: smallest gaps 2000x993 / 1920x1080 in docs/NACHSEHEN-FABLE-felder.md) */}
      <PanelColumn side="left" top="36.5%" bottom="26%" width="24.5%" even>
      <Panel title="Aktive Drucke" icon={<IPrinter />} right={<span className="pill xs">{running.length}</span>} delay={60}
        foot={<>{printers.length === 0 ? <button className="btn btn--sm btn--primary" onClick={() => openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}>Drucker anlegen</button> : null}{printers.filter((d) => d.status === 'bereit' && queued.some((p) => p.printerId === d.id) && !prints.some((p) => p.printerId === d.id && p.status === 'läuft')).slice(0, 2).map((d) => <button key={d.id} className="btn btn--sm" title={`Nächsten Druck auf ${d.name} starten`} onClick={() => startNextPrint(d.id)}><IPlay width={12} height={12} /> {d.name}</button>)}<button className="btn btn--sm btn--ghost" style={{ marginLeft: 'auto' }} onClick={() => navigate({ world: 'druck' })}>Alle</button></>}>
        {running.length === 0 ? <p className="muted small">{printers.length === 0 ? 'Noch kein Drucker angelegt.' : `Kein Druck läuft gerade.${queued[0] ? ` Nächster: ${queued[0].name}.` : ''}`}</p> : running.map((p) => (
          <div key={p.id} className="item item--click" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) e.currentTarget.click(); }} onClick={() => openSheet({ kind: 'druck', printId: p.id })}>
            <div className="thumb--part"><ICube width={28} height={28} style={{ color: 'var(--sym-druck, #9fd4ff)' }} /></div>
            <div className="grow col" style={{ gap: 4 }}>
              <div className="row row--between"><b className="small ellipsis">{p.name}</b><b className="zahl-gross">{fmtNum(printProgress(p, now.getTime()) * 100)} %</b></div>
              <Progress value={printProgress(p, now.getTime()) * 100} />
              <span className="xs muted ellipsis">{[p.resultDue ? 'Ergebnis buchen' : `noch ${fmtDuration(printRemainingMin(p, now.getTime()))}`, devices.find((d) => d.id === p.printerId)?.name, spools.find((s) => s.id === p.spoolId)?.label ?? pname(p.projectId)].filter(Boolean).join(' · ')}</span>
            </div>
          </div>
        ))}
      </Panel>

      <Panel title="Aufgaben heute" icon={<ICheck />} right={<span className="pill xs">{open.length}</span>} delay={120}>
        {open.length === 0 ? (mine.some((t) => t.done) ? <p {...leer()} className="muted small">Alles erledigt. Schöner Tag.</p> : <div {...leer()} className="col" style={{ gap: 6 }}><p className="muted small">Noch keine Aufgaben. Aufgaben legst du im Projekt an.</p><button className="btn btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => (newest ? navigate({ world: 'projekte', projectId: newest.id }) : openSheet({ kind: 'projektForm' }))}>{newest ? 'Zum Projekt' : 'Neues Projekt'}</button></div>) : open.slice(0, 5).map((t) => (
          <div key={t.id} {...weich(t.id, () => !useStore.getState().tasks.some((x) => x.id === t.id && !x.done && !x.skipped))} className="item" style={{ padding: '6px 8px' }}>
            <Check on={t.done} onClick={() => toggleTask(t.id)} />
            <div className="grow col" style={{ gap: 1 }}>
              <span className="small ellipsis">{t.title}</span>
              <span className="xs muted ellipsis">{pname(t.projectId) ?? (t.deviceId ? devices.find((d) => d.id === t.deviceId)?.name : t.kind)}{t.due ? ` · ${relTime(t.due, now.getTime())}` : ''}</span>
            </div>
            <button className="btn btn--icon btn--ghost btn--sm" title="Überspringen" onClick={() => skipTask(t.id)}><ISkip width={14} height={14} /></button>
          </div>
        ))}
      </Panel>
      </PanelColumn>

      <PanelColumn side="right" top="38%" bottom="27%" width="23%">
      <Panel title="Wetter" icon={<ISun />} delay={100} right={place ? <OrtKnopf name={settings.location.name} kurz /> : undefined}
        foot={place ? <><span className="xs faint">{weather ? `Open-Meteo · ${fmtTime(weather.fetchedAt)}` : ''}</span><button className="btn btn--sm btn--ghost" style={{ marginLeft: 'auto' }} onClick={() => navigate({ world: 'wetter' })}>Mehr</button></> : undefined}>
        {!place ? <KeinOrt /> : cur ? (
          <>
            <div className="row"><WeatherIcon code={cur.code} isDay={cur.isDay} size={40} /><div className="col"><b style={{ fontSize: 28, lineHeight: 1 }}>{fmtNum(cur.temp)} °C</b><span className="small muted">{wmo(cur.code).label}</span></div>
              <div className="col xs muted" style={{ marginLeft: 'auto', gap: 3 }}><span className="row" style={{ gap: 4 }}><IDrop width={13} height={13} />Luftfeuchte {cur.humidity} %</span><span className="row" style={{ gap: 4 }}><IWind width={13} height={13} />Wind {fmtNum(cur.wind)} km/h</span>{today ? <span className="row" style={{ gap: 4 }}><ISun width={13} height={13} />{fmtTime(today.sunrise)}–{fmtTime(today.sunset)}</span> : null}</div></div>
            {turn ? <p className="small feld-sonne"><ISun width={13} height={13} />{turn.text}</p> : null}
            <p className="small">{rainSoon ? `Regen wahrscheinlich ab ${fmtTime(rainSoon.time)} (${rainSoon.precipProb} %).` : nextHours.length ? 'In den nächsten Stunden voraussichtlich trocken.' : ''}</p>
          </>
        ) : <p className="muted small">{weather?.error ? 'Wetter nicht verfügbar.' : 'Wetter wird geladen …'}</p>}
      </Panel>

      {place ? <Panel title="Wetterentwicklung" icon={<IClock />} delay={160}>
        {nextHours.length ? <div className="hours-mini">{nextHours.map((h, i) => <div key={h.time}><span className="muted">{i === 0 ? 'jetzt' : fmtTime(h.time).slice(0, 5)}</span><WeatherIcon code={h.code} isDay={h.isDay} size={16} /><b>{fmtNum(h.temp)}°</b><span className="muted" style={{ fontSize: 10 }}>{h.precipProb} %</span></div>)}</div> : <p className="muted small">–</p>}
      </Panel> : null}
      </PanelColumn>

      {/* „Nächste Termine“ shows what a backup or the example brought along; nothing in the app creates an appointment yet, so the panel is only there while it has something to show */}
      <div className={`bottom-row${upcoming.length ? '' : ' bottom-row--drei'}`}>
        {upcoming.length ? <Panel title="Nächste Termine" icon={<ICal />} delay={200}>
          {upcoming.map((a) => <div key={a.id} className="row small"><span className="dot" style={{ background: '#c59bff' }} /><span className="muted" style={{ width: 58, flex: 'none' }}>{sameDay(new Date(a.at), now) ? fmtTime(a.at) : sameDay(new Date(a.at), new Date(now.getTime() + 86400_000)) ? 'Morgen' : fmtDate(a.at).slice(0, 6)}</span><span className="ellipsis">{a.title}</span></div>)}
        </Panel> : null}
        <Panel title="Materialhinweis" icon={<ISpool />} delay={240}>
          {matSpool ? <div className="row"><span className="swatch" style={{ background: matSpool.colorHex, width: 28, height: 28 }} /><div className="col grow" style={{ gap: 2 }}><b className="small">{matSpool.label}</b><span className="xs muted">{fmtGrams(availableGrams(matSpool))} frei · für {matJob?.name}</span><Progress value={(availableGrams(matSpool) / Math.max(1, matSpool.initialGrams)) * 100} /></div></div> : <p className="muted small">Kein Druck geplant.</p>}
          <button className="btn btn--sm btn--ghost" style={{ alignSelf: 'flex-start' }} onClick={() => navigate({ world: 'material' })}>Material ansehen</button>
        </Panel>
        <Panel title="Wartung" icon={<IWrench />} delay={280}>
          {due.length === 0 ? <p {...leer()} className="muted small">Nichts fällig.</p> : due.map(({ d, m, late, wann }) => (
            <div key={m.id} {...weich(m.id, () => !useStore.getState().devices.some((x) => x.maintenance.some((y) => y.id === m.id && !y.done)))} className="row small">
              <Check on={m.done} onClick={() => toggleMaintenance(d.id, m.id)} />
              <div className="col grow" style={{ gap: 0 }}>
                <span className="ellipsis">{d.name}: {m.title}</span>
                <span className={`xs ${late ? 'pill pill--warn' : 'muted'}`} style={{ alignSelf: 'flex-start' }}>{wann}</span>
              </div>
            </div>
          ))}
        </Panel>
        <Panel title="Druckfenster" icon={<IEnergy />} delay={320}>
          {!place ? <KeinOrt text="Noch kein Ort gewählt. Das Fenster kommt aus dem Wetter." /> : solar ? <>
            <div className="row"><ISun width={30} height={30} style={{ color: 'var(--wx-sonne, #ffd77a)' }} /><div className="col" style={{ gap: 1 }}><b className="small">{windowText}</b><span className="xs muted">{pv ? `ab ${fmtTime(pv.start)} Uhr · ≈ ${fmtNum(pv.kwh, 1)} kWh Solar` : dry ? `Trocken ab ${fmtTime(dry.start)}` : 'PV-Schätzung aus Globalstrahlung'}</span></div></div>
            <span className="pill pill--warn xs" style={{ alignSelf: 'flex-start' }}>Schätzung · {settings.pvKwp} kWp</span>
          </> : <div className="row"><ISun width={30} height={30} style={{ color: 'var(--wx-sonne, #ffd77a)' }} /><div className="col" style={{ gap: 1 }}><b className="small">{cur ? dryText : weather?.error ? 'Wetter nicht verfügbar' : 'Wetter wird geladen …'}</b><span className="xs muted">{cur && dry ? `ab ${fmtTime(dry.start)} Uhr, für Arbeiten draußen und zum Lüften` : cur ? 'Regen oder Wind in den nächsten Stunden' : ''}</span></div></div>}
        </Panel>
      </div>
      <Spruchfeld />
    </>
  );
}
