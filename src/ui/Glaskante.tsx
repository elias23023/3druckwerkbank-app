import type { PointerEvent } from 'react';
import { lichtsaum } from '../lib/geraetegrafik';

// Only the decorative rim receives pointer coordinates. No React updates or idle loop.
export function spiegelung(event: PointerEvent<HTMLElement>) {
  if (document.documentElement.dataset.motion !== 'voll') return;
  const card = event.currentTarget;
  if ((event.target as Element).closest('.tk__quote') && !card.matches('.tk__quote')) return;
  const rim = card.querySelector<HTMLElement>(':scope > .lichtsaum');
  if (!rim) return;
  const box = card.getBoundingClientRect();
  rim.style.setProperty('--licht-x', ((event.clientX - box.left) * 100 / box.width).toFixed(1) + '%');
  rim.style.setProperty('--licht-y', ((event.clientY - box.top) * 100 / box.height).toFixed(1) + '%');
}

export function Glaskante() {
  const licht = lichtsaum.useWahl();
  return <span className="lichtsaum" data-saum={licht} aria-hidden />;
}
