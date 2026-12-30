import { useEffect, useRef, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { fmtDate } from '../lib/format';
import { tagesAufgaben } from '../lib/heuteplan';
import { archiveReports } from '../lib/jahrbuch';
import { naechsterSchritt, ruhelage, type Schritt } from '../lib/naechsterSchritt';
import type { Projektdruck } from '../lib/projektdrucke';
import { useStartSperre } from '../lib/startsperre';
import { useStore } from '../store';
import type { Project } from '../types';
import { IArchive, ICheck, IPlay, IPlus, IPrinter } from './Icons';

const ZEICHEN: Record<Schritt['art'], ReactNode> = { planen: <IPlus aria-hidden />, starten: <IPlay aria-hidden />, buchen: <ICheck aria-hidden />, aufgabe: <ICheck aria-hidden />, abschliessen: <IArchive aria-hidden /> };

export interface Schrittzeile {
  /** "Als Nächstes", "Gerade", "Ergebnis" */ marke: string; satz: string;
  /** a second, quieter line: when it is due, why it cannot start */ neben?: string; warn?: boolean;
  knopf?: { text: string; zeichen?: ReactNode; haupt: boolean; tun: () => void };
}

/**
 * What the opened project says about "what do I do next", for both shells: the one next step (src/lib/naechsterSchritt.ts) with
 * its button, or why there is none (a print runs, a milestone is open), or what became of an archived project.
 * An open task is ticked right here ("Erledigt", with „Rückgängig“); everything else opens the place where it is done.
 */
export function useProjektschritt(p: Project, drucke: readonly Projektdruck[], now: Date): Schrittzeile | undefined {
  const { tasks, prints, reports, openSheet, toggleTask, setMilestone, reopenProject } = useStore(useShallow((s) => ({ tasks: s.tasks, prints: s.prints, reports: s.reports, openSheet: s.openSheet, toggleTask: s.toggleTask, setMilestone: s.setMilestone, reopenProject: s.reopenProject })));
  const sperre = useStartSperre();   // (the plan of the print world: a locked start is named with its reason)
  const x = naechsterSchritt(p, tasks, prints, sperre), ruhe = x || p.archivedAt ? undefined : ruhelage(p, tasks, prints);
  // A ticked task or milestone makes room for the next one under the same button: a double tap must not tick both.
  const steht = x?.taskId ?? ruhe?.milestoneId ?? '', seit = useRef({ steht, at: 0 });
  useEffect(() => { if (seit.current.steht !== steht) seit.current = { steht, at: Date.now() }; }, [steht]);

  const einmal = (tun: () => void) => () => { if (Date.now() - seit.current.at > 700) tun(); };

  if (p.archivedAt) {
    const bericht = archiveReports({ projects: [p], reports }).get(p.id);
    return { marke: `Abgeschlossen am ${fmtDate(p.archivedAt)}`, satz: bericht?.result?.trim() || 'Das Projekt ruht im Archiv.', knopf: { text: 'Wieder öffnen', haupt: false, tun: () => reopenProject(p.id) } };
  }
  if (!x) {
    const r = ruhe; if (!r) return undefined;
    const lauf = drucke.find((d) => d.pr.id === r.printId);
    if (r.milestoneId) { const id = r.milestoneId, ms = p.milestones.find((m) => m.id === id); return { marke: 'Als Nächstes', satz: ms?.title ?? r.satz, neben: 'Der nächste Meilenstein', knopf: { text: 'Erreicht', zeichen: <ICheck aria-hidden />, haupt: false, tun: einmal(() => setMilestone(p.id, id, { done: true, skipped: false })) } }; }
    return { marke: 'Gerade', satz: r.satz, neben: lauf?.stand, knopf: { text: 'Druck ansehen', zeichen: <IPrinter aria-hidden />, haupt: false, tun: () => openSheet({ kind: 'druck', printId: r.printId as string }) } };
  }
  const zeile = (satz: string, neben: string | undefined, text: string, tun: () => void, warn?: boolean): Schrittzeile => ({ marke: 'Als Nächstes', satz, neben, warn, knopf: { text, zeichen: ZEICHEN[x.art], haupt: true, tun } });
  if (x.art === 'aufgabe') {
    const t = tasks.find((y) => y.id === x.taskId), z = t ? tagesAufgaben([t], now).zeilen[0] : undefined;
    const wann = z && z.lage !== 'ohne' ? (z.lage === 'ueber' ? `überfällig ${z.wann}` : z.lage === 'heute' ? `heute ${z.wann}` : z.wann) : undefined;
    return zeile(x.titel, wann, 'Erledigt', einmal(() => toggleTask(x.taskId as string)), z?.lage === 'ueber');
  }
  if (x.art === 'planen') return zeile(x.hinweis, undefined, x.titel, () => openSheet({ kind: 'neuerDruck', projectId: p.id, vorlage: x.printId }));
  if (x.art === 'abschliessen') return zeile(x.hinweis, undefined, x.titel, () => openSheet({ kind: 'abschliessen', projectId: p.id }));
  const druck = prints.find((y) => y.id === x.printId);
  if (x.gesperrt) return zeile(druck?.name ?? x.hinweis, `Kann nicht starten: ${x.gesperrt}`, x.titel, () => openSheet(x.rolle ? { kind: 'neuerDruck', projectId: p.id, aendern: x.printId } : { kind: 'druck', printId: x.printId as string }), true);
  return zeile(x.hinweis, undefined, x.titel, () => openSheet({ kind: 'druck', printId: x.printId as string }));
}
