import { Component, type ReactNode } from 'react';
import { tagText } from '../lib/termin';
import { storageName } from '../lib/workspace';

/** What belongs to the sync of a workspace and must go before its store does (only „Meine Werkstatt“ is synced). */
export const recordsOf = (store: string): string[] => (store === '3druckwerkbank:echt:v1' ? ['3druckwerkbank:live', '3druckwerkbank:cloud', ...leftBehind()] : []);
/** What closed windows had not sent yet (src/lib/abgleichNotiz.ts): laid in at the next start, it could bring back the very entry the page stumbled over. */
const leftBehind = () => { try { return Object.keys(localStorage).filter((k) => k.startsWith('3druckwerkbank:offen:')); } catch { return []; } };

/** src/store.ts listens: write now what still waits. (An event, not an import: this page must also stand when the store itself does not load.) */
const FLUSH = 'wb:sichern';

/** Fängt Darstellungsfehler ab, damit nie nur eine leere Seite bleibt: Daten sichern, neu laden oder den Bereich zurücksetzen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('3Druckwerkbank:', error); }
  exportRaw = () => {
    try {
      window.dispatchEvent(new Event(FLUSH)); // (a large workshop is written a moment later than it changes: what still waits first)
      const raw = localStorage.getItem(storageName) ?? '{}';
      const state = JSON.parse(raw).state ?? {};
      const blob = new Blob([JSON.stringify({ version: 1, ...state, ui: undefined, weather: undefined }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `3druckwerkbank-sicherung-${tagText(new Date())}.json`; a.click();
    } catch { alert('Die Daten konnten nicht gelesen werden.'); }
  };
  reset = () => {
    if (!confirm('Die Kopie in diesem Browser wirklich entfernen? Was im Konto liegt, bleibt dort und wird neu geladen. Ohne Konto ist danach alles weg: vorher die Daten sichern.')) return;
    window.dispatchEvent(new Event(FLUSH));
    try { localStorage.setItem(`${storageName}:defekt`, localStorage.getItem(storageName) ?? ''); } catch { /* voller Speicher: dann ohne Kopie */ }
    // The record of the sync goes FIRST: with it still there, an empty workshop looks like "everything was deleted here", and the next start
    // sent these deletions to the account, for every member. Without it this browser starts like a new one and loads what the account has.
    try { for (const k of recordsOf(storageName)) localStorage.removeItem(k); if (recordsOf(storageName).some((k) => localStorage.getItem(k) !== null)) return; localStorage.removeItem(storageName); } catch { return; /* never the workshop without its record */ }
    Storage.prototype.setItem = () => { /* leaving: the store and the sync still run behind this page and would write their copy back before it is gone */ };
    location.hash = '#/start'; location.reload();
  };
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash">
        <div className="crash__box">
          <h1>Da ist etwas schiefgelaufen</h1>
          <p>Die Werkstatt konnte nicht dargestellt werden. Deine Daten sind noch im Browser gespeichert.</p>
          <div className="crash__row">
            <button onClick={() => { location.hash = '#/start'; location.reload(); }}>Neu laden</button>
            <button onClick={this.exportRaw}>Daten sichern (JSON)</button>
            <button onClick={this.reset}>Bereich zurücksetzen</button>
          </div>
          <pre>{String(this.state.error.message || this.state.error)}</pre>
        </div>
      </div>
    );
  }
}
