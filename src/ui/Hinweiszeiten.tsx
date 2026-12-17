import { useId, useState, useSyncExternalStore } from 'react';
import { gueltigeRuhezeit, leseRuhezeit, ruheStandard, type Ruhezeit } from '../lib/hinweiszeiten';
import { Field, Seg } from './Glass';

// Only the two clock times and the switch live here. Never copy them into the synced workshop.
const key = '3druckwerkbank:ruhezeit:v1';
function read() {
  try { return leseRuhezeit(localStorage.getItem(key)); } catch { return ruheStandard; }
}
let current = read();
const listeners = new Set<() => void>();
function update(next: Ruhezeit) {
  current = next;
  listeners.forEach(fn => fn());
}
function changed(event: StorageEvent) {
  if (event.key === key || event.key === null) update(read());
}
function subscribe(fn: () => void) {
  if (!listeners.size) window.addEventListener('storage', changed);
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) window.removeEventListener('storage', changed);
  };
}
export const useRuhezeit = () => useSyncExternalStore(subscribe, () => current);

export function Hinweiszeiten() {
  const ruhe = useRuhezeit();
  const [draft, setDraft] = useState<Ruhezeit | null>(null);
  const [temporary, setTemporary] = useState(false);
  const text = useId();
  const value = draft ?? ruhe;
  function choose(next: Ruhezeit) {
    if (!gueltigeRuhezeit(next)) { setDraft(next); return; }
    setDraft(null);
    update(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setTemporary(false);
    } catch { setTemporary(true); }
  }
  return (
    <Field label="Leise Zeiten" className="hinweiszeiten">
      <Seg value={ruhe.aktiv ? 'an' : 'aus'} options={[{ v: 'aus', l: 'Aus' }, { v: 'an', l: 'Ein' }]}
        onChange={v => choose({ ...ruhe, aktiv: v === 'an' })} />
      {ruhe.aktiv && <div className="grid2">
        <label className="col xs">Von
          <input type="time" className="input" value={value.von} aria-invalid={!!draft} aria-describedby={text}
            onChange={e => choose({ ...value, von: e.currentTarget.value })} />
        </label>
        <label className="col xs">Bis
          <input type="time" className="input" value={value.bis} aria-invalid={!!draft} aria-describedby={text}
            onChange={e => choose({ ...value, bis: e.currentTarget.value })} />
        </label>
      </div>}
      <span className="xs muted" id={text} role="status">{draft ?
        'Bitte wähle zwei verschiedene Uhrzeiten. Weiterhin gilt ' + ruhe.von + '–' + ruhe.bis + ' Uhr.' :
        'Nur auf diesem Gerät. In dieser Zeit pausiert die Zahl am Blitz. Alle Hinweise bleiben abrufbar.'}
        {temporary && ' Die Änderung gilt nur bis zum Neuladen.'}</span>
    </Field>
  );
}
