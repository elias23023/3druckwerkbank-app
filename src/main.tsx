import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Schriften vom eigenen Server (kein Abruf bei Google Fonts)
import './styles/schrift.css';   // Inter (only the sets of characters a page really uses)
import '@fontsource/caveat/latin-500.css';
import '@fontsource/caveat/latin-600.css';
import '@fontsource/fraunces/latin-500.css';   // the display face of the card of the day (clock, temperature)
import '@fontsource/fraunces/latin-600.css';
import './styles/tokens.css';
import './styles/global.css';
import { App } from './App';
import { useStore } from './store';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { registerServiceWorker } from './lib/pwa';
import { startLichtspur } from './ui/lichtspur';
import { firstParts, preloadParts } from './ui/Lazy';
import { parseHash } from './router';
import { startSheetHistory } from './lib/verlauf';

// The app comes in parts (src/ui/Lazy.tsx): the first picture waits for the part it shows (phone shell, or the world of the
// address), so nothing comes in late; all other parts follow when the browser is idle.
startSheetHistory();   // an open sheet is an entry in the browser's history: "back" closes it (src/lib/verlauf.ts)
const root = createRoot(document.getElementById('root')!);
void firstParts(parseHash(location.hash)).then(() => {
  root.render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>);
  preloadParts();
});
// Errors nobody caught (a timer, a rejected promise in background work): they stay in the console, and the user gets one plain
// notice, at most once a minute. A lost connection is not an error of the app: the parts that need the network say so themselves.
let lastNotice = 0;
const unexpected = (what: unknown) => {
  const text = String((what as { message?: unknown })?.message ?? what ?? '');
  if (!navigator.onLine || /Failed to fetch|NetworkError|Load failed|AbortError|ResizeObserver/i.test(text)) return;
  const now = Date.now(); if (now - lastNotice < 60_000) return; lastNotice = now;
  useStore.getState().toast('Etwas ist schiefgelaufen. Wenn etwas nicht stimmt, lade die Seite neu.');
};
window.addEventListener('error', (e) => unexpected(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => unexpected(e.reason));
// Installierbare App: Service Worker nur im gebauten Stand, nach dem ersten Bild (src/lib/pwa.ts)
registerServiceWorker();
startLichtspur();
