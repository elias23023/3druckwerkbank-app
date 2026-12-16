import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';

type Slot = 'idea' | 'island';

async function preview(file: File) {
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reader.onabort = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = reject;
    image.src = source;
  });
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 800 / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', .82);
}

/** Ignore stale results after choosing a different photo, leaving the form or starting over. */
export function useProjectPhotos() {
  const pending = useRef(new Map<Slot, symbol>());
  const [reading, setReading] = useState(false);
  useEffect(() => {
    const slots = pending.current;
    return () => slots.clear();
  }, []);

  function cancel(slot?: Slot) {
    if (slot) pending.current.delete(slot);
    else pending.current.clear();
    setReading(pending.current.size > 0);
  }

  async function load(slot: Slot, file: File, apply: (dataUrl: string) => void) {
    const ticket = Symbol();
    pending.current.set(slot, ticket);
    setReading(true);
    let url: string;
    try {
      url = await preview(file);
    } catch {
      if (pending.current.get(slot) === ticket) {
        cancel(slot);
        useStore.getState().toast('Das Bild konnte nicht geladen werden. Bitte wähle ein anderes Bild.');
      }
      return;
    }
    if (pending.current.get(slot) !== ticket) return;
    cancel(slot);
    apply(url);
  }

  return { reading, load, cancel };
}
