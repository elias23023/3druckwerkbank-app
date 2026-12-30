/**
 * Where an entry of the workshop can be looked at: the world and, where the entry has one, its sheet. Used by the hint about an
 * entry the account did not take ("Ansehen", src/lib/live.ts). Pure: it only reads the lists, so it can be tested without a
 * browser (scripts/abgleich-test.mjs). The same places as the search uses (src/lib/search.ts).
 */
import type { SheetKind } from '../store';
import type { PersistedState } from '../types';

export interface EntryTarget { hash?: string; sheet?: SheetKind }
type Lists = Pick<PersistedState, 'projects' | 'devices' | 'spools' | 'tasks' | 'prints' | 'reports'> & Partial<Pick<PersistedState, 'appointments'>>;

/** `null`: the entry is not here any more (deleted meanwhile), there is nothing to look at. */
export function entryTarget(coll: string, id: string, s: Lists): EntryTarget | null {
  const project = (pid?: string) => { const p = s.projects.find((x) => x.id === pid); return p && !p.deletedAt ? p : undefined; };
  const page = (pid: string) => `#/projekte/${encodeURIComponent(pid)}`;
  switch (coll) {
    case 'projects': return project(id) ? { hash: page(id) } : null;
    case 'spools': return s.spools.some((x) => x.id === id) ? { hash: '#/material', sheet: { kind: 'spule', spoolId: id } } : null;
    case 'devices': {
      const d = s.devices.find((x) => x.id === id); if (!d) return null;
      return d.kind === 'werkzeug' ? { sheet: { kind: 'geraetForm', deviceId: id, returnTo: 'werkzeuge' } } : { hash: '#/druck', sheet: { kind: 'geraet', deviceId: id } };
    }
    case 'prints': return s.prints.some((x) => x.id === id) ? { hash: '#/druck', sheet: { kind: 'druck', printId: id } } : null;
    case 'tasks': {
      const t = s.tasks.find((x) => x.id === id); if (!t) return null;
      const p = project(t.projectId); return p && !p.archivedAt ? { hash: page(p.id), sheet: { kind: 'projektDetail', projectId: p.id, tab: 'aufgaben' } } : { hash: '#/heute' };
    }
    case 'reports': return s.reports.some((x) => x.id === id) ? { sheet: { kind: 'bericht', reportId: id } } : null;
    // lists without a sheet of their own: the world that shows them
    case 'appointments': return { hash: '#/heute', ...(s.appointments?.some((x) => x.id === id) ? { sheet: { kind: 'termin' as const, terminId: id } } : {}) };
    case 'shopping': return { hash: '#/material' };
    case 'energy': return { hash: '#/wetter' };
    case 'settings': return { sheet: { kind: 'einstellungen' } };
    default: return null;
  }
}

/**
 * The step of "Ansehen". Answers whether the hint has done its work. It has when the app went to the entry, and when the
 * entry is gone (that is said instead). It has not when an open sheet with typed input asks first ("Eingaben verwerfen?"):
 * nothing was opened, so the hint has to stay for a second try.
 */
export function lookAt(to: EntryTarget | null, host: { gone: () => void; leave: () => boolean; go: (to: EntryTarget) => void }): boolean {
  if (!to) { host.gone(); return true; }
  if (!host.leave()) return false;
  host.go(to); return true;
}
