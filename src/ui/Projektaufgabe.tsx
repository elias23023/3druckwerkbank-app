import { useCallback, useEffect, useRef, useState } from 'react';
import { taskDraftKey, useStore } from '../store';
import { IPlus } from './Icons';

/** Project page and detail sheet share one local draft. Typing must not serialize the workshop on every key. */
export function Projektaufgabe({ projectId }: { projectId: string }) {
  const key = taskDraftKey(projectId);
  const saved = useStore(s => s.ui.drafts[key]);
  const [edit, setEdit] = useState<string | null>(null);
  const text = edit ?? (typeof saved === 'string' ? saved : '');
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const value = pending.current;
    pending.current = null;
    if (value === null) return;
    const state = useStore.getState();
    if (!state.projects.some(p => p.id === projectId)) return;
    if (value.trim()) state.setDraft(key, value);
    else if (key in state.ui.drafts) state.clearDraft(key);
  }, [key, projectId]);

  useEffect(() => {
    const hide = () => { if (document.hidden) flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', hide);
      flush();
    };
  }, [flush]);

  function change(value: string) {
    setEdit(value);
    pending.current = value;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 400);
  }

  function add() {
    const title = text.trim();
    if (!title) return;
    clearTimeout(timer.current);
    pending.current = null;
    useStore.getState().addTask({ projectId, title, kind: 'allgemein' }, key);
    setEdit(null);
  }

  return (
    <div className="projektaufgabe" data-sofort>
      <input className="input" aria-label="Neue Projektaufgabe" placeholder="Aufgabe hinzufügen …"
        value={text} enterKeyHint="done" onChange={event => change(event.target.value)}
        onBlur={() => { flush(); setEdit(null); }}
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
