import { useState } from 'react';
import { fmtGrams, mehr } from '../lib/format';
import { MATERIALWERTE, RAT, fuerZweck, rat, vonMaterial, zweckFuer, type Zweck } from '../lib/materialrat';
import { imRegal, materialfarbe } from '../lib/rollensuche';
import { availableGrams, useStore } from '../store';
import { FILAMENT_CATALOG } from '../lib/tabellen';
import { Rollenfront } from './Filamentrolle';
import { ISpool } from './Icons';
import { Sheet } from './Sheet';

const punkte = (n: number) => '●'.repeat(n) + '○'.repeat(5 - n);
/** The spools of the workshop of one material, as faces; a tap names one (opens it, or takes it for the print that is planned). */
function ImRegal({ m, zweck, onRolle, wort }: { m: string; zweck: Zweck; onRolle: (id: string) => void; wort: string }) {
  const rollen = fuerZweck(imRegal(useStore((s) => s.spools)), m, zweck).filter((s) => s.remainingGrams >= 0.5).sort((a, b) => availableGrams(b) - availableGrams(a));
  if (!rollen.length) return <span className="mr-regal muted">nicht im Regal</span>;
  return <span className="mr-regal">
    {rollen.slice(0, 5).map((s) => <button key={s.id} type="button" className="mr-rolle" data-lesen="frei" title={`${s.label}, ${fmtGrams(availableGrams(s))} frei`} aria-label={`${s.label}, ${fmtGrams(availableGrams(s))} frei: ${wort}`} onClick={() => onRolle(s.id)}><Rollenfront spool={s} /></button>)}
    <span className="muted">{mehr(rollen.length, 'Rolle', 'Rollen')}, {fmtGrams(rollen.reduce((a, s) => a + availableGrams(s), 0))} frei</span>
  </span>;
}

/** The purpose is chosen, the answer stands below with the spools that are there. The place keeps its height, so nothing jumps with the choice. */
export function Materialrat({ start, onRolle, rolleWort }: { start?: Zweck; onRolle: (id: string) => void; /** what a tap on a spool does */ rolleWort: string }) {
  const [z, setZ] = useState<Zweck>(start ?? 'draussen'); const r = rat(z);
  return <div className="mr">
    <div className="pills" role="group" aria-label="Wofür?" data-lesen="frei">{RAT.map((x) => <button key={x.zweck} type="button" aria-pressed={x.zweck === z} className={`pill${x.zweck === z ? ' pill--on' : ''}`} onClick={() => setZ(x.zweck)}>{x.wort}</button>)}</div>
    <div className="mr-antwort" aria-live="polite">
      {r.vorsicht ? <p className="mr-vorsicht">{r.vorsicht}</p> : null}
      {r.gut.map((g, i) => <div key={g.m} className={`mr-zeile${i === 0 ? ' mr-zeile--erste' : ''}`}>
        <b className="mr-name"><i style={{ background: materialfarbe(g.m) }} aria-hidden="true" />{g.m}</b>
        <span className="mr-warum">{g.warum}</span>
        <ImRegal m={g.m} zweck={z} onRolle={onRolle} wort={rolleWort} />
      </div>)}
      {r.nicht ? <p className="mr-nicht muted">{r.nicht.satz ?? `Nicht: ${r.nicht.m} ${r.nicht.warum}`}.</p> : null}
    </div>
  </div>;
}

/** In the form that plans a print, under its spool: the same answer folded, a tap takes the spool. When the place of use speaks against the chosen material, the fold says so. */
export function Materialfalte({ projekt, material, onRolle }: { projekt: { areas: readonly string[] }; material?: string; onRolle: (id: string) => void }) {
  const z = zweckFuer(projekt), nicht = z ? rat(z).nicht : undefined, schlecht = !!material && !!nicht && vonMaterial([{ material }], nicht.m).length > 0;
  return <details className="mr-tafel mr-falte"><summary className={schlecht ? 'ek-warm' : undefined}>{schlecht && z ? `${rat(z).wort}: ${nicht!.m} ${nicht!.warum}` : 'Welches Material wofür?'}</summary><Materialrat start={z} onRolle={onRolle} rolleWort="für diesen Druck nehmen" /></details>;
}

/** The sheet: the answer by purpose, below it all values side by side (folded: one looks at them twice a year). */
export function MaterialratSheet({ zweck }: { zweck?: Zweck }) {
  const closeSheet = useStore((s) => s.closeSheet), openSheet = useStore((s) => s.openSheet);
  return <Sheet title="Welches Material wofür?" icon={<ISpool />} onClose={closeSheet}>
    <Materialrat start={zweck} onRolle={(id) => openSheet({ kind: 'spule', spoolId: id })} rolleWort="Rolle öffnen" />
    <details className="mr-tafel"><summary>Alle Werte nebeneinander</summary>
      <div className="mr-roll"><table className="tbl"><thead><tr><th>Material</th><th>Düse</th><th>Bett</th><th>Weich ab</th><th>Fest</th><th>Biegsam</th><th>Wetter</th></tr></thead><tbody>
        {Object.entries(MATERIALWERTE).map(([m, w]) => <tr key={m}><td><b>{m}</b></td><td>{w.duese}</td><td>{w.bett}</td><td>etwa {w.weich} °C</td>{[w.fest, w.biegsam, w.wetter].map((n, i) => <td key={i} aria-label={`${n} von 5`}>{punkte(n)}</td>)}</tr>)}
      </tbody></table></div>
    </details>
    <details className="mr-tafel"><summary>Produkte aus dem Katalog</summary>
      <div className="mr-roll"><table className="tbl"><thead><tr><th>Produkt</th><th>Düse °C</th><th>Bett °C</th><th>Trocknung</th></tr></thead><tbody>
        {FILAMENT_CATALOG.map((f) => <tr key={f.product}><td>{f.product}</td><td>{f.nozzle}</td><td>{f.bed}</td><td>{f.dry}</td></tr>)}
      </tbody></table></div>
    </details>
    <p className="xs muted">Richtwerte. Es gilt, was auf deiner Rolle steht.</p>
  </Sheet>;
}
