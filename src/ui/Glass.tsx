import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react';
import { LESE_TITEL } from '../lib/lesen';
import { HAKEN_SVG } from './haken';

export function Panel({ title, icon, children, style, foot, className, delay = 0, strong, right }: { title?: string; icon?: ReactNode; children: ReactNode; style?: CSSProperties; foot?: ReactNode; className?: string; delay?: number; strong?: boolean; right?: ReactNode }) {
  const id = useId();   // (a titled panel is a named region with a heading right under the page's own: a screen reader jumps from field to field)
  return (
    <section className={`glass panel${strong ? ' glass--strong' : ''}${className ? ' ' + className : ''}`} style={{ ...style, ['--delay' as string]: `${delay}ms` }} aria-labelledby={title ? id : undefined}>
      {title ? <div className="panel__head">{icon}<h3 id={id} aria-level={2}>{title}</h3>{right}</div> : null}
      <div className="panel__body">{children}</div>
      {foot ? <div className="panel__foot">{foot}</div> : null}
    </section>
  );
}

export function Progress({ value }: { value: number }) {
  return <div className="progress"><i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
}

/** Both forms of the same reading use the same value. In system colours
 * the ordinary progress bar replaces the transparent dial. */
export function ProgressDial({ value }: { value: number }) {
  const percent = Math.max(0, Math.min(100, value));
  return (
    <div className="progress-dial" role="progressbar" aria-label="Projektfortschritt"
      aria-valuenow={percent} style={{ '--angle': `${percent * 3.6}deg` } as CSSProperties}>
      <div className="progress-dial__glass" aria-hidden>
        <span className="progress-dial__arc" />
        {percent > 0 && <span className="progress-dial__tip" />}
      </div>
      <b>{percent} <small>%</small></b>
      <Progress value={percent} />
    </div>
  );
}

export function Stack({ parts }: { parts: { value: number; color: string; title?: string }[] }) {
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0) || 1; // (foreign data: a rest above the new weight gave negative widths)
  return <div className="stack">{parts.map((p, i) => <i key={i} style={{ width: `${(Math.max(0, p.value) / total) * 100}%`, background: p.color }} title={p.title} />)}</div>;
}

export function Check({ on, skip, onClick, label, zu }: { on: boolean; skip?: boolean; onClick?: () => void; label?: string; /** a reader cannot tick it (src/ui/Lesen.tsx) */ zu?: boolean }) {
  return (
    <button className={`check${on ? ' check--on' : ''}${skip ? ' check--skip' : ''}`} onClick={onClick} disabled={zu} title={zu ? LESE_TITEL : undefined} aria-label={label ?? (on ? 'Erledigt' : 'Offen')} aria-pressed={on} dangerouslySetInnerHTML={on ? { __html: HAKEN_SVG } : undefined} />
  );
}

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  // the label stands beside its controls (often several: a row, a Seg), so it names them as a group
  const id = useId(); const box = useRef<HTMLDivElement>(null);
  // exactly one text control inside: the label is ITS label (a click on it sets the cursor, a screen reader names the field)
  useEffect(() => {
    const el = box.current; const lab = el?.querySelector<HTMLLabelElement>(':scope > label'); if (!el || !lab) return;
    const c = el.querySelectorAll<HTMLElement>('input:not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]), select, textarea');
    if (c.length === 1) { if (!c[0].id) c[0].id = `${id}-feld`; lab.htmlFor = c[0].id; } else lab.removeAttribute('for');
    const regler = c.length ? [] : el.querySelectorAll<HTMLElement>('input[type="range"]'); if (regler.length === 1) regler[0].setAttribute('aria-labelledby', id);
  });
  return <div ref={box} className={`field${className ? ' ' + className : ''}`} role="group" aria-labelledby={id}><label id={id}>{label}</label>{children}</div>;
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void }) {
  return <div className="seg">{options.map((o) => <button key={o.v} type="button" aria-pressed={o.v === value} className={o.v === value ? 'on' : ''} onClick={() => onChange(o.v)}>{o.l}</button>)}</div>;
}

export function Stat({ value, label }: { value: ReactNode; label: string }) {
  return <div className="stat"><b>{value}</b><span>{label}</span></div>;
}

/** A side column that lays its panels out in flow (flex) so they shrink and scroll instead of overlapping on short screens. */
/** `even`: every panel gets the same height, however much it holds; a fuller one scrolls inside (only where asked, e.g. Heute left). */
export function PanelColumn({ side, top, bottom, width, children, even }: { side: 'left' | 'right'; top: string; bottom: string; width: string; children: ReactNode; even?: boolean }) {
  return <div className={`panel-col panel-col--${side}${even ? ' panel-col--gleich' : ''}`} style={{ [side]: '3.2%', top, bottom, width }}>{children}</div>;
}
