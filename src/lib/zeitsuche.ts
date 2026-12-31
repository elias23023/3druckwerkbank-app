/**
 * The time in a question about the past: "gestern", "vor drei Wochen", "Jänner", "5.1.", "letztes Jahr", "letzter Druck". Months and
 * days without a year mean the last time they were: nobody asks the search for what will be printed. Pure and without imports
 * (scripts/zeitsuche-test.mjs); src/lib/suchfragen.ts lists what lies in the span.
 */
export interface Zeitraum { von: number; /** not included */ bis: number; /** "Gestern", "5. Jänner", "Dezember 2025", "Vor drei Wochen" */ wort: string }
export interface Zeitfrage { zeit?: Zeitraum; /** "letzter Druck": no span, only the newest */ zuletzt: boolean; /** asked for prints, for finished projects, or for both */ nach: 'druck' | 'projekt' | 'alles'; /** the words that are left: they must be in the name */ rest: string[] }

const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MONAT: Record<string, number> = { januar: 0, jan: 0, jaenner: 0, janner: 0, feber: 1, februar: 1, feb: 1, maerz: 2, marz: 2, april: 3, apr: 3, mai: 4, juni: 5, jun: 5, juli: 6, jul: 6, august: 7, aug: 7, september: 8, sept: 8, sep: 8, oktober: 9, okt: 9, november: 10, nov: 10, dezember: 11, dez: 11 };
const ZAHL: Record<string, number> = { ein: 1, einem: 1, einer: 1, eine: 1, zwei: 2, drei: 3, vier: 4, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwoelf: 12 };
const FESTE: Record<string, [number, number, number, string]> = { weihnachten: [11, 24, 3, 'Weihnachten'], silvester: [11, 31, 1, 'Silvester'], neujahr: [0, 1, 1, 'Neujahr'] };
/** Words that say what is asked for, or nothing at all: they are not looked for in the names. */
const FUELL = /^(?:druck\w*|gedruckt\w*|projekte?|fertig\w*|gemacht|gebaut\w*|abgeschlossen\w*|entstanden|passiert|geschafft|zuletzt|letzte[rnms]?|juengste[rnms]?|diese[rnms]?|vorige[rnms]?|vergangene[rnms]?|um|rund|herum|etwa|ungefaehr|seit|wurde|wurden|hatte|zeit|tag)$/;
const klein = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');

export function zeitfrage(frage: string, jetzt: number, fragewoerter: ReadonlySet<string>): Zeitfrage | undefined {
  const d = new Date(jetzt), J = d.getFullYear(), M = d.getMonth(), T = d.getDate(), tag = (j: number, m: number, t: number) => new Date(j, m, t).getTime();
  let q = ` ${klein(frage).replace(/[?!,;:„“"]+/g, ' ').replace(/\s+/g, ' ').trim()} `, zeit: Zeitraum | undefined;
  /** takes the words out of the question; the first span found counts */
  const nimm = (r: RegExp, f: (m: RegExpExecArray) => Zeitraum | undefined) => { const m = zeit ? null : r.exec(q); if (!m) return; const z = f(m); if (z) { zeit = z; q = q.replace(m[0], ' '); } };
  const jahrVon = (y?: string) => (y ? (y.length === 2 ? 2000 + Number(y) : Number(y)) : undefined);
  const tagDa = (t: number, m: number, y?: number): Zeitraum | undefined => {
    if (m < 0 || m > 11 || t < 1 || t > new Date(y ?? 2024, m + 1, 0).getDate()) return undefined;
    let j = y ?? (tag(J, m, t) > jetzt ? J - 1 : J); while (t > new Date(j, m + 1, 0).getDate()) j -= 1;   // (29.2.)
    return { von: tag(j, m, t), bis: tag(j, m, t + 1), wort: `${t}. ${MONATE[m]}${j === J ? '' : ` ${j}`}` };
  };
  const monatDa = (m: number, y?: number): Zeitraum => { const j = y ?? (m > M ? J - 1 : J); return { von: tag(j, m, 1), bis: tag(j, m + 1, 1), wort: `${MONATE[m]}${j === J ? '' : ` ${j}`}` }; };
  const namen = Object.keys(MONAT).sort((a, b) => b.length - a.length).join('|');
  nimm(/ (?:am )?(\d{1,2})\. ?(\d{1,2})\.(?: ?(\d{4}|\d{2}))?(?= )/, (m) => tagDa(Number(m[1]), Number(m[2]) - 1, jahrVon(m[3])));
  nimm(new RegExp(` (?:am )?(\\d{1,2})\\.? (${namen})(?: (\\d{4}))?(?= )`), (m) => tagDa(Number(m[1]), MONAT[m[2]], jahrVon(m[3])));
  nimm(new RegExp(` (?:im )?(?:(?:letzten?|vorigen|vergangenen) )?(${namen})\\.?(?: (\\d{4}))?(?= )`), (m) => monatDa(MONAT[m[1]], jahrVon(m[2])));
  nimm(/ (?:zu |an |um )?(weihnachten|silvester|neujahr)(?: (\d{4}))?(?= )/, (m) => { const [mo, t, n, w] = FESTE[m[1]], j = jahrVon(m[2]) ?? (tag(J, mo, t) > jetzt ? J - 1 : J); return { von: tag(j, mo, t), bis: tag(j, mo, t + n), wort: `${w}${j === J ? '' : ` ${j}`}` }; });
  nimm(/ (vorgestern|gestern|heute)(?= )/, (m) => { const n = ['heute', 'gestern', 'vorgestern'].indexOf(m[1]); return { von: tag(J, M, T - n), bis: tag(J, M, T - n + 1), wort: m[1].charAt(0).toUpperCase() + m[1].slice(1) }; });
  nimm(/ vor (\d{1,3}|[a-z]+) (tag|tagen|wochen?|monat|monaten|jahr|jahren)(?= )/, (m) => {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : ZAHL[m[1]]; if (!n) return undefined;
    // ("vor drei Wochen" is said roughly: the week around that day)
    const [von, bis] = m[2].startsWith('tag') ? [tag(J, M, T - n), tag(J, M, T - n + 1)] : m[2].startsWith('woche') ? [tag(J, M, T - 7 * n - 3), tag(J, M, T - 7 * n + 4)] : m[2].startsWith('monat') ? [tag(J, M - n, 1), tag(J, M - n + 1, 1)] : [tag(J - n, 0, 1), tag(J - n + 1, 0, 1)];
    return { von, bis: Math.min(bis, tag(J, M, T + 1)), wort: `Vor ${m[1]} ${m[2].charAt(0).toUpperCase()}${m[2].slice(1)}` };
  });
  nimm(/ (?:in |im )?(diese[rnms]?|letzte[rnms]?|vorige[rnms]?|vergangene[rnms]?) (woche|monat|jahr)(?= )/, (m) => {
    const n = m[1].startsWith('diese') ? 0 : 1, mo = T - ((d.getDay() + 6) % 7);
    return m[2] === 'woche' ? { von: tag(J, M, mo - 7 * n), bis: tag(J, M, mo - 7 * n + 7), wort: n ? 'Letzte Woche' : 'Diese Woche' }
      : m[2] === 'monat' ? { von: tag(J, M - n, 1), bis: tag(J, M - n + 1, 1), wort: n ? 'Letzter Monat' : 'Dieser Monat' } : { von: tag(J - n, 0, 1), bis: tag(J - n + 1, 0, 1), wort: `${J - n}` };
  });
  nimm(/ (?:im jahr |im |jahr )?(20\d{2})(?= )/, (m) => { const j = Number(m[1]); return j > J ? undefined : { von: tag(j, 0, 1), bis: tag(j + 1, 0, 1), wort: `${j}` }; });

  const druck = / (?:drucke?s?|gedruckte?[rsn]?) /.test(q), projekt = / (?:projekte?|gebaut\w*|abgeschlossen\w*) /.test(q);
  // the past without a day: "letzter Druck", "was habe ich zuletzt gedruckt", "wann habe ich den Clip gedruckt"
  const war = / (?:gedruckt|gebaut|gemacht|geschafft|abgeschlossen|entstanden) /.test(q) && / (?:habe?|hatte|wurden?|zuletzt) /.test(q);
  const zuletzt = !zeit && (war || (/ (?:letzte[rnms]?|juengste[rnms]?|zuletzt) /.test(q) && (druck || projekt)));
  if (!zeit && !zuletzt) return undefined;
  // "heute" alone is the day, not the past
  if (zeit?.wort === 'Heute' && !war) return undefined;
  if (zeit && zeit.von > jetzt) return undefined;
  const rest = q.replace(/[^\p{L}\p{N}+#-]+/gu, ' ').trim().split(' ').filter((x) => x && !FUELL.test(x) && !fragewoerter.has(x));
  return { zeit, zuletzt, nach: druck && !projekt ? 'druck' : projekt && !druck ? 'projekt' : 'alles', rest };
}
