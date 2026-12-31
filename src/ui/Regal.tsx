import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { fmtDuration, fmtGrams } from '../lib/format';
import { bretter, brettzahl, regalstufe, type Regalgruppe } from '../lib/regal';
import { rollenzustand, type Rollenzustand } from '../lib/rollensuche';
import { FAST_LEER_G } from '../lib/tagwerk';
import { availableGrams } from '../store';
import type { Spool } from '../types';
import { ansage, Filamentrolle, Karteninhalt, Rollenfront, type Trocknung } from './Filamentrolle';
import { IStar } from './Icons';

/** What a spool says under its name: what it needs first, else where it is. */
function lage(s: Spool, z: Rollenzustand, t?: Trocknung): { text: string; warm?: boolean } {
  if (t) return { warm: true, text: t.restMin > 0 ? `trocknet, noch ${t.restMin >= 120 ? `${Math.round(t.restMin / 60)} h` : fmtDuration(t.restMin)}` : 'fertig getrocknet' };
  if (z === 'wenig') return { warm: true, text: 'fast leer' };
  if (s.reservedGrams > 0) return { text: `${fmtGrams(s.reservedGrams)} reserviert` };
  return { text: s.location };
}

/** The card of one spool: over which place of the shelf it stands, in percent of the shelf (its panel is zoomed: no pixels). */
interface Zeige { id: string; x: number; hoch: number }
function Regalrolle({ s, zeile, flaeche, trocknet, onOpen, zeige, karte }: { s: Spool; /** another spool of this board says where it is: a spool without a place keeps the line empty, so the names stand on one line */ zeile: boolean; /** only its front face, no words */ flaeche: boolean; /** its card is up; not given: this shelf has none */ karte?: boolean; trocknet?: Trocknung; onOpen: (id: string) => void; zeige: (z: Zeige | null, id: string) => void }) {
  const z = rollenzustand(s, FAST_LEER_G), l = lage(s, z, trocknet);
  const hin = (el: HTMLElement) => {
    const r = (el.querySelector(':scope > svg') ?? el).getBoundingClientRect(), f = el.closest('.regal')?.getBoundingClientRect(); if (!f?.width || !f.height) return;
    zeige({ id: s.id, x: Math.round(((r.left + r.width / 2 - f.left) / f.width) * 1000) / 10, hoch: Math.round(((f.bottom - r.top) / f.height) * 1000) / 10 }, s.id);
  };
  return <button type="button" className={`regal__rolle regal__rolle--${z}${trocknet ? ' regal__rolle--trocknet' : ''}`} style={{ '--rg-farbe': /^#[0-9a-f]{6}$/i.test(s.colorHex) ? s.colorHex : '#80868d' } as CSSProperties} aria-label={ansage(s, trocknet)}
    onClick={(e) => { if (karte === false && (e.nativeEvent as PointerEvent).pointerType === 'touch') hin(e.currentTarget); else onOpen(s.id); }}   /* (a finger has no pointer that rests: the first tap shows the card, the second opens the spool) */
    onPointerEnter={(e) => { if (e.pointerType === 'mouse') hin(e.currentTarget); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') zeige(null, s.id); }} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) hin(e.currentTarget); }} onBlur={() => zeige(null, s.id)}>
    {flaeche ? <Rollenfront spool={s} /> : <>
      <span className="regal__text"><b>{s.label}</b><span className="regal__rest">{z === 'leer' ? 'leer' : fmtGrams(availableGrams(s))}</span>{l.text ? <span className={`regal__lage${l.warm ? ' regal__lage--warm' : ''}`}>{l.text}</span> : zeile ? <span className="regal__lage" aria-hidden="true">{'\u00a0'}</span> : null}</span>
      <Filamentrolle spool={s} />
    </>}
  </button>;
}

const gramm = (g: Regalgruppe<Spool>, summe: ReadonlyMap<string, number>) => fmtGrams(summe.get(g.name) ?? 0);   // (what the spools above it say, added up)
/**
 * The spools on their boards, grouped by material; the plate on the edge of the board says how much of it is there. The desktop
 * chooses the size by the number of spools and never rolls; the phone (`je`: how many fit on a board) goes on downwards. Where the
 * names are short or missing, the card of the spool stands right above it (mouse and keyboard at once, a finger with the first tap).
 */
export function Regal({ gruppen, trocknet, bevorzugt, onOpen, je }: { gruppen: { name: string; rollen: Spool[] }[]; trocknet?: ReadonlyMap<string, Trocknung>; /** materials with a star on their plate */ bevorzugt?: readonly string[]; onOpen: (id: string) => void; je?: number }) {
  const [karte, setKarte] = useState<Zeige | null>(null);
  const n = gruppen.reduce((a, g) => a + g.rollen.length, 0), stufe = je ? 'hand' : regalstufe(n);
  const reihen = useMemo(() => (je ? bretter(gruppen, Math.ceil(n / je), je) : bretter(gruppen, brettzahl(n))), [gruppen, n, je]);
  const summe = useMemo(() => new Map(gruppen.map((g) => [g.name, g.rollen.reduce((a, s) => a + availableGrams(s), 0)])), [gruppen]);
  const zeige = (z: Zeige | null, id: string) => setKarte((alt) => (z ?? (alt?.id === id ? null : alt)));
  const mitKarte = stufe === 'mittel' || stufe === 'klein', da = !!karte;
  useEffect(() => {   // (put up by a finger, it goes with a tap elsewhere)
    if (!da) return; const weg = (e: PointerEvent) => { if (!(e.target as Element).closest?.('.regal__rolle')) setKarte(null); };
    document.addEventListener('pointerdown', weg); return () => document.removeEventListener('pointerdown', weg);
  }, [da]);
  const spool = karte && mitKarte ? gruppen.flatMap((g) => g.rollen).find((x) => x.id === karte.id) : undefined;
  return <div className={`regal regal--${stufe}`} style={{ '--rg-je': je ?? Math.max(...reihen.map((b) => b.reduce((a, g) => a + g.rollen.length, 0)), 1) } as CSSProperties}>
    {reihen.map((b, i) => { const zeile = b.some((g) => g.rollen.some((s) => lage(s, rollenzustand(s, FAST_LEER_G), trocknet?.get(s.id)).text)); return <div key={i} className="regal__brett">
      {b.map((g) => <div key={g.name || 'alle'} className="regal__gruppe" role="group" aria-label={g.name || undefined} style={{ '--rg-n': g.rollen.length } as CSSProperties}>
        <div className="regal__rollen">{g.rollen.map((s) => <Regalrolle key={s.id} s={s} zeile={zeile} flaeche={stufe === 'klein'} trocknet={trocknet?.get(s.id)} onOpen={onOpen} zeige={zeige} karte={mitKarte ? karte?.id === s.id : undefined} />)}</div>
        {g.name ? <span className="regal__schild" title={`${g.name}: ${g.anzahl} ${g.anzahl === 1 ? 'Rolle' : 'Rollen'}, ${gramm(g, summe)} frei`}>{bevorzugt?.includes(g.name) ? <IStar width={10} height={10} fill="currentColor" aria-label="bevorzugt" /> : null}<b>{g.name}</b>{g.weiter ? null : <><i>{gramm(g, summe)}</i><i>frei</i></>}</span> : null}
      </div>)}
    </div>; })}
    {spool && karte ? <div className="regal__karte rollenkarte" style={{ '--rk-x': `${karte.x}%`, '--rk-hoch': `${karte.hoch}%` } as CSSProperties} aria-hidden="true"><Karteninhalt spool={spool} trocknet={trocknet?.get(spool.id)} /></div> : null}
  </div>;
}
