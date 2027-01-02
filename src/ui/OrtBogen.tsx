import { useEffect, useRef, useState } from 'react';
import { Sheet } from './Sheet';
import { Field } from './Glass';
import { ICloudSun } from './Icons';
import { useStore } from '../store';
import { fmtNum, mehr } from '../lib/format';
import { hasPlace } from '../lib/weather';
import { searchPlaces, standortSatz, type Place } from '../lib/wetterrechnen';

/**
 * The place for weather, daylight and the solar window: the place in use, the search by name or postcode, the own position.
 * One piece for both homes: the field in the settings (src/ui/About.tsx) and the small sheet „Ort“ below. A choice writes
 * through `setLocation` (which empties the stored weather) and says so in a toast; `onPick` runs after it (the sheet closes).
 * `focus`: bring the search into view and give it the cursor. Sizes: src/styles/runde/einstellungen.css, block „Ort“.
 */
export function OrtSuche({ focus, onPick, className }: { focus?: boolean; onPick?: () => void; className?: string }) {
  const loc = useStore((s) => s.settings.location); const chosen = hasPlace(loc);
  const setLocation = useStore((s) => s.setLocation); const toast = useStore((s) => s.toast);
  const box = useRef<HTMLDivElement>(null);
  // an answer that comes after the piece is gone (the position can take ten seconds) must not choose anything any more
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { if (!focus) return; const el = box.current; if (!el) return; const body = el.closest<HTMLElement>('.sheet__body'); if (body) { const r = el.getBoundingClientRect(), b = body.getBoundingClientRect(); body.scrollTop += r.top - b.top - (b.height - r.height) / 2; } /* only the sheet's body rolls, never the stage behind it */ el.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true }); }, [focus]);
  const [q, setQ] = useState(''); const [hits, setHits] = useState<Place[] | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const pick = (name: string, lat: number, lon: number, tz: string) => { setLocation({ name, lat, lon, tz }); setHits(null); setQ(''); setErr(''); toast(`Ort für das Wetter: ${name.split(',')[0]}`); onPick?.(); };
  const search = async () => {
    if (q.trim().length < 2) return;
    setBusy(true); setErr('');
    try { const r = await searchPlaces(q, AbortSignal.timeout(10_000)); if (!alive.current) return; setHits(r); if (r.length === 0) setErr('Kein Ort gefunden. Probiere einen anderen Namen oder die Postleitzahl.'); }
    catch { if (!alive.current) return; setHits(null); setErr('Die Ortssuche ist gerade nicht erreichbar. Prüfe die Verbindung und versuche es noch einmal.'); }
    finally { if (alive.current) setBusy(false); }
  };
  const here = () => {
    if (!navigator.geolocation) { setErr(standortSatz()); return; }
    setBusy(true); setErr('');
    navigator.geolocation.getCurrentPosition(
      (pos) => { if (!alive.current) return; setBusy(false); pick('Mein Standort', Math.round(pos.coords.latitude * 10000) / 10000, Math.round(pos.coords.longitude * 10000) / 10000, Intl.DateTimeFormat().resolvedOptions().timeZone); },
      // (only code 1 is a matter of permissions: at a desk the browser often knows no position, or gives up after the ten seconds below)
      (e) => { if (!alive.current) return; setBusy(false); setErr(standortSatz(e?.code ?? 2)); }, { timeout: 10_000, maximumAge: 600_000 });
  };
  return (
    <Field label="Ort für Wetter, Tageslicht und Solarfenster" className={`ort-feld${className ? ' ' + className : ''}`}>
      {chosen ? <div className="row small ort-feld__jetzt" style={{ gap: 8 }}><b className="grow ellipsis">{loc.name}</b><span className="xs muted" style={{ flex: 'none' }}>{fmtNum(loc.lat, 2)}° / {fmtNum(loc.lon, 2)}°</span></div> : <span className="small muted">Noch kein Ort gewählt. Such deinen Ort oder nimm deinen Standort.</span>}
      <div className="row ort-suche" ref={box} style={{ gap: 6 }}>
        <input className="input grow" value={q} maxLength={80} placeholder="Ort oder Postleitzahl" aria-label="Ort suchen" enterKeyHint="search" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void search(); }} />
        <button className="btn btn--sm" disabled={busy || q.trim().length < 2} onClick={() => void search()}>{busy ? 'Suche …' : 'Suchen'}</button>
        <button className="btn btn--sm btn--ghost" disabled={busy} onClick={here} title="Meinen Standort verwenden">Mein Standort</button>
      </div>
      {/* (always there, so that a screen reader hears it fill: the list of hits itself says nothing when it comes; empty while a search
          runs, else the same number of hits a second time would not be said) */}
      <span className="m-nur-sr" role="status">{!busy && hits && hits.length ? mehr(hits.length, 'Ort gefunden', 'Orte gefunden') : ''}</span>
      {hits && hits.length ? <div className="list">{hits.map((h, i) => <button key={`${h.lat}-${h.lon}-${i}`} className="item place-hit" onClick={() => pick([h.name, h.detail.split(', ')[0]].filter(Boolean).join(', '), h.lat, h.lon, h.tz)}><b className="small">{h.name}</b><span className="xs muted grow ellipsis">{h.detail}</span></button>)}</div> : null}
      {err ? <span className="pill pill--warn xs" role="status" style={{ alignSelf: 'flex-start', whiteSpace: 'normal' }}>{err}</span> : null}
      <span className="xs muted">Quelle: Open-Meteo. Der Ort gilt für diese Werkstatt. Bist du angemeldet, gilt er auf allen deinen Geräten.</span>
    </Field>
  );
}

/** The search takes the cursor at once only where a keyboard is at hand: on a touch screen the on-screen keyboard would
 *  cover „Mein Standort“ before anything was read. */
const cursorAtOnce = () => { try { return window.matchMedia('(hover: hover) and (pointer: fine)').matches; } catch { return false; } };

/** The place alone, as a small sheet of its own (sheet kind „ort“; `openPlace` in src/ui/Ort.tsx): what „Ort wählen“ in a view
 *  of the weather and the first steps open. It writes at once and closes after the choice; the toast names the place. */
export function OrtSheet() {
  const close = useStore((s) => s.closeSheet);
  return (
    <Sheet title="Ort" icon={<ICloudSun />} onClose={close} sofort>
      <OrtSuche className="ort-feld--bogen" focus={cursorAtOnce()} onPick={close} />
    </Sheet>
  );
}
