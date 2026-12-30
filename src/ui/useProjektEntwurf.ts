import { useCallback, useEffect, useRef, useState } from 'react';
import { accountPending, aktuelleWerkstatt, useAuthUser as currentAccount } from '../lib/cloud';
import { isDemo } from '../lib/workspace';
import { journalDraftKey, useStore } from '../store';

/**
 * Project ids can also come from a backup imported in a different account or workshop, so a draft belongs to the account and
 * the workshop it was typed in. Nobody signed in: the workshop lies in this browser only and so does the draft ('lokal';
 * without it "Meine Werkstatt" without an account could not write into its diary at all). `wartet`: an account is known here
 * and may still arrive (the server has not answered yet, or is away): no key yet, as for a workshop that is not confirmed.
 */
export function tagebuchSchluessel(pid: string, uid: number | undefined, demo: boolean, wartet = false) {
  if (demo) return journalDraftKey(pid);
  if (!uid) return wartet ? null : journalDraftKey(pid, 'lokal');
  const wid = aktuelleWerkstatt(uid);
  return wid ? journalDraftKey(pid, 'konto:' + uid + ':' + wid) : null;
}

export function aktuellerTagebuchSchluessel(pid: string) {
  return tagebuchSchluessel(pid, currentAccount()?.id, isDemo, accountPending());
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
