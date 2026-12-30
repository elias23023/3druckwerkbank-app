/**
 * "Tastenschilder": while Alt is held alone for a moment, the root carries `data-tasten` and the key caps of the dock show
 * (src/styles/runde/suche.css). The keys 0 to 6 worked all along, only a tooltip named them. Alt with another key is a command of the browser:
 * then nothing shows. Nothing is swallowed: the browser keeps its own use of the key.
 */
export const HALTEN_MS = 250;
export function tastenschilder(root: HTMLElement = document.documentElement): () => void {
  let timer: number | undefined;
  const aus = () => { if (timer !== undefined) { window.clearTimeout(timer); timer = undefined; } delete root.dataset.tasten; };
  const runter = (e: KeyboardEvent) => {
    if (e.key !== 'Alt' || e.ctrlKey || e.metaKey || e.shiftKey) { if (e.altKey || root.dataset.tasten) aus(); return; }
    if (e.repeat || timer !== undefined) return;
    timer = window.setTimeout(() => { timer = undefined; root.dataset.tasten = 'an'; }, HALTEN_MS);
  };
  const hoch = (e: KeyboardEvent) => { if (e.key === 'Alt' || !e.altKey) aus(); };
  window.addEventListener('keydown', runter, true); window.addEventListener('keyup', hoch, true); window.addEventListener('blur', aus); document.addEventListener('visibilitychange', aus);
  return () => { aus(); window.removeEventListener('keydown', runter, true); window.removeEventListener('keyup', hoch, true); window.removeEventListener('blur', aus); document.removeEventListener('visibilitychange', aus); };
}
