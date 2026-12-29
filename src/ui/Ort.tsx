import { useStore } from '../store';

/** Opens the small sheet of the place (src/ui/OrtBogen.tsx: search by name or postcode, or the own position; it closes after the choice). */
export const openPlace = () => useStore.getState().openSheet({ kind: 'ort' });

/** A view of the weather while no place is chosen (a new workshop starts without one): one sentence and the way to the search.
 *  Rules: block „Ort“ in src/styles/global.css. */
export function KeinOrt({ text = 'Noch kein Ort gewählt.' }: { text?: string }) {
  return <div className="kein-ort"><span className="muted small">{text}</span><button className="btn btn--sm btn--primary" onClick={openPlace}>Ort wählen</button></div>;
}

/** The name of the place in a view of the weather: a quiet button that leads to the search. */
export function OrtKnopf({ name, kurz }: { name: string; kurz?: boolean }) {
  const shown = kurz ? name.split(',')[0] : name;
  if (!shown) return null;
  return <button type="button" className="ort-knopf" title="Ort ändern" aria-label={`Ort ändern (${shown})`} onClick={(e) => { e.stopPropagation(); openPlace(); }}>{shown}</button>;
}
