import { useStore } from '../store';
import { flushSync, saveWarning } from '../lib/cloud';
import { applyUpdate, useUpdateReady } from '../lib/pwa';

function canReload() {
  const state = useStore.getState();
  const reason = state.ui.sheet || state.ui.commandOpen ? 'Bitte schließe zuerst das offene Fenster.' : saveWarning();
  if (reason) state.toast('Update wartet. ' + reason);
  return !reason;
}
async function requestUpdate() {
  if (useStore.getState().ui.sheet || useStore.getState().ui.commandOpen) { canReload(); return; }
  await flushSync();
  applyUpdate(canReload);
}

/** Kurzer Hinweis am unteren Rand; nach dem Löschen oder Abbrechen mit „Rückgängig“. Ohne anderen Hinweis: „Neue Version“, wenn ein neuerer Stand der App bereitliegt.
 *  key per toast: a new toast is a new element, so the old one is really removed and (Wasser-Look) leaves softly as an inert copy under the new one (wasser.js, option "toasts"). */
export function Toast() {
  const toast = useStore((s) => s.ui.toast); const undo = useStore((s) => s.undo);
  const update = useUpdateReady();
  if (!toast) return update ? <div key="update" className="glass glass--strong toast" role="status"><span>Neue Version verfügbar</span><button className="toast__undo" onClick={requestUpdate}>Neu laden</button></div> : null;
  return <div key={toast.id} className="glass glass--strong toast" role="status"><span>{toast.text}</span>{toast.undo ? <button className="toast__undo" onClick={undo}>Rückgängig</button> : null}</div>;
}
