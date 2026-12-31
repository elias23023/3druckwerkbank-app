import { useState, type ReactNode } from 'react';
import { useStore } from '../store';
import type { Pflegezeile, Trocknerplatz } from '../lib/druckecke';
import type { BambuLive } from '../lib/bambu';
import type { Platz } from '../lib/werkbank';
import { weich } from './gehen';
import { Check } from './Glass';
import { ICheck, IPlay, IPlus } from './Icons';
import { leseGrund, useNurLesen } from './Lesen';
import { Druckuhr, SKALA, Zeigerblatt } from './Messing';

/**
 * The bench of printers, main field of the world 3D-Druck: one tile per printer, side by side, with its brass ring, what lies on it,
 * one line about now and ONE button; what is due at the printer (maintenance) is a line at the foot of its tile, and the dryer stands
 * beside the printers. The rest of a tile chooses it; what belongs to the chosen printer stands under the row (`children`).
 * What it takes: `plaetze` from src/lib/werkbank.ts, `pflege`/`trockner` from src/lib/druckecke.ts (both may be missing), `bilder`:
 * the picture of the running print by printer id. It knows no store but the look whether a line still exists (soft leaving).
 * Sizes: block „Druckerbank“ in src/styles/runde/druck.css. The phone draws its printers itself (src/mobile/MDruck.tsx).
 */
export function Druckerbank({ plaetze, wahl, rest, onWahl, onTat, onRest, pflege, trockner = [], onTrockner, bilder, children }: {
  plaetze: Platz[]; wahl?: string; /** printers that found no place */ rest: number; onWahl: (id: string) => void; onTat: (p: Platz) => void; onRest: () => void;
  pflege?: ReadonlyMap<string, Pflegezeile>; trockner?: Trocknerplatz[]; /** `fertig`: the button „Herausgenommen“ */ onTrockner?: (t: Trocknerplatz, fertig: boolean) => void; bilder?: ReadonlyMap<string, string>; children?: ReactNode;
}) {
  const nurLesen = useNurLesen(), n = plaetze.length, eng = n > 3, daneben = n < 3 ? trockner.slice(0, 1) : [], darunter = trockner.slice(daneben.length);
  return (
    <div className="bank">
      <div className={`bank__reihe${eng ? ' bank__reihe--eng' : ''}`} role="group" aria-label="Drucker" data-n={n} data-trockner={daneben.length ? '' : undefined}>
        {plaetze.map((p) => {
          const z = pflege?.get(p.id), bild = p.ton === 'lauf' ? bilder?.get(p.id) : undefined;
          return (
            <div key={p.id} className={`bank__platz${p.id === wahl && n > 1 ? ' on' : ''}`} data-tat={p.tat}>
              <button type="button" className="bank__wahl" aria-pressed={n > 1 ? p.id === wahl : undefined} onClick={() => onWahl(p.id)}
                aria-label={[p.name, p.was, p.pct !== undefined && !p.wort ? `${p.pct} %` : p.wort, p.stand].filter(Boolean).join(', ')} title={`${p.name}: ${p.was}`}>
                <span className="bank__uhr"><Bilduhr p={p} bild={bild} /></span>
                <span className="bank__text">
                  <span className="bank__name"><b className="ellipsis">{p.name}</b>{p.live ? <small title="Fortschritt und Restzeit meldet der Drucker">live</small> : eng && p.wort ? <small>{p.wort}</small> : null}</span>
                  <span className="bank__was">{p.was}</span>
                  <span title={p.stand} className={`bank__stand${p.warn ? ' bank__stand--warn' : ''}`}>{bild && p.pct !== undefined ? `${p.pct} % · ` : ''}{p.stand}</span>
                </span>
              </button>
              <span className="bank__tat"><button type="button" className={`btn btn--sm${p.primary ? ' btn--primary' : ''}${p.tat === 'planen' ? ' btn--ghost' : ''}${p.tat === 'buchen' ? ' druck-oeffnen' : ''}`} disabled={nurLesen && (p.tat === 'start' || p.tat === 'planen')} {...leseGrund(nurLesen && (p.tat === 'start' || p.tat === 'planen'))} onClick={() => onTat(p)} aria-label={`${p.name}: ${p.knopf}`}>
                {p.tat === 'start' ? <IPlay width={12} height={12} /> : p.tat === 'planen' ? <IPlus width={12} height={12} /> : null}{p.tat === 'start' && n > 2 ? (p.knopf.includes('trotzdem') ? 'Trotzdem starten' : 'Start eintragen') : p.knopf}
              </button></span>
              {z ? <Pflege d={p.id} name={p.name} z={z} /> : null}
            </div>
          );
        })}
        {daneben.map((t) => (
          <div key={t.id} className="bank__platz bank__platz--trockner">
            <button type="button" className="bank__wahl" onClick={() => onTrockner?.(t, false)} title={`${t.name}: ${t.was}`} aria-label={[t.name, t.was, t.stand].join(', ')}>
              <span className="bank__uhr"><Druckuhr pct={t.pct ?? 0} ton={t.ton} wort={t.wort} /></span>
              <span className="bank__text"><span className="bank__name"><b className="ellipsis">{t.name}</b></span><span className="bank__was">{t.was}</span><span className={`bank__stand${t.warn ? ' bank__stand--warn' : ''}`}>{t.ton === 'faellig' ? 'ist trocken' : t.stand}</span></span>
            </button>
            {t.ton === 'faellig' ? <span className="bank__tat"><button type="button" className="btn btn--sm" disabled={nurLesen} onClick={() => onTrockner?.(t, true)}><ICheck width={12} height={12} />Herausgenommen</button></span> : null}
            {pflege?.get(t.id) ? <Pflege d={t.id} name={t.name} z={pflege.get(t.id) as Pflegezeile} /> : null}
          </div>
        ))}
      </div>
      {darunter.map((t) => <button key={t.id} type="button" className="bank__zeile" onClick={() => onTrockner?.(t, false)}><b>{t.name}</b><span>{t.was}</span><span className={t.warn ? 'bank__stand--warn' : 'muted'}>{t.stand}</span></button>)}
      {rest ? <button type="button" className="link bank__rest" onClick={onRest}>und {rest === 1 ? 'ein weiterer Drucker' : `${rest} weitere Drucker`}</button> : null}
      {children}
    </div>
  );
}

/** The ring of a printer; with a picture of the print (Bambu cloud) that lies on the dial, and the percentage stands in the line. */
function Bilduhr({ p, bild }: { p: Platz; bild?: string }) {
  const [kaputt, setKaputt] = useState<string>(); const da = bild && kaputt !== bild ? bild : undefined;
  return <>{da ? <img src={da} alt="" onError={() => setKaputt(da)} /> : null}<Druckuhr pct={p.pct ?? 0} ton={p.ton} wort={p.wort} bild={!!da} /></>;
}

/** The next point of maintenance of a device as one line with its tick (also at the foot of the AMS field). Ticking it is undone in the hint. */
export function Pflege({ d, name, z }: { d: string; name: string; z: Pflegezeile }) {
  const nurLesen = useNurLesen(), toggle = useStore((s) => s.toggleMaintenance), openSheet = useStore((s) => s.openSheet);
  return (
    <div {...weich(z.m.id, () => !useStore.getState().devices.some((x) => x.maintenance.some((y) => y.id === z.m.id && !y.done)))} className={`pflege${z.ueber ? ' pflege--ueber' : ''}`}>
      <Check on={false} zu={nurLesen} label={`${name}: ${z.m.title}: als erledigt markieren`} onClick={() => toggle(d, z.m.id)} />
      <button type="button" className="pflege__text" title={`${z.m.title}: Wartung öffnen`} onClick={() => openSheet({ kind: 'geraet', deviceId: d })}><span className="pflege__was">{z.m.title}{z.weitere ? <small> +{z.weitere}</small> : null}</span><span className="pflege__wann">{z.wann}</span></button>
    </div>
  );
}

/** Nozzle, bed and chamber of a printer read from a dial; the number stands beside it, the target is the copper mark (and its title). */
export function Thermometer({ l }: { l: BambuLive }) {
  const uhr = (key: string, wort: string, skala: keyof typeof SKALA, v?: number, ziel?: number, ruht?: boolean) => (v === undefined ? null : (
    <div key={key} className={`thermo${ruht ? ' thermo--ruht' : ''}`} title={ziel ? `${wort}: ${v} °C, Ziel ${ziel} °C` : `${wort}: ${v} °C`}><span className="thermo__uhr"><Zeigerblatt wert={v} ziel={ziel || undefined} {...SKALA[skala]} /></span><span className="thermo__text"><b>{v} °C</b><span>{wort}</span></span></div>
  ));
  const koepfe = l.nozzles && l.nozzles.length > 1 ? [...l.nozzles].sort((a, b) => b.id - a.id) : [];
  const uhren = [...(koepfe.length ? koepfe.map((x) => uhr(`d${x.id}`, x.id === 0 ? 'Düse rechts' : 'Düse links', 'duese', x.temp, x.target, !x.active)) : [uhr('d', 'Düse', 'duese', l.nozzle, l.nozzleTarget)]), uhr('b', 'Bett', 'bett', l.bed, l.bedTarget), uhr('k', 'Kammer', 'kammer', l.chamber)].filter(Boolean);
  return uhren.length ? <div className="thermos">{uhren}</div> : null;
}
