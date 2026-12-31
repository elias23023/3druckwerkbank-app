import { szene, uiScale } from './groesse';

/*
 * What the root of the page carries from the first picture on. main.tsx writes both values before the first render: written
 * afterwards, each made the browser work out the style of the whole first page once more. Only a new value is written, an equal
 * one would do the same.
 */

/** The zoom of the desktop panels (`--ui-scale`) and the share of the window the 16:9 scene takes (`--szene-b`, `--szene-h`; src/lib/groesse.ts). */
export const setUiScale = () => {
  const w = window.innerWidth, h = window.innerHeight, root = document.documentElement.style, frame = szene(w, h);
  for (const [k, v] of [['--ui-scale', uiScale(w, h).toFixed(3)], ['--szene-b', frame.b.toFixed(4)], ['--szene-h', frame.h.toFixed(4)]]) if (root.getPropertyValue(k) !== v) root.setProperty(k, v);
};

/** Less motion: chosen in the settings, or left to the system („auto“) and asked for there. */
export const wenigerBewegung = (wahl: string, system: boolean) => wahl === 'reduziert' || (wahl === 'auto' && system);
export const setMotion = (weniger: boolean) => {
  const v = weniger ? 'reduziert' : 'voll', root = document.documentElement;
  if (root.dataset.motion !== v) root.dataset.motion = v;
};
