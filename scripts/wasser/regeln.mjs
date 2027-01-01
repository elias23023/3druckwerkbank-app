// The rules of a stylesheet, read without a browser:  import { regeln } from './wasser/regeln.mjs'
// One entry per style rule: { sel, body, at }. `sel` is the whole selector (a nested rule carries its parents: "& b" and
// "b" inside ".a" both read ".a b"), `body` holds the rule's OWN declarations (those of nested rules are not in it, and
// a parent with nested children is not lost), `at` the conditions around it (@media, @supports, @container, @layer).
// @keyframes, @property and @font-face are left out. Comments are gone, strings and brackets are read as such.
// For the tests that read values out of stylesheets (helles-glas-test, schriftgroesse-test, ruhe-test).
const GROUP = /^@(media|supports|layer|container|scope|starting-style)\b/, SKIP = /^@/;
export function regeln(css) {
  const out = []; const bare = css.replace(/\/\*[^]*?\*\//g, '');
  // the blocks of one level: [head, inner] pairs, and what stands between them (the declarations of that level)
  const level = (s) => {
    const blocks = []; let own = '', from = 0, round = 0, quote = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
      if (c === '"' || c === "'") { quote = c; continue; }
      if (c === '(') round++; else if (c === ')') round = Math.max(0, round - 1);
      if (round) continue;
      if (c === ';') { own += s.slice(from, i + 1); from = i + 1; }
      else if (c === '{') {
        let d = 1, k = i + 1, q = '';
        for (; k < s.length && d; k++) { const e = s[k]; if (q) { if (e === '\\') k++; else if (e === q) q = ''; } else if (e === '"' || e === "'") q = e; else if (e === '{') d++; else if (e === '}') d--; }
        blocks.push([s.slice(from, i).trim(), s.slice(i + 1, d ? k : k - 1)]); i = k - 1; from = k;
      }
    }
    return { blocks, own: own + s.slice(from) };
  };
  const join = (parent, head) => { if (!parent) return head; const p = split(parent).length > 1 ? `:is(${parent})` : parent; return split(head).map((h) => (h.includes('&') ? h.replace(/&/g, p) : `${p} ${h}`)).join(', '); };
  const walk = (s, parent, at) => {
    for (const [head, inner] of level(s).blocks) {
      if (GROUP.test(head)) { const own = level(inner).own; if (parent && own.trim()) out.push({ sel: parent, body: own, at: [...at, head] }); walk(inner, parent, [...at, head]); continue; }
      if (SKIP.test(head)) continue;
      const sel = join(parent, head.replace(/\s+/g, ' ')); out.push({ sel, body: level(inner).own, at }); walk(inner, sel, at);
    }
  };
  walk(bare, '', []); return out;
}
/** The parts of a selector list (commas inside brackets do not split). */
export function split(sel) {
  const out = []; let d = 0, from = 0;
  for (let i = 0; i < sel.length; i++) { const c = sel[i]; if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; else if (c === ',' && !d) { out.push(sel.slice(from, i).trim()); from = i + 1; } }
  out.push(sel.slice(from).trim()); return out.filter(Boolean);
}
