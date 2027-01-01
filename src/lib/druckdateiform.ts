/**
 * From a read file to the fields of "Druck planen": what druckwerte() (druckdatei.ts) answers, sorted to the places of the form,
 * so every guess stands beside the field it is about. It comes with the reader in one late file (import() in src/ui/Druckdatei.tsx
 * and src/forms/dateiAblegen.ts). Pure; scripts/druckdateiform-test.mjs.
 */
import type { Device, PrintJob, Spool } from '../types';
import { druckerFuer, druckwerte, type Druckdatei } from './druckdatei.ts';
import type { Druckstart, Teilzeile } from './druckform.ts';
import { fmtNum } from './format.ts';
export { liesDruckdatei } from './druckdatei.ts';

type Lager = { spools: readonly Spool[]; devices: readonly Device[]; prints?: readonly PrintJob[]; defaultPrinterId?: string };
export interface Formwerte {
  /** what the file says, each row with its guess (`Teilzeile.grund`); what it does not say is missing */ felder: Partial<Pick<Druckstart, 'name' | 'printerId' | 'teile' | 'minutes'>>;
  /** who made the file and for what */ zeile: string; /** beside the file itself */ datei: string[];
  /** beside the printer; `statt`: the printer of this workshop the file was made for, when another one was chosen */ drucker: string[]; statt?: { id: string; name: string };
  /** the chosen printer is the kind the file was made for */ passt: boolean;
  /** under the rows */ rollen?: string; /** beside the duration */ dauer?: string;
}
const gross = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** `fest`: the printer was chosen by the person: it stays, and where the file was made for another one that is said. */
export function formwerte(d: Druckdatei, w: Lager, o: { index: number; printerId?: string; fest?: boolean }): Formwerte {
  const fuer = druckerFuer(d, w.devices), gewaehlt = w.devices.find((x) => x.id === o.printerId && x.kind === 'drucker'), bleibt = !!o.fest && !!gewaehlt && fuer.length > 0 && !fuer.includes(gewaehlt);
  // (without the model the library reckons for the printer that is chosen: its AMS, its nozzle)
  const x = druckwerte(bleibt ? { ...d, printerModel: undefined } : d, w, { index: o.index, printerId: o.printerId }), p = d.plates.find((y) => y.index === o.index) ?? d.plates[0];
  const out: Formwerte = { felder: { ...x.felder }, zeile: dateizeile(d), datei: d.hinweis ? [d.hinweis] : [], drucker: bleibt ? [`Geschnitten für ${d.printerModel}, gewählt ist ${gewaehlt!.name}.`] : [], passt: !bleibt && fuer.length > 0 };
  if (bleibt) out.statt = { id: fuer[0].id, name: fuer[0].name };
  if (o.fest) delete out.felder.printerId;
  const gruende = new Set(x.rollen.map((r) => r.grund));
  for (const h of x.hinweise) {
    if (h === d.hinweis || gruende.has(h)) continue;
    if (h.startsWith('Geschnitten für')) out.drucker.push(h); else if (h.startsWith('Wie lange')) out.dauer = 'steht nicht in der Datei'; else if (h.startsWith('Wie viel Gramm')) out.rollen = h; else out.datei.push(h);
  }
  // the row names its spool already, so its sentence begins behind the name
  if (x.felder.teile) out.felder.teile = x.felder.teile.map((t, i): Teilzeile => {
    const r = x.rollen[i], name = w.spools.find((s) => s.id === r?.spoolId)?.label; if (!r || r.sicher) return t;
    return { ...t, grund: gross(name && r.grund.startsWith(`${name}: `) ? r.grund.slice(name.length + 2) : r.grund) };
  });
  // a slicer that only knows the length: the number that is there is said, the grams stay for the person
  const m = p?.parts.length === 1 && p.grams === undefined && p.parts[0].grams === undefined ? p.parts[0].meters : undefined;
  if (out.rollen && m) out.rollen = `Gramm stehen nicht in der Datei, nur die Länge: ${fmtNum(m, 1)} m.`;
  return out;
}

/** One line about the file: who made it, and for what. */
export const dateizeile = (d: Druckdatei): string => [d.slicer?.replace(/ \d[\w.+-]*$/, ''), d.printerModel, d.nozzle ? `Düse\u00a0${String(d.nozzle).replace('.', ',')}\u00a0mm` : ''].filter(Boolean).join(' · ');
