// A file of its own, because the start page needs it at once and the search that uses it too comes later (src/ui/Lazy.tsx).
import type { Store } from '../store';
import type { Ziel } from './kompass';

/** Where a row of "Jetzt" leads (src/lib/kompass.ts). */
export function gehe(s: Store, nav: (h: string) => void, z: Ziel) {
  const page = (pid: string) => `#/projekte/${encodeURIComponent(pid)}`;
  switch (z.art) {
    case 'druck': nav('#/druck'); s.openSheet({ kind: 'druck', printId: z.printId }); break;
    case 'aendern': nav(page(z.projectId)); s.openSheet({ kind: 'neuerDruck', projectId: z.projectId, aendern: z.printId }); break;
    case 'projekt': nav(page(z.projectId)); if (z.tab) s.openSheet({ kind: 'projektDetail', projectId: z.projectId, tab: z.tab }); break;
    case 'geraet': nav('#/druck'); s.openSheet({ kind: 'geraet', deviceId: z.deviceId }); break;
    case 'rolle': nav('#/material'); s.openSheet({ kind: 'spule', spoolId: z.spoolId }); break;
    case 'heute': nav('#/heute'); break;
    case 'projekte': nav('#/projekte'); break;
    case 'neu': s.openSheet(z.was === 'drucker' ? { kind: 'geraetForm', deviceKind: 'drucker' } : z.was === 'rolle' ? { kind: 'spule' } : { kind: 'projektForm' }); break;
  }
}
