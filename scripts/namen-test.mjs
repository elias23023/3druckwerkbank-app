// node scripts/namen-test.mjs   names for what a screen reader meets, read from the sources (no browser): a tick names its row, a
// button that is only a sign has a name, a card of the phone is a named region with a heading of level 2, the fields of the
// project sheet have names; and one word for one thing in what the app says (Abgleich, Tagebuch, Verlauf).
import { readFileSync, readdirSync } from 'node:fs';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const ROOT = new URL('../', import.meta.url);
const lies = (f) => readFileSync(new URL(f, ROOT), 'utf8');
const unter = (dir) => readdirSync(new URL(dir, ROOT), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'wasser' ? [] : unter(`${dir}/${e.name}`)) : /\.tsx$/.test(e.name) ? [`${dir}/${e.name}`] : []));
const alle = unter('src');

/** The opening tags `<name ...>` of a source, whole: braces and quotes inside are walked, so `() => x` and `a > b` end nothing. */
function tags(src, name) {
  const out = []; const re = new RegExp(`<${name}(?=[\\s/>])`, 'g'); let m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length, tief = 0, q = '';
    for (; i < src.length; i++) {
      const c = src[i];
      if (q) { if (c === q && src[i - 1] !== '\\') q = ''; continue; }
      if (c === '"' || c === "'" || c === '`') { q = c; continue; }
      if (c === '{') tief++; else if (c === '}') tief--; else if (c === '>' && tief === 0) break;
    }
    out.push({ at: m.index, end: i + 1, text: src.slice(m.index, i + 1), line: src.slice(0, m.index).split('\n').length });
  }
  return out;
}
ok('the reader of tags takes a whole tag (arrow functions, comparisons, several lines)', tags('<a x={() => 1 > 0}\n y="b>c">t</a><ab/>', 'a').map((t) => t.text).join('|') === '<a x={() => 1 > 0}\n y="b>c">');

// ---- a tick says which row it ticks (else every row reads „Offen“ or „Erledigt“) ----
const haken = alle.flatMap((f) => tags(lies(f), 'Check').map((t) => ({ f, ...t })));
const stumm = haken.filter((t) => !/\blabel=/.test(t.text));
ok('every <Check> has a label that names its row', haken.length >= 12 && stumm.length === 0, stumm.map((t) => `${t.f}:${t.line}`).join(', ') || `only ${haken.length} ticks found`);

// ---- a button that is only a sign has a name ----
const zeichen = alle.flatMap((f) => { const src = lies(f); return ['button', 'a', 'label'].flatMap((n) => tags(src, n)).filter((t) => /btn--icon/.test(t.text)).map((t) => ({ f, ...t, danach: src.slice(t.end, t.end + 160) })); });
// (its name may also be words only a screen reader gets, right inside it: Card in src/mobile/Karte.tsx)
const namenlos = zeichen.filter((t) => !/\baria-label=/.test(t.text) && !/className="m-nur-sr"/.test(t.danach));
ok('every button with the class btn--icon has an aria-label', zeichen.length >= 40 && namenlos.length === 0, namenlos.map((t) => `${t.f}:${t.line}`).join(', ') || `only ${zeichen.length} found`);

// ---- the project sheet: the buttons of a row name the row, the fields have names and a way without the Enter key ----
const detail = lies('src/forms/ProjektDetail.tsx');
ok('ProjektDetail.tsx: no button of a row is called just „Überspringen“, „Nach oben“ or „Nach unten“', !/aria-label="(Überspringen|Nach oben|Nach unten)"/.test(detail));
ok('ProjektDetail.tsx: „Überspringen“ says whether it is on', (detail.match(/überspringen`\} aria-pressed=/g) ?? []).length === 2);
for (const name of ['Neuer Meilenstein', 'Neue Erfahrung', 'Notizen zum Projekt']) ok(`ProjektDetail.tsx: the field „${name}“ has its name`, [...tags(detail, 'input'), ...tags(detail, 'textarea')].some((t) => t.text.includes(`aria-label="${name}"`)));
ok('ProjektDetail.tsx: milestone and experience have a button beside the field, and no field asks for „(Enter)“', /aria-label="Meilenstein hinzufügen"/.test(detail) && /aria-label="Erfahrung festhalten"/.test(detail) && !/\(Enter\)/.test(detail));
ok('ProjektDetail.tsx: those two rows do not save at once (what is typed is asked about before the sheet closes)', tags(detail, 'div').filter((t) => /className="projektaufgabe"/.test(t.text)).length === 2 && !tags(detail, 'div').some((t) => /className="projektaufgabe"/.test(t.text) && /data-sofort/.test(t.text)));
ok('Wartung.tsx: the field of an own point has a name', tags(lies('src/ui/Wartung.tsx'), 'input').some((t) => t.text.includes('aria-label="Eigener Wartungspunkt"')));
{ const wahl = tags(lies('src/ui/About.tsx'), 'select'); ok('About.tsx: every select has a name', wahl.length >= 2 && wahl.every((t) => /aria-label=/.test(t.text)), wahl.filter((t) => !/aria-label=/.test(t.text)).map((t) => t.line).join(', ')); }
ok('MProjekte.tsx: the star says „Favorit“', tags(lies('src/mobile/MProjekte.tsx'), 'span').some((t) => /project-star/.test(t.text) && /role="img"/.test(t.text) && /aria-label="Favorit"/.test(t.text)));
// (a name on a span without a role is read by nobody: the star of the desk, src/worlds/ProjektInnen.tsx, had one)
{ const sterne = alle.flatMap((f) => tags(lies(f), 'span').filter((t) => /project-star/.test(t.text) && /aria-label=/.test(t.text)).map((t) => ({ f, ...t }))), stumm = sterne.filter((t) => !/role="img"/.test(t.text));
  ok('every star that carries a name is a picture (phone and desk)', sterne.length >= 2 && stumm.length === 0, stumm.map((t) => `${t.f}:${t.line}`).join(', ') || `only ${sterne.length} stars with a name`); }

// ---- the phone: a card with a heading is a named region, its heading has level 2 (as the fields of the desk: Panel in Glass.tsx) ----
const handy = [...alle.filter((f) => f.startsWith('src/mobile/')), 'src/ui/ErsteSchritte.tsx', 'src/ui/Jahresfeld.tsx'];
const karten = handy.flatMap((f) => { const src = lies(f); return tags(src, 'section').filter((t) => /m-card/.test(t.text)).map((t) => { const rest = src.slice(t.end), ende = Math.min(...[rest.indexOf('</section>'), rest.indexOf('<section')].filter((n) => n >= 0), rest.length); return { f, ...t, kopf: /<h3[\s>]/.test(rest.slice(0, ende)) }; }); });
const ohneNamen = karten.filter((t) => t.kopf && !/aria-labelledby=|aria-label=/.test(t.text));
ok('every card of the phone with a heading is a named region', karten.filter((t) => t.kopf).length >= 4 && ohneNamen.length === 0, ohneNamen.map((t) => `${t.f}:${t.line}`).join(', ') || `only ${karten.filter((t) => t.kopf).length} cards with a heading`);
const koepfe = handy.flatMap((f) => tags(lies(f), 'h3').map((t) => ({ f, ...t }))), tief = koepfe.filter((t) => !/aria-level=\{2\}/.test(t.text));
ok('every heading of a card has level 2 (the page has one heading 1, nothing jumps to 3)', koepfe.length >= 5 && tief.length === 0, tief.map((t) => `${t.f}:${t.line}`).join(', ') || `only ${koepfe.length} headings`);
{ const karte = lies('src/mobile/Karte.tsx'); ok('Card: the name of the region is the title alone (not the count, not the buttons)', /aria-labelledby=\{title \? kopf : undefined\}/.test(karte) && /className="m-kopf__titel" id=\{kopf\}/.test(karte)); }

// ---- one word for one thing (docs/regeln/oberflaeche.md, „Wörter“) ----
const ohneKommentar = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}(),])\/\/[^\n]*/g, '$1');
const lib = readdirSync(new URL('src/lib', ROOT)).filter((n) => /\.tsx?$/.test(n)).map((n) => `src/lib/${n}`);   // (hints of the merge and of the workshops are written there)
const worte = [...alle.filter((f) => /^src\/(ui|forms|mobile|worlds)\//.test(f)), ...lib].filter((f) => /Synchronisation|Historie/.test(ohneKommentar(lies(f))));
ok('no „Synchronisation“ and no „Historie“ in what the app says (it is „Abgleich“, „Tagebuch“ in a project, „Verlauf“ at a device and in the plan)', worte.length === 0, worte.join(', '));
ok('the plan and the device use the same word for what was printed', /l: 'Verlauf'/.test(lies('src/ui/Druckplan.tsx')) && /l: 'Verlauf'/.test(lies('src/forms/GeraetSheet.tsx')));
ok('the diary of a project is called „Tagebuch“ in its tab, in its heading and in the search', /label: 'Tagebuch'/.test(detail) && /<h3>Tagebuch<\/h3>/.test(lies('src/ui/Projekttagebuch.tsx')) && /group: 'Tagebuch'/.test(lies('src/lib/search.ts')) && /Tagebuch: IHistory/.test(lies('src/ui/CommandBar.tsx')));
ok('the settings say „Eintragen“ under „Verbrauch eintragen“', !/>Erfassen</.test(lies('src/ui/About.tsx')));

console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0);
