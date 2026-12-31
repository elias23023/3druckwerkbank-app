/**
 * Puts a text that still has to be fetched on the clipboard. Safari lets a page write only as an answer to the tap itself: after an
 * `await` it refuses. So the clipboard is asked at once and gets the promise of the text. A browser that cannot take a promise
 * (older Chromium, Firefox without ClipboardItem) gets the text when it is there.
 */
export async function kopiereSpaeter(text: Promise<string>): Promise<void> {
  if (typeof ClipboardItem === 'function' && navigator.clipboard?.write) {
    try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text.then((t) => new Blob([t], { type: 'text/plain' })) })]); return; } catch { /* the plain way; if the text itself failed, `await text` says so */ }
  }
  await navigator.clipboard.writeText(await text);
}
