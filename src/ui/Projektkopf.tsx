import type { ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { projektbilanz } from '../lib/buchung';
import { fmtDuration, fmtEur, fmtGrams, fmtNum, mehr } from '../lib/format';
import { archiveReports } from '../lib/jahrbuch';
import { navigate } from '../router';
import { useStore } from '../store';
import type { Project } from '../types';
import { ProgressDial } from './Glass';
import { IArchive, IBolt, IClock, ICopy, IFlag, ILayers, IPrinter, ISpool, IStar } from './Icons';
import type { Menuepunkt } from './Mehrmenue';

/** The rarely used actions of the opened project, the same list on both shells. `ohneAbschluss`: closing already is the main button. */
export function useProjekttaten(p: Project, ohneAbschluss: boolean): Menuepunkt[] {
  const { openSheet, duplicateProject, setTemplate, toggleFavorite } = useStore(useShallow((s) => ({ openSheet: s.openSheet, duplicateProject: s.duplicateProject, setTemplate: s.setTemplate, toggleFavorite: s.toggleFavorite })));
  return [
    { key: 'meilensteine', text: 'Meilensteine', zeichen: <IFlag aria-hidden />, tun: () => openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'meilensteine' }) },
    ...(p.archivedAt ? [] : [{ key: 'druck', text: 'Druck planen', zeichen: <IPrinter aria-hidden />, tun: () => openSheet({ kind: 'neuerDruck', projectId: p.id }) }]),
    { key: 'favorit', text: p.favorite ? 'Kein Favorit mehr' : 'Als Favorit', zeichen: <IStar aria-hidden fill={p.favorite ? 'currentColor' : 'none'} />, tun: () => toggleFavorite(p.id) },
    { key: 'duplizieren', text: 'Duplizieren', zeichen: <ICopy aria-hidden />, tun: () => { const nid = duplicateProject(p.id); if (nid) navigate({ world: 'projekte', projectId: nid }); } },
    { key: 'vorlage', text: p.isTemplate ? 'Keine Vorlage mehr' : 'Als Vorlage', zeichen: <ILayers aria-hidden />, tun: () => setTemplate(p.id, !p.isTemplate) },
    ...(p.archivedAt || ohneAbschluss ? [] : [{ key: 'abschliessen', text: 'Abschließen', zeichen: <IArchive aria-hidden />, tun: () => openSheet({ kind: 'abschliessen', projectId: p.id }) }]),
  ];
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
  const w = r ? { n: r.printsTotal, fehl: r.printsFailed, g: r.gramsUsed, h: r.hours, kwh: 0, eur: r.costEur } : { n: b.prints + b.cancelled, fehl: b.failed + b.cancelled, g: b.grams, h: b.hours, kwh: b.kwh, eur: b.costEur };
  if (!w.n) return null;
  const teile: [string, ReactNode, string][] = [
    ['drucke', <IPrinter aria-hidden />, `${mehr(w.n, 'Druck', 'Drucke')}${w.fehl ? `, ${fmtNum(w.fehl)} misslungen` : ''}`],
    ['material', <ISpool aria-hidden />, fmtGrams(w.g)], ['zeit', <IClock aria-hidden />, fmtDuration(w.h * 60)],
    ...(w.kwh > 0 ? [['strom', <IBolt aria-hidden />, `${fmtNum(w.kwh, w.kwh < 1 ? 2 : 1)} kWh`] as [string, ReactNode, string]] : []),
    ['kosten', null, `≈ ${fmtEur(w.eur)}`],
  ];
  return <p className="pzahlen" title="Gebuchte Drucke. Material nach dem Preis der Rolle, Strom nach Druckzeit und Leistung des Druckers (Schätzung).">{teile.map(([k, z, t]) => <span key={k} data-zahl={k}>{z}{t}</span>)}</p>;
}
