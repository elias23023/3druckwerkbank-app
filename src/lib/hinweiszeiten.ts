import type { Settings } from '../types';

export type Ruhezeit = { aktiv: boolean; von: string; bis: string };
export const ruheStandard: Ruhezeit = { aktiv: false, von: '22:00', bis: '07:00' };
const zeit = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function gueltigeRuhezeit(wert: unknown): wert is Ruhezeit {
  if (!wert || typeof wert !== 'object') return false;
  const { aktiv, von, bis } = wert as Partial<Ruhezeit>;
  return typeof aktiv === 'boolean' && typeof von === 'string' && typeof bis === 'string' &&
    zeit.test(von) && zeit.test(bis) && von !== bis;
}

export function leseRuhezeit(wert: string | null): Ruhezeit {
  if (!wert || wert.length > 96) return ruheStandard;
  try {
    const ruhe: unknown = JSON.parse(wert);
    if (gueltigeRuhezeit(ruhe)) return { aktiv: ruhe.aktiv, von: ruhe.von, bis: ruhe.bis };
  } catch { /* A damaged setting must never silently suppress notices. */ }
  return ruheStandard;
}

// Compare the local clock, also on days with 23 or 25 hours. Start inclusive, end exclusive.
export function istLeise(ruhe: Ruhezeit, jetzt: Date) {
  if (!ruhe.aktiv || !gueltigeRuhezeit(ruhe) || !Number.isFinite(jetzt.getTime())) return false;
  const minute = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3));
  const t = jetzt.getHours() * 60 + jetzt.getMinutes();
  const von = minute(ruhe.von), bis = minute(ruhe.bis);
  return von < bis ? t >= von && t < bis : t >= von || t < bis;
}

/** The badge is optional. The inbox always remains complete and accessible. */
export function hinweisAnzeige(hinweise: readonly { level: 'bad' | 'warn' | 'info' }[],
  modus: Settings['notifications'], ruhe: Ruhezeit, jetzt: Date) {
  if (modus === 'aus') return { zahl: 0, info: 'Hinweiszahl ausgeschaltet' };
  if (istLeise(ruhe, jetzt)) return { zahl: 0, info: 'Leise Zeit bis ' + ruhe.bis + ' Uhr' };
  if (modus === 'wichtig') {
    const zahl = hinweise.reduce((n, h) => n + (h.level !== 'info' ? 1 : 0), 0);
    return { zahl, info: 'Die Zahl am Blitz zählt nur Warnungen und Konflikte' };
  }
  return { zahl: hinweise.length, info: '' };
}
