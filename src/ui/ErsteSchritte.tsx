import { useEffect } from 'react';
import { useStore, activeProjects } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { isDemo } from '../lib/workspace';
import { hasPlace } from '../lib/weather';
import { navigate } from '../router';
import { openPlace } from './Ort';
import { ICheck, IChevR, IFlag } from './Icons';
import { Reisekarte, ReiseStart, useReise } from './Entdeckungsreise';

type Step = { key: string; label: string; done: boolean; go: () => void };

/**
 * „Erste Schritte“: the way into an empty workshop of one's own, on Start (desktop: a panel beside the card of the day, in the
 * column .start-neben of src/worlds/Start.tsx; phone: the card right under the card of the day).
 * Four lines that tick themselves from what is there: a place for the weather, a printer, a spool, a project (an archived one
 * counts). After all four the card goes on with the first print, three lines again: plan it, enter its start, book its
 * result; each leads to the place where it is done (the planning sheet in the project, the print's sheet in the 3D-Druck
 * world). Only when the first result is booked the card goes for good. „Ausblenden“ puts it away at once
 * (settings.firstStepsHidden, kept with the workshop of this member). Never in the example workshop.
 * Rules: block „Erste Schritte“ in src/styles/global.css.
 */
export function ErsteSchritte({ variant }: { variant: 'desktop' | 'mobil' }) {
  const index = useReise();
  return index === null ? <Einrichtung variant={variant} /> : <Reisekarte index={index} variant={variant} />;
}

function Einrichtung({ variant }: { variant: 'desktop' | 'mobil' }) {
  const { hidden, place, printer, spool, projects, printed, started, booked, startId, dueId } = useStore(useShallow((s) => ({ hidden: !!s.settings.firstStepsHidden, place: hasPlace(s.settings.location), printer: s.devices.some((d) => d.kind === 'drucker'), spool: s.spools.length > 0, projects: s.projects, printed: s.prints.some((p) => p.booked || (!p.imported && (p.status === 'geplant' || p.status === 'wartend' || p.status === 'läuft'))),
    // the first print on its way: started (it runs or ran; a print taken over from the Bambu cloud was not started here), booked,
    // and the print the two lines lead to: the first that waits in front of a free printer, the one whose result is due
    started: s.prints.some((p) => p.status === 'läuft' || p.booked || (!!p.startedAt && !p.imported)), booked: s.prints.some((p) => p.booked),
    startId: ([...s.prints].filter((p) => p.status === 'wartend').sort((a, b) => a.queueOrder - b.queueOrder).find((p) => !s.prints.some((o) => o.printerId === p.printerId && o.status === 'läuft')) ?? s.prints.find((p) => p.status === 'wartend'))?.id,
    dueId: (s.prints.find((p) => p.status === 'läuft' && p.resultDue) ?? s.prints.find((p) => p.status === 'läuft'))?.id })));
  const openSheet = useStore((s) => s.openSheet); const setSettings = useStore((s) => s.setSettings); const toast = useStore((s) => s.toast);
  const steps: Step[] = [
    { key: 'ort', label: 'Ort für das Wetter wählen', done: place, go: openPlace },
    { key: 'drucker', label: 'Drucker anlegen', done: printer, go: () => openSheet({ kind: 'geraetForm', deviceKind: 'drucker' }) },
    { key: 'rolle', label: 'Erste Rolle anlegen', done: spool, go: () => openSheet({ kind: 'spule' }) },
    { key: 'projekt', label: 'Erstes Projekt anlegen', done: projects.some((p) => !p.deletedAt), go: () => openSheet({ kind: 'projektForm' }) },
  ];
  const all = steps.every((s) => s.done);
  const show = !isDemo && !hidden;
  // past the first booked result the card has done its work: it is put away for good (also when the workshop is emptied later)
  const over = show && all && printed && started && booked;
  // not while an undo is on offer: writing the settings would make the booked result impossible to take back (the card is hidden by `over` anyway)
  const undoOffen = useStore((s) => !!s.ui.toast?.undo);
  useEffect(() => { if (over && !undoOffen) setSettings({ firstStepsHidden: true }); }, [over, undoOffen, setSettings]);
  if (!show || over) return null;
  // the first print is planned in a project: the newest running one, opened with the planning sheet
  const planPrint = () => { const p = activeProjects(projects)[0]; if (!p) { navigate({ world: 'projekte' }); return; } navigate({ world: 'projekte', projectId: p.id }); openSheet({ kind: 'neuerDruck', projectId: p.id }); };
  // start and result are entered at the print itself: its sheet over the 3D-Druck world (without such a print: the world alone)
  const zumDruck = (printId?: string) => { navigate({ world: 'druck' }); if (printId) openSheet({ kind: 'druck', printId }); };
  const liste: Step[] = all ? [
    { key: 'planen', label: 'Ersten Druck planen', done: printed, go: planPrint },
    { key: 'start', label: 'Start eintragen', done: started, go: () => zumDruck(startId) },
    { key: 'ergebnis', label: 'Ergebnis buchen', done: booked, go: () => zumDruck(dueId) },
  ] : steps;
  const done = liste.filter((s) => s.done).length;
  const hide = () => { setSettings({ firstStepsHidden: true }); toast('Erste Schritte ausgeblendet.'); };
  // the rows are the shell's own rows (desktop .item, phone .m-row), so the look draws them like every other row
  const row = variant === 'desktop' ? 'item es-zeile' : 'm-row es-zeile', tap = variant === 'desktop' ? ' item--click' : ' m-row--click';
  const zeilen = liste.map((s) => (s.done
      ? <div key={s.key} className={`${row} es-zeile--fertig`} aria-label={`${s.label}: erledigt`}><span className="es-haken" aria-hidden><ICheck width={11} height={11} /></span><span className="grow">{s.label}</span></div>
      : <button key={s.key} className={`${row}${tap}`} onClick={s.go} aria-label={`${s.label}: offen`}><span className="es-haken" aria-hidden /><span className="grow">{s.label}</span><IChevR width={14} height={14} aria-hidden /></button>));
  const body = <>{zeilen}<ReiseStart kurz /></>;
  const sub = <span className="es-stand">{all ? 'Der erste Druck: ' : ''}{done} von {liste.length} erledigt</span>;
  const away = <button className="es-weg" onClick={hide} title="Die Karte nicht mehr zeigen">Ausblenden</button>;
  return variant === 'desktop'
    ? <section className="glass panel es" aria-label="Erste Schritte"><div className="panel__head"><IFlag /><h3>Erste Schritte</h3>{away}</div>{sub}<div className="panel__body es-liste">{body}</div></section>
    : <section className="glass m-card es" aria-label="Erste Schritte"><h3><IFlag />Erste Schritte{sub}{away}</h3><div className="es-liste">{body}</div></section>;
}
