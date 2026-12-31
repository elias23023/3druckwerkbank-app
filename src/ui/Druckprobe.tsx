import { useState } from 'react';
import { Seg } from './Glass';
import { isDemo } from '../lib/workspace';

const examples = {
  druck: { label: 'Druck', title: 'Windlicht · 64 %', note: 'Schicht 128 von 200 · noch 36 Min.', fill: 64 },
  leer: { label: 'AMS', title: 'Rolle leer', note: 'Slot 2 · PLA Eisblau · 0 g übrig', fill: 0 },
  fehler: { label: 'Fehler', title: 'Druck unterbrochen', note: 'Filamentzufuhr blockiert · Schicht 72 von 200', fill: 36 },
  pflege: { label: 'Wartung', title: 'Wartung fällig', note: 'Die nächste Geräteprüfung steht an.', fill: null },
  fertig: { label: 'Fertig', title: 'Windlicht fertig', note: '2 Std. 12 Min. · 46 g PLA · kein Material abgebucht', fill: 100 },
};
type Example = keyof typeof examples;
const options = (Object.keys(examples) as Example[]).map(v => ({ v, l: examples[v].label }));

// Local view only. No account IDs, printer APIs, store actions or persisted state.
export function Druckprobe() {
  const [selected, select] = useState<Example>('druck');
  const current = examples[selected];
  // (round 3, LW-1) the user's own workshop never shows an invented print: this part exists in the example workshop only
  if (!isDemo) return <span className="druckprobe-aus" hidden />;   // (a mark, not nothing: the phone wraps this part in a card of its own, which hides with it - src/styles/runde/kleine.css)
  return <section className="druckprobe">
    <div className="small">Beispieldaten</div>
    <details>
      <summary>Simulation öffnen</summary>
      <div className="col">
        <b className="xs">Simulation · keine Verbindung zum Drucker</b>
        <Seg value={selected} onChange={select} options={options} />
        <div className="col" aria-live="polite">
          <strong>{current.title}</strong>
          <span className="small">{current.note}</span>
          {current.fill !== null && <progress aria-label={selected === 'leer' ? 'Rollenfüllstand' : 'Druckfortschritt'} max={100} value={current.fill} />}
        </div>
      </div>
    </details>
  </section>;
}
