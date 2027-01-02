/**
 * Zwei Bereiche in einer App:
 *  - „Beispiel“ (demo): die Demodaten zum Ausprobieren und Weiterentwickeln, Speicher `3druckwerkbank:v1` (wie bisher).
 *  - „Meine Werkstatt“ (echt): die echten Projekte des Nutzers, eigener Speicher `3druckwerkbank:echt:v1`, startet leer
 *    (auch ohne Geräte: Drucker, AMS, Trockner und Werkzeuge legt der Nutzer selbst an). Nur dieser Bereich wird mit dem Konto synchronisiert.
 * Der Bereich wird beim Laden gelesen; ein Wechsel schreibt den Schlüssel und lädt die Seite neu, damit der Store sauber neu startet.
 */
import { werkstattLeer } from './erstertag.ts';

export type Workspace = 'demo' | 'echt';
const KEY = '3druckwerkbank:bereich';

export const workspace: Workspace = (() => { try { return localStorage.getItem(KEY) === 'echt' ? 'echt' : 'demo'; } catch { return 'demo'; } })();
export const storageName = workspace === 'echt' ? '3druckwerkbank:echt:v1' : '3druckwerkbank:v1';
export const isDemo = workspace === 'demo';

/** The very first start in a fresh browser: the example workshop, nothing stored yet. It stays "open" until the visitor has answered
 *  the one sentence about it (src/ui/Erststart.tsx); a browser that already holds a workshop is never asked. Read here, before the store writes anything. */
const WELCOME = '3druckwerkbank:willkommen';
export const firstStart: boolean = (() => {
  try {
    if (!isDemo) return false;
    const mark = localStorage.getItem(WELCOME); if (mark === 'offen') return true; if (mark !== null) return false;
    if (localStorage.getItem(KEY) !== null || localStorage.getItem('3druckwerkbank:v1') !== null || localStorage.getItem('3druckwerkbank:echt:v1') !== null) return false;
    localStorage.setItem(WELCOME, 'offen'); return true;
  } catch { return false; }
})();
export const markWelcomed = () => { try { localStorage.setItem(WELCOME, '1'); } catch { /* then it is asked again after a reload */ } };

export const WORKSPACE_META: Record<Workspace, { label: string; short: string; hint: string; color: string }> = {
  demo: { label: 'Beispiel-Werkstatt', short: 'Beispiel', hint: 'Beispieldaten zum Ausprobieren. Hier kannst du nichts kaputt machen.', color: '#ffb547' },
  echt: { label: 'Meine Werkstatt', short: 'Meine Werkstatt', hint: 'Deine echten Projekte, Rollen und Drucke. Wird mit deinem Konto synchronisiert, sobald du angemeldet bist.', color: '#4ccf7a' },
};

export function switchWorkspace(w: Workspace) {
  if (w === workspace) return;
  try { localStorage.setItem(KEY, w); } catch { /* ignore */ }
  const hash = w === 'echt' ? '#/start' : window.location.hash || '#/start';
  // (the change usually starts in a sheet, and an open sheet is an entry in the history, src/lib/verlauf.ts: the address replaces
  // that entry instead of adding one behind it, so "back" does not land on an entry of a sheet that is gone)
  try { history.replaceState(null, '', hash); } catch { window.location.hash = hash; }
  window.location.reload();
}

/** Grobe Zahlen des jeweils anderen Bereichs, nur zur Anzeige im Wechsel-Panel. `leer`: the stored workshop holds nothing at all
 *  (it was opened and saved, but has no entry): the sheet says so instead of two noughts (werkstattLeer, src/lib/erstertag.ts). */
export function peekWorkspace(w: Workspace): { projects: number; spools: number; leer: boolean } | null {
  try {
    const raw = localStorage.getItem(w === 'echt' ? '3druckwerkbank:echt:v1' : '3druckwerkbank:v1');
    if (!raw) return null;
    const st = JSON.parse(raw)?.state ?? {};
    return { projects: (st.projects ?? []).filter((p: { deletedAt?: string; archivedAt?: string; isTemplate?: boolean }) => !p.deletedAt && !p.archivedAt).length, spools: (st.spools ?? []).length, leer: werkstattLeer({ ...st, projects: st.projects ?? [] }) };
  } catch { return null; }
}
