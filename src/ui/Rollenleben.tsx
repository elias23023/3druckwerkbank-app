import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { fmtDate, fmtGrams, resultLabel } from '../lib/format';
import { naechste, schritt, zeichnung, type Lebenslinie, type Station } from '../lib/rollenleben';
import { IChevR } from './Icons';

/**
 * The life line of a spool (Runde 3, wave C): from the day it was opened to today, every print a step down, dryings as a
 * thread between. The reckoning is src/lib/rollenleben.ts, sizes src/styles/runde/material.css. Whoever moves along the line
 * (pointer, finger, arrow keys) chooses a station, a click or Enter opens its print; the sheet's drawn spool shows the filament that was on it then, and the
 * row below says what happened. Nothing moves by itself.
 */
const HOEHE = 50;
/** What came after the chosen day stands back. */
const blass = (x: number) => `linear-gradient(90deg, #000 ${x}%, rgba(0, 0, 0, .3) ${x}%)`;
const iso = (t: number) => (t > 0 ? new Date(t).toISOString() : undefined);
/** "07.11." in the year of `heute`, else "07.11.26" (the row below names the whole date). */
const kurz = (t: number, heute: number) => { const s = fmtDate(iso(t)); return s.slice(0, 6) + (new Date(t).getFullYear() === new Date(heute).getFullYear() ? '' : s.slice(-2)); };

/** What a print is called, and how it ended (undefined: the print is gone). */
export type Druckwort = (printId: string) => { name: string; projekt?: string; ergebnis: string } | undefined;

function worte(s: Station, l: Lebenslinie, wort: Druckwort): { titel: string; zeile: string } {
  const tag = s.t > 0 ? fmtDate(iso(s.t)) : 'ohne Datum';
  if (s.zeichen === 'offen') return { titel: 'Geöffnet', zeile: [tag, l.ohne ? `${fmtGrams(l.ohne)} gingen seither ohne Druck weg` : ''].filter(Boolean).join(' · ') };
  if (s.zeichen === 'trocken') return { titel: 'Getrocknet', zeile: tag };
  if (s.zeichen === 'hand') return { titel: s.wofuer || 'Von Hand gebucht', zeile: [tag, fmtGrams(s.g), 'von Hand'].join(' · ') };
  const p = s.printId ? wort(s.printId) : undefined;
  return { titel: p?.name ?? 'Druck', zeile: [tag, fmtGrams(s.g), p?.ergebnis, p?.projekt].filter(Boolean).join(' · ') };
}

export function Lebenslinienbild({ l, farbe, wahl, onWahl, jetzt, wort, onDruck }: {
  l: Lebenslinie; farbe: string; /** the chosen station, -1: today */ wahl: number; onWahl: (i: number) => void; jetzt: number; wort: Druckwort;
  /** opens the sheet of a print; missing while the form has unsaved entries (the other sheet would take their place) */ onDruck?: (printId: string) => void;
}) {
  const z = useMemo(() => zeichnung(l, HOEHE), [l]);
  const [zieht, setZieht] = useState(false);
  const s = wahl >= 0 ? l.stationen[wahl] : undefined;
  const letzte = [...l.stationen].reverse().find((x) => x.g > 0);
  const zeigt = s ?? letzte, text = zeigt ? worte(zeigt, l, wort) : undefined;
  const trocken = [...l.stationen].reverse().find((x) => x.zeichen === 'trocken');
  const hin = (e: PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); if (r.width) onWahl(naechste(l, ((e.clientX - r.left) / r.width) * 100)); };
  const taste = (e: KeyboardEvent) => {
    const neu = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? schritt(l, wahl, -1) : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? schritt(l, wahl, 1) : e.key === 'Home' ? 0 : e.key === 'End' ? -1 : undefined;
    if (e.key === 'Enter' && s?.printId && onDruck) { e.preventDefault(); onDruck(s.printId); return; }
    if (neu === undefined) return;
    e.preventDefault(); e.stopPropagation(); onWahl(neu);
  };
  const inhalt = zeigt && text ? <><i className={`rl-zeichen rl-zeichen--${zeigt.zeichen}`} aria-hidden="true" /><span className="rl-worte"><b className="ellipsis">{text.titel}</b><span className="muted ellipsis">{text.zeile}</span></span></> : null;
  return <div className="rl">
    <div className="rl-feld" role="slider" tabIndex={0} aria-label="Leben der Rolle" aria-valuemin={0} aria-valuemax={l.stationen.length} aria-valuenow={wahl < 0 ? l.stationen.length : wahl}
      aria-valuetext={s && text ? `${text.titel}, ${text.zeile}, danach ${fmtGrams(s.rest)}` : l.bis ? 'aufgebraucht' : 'heute'}
      onKeyDown={taste}
      onPointerDown={(e) => { if (e.button) return; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ } setZieht(true); hin(e); }}
      onPointerMove={(e) => { if (zieht || e.pointerType === 'mouse') hin(e); }}
      onPointerUp={() => setZieht(false)}
      onClick={(e) => { if ((e.nativeEvent as globalThis.PointerEvent).pointerType === 'mouse' && s?.printId && onDruck) onDruck(s.printId); /* the mouse has shown it already; a finger's tap only chooses, the row below opens */ }} onPointerCancel={() => setZieht(false)}>
      <svg className="rl-bild" viewBox={`0 0 100 ${HOEHE}`} preserveAspectRatio="none" aria-hidden="true" style={s ? { maskImage: blass(s.x), WebkitMaskImage: blass(s.x) } : undefined}>
        {z.schraeg ? <><path d={z.schraeg.flaeche} fill={farbe} className="rl-flaeche rl-flaeche--ohne" /><path d={z.schraeg.linie} className="rl-linie rl-linie--ohne" /></> : null}
        <path d={z.flaeche} fill={farbe} className="rl-flaeche" /><path d={z.flaeche} className="rl-licht" /><path d={z.linie} className="rl-linie" />
      </svg>
      {s ? <i className="rl-faden" style={{ left: s.x + '%' }} /> : null}
      {l.stationen.map((x, i) => (x.zeichen === 'offen' ? null : <i key={i} className={`rl-zeichen rl-zeichen--${x.zeichen}${i === wahl ? ' rl-zeichen--wahl' : ''}`} style={{ left: x.x + '%' }} />))}
    </div>
    <div className="rl-achse muted" aria-hidden="true">
      <span>{l.geoeffnet ? 'geöffnet ' : 'seit '}{kurz(l.von, jetzt)}</span>
      {trocken && !l.bis ? <><i style={{ flexGrow: trocken.x }} /><span className="rl-achse__mitte">getrocknet {kurz(trocken.t, jetzt)}</span><i style={{ flexGrow: 100 - trocken.x }} /></> : null}
      <span>{l.bis ? 'aufgebraucht ' + kurz(l.bis, jetzt) : 'heute'}</span>
    </div>
    {inhalt ? (zeigt?.printId && onDruck ? <button type="button" className="rollenleben__zeile rl-zeile" onClick={() => onDruck(zeigt.printId as string)}>{inhalt}<IChevR className="muted" /></button> : <div className="rl-zeile">{inhalt}</div>) : null}
  </div>;
}

/** The words of a print for the line and the list. */
export const druckwort = (p: { name: string; result?: string; status: string }, projekt?: string) => ({ name: p.name, projekt, ergebnis: p.result ? resultLabel(p.result) : p.status });
