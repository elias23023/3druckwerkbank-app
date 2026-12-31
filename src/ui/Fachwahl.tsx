import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { fmtGrams } from '../lib/format';
import { farbwort } from '../lib/rollenform';
import { amsWort, fachName } from '../lib/rollenort';
import { rollensuche, waehlbar } from '../lib/rollensuche';
import { FAST_LEER_G } from '../lib/tagwerk';
import { availableGrams, useStore } from '../store';
import type { Device, Spool } from '../types';
import { Rollenfront } from './Filamentrolle';
import { IPlus, ISpool } from './Icons';
import { Sheet } from './Sheet';

/** From this many spools on the tiles have a search. */
const SUCHE_AB = 13;

/**
 * Which spool lies in a slot of an AMS: every spool as a tile in its colour, one tap puts it in (the store says so and offers
 * "Rückgängig"). `onFertig`: after a choice, and after emptying. Used in the sheet of one slot (`FachSheet`, sheet kind `fach`),
 * in the sheet of the AMS (`AmsFaecher`); a field of a world opens the sheet: `openSheet({ kind: 'fach', deviceId, index })`.
 */
export function Fachwahl({ deviceId, index, onFertig }: { deviceId: string; index: number; onFertig?: () => void }) {
  const { spools, devices } = useStore(useShallow((s) => ({ spools: s.spools, devices: s.devices }))); const { assignSlot, openSheet } = useStore.getState();
  const [q, setQ] = useState('');
  const drin = devices.find((d) => d.id === deviceId)?.slots?.find((x) => x.index === index)?.spoolId;
  const alle = useMemo(() => waehlbar(spools, drin).slice().sort((a, b) => a.material.localeCompare(b.material, 'de') || a.label.localeCompare(b.label, 'de')), [spools, drin]);
  const liste = q ? rollensuche(alle, q, { grenze: FAST_LEER_G, farbwort }) : alle;
  const anderswo = (id: string) => { for (const d of devices) for (const sl of d.slots ?? []) if (sl.spoolId === id && (d.id !== deviceId || sl.index !== index)) return d.id === deviceId ? `jetzt Slot ${sl.index}` : `jetzt ${fachName(d, sl.index, devices)}`; return ''; };
  const lege = (id?: string) => { assignSlot(deviceId, index, id); onFertig?.(); };
  return <div className="fachwahl">
    {alle.length >= SUCHE_AB || q ? <input className="input" data-sofort type="search" placeholder="Suchen: Material, Farbe, Name …" aria-label="Rollen durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} /> : null}
    {q && !liste.length ? <p className="small muted">Keine Rolle passt zu „{q}“.</p> : null}
    <div className="fachwahl__kacheln" role="group" aria-label={`Rolle für Slot ${index}`}>
      {liste.map((s) => { const da = anderswo(s.id); return <button key={s.id} type="button" className="fachkachel" aria-pressed={s.id === drin} onClick={() => (s.id === drin ? onFertig?.() : lege(s.id))}>
        <Rollenfront spool={s} /><b>{s.label}</b><span>{da || `${fmtGrams(availableGrams(s))} frei`}</span>
      </button>; })}
      {q ? null : <button type="button" className="fachkachel fachkachel--neu" onClick={() => openSheet({ kind: 'spule', fach: { deviceId, index } })}><i aria-hidden="true"><IPlus width={18} height={18} /></i><b>Neue Rolle</b></button>}
    </div>
    {drin ? <button type="button" className="btn btn--sm btn--ghost tippziel fachwahl__leeren" onClick={() => lege(undefined)}>Slot leeren</button> : null}
  </div>;
}

/** The slots of an AMS as places with real spools; the chosen place shows its tiles below. A fresh AMS starts at its first slot,
 *  and after each choice the next empty one is next: four taps fill it. */
export function AmsFaecher({ device: d }: { device: Device }) {
  const spools = useStore((s) => s.spools); const slots = d.slots ?? [];
  const [offen, setOffen] = useState<number | null>(() => (spools.length && slots.every((x) => !x.spoolId) ? slots[0]?.index ?? null : null));
  const weiter = (i: number) => { const jetzt = useStore.getState().devices.find((x) => x.id === d.id)?.slots ?? [], frei = (x: { index: number; spoolId?: string }) => !x.spoolId && x.index !== i; setOffen(jetzt.find((x) => x.index === i)?.spoolId ? (jetzt.find((x) => x.index > i && frei(x)) ?? jetzt.find(frei))?.index ?? null : null); };
  return <div className="amsfaecher">
    <div className="amsfaecher__reihe" role="group" aria-label={`Slots von ${d.name}`}>
      {slots.map((sl) => { const sp = spools.find((x) => x.id === sl.spoolId); return <button key={sl.index} type="button" className="amsfach" aria-pressed={offen === sl.index} aria-label={`Slot ${sl.index}: ${sp ? `${sp.label}, ${fmtGrams(availableGrams(sp))} frei` : 'leer'}. Rolle wählen`} onClick={() => setOffen(offen === sl.index ? null : sl.index)}>
        {sp ? <Rollenfront spool={sp} /> : <i className="amsfach__leer" aria-hidden="true"><IPlus width={16} height={16} /></i>}
        <b>{sp?.label ?? 'leer'}</b><span>{sp ? fmtGrams(availableGrams(sp)) : `Slot ${sl.index}`}</span>
      </button>; })}
    </div>
    {offen !== null ? <><b className="small">Welche Rolle liegt in Slot {offen}?</b><Fachwahl key={offen} deviceId={d.id} index={offen} onFertig={() => weiter(offen)} /></> : null}
  </div>;
}

export interface Fachziel { deviceId: string; index: number }
/** "Ins AMS legen", seen from the spool: the slots of every AMS in the workshop, each with what lies in it. `value` is where
 *  this spool sits; the same slot again takes it out. Nothing where there is no AMS. */
export function Fachreihe({ spool, value, onChange }: { spool: Pick<Spool, 'colorHex' | 'initialGrams' | 'remainingGrams' | 'reservedGrams'>; value?: Fachziel; onChange: (f?: Fachziel) => void }) {
  const { spools, devices } = useStore(useShallow((s) => ({ spools: s.spools, devices: s.devices }))); const ams = devices.filter((d) => d.slots?.length);
  if (!ams.length) return null;
  return <div className="fachreihen">{ams.map((d) => <div key={d.id} className="fachreihe" role="group" aria-label={amsWort(d, devices)}>
    <span className="fachreihe__name ellipsis" title={amsWort(d, devices)}>{amsWort(d, devices)}</span>
    {d.slots!.map((sl) => { const hier = value?.deviceId === d.id && value.index === sl.index, da = hier ? undefined : spools.find((x) => x.id === sl.spoolId); return <button key={sl.index} type="button" className="fachpunkt" aria-pressed={hier} title={da ? da.label : hier ? 'diese Rolle' : 'frei'} aria-label={`${fachName(d, sl.index, devices)}: ${hier ? 'diese Rolle, herausnehmen' : da ? `${da.label} ersetzen` : 'frei'}`} onClick={() => onChange(hier ? undefined : { deviceId: d.id, index: sl.index })}>
      {hier ? <Rollenfront spool={spool} /> : da ? <Rollenfront spool={da} /> : <i aria-hidden="true" />}<span>{sl.index}</span>
    </button>; })}
  </div>)}</div>;
}

/** The sheet of one slot (from the field of a world). */
export function FachSheet({ deviceId, index }: Fachziel) {
  const devices = useStore((s) => s.devices), d = devices.find((x) => x.id === deviceId); const { closeSheet } = useStore.getState(); if (!d) return null;
  return <Sheet title={fachName(d, index, devices)} icon={<ISpool />} onClose={closeSheet} sofort><Fachwahl deviceId={deviceId} index={index} onFertig={closeSheet} /></Sheet>;
}
