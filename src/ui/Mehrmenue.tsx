import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { IDown } from './Icons';

export interface Menuepunkt { key: string; text: string; zeichen?: ReactNode; tun: () => void }

/**
 * A quiet button that opens a short list of rarely used actions above itself. Arrow keys walk through it, Escape and a tap outside
 * close it (Escape goes no further: it would leave the project), the focus returns to the button.
 */
export function Mehrmenue({ punkte, text = 'Mehr' }: { punkte: Menuepunkt[]; text?: string }) {
  const [auf, setAuf] = useState(false);
  const box = useRef<HTMLDivElement>(null), knopf = useRef<HTMLButtonElement>(null), id = useId();
  useEffect(() => {
    if (!auf) return;
    box.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const weg = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setAuf(false); };
    window.addEventListener('pointerdown', weg, true); return () => window.removeEventListener('pointerdown', weg, true);
  }, [auf]);
  const zu = () => { setAuf(false); knopf.current?.focus(); };
  const taste = (e: KeyboardEvent) => {
    if (!auf) return;
    const l = [...(box.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])], i = l.indexOf(document.activeElement as HTMLElement);
    const nach = e.key === 'ArrowDown' ? (i + 1) % l.length : e.key === 'ArrowUp' ? (i - 1 + l.length) % l.length : e.key === 'Home' ? 0 : e.key === 'End' ? l.length - 1 : -1;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zu(); }
    else if (e.key === 'Tab') setAuf(false);
    else if (nach >= 0) { e.preventDefault(); e.stopPropagation(); l[nach]?.focus(); }
  };
  return (
    <div className="mehrmenue" ref={box} onKeyDown={taste}>
      <button ref={knopf} type="button" className="btn btn--sm" aria-haspopup="menu" aria-expanded={auf} aria-controls={auf ? id : undefined} onClick={() => setAuf(!auf)}>{text} <IDown aria-hidden /></button>
      {auf ? <div className="mehrmenue__liste" role="menu" id={id}>
        {punkte.map((x) => <button key={x.key} type="button" role="menuitem" tabIndex={-1} onClick={() => { zu(); x.tun(); }}>{x.zeichen}{x.text}</button>)}
      </div> : null}
    </div>
  );
}
