import { uiScale } from './groesse';

/*
 * What the root of the page carries from the first picture on. main.tsx writes both values before the first render: written
 * afterwards, each made the browser work out the style of the whole first page once more. Only a new value is written, an equal
 * one would do the same.
 */

/** The zoom of the desktop panels (`--ui-scale`, src/lib/groesse.ts). */
export const setUiScale = () => {
  const v = uiScale(window.innerWidth, window.innerHeight).toFixed(3), root = document.documentElement.style;
  if (root.getPropertyValue('--ui-scale') !== v) root.setProperty('--ui-scale', v);
};

/** Less motion: chosen in the settings, or left to the system („auto“) and asked for there. */
export const wenigerBewegung = (wahl: string, system: boolean) => wahl === 'reduziert' || (wahl === 'auto' && system);
export const setMotion = (weniger: boolean) => {
  const v = weniger ? 'reduziert' : 'voll', root = document.documentElement;
  if (root.dataset.motion !== v) root.dataset.motion = v;
};
