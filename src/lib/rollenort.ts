/**
 * Where a spool is. Its storage place (`Spool.location`, "Regal B2") belongs to the owner and is never written by a slot: which
 * slot a spool sits in is read from the slots of the devices (`Device.slots`), or from what a connected printer reported
 * (`Spool.tray`, "AMS A1", kept by the Bambu sync). So a slot names one spool, an emptied slot names none, and the storage place
 * is back the moment the spool leaves the AMS. Pure, only types: scripts/rollenort-test.mjs loads this file as it is.
 */
import type { Device, Spool } from '../types';

type Ortsrolle = Pick<Spool, 'id' | 'location' | 'tray'>;
type Ortsgeraet = Pick<Device, 'id' | 'name' | 'slots'> & Partial<Pick<Device, 'parentId'>>;
export interface Fach { deviceId: string; index: number; /** what the app calls it: "AMS Slot 2" */ name: string }

/** The name of an AMS. `alle`: the devices of the workshop; two of the same name are told apart by their printer ("AMS (X1C)"), without one by their number. */
export function amsWort(d: Pick<Device, 'name'> & Partial<Ortsgeraet>, alle: readonly Ortsgeraet[] = []): string {
  const name = d.name || 'AMS', gleiche = alle.filter((x) => x.slots?.length && (x.name || 'AMS') === name); if (gleiche.length < 2) return name;
  const am = d.parentId && gleiche.filter((x) => x.parentId === d.parentId).length === 1 ? alle.find((x) => x.id === d.parentId)?.name : undefined;
  return `${name} (${am || gleiche.findIndex((x) => x.id === d.id) + 1})`;
}
/** "AMS Slot 2" */
export const fachName = (d: Pick<Device, 'name'> & Partial<Ortsgeraet>, index: number, alle: readonly Ortsgeraet[] = []): string => `${amsWort(d, alle)} Slot ${index}`;
/** The slot a spool sits in, as the workshop knows it. */
export function fachVon(spoolId: string, devices: readonly Ortsgeraet[]): Fach | undefined {
  for (const d of devices) { const sl = d.slots?.find((x) => x.spoolId === spoolId); if (sl) return { deviceId: d.id, index: sl.index, name: fachName(d, sl.index, devices) }; }
  return undefined;
}
/** A place typed by hand that names a slot of the workshop ("ams slot 2"): the spool goes into it, the text is no storage place. */
export function fachAusText(text: string, devices: readonly Ortsgeraet[]): Fach | undefined {
  const t = text.trim().toLowerCase(); if (!t) return undefined;
  for (const d of devices) for (const sl of d.slots ?? []) { const name = fachName(d, sl.index, devices); if (name.toLowerCase() === t || fachName(d, sl.index).toLowerCase() === t) return { deviceId: d.id, index: sl.index, name }; }
  return undefined;
}
/** The place as a sentence begins with it: "Steckt im Drucker", "Hängt am Rollenhalter außen", "Liegt in AMS Slot 2". */
export const ortsverb = (ort: string): string => (/^im /.test(ort) ? 'Steckt' : /^Rollenhalter/.test(ort) ? 'Hängt am' : 'Liegt in');
/** What to show as the place of a spool: the tray the printer reported, the slot, else the storage place. */
export const rollenort = (s: Ortsrolle, devices: readonly Ortsgeraet[]): string => s.tray || fachVon(s.id, devices)?.name || s.location;
/** The storage place, only while the spool is away from it ("sonst Regal B2"). */
export const heimatort = (s: Ortsrolle, devices: readonly Ortsgeraet[]): string => (rollenort(s, devices) === s.location ? '' : s.location);

/** The spools with their real place in `location`, for everything that reads a place (search, shelf, answers). Never store them. A
 *  spool that is at home stays the same object, and so does the list when every one is. */
export function mitOrt<T extends Ortsrolle>(spools: readonly T[], devices: readonly Ortsgeraet[]): T[] {
  let anders = false;
  const out = spools.map((s) => { const ort = rollenort(s, devices); if (ort === s.location) return s; anders = true; return { ...s, location: ort }; });
  return anders ? out : (spools as T[]);
}

// ---- places the app wrote into `location` itself until 31.12.2026 ----
const VOM_DRUCKER = /^(?:AMS [A-Z]\d{1,2}|AMS HT [A-Z]|Rollenhalter außen)(?: · .+)?$|^im Drucker$/;
export interface Altorte { /** the slots there are, by the text they wrote ("AMS Slot 2") */ slots: ReadonlySet<string>; /** a printer of the workshop is connected to the Bambu cloud, or the spool is known by its mark */ bambu: boolean }
export const slottexte = (devices: readonly Pick<Device, 'name' | 'slots'>[]): Set<string> => new Set(devices.flatMap((d) => (d.slots ?? []).map((sl) => fachName(d, sl.index))));
/**
 * Reads an old place. This runs on EVERY load, so it only touches what the app must have written: the text of a slot that exists
 * says nothing the slots do not say better, it goes; a tray in the words of the Bambu sync moves to `tray` where such a printer or
 * spool is. Everything else was typed by a person and stays, also when it looks like a slot ("Schublade unter dem AMS Slot 3");
 * the form puts a spool into its slot when somebody types the name of one (`fachAusText`), so nothing typed is lost here.
 */
export function ortLesen(location: string, tray: string | undefined, alt: Altorte): { location: string; tray?: string } {
  const t = location.trim();
  if (alt.slots.has(t)) return { location: '', ...(tray ? { tray } : {}) };
  if (alt.bambu && VOM_DRUCKER.test(t)) return { location: '', tray: tray || t };
  return { location, ...(tray ? { tray } : {}) };
}
