import { useCallback, useEffect, useRef, useState } from 'react';
import { aktuelleWerkstatt, liveMode, useAuthUser as currentAccount } from '../lib/cloud';
import { isDemo } from '../lib/workspace';
import { journalDraftKey, useStore } from '../store';

/** Project ids can also come from a backup imported in a different account or workshop. */
export function tagebuchSchluessel(pid: string, uid: number | undefined, demo: boolean, node: boolean) {
  if (demo) return journalDraftKey(pid);
  if (!node) return journalDraftKey(pid, uid ? 'konto:' + uid : 'lokal');
  if (!uid) return null;
  const wid = aktuelleWerkstatt(uid);
  return wid ? journalDraftKey(pid, 'konto:' + uid + ':' + wid) : null;
}

export function aktuellerTagebuchSchluessel(pid: string) {
  return tagebuchSchluessel(pid, currentAccount()?.id, isDemo, liveMode);
}

/** Mount the editor with key={projectId}. Only flush to the workshop after a pause or before leaving. */
export function useProjektEntwurf(projectId: string, key: string) {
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

  function blur() {
    flush();
    setEdit(null);
  }

  function submit(write: (text: string) => void) {
    const value = text.trim();
    if (!value) return;
    clearTimeout(timer.current);
    pending.current = null;
    write(value);
    setEdit(null);
  }

  return { text, change, blur, submit };
}
