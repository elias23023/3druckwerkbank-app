/**
 * The storage of this browser (Einstellungen, "Daten & Konto"): how full it is, what takes the room, and when it gets tight the ONE
 * step that helps (src/lib/speicher.ts decides it). `useSpeicherlage` is the same reckoning for the hint at the bolt.
 */
import { useMemo, useState } from 'react';
import { flushStore, storeWriteFailed, useStore } from '../store';
import { useAuth } from '../lib/cloud';
import { fmtNum, mehr } from '../lib/format';
import { istSafariTab } from '../lib/pwa';
import { FAST_VOLL, belegung, fotosJeProjekt, speicherHinweis, speicherSchritt, SCHRITT_WORT, GRENZE, type Belegung, type Schritt } from '../lib/speicher';
import { isDemo, storageName } from '../lib/workspace';
import type { Project } from '../types';
import { navigate } from '../router';
import { weich } from './gehen';
import { IChevR, IDownload, ITrash, IUser } from './Icons';

/** 1 MB = 1024 × 1024 characters, as the browsers count their limit. */
export const mb = (chars: number) => chars > 0 && chars < 52_429 ? 'unter 0,1 MB' : `${fmtNum(chars / 1048576, chars % 1048576 ? 1 : 0)} MB`;
const KOPIE = `${storageName}:defekt`; // what a crashed start put aside (src/ui/ErrorBoundary.tsx): useful for a while, then only in the way
const schluessel = (): [string, number][] => { try { return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((k): k is string => k !== null).map((k) => [k, localStorage.getItem(k)?.length ?? 0]); } catch { return []; } };

/** `takt`: any value that changes when it is to be looked at again (the minute). */
export function useSpeicherlage(takt: unknown): { b: Belegung; voll: boolean; schritt: Schritt; fotos: ReturnType<typeof fotosJeProjekt<Project>>; kopie: number } {
  const projects = useStore((s) => s.projects); const auth = useAuth();
  const schritt = speicherSchritt({ demo: isDemo, angemeldet: !!auth.user, server: auth.configured });
  return useMemo(() => {
    const keys = schluessel(); const fotos = fotosJeProjekt(projects);
    return { b: belegung(keys, fotos.reduce((a, x) => a + x.bytes, 0)), voll: storeWriteFailed, schritt, fotos, kopie: keys.find(([k]) => k === KOPIE)?.[1] ?? 0 };
  }, [projects, schritt, takt]); // eslint-disable-line react-hooks/exhaustive-deps
}
/** Where the step leads from the hint: the account, or this place in the settings. */
export function geheZumSpeicher(schritt: Schritt) { useStore.getState().openSheet(schritt === 'anmelden' ? { kind: 'konto' } : { kind: 'einstellungen', focus: 'speicher' }); }

export function Speicherstand({ takt, sichern, zeig }: { takt: unknown; /** the export of the settings */ sichern: () => void; /** rolled into view when it opens (the way from a hint) */ zeig?: (el: HTMLElement | null) => void }) {
  const [weg, setWeg] = useState(0);
  const { b, voll, schritt, fotos, kopie } = useSpeicherlage(`${String(takt)}|${weg}`);
  const papierkorb = useStore((s) => s.projects.some((p) => p.deletedAt)); const openSheet = useStore((s) => s.openSheet); const closeSheet = useStore((s) => s.closeSheet);
  const auth = useAuth(); const siebenTage = !isDemo && !auth.user && !auth.last && istSafariTab();   // (an account that is known here has the entries on the server)
  const satz = speicherHinweis(b, voll, schritt, mb); const eng = voll || b.anteil >= FAST_VOLL;
  const kopieWeg = () => { try { localStorage.removeItem(KOPIE); } catch { /* no storage */ } flushStore(true); setWeg(weg + 1); };
  return (
    <div className="speicher" ref={zeig} data-eng={eng || undefined}>
      <div className="row small" style={{ gap: 8 }}><b className="grow">Speicher dieses Browsers</b><span className="muted">{mb(b.total)} von rund {mb(GRENZE)}</span></div>
      <span className="progress speicher__balken" role="img" aria-label={`${Math.round(b.anteil * 100)} % belegt`}><i style={{ width: `${Math.max(1, b.anteil * 100)}%` }} /></span>
      {satz ? <div className="import-frage" role="status">
        <b className="small">{satz.title}</b><span className="small">{satz.warum}</span>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{schritt === 'anmelden'
          ? <button type="button" className="btn btn--sm btn--primary" onClick={() => openSheet({ kind: 'konto' })}><IUser width={13} height={13} /> {SCHRITT_WORT.anmelden}</button>
          : <button type="button" className="btn btn--sm btn--primary" onClick={sichern}><IDownload width={13} height={13} /> Sicherung herunterladen</button>}</div>
        {schritt === 'sichern' ? <span className="xs muted">Danach schaffst du Platz: {[fotos.length ? 'Fotos entfernen' : '', papierkorb ? 'den Papierkorb leeren' : ''].filter(Boolean).join(' oder ') || 'alte Projekte löschen und den Papierkorb leeren'}.</span> : null}
      </div> : null}
      {eng && fotos.length ? <div className="col" style={{ gap: 2 }}>
        <span className="xs muted">Fotos im Browser: {mb(b.fotos)}. Am meisten in:</span>
        {fotos.slice(0, 4).map(({ p, zahl, bytes }) => <button key={p.id} type="button" className="item item--click speicher__zeile small" onClick={() => { closeSheet(); navigate({ world: p.archivedAt ? 'archiv' : 'projekte', projectId: p.id }); openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'dateien' }); }}>
          <span className="grow ellipsis">{p.name}</span><span className="xs muted">{mehr(zahl, 'Foto', 'Fotos')} · {mb(bytes)}</span><IChevR width={13} height={13} aria-hidden /></button>)}
      </div> : null}
      {kopie > 2 ? <div {...weich('speicher-kopie')} className="row small"><span className="grow">Kopie nach einem Fehler beim Start <span className="muted">· {mb(kopie)}</span></span><button type="button" className="btn btn--sm btn--ghost" onClick={kopieWeg}><ITrash width={12} height={12} aria-hidden /> Entfernen</button></div> : null}
      <span className="xs muted">{isDemo ? 'Die Beispiel-Werkstatt liegt nur in diesem Browser.' : 'Die Daten liegen in diesem Browser. Bist du angemeldet, zusätzlich in deinem Konto.'}</span>
      {siebenTage ? <span className="xs">Safari löscht, was diese Seite hier speichert, wenn du sie sieben Tage lang nicht benutzt: Lade regelmäßig eine Sicherung herunter{auth.configured ? ' oder melde dich an' : ''}.</span> : null}
    </div>
  );
}
