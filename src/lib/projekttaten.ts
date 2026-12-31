/**
 * The rarely used actions of an opened project: ONE list for its menu "Mehr" (src/ui/Projektkopf.tsx, both shells) and for the
 * commands of the search while the project is open (src/lib/search.ts). A reader gets what only shows or hands out something.
 */
import type { Store } from '../store';
import type { Project } from '../types';
import { endEintrag, gibKalenderdatei } from './kalender';

export type Tatart = 'meilensteine' | 'druck' | 'favorit' | 'duplizieren' | 'vorlage' | 'kalender' | 'abschliessen';
export interface Projekttat { key: Tatart; text: string; tun: () => void }
type Taten = Pick<Store, 'openSheet' | 'duplicateProject' | 'setTemplate' | 'toggleFavorite'>;

/** `zuProjekt`: opens a project (the copy). `ohneAbschluss`: closing already is the main button. */
export function projekttaten(p: Project, s: Taten, zuProjekt: (id: string) => void, o: { ohneAbschluss?: boolean; nurLesen?: boolean } = {}): Projekttat[] {
  const termin = endEintrag(p), alle: (Projekttat | false)[] = [
    { key: 'meilensteine', text: 'Meilensteine', tun: () => s.openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'meilensteine' }) },
    !p.archivedAt && { key: 'druck', text: 'Druck planen', tun: () => s.openSheet({ kind: 'neuerDruck', projectId: p.id }) },
    { key: 'favorit', text: p.favorite ? 'Kein Favorit mehr' : 'Als Favorit', tun: () => s.toggleFavorite(p.id) },
    { key: 'duplizieren', text: 'Duplizieren', tun: () => { const nid = s.duplicateProject(p.id); if (nid) zuProjekt(nid); } },
    { key: 'vorlage', text: p.isTemplate ? 'Keine Vorlage mehr' : 'Als Vorlage', tun: () => s.setTemplate(p.id, !p.isTemplate) },
    !!termin && { key: 'kalender', text: 'Ende in den Kalender', tun: () => gibKalenderdatei(termin) },
    !p.archivedAt && !o.ohneAbschluss && { key: 'abschliessen', text: 'Abschließen', tun: () => s.openSheet({ kind: 'abschliessen', projectId: p.id }) },
  ];
  return alle.filter((x): x is Projekttat => !!x && (!o.nurLesen || x.key === 'meilensteine' || x.key === 'kalender'));
}
