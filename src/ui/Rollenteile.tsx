import { useId, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { wahlfolge, type Teilzeile } from '../lib/druckform';
import { TEILE_HOECHSTENS } from '../lib/druckteile';
import { fmtGrams } from '../lib/format';
import { farbwort } from '../lib/rollenform';
import { rollensuche } from '../lib/rollensuche';
import { FAST_LEER_G } from '../lib/tagwerk';
import { availableGrams, useStore } from '../store';
import type { PrintPart, Spool } from '../types';
import { Rollenfront } from './Filamentrolle';
import { IChevR, IPlus, ISpool, IX } from './Icons';
import { Zahlfeld } from './Zahlfeld';

/** From this many spools on the tiles have a search. */
const SUCHE_AB = 13;
/** So many stand there at first: two rows with the last tile. They rolled in a window of their own, and the wheel that was over it no longer moved the sheet. */
const ZUERST = 7;

/** Every spool as a tile in its colour, those in the AMS of the printer first. `ohneText`: the last tile, for a print without a spool. */
export function Rollenkacheln({ printerId, gewaehlt, ohne, ohneText, nicht, onWahl }: { printerId?: string; gewaehlt?: string; ohne?: boolean; ohneText?: string; /** spools that are no answer here */ nicht?: readonly string[]; onWahl: (id: string | undefined) => void }) {
  const { spools, devices } = useStore(useShallow((s) => ({ spools: s.spools, devices: s.devices })));
  const [q, setQ] = useState(''), [ganz, setGanz] = useState(false);
  const alle = useMemo(() => wahlfolge(spools, devices, printerId, gewaehlt).filter((x) => !nicht?.includes(x.sp.id)), [spools, devices, printerId, gewaehlt, nicht]);
  const treffer = q ? new Set(rollensuche(alle.map((x) => x.sp), q, { grenze: FAST_LEER_G, farbwort })) : null, liste = treffer ? alle.filter((x) => treffer.has(x.sp)) : alle;
  const kurz = !ganz && liste.length > ZUERST + 1, vorn = kurz ? liste.slice(0, ZUERST) : liste, da = liste.find((x) => x.sp.id === gewaehlt), sicht = da && !vorn.includes(da) ? [...vorn.slice(0, -1), da] : vorn;   // (the chosen one is never behind the line)
  return <div className="fachwahl druckrollen__wahl">
    {alle.length >= SUCHE_AB || q ? <input className="input" data-sofort type="search" placeholder="Suchen: Material, Farbe, Name …" aria-label="Rollen durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} /> : null}
    {q && !liste.length ? <p className="small muted">Keine Rolle passt zu „{q}“.</p> : null}
    <div className="fachwahl__kacheln" role="group" aria-label="Rolle wählen">
      {sicht.map(({ sp, fach }) => <button key={sp.id} type="button" className="fachkachel" aria-pressed={sp.id === gewaehlt} onClick={() => onWahl(sp.id)}>
        <Rollenfront spool={sp} /><b>{sp.label}</b><span>{sp.emptiedAt ? 'aufgebraucht' : `${fmtGrams(availableGrams(sp))} frei`}</span>{fach ? <span className="druckrollen__fach">{fach}</span> : null}
      </button>)}
      {ohneText && !q ? <button type="button" className="fachkachel fachkachel--neu" aria-pressed={!!ohne} onClick={() => onWahl(undefined)}><i aria-hidden="true"><IX width={16} height={16} /></i><b>{ohneText}</b></button> : null}
    </div>
    {kurz ? <button type="button" className="link small druckrollen__alle" onClick={() => setGanz(true)}>{q ? `alle ${liste.length} Treffer zeigen` : `alle ${liste.length} Rollen zeigen`}</button> : null}
  </div>;
}

/** The picture of a spool in a row: the spool itself, the colour it had when it was deleted, or an empty place. */
export function Rollenbild({ spool, colorHex, ohne }: { spool?: Spool; colorHex?: string; ohne?: boolean }) {
  return spool ? <Rollenfront spool={spool} /> : colorHex ? <i className="druckrolle__punkt" style={{ background: colorHex }} aria-hidden="true" /> : <i className="druckrolle__leer" aria-hidden="true">{ohne ? <IX width={15} height={15} /> : <ISpool width={18} height={18} />}</i>;
}
export const teilName = (x: Pick<PrintPart, 'spoolId' | 'material'>, spools: readonly Spool[]): string => spools.find((s) => s.id === x.spoolId)?.label ?? x.material ?? 'ohne Rolle';

/**
 * The spools of a print as rows with one gram field each: planning, booking and correcting use the same rows. The spool of a row
 * is changed by tapping it: the tiles open under it. `fest`: the first rows belong to the print as it ran, their spool stays
 * (while it runs, "Rolle gewechselt" is the way). `unter`: the quiet line of a row.
 */
export function Rollenteile({ teile, onTeile, printerId, spools, fest = 0, unter, neu, mehrText, warnt }: {
  teile: readonly Teilzeile[]; onTeile: (t: Teilzeile[]) => void; printerId?: string; spools: readonly Spool[]; fest?: number;
  unter?: (x: Teilzeile, sp: Spool | undefined, i: number) => string | undefined; /** the start of a row that is added */ neu?: () => Teilzeile | undefined; mehrText: string; warnt?: (sp: Spool) => boolean;
}) {
  const uid = useId();
  // (which row shows its tiles, and the spool it had then: another project that brings its own spool closes them)
  const [kacheln, setAuf] = useState<{ i: number; id?: string; ohne?: boolean } | null>(() => (teile.length === 1 && !teile[0].spoolId && !teile[0].ohne && spools.length ? { i: 0 } : null));
  const offen = kacheln && teile[kacheln.i] && teile[kacheln.i].spoolId === kacheln.id && !(kacheln.id === undefined && teile[kacheln.i].ohne && !kacheln.ohne) ? kacheln.i : null, setOffen = (i: number | null, x?: Teilzeile) => setAuf(i === null ? null : { i, id: x?.spoolId, ohne: x?.ohne });
  const setze = (i: number, x: Partial<Teilzeile>) => onTeile(teile.map((t, k) => (k === i ? { ...t, ...x } : t)));
  // after a choice the row goes on where something is missing: in its gram field, or back on the row
  const weiter = (i: number, leer: boolean) => requestAnimationFrame(() => document.getElementById(`${uid}-${leer ? 'g' : 'r'}${i}`)?.focus({ preventScroll: true }));
  const summe = teile.reduce((n, x) => n + Math.max(0, x.grams ?? 0), 0);
  return <div className="druckrollen">
    {teile.map((x, i) => {
      const sp = spools.find((s) => s.id === x.spoolId), name = sp?.label ?? (x.weg ? x.weg.material ?? 'Rolle' : x.ohne ? 'ohne Rolle' : 'Rolle wählen'), auf = offen === i, satz = x.weg && !sp ? 'Rolle gelöscht' : unter?.(x, sp, i);
      const bild = <><Rollenbild spool={sp} colorHex={x.weg?.colorHex} ohne={x.ohne} /><span className="druckrolle__text"><b>{name}</b>{satz ? <span className={sp && warnt?.(sp) ? 'druckrolle__warnt' : undefined}>{satz}</span> : null}</span></>;
      return <div key={i} className="druckrolle" data-offen={auf || undefined}>
        <div className="druckrolle__zeile">
          {i < fest ? <span className="druckrolle__rolle">{bild}</span> : <button id={`${uid}-r${i}`} type="button" className="druckrolle__rolle druckrolle__rolle--wahl" aria-expanded={auf} aria-label={`${name}${sp || x.ohne ? ': andere Rolle wählen' : ''}`} onClick={() => setOffen(auf ? null : i, x)}>{bild}<IChevR className="druckrolle__pfeil" width={15} height={15} aria-hidden /></button>}
          <span className="druckrolle__menge"><Zahlfeld id={`${uid}-g${i}`} min={0} inputMode="decimal" aria-label={sp || x.ohne ? `Gramm, ${name}` : 'Gramm'} value={x.grams} onChange={(n) => setze(i, { grams: n, ...(x.grund?.includes('gebraucht werden') ? { grund: undefined } : {}) })} /><span aria-hidden="true">g</span></span>
          {teile.length > 1 && i >= fest ? <button type="button" className="btn btn--icon btn--ghost druckrolle__weg" title="Zeile entfernen" aria-label={`${name} entfernen`} onClick={() => { onTeile(teile.filter((_, k) => k !== i)); setOffen(null); }}><IX width={14} height={14} /></button> : null}
        </div>
        {x.grund ? <p className="druckrolle__grund">{x.grund}</p> : null}
        {auf ? <Rollenkacheln printerId={printerId} gewaehlt={x.spoolId} ohne={x.ohne && !x.weg} ohneText="ohne Rolle" nicht={teile.filter((_, k) => k !== i).map((t) => t.spoolId).filter((t): t is string => !!t)}
          onWahl={(id) => { setze(i, { spoolId: id, ohne: id ? undefined : true, weg: undefined, grund: undefined }); setOffen(null); weiter(i, x.grams === undefined); }} /> : null}
      </div>;
    })}
    <div className="row druckrollen__fuss">
      {teile.length < TEILE_HOECHSTENS ? <button type="button" className="btn btn--sm btn--ghost tippziel" onClick={() => { const n = neu?.(); onTeile([...teile, n ?? {}]); setOffen(n?.spoolId ? null : teile.length); }}><IPlus width={13} height={13} aria-hidden /> {mehrText}</button> : null}
      {teile.length > 1 ? <span className="druckrollen__summe">zusammen <b>{fmtGrams(summe)}</b></span> : null}
    </div>
  </div>;
}
