import { useRef, useState, type SelectHTMLAttributes } from 'react';
import { zug, type Wahl, type Zug } from '../lib/sofortwahl';

/** A dropdown that saves at once, except while the arrow keys walk through it: then with Enter or when it is left (src/lib/sofortwahl.ts). */
export function Sofortwahl({ value, onWahl, children, ...rest }: { value: string; onWahl: (wert: string) => void } & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'>) {
  const w = useRef<Wahl>({}), [offen, setOffen] = useState<string>();
  const tu = (z: Zug) => { const r = zug(w.current, z, value); w.current = r.w; setOffen(r.w.offen); if (r.fest !== undefined) onWahl(r.fest); };
  return (
    <select {...rest} value={offen ?? value} onChange={(e) => tu({ art: 'wechsel', wert: e.target.value })} onBlur={() => tu({ art: 'weg' })} onPointerDown={() => tu({ art: 'los' })} onKeyUp={() => tu({ art: 'los' })}
      onKeyDown={(e) => { if (w.current.offen !== undefined && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); e.stopPropagation(); } tu({ art: 'taste', key: e.key }); }}>{children}</select>
  );
}
