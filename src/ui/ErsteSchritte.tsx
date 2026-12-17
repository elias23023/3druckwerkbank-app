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
 * counts). After all four one line leads on to the first print; with the first print the card goes for good. „Ausblenden“ puts
 * it away at once (settings.firstStepsHidden, kept with the workshop of this member). Never in the example workshop.
 * Rules: block „Erste Schritte“ in src/styles/global.css.
 */
export function ErsteSchritte({ variant }: { variant: 'desktop' | 'mobil' }) {
  const index = useReise();
  return index === null ? <Einrichtung variant={variant} /> : <Reisekarte index={index} variant={variant} />;
}

function Einrichtung({ variant }: { variant: 'desktop' | 'mobil' }) {
  const { hidden, place, printer, spool, projects, printed } = useStore(useShallow((s) => ({ hidden: !!s.settings.firstStepsHidden, place: hasPlace(s.settings.location), printer: s.devices.some((d) => d.kind === 'drucker'), spool: s.spools.length > 0, projects: s.projects, printed: s.prints.length > 0 })));
  const openSheet = useStore((s) => s.openSheet); const setSettings = useStore((s) => s.setSettings); const toast = useStore((s) => s.toast);
  const steps: Step[] = [
    { key: 'ort', label: 'Ort für das Wetter wählen', done: place, go: openPlace },
    { key: 'drucker', label: 'Drucker anlegen', done: printer, go: () => openSheet({ kind: 'geraetForm', deviceKind: 'drucker' }) },
    { key: 'rolle', label: 'Erste Rolle anlegen', done: spool, go: () => openSheet({ kind: 'spule' }) },
    { key: 'projekt', label: 'Erstes Projekt anlegen', done: projects.some((p) => !p.deletedAt), go: () => openSheet({ kind: 'projektForm' }) },
  ];
  const done = steps.filter((s) => s.done).length; const all = done === steps.length;
  const show = !isDemo && !hidden;
  // past the first print the card has done its work: it is put away for good (also when the workshop is emptied later)
  const over = show && all && printed;
  useEffect(() => { if (over) setSettings({ firstStepsHidden: true }); }, [over, setSettings]);
  if (!show || over) return null;
  // the first print is planned in a project: the newest running one, opened with the planning sheet
  const planPrint = () => { const p = activeProjects(projects)[0]; if (!p) { navigate({ world: 'projekte' }); return; } navigate({ world: 'projekte', projectId: p.id }); openSheet({ kind: 'neuerDruck', projectId: p.id }); };
  const hide = () => { setSettings({ firstStepsHidden: true }); toast('Erste Schritte ausgeblendet.'); };
  // the rows are the shell's own rows (desktop .item, phone .m-row), so the look draws them like every other row
  const row = variant === 'desktop' ? 'item es-zeile' : 'm-row es-zeile', tap = variant === 'desktop' ? ' item--click' : ' m-row--click';
  const zeilen = all
    ? <button className={`${row}${tap} es-zeile--weiter`} onClick={planPrint}><span className="grow">Nächster Schritt: Ersten Druck planen</span><IChevR width={14} height={14} aria-hidden /></button>
    : steps.map((s) => (s.done
      ? <div key={s.key} className={`${row} es-zeile--fertig`} aria-label={`${s.label}: erledigt`}><span className="es-haken" aria-hidden><ICheck width={11} height={11} /></span><span className="grow">{s.label}</span></div>
      : <button key={s.key} className={`${row}${tap}`} onClick={s.go} aria-label={`${s.label}: offen`}><span className="es-haken" aria-hidden /><span className="grow">{s.label}</span><IChevR width={14} height={14} aria-hidden /></button>));
  const body = <>{zeilen}<ReiseStart kurz /></>;
  const sub = <span className="es-stand">{done} von {steps.length} erledigt</span>;
  const away = <button className="es-weg" onClick={hide} title="Die Karte nicht mehr zeigen">Ausblenden</button>;
  return variant === 'desktop'
    ? <section className="glass panel es" aria-label="Erste Schritte"><div className="panel__head"><IFlag /><h3>Erste Schritte</h3>{away}</div>{sub}<div className="panel__body es-liste">{body}</div></section>
    : <section className="glass m-card es" aria-label="Erste Schritte"><h3><IFlag />Erste Schritte{sub}{away}</h3><div className="es-liste">{body}</div></section>;
}
