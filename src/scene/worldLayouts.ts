import type { Project, WorldId } from '../types';

export interface Placement { key: string; x: number; y: number; size: number; depth: number; world?: WorldId; projectId?: string; label?: string; sub?: string; opacity?: number; labelSize?: 'big' | 'small' }

export const ORDER: WorldId[] = ['heute', 'projekte', 'druck', 'material', 'wetter', 'archiv'];
export const LABELS: Record<WorldId, [string, string]> = {
  heute: ['Heute', 'Dein Tag auf einen Blick'], projekte: ['Projekte', 'Deine Ideen. Schritt für Schritt.'], druck: ['3D-Druck', 'Deine Drucker. Immer im Blick.'],
  material: ['Material', 'Filamente. Werkstoffe. Möglichkeiten.'], wetter: ['Wetter', 'Bedingungen. Energie. Gute Zeiten.'], archiv: ['Archiv', 'Fertige Projekte. Bleibende Ideen.'],
};

/** Start world: where the six main islands stand. */
export const START_POS: Record<WorldId, [number, number, number, number]> = {
  // Heute in the middle, the five others small on an ellipse around it (pentagon, point down)
  // 2.12.: the six closer in size (owner: "Heute ist riesig, Wetter winzig")
  // since the new islands (2.12., round 2) a little larger, so the names on their panels stay readable (about 11 px and more)
  // (30.12., Runde 3d: Heute 1.2 % lower, the sentence of the workshop stands between the weekday and the roof)
  heute: [50, 35.2, 32.5, 0], projekte: [27, 50.7, 21, 0.1], druck: [73, 50.7, 21, 0.1],
  // (30.12.: Wetter 2.5 % higher. With the pointer on the dock the parallax pushed it 22 px behind the dock at 2000x993, 14 px at 1920x1080)
  material: [17.6, 77.5, 21, 0.2], wetter: [50, 75.5, 21, 0.15], archiv: [82.4, 77.5, 21, 0.2],
};
export function startIslands(): Placement[] {
  return ORDER.map((w) => { const [x, y, size, depth] = START_POS[w]; return { key: `w-${w}`, x, y, size, depth, world: w, label: LABELS[w][0], sub: LABELS[w][1] }; });
}

const RING: [number, number, number, number][] = [[12, 47, 16, 0.5], [88, 47, 16, 0.5], [29, 20, 12.5, 0.66], [71, 20, 12.5, 0.66], [50, 13, 10.5, 0.78]];

/** Per-world overrides so neighbour islands stay visible beside that world's panels (side columns start lower there). */
// the fifth slot sits right of the search field (top centre is covered by it)
// 30.12. (measured at 1920x1080 and 2000x993, scripts of the round): the right neighbour stood 12 to 17 px under the quote field
// (roof cut flat): 2.2 % lower, its sign ends 6 px above the right column (which begins at 38 %; the left one at 36.5 %). The
// fourth 0.9 % lower (it touched the clock chip), the third 1 % to the right and 3.2 % lower (the bar now begins at 3.2 % in every world, and with „Meine Werkstatt“ or the name of a workshop its left group reaches under it), the
// (31.12.: the clock chip stands in the middle of the head now, 6 px lower: the fourth another 1.3 % down)
// fifth 1.7 % lower: its crown was hidden behind the search field, it now hangs under it, above the tree of the Heute island.
const HIGH_RING: typeof RING = [[11, 27, 10.5, 0.5], [89, 29.2, 10.5, 0.5], [26, 12.2, 9.5, 0.66], [75, 11.7, 9.5, 0.66], [61.5, 10.7, 8, 0.78]];
// Wetter: der fünfte Platz (dort steht „Archiv“) liegt rechts neben dem Suchfeld (seit 30.12.; vorher halb dahinter, bei 61,5/5,5). Unter dem Suchfeld stünde auf einem 2:1-Bildschirm (2000×993) das Wetterschild „Luftdruck“ auf seiner Beschriftung
const WETTER_RING: typeof RING = [...HIGH_RING.slice(0, 4), [67.7, 9, 8, 0.78]];
const RING_BY_WORLD: Partial<Record<WorldId, typeof RING>> = { heute: HIGH_RING, druck: HIGH_RING, material: HIGH_RING, wetter: WETTER_RING, archiv: HIGH_RING };
// the main islands are wide (3:2), so they get more width than the old square sprites
const CENTRE_BY_WORLD: Partial<Record<WorldId, [number, number, number]>> = { heute: [50, 34, 40], druck: [50, 34.5, 30], material: [50, 34.5, 30], wetter: [50, 34.5, 30], archiv: [50, 34.5, 30] };

export function worldIslands(active: WorldId, centre?: [number, number, number]): Placement[] {
  const out: Placement[] = [];
  const c = centre ?? CENTRE_BY_WORLD[active] ?? [50, 54, 34];
  const ring = RING_BY_WORLD[active] ?? RING;
  if (active === 'druck') out.push({ key: 'd-p1s', x: 33, y: 42, size: 8, depth: 0.3, label: 'P1S', labelSize: 'small' });
  let slot = 0;
  for (const w of ORDER) {
    if (w === active) out.push({ key: `w-${w}`, x: c[0], y: c[1], size: c[2], depth: 0, world: w });
    else { const [x, y, size, depth] = ring[slot++]; out.push({ key: `w-${w}`, x, y, size, depth, world: w, label: LABELS[w][0], labelSize: 'small' }); }
  }
  return out;
}

const FAR: [number, number, number, number][] = [[8, 24, 7, 0.9], [92, 24, 7, 0.9], [24, 13, 6, 0.93], [76, 13, 6, 0.93], [50, 10, 5.5, 0.95], [50, 19, 5.5, 0.94]];

/**
 * The row of the Projekte world. `shown` (optional) holds the ids that pass the filter: only those take the five places,
 * in their order in `projects`; the others wait far away, unseen and not clickable. Is the middle project itself filtered
 * away (or nothing matches), no island stands in the middle and none beside it: the world says so in words.
 * `ratio` (height by width of a project's picture): the neighbours stand on one line with their foot, and a tall one is drawn narrower.
 * With its middle on the line its wooden sign slid behind the name field on a laptop.
 */
export function projectCarousel(projects: Project[], activeIndex: number, shown?: ReadonlySet<string>, ratio: (p: Project) => number = () => 0.7): Placement[] {
  const steht = (p: Project, breit: number, fuss: number) => { const r = ratio(p), size = Math.min(breit, (breit * 0.76) / r); return { size: +size.toFixed(2), y: +(fuss - (size * r) / 0.5625 / 2).toFixed(2) }; };
  const out: Placement[] = [];
  ORDER.forEach((w, i) => { const [x, y, size, depth] = FAR[i]; out.push({ key: `w-${w}`, x, y, size, depth, world: w, opacity: 0 }); });
  if (projects.length === 0) return out;
  const row = shown ? projects.filter((p) => shown.has(p.id)) : projects;
  const n = row.length, mid = row.indexOf(projects[activeIndex]);
  const rel = (i: number) => { let r = i - mid; if (r > n / 2) r -= n; if (r < -n / 2) r += n; return r; };
  const place = new Map<string, number>(); if (mid >= 0) row.forEach((p, i) => place.set(p.id, rel(i)));
  projects.forEach((p, i) => {
    const r = place.get(p.id);
    if (r === 0) out.push({ key: `p-${p.id}`, x: 50, y: 40, size: 30, depth: 0, projectId: p.id });
    else if (r === -1) out.push({ key: `p-${p.id}`, x: 16, ...steht(p, 17, 62.6), depth: 0.4, projectId: p.id, label: p.name, labelSize: 'small' });
    else if (r === 1) out.push({ key: `p-${p.id}`, x: 84, ...steht(p, 17, 62.6), depth: 0.4, projectId: p.id, label: p.name, labelSize: 'small' });
    else if (r === -2) out.push({ key: `p-${p.id}`, x: 6.5, ...steht(p, 9, 41.9), depth: 0.7, projectId: p.id, label: p.name, labelSize: 'small' });
    else if (r === 2) out.push({ key: `p-${p.id}`, x: 93.5, ...steht(p, 9, 41.9), depth: 0.7, projectId: p.id, label: p.name, labelSize: 'small' });
    else out.push({ key: `p-${p.id}`, x: 50 + ((r ?? i - activeIndex) < 0 ? -34 : 34), y: 22, size: 6, depth: 0.92, projectId: p.id, opacity: 0 });
  });
  return out;
}

/** `ratio`: height by width of the island's picture. The opened project shows its island as large as the room between the top bar and
 *  the main field allows (11 to 58 % of the frame): wide ones 38 % of the width, tall ones less, so none is ever covered. */
export function projectInner(project: Project, others: Project[], ratio = 0.7): Placement[] {
  const out: Placement[] = [];
  ORDER.forEach((w, i) => { const [x, y, size, depth] = FAR[i]; out.push({ key: `w-${w}`, x, y, size, depth, world: w, opacity: 0 }); });
  const size = Math.min(38, 26 / ratio), y = 58 - (size * ratio) / 0.5625 / 2;
  out.push({ key: `p-${project.id}`, x: 50, y: +y.toFixed(2), size: +size.toFixed(2), depth: 0, projectId: project.id });
  others.slice(0, 4).forEach((p, i) => out.push({ key: `p-${p.id}`, x: [6, 94, 18, 82][i], y: [42, 44, 24, 26][i], size: 7, depth: 0.9, projectId: p.id, opacity: 0 }));
  return out;
}
