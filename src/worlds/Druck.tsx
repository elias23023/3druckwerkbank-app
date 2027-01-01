import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { bambuFor, bambuPhase, coverUrl, isBusy, SPEED, STATUS_TEXT, useBambu, wifiText, type BambuDevice } from '../lib/bambu';
import { druckerSatz, eingangszeile, ohneWartung, pflegezeile, trocknerplatz, type Trocknerplatz } from '../lib/druckecke';
import { druckplan, hauptdruck } from '../lib/druckplan';
import { fmtDuration, fmtGrams, fmtNum } from '../lib/format';
import { trocknende } from '../lib/material';
import { laeufe } from '../lib/tagwerk';
import { useNow } from '../lib/time';
import { aufDerBank, gewaehlterPlatz, werkbank, type Platz } from '../lib/werkbank';
import { printProgress, useStore } from '../store';
import { AmsFeld } from '../ui/AmsFeld';
import { BambuKarte, BambuNeu } from '../ui/BambuLive';
import { Druckerbank, Thermometer } from '../ui/Druckerbank';
import { Druckfrage, useDruckfragen } from '../ui/Druckfrage';
import { Druckplan, Planwahl, type Planansicht } from '../ui/Druckplan';
import { Spruchfeld, Weltkopf } from '../ui/Felder';
import { Panel, PanelColumn } from '../ui/Glass';
import { IChevR, IDownload, IList, IPlus, IPrinter } from '../ui/Icons';
import { Druckuhr } from '../ui/Messing';
import { HAUPT_BREITE, HAUPT_LINKS, SPALTE, UNTEN } from '../ui/spalten';
import type { PrintJob } from '../types';
import { jetzigeRolle, rollenImDruck, rollenVon } from '../lib/druckteile.ts';

/**
 * The world 3D-Druck, three fields on one line: left the AMS (what is loaded), in the middle the bench (what each printer does, what
 * is due at it, the dryer), right the plan (what comes next). Every fact has ONE place: maintenance stands on its printer, never
 * again in the plan; the prints of the last weeks stand behind „Historie“; the inbox is one line and only while something waits.
 */
export function Druck() {
  const now = useNow(10_000);   // (Runde 3, T9) percent and rest time of a print move every ten seconds
  const { devices, prints, spools, projects, settings, tasks } = useStore(useShallow((s) => ({ devices: s.devices, prints: s.prints, spools: s.spools, projects: s.projects, settings: s.settings, tasks: s.tasks })));
  const a = useStore(useShallow((s) => ({ openSheet: s.openSheet, startNextPrint: s.startNextPrint, startReported: s.startReported, toast: s.toast, toggleTask: s.toggleTask })));
  const [ansicht, setAnsicht] = useState<Planansicht>('plan');
  // A pick by hand holds until another result falls due: the world follows the print that needs the person.
  const [pick, setPick] = useState<{ id: string; due: number } | undefined>();
  const bambu = useBambu(), gemeldet = useMemo(() => (bambu.linked ? bambu.devices : []), [bambu.linked, bambu.devices]);
  // ONE moment for the whole world: with a clock of its own the plan said „bis 22:59“ beside „bis 23:00“ on the bench. What was just booked counts at once.
  const jetzt = useMemo(() => Math.max(now.getTime(), Date.now()), [now, prints, devices, spools]); // eslint-disable-line react-hooks/exhaustive-deps
  const plan = useMemo(() => druckplan({ devices, prints, spools, tasks, laeufe: laeufe({ devices, prints }, jetzt, gemeldet) }, jetzt), [devices, prints, spools, tasks, jetzt, gemeldet]);
  const printers = devices.filter((d) => d.kind === 'drucker'), running = prints.filter((p) => p.status === 'läuft');
  const dueCount = running.filter((p) => p.resultDue).length;
  const alle = useMemo(() => werkbank({ devices, prints }, plan.queue, jetzt, gemeldet), [devices, prints, plan.queue, jetzt, gemeldet]);
  const druckfragen = useDruckfragen(jetzt);   // (prints a printer reports and nobody entered)
  const platz = gewaehlterPlatz(alle, settings.defaultPrinterId, pick && pick.due >= dueCount ? pick.id : undefined, druckfragen.map((f) => f.g.printerId)), frage = druckfragen.find((f) => f.g.printerId === platz?.id);
  const { zeigen, rest } = aufDerBank(alle, platz?.id);

  // the chosen printer: its print (running, else the next one waiting for it), its spool, what it reports
  const main = platz ? hauptdruck(running.filter((p) => p.printerId === platz.id), settings.defaultPrinterId) : undefined;
  const next = main || !platz ? undefined : plan.queue.find((q) => q.job.printerId === platz.id)?.job, job = main ?? next;
  const dev = devices.find((d) => d.id === platz?.id), rolle = job ? spools.find((sp) => sp.id === jetzigeRolle(job)) : undefined;
  const live = bambuFor(bambu, dev)?.live ?? undefined, arbeitet = isBusy(live);
  const prog = !main ? 0 : arbeitet && typeof live?.percent === 'number' ? Math.min(1, Math.max(0, live.percent / 100)) : printProgress(main, jetzt);
  const projekt = projects.find((p) => p.id === job?.projectId)?.name;
  const kwh = (p: PrintJob) => `≈ ${fmtNum(((p.estimatedMinutes / 60) * (dev?.wattage ?? settings.printerWatts)) / 1000, 2)} kWh`;
  const meldet = live?.error ? 'Der Drucker meldet einen Fehler' : live?.hms ? `Der Drucker meldet ${live.hms === 1 ? 'einen Hinweis' : `${live.hms} Hinweise`}` : '';
  // only what is worth knowing: a usual speed and a good radio link are no news
  const fakten = [
    projekt && job && !job.name.includes(projekt) ? projekt : '',
    arbeitet && live ? [live.stage ? bambuPhase(live) : '', live.layer !== undefined && live.layers ? `Schicht ${live.layer} von ${live.layers}` : ''].filter(Boolean).join(', ') : '',
    arbeitet && live?.speed && live.speed !== 2 ? `Tempo ${SPEED[live.speed] ?? live.speed}` : '',
    live?.wifi !== undefined && live.wifi < -67 ? `WLAN ${wifiText(live.wifi)}` : '',
    job ? kwh(job) : [dev?.model, dev?.nozzle].filter(Boolean).join(', '),
    next ? `dauert ${fmtDuration(next.estimatedMinutes)}` : '',
  ].filter(Boolean);
  const verbindung = bambu.linked && bambu.status !== 'verbunden' && dev?.bambuId ? `Bambu-Cloud: ${STATUS_TEXT[bambu.status]}` : '';

  // maintenance stands on its device; the tile then says something else in its line about now
  const pflege = useMemo(() => new Map(devices.flatMap((d) => { const z = d.kind === 'drucker' || d.kind === 'trockner' ? pflegezeile(d, jetzt) : undefined; return z ? [[d.id, z] as const] : []; })), [devices, jetzt]);
  const plaetze = zeigen.map((p) => ohneWartung(p, pflege.get(p.id), devices.find((d) => d.id === p.id), plan.queue.find((q) => q.job.id === p.printId)?.job));
  const bilder = new Map(gemeldet.flatMap((x): [string, string][] => { const d = printers.find((y) => bambuFor(bambu, y)?.id === x.id), url = coverUrl(bambu, x.job); return d && url ? [[d.id, url]] : []; }));
  const trocknet = useMemo(() => [...trocknende(tasks).values()], [tasks]), erster = devices.find((d) => d.kind === 'trockner')?.id;
  const trockner = devices.filter((d) => d.kind === 'trockner').map((d) => trocknerplatz(d, trocknet, spools, d.id === erster, jetzt));

  // The AMS of the chosen printer. One without an AMS leaves the field to a printer that has one: choosing a tile must not take the
  // column on the left away. What a real printer reports wins over slots filled by hand (the example workshop reports its own slots).
  const hatFaecher = (x?: BambuDevice) => !!(x?.live?.ams?.length || x?.live?.ext);
  const amsVon = (id?: string) => (id ? devices.find((d) => d.kind === 'ams' && d.parentId === id) : undefined);
  const echte = gemeldet.filter((x) => !x.id.startsWith('demo:') && hatFaecher(x)), eigene = echte.find((x) => x.id === bambuFor(bambu, dev)?.id);
  const ams = amsVon(platz?.id) ?? (eigene ? undefined : devices.find((d) => d.kind === 'ams')), amsLive = eigene ?? (ams ? undefined : echte[0]);
  const amsDrucker = amsLive ? printers.find((d) => bambuFor(bambu, d)?.id === amsLive.id)?.name ?? amsLive.name : devices.find((d) => d.id === ams?.parentId)?.name;
  const klima = ams ? bambuFor(bambu, devices.find((d) => d.id === ams.parentId))?.live?.ams?.[0] : undefined;

  // The ONE thing to do at a printer. A start entered here records the print, it never sends a command to a printer.
  // (the question stands below for the chosen printer only: the tile of another one leads to its own)
  const offeneFrage = (p: Platz) => p.tat === 'geraet' && p.id !== platz?.id && druckfragen.some((f) => f.g.printerId === p.id);
  const tun = (p: Platz) => {
    const f = druckfragen.find((x) => x.g.printerId === p.id);
    if (p.tat === 'start' && f && p.printId) { const r = a.startReported(p.printId, f.g); if (!r.ok && r.error) a.toast(r.error); }   // (it runs already: with the start the printer reports)
    else if (p.tat === 'start') a.startNextPrint(p.id);
    else if (offeneFrage(p)) setPick({ id: p.id, due: dueCount });
    else if (p.tat === 'geraet') a.openSheet({ kind: 'geraet', deviceId: p.id });
    else if (p.tat === 'planen') a.openSheet({ kind: 'neuerDruck', printerId: p.id });
    else if (p.printId) a.openSheet({ kind: 'druck', printId: p.printId });
  };
  const amTrockner = (t: Trocknerplatz, fertig: boolean) => {
    const auf = fertig ? tasks.find((x) => x.kind === 'trocknung' && !x.done && !x.skipped && x.spoolId === t.spoolId) : undefined;
    if (auf) a.toggleTask(auf.id); else a.openSheet(t.spoolId ? { kind: 'spule', spoolId: t.spoolId } : { kind: 'geraet', deviceId: t.id });
  };
  const fremd = printers.length ? undefined : gemeldet.find((x) => isBusy(x.live)) ?? gemeldet[0];   // the cloud knows a printer, the workshop has none yet
  const leer = !printers.length && !fremd, wartet = eingangszeile(prints);
  const hatUhren = zeigen.some((p) => bambuFor(bambu, devices.find((d) => d.id === p.id))?.live);

  return (
    <>
      <Weltkopf title="3D-Druck" sub={druckerSatz(devices, prints, laeufe({ devices, prints }, jetzt, gemeldet), jetzt)} />

      {leer ? null : (
        <PanelColumn side="left" top="36%" bottom={UNTEN} width={SPALTE}>
          <AmsFeld ams={amsLive ? undefined : ams} live={amsLive} klima={klima} druckt={running.filter((p) => p.printerId === ams?.parentId).flatMap((p) => rollenImDruck(p))} drucker={amsDrucker} now={jetzt} delay={60} />
        </PanelColumn>
      )}

      {leer ? (
        <Panel strong className="panel--haupt druck-haupt druck-haupt--leer" style={{ left: '32%', width: '36%', top: 'auto', bottom: UNTEN }} delay={100}>
          <div className="druck-leer">
            <span className="druck-leer__uhr"><Druckuhr pct={0} ton="ruhe" wort=" " /></span>
            <div className="druck-leer__text"><h2>Richte deine Druckecke ein</h2><p>Leg zuerst deinen Drucker an. Dann siehst du hier, was er tut, was als Nächstes dran ist und wann er Pflege braucht.</p>
              <button className="btn btn--primary" onClick={() => a.openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}><IPlus width={14} height={14} /> Drucker anlegen</button></div>
          </div>
        </Panel>
      ) : (
        <Panel strong title={printers.length === 1 ? 'Drucker' : 'Druckerbank'} icon={<IPrinter />} className="panel--haupt druck-haupt" style={{ left: HAUPT_LINKS, width: HAUPT_BREITE, top: 'auto', bottom: UNTEN }} delay={100}
          right={<><button className="btn btn--sm btn--ghost" onClick={() => a.openSheet({ kind: 'geraete' })}>verwalten</button><button className="btn btn--icon btn--ghost bank__neu" aria-label="Gerät hinzufügen" title="Gerät hinzufügen" onClick={() => a.openSheet({ kind: 'geraetForm', deviceKind: 'drucker' })}><IPlus width={15} height={15} /></button></>}>
          {platz ? (
            <Druckerbank plaetze={plaetze.map((p) => (offeneFrage(p) ? { ...p, knopf: 'Eintragen' } : p))} wahl={platz.id} rest={rest} pflege={pflege} trockner={trockner} onTrockner={amTrockner} bilder={bilder} onTat={tun} onRest={() => a.openSheet({ kind: 'geraete' })}
              onWahl={(id) => (alle.length > 1 && id !== platz.id ? setPick({ id, due: dueCount }) : a.openSheet({ kind: 'geraet', deviceId: id }))}>
              <div className={`bank__detail${hatUhren ? ' bank__detail--uhren' : ''}`} aria-label={platz.name} role="group">
                {frage ? <Druckfrage key={frage.key} f={frage} now={jetzt} /> : <div className="bank__jetzt">
                  <span className="bank__rolle">{rolle ? <><span className="swatch" style={{ background: rolle.colorHex }} /><b className="ellipsis">{job && rollenVon(job).length > 1 ? `${rollenVon(job).length} Rollen` : rolle.label}</b></> : <b className="ellipsis">{job ? 'Keine Rolle zugeordnet' : 'Nichts geplant'}</b>}
                    {main ? <span>{fmtNum(main.gramsPlanned * prog, 0)} von {fmtGrams(main.gramsPlanned)}</span> : next ? <span>{fmtGrams(next.gramsPlanned)}</span> : null}</span>
                  <span className="bank__fakten">{fakten.map((f) => <span key={f}>{f}</span>)}</span>
                  {meldet || verbindung ? <span className="bank__meldung">{meldet || verbindung}</span> : null}
                </div>}
                {live ? <Thermometer l={live} /> : null}
                <button className="btn btn--icon btn--ghost bank__oeffnen" aria-label={`${platz.name} öffnen`} title={`${platz.name} öffnen: Werte, Wartung, letzte Drucke`} onClick={() => a.openSheet({ kind: 'geraet', deviceId: platz.id })}><IChevR width={15} height={15} /></button>
              </div>
            </Druckerbank>
          ) : fremd ? <BambuKarte b={bambu} d={fremd} /> : null}
          {bambu.linked ? <BambuNeu b={bambu} /> : null}
        </Panel>
      )}

      {leer && !prints.length ? null : (
        <PanelColumn side="right" top="36%" bottom={UNTEN} width={SPALTE}>
          <Panel title="Druckplan" className="dp-panel" icon={<IList />} delay={140} right={<Planwahl value={ansicht} onChange={setAnsicht} />}
            foot={<><button className="btn dp-neu" onClick={() => a.openSheet({ kind: 'neuerDruck' })}><IPlus width={14} height={14} /> Druck planen</button>
              {wartet ? <button type="button" className="dp-eingang" onClick={() => a.openSheet({ kind: 'eingang' })}><IDownload width={15} height={15} /><span className="grow">{wartet}</span><b>Zuordnen</b></button> : null}</>}>
            <Druckplan now={now} plan={plan} ansicht={ansicht} />
          </Panel>
        </PanelColumn>
      )}

      <Spruchfeld />
    </>
  );
}
