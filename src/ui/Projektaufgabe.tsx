import { taskDraftKey, useStore } from '../store';
import { IPlus } from './Icons';
import { useProjektEntwurf } from './useProjektEntwurf';
import { useNurLesen, leseGrund } from './Lesen';

export function Projektaufgabe({ projectId }: { projectId: string }) {
  const key = taskDraftKey(projectId);
  const { text, change, blur, submit } = useProjektEntwurf(projectId, key);
  const add = () => submit(title => useStore.getState().addTask({ projectId, title, kind: 'allgemein' }, key));
  const nurLesen = useNurLesen();   // (a member who only reads: the line says so before anything is typed)

  return (
    <div className="projektaufgabe" data-sofort>
      <input className="input" aria-label="Neue Projektaufgabe" placeholder={nurLesen ? 'Nur lesen: Aufgaben legen Eigentümer und Bearbeiter an' : 'Aufgabe hinzufügen …'} readOnly={nurLesen} {...leseGrund(nurLesen)}
        value={text} enterKeyHint="done" onChange={event => change(event.target.value)}
        onBlur={blur}
        onKeyDown={event => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.repeat) return;
          event.preventDefault();
          add();
        }} />
      <button type="button" className="btn btn--icon" title="Aufgabe hinzufügen" aria-label="Aufgabe hinzufügen"
        disabled={!text.trim()} onClick={add}>
        <IPlus aria-hidden />
      </button>
    </div>
  );
}
