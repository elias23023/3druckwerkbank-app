import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useStore, currentTasks } from '../store';
import { navigate } from '../router';
import { useBambu } from '../lib/bambu';
import { hasPlace, rund } from '../lib/weather';
import { dryWindow } from '../lib/wetterrechnen';
import { laufendeStunde } from '../lib/wetterlage';
import { nass, schneit } from '../lib/wettersatz';
import { laeufe, wartungsTermine } from '../lib/tagwerk';
import { ansteht, spaetWort } from '../lib/heuteplan';
import { druckplan, rolleWaehlen } from '../lib/druckplan';
import { bandzeit, tagesband, legeAus, type Bandpunkt, type Bandwetter, type Tagesband as Band } from '../lib/tagesband';
import { fmtTime } from '../lib/format';
import { Panel, Check } from './Glass';
import { ICal, IMoon, ISun, IChevR, IPlus } from './Icons';
import { weich } from './gehen';
import { useSonnenfenster } from './sonnenfenster';

/**
 * The day as one line, from now into the night (Heute). What stands on it is reckoned in src/lib/tagesband.ts; here it is
 * gathered from the store and drawn. HTML, not SVG: every event is a real button that can be cut, focused and read out.
 *
 * `useTagesband`  the band of now, for both shells (null: there is nothing to draw, so there is no field at all).
 * `Tagesfeld`     the field at the foot of the desktop's Heute: the band with its words, and beside it what has no hour.
 * `Tageslinie`    the bare line with its points, the hours below it: the phone's card uses it without the words.
 * Sizes: src/styles/runde/heute.css. Colours: the look (bogenglas.css, „Runde 3c: tagesband“).
 */
const STUNDE = 3600_000;
const SPURHOEHE = 21, LAUFHOEHE = 6, ZEITHOEHE = 1.24;

/** `null`: nothing to draw, so there is no field. */
export function useTagesband(now: Date): Band | null {
  const s = useStore(useShallow((st) => ({ tasks: st.tasks, prints: st.prints, projects: st.projects, devices: st.devices, appointments: st.appointments, location: st.settings.location, pvKwp: st.settings.pvKwp, daten: st.weather?.data })));
  const gemeldet = useBambu().devices; const minute = Math.floor(now.getTime() / 60_000), sonne = useSonnenfenster(now);
  return useMemo(() => {
    const t = new Date(minute * 60_000), d = hasPlace(s.location) ? s.daten : undefined;
    let wetter: Bandwetter | undefined;
    // only a forecast that reaches now: an old one says nothing about today (src/lib/wetterlage.ts)
    if (d && laufendeStunde(d.hourly, t)) {
      // (with a plant: the window of the next print, as the card of the day and the world Wetter name it)
      const dry = s.pvKwp > 0 ? null : dryWindow(d.hourly, 3, t, d.daily);
      wetter = {
        stunden: d.hourly.map((h) => ({ at: new Date(h.time).getTime(), temp: h.temp, nass: nass(h), schnee: schneit(h) })),
        sonne: d.daily, fenster: s.pvKwp > 0 ? sonne ? { art: 'solar', start: sonne.start, ende: sonne.end, prozent: sonne.prozent } : undefined
          : dry ? { art: 'trocken', start: new Date(dry.start).getTime(), ende: new Date(dry.end).getTime() + STUNDE } : undefined,
      };
    }
    const b = tagesband({
      laeufe: laeufe({ prints: s.prints, devices: s.devices }, t.getTime(), gemeldet), faellig: s.prints.filter((p) => p.status === 'läuft' && p.resultDue),
      tasks: currentTasks(s.tasks, s.projects), appointments: s.appointments, kommt: ansteht({ appointments: s.appointments, projects: s.projects, wartung: wartungsTermine(s.devices, t, 7 * 24) }, t), wetter,
    }, t);
    return b.leer && !b.ausserdem.length ? null : b;
  }, [s, gemeldet, minute, sonne]);
}

/** Where an event leads: the print, the project's task list, the spool, the device. A task of its own: to its line in the list above. */
function geheZu(p: Bandpunkt) {
  const { openSheet } = useStore.getState();
  if (p.terminId) openSheet({ kind: 'termin', terminId: p.terminId });
  else if (p.printId) openSheet({ kind: 'druck', printId: p.printId });
  else if (p.art === 'druck') navigate({ world: 'druck' });
  else if (p.projectId) openSheet({ kind: 'projektDetail', projectId: p.projectId, tab: 'aufgaben' });
  else if (p.spoolId) openSheet({ kind: 'spule', spoolId: p.spoolId });
  else if (p.deviceId) openSheet({ kind: 'geraet', deviceId: p.deviceId });
  else if (p.taskId) { const z = document.querySelector<HTMLElement>(`[data-aufgabe="${CSS.escape(p.taskId)}"]`); z?.scrollIntoView({ block: 'nearest' }); z?.querySelector<HTMLElement>('.check')?.focus(); }
}
const WOHIN: Record<Bandpunkt['art'], string> = { ergebnis: 'Druck öffnen', druck: 'Druck öffnen', aufgabe: 'Aufgabe zeigen', termin: 'Termin öffnen', wartung: 'Gerät öffnen' };

/** The width of the picture and its small type in px, as last measured: whoever comes back to the page draws it once, not twice. */
const zuletzt = { feld: { w: 0, f: 12 }, strich: { w: 0, f: 13 } };
function useBreite(art: keyof typeof zuletzt): [RefObject<HTMLDivElement | null>, number, number] {
  const ref = useRef<HTMLDivElement | null>(null); const [{ w, f }, setMass] = useState(zuletzt[art]);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const lies = () => { const n = { w: Math.round(el.clientWidth), f: parseFloat(getComputedStyle(el).fontSize) || 12 }; zuletzt[art] = n; setMass((m) => (n.w === m.w && n.f === m.f ? m : n)); }; lies();
    if (typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(lies); ro.observe(el); return () => ro.disconnect();
  }, [art]);
  return [ref, w, f];
}
let stift: CanvasRenderingContext2D | null | undefined;
/** how wide a text is in px, in the small type of the band (`f` px), with a little to spare */
function textweite(text: string, f: number): number {
  if (stift === undefined) stift = document.createElement('canvas').getContext('2d');
  if (!stift) return text.length * f * 0.58;
  stift.font = `600 ${f * 1.04}px Inter, system-ui, sans-serif`; return stift.measureText(text).width;
}
/** ... the words of an event (.tb-wort) */
const wortweite = (p: Bandpunkt, f: number): number => Math.ceil(textweite(`${p.zeit} `, f) + textweite(p.text, f) * 0.985) + 20;
/** ... an hour on the phone's line (.tb-zeit; every digit is as wide as a 0) */
const zeitweite = (t: string, f: number): number => Math.ceil(textweite(t.replace(/\d/g, '0'), f)) + 7;

const prozent = (x: number) => `${(x * 100).toFixed(3)}%`;
/** The ground of the line: day, night, and the low sun between them, in the colours of the sky band of the weather world. Without a forecast it is plain. */
function grund(b: Band): CSSProperties | undefined {
  if (!b.nacht) return undefined; const TAG = 'var(--hb-tag, #84c9f7)', NACHT = 'var(--hb-nacht, #3d55a0)', ROT = 'var(--hb-daemmer, #f0a067)', d = 0.75 * STUNDE / (b.bis - b.von);
  const halt: string[] = []; let x = 0;   // (day up to an hour before sunset, the low sun, night from sunset on; the same way back at sunrise)
  for (const n of b.nacht) {
    if (n.von > 0) halt.push(`${TAG} ${prozent(x)}`, `${TAG} ${prozent(Math.max(x, n.von - 1.4 * d))}`, `${ROT} ${prozent(Math.max(x, n.von - 0.35 * d))}`);
    halt.push(`${NACHT} ${prozent(n.von > 0 ? n.von + 0.2 * d : 0)}`, `${NACHT} ${prozent(n.bis < 1 ? n.bis - 0.2 * d : 1)}`); if (n.bis < 1) halt.push(`${ROT} ${prozent(n.bis + 0.35 * d)}`);
    x = Math.min(1, n.bis + 1.4 * d);
  }
  if (!b.nacht.length || b.nacht[b.nacht.length - 1].bis < 1) halt.push(`${TAG} ${prozent(x)}`, `${TAG} 100%`);
  return { background: `linear-gradient(90deg, ${halt.join(', ')})` };
}

const lage = (s: { von: number; bis: number }): CSSProperties => ({ left: prozent(s.von), width: prozent(s.bis - s.von) });
/** The line itself (`still`: a picture, nothing in it is a button). `w`: its width in px (what does not fit into its piece keeps its words to itself). `jede`: every how many hours one is named. */
export function Tageslinie({ b, w, jede = 2, still }: { b: Band; w: number; jede?: number; still?: boolean }) {
  const zone = Math.max(12, b.laeufe.length * LAUFHOEHE + 8), passt = (s: { von: number; bis: number }, px: number) => (s.bis - s.von) * w >= px;
  const reihe = new Map(b.laeufe.map((l, i) => [l.key, i]));
  return (
    <div className="tb-linie">
      <div className="tb-zone" style={{ height: zone }}>
        {b.laeufe.map((l, i) => <i key={l.key} className="tb-lauf" title={l.name} data-offen={l.offen || undefined} style={{ width: prozent(l.bis), top: i * LAUFHOEHE + 3 }} />)}
        {b.punkte.map((p) => <i key={p.key} className="tb-punkt" data-art={p.art} style={{ left: prozent(p.x), top: reihe.has(p.key) ? (reihe.get(p.key) as number) * LAUFHOEHE + 4.5 : zone - 4 }} />)}
      </div>
      <div className="tb-bahn" data-grund={b.nacht ? 'himmel' : undefined} style={grund(b)}>
        {b.regen.map((r) => <span key={r.von} className="tb-regen" title={`${r.wort} ${r.ab}`} style={{ left: prozent(r.von), width: prozent(r.bis - r.von) }}>{passt(r, 60) && !b.sonne.some((s) => s.x > r.von - 0.02 && s.x < r.bis) ? r.wort : ''}</span>)}
        {b.fenster ? (still
          ? <span className="tb-fenster" style={lage(b.fenster)}><ISun width={13} height={13} aria-hidden />{passt(b.fenster, 84) ? <span>{b.fenster.text}</span> : null}</span>
          : <button type="button" className="tb-fenster" title={b.fenster.titel} aria-label={`${b.fenster.titel}: zum Wetter`} style={lage(b.fenster)} onClick={() => navigate({ world: 'wetter' })}><ISun width={13} height={13} aria-hidden />{passt(b.fenster, 96) ? <span>{b.fenster.text}</span> : null}</button>) : null}
        {b.sonne.map((s) => <span key={s.x} className="tb-sonne" data-art={s.art} title={`${s.art === 'unter' ? 'Sonnenuntergang' : 'Sonnenaufgang'} ${s.zeit}`} style={{ left: prozent(s.x), transform: s.art === 'auf' && b.fenster && b.fenster.von >= s.x && (b.fenster.von - s.x) * w < 66 && s.x * w > 66 ? `translateX(calc(-100% + ${Math.max(0, (b.fenster.von - s.x) * w - 4)}px))` : undefined }}>{/* (a window that opens right after sunrise: the hour ends where the window begins) */}{s.art === 'unter' ? <IMoon width={12} height={12} aria-hidden /> : <ISun width={12} height={12} aria-hidden />}{(1 - s.x) * w > 58 ? s.zeit : ''}</span>)}
      </div>
      <div className="tb-stunden">
        <span style={{ left: 0 }} data-rand><b>jetzt</b></span>
        {b.stunden.map((s) => { const px = s.x * w; return px < 66 || px > w - 34 || (!s.tag && parseInt(s.text, 10) % jede) ? null : <span key={s.x} style={{ left: prozent(s.x) }} data-tag={s.tag}>{s.text}{s.temp === undefined ? null : <b>{rund(s.temp)}°</b>}</span>; })}
      </div>
    </div>
  );
}

/** The phone's card: the line with the hour of every event above it, no words (they stand in the rows below it on that page). */
export function Tagesstrich({ b }: { b: Band }) {
  const [ref, w, f] = useBreite('strich');
  // the first hour of a new day says it („morgen 06:20“): late in the evening the weekday on the axis falls into the place of „jetzt“
  const neu = b.punkte.find((p) => p.voll !== p.zeit)?.key, a = useMemo(() => legeAus(b.punkte, w, (i) => zeitweite(b.punkte[i][b.punkte[i].key === neu ? 'voll' : 'zeit'], f), { spuren: 2, knapp: Infinity, luft: 2 }), [b, w, f, neu]);
  const fenster = (b.fenster?.titel ?? b.spaeter)?.replace(/ % /, '\u00a0% ');   // (a line never ends with the number)
  return (
    <>
      <div className="tb-bild tb-strich" ref={ref} role="img" aria-label={`Von jetzt bis in die Nacht: ${bandSatz(b)}.`}>
        {b.punkte.length ? <div className="tb-worte" style={{ height: `${Math.max(1, a.spuren) * ZEITHOEHE}em` }}>{a.plaetze.map((l) => <span key={l.key} className="tb-zeit" data-rechts={l.rechts || undefined} style={{ left: l.links, width: l.breite, top: `${l.spur * ZEITHOEHE}em` }}>{b.punkte.find((p) => p.key === l.key)?.[l.key === neu ? 'voll' : 'zeit']}</span>)}</div> : <p className="small muted">Bis in die Nacht steht nichts mit Uhrzeit an.</p>}
        {b.punkte.map((p) => { const l = a.plaetze.find((x) => x.key === p.key); return l ? <i key={p.key} className="tb-pfahl" data-art={p.art} style={{ left: prozent(p.x), top: `calc(${l.spur * ZEITHOEHE}em + 3px)`, bottom: 42 }} /> : null; })}
        <Tageslinie b={b} w={w} jede={w < 560 ? 4 : 2} still />
      </div>
      {fenster ? <button type="button" className="tb-wetter xs muted" onClick={() => navigate({ world: 'wetter' })}><ISun width={14} height={14} aria-hidden /><span className="grow">{fenster}</span><IChevR width={14} height={14} aria-hidden /></button> : null}
    </>
  );
}

/** What the line says, as one sentence for a screen reader (the phone draws it without words: its rows stand elsewhere). */
export const bandSatz = (b: Band): string => (b.punkte.length ? b.punkte.map((p) => `${p.voll} ${p.text}`).join(', ') : 'Bis in die Nacht steht nichts mit Uhrzeit an');

/** `haken`: the row has a tick; `offen` says whether it is still to be done (a row that left lingers softly, src/ui/gehen.ts) */
type Zusatz = { key: string; punkt: string; text: string; wo?: string; wann: string; warnt?: boolean; geh: () => void; titel: string; haken?: { tu: () => void; offen: () => boolean } };
const REIHEN = 4;

/** Beside the band: what is overdue, what has no hour and what comes after it. Four lines; more are turned over, nothing rolls. */
function Ausserdem({ zeilen }: { zeilen: Zusatz[] }) {
  const [seite, setSeite] = useState(0);
  const je = zeilen.length > REIHEN ? REIHEN - 1 : REIHEN, seiten = Math.max(1, Math.ceil(zeilen.length / je)), s = Math.min(seite, seiten - 1);
  const rest = zeilen.length - (s + 1) * je;
  return (
    <div className="tb-dazu" role="group" aria-label="Außerdem">
      <h4 className="tb-dazu__kopf">Außerdem</h4>
      {zeilen.slice(s * je, (s + 1) * je).map((z) => (
        <div key={z.key} {...(z.haken ? weich(z.key, () => !z.haken?.offen()) : {})} className="heute-termin">
          {z.haken ? <Check on={false} label={`${z.text}: als erledigt markieren`} onClick={z.haken.tu} /> : <span className="heute-termin__punkt" data-art={z.punkt} aria-hidden />}
          <button type="button" className="heute-termin__text ellipsis" title={`${z.text} · ${z.titel}`} onClick={z.geh}>{z.text}{z.wo ? <span className="heute-termin__wo">{z.wo}</span> : null}</button>
          <span className={z.warnt ? 'pill pill--warn xs' : 'xs muted'}>{z.wann.charAt(0).toUpperCase() + z.wann.slice(1)}</span>
        </div>
      ))}
      {seiten > 1 ? <button type="button" className="tb-dazu__mehr" onClick={() => setSeite(s + 1 < seiten ? s + 1 : 0)}>{rest > 0 ? `${rest} weitere` : 'zurück zum Anfang'}<IChevR width={12} height={12} aria-hidden /></button> : null}
    </div>
  );
}

/**
 * The band can be written on: the pointer carries a thin line with its quarter hour over the free part of the picture, a click
 * there opens a new appointment at that hour. A help for the mouse only; the button „Termin“ in the head does the same for everyone.
 * What stands on the band lies above it and keeps its own click.
 */
function Schreibflaeche({ b, w }: { b: Band; w: number }) {
  const openSheet = useStore((s) => s.openSheet); const [x, setX] = useState<number | null>(null);
  const wo = (e: PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); };
  const at = x === null ? 0 : bandzeit(b, x), ort = x === null ? 0 : Math.min(1, (at - b.von) / (b.bis - b.von));
  return (
    <button type="button" className="tb-schreib" tabIndex={-1} aria-hidden onPointerMove={(e) => { if (e.pointerType === 'mouse') setX(wo(e)); }} onPointerLeave={() => setX(null)} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); openSheet({ kind: 'termin', at: bandzeit(b, (e.clientX - r.left) / r.width) }); }}>
      {x === null ? null : <span className="tb-schreib__stift" style={{ left: prozent(ort) }} data-rechts={(1 - ort) * w < 90 || undefined}><span>{fmtTime(new Date(at))}<IPlus width={11} height={11} /></span></span>}
    </button>
  );
}

/** The way to a new appointment, for the head of the field and for a day that has no field. */
export function TerminKnopf({ className = '' }: { className?: string }) {
  const openSheet = useStore((s) => s.openSheet);
  return <button type="button" className={`btn btn--sm ${className}`} title="Termin oder Erinnerung eintragen" onClick={() => openSheet({ kind: 'termin' })}><IPlus width={12} height={12} aria-hidden /> Termin</button>;
}

export function Tagesfeld({ now, b }: { now: Date; b: Band }) {
  const [ref, w, f] = useBreite('feld'); const { openSheet, toggleMaintenance, tickTermin } = useStore(useShallow((s) => ({ openSheet: s.openSheet, toggleMaintenance: s.toggleMaintenance, tickTermin: s.tickTermin })));
  const { prints, devices, spools, tasks, projects, appointments } = useStore(useShallow((s) => ({ prints: s.prints, devices: s.devices, spools: s.spools, tasks: s.tasks, projects: s.projects, appointments: s.appointments })));
  const minute = Math.floor(now.getTime() / 60_000);
  // the next print that cannot start because its spool is too short: a warning, so it stands beside the hours, and only then
  const mangel = useMemo(() => druckplan({ prints, devices, spools, tasks }, minute * 60_000).queue.filter((q) => rolleWaehlen(q.reason)), [prints, devices, spools, tasks, minute]);
  const a = useMemo(() => legeAus(b.punkte, w, (i) => wortweite(b.punkte[i], f)), [b, w, f]);
  const platz = new Map(a.plaetze.map((p) => [p.key, p])), ohne = b.punkte.filter((p) => a.ohne.includes(p.key));
  const terminProjekt = (aid: string) => { const pid = appointments.find((x) => x.id === aid)?.projectId; return pid ? projects.find((p) => p.id === pid && !p.deletedAt)?.name : undefined; };
  const zeilen: Zusatz[] = [
    ...mangel.map(({ job, reason }): Zusatz => ({ key: `m:${job.id}`, punkt: 'warnt', text: job.name, wann: reason as string, warnt: true, titel: 'Druck öffnen', geh: () => openSheet({ kind: 'druck', printId: job.id }) })),
    ...ohne.map((p): Zusatz => ({ key: p.key, punkt: p.art, text: p.text, wann: p.voll, titel: WOHIN[p.art], geh: () => geheZu(p) })),
    ...b.ausserdem.map((k): Zusatz => ({
      key: k.key, punkt: k.art, text: k.text, wann: k.late && k.art === 'projekt' ? spaetWort(k.wann) : k.wann, warnt: k.late,
      ...(k.art === 'wartung' ? { haken: { tu: () => toggleMaintenance(k.deviceId as string, k.wartungId as string), offen: () => useStore.getState().devices.some((x) => x.maintenance.some((y) => y.id === k.wartungId && !y.done)) }, titel: 'Wartung des Geräts öffnen', geh: () => openSheet({ kind: 'geraet', deviceId: k.deviceId as string }) }
        : k.terminId ? { wo: terminProjekt(k.terminId), titel: 'öffnen', geh: () => openSheet({ kind: 'termin', terminId: k.terminId }), haken: k.hakbar ? { tu: () => tickTermin(k.terminId as string), offen: () => useStore.getState().appointments.some((x) => x.id === k.terminId && !x.doneAt) } : undefined }
        : { titel: 'Projekt öffnen', geh: () => navigate({ world: 'projekte', projectId: k.projectId }) }),
    })),
  ];
  zeilen.sort((x, y) => Number(!!y.warnt) - Number(!!x.warnt));   // (what waits for you first; the rest keeps its order)
  const zone = Math.max(12, b.laeufe.length * LAUFHOEHE + 8), spuren = b.punkte.length ? a.spuren : 1;
  return (
    <Panel className={`tagesfeld${zeilen.length ? '' : ' tagesfeld--allein'}`} title="Dein Tag" icon={<ICal />} delay={200}
      right={<span className="tb-kopf">{b.spaeter ? <button type="button" className="tb-spaeter" title="Zur Wetterwelt" onClick={() => navigate({ world: 'wetter' })}><ISun width={14} height={14} aria-hidden />{b.spaeter}</button> : null}<TerminKnopf /></span>}>
      <div className="tb-feld">
        <div className="tb-bild" ref={ref} role="group" aria-label="Von jetzt bis in die Nacht">
          <Schreibflaeche b={b} w={w} />
          <div className="tb-worte" style={{ height: spuren * SPURHOEHE }}>
            {b.punkte.length ? null : <p className="tb-nichts">Bis in die Nacht steht nichts mit Uhrzeit an.</p>}
            {w ? b.punkte.map((p) => {
              const l = platz.get(p.key); if (!l) return null;
              const reihe = b.laeufe.findIndex((x) => x.key === p.key), fuss = reihe >= 0 ? reihe * LAUFHOEHE + 4 : zone - 4;
              const inhalt = <><b>{p.zeit}</b><span className="ellipsis">{p.text}</span></>;
              const platzAn: CSSProperties = { left: l.links, width: l.breite, top: l.spur * SPURHOEHE };
              return [
                <i key={`${p.key}|`} className="tb-pfahl" data-art={p.art} style={{ left: prozent(p.x), top: l.spur * SPURHOEHE + 3, bottom: -fuss }} />,
                <button key={p.key} type="button" className="tb-wort" data-rechts={l.rechts || undefined} data-art={p.art} title={`${p.voll} ${p.text}`} aria-label={`${p.voll} ${p.text}: ${p.projectId ? 'Aufgaben im Projekt öffnen' : WOHIN[p.art]}`} style={platzAn} onClick={() => geheZu(p)}>{inhalt}</button>,
              ];
            }) : null}
          </div>
          <Tageslinie b={b} w={w} />
        </div>
        {zeilen.length ? <Ausserdem zeilen={zeilen} /> : null}
      </div>
    </Panel>
  );
}
