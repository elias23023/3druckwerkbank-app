// Wasser-Look: Anschluss an die App. Der Look selbst sind die Kopien aus docs/wasser-look/vorlage
// (kern.css, mobil.css, desktop.css, wasser-skript.js; neu holen mit node scripts/wasser/uebernehmen.mjs).
// Er gilt nur innerhalb des Elements mit dem Attribut data-wasser.
//
// The look wins over the app's own rules by coming LATER in the built stylesheet. So the app's stylesheets are imported
// here first: whichever module imports this one first, the order stays app -> kern -> mobil -> desktop. (Without these
// three lines an early import - say from SheetHost.tsx - puts the look BEFORE mobile.css, and it loses on the phone
// without a word. Check after a build: docs/Wasser-Look.md, 8.3, the command for the order.)
import '../styles/tokens.css';
import '../styles/global.css';
import '../mobile/mobile.css';
import '../styles/runde/index.css';   // the round of 29.12., one file per part (still the app's rules, before the look)
import '../styles/teile/index.css';   // the parts (plan, yearbook, model view ...): layout and sizes, the app's LAST stylesheet, right before the look
import './kern.css';
import './mobil.css';
import './desktop.css';
import './kristall.css';
import './jahrbuch.css';
import './modellansicht.css';
import './designprofile.css';
import './wartungsbegleiter.css';
import './hinweise.css';
import './projekttagebuch.css';
import './entdeckungsreise.css';
import './kopfleiste.css';
import './werkglas.css';
import './weltglas.css';
import './formglas.css';
import './fachglas.css';
import './bogenglas.css';   // sheets and forms: placeholders, focus ring, checks, symbol colours per tone (colour only)
import './kontrast.css';    // „Mehr Kontrast“: closed panes, lines, stronger ink (only with data-mehr-kontrast on <html>)
import { useEffect } from 'react';
import { wasserskript } from '../ui/Lazy';

declare global { interface Window { Wasser?: { start(o?: Record<string, unknown>): unknown; stop(): unknown; warm?(img: HTMLImageElement | HTMLImageElement[]): unknown; DESKTOP: Record<string, unknown> } } }

/** Startet das Skript des Looks, solange die Komponente steht. Genau einmal je Wurzel verwenden. Das Skript setzt `window.Wasser`
 *  und kommt nach dem ersten Bild (src/ui/Lazy.tsx); ohne Netz wird es alle 5 s noch einmal versucht.
 *  `on = false`: Die Wurzel dieses Aufrufs steht gerade nicht (App() ruft den Hook für die Bühne immer auf, auch wenn die
 *  mobile Ansicht gezeigt wird); beim Wechsel stoppt das Aufräumen den einen Look, bevor der andere startet. */
export function useWasser(huelle: 'handy' | 'desktop', on = true) {
  useEffect(() => {
    if (!on) return; let steht = true; let timer = 0;
    const los = () => { wasserskript.hole().then(() => { if (steht) window.Wasser?.start(huelle === 'desktop' ? window.Wasser.DESKTOP : undefined); }, () => { if (steht) timer = window.setTimeout(los, 5000); }); };
    los(); return () => { steht = false; window.clearTimeout(timer); window.Wasser?.stop(); };
  }, [huelle, on]);
}
