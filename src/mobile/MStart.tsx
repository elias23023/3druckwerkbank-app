import { druckzeilen, wartungsTermine } from '../lib/tagwerk';
import { alsNaechstes } from '../lib/heuteplan';
import { tipp } from '../ui/tipp';
import { useBambu } from '../lib/bambu';
import { useStore, currentTasks } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { navigate } from '../router';
import { fmtNum } from '../lib/format';
import { IslandNav } from './IslandNav';
import type { Look } from '../scene/looks';
import { Progress } from '../ui/Glass';
import { Tageskarte } from '../ui/Tageskarte';
import { Startsatz } from '../ui/Startsatz';
import { ErsteSchritte } from '../ui/ErsteSchritte';
import { Erststart } from '../ui/Erststart';
import { IPrinter, IChevR, ICal } from '../ui/Icons';
import { Card } from './Karte';
import { naechstesZiel } from './naechstesZiel';
import { Werkstattlicht } from './Inselbilder';

export function MStart({ now, look }: { now: Date; look: Look }) {
  const { prints, devices, appointments, tasks, projects } = useStore(useShallow((st) => ({ prints: st.prints, devices: st.devices, appointments: st.appointments, tasks: st.tasks, projects: st.projects })));
  const openSheet = useStore((st) => st.openSheet);
  const running = druckzeilen({ prints, devices }, now.getTime(), useBambu().devices);   // (the same rows and numbers as on Heute)
  // (30.12.) what has a date within a week, of every kind: dated tasks, project dates and maintenance were missing here (src/lib/heuteplan.ts)
  const FARBE = { druck: '#7cc6ff', termin: '#c59bff', wartung: '#ffb547', aufgabe: '#4ccf7a', projekt: '#7cc6ff' } as const;
  const events = alsNaechstes({ prints, appointments, wartung: wartungsTermine(devices, now, 7 * 24), tasks: currentTasks(tasks, projects), projects }, now).slice(0, 3).map((e) => ({ ...e, color: FARBE[e.art] }));
  const ziel = (key: string) => naechstesZiel(key, { tasks, devices, projects }, openSheet);
  // (Runde 3) while a print runs or a result waits, it stands right under the card of the day; the quote follows the islands
  const laeuft = (
    <Card title="Läuft gerade" icon={<IPrinter />} count={running.length} onMore={() => navigate({ world: 'druck' })}>
      {running.length === 0 ? <span className="muted small">Kein Druck läuft.</span> : running.map((z) => (
        <div key={z.key} className="m-row m-row--click" {...tipp(() => (z.print ? openSheet({ kind: 'druck', printId: z.print.id }) : navigate({ world: 'druck' })))}>
          <Werkstattlicht />
          <div className="col grow" style={{ gap: 5 }}><div className="row row--between"><b className="small m-zwei">{z.name}</b><b className="small" style={{ flex: 'none' }}>{fmtNum(z.pct)} %</b></div><Progress value={z.pct} /><span className="xs muted">{[z.stand === 'Ergebnis buchen' ? 'Zeit abgelaufen, Ergebnis buchen' : z.stand, devices.find((d) => d.id === z.printerId)?.name, projects.find((x) => x.id === z.print?.projectId)?.name].filter(Boolean).join(' · ')}</span></div>
          <IChevR className="muted m-row__pfeil" aria-hidden />
        </div>
      ))}
    </Card>
  );
  const vorn = running.length > 0;
  return (
    <>
      {/* the very first start: one sentence about the example workshop */}
      <Erststart variant="mobil" />
      <Tageskarte now={now} variant="mobil" satz={<Startsatz now={now} className="m-row tk-fact tk-satz" ohneDruck />} danach={vorn ? <>{laeuft}<ErsteSchritte variant="mobil" /><IslandNav look={look} /></> : undefined} />
      {/* the way into an empty workshop of one's own (never in the example) */}
      {vorn ? null : <><ErsteSchritte variant="mobil" /><IslandNav look={look} />{laeuft}</>}
      <Card title="Als Nächstes" icon={<ICal />} onMore={() => navigate({ world: 'heute' })}>
        {events.length === 0 ? <span className="muted small">Nichts anstehend.</span> : events.map((e) => <div key={e.key} className="m-row m-row--click" {...tipp(ziel(e.key))}><i className="dot" style={{ background: e.color }} /><span className="muted" style={{ width: 52, flex: 'none' }}>{e.t}</span><span className="grow m-zwei">{e.text}</span><IChevR className="muted m-row__pfeil" aria-hidden /></div>)}
      </Card>
    </>
  );
}
