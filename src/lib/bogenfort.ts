/**
 * An open sheet whose entry is gone: "Rückgängig" took the print back while its sheet was open, another device removed it or
 * deleted the device or the project, closing a project was taken back under its report. Such a sheet drew nothing and stayed
 * open unseen: the keys 0 to 6, "/" and Esc did nothing, every hit of the search only closed the search, "Neu laden" asked to
 * close a window nobody saw. Asked once, in the host of the sheets (src/ui/SheetHost.tsx), which then shows a sheet that says so.
 * Only types are imported: scripts/bogenfort-test.mjs loads this file as it is.
 */
import type { SheetKind } from '../store';

export type Fort = 'druck' | 'geraet' | 'projekt' | 'bericht';
interface Stand { prints: readonly { id: string }[]; devices: readonly { id: string }[]; projects: readonly { id: string }[]; reports: readonly { id: string }[] }
const fehlt = (liste: readonly { id: string }[], id: string) => !liste.some((x) => x.id === id);

/** What the open sheet stands on and does not find any more; undefined while it is there, and for every sheet that needs no entry
 *  (or handles a missing one itself: a form for a new entry, the appointment, "Druck ändern"). */
export function bogenFort(sheet: SheetKind, s: Stand): Fort | undefined {
  switch (sheet.kind) {
    case 'druck': return fehlt(s.prints, sheet.printId) ? 'druck' : undefined;
    case 'geraet': case 'fach': return fehlt(s.devices, sheet.deviceId) ? 'geraet' : undefined;
    case 'version': case 'abschliessen': case 'projektDetail': return fehlt(s.projects, sheet.projectId) ? 'projekt' : undefined;   // (a project in the bin is still there)
    case 'bericht': return fehlt(s.reports, sheet.reportId) ? 'bericht' : undefined;
    default: return undefined;
  }
}
export const FORT_WORT: Record<Fort, { titel: string; satz: string }> = {
  druck: { titel: 'Druck', satz: 'Diesen Druck gibt es nicht mehr.' },
  geraet: { titel: 'Gerät', satz: 'Dieses Gerät gibt es nicht mehr.' },
  projekt: { titel: 'Projekt', satz: 'Dieses Projekt gibt es nicht mehr.' },
  bericht: { titel: 'Bericht', satz: 'Diesen Bericht gibt es nicht mehr.' },
};
