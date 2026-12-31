import { useState } from 'react';
import type { Ausgang } from '../lib/druckbuchung';
import { GRUENDE, NOTIZ_HOECHSTENS } from '../lib/druckgrund';
import { dauer, dauerText, zuLang } from '../lib/zahl';
import type { PrintReason } from '../types';
import { Field } from './Glass';

/** How long a print takes, as people and slicers write it (src/lib/zahl.ts, `dauer`). Leaving the field shows how it was understood. */
export function Dauerfeld({ label = 'Dauer', value, onChange, unter, leer = 'z. B. 3 h 24' }: { label?: string; value: number | undefined; onChange: (min: number | undefined) => void; unter?: string; /** what an empty field means */ leer?: string }) {
  const [text, setText] = useState(() => dauerText(value)), [seen, setSeen] = useState(value);
  // (a value set from outside, "wie zuletzt" of another project, replaces the text; what is being typed never)
  if (seen !== value) { setSeen(value); if (dauer(text) !== value) setText(dauerText(value)); }
  const min = dauer(text), unklar = !!text.trim() && min === undefined, lang = zuLang(min);
  // (how it is read, while it is typed: "1,5" is an hour and a half, "90" is minutes. Beside the label, so nothing below moves)
  const gelesen = min !== undefined && !lang && dauerText(min) !== text.trim() ? dauerText(min) : '';
  return <Field label={label} neben={gelesen ? `= ${gelesen}` : undefined}>
    <input className="input" value={text} placeholder={leer} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={unklar || lang || undefined}
      onChange={(e) => { setText(e.target.value); const m = dauer(e.target.value); setSeen(m); onChange(m); }} onBlur={() => { const m = dauer(text); if (m !== undefined && !zuLang(m)) setText(dauerText(m)); }} />
    {lang ? <span className="xs druckrolle__warnt" role="status">Höchstens 30 Tage.</span> : unklar ? <span className="xs druckrolle__warnt" role="status">So geht es: 3h24, 3:24 oder 204 für Minuten.</span> : unter ? <span className="xs muted">{unter}</span> : null}
  </Field>;
}

export const AUSGAENGE: Ausgang[] = ['erfolg', 'nacharbeit', 'fehldruck', 'abgebrochen'];
export const AUSGANG_WORT: Record<Ausgang, string> = { erfolg: 'Erfolg', nacharbeit: 'Nacharbeit', fehldruck: 'Fehldruck', abgebrochen: 'Abgebrochen' };
const FARBE: Record<Ausgang, string> = { erfolg: '#4ccf7a', nacharbeit: '#ffb547', fehldruck: '#ff6b6b', abgebrochen: '#8a8f96' };   // (the status colours of the devices: STATUS_COLOR)

/** The four results as large choices. Nothing is chosen for the person: a result is booked with two taps. */
export function Ausgangswahl({ wahl, onWahl, label = 'Wie ist er geworden?' }: { wahl: Ausgang | null; onWahl: (r: Ausgang) => void; label?: string }) {
  return <Field label={label} className="ergebniswahl">
    <div className="pills pills--frei ergebniswahl__knoepfe">{AUSGAENGE.map((r) => <button key={r} type="button" aria-pressed={wahl === r} className={`pill${wahl === r ? ' pill--on' : ''}`} onClick={() => onWahl(r)}><i className="dot" style={{ background: FARBE[r] }} />{AUSGANG_WORT[r]}</button>)}</div>
  </Field>;
}

/** Why it went wrong: marks and a short note, all of it optional. Only a result that needs explaining asks. */
export function Grundwahl({ wahl, gruende, onGruende, notiz, onNotiz }: { wahl: Ausgang | null; gruende: readonly PrintReason[]; onGruende: (g: PrintReason[]) => void; notiz: string; onNotiz: (t: string) => void }) {
  if (!wahl || wahl === 'erfolg') return null;
  return <Field label="Woran lag es?" className="grundwahl">
    <div className="pills pills--frei">{GRUENDE.map(({ grund, wort }) => { const an = gruende.includes(grund); return <button key={grund} type="button" aria-pressed={an} className={`pill${an ? ' pill--on' : ''}`} onClick={() => onGruende(an ? gruende.filter((x) => x !== grund) : [...gruende, grund])}>{wort}</button>; })}</div>
    <input className="input" value={notiz} maxLength={NOTIZ_HOECHSTENS} placeholder="Notiz, wenn du magst" aria-label="Notiz dazu" onChange={(e) => onNotiz(e.target.value)} />
  </Field>;
}
