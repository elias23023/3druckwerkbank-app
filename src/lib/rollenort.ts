/**
 * Where a spool is. Its storage place (`Spool.location`, "Regal B2") belongs to the owner and is never written by a slot: which
 * slot a spool sits in is read from the slots of the devices (`Device.slots`), or from what a connected printer reported
 * (`Spool.tray`, "AMS A1", kept by the Bambu sync). So a slot names one spool, an emptied slot names none, and the storage place
 * is back the moment the spool leaves the AMS. Pure, only types: scripts/rollenort-test.mjs loads this file as it is.
 */
import type { Device, Spool } from '../types';

type Ortsrolle = Pick<Spool, 'id' | 'location' | 'tray'>;
type Ortsgeraet = Pick<Device, 'id' | 'name' | 'slots'>;
export interface Fach { deviceId: string; index: number; /** what the app calls it: "AMS Slot 2" */ name: string }

export const fachName = (d: Pick<Device, 'name'>, index: number) => `${d.name || 'AMS'} Slot ${index}`;
/** The slot a spool sits in, as the workshop knows it. */
export function fachVon(spoolId: string, devices: readonly Ortsgeraet[]): Fach | undefined {
  for (const d of devices) { const sl = d.slots?.find((x) => x.spoolId === spoolId); if (sl) return { deviceId: d.id, index: sl.index, name: fachName(d, sl.index) }; }
  return undefined;
}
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
/**
 * Reads an old place: a text of the form "<AMS> Slot 2" was written by the slot and says nothing the slots do not say better, it
 * goes; a tray reported by the printer moves to `tray`. `ams`: the names of the devices with slots (one named "Kiste" wrote
 * "Kiste Slot 2"; a name with AMS in it is known without the list, also after the device was deleted). Everything else was typed
 * by a person and stays.
 */
export function ortLesen(location: string, tray: string | undefined, ams: readonly string[]): { location: string; tray?: string } {
  const t = location.trim(), slot = /^(.*\S) Slot \d{1,2}$/.exec(t);
  if (slot && (/\bAMS\b/i.test(slot[1]) || ams.includes(slot[1]))) return { location: '', ...(tray ? { tray } : {}) };
  if (VOM_DRUCKER.test(t)) return { location: '', tray: tray || t };
  return { location, ...(tray ? { tray } : {}) };
}
