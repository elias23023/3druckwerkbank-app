/**
 * The on-screen keyboard lies over the page without making it shorter (iPhone, iPad, Chrome on Android). A sheet stands on it
 * by itself (src/ui/Sheet.tsx); for everything else the shell learns here how much of it is covered: `--tastatur` on the root,
 * in px, 0 without a keyboard. Used by the search and the notices of the phone shell (src/styles/runde/handy.css).
 */

/** Height of the covered part. A zoomed page is no keyboard, and less than 60 px is the address bar on its way. */
export const verdeckt = (page: number, seen: number, top: number, zoom: number) => {
  const h = Math.round(page - seen - top);
  return Math.abs(zoom - 1) < 0.01 && h >= 60 ? h : 0;
};

export function startTastatur() {
  const vv = window.visualViewport; if (!vv) return;
  let last = 0;
  const fit = () => {
    const h = verdeckt(document.documentElement.clientHeight, vv.height, vv.offsetTop, vv.scale);
    if (h !== last) document.documentElement.style.setProperty('--tastatur', `${last = h}px`);
  };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
}
