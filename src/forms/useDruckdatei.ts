// The print file in the form "Druck planen": reading it, filling the form from one of its plates, and never touching what a person
// typed. The reader (src/lib/druckdatei.ts) is a file of its own that is only fetched when a print file arrives.
import { useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { nimmtDateien } from '../lib/dateiablage';
import type { Druckdatei } from '../lib/druckdatei';
import type { Formwerte } from '../lib/druckdateiform';
import type { Druckstart } from '../lib/druckform';
import { klarname } from '../lib/format';
import { warumNicht } from '../lib/pwa';
import type { Device, PrintJob, Spool } from '../types';

type Leser = typeof import('../lib/druckdateiform');
type Feld = 'name' | 'printerId' | 'teile' | 'minutes';
const FELDER: Feld[] = ['name', 'printerId', 'teile', 'minutes'];
/** What belongs to one plate: another plate brings its own. */
const JE_PLATTE: Feld[] = ['name', 'teile', 'minutes'];
export const FELDWORT: Record<Feld, string> = { name: 'Name', printerId: 'Drucker', teile: 'Rollen', minutes: 'Dauer' };

/** `da`: read; `satz`: it cannot be read, and why. `abgelegt`: the id of the project it lies at (fetched from there, or put there by this form). */
export type Dateistand = { art: 'leer' } | { art: 'liest'; name: string } | { art: 'satz'; name: string; satz: string; file?: File; abgelegt?: string } | { art: 'da'; name: string; file: File; x: Druckdatei; index: number; abgelegt?: string };
type Lager = { spools: readonly Spool[]; devices: readonly Device[]; prints: readonly PrintJob[]; defaultPrinterId?: string };
/** (the reason of a proposal is no difference) */
const gleich = (a: unknown, b: unknown) => { const t = (v: unknown) => JSON.stringify(v, (k, x) => (k === 'grund' ? undefined : x)); return t(a) === t(b); };

export function useDruckdatei<F extends Druckstart>({ d, setD, selbst, lager, nimmt }: { d: F; setD: Dispatch<SetStateAction<F>>; /** the fields a person set */ selbst: MutableRefObject<Set<string>>; lager: Lager; /** this form takes files at all (not one that changes a waiting print) */ nimmt: boolean }) {
  const [stand, setStand] = useState<Dateistand>({ art: 'leer' }), [werte, setWerte] = useState<Formwerte>(), [bleibt, setBleibt] = useState<Feld[]>([]), [ladung, setLadung] = useState(0);
  const [geplant, setGeplant] = useState<ReadonlyMap<number, string>>(new Map());   // plate -> its print
  const geplantRef = useRef(geplant); geplantRef.current = geplant;
  const jetzt = useRef({ d, lager, stand }); jetzt.current = { d, lager, stand };
  const leser = useRef<Leser | undefined>(undefined), zug = useRef(0), vonDatei = useRef(new Set<Feld>()), zuletzt = useRef('');   // (which file it was: the same one let go again is no new one)
  /** set by hand while this plate was chosen, and what was set at the others */
  const hier = useRef(new Set<Feld>()), sonst = useRef(new Map<number, Partial<Druckstart>>());

  /** A field the last plate or file filled and this one does not: its number must not stay. */
  const ohneAlt = (k: Feld): Partial<Record<Feld, unknown>> => (vonDatei.current.delete(k) && k !== 'printerId' ? { [k]: k === 'teile' ? [{}] : k === 'name' ? '' : undefined } : {});
  const lege = (x: Druckdatei, index: number, o: { d?: Druckstart; printerId?: string } = {}) => {
    const war = o.d ?? jetzt.current.d, w = leser.current!.formwerte(x, jetzt.current.lager, { index, printerId: o.printerId ?? war.printerId, fest: selbst.current.has('printerId') }), neu: Partial<Record<Feld, unknown>> = {};
    for (const k of FELDER) {
      if (selbst.current.has(k)) continue;
      if (w.felder[k] !== undefined) { neu[k] = w.felder[k]; vonDatei.current.add(k); }
      else Object.assign(neu, ohneAlt(k));
    }
    setWerte(w); setBleibt(FELDER.filter((k) => selbst.current.has(k) && w.felder[k] !== undefined && !gleich(w.felder[k], war[k])));
    setD((v) => ({ ...v, ...neu }));
  };
  /** No file any more, or one that cannot be read: what the one before it filled goes with it, what a person typed stays. */
  const nichts = (s: Dateistand) => { zuletzt.current = ''; const neu = Object.assign({}, ...FELDER.filter((k) => !selbst.current.has(k)).map(ohneAlt)) as Partial<F>; hier.current.clear(); sonst.current.clear(); setGeplant(new Map()); setLadung(zug.current); setStand(s); setD((v) => ({ ...v, ...neu })); };
  const nimm = async (roh: string, hol: () => Promise<File>, abgelegt?: string) => {
    const n = ++zug.current, name = klarname(roh) || 'Druckdatei'; setStand({ art: 'liest', name }); setWerte(undefined); setBleibt([]);
    let file: File | undefined, x: Druckdatei | string;
    try { file = await hol(); } catch { const satz = `Die Datei ließ sich nicht laden. ${await warumNicht()}`; if (n === zug.current) nichts({ art: 'satz', name, satz }); return; }
    try { leser.current ??= await import('../lib/druckdateiform'); x = await leser.current.liesDruckdatei(file, name); } catch { x = `Die Datei lässt sich gerade nicht lesen. ${await warumNicht()}`; }
    if (n !== zug.current) return;   // (another file came in the meantime, or the form is gone)
    if (typeof x === 'string') { nichts({ art: 'satz', name, satz: x, file, abgelegt }); return; }
    // (the same file once more: its plates that are planned stay so, and it goes on with the next one)
    const wer = `${name}|${file.size}|${abgelegt ? '' : file.lastModified}`, schon = wer === zuletzt.current ? geplantRef.current : new Map<number, string>(); zuletzt.current = wer;
    hier.current.clear(); sonst.current.clear(); setGeplant(schon); setLadung(n);
    const index = (x.plates.find((p) => !schon.has(p.index)) ?? x.plates[0])?.index ?? 1; setStand({ art: 'da', name, file, x, index, abgelegt }); lege(x, index);
  };
  const oeffne = (f: File) => void nimm(f.name, () => Promise.resolve(f));
  /** A file that lies at the project `projektId`: fetched from the server, with the session of the person. */
  const holeAblage = (f: { name: string; url?: string }, projektId: string) => void nimm(f.name, async () => { const r = await fetch(f.url ?? '', { credentials: 'same-origin' }); if (!r.ok) throw new Error(String(r.status)); return new File([await r.blob()], f.name); }, projektId);

  /** To another plate: what was typed for this one waits with it. */
  const zuPlatte = (x: Druckdatei, von: number, index: number, vergiss = false) => {
    const merk: Partial<Record<Feld, unknown>> = {}, war = jetzt.current.d;
    for (const k of JE_PLATTE) if (selbst.current.has(k) && (vergiss || hier.current.has(k))) { merk[k] = war[k]; selbst.current.delete(k); vonDatei.current.add(k); }
    hier.current.clear(); if (vergiss) sonst.current.delete(von); else sonst.current.set(von, merk as Partial<Druckstart>);
    const da = sonst.current.get(index) ?? {}; for (const k of JE_PLATTE) if (k in da) { selbst.current.add(k); hier.current.add(k); }
    setStand((s) => (s.art === 'da' ? { ...s, index } : s)); setD((v) => ({ ...v, ...da })); lege(x, index, { d: { ...war, ...da } });
  };
  const waehle = (index: number) => { const s = jetzt.current.stand; if (s.art === 'da' && s.index !== index) zuPlatte(s.x, s.index, index); };
  /** The print of this plate is saved. Another plate waits: the form goes on with it (true). `da`: the plates whose print still exists,
   *  one that was taken back with "Rückgängig" waits again. */
  const gespeichert = (printId: string | undefined, da: ReadonlySet<number>): boolean => {
    const s = jetzt.current.stand; if (s.art !== 'da' || s.x.plates.length < 2) return false;
    const neu = new Map([...geplant].filter(([i]) => da.has(i))).set(s.index, printId ?? ''), l = s.x.plates.filter((p) => !neu.has(p.index)), next = l.find((p) => p.index > s.index) ?? l[0]; if (!next) return false;
    setGeplant(neu); zuPlatte(s.x, s.index, next.index, true); return true;
  };

  // The plate before it was entered, a hint was undone, another device booked: what is free on the spools changed, so the proposals
  // (and the grams they speak of) are made anew. Never over rows a person chose.
  useEffect(() => { const s = jetzt.current.stand; if (s.art === 'da' && vonDatei.current.has('teile') && !selbst.current.has('teile')) lege(s.x, s.index); }, [lager.spools]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const los = nimmt ? nimmtDateien(oeffne) : undefined; return () => los?.(); }, [nimmt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { zug.current += 1; }, []);   // (the form is gone: a file still being read fills nothing)
  return {
    stand, werte, bleibt, geplant, /** a new file or plate: the rows begin anew */ reihe: `${ladung}:${stand.art === 'da' ? stand.index : ''}`, oeffne, holeAblage, waehle, gespeichert,
    /** the file was put to this project */ abgelegt: (projektId: string) => setStand((s) => (s.art === 'da' || s.art === 'satz' ? { ...s, abgelegt: projektId } : s)),
    /** a field was set by hand */ hand: (k: string) => { if (JE_PLATTE.includes(k as Feld)) hier.current.add(k as Feld); setBleibt((l) => (l.includes(k as Feld) ? l.filter((x) => x !== k) : l)); },
    /** it came from the file: another project brings no proposal over it */ ausDatei: (k: string) => vonDatei.current.has(k as Feld),
    /** another printer was chosen */ drucker: (id: string) => { const s = jetzt.current.stand; if (s.art === 'da') lege(s.x, s.index, { printerId: id }); },
    uebernimm: () => { const s = jetzt.current.stand; if (s.art !== 'da') return; for (const k of bleibt) { selbst.current.delete(k); hier.current.delete(k); } lege(s.x, s.index); },
  };
}
