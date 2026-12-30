import { useMemo, useState, type CSSProperties } from 'react';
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

interface Zeige { id: string; rechts: boolean }
function Regalrolle({ s, flaeche, trocknet, onOpen, zeige }: { s: Spool; /** only its front face, no words */ flaeche: boolean; trocknet?: Trocknung; onOpen: (id: string) => void; zeige: (z: Zeige | null, id: string) => void }) {
  const z = rollenzustand(s, FAST_LEER_G), l = lage(s, z, trocknet);
  const hin = (el: HTMLElement) => { const r = el.getBoundingClientRect(), f = el.closest('.regal')?.getBoundingClientRect(); zeige({ id: s.id, rechts: !!f && r.left + r.width / 2 < f.left + f.width / 2 }, s.id); };
  return <button type="button" className={`regal__rolle regal__rolle--${z}${trocknet ? ' regal__rolle--trocknet' : ''}`} style={{ '--rg-farbe': /^#[0-9a-f]{6}$/i.test(s.colorHex) ? s.colorHex : '#80868d' } as CSSProperties} aria-label={ansage(s, trocknet)}
    onClick={() => onOpen(s.id)} onPointerEnter={(e) => { if (e.pointerType === 'mouse') hin(e.currentTarget); }} onPointerLeave={() => zeige(null, s.id)} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) hin(e.currentTarget); }} onBlur={() => zeige(null, s.id)}>
    {flaeche ? <Rollenfront spool={s} /> : <>
      <span className="regal__text"><b>{s.label}</b><span className="regal__rest">{z === 'leer' ? 'leer' : fmtGrams(availableGrams(s))}</span>{l.text ? <span className={`regal__lage${l.warm ? ' regal__lage--warm' : ''}`}>{l.text}</span> : null}</span>
      <Filamentrolle spool={s} />
    </>}
  </button>;
}

const gramm = (g: Regalgruppe<Spool>, summe: ReadonlyMap<string, number>) => fmtGrams(summe.get(g.name) ?? 0);
/**
 * The spools on their boards, grouped by material; the plate on the edge of the board says how much of it is there. The desktop
 * chooses the size by the number of spools and never rolls; the phone (`je`: how many fit on a board) goes on downwards. Where the
 * names are short or missing, the card of the spool shows beside the pointer.
 */
export function Regal({ gruppen, trocknet, bevorzugt, onOpen, je }: { gruppen: { name: string; rollen: Spool[] }[]; trocknet?: ReadonlyMap<string, Trocknung>; /** materials with a star on their plate */ bevorzugt?: readonly string[]; onOpen: (id: string) => void; je?: number }) {
  const [karte, setKarte] = useState<Zeige | null>(null);
  const n = gruppen.reduce((a, g) => a + g.rollen.length, 0), stufe = je ? 'hand' : regalstufe(n);
  const reihen = useMemo(() => (je ? bretter(gruppen, Math.ceil(n / je), je) : bretter(gruppen, brettzahl(n))), [gruppen, n, je]);
  const summe = useMemo(() => new Map(gruppen.map((g) => [g.name, g.rollen.reduce((a, s) => a + s.remainingGrams, 0)])), [gruppen]);
  const zeige = (z: Zeige | null, id: string) => setKarte((alt) => (z ?? (alt?.id === id ? null : alt)));
  const spool = karte && stufe !== 'gross' && stufe !== 'hand' ? gruppen.flatMap((g) => g.rollen).find((x) => x.id === karte.id) : undefined;
  return <div className={`regal regal--${stufe}`} style={{ '--rg-je': je ?? Math.max(...reihen.map((b) => b.reduce((a, g) => a + g.rollen.length, 0)), 1) } as CSSProperties}>
    {reihen.map((b, i) => <div key={i} className="regal__brett">
      {b.map((g) => <div key={g.name || 'alle'} className="regal__gruppe" role="group" aria-label={g.name || undefined} style={{ '--rg-n': g.rollen.length } as CSSProperties}>
        <div className="regal__rollen">{g.rollen.map((s) => <Regalrolle key={s.id} s={s} flaeche={stufe === 'klein'} trocknet={trocknet?.get(s.id)} onOpen={onOpen} zeige={zeige} />)}</div>
        {g.name ? <span className="regal__schild" title={`${g.name}: ${g.anzahl} ${g.anzahl === 1 ? 'Rolle' : 'Rollen'}, ${gramm(g, summe)}`}>{bevorzugt?.includes(g.name) ? <IStar width={10} height={10} fill="currentColor" aria-label="bevorzugt" /> : null}<b>{g.name}</b>{g.weiter ? null : <i>{gramm(g, summe)}</i>}</span> : null}
      </div>)}
    </div>)}
    {spool ? <div className={`regal__karte rollenkarte${karte?.rechts ? ' regal__karte--rechts' : ''}`} aria-hidden="true"><Karteninhalt spool={spool} trocknet={trocknet?.get(spool.id)} /></div> : null}
  </div>;
}
