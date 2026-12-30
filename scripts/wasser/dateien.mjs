// The stylesheets of the look, in the order the app loads them (src/wasser/wasser.ts imports the copies in exactly this
// order, after the app's own stylesheets). ONE list for everything that handles the look as a whole:
//   uebernehmen.mjs   copies these files from the template (docs/wasser-look/vorlage) to src/wasser
//   lib.mjs           puts a copy of the template in the place of the built-in look (--look <folder>), compares the copies
//                     with the template (inSync) and fetches the template of a commit (--look git:<revision>)
//   desktop.mjs       the look server
// Every rule in these files names the look's root ("[data-wasser") or the tone ("data-wa-ton"); @keyframes and @property
// aside. A rule without it is a rule of the APP (layout, sizes) and belongs into the app's stylesheets, which come first
// (the parts that once stood here without the root: src/styles/teile/). uebernehmen.mjs refuses to copy otherwise.
// A new look file: add it here AND as an import in src/wasser/wasser.ts, at the same place.
export const STYLES = ['kern.css', 'mobil.css', 'desktop.css', 'kristall.css', 'jahrbuch.css', 'modellansicht.css', 'designprofile.css', 'wartungsbegleiter.css', 'hinweise.css', 'projekttagebuch.css', 'entdeckungsreise.css', 'kopfleiste.css', 'werkglas.css', 'weltglas.css', 'formglas.css', 'fachglas.css', 'bogenglas.css', 'kontrast.css'];
export const SCRIPT = ['wasser.js', 'wasser-skript.js'];   // [name in the template, name of the copy]
// the rules of a stylesheet that do NOT belong to the look (name neither [data-wasser nor data-wa-ton; @keyframes and
// @property aside, @media and @supports looked into): their heads, shortened
export function strangers(css) {
  const out = []; const bare = css.replace(/\/\*[^]*?\*\//g, '');
  const walk = (s) => { let i = 0; while (i < s.length) { const open = s.indexOf('{', i); if (open < 0) break; const head = s.slice(i, open).trim(); let d = 1, k = open + 1; for (; k < s.length && d; k++) { if (s[k] === '{') d++; else if (s[k] === '}') d--; }
    if (/^@(media|supports|layer|container)\b/.test(head)) walk(s.slice(open + 1, k - 1)); else if (!/^@(-webkit-)?keyframes\b|^@property\b/.test(head) && !/\[data-wasser(?![\w-])|\[data-wa-ton(?![\w-])/.test(head)) out.push(head.replace(/\s+/g, ' ').slice(0, 80)); i = k; } };
  walk(bare); return out;
}
