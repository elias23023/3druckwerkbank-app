/**
 * „Schrift: Groß“ (Einstellungen, Ansicht): every text of the app a quarter larger on the desktop, a fifth on the phone.
 *
 * The sizes of the app stand as px in some forty stylesheets. Instead of a second set of numbers, the rules the browser has
 * already read are changed in place, once, when the choice is made:
 *   - a font-size of its own (px, vw, cqw, clamp(), var(--g-12) …) becomes that size plus a quarter, but never more than a quarter
 *     of 16 px: the small print grows by a quarter, a heading by the same few pixels (--g-zugabe, src/styles/runde/groessen.css). Sizes in em and percent follow by themselves.
 *   - on the desktop the fixed stage steps back and the page flows, as in a window under 1600x906 (src/lib/groesse.ts): a panel
 *     of fixed height has no room for larger letters. The thresholds of the media queries are moved for that.
 * A panel or a rule written tomorrow is larger as well without knowing about it. With „Normal“ nothing here runs, and going
 * back puts the old values in again.
 *
 * Left as they are (FEST): letters that are part of a picture and are fitted to it (the glass signs in the rock, the dial of
 * the island clock, the brass instruments, the name in the head bar) and the card of the day, which fits its content to its own height.
 * The reckoning is pure (scripts/schriftgroesse-test.mjs).
 */
/** the numbers of src/lib/groesse.ts, once more: a lib that Node loads in a test imports no other (the test compares them) */
export const WIDE_W = 1600, WIDE_H = 906;
export const ZUGABE = 0.25, DECKEL = 16;
/** selectors whose letters belong to a picture */
const FEST = /\.(island__tafel|inseluhr|mi\b|mi-|tk\b|tk-|tk--|tk__|lz-|start-weekday|workshop-name|brand__motto|photo)/;

/** The larger form of a font-size, or undefined for one that follows its parent anyway. */
export function groesser(wert: string): string | undefined {
  const v = wert.trim(); if (!v || /^(inherit|initial|unset|revert|smaller|larger|0)/.test(v)) return undefined;
  if (/^-?[\d.]+(em|%)$/.test(v)) return undefined;
  if (!/(px|rem|v[wh]|vmin|vmax|cq[wh]|pt)\b|var\(/.test(v)) return undefined;
  return `calc(${v} + min(${v}, ${DECKEL}px) * var(--g-zugabe, ${ZUGABE}))`;
}

/** The size inside a `font:` shorthand that still holds a var() (the browser then does not split it): the first length before the line height. */
export function groesseAusKurzform(font: string): string | undefined {
  const s = font.trim(); let i = 0;
  while (i < s.length) {
    while (s[i] === ' ') i++;
    let k = i, tiefe = 0; for (; k < s.length && (tiefe || !/[\s/]/.test(s[k])); k++) { if (s[k] === '(') tiefe++; else if (s[k] === ')') tiefe--; }
    const wort = s.slice(i, k); if (/^(min|max|clamp|calc)\(/.test(wort) || /^var\(--g-/.test(wort) || /^[\d.]+(px|rem|em|v[wh]|cq[wh]|%)$/.test(wort)) return wort;
    if (k === i) return undefined; i = k;
  }
  return undefined;
}

/** A media query with the thresholds of the fixed stage moved out of reach (it never shows), or undefined when it names none. */
export function fliessend(medium: string): string | undefined {
  // (a build may write (width >= 1600px) for (min-width: 1600px))
  const schwelle = new RegExp(`((?:min-|max-)?(?:width|height)\\s*(?::|[<>]=)\\s*)(${WIDE_W}|${WIDE_W - 1}|${WIDE_H}|${WIDE_H - 1})px`, 'g');
  const neu = medium.replace(schwelle, (_, vorn: string) => `${vorn}99999px`);
  return neu === medium ? undefined : neu;
}

/** The selectors of a list that take part, or undefined when all do. (A build joins rules with the same words: a list may hold both kinds.) */
export function ohneFeste(liste: string): string[] | undefined {
  if (!FEST.test(liste)) return undefined;
  const teile: string[] = []; let tiefe = 0, von = 0;
  for (let i = 0; i <= liste.length; i++) { const z = liste[i]; if (z === '(' || z === '[') tiefe++; else if (z === ')' || z === ']') tiefe--; else if (i === liste.length || (z === ',' && !tiefe)) { teile.push(liste.slice(von, i).trim()); von = i + 1; } }
  return teile.filter((t) => t && !FEST.test(t));
}

let zurueck: (() => void)[] = [];
/** what a `font:` shorthand sets back when it is written again: a rule that names one of these behind it keeps its own */
const NEBEN = ['font-style', 'font-weight', 'font-stretch', 'line-height', 'font-family', 'font-variant-numeric'];

function regel(r: CSSRule) {
  if (r instanceof CSSStyleRule) {
    const st = r.style; const eigen = st.getPropertyValue('font-size'); const kurz = eigen ? '' : st.getPropertyValue('font');
    const neu = groesser(eigen || (kurz ? groesseAusKurzform(kurz) ?? '' : ''));
    if (neu) {
      const wichtig = st.getPropertyPriority(eigen ? 'font-size' : 'font'); const teile = ohneFeste(r.selectorText);
      // (back: only this one property. Writing the whole cssText back lost what a shorthand with var() had set beside it)
      if (!teile) { const neben = eigen ? [] : NEBEN.map((n) => [n, st.getPropertyValue(n), st.getPropertyPriority(n)] as const).filter((x) => x[1]); st.setProperty('font-size', neu, wichtig); zurueck.push(() => { if (eigen) { st.setProperty('font-size', eigen, wichtig); return; } st.setProperty('font', kurz, wichtig); for (const [n, w, p] of neben) st.setProperty(n, w, p); }); }
      else if (teile.length) {   // its own rule right behind for those that take part
        const haus = (r.parentRule ?? r.parentStyleSheet) as CSSGroupingRule | CSSStyleSheet; const nr = [...haus.cssRules].indexOf(r) + 1;
        haus.insertRule(`${teile.join(', ')} { font-size: ${neu}${wichtig ? ' !important' : ''}; }`, nr); const dazu = haus.cssRules[nr];
        zurueck.push(() => haus.deleteRule([...haus.cssRules].indexOf(dazu)));
      }
    }
  } else if (r instanceof CSSMediaRule) {
    const alt = r.media.mediaText, neu = fliessend(alt); if (neu) { r.media.mediaText = neu; zurueck.push(() => { r.media.mediaText = alt; }); }
  }
  const innen = (r as CSSGroupingRule).cssRules; if (innen) for (const x of [...innen]) regel(x);
}

/** Switches the whole app; safe to call again with the same answer. */
export function schriftGross(an: boolean) {
  document.documentElement.toggleAttribute('data-schrift-gross', an);
  if (an === zurueck.length > 0) return;
  if (!an) { for (const f of zurueck.reverse()) f(); zurueck = []; return; }
  for (const s of document.styleSheets) { let regeln: CSSRuleList; try { regeln = s.cssRules; } catch { continue; } for (const r of [...regeln]) regel(r); }   // (a sheet of another origin, say of a browser extension, does not show its rules)
}
