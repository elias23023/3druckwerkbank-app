/**
 * The zoom of the desktop panels (`--ui-scale`, applied in global.css to every panel column and to the bottom row).
 * The panels are set for 1920x1080; on a flatter or smaller screen they shrink as a whole instead of cutting content.
 *
 * Since 30 Dec the scale follows the height more slowly just under 1080 px: it stays at 0.95 on the owner's 2000x993 screen
 * (it was 0.919 there, and 63 to 81 % of the letters in the panels stood under 12 px). Together with the small type
 * steps that are reckoned back (src/styles/runde/groessen.css) the lines of a panel stand at 12 px there. The height that
 * is missing (3 %) is taken by the last panel of a column, which rolls: a column always has room for at least 1010 of
 * the 1080 px it is set for. Under 1600x906 the flowing layout takes over and nothing is zoomed: the scale would fall
 * to 0.8 and the type to 9 or 10 px, and a browser zoom of 125 % on a 1920x1080 screen (1536x864) made nothing larger.
 * Pure: scripts/groesse-test.mjs.
 */
export const SCALE_MIN = 0.78, SCALE_MAX = 1.2, SCALE_SOFT = 0.95, ROOM_MIN = 1010, WIDTH_MIN = 1790;

/** From this size on the fixed stage (all fields around the scene) is shown; under it the page flows. The same numbers stand in the media queries of the stylesheets. */
export const WIDE_W = 1600, WIDE_H = 906;

export function uiScale(width: number, height: number): number {
  if (!(width > 0 && height > 0)) return 1;
  const byHeight = Math.max(height / 1080, Math.min(SCALE_SOFT, height / ROOM_MIN));
  const byWidth = Math.max(width / 1920, Math.min(SCALE_SOFT, width / WIDTH_MIN));   // (the same for the width: a 1600 px window has 0.894, it was 0.833)
  return Math.round(Math.max(SCALE_MIN, Math.min(SCALE_MAX, byWidth, byHeight)) * 1000) / 1000;
}

/** The scene stands in the largest 16:9 frame that fits the window: its share of the width (b) and of the height (h), 0 to 1. */
export const szene = (width: number, height: number) => (width > 0 && height > 0 ? { b: Math.min(1, (height * 16) / (width * 9)), h: Math.min(1, (width * 9) / (height * 16)) } : { b: 1, h: 1 });
