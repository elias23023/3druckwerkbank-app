// How full the storage of this browser is, for the hint at the bolt (in the head, so in the first file) and for its place in the settings (Speicherstand.tsx).
import { useMemo } from 'react';
import { storeWriteFailed, useStore } from '../store';
import { useAuth, useSyncState } from '../lib/cloud';
import { fmtNum } from '../lib/format';
import { belegung, fotosJeProjekt, speicherSchritt, type Belegung, type Schritt } from '../lib/speicher';
import { isDemo, storageName } from '../lib/workspace';
import type { Project } from '../types';

/** 1 MB = 1024 × 1024 characters, as the browsers count their limit. */
export const mb = (chars: number) => chars > 0 && chars < 52_429 ? 'unter 0,1 MB' : `${fmtNum(chars / 1048576, chars % 1048576 ? 1 : 0)} MB`;
export const KOPIE = `${storageName}:defekt`; // what a crashed start put aside (src/ui/ErrorBoundary.tsx): useful for a while, then only in the way
export const schluessel = (): [string, number][] => { try { return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((k): k is string => k !== null).map((k) => [k, localStorage.getItem(k)?.length ?? 0]); } catch { return []; } };

/** `takt`: any value that changes when it is to be looked at again (the minute). */
export function useSpeicherlage(takt: unknown): { b: Belegung; voll: boolean; /** the sync runs: what is changed goes into the account, full or not */ konto: boolean; schritt: Schritt; fotos: ReturnType<typeof fotosJeProjekt<Project>>; kopie: number } {
  const projects = useStore((s) => s.projects); const auth = useAuth(), sync = useSyncState().status; const konto = !isDemo && !!auth.user && ['bereit', 'speichert', 'lädt'].includes(sync);
  const schritt = speicherSchritt({ demo: isDemo, angemeldet: !!auth.user, server: auth.configured });
  return useMemo(() => {
    const keys = schluessel(); const fotos = fotosJeProjekt(projects);
    return { b: belegung(keys, fotos.reduce((a, x) => a + x.bytes, 0)), voll: storeWriteFailed, konto, schritt, fotos, kopie: keys.find(([k]) => k === KOPIE)?.[1] ?? 0 };
  }, [projects, schritt, konto, takt]); // eslint-disable-line react-hooks/exhaustive-deps
}
/** Where the step leads from the hint: the account, or this place in the settings. */
export function geheZumSpeicher(schritt: Schritt) { useStore.getState().openSheet(schritt === 'anmelden' ? { kind: 'konto' } : { kind: 'einstellungen', focus: 'speicher' }); }
