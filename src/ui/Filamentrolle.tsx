import { Fragment, memo, useEffect, useId, useState } from 'react';
import { etikett } from '../lib/etikett';
import { fmtDate, fmtDuration, fmtGrams } from '../lib/format';
import { FAST_LEER_G } from '../lib/tagwerk';
import { rollenzustand } from '../lib/rollensuche';
import { availableGrams } from '../store';
import type { Spool } from '../types';
import type { Lebenslinie } from '../lib/rollenleben';
import { Lebenslinienbild, type Druckwort } from './Rollenleben';
import { IChevR, IDownload } from './Icons';

type Stand = Pick<Spool, 'initialGrams' | 'remainingGrams' | 'colorHex'>;
const fraction = (s: Stand) => Math.min(1, Math.max(0, s.remainingGrams / Math.max(1, s.initialGrams)));
const color = (s: Stand) => /^#[0-9a-f]{6}$/i.test(s.colorHex) ? s.colorHex : '#80868d';
const pct = (s: Stand) => Math.round(fraction(s) * 100);

// Orthographic projection. The end discs are ellipses, the turns share the cylinder's tangent.
const depth = 0.62, back = 52, front = 105, top = 69, core = 19, full = 54;
const num = (x: number) => +x.toFixed(2);
const side = (x: number, r: number) => 'M' + x + ' ' + (top - r) + 'a' + num(depth * r) + ' ' + r + ' 0 0 0 0 ' + (2 * r);
const barrel = (r: number, a = back, b = front) => side(a, r) + 'H' + b + 'a' + num(depth * r) + ' ' + r + ' 0 0 1 0 ' + (-2 * r) + 'Z';
const circle = (r: number) => 'M0 ' + (-r) + 'a' + r + ' ' + r + ' 0 1 0 0 ' + (2 * r) + 'a' + r + ' ' + r + ' 0 1 0 0 ' + (-2 * r) + 'Z';
const ring = (outside: number, inside: number) => circle(outside) + circle(inside);
const disc = (x: number) => 'translate(' + x + ' ' + top + ') scale(' + depth + ' 1)';

/** Windings occupy an annulus. Half the filament fills half its area, not half the radius.
 *  Reservations stay physically on the spool. No moving parts, textures or paint loop. */
export const Filamentrolle = memo(function Filamentrolle({ spool }: { spool: Stand }) {
  const uid = 'fr' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const paint = (name: string) => 'url(#' + uid + name + ')';
  const r = num(Math.sqrt(core * core + fraction(spool) * (full * full - core * core)));
  const hex = color(spool);
  const turns = Array.from({ length: 28 }, (_, i) => side(num(back + (i + 1) * (front - back) / 29), r)).join('');
  const layers = Array.from({ length: Math.floor((r - core) / 1.7) }, (_, i) => circle(num(r - (i + 1) * 1.7))).join('');
  const level = !(spool.remainingGrams >= 0.5) ? 'Leer' : pct(spool) ? pct(spool) + ' % Rest' : 'Unter 1 % Rest';
  return <svg className="filamentrolle" viewBox="0 0 160 146" width="160" height="146"
    role="img" aria-label={level} data-fuellung={pct(spool)} fillRule="evenodd">
    <defs>
      <radialGradient id={uid + 'shadow'}>
        <stop stopColor="#0d131b" stopOpacity=".46" /><stop offset="1" stopColor="#101827" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={uid + 'glass'} x2=".8" y2="1">
        <stop stopColor="#ffffff" stopOpacity=".78" />
        <stop offset=".23" stopColor="#b0d1db" stopOpacity=".14" />
        <stop offset=".5" stopColor="#5a7584" stopOpacity=".23" />
        <stop offset=".72" stopColor="#e0f1f8" stopOpacity=".09" />
        <stop offset="1" stopColor="#5d7789" stopOpacity=".56" />
      </linearGradient>
      <linearGradient id={uid + 'edge'} x2=".86" y2="1">
        <stop stopColor="#5c7582" /><stop offset=".19" stopColor="#fcffff" />
        <stop offset=".33" stopColor="#a8bdc6" /><stop offset=".48" stopColor="#4a5967" />
        <stop offset=".72" stopColor="#d2e6ee" /><stop offset=".88" stopColor="#879ba4" />
        <stop offset="1" stopColor="#44505b" />
      </linearGradient>
      <linearGradient id={uid + 'shaft'} x2="0" y2="1">
        <stop stopColor="#28313c" /><stop offset=".22" stopColor="#829197" />
        <stop offset=".47" stopColor="#4f5b62" /><stop offset=".86" stopColor="#26303c" />
        <stop offset="1" stopColor="#54606b" />
      </linearGradient>
      <linearGradient id={uid + 'satin'} x2="0" y2="1">
        <stop stopColor="#241d26" stopOpacity=".28" />
        <stop offset=".14" stopColor="#fff7df" stopOpacity=".06" />
        <stop offset=".23" stopColor="#fffdf3" stopOpacity=".52" />
        <stop offset=".31" stopColor="#fff7ea" stopOpacity=".1" />
        <stop offset=".46" stopColor="#ffffff" stopOpacity="0" />
        <stop offset=".79" stopColor="#10111e" stopOpacity=".46" />
        <stop offset=".94" stopColor="#0c0c14" stopOpacity=".63" />
        <stop offset="1" stopColor="#e5f5ff" stopOpacity=".12" />
      </linearGradient>
      <radialGradient id={uid + 'face'} cx=".34" cy=".25" r=".75">
        <stop stopColor="#ffffff" stopOpacity=".27" />
        <stop offset=".56" stopColor="#ffffff" stopOpacity="0" />
        <stop offset="1" stopColor="#171625" stopOpacity=".36" />
      </radialGradient>
    </defs>
    <ellipse cx="79" cy="134" rx="66" ry="9" fill={paint('shadow')} />
    <g transform="rotate(10 80 69)">
      <path d={barrel(61, back - 4, back)} fill={paint('edge')} />
      <g transform={disc(back)}>
        <path d={ring(61, 13)} fill={paint('glass')} stroke={paint('edge')} strokeWidth="2" />
        <path d={ring(58, 55)} fill={paint('edge')} opacity=".8" />
      </g>
      <path d={barrel(core)} fill={paint('shaft')} />
      <path d={side(back + 5, core) + side(front - 6, core)} stroke="#172330" strokeWidth="1.6" fill="none" />
      {spool.remainingGrams > 0 ? <g className="filamentrolle__faden" fill={hex}>
        <path d={barrel(r)} />
        <path d={barrel(r)} fill={paint('satin')} />
        <path d={turns} fill="none" stroke="#151321" strokeOpacity=".38" strokeWidth=".87" />
        <path d={turns} fill="none" stroke="#fffcf3" strokeOpacity=".33" strokeWidth=".58" transform="translate(.71 0)" />
        <g transform={disc(front)}>
          <path d={ring(r, core)} />
          <path d={ring(r, core)} fill={paint('face')} />
          <path d={layers} fill="none" stroke="#0a1120" strokeOpacity=".36" strokeWidth=".75" />
          <path d={layers} fill="none" stroke="#ffffff" strokeOpacity=".26" strokeWidth=".56" transform="translate(.7 .7)" />
        </g>
      </g> : null}
      <path d={barrel(61, front, front + 4)} fill={paint('edge')} />
      <g transform={disc(front + 4)}>
        <path d={ring(61, 14)} fill={paint('glass')} stroke={paint('edge')} strokeWidth="2.2" />
        <path d={ring(60, 56)} fill={paint('edge')} opacity=".7" />
        <circle r="55" fill="none" stroke="#f8ffff" strokeOpacity=".67" />
        {[0, 60, 120, 180, 240, 300].map(angle => <g key={angle} transform={'rotate(' + angle + ')'}>
          <path d="M-5-20 -2-55H2L5-20" fill="#d9e8ed" fillOpacity=".23" stroke="#f4fbff" strokeOpacity=".53" />
          <path d="M5-20 2-55" stroke="#273647" strokeOpacity=".45" />
          <path d="M12-50a51.4 51.4 0 0 1 23 12" fill="none" stroke="#223140" strokeOpacity=".45" strokeWidth="3" strokeLinecap="round" />
          <circle cy="-52" r="1.75" fill="#273447" stroke="#eef9ff" strokeOpacity=".85" strokeWidth=".7" />
        </g>)}
        <path d={ring(22, 12)} fill={paint('shaft')} stroke={paint('edge')} strokeWidth="1.5" />
        <path d={ring(19, 13)} fill={paint('edge')} />
        <circle r="12" fill="#111a24" stroke="#293749" strokeWidth="2" />
        <path d="M-6-10Q8 0-5 10A11.5 11.5 0 0 0-6-10" fill={paint('shaft')} />
        <path d="M-57-17A59 59 0 0 1 9-58" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
      </g>
    </g>
  </svg>;
});

function Reserve({ spool, detail = false }: { spool: Spool; detail?: boolean }) {
  const free = availableGrams(spool);
  const held = Math.min(spool.remainingGrams, spool.reservedGrams);
  const lack = Math.max(0, spool.reservedGrams - held);
  const scale = 100 / Math.max(1, spool.initialGrams, spool.remainingGrams);
  return <>
    <span className="rollenstand" aria-hidden="true">
      <i style={{ width: free * scale + '%' }} /><i style={{ width: held * scale + '%' }} />
    </span>
    <span className="rollenwerte">
      <b>{!(spool.remainingGrams >= 0.5) ? 'Leer' : fmtGrams(free) + ' frei'}</b>
      {spool.reservedGrams > 0 || detail ? <span>{fmtGrams(spool.reservedGrams)} reserviert</span> : null}
    </span>
    {lack ? <b className="rollenwarnung">Für Reservierungen fehlen {fmtGrams(lack)}</b> : null}
  </>;
}

/** A drying that runs: how far it has come (0..1) and the minutes left (trockenstand, src/lib/rollensuche.ts). */
export interface Trocknung { anteil: number; restMin: number }

function Karteninhalt({ spool, mobil, trocknet }: { spool: Spool; mobil?: boolean; trocknet?: Trocknung }) {
  return <>
    <Filamentrolle spool={spool} />
    <span className="rolleninfo">
      <b className="rollentitel"><i style={{ backgroundColor: color(spool) }} /><span className="ellipsis">{spool.label}</span></b>
      <span className="ellipsis muted rollenmeta">{[spool.material, spool.brand, spool.location].filter(Boolean).join(' · ')}</span>
      <Reserve spool={spool} />
      {trocknet ? <span className="rollentrocknung"><span>{trocknet.restMin > 0 ? 'trocknet · noch ' + (trocknet.restMin >= 120 ? Math.round(trocknet.restMin / 60) + ' h' : fmtDuration(trocknet.restMin)) : 'fertig getrocknet · aus dem Trockner holen'}</span><i aria-hidden="true"><i style={{ width: Math.round(trocknet.anteil * 100) + '%' }} /></i></span>
        : spool.lastDriedAt && !mobil ? <span className="muted rollengetrocknet">Getrocknet am {fmtDate(spool.lastDriedAt)}</span> : null}
    </span>
  </>;
}

/**
 * (Runde 3) The phone's way back to a spool put away as used up: one quiet row under the list that opens their cards. A tap on
 * a card opens the sheet of the spool, which has "Wieder in den Bestand". Nothing without such a spool.
 */
export function Aufgebrauchte({ spools, onOpen }: { spools: readonly Spool[]; onOpen: (id: string) => void }) {
  const [auf, setAuf] = useState(false); const weg = spools.filter((s) => s.emptiedAt);
  if (!weg.length) return null;
  return <>
    <button type="button" className="rollenfuss__weg rollenweg" aria-expanded={auf} onClick={() => setAuf(!auf)}>Aufgebraucht ({weg.length})</button>
    {auf ? weg.map((s) => <Rollenkarte key={s.id} spool={s} mobil onOpen={() => onOpen(s.id)} />) : null /* (siblings of the list's rows, so they look like them) */}
  </>;
}

export function Rollenkarte({ spool, mobil, onOpen, trocknet }: { spool: Spool; mobil?: boolean; onOpen: () => void; trocknet?: Trocknung }) {
  return <button type="button" className={'rollenkarte ' + (mobil ? 'm-row m-row--click' : 'item item--click') + (trocknet ? ' rollenkarte--trocknet' : '')} onClick={onOpen}>
    <Karteninhalt spool={spool} mobil={mobil} trocknet={trocknet} />
    {mobil ? <IChevR className="muted" /> : null}
  </button>;
}

// ---- Rollenwand (Runde 3): every spool as its front face, true in colour and true by area ----
const WAND_DICHT = 56;   // more spools than this: smaller faces, so that about 60 stand in the panel without scrolling
const WK = 7, WV = 18.5;   // core and full radius of the small face (viewBox 44)
const bogen = (r: number, anteil: number) => {
  if (anteil >= 0.999) return 'M22 ' + (22 - r) + 'a' + r + ' ' + r + ' 0 1 1 0 ' + (2 * r) + 'a' + r + ' ' + r + ' 0 1 1 0 ' + (-2 * r);
  const w = anteil * 2 * Math.PI, x = num(22 + r * Math.sin(w)), y = num(22 - r * Math.cos(w));
  return 'M22 ' + num(22 - r) + 'A' + r + ' ' + r + ' 0 ' + (anteil > 0.5 ? 1 : 0) + ' 1 ' + x + ' ' + y;
};

/** The front face of a spool: the ring of filament fills its share of the AREA between core and rim (as the big drawing does).
 *  The share reserved for prints is a hatched arc on the ring. No paint loop. */
export const Rollenfront = memo(function Rollenfront({ spool }: { spool: Pick<Spool, 'initialGrams' | 'remainingGrams' | 'reservedGrams' | 'colorHex'> }) {
  const f = fraction(spool), hex = color(spool);
  const r = num(Math.sqrt(WK * WK + f * (WV * WV - WK * WK)));
  const res = spool.remainingGrams > 0 ? Math.min(1, spool.reservedGrams / spool.remainingGrams) : 0;
  return <svg className="rollenfront" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true" data-fuellung={pct(spool)}>
    <circle cx="22" cy="22" r="20.6" className="rollenfront__scheibe" />
    {spool.remainingGrams > 0 ? <>
      <circle cx="22" cy="22" r={r} fill={hex} stroke="#0b1420" strokeOpacity=".45" strokeWidth=".9" />
      {r - WK > 3.4 ? <circle cx="22" cy="22" r={num((r + WK) / 2)} fill="none" stroke="#ffffff" strokeOpacity=".2" strokeWidth=".7" /> : null}
      <circle cx="22" cy="22" r={Math.max(WK + .4, r - .9)} fill="none" stroke="#ffffff" strokeOpacity=".3" strokeWidth=".6" />
      {res > 0 ? <><path d={bogen(num(Math.max(WK + 1.2, r - 1.9)), res)} className="rollenfront__reserviert" stroke="#0b1420" strokeOpacity=".6" /><path d={bogen(num(Math.max(WK + 1.2, r - 1.9)), res)} className="rollenfront__reserviert rollenfront__reserviert--hell" stroke="#fff" strokeOpacity=".95" /></> : null}
    </> : null}
    <circle cx="22" cy="22" r={WK} className="rollenfront__kern" fill="#2b3643" stroke="#d3dfe4" />
    <circle cx="22" cy="22" r="2.6" fill="#0e151d" />
  </svg>;
});

const ansage = (s: Spool, t?: Trocknung) => [s.label, s.material, !(s.remainingGrams >= 0.5) ? 'leer' : fmtGrams(availableGrams(s)) + ' frei',
  s.reservedGrams > 0 ? fmtGrams(s.reservedGrams) + ' reserviert' : '', t ? 'trocknet' : '', s.location].filter(Boolean).join(', ');

/** The wall: all spools as faces, grouped under a small material mark. The card of a spool shows under the pointer and the
 *  keyboard focus, on the half of the panel where the pointer is not. */
export function Rollenwand({ gruppen, trocknet, onOpen }: { gruppen: { name: string; rollen: Spool[] }[]; trocknet?: ReadonlyMap<string, Trocknung>; onOpen: (id: string) => void }) {
  const [zeige, setZeige] = useState<{ id: string; rechts: boolean } | null>(null);
  const spool = zeige ? gruppen.flatMap((g) => g.rollen).find((x) => x.id === zeige.id) : undefined;
  const hin = (id: string, el: HTMLElement) => { const wand = el.parentElement; const mitte = wand ? wand.clientWidth / 2 : 0; setZeige({ id, rechts: el.offsetLeft + el.offsetWidth / 2 < mitte }); };
  const weg = (id: string) => setZeige((z) => (z && z.id === id ? null : z));
  return <>
    <div className={'rollenwand' + (gruppen.reduce((n, g) => n + g.rollen.length, 0) > WAND_DICHT ? ' rollenwand--dicht' : '')}>
      {gruppen.map((g) => <Fragment key={g.name || 'alle'}>
        {g.name ? <span className="rollenwand__kopf" title={g.name}><b>{g.name}</b><i>{g.rollen.length}</i></span> : null}
        {g.rollen.map((s) => { const z = rollenzustand(s, FAST_LEER_G), t = trocknet?.get(s.id);
          return <button key={s.id} type="button" className={'rollenwand__rolle rollenwand__rolle--' + z + (t ? ' rollenwand__rolle--trocknet' : '')} aria-label={ansage(s, t)}
            onClick={() => onOpen(s.id)} onPointerEnter={(e) => hin(s.id, e.currentTarget)} onPointerLeave={() => weg(s.id)} onFocus={(e) => hin(s.id, e.currentTarget)} onBlur={() => weg(s.id)}>
            <Rollenfront spool={s} />
          </button>; })}
      </Fragment>)}
    </div>
    {spool ? <div className={'rollenwand__karte rollenkarte' + (zeige?.rechts ? ' rollenwand__karte--rechts' : '')} aria-hidden="true"><Karteninhalt spool={spool} trocknet={trocknet?.get(spool.id)} /></div> : null}
  </>;
}

function Etikett({ id }: { id: string }) {
  const [label, setLabel] = useState<{ href: string; short: string } | null>();
  useEffect(() => {
    let active = true;
    etikett(id, location.origin).then(({ svg, code }) => {
      if (active) setLabel({ href: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), short: code.slice(0, 8) });
    }).catch(() => { if (active) setLabel(null); });
    return () => { active = false; };
  }, [id]);
  if (!label) return <p role="status">{label === null ? 'Für diese Webadresse ist kein QR-Etikett verfügbar.' : 'Etikett wird erstellt …'}</p>;
  return <div className="rollenetikett__inhalt">
    <img alt="QR-Etikett für diese Rolle" src={label.href} width="196" height="222" />
    <div>
      <b>Mit der Handykamera öffnen</b>
      <p>Der Code enthält nur die Webadresse und eine Rollenkennung. Er funktioniert in derselben Werkstatt auf dieser Website.</p>
      <a className="btn btn--sm" href={label.href} download={'Rolle-' + label.short + '.svg'}>
        <IDownload width={16} height={16} /> Etikett als SVG
      </a>
    </div>
  </div>;
}

/** The QR label of a spool, folded: it is made when somebody opens it. */
export function Rollenqr({ id }: { id: string }) {
  const [expanded, setExpanded] = useState(false);
  return <details className="rollenetikett" onToggle={e => setExpanded(e.currentTarget.open)}>
    <summary>QR-Etikett für die Rolle</summary>
    {expanded ? <Etikett key={id} id={id} /> : null}
  </details>;
}

/** What the head of the sheet needs for the life line (src/ui/Rollenleben.tsx); without it the head only says what is on the spool. */
export interface Leben { linie: Lebenslinie; jetzt: number; wort: Druckwort; onDruck?: (printId: string) => void }

/** The head of a spool's sheet: the drawn spool, what is on it, and the line of its life. A station chosen on the line shows
 *  the spool as it was then. Both texts lie in one place, so nothing jumps when the choice changes. */
export function Rollendetail({ spool, leben, satz }: { spool: Spool; leben?: Leben; /** how long the rest lasts; without it, what was used */ satz?: string }) {
  const [wahl, setWahl] = useState(-1);
  const l = leben?.linie, i = l && wahl < l.stationen.length ? wahl : -1, st = l && i >= 0 ? l.stationen[i] : undefined;
  const damals = st ? { ...spool, remainingGrams: st.rest } : spool;
  return <div className={'rollendetail' + (l ? ' rollendetail--leben' : '')} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setWahl(-1); }}>
    <Filamentrolle spool={damals} />
    <div className="rl-stand">
      <div className="rolleninfo" data-weg={st ? '' : undefined}>
        <b>{fmtGrams(spool.remainingGrams)} von {fmtGrams(spool.initialGrams)} übrig</b>
        <Reserve spool={spool} detail />
        <span className="muted">{satz ?? fmtGrams(Math.max(0, spool.initialGrams - spool.remainingGrams)) + ' verbraucht'}</span>
      </div>
      {st ? <div className="rolleninfo">
        <b>{st.etwa ? 'etwa ' : ''}{fmtGrams(st.rest)} von {fmtGrams(spool.initialGrams)}</b>
        <span className="rollenstand" aria-hidden="true"><i style={{ width: fraction(damals) * 100 + '%' }} /></span>
        <span>{st.t > 0 ? 'Stand am ' + fmtDate(new Date(st.t).toISOString()) : 'Stand ohne Datum'}</span>
        <button type="button" className="link rl-heute" onClick={() => setWahl(-1)}>Zurück zu heute</button>
      </div> : null}
    </div>
    {leben && l ? <Lebenslinienbild l={l} farbe={color(spool)} wahl={i} onWahl={setWahl} jetzt={leben.jetzt} wort={leben.wort} onDruck={leben.onDruck} /> : null}
  </div>;
}
