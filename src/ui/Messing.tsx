import { useId, type ReactNode } from 'react';

/**
 * „Messing misst“ (concept B1 of docs/Design-Weiter-2026-12.md, the owner's choice of 13 Dec): the instruments of the workshop,
 * one family with the clock in the gable of the Heute island (src/ui/Inseluhr.tsx): anthracite dial, cream hands, copper mark,
 * a bezel of brass, a pane of glass over it. They show numbers the app has anyway; the number itself always stands as text
 * in or beside the instrument. Brass and dial are a material, the same in both tones, like the painted clock.
 * Nothing moves at rest: ring and hand only go to a new value (src/styles/runde/messing.css).
 */
const rad = (d: number) => (d * Math.PI) / 180;
const pt = (c: number, r: number, deg: number) => [c + r * Math.sin(rad(deg)), c - r * Math.cos(rad(deg))] as const;
const f = (n: number) => Number(n.toFixed(2));
const bogen = (c: number, r: number, a0: number, a1: number) => { const [x0, y0] = pt(c, r, a0), [x1, y1] = pt(c, r, a1); return `M${f(x0)} ${f(y0)}A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} 1 ${f(x1)} ${f(y1)}`; };
const klemm = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function Strich({ c, r1, r2, deg, breit, farbe, deck = 1 }: { c: number; r1: number; r2: number; deg: number; breit: number; farbe: string; deck?: number }) {
  const [x1, y1] = pt(c, r1, deg), [x2, y2] = pt(c, r2, deg);
  return <line x1={f(x1)} y1={f(y1)} x2={f(x2)} y2={f(y2)} stroke={farbe} strokeWidth={breit} strokeLinecap="round" opacity={deck} />;
}

/** The body every instrument shares: brass bezel with a chamfer, dial, shade under the rim; `children` lie on the dial, the glass over all. */
function Leib({ c, w, id, children }: { c: number; w: number; id: string; children: ReactNode }) {
  const R = c - 0.4;
  return (
    <>
      <defs>
        <linearGradient id={`${id}m`} x1=".12" y1="0" x2=".88" y2="1"><stop offset="0" stopColor="#fff2c4" /><stop offset=".2" stopColor="#e6c377" /><stop offset=".47" stopColor="#9f7833" /><stop offset=".66" stopColor="#cfa85d" /><stop offset=".86" stopColor="#6d4f1c" /><stop offset="1" stopColor="#b48c45" /></linearGradient>
        <linearGradient id={`${id}n`} x1=".88" y1="1" x2=".12" y2="0"><stop offset="0" stopColor="#f7e0a2" /><stop offset=".5" stopColor="#8d6828" /><stop offset="1" stopColor="#4c3611" /></linearGradient>
        <radialGradient id={`${id}b`} cx="42%" cy="38%" r="70%"><stop offset="0" stopColor="#30343a" /><stop offset="1" stopColor="#16181b" /></radialGradient>
        <radialGradient id={`${id}g`} cx="30%" cy="22%" r="60%"><stop offset="0" stopColor="#fff" stopOpacity=".17" /><stop offset=".55" stopColor="#fff" stopOpacity=".03" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffd896" /><stop offset="1" stopColor="#f59642" /></linearGradient>
      </defs>
      <circle cx={c} cy={c} r={f(R - 0.3)} fill="none" stroke="#0c0700" strokeOpacity=".55" />
      <circle cx={c} cy={c} r={f(R - 0.6 - w / 2)} fill="none" stroke={`url(#${id}m)`} strokeWidth={w} />
      <circle cx={c} cy={c} r={f(R - 0.95 - w)} fill="none" stroke={`url(#${id}n)`} strokeWidth={f(Math.max(0.9, w * 0.26))} />
      <circle cx={c} cy={c} r={f(R - 1.3 - w)} fill={`url(#${id}b)`} />
      {/* the shade the rim throws on the dial: two thin rings instead of a blur, which every new value would have to draw again */}
      <circle cx={c} cy={c} r={f(R - w - 2)} fill="none" stroke="#000" strokeOpacity=".42" strokeWidth={f(w * 0.3)} /><circle cx={c} cy={c} r={f(R - w - 2 - w * 0.28)} fill="none" stroke="#000" strokeOpacity=".2" strokeWidth={f(w * 0.3)} />
      {children}
      <circle cx={c} cy={c} r={f(R - w - 1.3)} fill={`url(#${id}g)`} />
    </>
  );
}

const useKennung = () => `mi${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

/** The progress of a print: a ring of amber light under glass, a tick every 2 %. `zeile` stands under the number, `wort` in its place
 *  (a printer that is not printing). ton: amber while it runs, full amber with a mark when the result waits, green when it is done. */
export function Druckuhr({ pct, zeile, wort, ton = 'lauf', label, bild }: { pct: number; zeile?: string; wort?: string; ton?: 'lauf' | 'faellig' | 'fertig' | 'ruhe'; label?: string; /** a picture lies over the middle of the dial: no text there */ bild?: boolean }) {
  const id = useKennung(); const c = 64, r = 43.2, U = 2 * Math.PI * r; const p = Math.round(klemm(pct, 0, 100)); const farbe = ton === 'fertig' ? '#62d68c' : `url(#${id}a)`; const an = ton !== 'ruhe' && p > 0;
  return (
    <svg className="mi mi-druckuhr" viewBox="0 0 128 128" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} data-pct={p}>
      <Leib c={c} w={6.6} id={id}>
        {Array.from({ length: 50 }, (_, k) => <Strich key={k} c={c} r1={k % 5 ? 50.2 : 48.4} r2={53} deg={k * 7.2} breit={k % 5 ? 0.6 : 1.2} farbe="#cfc8bc" deck={k % 5 ? 0.55 : 0.95} />)}
        <circle cx={c} cy={c} r={r} fill="none" stroke="#fff" strokeOpacity=".09" strokeWidth="4.8" />
        <g opacity={an ? 1 : 0}>
          <circle className="mi-gang" cx={c} cy={c} r={r} fill="none" stroke={ton === 'fertig' ? '#62d68c' : '#ffac55'} strokeOpacity=".28" strokeWidth="9.5" strokeLinecap="round" strokeDasharray={U} strokeDashoffset={f(U * (1 - p / 100))} transform={`rotate(-90 ${c} ${c})`} />
          <circle className="mi-gang" cx={c} cy={c} r={r} fill="none" stroke={farbe} strokeWidth="4.8" strokeLinecap="round" strokeDasharray={U} strokeDashoffset={f(U * (1 - p / 100))} transform={`rotate(-90 ${c} ${c})`} />
          <g className="mi-gang" style={{ transform: `rotate(${f(p * 3.6)}deg)`, transformOrigin: `${c}px ${c}px` }}><circle cx={c} cy={c - r} r="1.9" fill="#fff6e0" /></g>
        </g>
        <path d={`M${c - 2.6} 8.8h5.2l-2.6 4.4z`} fill="#d0773e" />
        {bild ? null : wort ? <text x={c} y="70" textAnchor="middle" className="mi-wort">{wort}</text> : <text x={c} y={zeile ? 66 : 73} textAnchor="middle" className="mi-zahl">{p}<tspan className="mi-einheit" dx="2.5"> %</tspan></text>}
        {bild || wort || !zeile ? null : zeile.split('\n').map((z, i) => <text key={i} x={c} y={82 + i * 11.5} textAnchor="middle" className="mi-zeile">{z}</text>)}
      </Leib>
    </svg>
  );
}

export interface Zone { von: number; bis: number; farbe: string }
/** A round instrument with a hand over 270 degrees: thermometer, hygrometer. `ziel` is a copper mark at the rim. With `zahl` the
 *  reading stands in the free part of the scale (phone, where the dial is the tile); without it the text beside the dial says it.
 *  A scale starts at 0 unless `min` says otherwise (barometer: no filled arc then, a pressure is a place on the scale and no amount). */
export function Zeigerblatt({ wert, min = 0, max, schritt, lang, ziel, zonen, zahl }: { wert: number; min?: number; max: number; schritt: number; /** every n-th unit gets a long tick */ lang: number; ziel?: number; zonen?: Zone[]; zahl?: string }) {
  const id = useKennung(); const c = 48, w = 4.9; const A = (x: number) => -135 + 270 * klemm((x - min) / (max - min), 0, 1); const n = Math.round((max - min) / schritt); const w1 = klemm(wert, min, max);
  return (
    <svg className="mi mi-zeigerblatt" viewBox="0 0 96 96" aria-hidden="true" data-wert={wert}>
      <Leib c={c} w={w} id={id}>
        {zonen ? zonen.map((z) => <path key={z.von} d={bogen(c, 34.4, A(z.von) + (z.von > min ? 1 : 0), A(z.bis) - (z.bis < max ? 1 : 0))} fill="none" stroke={z.farbe} strokeWidth="6" opacity=".7" />)
          : <><path d={bogen(c, 34.4, -135, 135)} fill="none" stroke="#fff" strokeOpacity=".08" strokeWidth="6" />{min ? null : <path d={bogen(c, 34.4, -135, Math.max(-134, A(w1)))} fill="none" stroke={`url(#${id}a)`} strokeWidth="6" opacity={f(0.35 + 0.5 * (w1 / max))} />}</>}
        {Array.from({ length: n + 1 }, (_, k) => { const x = min + k * schritt, gross = Math.round(x) % lang === 0; return <Strich key={k} c={c} r1={gross ? 30.4 : 33.4} r2={37.4} deg={A(x)} breit={gross ? 1.7 : 0.8} farbe={!zonen && !min && x <= w1 ? '#fff3dc' : '#cfc8bc'} deck={gross ? 0.95 : 0.6} />; })}
        {ziel ? <><Strich c={c} r1={29} r2={39.6} deg={A(ziel)} breit={5} farbe="#2a1404" deck={0.7} /><Strich c={c} r1={29} r2={39.6} deg={A(ziel)} breit={2.8} farbe="#ef8f4e" /></> : null}
        <g className="mi-gang" style={{ transform: `rotate(${f(A(w1))}deg)`, transformOrigin: `${c}px ${c}px` }}>
          <rect x={c - 0.6} y={c - 29.4} width="3" height="38" rx="1.5" fill="#000" opacity=".35" /><rect x={c - 1.5} y={c - 31} width="3" height="38.6" rx="1.5" fill="#f4efe6" />
        </g>
        <circle cx={c} cy={c} r="4.4" fill="#d0773e" /><circle cx={c} cy={c} r="1.5" fill="#2a2a2a" />
        {zahl ? <text x={c} y="80" textAnchor="middle" className="mi-wert">{zahl}</text> : null}
      </Leib>
    </svg>
  );
}

/** The scales of a printer (°C). Fixed, so that the same temperature always stands at the same place of the dial. */
export const SKALA = { duese: { max: 320, schritt: 20, lang: 80 }, bett: { max: 120, schritt: 10, lang: 40 }, kammer: { max: 60, schritt: 5, lang: 20 } } as const;

/** What the air in the AMS means for the filament lying in it. The limits are a rule of thumb of this app, not a value of Bambu. */
export const feuchteWort = (v: number): { wort: string; pill: string } => (v <= 20 ? { wort: 'trocken', pill: 'pill--ok' } : v <= 40 ? { wort: 'geht noch', pill: 'pill--warn' } : { wort: 'feucht', pill: 'pill--bad' });
const FEUCHTE: Zone[] = [{ von: 0, bis: 20, farbe: '#62d68c' }, { von: 20, bis: 40, farbe: '#ffc46e' }, { von: 40, bis: 100, farbe: '#ff7a66' }];
/** The hygrometer of an AMS alone, where the text beside it is laid out by the field (src/ui/AmsFeld.tsx). */
export const Hygrometer = ({ wert }: { wert: number }) => <Zeigerblatt wert={wert} max={100} schritt={10} lang={50} zonen={FEUCHTE} />;
/** The climate of an AMS: hygrometer, reading, word, temperature. */
export function AmsKlima({ name, feuchte, temp, trocknet }: { name?: string | null; feuchte: number; temp?: number; /** the unit is drying: how long it still takes, said in place of the word */ trocknet?: string }) {
  const w = feuchteWort(feuchte);
  return (
    <div className="mi-klima">
      <div className="mi-dial"><Hygrometer wert={feuchte} /></div>
      <div className="mi-klima__t"><span className="xs muted">{name ? `${name} · Feuchte` : 'Feuchte'}</span><b>{feuchte} %</b></div>
      {trocknet ? <span className="pill xs">trocknet noch {trocknet}</span> : <span className={`pill xs ${w.pill}`} title="Faustregel dieser App: bis 20 % trocken, bis 40 % geht noch, darüber feucht">{w.wort}</span>}
      {temp === undefined ? null : <div className="mi-klima__t mi-klima__t--r"><span className="xs muted">im AMS</span><b>{temp} °C</b></div>}
    </div>
  );
}

// ---- the instruments of the weather (field "Jetzt", src/worlds/Wetter.tsx) ----
const ROSE: [string, number][] = [['N', 0], ['O', 90], ['S', 180], ['W', 270]];
/** Which way the wind comes from: a vane over a compass card points INTO the wind, as on a roof. Speed and words stand beside it.
 *  Calm air has no direction: the vane is drawn pale. */
export function Windrose({ aus, ruhig }: { /** degrees, 0 = north, 90 = east */ aus: number; ruhig?: boolean }) {
  const id = useKennung(), c = 48;
  return (
    <svg className="mi mi-windrose" viewBox="0 0 96 96" aria-hidden="true" data-aus={Math.round(aus)}>
      <Leib c={c} w={4.9} id={id}>
        {Array.from({ length: 32 }, (_, k) => (k % 8 ? <Strich key={k} c={c} r1={k % 4 ? 35 : 33} r2={37.6} deg={k * 11.25} breit={k % 4 ? 0.8 : 1.5} farbe="#cfc8bc" deck={k % 4 ? 0.55 : 0.9} /> : null))}
        {ROSE.map(([t, deg]) => { const [x, y] = pt(c, 32.4, deg); return <text key={t} x={f(x)} y={f(y + 4.1)} textAnchor="middle" className="mi-rose" fill={t === 'N' ? '#ffc9a3' : '#ece6da'}>{t}</text>; })}
        <g className="mi-gang" opacity={ruhig ? 0.4 : 1} style={{ transform: `rotate(${f(aus)}deg)`, transformOrigin: `${c}px ${c}px` }}>
          <path d={`M${c} ${c - 24.5}l5.4 11.5h-3.6v20.5l5.2 6.5v6.5l-7-4.6-7 4.6v-6.5l5.2-6.5v-20.5h-3.6z`} fill="#000" opacity=".35" transform="translate(1.1 1.3)" />
          <path d={`M${c} ${c - 24.5}l5.4 11.5h-3.6v20.5l5.2 6.5v6.5l-7-4.6-7 4.6v-6.5l5.2-6.5v-20.5h-3.6z`} fill={`url(#${id}a)`} stroke="#5a2c08" strokeWidth=".5" strokeLinejoin="round" />
        </g>
        <circle cx={c} cy={c} r="3" fill="#f4efe6" /><circle cx={c} cy={c} r="1.2" fill="#2a2a2a" />
      </Leib>
    </svg>
  );
}
/** The scale of the barometer for a place: 60 hPa around what is usual there (a mountain has 850 hPa, the sea 1013), in steps of ten,
 *  so it stays the same for days and the hand moves, not the scale. */
export function barometerSkala(werte: readonly number[]): { min: number; max: number; schritt: number; lang: number } {
  const w = werte.filter((x) => Number.isFinite(x)), mitte = Math.round((w.length ? w.reduce((a, b) => a + b, 0) / w.length : 1013) / 10) * 10;
  return { min: mitte - 30, max: mitte + 30, schritt: 5, lang: 10 };
}
/** What the air outside does to filament and skin, the green part where a workshop feels well. A rule of thumb of this app. */
const DRAUSSEN: Zone[] = [{ von: 0, bis: 30, farbe: '#ffc46e' }, { von: 30, bis: 65, farbe: '#62d68c' }, { von: 65, bis: 100, farbe: '#7cb8ee' }];
export const Feuchteuhr = ({ wert }: { wert: number }) => <Zeigerblatt wert={wert} max={100} schritt={10} lang={50} zonen={DRAUSSEN} />;
