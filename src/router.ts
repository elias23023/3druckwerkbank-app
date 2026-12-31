import { useEffect, useState } from 'react';
import type { WorldId } from './types';

/** 'mehr': the page of the phone that leads to what has no tab (3D-Druck, Material, Archiv, …). The desktop has its dock for that. */
export type Seite = WorldId | 'start' | 'mehr';
export type Route = { world: Seite; projectId?: string; spoolCode?: string };
/** The same address on the desktop: #/mehr (a phone turned wide, a link from the phone) shows the start with all islands. The
 *  address stays, so the phone shell finds its page again. */
export const amSchreibtisch = (r: Route): Route & { world: WorldId | 'start' } => (r.world === 'mehr' ? { world: 'start' } : r as Route & { world: WorldId | 'start' });

export function parseHash(h: string): Route {
  const parts = h.replace(/^#\/?/, '').split('/').filter(Boolean);
  const w = parts[0] as WorldId | undefined;
  const worlds: WorldId[] = ['heute', 'projekte', 'druck', 'material', 'wetter', 'archiv'];
  if (!w || parts[0] === 'start') return { world: 'start' };
  if (parts[0] === 'mehr') return { world: 'mehr' };
  if (!worlds.includes(w)) return { world: 'start' };
  if (w === 'projekte' && parts[1]) { try { return { world: 'projekte', projectId: decodeURIComponent(parts[1]) }; } catch { return { world: 'projekte' }; } }
  if (w === 'material' && parts.length === 2 && /^[a-f0-9]{24}$/.test(parts[1])) return { world: w, spoolCode: parts[1] };
  return { world: w };
}

export function routeHash(r: Route): string {
  if (r.world === 'material' && r.spoolCode && /^[a-f0-9]{24}$/.test(r.spoolCode)) return '#/material/' + r.spoolCode;
  return r.world === 'projekte' && r.projectId ? `#/projekte/${encodeURIComponent(r.projectId)}` : `#/${r.world}`;
}

export function navigate(r: Route) {
  const h = routeHash(r);
  if (location.hash === h) return;
  // An open sheet is an entry in the history (src/lib/verlauf.ts). A sheet that navigates (saved: on to the project) replaces
  // that entry, so "back" leads to the world from before and not to a closed sheet. The mark is the one of verlauf.ts.
  let onSheet = false; try { onSheet = !!history.state && typeof history.state === 'object' && (history.state as Record<string, unknown>).wbBogen === 1; } catch { /* no history */ }
  if (onSheet) location.replace(h); else location.hash = h;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
