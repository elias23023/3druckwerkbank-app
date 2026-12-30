/**
 * The filter of the Projekte world, kept outside the world so that the islands (src/App.tsx hands the matching projects to
 * the layout) and the overview sheet see the same choice. Not persisted: a fresh visit shows every project.
 */
import { create } from 'zustand';
import { KEIN_FILTER, type ProjektFilter } from './projektreihe';

interface FilterState {
  filter: ProjektFilter; set: (f: ProjektFilter, werkstatt?: number | null) => void; reset: () => void;
  /** the shared workshop the filter was chosen in (src/worlds/Projekte.tsx lifts a filter that was chosen in another one) */
  werkstatt?: number | null;
  /** a project the row shall turn to (chosen in the overview sheet); src/App.tsx turns the row and clears it */
  ziel?: string; zeige: (projectId: string | undefined) => void;
}
export const useProjektFilter = create<FilterState>((set) => ({
  filter: KEIN_FILTER,
  set: (filter, werkstatt) => set({ filter, werkstatt }),
  reset: () => set({ filter: KEIN_FILTER, werkstatt: undefined }),
  zeige: (ziel) => set({ ziel }),
}));
