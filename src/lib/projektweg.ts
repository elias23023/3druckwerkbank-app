/**
 * The way of a project as ONE line of stops (pure reckoning: no store, no React; scripts/projektweg-test.mjs).
 *
 * The stops are the project's own milestones; a project without any walks along the app's stations instead, so the line is never
 * missing. "Jetzt" is the first stop that is neither reached nor skipped. Many milestones: every stop keeps its dot, but only the
 * first, today's and the last one carry their name (the others have it as their title), so nothing is squeezed or rolled.
 */
import type { Milestone, Project, Stage } from '../types';

export type HaltStand = 'fertig' | 'jetzt' | 'offen' | 'aus';
export interface Halt { id: string; titel: string; stand: HaltStand; /** its name stands under the dot */ name: boolean }
export interface Weg { art: 'meilensteine' | 'stationen'; halte: Halt[]; fertig: number; /** index of today's stop, −1 when all are behind */ jetzt: number }

/** Which stops carry their name: all up to `platz`, else the first, today's and the last with at least one bare dot between two names. */
export function benannt(n: number, jetzt: number, platz: number): boolean[] {
  if (n <= platz) return Array.from({ length: n }, () => true);
  const mitte = jetzt < 0 ? n - 1 : jetzt, out = Array.from({ length: n }, () => false);
  out[mitte] = true;
  if (mitte >= 2) out[0] = true;
  if (n - 1 - mitte >= 2) out[n - 1] = true;
  return out;
}

export function projektweg(p: Pick<Project, 'stage' | 'archivedAt'> & { milestones: readonly Milestone[] }, stationen: readonly Stage[], platz: number): Weg {
  const ms = [...p.milestones].sort((a, b) => a.order - b.order);
  if (ms.length) {
    const jetzt = p.archivedAt ? -1 : ms.findIndex((m) => !m.done && !m.skipped), name = benannt(ms.length, jetzt, platz);
    return { art: 'meilensteine', jetzt, fertig: ms.filter((m) => m.done).length,
      halte: ms.map((m, i) => ({ id: m.id, titel: m.title, stand: m.done ? 'fertig' : m.skipped ? 'aus' : i === jetzt ? 'jetzt' : 'offen', name: name[i] })) };
  }
  const zu = !!p.archivedAt || p.stage === 'Abgeschlossen', hier = Math.max(0, stationen.indexOf(p.stage)), jetzt = zu ? -1 : hier, name = benannt(stationen.length, jetzt, platz);
  return { art: 'stationen', jetzt, fertig: zu ? stationen.length : hier,
    halte: stationen.map((st, i) => ({ id: st, titel: st, stand: zu || i < hier ? 'fertig' : i === hier ? 'jetzt' : 'offen', name: name[i] })) };
}
