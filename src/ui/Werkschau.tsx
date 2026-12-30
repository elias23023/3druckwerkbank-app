import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { ArchiveReport, Project } from '../types';
import { fmtDate, mehr } from '../lib/format';
import { foto, jahre, jahreslinie, klemme, lehren, plaetze } from '../lib/werkschau';
import { islandSrc } from '../scene/Island';
import { navigate } from '../router';
import { IArrowR, IChevL, IChevR, ISparkle, IStar } from './Icons';

/** The finished thing itself: its photo, else its island. */
export function Werkbild({ p, breit }: { p: Project; breit?: boolean }) {
  const bild = foto(p);
  return <span className={`werk__bild${bild ? ' werk__bild--foto' : ''}`}><img src={bild ?? islandSrc(p.island.libraryId, breit ? 640 : 256)} alt="" loading="lazy" draggable={false} /></span>;
}

/** What a piece says: name, when, how it turned out, what was learned with it. Shared by the shelf and the phone. */
export function Werktext({ p, report, alle }: { p: Project; report?: ArchiveReport; /** room for every lesson, not only the first two */ alle?: boolean }) {
  const gelernt = lehren(p, report);
  return (
    <span className="werk__text">
      <b className="werk__name">{p.name}</b>
      <span className="werk__wann">{p.type.split(' / ')[0]} · {fmtDate(p.archivedAt)}</span>
      {report?.result ? <span className="werk__satz">{report.result}</span> : p.description ? <span className="werk__satz">{p.description}</span> : null}
      {gelernt.slice(0, alle ? 4 : 2).map((l) => <span key={l} className="werk__lehre"><ISparkle width={14} height={14} aria-label="Gelernt" /><span>{l}</span></span>)}
    </span>
  );
}

function Werk({ p, report, tab, wenige, onOpen, onFav }: { p: Project; report?: ArchiveReport; tab: boolean; wenige: boolean; onOpen: () => void; onFav: () => void }) {
  return (
    <div className="item item--click werk" role="button" tabIndex={tab ? 0 : -1} data-id={p.id} aria-label={`${p.name}, ${p.type.split(' / ')[0]}, abgeschlossen ${fmtDate(p.archivedAt)}${p.favorite ? ', Favorit' : ''}`} aria-keyshortcuts="F" onClick={onOpen}>
      <Werkbild p={p} breit />
      <Werktext p={p} report={report} alle={wenige} />
      <button className="btn btn--icon btn--ghost werk__stern" tabIndex={-1} aria-label={p.favorite ? 'Favorit entfernen' : 'Als Favorit merken'} aria-pressed={!!p.favorite} onClick={(e) => { e.stopPropagation(); onFav(); }}><IStar width={15} height={15} fill={p.favorite ? 'currentColor' : 'none'} /></button>
    </div>
  );
}

/** The next free place of a young shelf: the running project that is closest to standing here. */
function Bald({ p }: { p: Project }) {
  return (
    <button type="button" className="item item--click werk werk--bald" onClick={() => navigate({ world: 'projekte', projectId: p.id })}>
      <Werkbild p={p} breit />
      <span className="werk__text">
        <span className="werk__wann">Bald hier</span>
        <b className="werk__name">{p.name}</b>
        <span className="werk__satz">{p.stage}, {p.progress} %</span>
        <span className="werk__weit" aria-hidden="true"><i style={{ width: `${Math.max(3, Math.min(100, p.progress))}%` }} /></span>
        <span className="werk__weiter">Weiterbauen <IArrowR width={13} height={13} /></span>
      </span>
    </button>
  );
}

/**
 * The shelf of the Archiv: large pieces side by side, the line of the year under them (Runde 3d). The arrows, the months and
 * the years walk along it; nothing scrolls. The number of places follows the width and the size of the ARCHIVE, never the
 * number of hits, so nothing hops while a filter narrows.
 */
export function Werkschau({ reihe, gesamt, berichte, bald, leer, onOpen, onFav }: { /** what passes the filter, oldest first */ reihe: Project[]; /** pieces in the whole archive */ gesamt: number; berichte: ReadonlyMap<string, ArchiveReport>; bald?: Project; /** nothing passes the filter */ leer: ReactNode; onOpen: (id: string) => void; onFav: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null); const brett = useRef<HTMLDivElement>(null);
  const [breite, setBreite] = useState(1800);
  useLayoutEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setBreite(el.clientWidth)); ro.observe(el); setBreite(el.clientWidth); return () => ro.disconnect(); }, []);
  const platz = plaetze(breite, gesamt + (bald ? 1 : 0)), stuecke = bald ? Math.max(1, platz - 1) : platz;
  const [von, setVon] = useState<number>();   // undefined: at the newest end
  const [focus, setFocus] = useState<string | null>(null); const holen = useRef<string | null>(null);
  const schluessel = reihe.map((p) => p.id).join();
  const [war, setWar] = useState(schluessel); if (war !== schluessel) { setWar(schluessel); setVon(undefined); }   // (another filter, another piece: back to the newest end)
  const ab = klemme(von, reihe.length, stuecke), sicht = reihe.slice(ab, ab + stuecke), bis = ab + sicht.length;
  const jahrliste = useMemo(() => jahre(reihe), [reihe]);
  // the line shows the year of the newest piece on the shelf
  const jahr = new Date(sicht[sicht.length - 1]?.archivedAt ?? '').getFullYear();
  const linie = useMemo(() => (Number.isFinite(jahr) ? jahreslinie(reihe, jahr) : undefined), [reihe, jahr]);
  const imBlick = linie?.punkte.filter((p) => p.i >= ab && p.i < bis) ?? [];
  const mehrAls = reihe.length > stuecke;
  // the keyboard: the shelf is one stop, the arrows walk piece by piece and take the shelf along
  useEffect(() => { if (!holen.current) return; brett.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(holen.current)}"]`)?.focus(); holen.current = null; });
  const zu = (i: number) => { const p = reihe[Math.max(0, Math.min(reihe.length - 1, i))]; if (!p) return; const k = reihe.indexOf(p); if (k < ab) setVon(k); else if (k >= bis) setVon(k - stuecke + 1); setFocus(p.id); holen.current = p.id; };
  const tasten = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = e.target as HTMLElement; const id = el.dataset.id; if (!id) return; const i = reihe.findIndex((p) => p.id === id); if (i < 0) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(id); return; }
    if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); onFav(id); return; }
    const ziel = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'PageDown' ? i + stuecke : e.key === 'PageUp' ? i - stuecke : e.key === 'Home' ? 0 : e.key === 'End' ? reihe.length - 1 : -2;
    if (ziel === -2) return; e.preventDefault(); e.stopPropagation(); zu(ziel);
  };
  const tabId = sicht.some((p) => p.id === focus) ? focus : sicht[sicht.length - 1]?.id;
  return (
    <div className="werkschau" ref={box}>
      {reihe.length === 0 ? <div className="werkschau__nichts">{leer}</div> : (
        <div className="werkschau__brett" ref={brett} style={{ ['--plaetze' as string]: platz }} data-wenige={platz <= 3 || undefined} onKeyDown={tasten} role="group" aria-label="Werkschau: Pfeiltasten gehen am Regal entlang, Enter öffnet, F merkt als Favorit">
          {sicht.map((p) => <Werk key={p.id} p={p} report={berichte.get(p.id)} tab={p.id === tabId} wenige={platz <= 3} onOpen={() => { setFocus(p.id); onOpen(p.id); }} onFav={() => onFav(p.id)} />)}
          {bald && bis === reihe.length ? <Bald p={bald} /> : null}
        </div>
      )}
      <div className="jahrgang" data-leer={!linie || undefined}>
        {mehrAls ? <button type="button" className="btn btn--icon" aria-label="Frühere Stücke" disabled={ab === 0} onClick={() => setVon(klemme(ab - stuecke, reihe.length, stuecke))}><IChevL /></button> : null}
        {jahrliste.length > 1 ? <div className="seg jahrgang__jahre">{jahrliste.slice(-4).map((j) => <button key={j.jahr} type="button" aria-pressed={j.jahr === jahr} className={j.jahr === jahr ? 'on' : ''} title={`${j.jahr}: ${mehr(j.n, 'Projekt', 'Projekte')}`} onClick={() => setVon(klemme(j.letzt - stuecke + 1, reihe.length, stuecke))}>{j.jahr}</button>)}</div>
          : linie ? <b className="jahrgang__jahr">{jahr}</b> : null}
        {linie ? <div className="jahrgang__linie">
          <span className="jahrgang__weg" aria-hidden />
          {imBlick.length ? <span className="jahrgang__blick" aria-hidden style={{ left: `${imBlick[0].x}%`, width: `${imBlick[imBlick.length - 1].x - imBlick[0].x}%` }} /> : null}
          {linie.punkte.map((p) => <i key={p.id} aria-hidden className={`jahrgang__punkt${p.i >= ab && p.i < bis ? ' on' : ''}`} style={{ left: `${p.x}%` }} />)}
          {linie.monate.map((m, i) => <button key={i} type="button" disabled={!m.n} title={m.n ? `${m.lang}: ${mehr(m.n, 'Projekt', 'Projekte')}` : undefined} aria-label={`${m.lang}, ${mehr(m.n, 'Projekt', 'Projekte')}`} onClick={() => setVon(klemme(m.erst, reihe.length, stuecke))}>{m.kurz}</button>)}
        </div> : <span className="grow" />}
        {mehrAls ? <button type="button" className="btn btn--icon" aria-label="Spätere Stücke" disabled={bis >= reihe.length} onClick={() => setVon(klemme(ab + stuecke, reihe.length, stuecke))}><IChevR /></button> : null}
      </div>
    </div>
  );
}
