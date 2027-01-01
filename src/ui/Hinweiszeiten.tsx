import { useId, useState } from 'react';
import { gueltigeRuhezeit, type Ruhezeit } from '../lib/hinweiszeiten';
import { RUHE_KEY, update, useRuhezeit } from './ruhezeit';
import { Field, Seg } from './Glass';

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
      localStorage.setItem(RUHE_KEY, JSON.stringify(next));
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
