import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Schriften vom eigenen Server (kein Abruf bei Google Fonts)
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-ext-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-ext-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-ext-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-ext-700.css';
import '@fontsource/caveat/latin-500.css';
import '@fontsource/caveat/latin-600.css';
import '@fontsource/fraunces/latin-500.css';   // the display face of the card of the day (clock, temperature)
import '@fontsource/fraunces/latin-600.css';
import './styles/tokens.css';
import './styles/global.css';
import { App } from './App';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { registerServiceWorker } from './lib/pwa';
import { startLichtspur } from './ui/lichtspur';

createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>);
// Installierbare App: Service Worker nur im gebauten Stand, nach dem ersten Bild (src/lib/pwa.ts)
registerServiceWorker();
startLichtspur();
