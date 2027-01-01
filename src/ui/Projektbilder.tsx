import { useState } from 'react';
import { legeFotoAb } from '../forms/dateiAblegen';
import { fmtDate } from '../lib/format';
import { bilderVon } from '../lib/projektmappe';
import { useStore } from '../store';
import type { Project } from '../types';
import { IPlus } from './Icons';
import { haltLeser } from './Lesen';

/** "+ Bild": a label drawn as a button around the hidden file field (the keyboard reaches it). The picture is laid down by
 *  legeFotoAb itself, not by the hook of the project sheet: that import brought the whole sheet and the 3D view into this world. */
export function BildNeu({ p, className }: { p: Project; className: string }) {
  const addPhoto = (file: File) => legeFotoAb(p.id, file);
  return (
    <label className={className} title="Foto hinzufügen"><IPlus aria-hidden />Bild
      <input type="file" accept="image/*" className="datei-leise" aria-label="Foto hinzufügen" onClick={haltLeser} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.click(); } }}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) addPhoto(f); e.currentTarget.value = ''; }} />
    </label>
  );
}

const MARKEN = 5;   // small pictures under the large one

/** The pictures of the project on the desktop: one LARGE, the thing itself, the others small under it (a click makes one large). */
export function Projektbilder({ p }: { p: Project }) {
  const openSheet = useStore((s) => s.openSheet), bilder = bilderVon(p);
  const [wahl, setWahl] = useState<string>();
  const gross = bilder.find((f) => f.id === wahl) ?? bilder[0]; if (!gross) return null;
  // (more pictures than places: the row ends with "+7", which leads to all of them)
  const rest = bilder.length > MARKEN ? bilder.length - (MARKEN - 1) : 0, klein = bilder.slice(0, rest ? MARKEN - 1 : MARKEN);
  const alle = () => openSheet({ kind: 'projektDetail', projectId: p.id, tab: 'dateien' });
  return (
    <>
      <button type="button" className="pbild" onClick={alle} title={`${gross.name} · ${fmtDate(gross.createdAt)}`} aria-label={`Bild ${gross.name}, alle Bilder und Dateien öffnen`}><img src={gross.dataUrl} alt="" decoding="async" /></button>
      {bilder.length > 1 ? <div className="pbilder" role="group" aria-label="Weitere Bilder">
        {klein.map((f) => <button key={f.id} type="button" className={`thumb${f.id === gross.id ? ' on' : ''}`} aria-pressed={f.id === gross.id} aria-label={f.name} title={f.name} onClick={() => setWahl(f.id)}><img src={f.dataUrl} alt="" loading="lazy" decoding="async" /></button>)}
        {rest ? <button type="button" className="thumb pbilder__mehr" onClick={alle} aria-label={`${rest} weitere Bilder`}>+{rest}</button> : null}
      </div> : null}
    </>
  );
}
