/**
 * PROTOTYPE (30.12., round 3c, off): the world change as a camera move with transform only.
 *
 * Today the islands change `left`, `top` and `width` in a transition: the browser lays them out, paints and rasters them anew
 * for every frame of the flight. Here an island stands at its new place at once and is only SHOWN on its way there: its box
 * is moved and scaled back to where it came from (the CSS properties `translate` and `scale`, `transform` stays with the
 * parallax and the depth) and flies home. Same way, same time, same easing as the transition (--t-slow, --ease).
 * What hangs under an island (its wooden sign) is scaled against it, so its letters keep their size on the way, as today.
 *
 * Switch: KAMERA. Off, nothing here runs and nothing is marked in the page. Pure functions, scripts/kamera-test.mjs.
 */
export const KAMERA = false as boolean;
export const FLUG_MS = 800;                                  // --t-slow
export const FLUG_SCHRITTE = 24;

/** cubic-bezier(.2, .7, .2, 1), the easing of --ease, as a function of time (0..1). */
export function weich(t: number, [x1, y1, x2, y2] = [.2, .7, .2, 1]): number {
  if (t <= 0) return 0; if (t >= 1) return 1;
  const b = (a: number, c: number, u: number) => 3 * a * u * (1 - u) ** 2 + 3 * c * u * u * (1 - u) + u ** 3;
  let lo = 0, hi = 1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (b(x1, x2, m) < t) lo = m; else hi = m; }
  return b(y1, y2, (lo + hi) / 2);
}

/** Where an island stands: its centre and its width, in px of the frame. */
export interface Ort { x: number; y: number; w: number }
/** Where it is seen `t` (0..1) of the time after it left `a` for `b`. */
export const unterwegs = (a: Ort, b: Ort, t: number): Ort => { const e = weich(t); return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, w: a.w + (b.w - a.w) * e }; };

/**
 * The keyframes of the flight from `a` to `b` for an island whose box already stands at `b` (height `h` px, its centre held
 * by transform: translate(-50%, -50%), scaled around the middle of the box). `insel` for the island, `schild` for what hangs
 * under it and must keep its size. Linear between the steps: the easing is in them.
 */
export function flug(a: Ort, b: Ort, h: number, n = FLUG_SCHRITTE): { insel: Keyframe[]; schild: Keyframe[] } {
  const insel: Keyframe[] = [], schild: Keyframe[] = [];
  for (let i = 0; i <= n; i++) {
    const o = unterwegs(a, b, i / n), k = b.w > 0 ? o.w / b.w : 1;
    // the box is scaled around its own middle, but the island is seen half a box further up and to the left (its -50 %)
    insel.push({ translate: `${(o.x - b.x + (k - 1) * b.w / 2).toFixed(2)}px ${(o.y - b.y + (k - 1) * h / 2).toFixed(2)}px`, scale: k.toFixed(5) });
    schild.push({ scale: (1 / k).toFixed(5) });
  }
  return { insel, schild };
}
