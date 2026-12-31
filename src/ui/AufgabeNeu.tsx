import { useRef, useState } from 'react';
import { useStore } from '../store';
import { useNurLesen, leseGrund } from './Lesen';
import { IPlus } from './Icons';

/** The one line that takes a new task for today, without a project (a project's tasks are written in the project).
 *  Heute shows it at the foot of the task panel, the phone in its card; the search focuses it by `.heute-neu .input`. */
export function AufgabeNeu({ fertig, wort }: { /** the task stands: the phone's sheet „Neu“ closes with it */ fertig?: (titel: string) => void; /** the words live outside: „Neu“ hands them to the form of a tile */ wort?: [string, (text: string) => void] } = {}) {
  const eigen = useState(''), [text, setText] = wort ?? eigen, zeile = useRef<HTMLDivElement>(null);
  // the new row stands above this line and pushes it down, on the phone behind the keyboard: the next word would be typed blind
  const halt = () => { if (fertig) return; requestAnimationFrame(() => { const el = zeile.current; if (el?.contains(document.activeElement)) el.scrollIntoView({ block: 'nearest' }); }); };
  const nurLesen = useNurLesen();   // (a member who only reads: the line says so before anything is typed, ./Lesen.tsx)
  const add = () => { const title = text.trim(); if (!title) return; const vor = useStore.getState().tasks; useStore.getState().addTask({ title, kind: 'allgemein' }); if (useStore.getState().tasks !== vor) { setText(''); fertig?.(title); halt(); } };   // (a reader's task is stopped by the guard of the store: the words stay in the line)
  return (
    <div className="heute-neu" ref={zeile}>
      <input className="input" aria-label="Neue Aufgabe" placeholder={nurLesen ? 'Nur lesen: Aufgaben legen Eigentümer und Bearbeiter an' : 'Aufgabe hinzufügen …'} readOnly={nurLesen} {...leseGrund(nurLesen)} value={text} enterKeyHint="done" maxLength={160}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.repeat) return; e.preventDefault(); add(); }} />
      <button type="button" className="btn btn--icon btn--sm" title="Aufgabe hinzufügen" aria-label="Aufgabe hinzufügen" disabled={!text.trim()} onClick={add}><IPlus width={14} height={14} aria-hidden /></button>
    </div>
  );
}
