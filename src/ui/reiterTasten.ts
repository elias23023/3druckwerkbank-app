import type { KeyboardEvent } from 'react';

/**
 * Arrow keys in a row of tabs (role="tablist"): left and right move the choice, Home and End jump to its ends, and the
 * focus follows. Use with a roving tabindex (the chosen tab 0, the others -1):
 *   <div role="tablist" onKeyDown={reiterTasten(ids, chosen, choose)}>
 */
export const reiterTasten = <T extends string>(ids: readonly T[], aktiv: T, waehle: (id: T) => void) => (e: KeyboardEvent<HTMLElement>) => {
  const i = ids.indexOf(aktiv); let k = -1;
  if (e.key === 'ArrowRight') k = (i + 1) % ids.length; else if (e.key === 'ArrowLeft') k = (i - 1 + ids.length) % ids.length; else if (e.key === 'Home') k = 0; else if (e.key === 'End') k = ids.length - 1;
  if (k < 0 || k === i) return;
  e.preventDefault(); e.stopPropagation(); waehle(ids[k]);
  const tabs = e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'); tabs[k]?.focus();
};
