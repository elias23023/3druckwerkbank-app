import type { KeyboardEvent } from 'react';

/**
 * A row that opens something when tapped must also be a button for the keyboard and for a screen reader: role, a stop in
 * the tab order, Enter and Space. Use as `<div className="m-row m-row--click" {...tipp(() => open())}>`.
 * A key pressed on a button INSIDE the row belongs to that button, not to the row.
 */
export const tipp = (run: () => void) => ({
  role: 'button' as const,
  tabIndex: 0,
  onClick: run,
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); run(); } },
});
