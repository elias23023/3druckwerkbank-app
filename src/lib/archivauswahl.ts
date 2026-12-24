import type { ArchiveReport, Project } from '../types';
import { projektauswahl } from '../mobile/projektauswahl';
import { archiveYear } from './jahrbuch';

export type Archivwahl = { suche?: string; favoriten?: boolean; jahr?: string };
type Archivprojekt = Pick<Project, 'id' | 'name' | 'type' | 'areas' | 'tags' | 'favorite' | 'archivedAt' | 'experiences'>;
type Berichte = ReadonlyMap<string, Pick<ArchiveReport, 'result' | 'lessons'>>;
const texte = (liste?: readonly unknown[]): string[] =>
  Array.isArray(liste) ? liste.filter((x): x is string => typeof x === 'string') : [];

/** Die Reihenfolge bleibt erhalten. Nur der von archiveReports zugeordnete Abschluss zählt.
 * Getrennte Zeilen erlauben mehrere Suchbegriffe, aber keine Wortbildung über Feldgrenzen. */
export function archivauswahl<P extends Archivprojekt>(
  projekte: readonly P[], berichte: Berichte, wahl: Archivwahl = {},
): P[] {
  const basis = projekte.filter(p => (!wahl.jahr || archiveYear(p.archivedAt) === wahl.jahr)
    && (!wahl.favoriten || p.favorite));
  if (!wahl.suche?.trim()) return basis;
  const zeilen = basis.map(p => {
    const b = berichte.get(p.id);
    const name = [p.name, p.type, ...texte(p.areas), ...texte(p.tags), b?.result,
      ...texte(b?.lessons), ...texte(p.experiences)].filter(x => typeof x === 'string').join('\n');
    return { p, name, blocked: false };
  });
  return projektauswahl(zeilen, 'alle', wahl.suche).map(z => z.p);
}

export function archivjahre(projekte: readonly Pick<Project, 'archivedAt'>[]): string[] {
  return [...new Set(projekte.map(p => archiveYear(p.archivedAt)).filter(Boolean))].sort().reverse();
}
