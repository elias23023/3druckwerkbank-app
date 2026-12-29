import { useState, type InputHTMLAttributes } from 'react';
import { zahl, zahlText, ordnen } from '../lib/zahl';

/**
 * A number field of the small forms that keeps what was typed: an emptied field stays empty instead of jumping to "0", "45"
 * typed after it reads "45" and not "045". The form gets the number with every change: `undefined` for an empty or unreadable
 * field, or `leer` where the form's state needs a number in any case. Leaving the field tidies the text ("045" reads "45").
 * A value the form itself rewrote (the rest of a spool after a booking, a clamped slot count) shows up in the field.
 */
export function Zahlfeld({ value, leer, stellen, onChange, className, ...rest }: { value: number | undefined; leer?: number; /** decimals shown for a value that was not typed here (hours that were added up) */ stellen?: number; onChange: (n: number | undefined) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>) {
  const zeigen = (n: number | undefined) => zahlText(n === undefined || stellen === undefined ? n : Math.round(n * 10 ** stellen) / 10 ** stellen);
  const [text, setText] = useState(() => zeigen(value));
  const [seen, setSeen] = useState(value);
  // only a value that CHANGED from outside and is not what the text stands for replaces the text (never while typing)
  if (!Object.is(seen, value)) { setSeen(value); if (!Object.is(zahl(text) ?? leer, value)) setText(zeigen(value)); }
  return <input {...rest} className={className ?? 'input'} type="number" value={text}
    onChange={(e) => { setText(e.target.value); onChange(zahl(e.target.value) ?? leer); }}
    onBlur={(e) => { setText(Object.is(zahl(text) ?? leer, value) ? ordnen(text) : zeigen(value)); rest.onBlur?.(e); }} />;
}
