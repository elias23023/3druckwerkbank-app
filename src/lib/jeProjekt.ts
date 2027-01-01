/**
 * The prints or tasks of one project. Each list is gone through once and sorted by project, then kept as long as the list is the same
 * object (the lists of the store are never changed in place): after eight years every one of 400 projects went through 3000 prints
 * again, five times, and on a slow device the first opening of the search took about a second. Pure (scripts/naechste-test.mjs).
 */
type Teil = { projectId?: string };
const sortiert = new WeakMap<readonly Teil[], Map<string | undefined, Teil[]>>();
export function jeProjekt<T extends Teil>(liste: readonly T[], id: string): readonly T[] {
  let m = sortiert.get(liste);
  if (!m) { sortiert.set(liste, m = new Map()); for (const x of liste) { const l = m.get(x.projectId); if (l) l.push(x); else m.set(x.projectId, [x]); } }
  return (m.get(id) ?? []) as T[];
}
