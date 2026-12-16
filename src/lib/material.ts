import { useMemo, useState } from 'react';
import { activeProjects, availableGrams } from '../store';
import type { Project, Spool } from '../types';
import { fold } from './format';

type Sortierung = 'material' | 'label' | 'avail';

export function materialfilter(spools: Spool[], auswahl: string) {
  const mats = [...new Set(spools.map(s => s.material))];
  const mat = mats.length > 1 && mats.includes(auswahl) ? auswahl : 'alle';
  return { mats, mat, rollen: mat === 'alle' ? spools : spools.filter(s => s.material === mat) };
}

export function rollenliste(rollen: Spool[], sort: Sortierung = 'material', suche = '') {
  const q = fold(suche);
  const list = q ? rollen.filter(s => fold(`${s.label} ${s.brand} ${s.colorName} ${s.location}`).includes(q)) : [...rollen];
  return list.sort((a, b) => {
    if (sort === 'avail') return availableGrams(b) - availableGrams(a);
    if (sort === 'label') return a.label.localeCompare(b.label);
    return a.material.localeCompare(b.material) || a.label.localeCompare(b.label);
  });
}

/** Project requirements are checked independently against the stock that is still free. */
export function fehlmengen(projects: Project[], spools: Spool[]) {
  const nachId = new Map(spools.map(s => [s.id, s]));
  const result: { p: Project; sp: Spool; missing: number }[] = [];
  for (const p of activeProjects(projects)) {
    for (const r of p.requiredSpools) {
      const sp = nachId.get(r.spoolId);
      if (!sp) continue;
      const missing = r.grams - availableGrams(sp);
      if (missing > 0) result.push({ p, sp, missing });
    }
  }
  return result;
}

export function useMaterialbestand(spools: Spool[], projects: Project[], sort: Sortierung = 'material', suche = '') {
  const [auswahl, setMat] = useState('alle');
  const { mats, mat, rollen } = useMemo(() => materialfilter(spools, auswahl), [spools, auswahl]);
  const list = useMemo(() => rollenliste(rollen, sort, suche), [rollen, sort, suche]);
  const shortages = useMemo(() => fehlmengen(projects, spools), [projects, spools]);
  // When the last matching spool disappears, adding another later must not revive the old filter.
  if (auswahl !== mat) setMat(mat);
  return { mats, mat, setMat, list, shortages };
}
