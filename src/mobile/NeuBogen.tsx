// What the round "+" beside the bar opens: everything one enters while standing in the workshop, one tap away from every page.
import { useState } from 'react';
import { useStore } from '../store';
import { Sheet } from '../ui/Sheet';
import { AufgabeNeu } from '../ui/AufgabeNeu';
import { Rollenfront } from '../ui/Filamentrolle';
import { imRegal, restWort, rollenordnung } from '../lib/rollensuche';
import { fachVon } from '../lib/rollenort';
import { fmtGrams } from '../lib/format';
import { IPlus, IFile, IFlag, IPrinter, ICal, ISpool, IArrowL } from '../ui/Icons';
import { nutztRolle } from '../lib/druckteile.ts';
import { Dateiwahl } from '../ui/Druckdatei';

let liegt = '';   // words typed before „Verbrauch“ was tapped: a spool has no name to give them to, so they wait here for the next „Neu“
export function NeuSheet() {
  const s = useStore(), [rollen, setRollen] = useState(false);
  const [wort, setWort] = useState(liegt), schreib = (x: string) => { liegt = ''; setWort(x); }, titel = wort.trim() || undefined;
  const spools = rollenordnung(imRegal(s.spools), 'material'), imFach = (id: string) => s.prints.some((p) => p.status === 'läuft' && nutztRolle(p, id)) ? 0 : fachVon(id, s.devices) ? 1 : 2;
  const nahe = spools.map((x, i) => ({ x, i, r: imFach(x.id) })).sort((a, b) => a.r - b.r || a.i - b.i).map((y) => y.x);   // (the spools in the machines first: one of them it usually is)
  const drucker = s.devices.some((d) => d.kind === 'drucker');
  if (rollen) return (
    <Sheet title="Von welcher Rolle?" icon={<ISpool />} onClose={s.closeSheet} sofort foot={<button className="btn btn--ghost" onClick={() => setRollen(false)}><IArrowL width={14} height={14} aria-hidden /> Zurück</button>}>
      <div className="m-neu-rollen">{nahe.map((x) => <button key={x.id} type="button" className="m-fach" aria-label={`${x.label}, ${restWort(x, fmtGrams)}`} onClick={() => { liegt = wort; s.openSheet({ kind: 'spule', spoolId: x.id }); }}><Rollenfront spool={x} /><b>{x.label}</b><span>{restWort(x, fmtGrams)}</span></button>)}</div>
    </Sheet>
  );
  return (
    <Sheet title="Neu" icon={<IPlus />} onClose={s.closeSheet} foot={<button className="btn btn--ghost" onClick={s.closeSheet}>Abbrechen</button>}>
      <AufgabeNeu wort={[wort, schreib]} fertig={(titel) => { s.closeSheet(); s.toast(`„${titel}“ steht bei den Aufgaben`); }} />
      <div className="m-neu">
        <button type="button" className="glass m-kachel" onClick={() => s.openSheet({ kind: 'projektForm', titel })}><IFlag /><b>Projekt</b><span>oder nur eine Idee</span></button>
        <button type="button" className="glass m-kachel" onClick={() => s.openSheet({ kind: 'neuerDruck', titel })}><IPrinter /><b>Druck</b><span>planen, nachtragen</span></button>
        <button type="button" className="glass m-kachel" onClick={() => s.openSheet({ kind: 'termin', titel })}><ICal /><b>Termin</b><span>oder Erinnerung</span></button>
        {/* (no spool on the shelf: nothing to book from, so the tile leads to the first one instead of standing there locked) */}
        {spools.length ? <button type="button" className="glass m-kachel" onClick={() => setRollen(true)}><ISpool /><b>Verbrauch</b><span>von einer Rolle</span></button>
          : <button type="button" className="glass m-kachel" onClick={() => { liegt = wort; s.openSheet({ kind: 'spule' }); }}><ISpool /><b>Rolle</b><span>{s.spools.length ? 'neue anlegen' : 'die erste anlegen'}</span></button>}
      </div>
      {/* (without a printer a file is not asked for: "Druck planen" says first that a printer is missing. The hidden button stands where the file field stands, so the row looks and takes the focus as it does with one) */}
      <label className="druckdatei druckdatei--leer m-neu-datei"><IFile aria-hidden /><span className="druckdatei__text"><b>Druckdatei öffnen</b><span>{drucker ? 'Füllt einen Druck von selbst aus.' : 'Braucht zuerst einen Drucker.'}</span></span>
        {drucker ? <Dateiwahl onDatei={(datei) => s.openSheet({ kind: 'neuerDruck', titel, datei })} /> : <button type="button" className="datei-leise" aria-label="Druckdatei öffnen: braucht zuerst einen Drucker" onClick={() => s.openSheet({ kind: 'neuerDruck', titel })} />}</label>
    </Sheet>
  );
}
