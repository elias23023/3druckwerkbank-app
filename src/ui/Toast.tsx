import { useStore } from '../store';
import { flushSync, saveWarning } from '../lib/cloud';
import { applyUpdate, useUpdateReady } from '../lib/pwa';
import { IRefresh } from './Icons';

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
  if (!toast && !update) return null;
  return (
    <div key={toast?.id ?? 'update'} className="glass glass--strong toast" role="status">
      <span>{toast?.text ?? 'Neue Version verfügbar'}</span>
      {!toast ? (
        <button className="btn btn--sm toast__undo" onClick={requestUpdate}>
          <IRefresh width={15} height={15} aria-hidden /> <span>Neu laden</span>
        </button>
      ) : toast.undo ? <button className="btn btn--sm toast__undo" onClick={undo}><span>Rückgängig</span></button> : null}
    </div>
  );
}
