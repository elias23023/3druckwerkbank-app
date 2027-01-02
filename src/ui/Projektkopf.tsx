import type { ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { kostenWort, projektbilanz } from '../lib/buchung';
import { stromWort } from '../lib/druckecke';
import { fmtDuration, fmtEur, fmtGrams, mehr } from '../lib/format';
import { archiveReports } from '../lib/jahrbuch';
import { projekttaten, type Tatart } from '../lib/projekttaten';
import { navigate } from '../router';
import { useStore } from '../store';
import type { Project } from '../types';
import { ProgressDial } from './Glass';
import { IArchive, IBolt, ICal, IClock, ICopy, IFlag, ILayers, IPrinter, ISpool, IStar } from './Icons';
import { useNurLesen } from './Lesen';
import type { Menuepunkt } from './Mehrmenue';

const ZEICHEN: Record<Tatart, (p: Project) => ReactNode> = {
  meilensteine: () => <IFlag aria-hidden />, druck: () => <IPrinter aria-hidden />, favorit: (p) => <IStar aria-hidden fill={p.favorite ? 'currentColor' : 'none'} />, duplizieren: () => <ICopy aria-hidden />,
  vorlage: () => <ILayers aria-hidden />, kalender: () => <ICal aria-hidden />, abschliessen: () => <IArchive aria-hidden />,
};
/** The menu "Mehr" of the opened project, the same on both shells (the list: src/lib/projekttaten.ts). `ohneAbschluss`: closing already is the main button. */
export function useProjekttaten(p: Project, ohneAbschluss: boolean): Menuepunkt[] {
  const taten = useStore(useShallow((s) => ({ openSheet: s.openSheet, duplicateProject: s.duplicateProject, setTemplate: s.setTemplate, toggleFavorite: s.toggleFavorite }))), nurLesen = useNurLesen();
  return projekttaten(p, taten, (projectId) => navigate({ world: 'projekte', projectId }), { ohneAbschluss, nurLesen }).map((x) => ({ ...x, zeichen: ZEICHEN[x.key](p) }));
}

/** How far it is, once it has begun: the dial opens the milestones, where the percentage is set as well. */
export function Fortschritt({ p }: { p: Project }) {
  const openSheet = useStore((s) => s.openSheet);
  if (p.progress <= 0) return null;
  return <button type="button" className="pfortschritt" title="Meilensteine und Fortschritt" aria-label={`Fortschritt ${p.progress} %. Meilensteine: alles anzeigen`} onClick={() => openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'meilensteine' })}><ProgressDial value={p.progress} /></button>;
}

/** What the project has cost so far, or (archived) what its report says: prints, filament, hours, power, money. Nothing booked: nothing. */
export function Projektzahlen({ p }: { p: Project }) {
  const { prints, spools, devices, settings, reports } = useStore(useShallow((s) => ({ prints: s.prints, spools: s.spools, devices: s.devices, settings: s.settings, reports: s.reports })));
  const b = projektbilanz(p.id, prints, spools, devices, settings), r = p.archivedAt ? archiveReports({ projects: [p], reports }).get(p.id) : undefined;
  // one way of counting, open or closed: prints with a result, of them failed, and the cancelled ones apart (their grams are in the sums). A report from before 12/2026 names no cancelled ones: the prints of the project know them.
  const w = r ? { n: r.printsTotal, fehl: r.printsFailed, aus: r.printsCancelled ?? b.cancelled, g: r.gramsUsed, h: r.hours, kwh: r.printsTotal === b.prints ? b.kwh : 0, eur: r.costEur } : { n: b.prints, fehl: b.failed, aus: b.cancelled, g: b.grams, h: b.hours, kwh: b.kwh, eur: b.costEur };
  if (!w.n && !w.aus) return null;
  const strom = stromWort(w.kwh, w.kwh < 1 ? 2 : 1);   // (an estimate, so it carries its „≈“ like the costs beside it)
  const teile: [string, ReactNode, string][] = [
    ['drucke', <IPrinter aria-hidden />, [w.n ? mehr(w.n, 'Druck', 'Drucke') : '', w.fehl ? mehr(w.fehl, 'Fehldruck', 'Fehldrucke') : '', w.aus ? `${w.aus} abgebrochen` : ''].filter(Boolean).join(', ')],
    ['material', <ISpool aria-hidden />, fmtGrams(w.g)], ['zeit', <IClock aria-hidden />, fmtDuration(w.h * 60)],
    ...(strom ? [['strom', <IBolt aria-hidden />, strom] as [string, ReactNode, string]] : []),
    ['kosten', null, kostenWort({ costEur: w.eur, ohnePreis: b.ohnePreis }, { grams: fmtGrams, eur: fmtEur })],
  ];
  return <p className="pzahlen" title="Gebuchte Drucke. Material nach dem Preis der Rolle, Strom nach Druckzeit und Leistung des Druckers (Schätzung).">{teile.map(([k, z, t]) => <span key={k} data-zahl={k}>{z}{t}</span>)}</p>;
}
