/**
 * What the device form knows by itself (src/forms/GeraetForm.tsx): the printers one taps instead of typing them, a name nobody
 * else has, and the AMS that comes with a printer. Only what is certain stands here: the model's name, how it is built and its
 * usual nozzle. Power, hours and the rest stay empty; the app then reckons with the power of the settings. Pure, only types.
 */
import type { Device } from '../types';

/** `offen`: an open frame, `gehaeuse`: closed on all sides, `doppel`: closed, with two nozzles. Only for the small drawing. */
export type Bauart = 'offen' | 'gehaeuse' | 'doppel';
export interface Modell { name: string; model: string; bauart: Bauart }
export const MODELLE: readonly Modell[] = [
  { name: 'A1 mini', model: 'Bambu Lab A1 mini', bauart: 'offen' }, { name: 'A1', model: 'Bambu Lab A1', bauart: 'offen' },
  { name: 'P1S', model: 'Bambu Lab P1S', bauart: 'gehaeuse' }, { name: 'P2S', model: 'Bambu Lab P2S', bauart: 'gehaeuse' },
  { name: 'X1C', model: 'Bambu Lab X1 Carbon', bauart: 'gehaeuse' }, { name: 'H2D', model: 'Bambu Lab H2D', bauart: 'doppel' },
];
/** "P1S", and "P1S 2" when there is one already. */
export function geraetename(wunsch: string, devices: readonly Pick<Device, 'id' | 'name'>[], selbst?: string): string {
  const da = new Set(devices.filter((d) => d.id !== selbst).map((d) => d.name.trim().toLowerCase()));
  if (!da.has(wunsch.toLowerCase())) return wunsch;
  for (let i = 2; ; i += 1) if (!da.has(`${wunsch} ${i}`.toLowerCase())) return `${wunsch} ${i}`;
}
/** The printer an AMS belongs to without being asked: the only one there is. */
export const einzigerDrucker = (devices: readonly Pick<Device, 'id' | 'kind'>[]): string | undefined => { const p = devices.filter((d) => d.kind === 'drucker'); return p.length === 1 ? p[0].id : undefined; };
/** A new AMS with four empty slots. */
export const neuesAms = (id: string, devices: readonly Pick<Device, 'id' | 'name' | 'kind'>[], parentId = einzigerDrucker(devices)): Device => ({
  id, name: geraetename('AMS', devices), model: '', kind: 'ams', status: 'bereit', location: '', hoursTotal: 0, maintenance: [], slots: [1, 2, 3, 4].map((index) => ({ index })), ...(parentId ? { parentId } : {}),
});
