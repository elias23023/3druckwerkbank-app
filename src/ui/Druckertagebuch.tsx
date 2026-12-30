/**
 * Druckertagebuch (round 3): eight weeks of one printer on two small strips, print time and grams, with failed prints as
 * red ticks over their week and ticked maintenance as a dot on the base line. Inline SVG in the manner of the weather
 * charts: one field per quantity, one axis each, and a state without values. Nothing here moves.
 */
import { druckertagebuch, type Tagebuch, type Tagebuchwoche } from '../lib/druckertagebuch';
import { fmtDuration, fmtGrams, mehr } from '../lib/format';
import type { Device, PrintJob } from '../types';

const W = 320, H = 64, BASE = 50, TOP = 10, BAR = 26;

function Streifen({ t, wert, max, einheit, farbe, titel }: { t: Tagebuch; wert: (w: Tagebuchwoche) => number; max: number; einheit: (n: number) => string; farbe: string; titel: string }) {
  const step = W / t.wochen.length;
  return (
    <figure className="dtb__feld">
      <figcaption><b>{titel}</b><span>{max > 0 ? `höchste Woche ${einheit(max)}` : 'noch nichts'}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${titel} je Woche, letzte ${t.wochen.length} Wochen: ${t.wochen.map((w) => einheit(wert(w))).join(', ')}`}>
        <line x1="0" x2={W} y1={BASE + .5} y2={BASE + .5} stroke="currentColor" strokeOpacity=".28" />
        {t.wochen.map((w, i) => { const v = wert(w); const h = max > 0 && v > 0 ? Math.max(2, (v / max) * (BASE - TOP)) : 0; const x = i * step + (step - BAR) / 2; return (
          <g key={w.start}>
            {h ? <rect x={x} y={BASE - h} width={BAR} height={h} rx="3" style={{ fill: farbe }}><title>{`${einheit(v)} · ${mehr(w.drucke, 'Druck', 'Drucke')}${w.fehl ? ` · ${mehr(w.fehl, 'Fehldruck', 'Fehldrucke')}` : ''}`}</title></rect> : null}
            {Array.from({ length: Math.min(4, w.fehl) }, (_, k) => <line key={k} x1={x + 4 + k * 6} x2={x + 4 + k * 6} y1={BASE - h - 8} y2={BASE - h - 2} strokeWidth="2.4" strokeLinecap="round" style={{ stroke: 'var(--sym-fehlt, #ff6b6b)' }} />)}
            {w.wartung ? <circle cx={x + BAR / 2} cy={BASE + 8} r="3.2" style={{ fill: 'var(--sym-ok, #4ccf7a)' }}><title>{mehr(w.wartung, 'Wartung erledigt', 'Wartungen erledigt')}</title></circle> : null}
          </g>
        ); })}
      </svg>
    </figure>
  );
}

export function Druckertagebuch({ d, prints, now }: { d: Device; prints: PrintJob[]; now: number }) {
  const t = druckertagebuch(prints, d.maintenance, d.id, now);
  if (t.leer) return <p className="small muted dtb dtb--leer">In den letzten acht Wochen ist auf diesem Drucker nichts gebucht und keine Wartung abgehakt.</p>;
  return (
    <section className="dtb" aria-label="Die letzten acht Wochen">
      <div className="dtb__felder">
        <Streifen t={t} wert={(w) => w.minuten} max={t.maxMinuten} einheit={fmtDuration} farbe="var(--sym-druck, #9fd4ff)" titel="Druckzeit" />
        <Streifen t={t} wert={(w) => w.gramm} max={t.maxGramm} einheit={fmtGrams} farbe="var(--sym-material, #c59bff)" titel="Material" />
      </div>
      <span className="xs muted">Acht Wochen, links die älteste, rechts diese. {t.fehl ? 'Rote Striche: Fehldrucke. ' : ''}{t.wartung ? 'Grüner Punkt: Wartung abgehakt.' : ''}</span>
    </section>
  );
}
