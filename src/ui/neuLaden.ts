import { flushSync, saveWarning } from '../lib/cloud';
import { applyUpdate } from '../lib/pwa';
import { useStore } from '../store';

const darf = (leer: boolean) => () => {
  const state = useStore.getState();
  const reason = !leer && (state.ui.sheet || state.ui.commandOpen) ? 'Bitte schließe zuerst das offene Fenster.' : saveWarning();
  if (reason) state.toast('Update wartet. ' + reason);
  return !reason;
};
/** „Neu laden“: first what is not in the account yet, then the new build. `leer`: what stands open is empty because its own file is missing, nothing is typed in it. */
export async function neuLaden(leer = false) {
  const check = darf(leer);
  if (!leer && (useStore.getState().ui.sheet || useStore.getState().ui.commandOpen)) { check(); return; }
  await flushSync();
  applyUpdate(check);
}
