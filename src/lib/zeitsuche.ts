/**
 * The time in a question about the past: "gestern", "vor drei Wochen", "letzten Montag", "Jänner", "24.12", "heuer", "letztes Jahr zu
 * Ostern", "letzter Fehldruck". Months and days without a year mean the last time they were: nobody asks the search for what will be
 * printed. Pure (scripts/zeitsuche-test.mjs); src/lib/suchfragen.ts lists what lies in the span.
 */
import { fastGleich } from './wortnah.ts';

export interface Zeitraum { von: number; /** not included */ bis: number; /** "Gestern", "5. Jänner", "Dezember 2025", "Vor einem Monat (25.11. bis 8.12.)" */ wort: string }
export interface Zeitfrage {
  zeit?: Zeitraum; /** "letzter Druck": no span, only the newest */ zuletzt: boolean; /** asked for prints, for finished projects, or for both */ nach: 'druck' | 'projekt' | 'alles';
  /** the words that are left: they must be in the name or the material */ rest: string[];
  /** the sentence itself speaks of the past ("habe ich … gedruckt"): what runs right now is never its answer */ vergangen: boolean;
  /** only prints that failed, or only good ones */ nur?: 'fehldruck' | 'erfolg'; /** asked for the grams, not for the prints */ menge?: boolean;
}

const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MONAT: Record<string, number> = { januar: 0, jan: 0, jaenner: 0, janner: 0, feber: 1, februar: 1, feb: 1, maerz: 2, marz: 2, mrz: 2, april: 3, apr: 3, mai: 4, juni: 5, jun: 5, juli: 6, jul: 6, august: 7, aug: 7, september: 8, sept: 8, sep: 8, oktober: 9, okt: 9, november: 10, nov: 10, dezember: 11, dez: 11 };
const ZAHL: Record<string, number> = { ein: 1, einem: 1, einer: 1, eine: 1, zwei: 2, drei: 3, vier: 4, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwoelf: 12, dreizehn: 13, vierzehn: 14 };
const zahl = (w: string) => (/^\d+$/.test(w) ? Number(w) : ZAHL[w]);
/** The day a feast begins, how many days it lasts, its name. */
const FESTE: Record<string, [(j: number) => [number, number], number, string]> = {
  weihnachten: [() => [11, 24], 3, 'Weihnachten'], heiligabend: [() => [11, 24], 1, 'Heiligabend'], silvester: [() => [11, 31], 1, 'Silvester'], neujahr: [() => [0, 1], 1, 'Neujahr'], dreikoenig: [() => [0, 6], 1, 'Dreikönig'],
  ostern: [(j) => { const s = ostersonntag(j); return [s[0], s[1] - 2]; }, 4, 'Ostern'],   // (Good Friday to Monday)
};
const WOCHENTAG = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'], WOCHENTAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
/** The month a season begins (by the calendar months, as one says it) and its name. */
const JAHRESZEIT: Record<string, [number, string]> = { fruehling: [2, 'Frühling'], fruehjahr: [2, 'Frühling'], sommer: [5, 'Sommer'], herbst: [8, 'Herbst'], winter: [11, 'Winter'] };
const LETZT = '(?:letzte[rnms]?|vorige[rnms]?|vergangene[rnms]?)';
/** Words that say what is asked for, or nothing at all: they are not looked for in the names. */
const FUELL = /^(?:druck\w*|gedruckt\w*|projekte?|fertig\w*|gemacht|gebaut\w*|abgeschlossen\w*|entstanden|passiert|geschafft|zuletzt|letzte[rnms]?|juengste[rnms]?|diese[rnms]?|vorige[rnms]?|vergangene[rnms]?|um|rund|herum|etwa|ungefaehr|seit|wurden?|worden|geworden|hatte|zeit|tag|verbrauch\w*|fehldruck\w*|misslungen\w*|fehlgeschlagen\w*|schiefgegangen|gelungen\w*|erfolgreich\w*|filament|material|gramm|kilo|kg|insgesamt|alles|denn|schon|mal)$/;
const klein = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');

/** Easter Sunday as [month, day] (the Gregorian rule of Gauss, in the form of Meeus). */
export function ostersonntag(j: number): [number, number] {
  const a = j % 19, b = Math.floor(j / 100), c = j % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return [Math.floor(n / 31) - 1, (n % 31) + 1];
}

/** `vergangen`: the caller knows the question asks for the past, whatever its words say ("wann ist die Figur gedruckt"). */
export function zeitfrage(frage: string, jetzt: number, fragewoerter: ReadonlySet<string>, sicher = false): Zeitfrage | undefined {
  const d = new Date(jetzt), J = d.getFullYear(), M = d.getMonth(), T = d.getDate(), tag = (j: number, m: number, t: number) => new Date(j, m, t).getTime();
  let q = ` ${klein(frage).replace(/[?!,;:„“"]+/g, ' ').replace(/\s+/g, ' ').trim()} `, zeit: Zeitraum | undefined;
  const hat = (r: RegExp) => r.test(q);

  // ---- what is asked for ----
  const nur = hat(/ (?:fehldruck\w*|misslungen\w*|fehlgeschlagen\w*|schiefgegangen) /) ? 'fehldruck' as const : hat(/ (?:gelungen\w*|erfolgreich\w*) /) ? 'erfolg' as const : undefined, menge = hat(/ verbrauch\w* /) || (hat(/ (?:wie ?viel|wieviel) (?:\S+ )?(?:filament|material|gramm|kilo|kg) /) && !hat(/ (?:gekauft|bestellt|uebrig|noch|gekostet) /));
  const druck = nur === 'fehldruck' || menge || hat(/ (?:drucke?s?|gedruckte?[rsn]?) /), projekt = hat(/ (?:projekte?|gebaut\w*|abgeschlossen\w*) /);
  // "habe ich … gedruckt", "wurde … fertig", "zuletzt gedruckt"; and "Kürbislicht wann gedruckt", but not "wird gerade gedruckt" nor "wann ist der Clip fertig gedruckt"
  const partizip = hat(/ (?:gedruckt|gebaut|gemacht|geschafft|abgeschlossen|entstanden|verbraucht|misslungen|fehlgeschlagen|schiefgegangen|gelungen) /);
  const vergangen = sicher || (partizip && (hat(/ (?:habe?|hatte|wurden?|worden|zuletzt|heuer) /) || !hat(/ (?:wird|werden|gerade|jetzt|noch|ist|sind|fertig|bald) /))) || hat(/ (?:wurden?|geworden) .*fertig | fertig geworden /);
  const klingt = partizip || druck || projekt || !!nur;   // (words that alone could be anything, "am Montag", count as a time only with one of these)

  // a slip of the finger in the name of a month: "im dezmber", "Dezmeber"
  if (klingt || hat(/ im /) || q.trim().split(' ').length === 1) q = q.split(' ').map((w) => (w.length < 5 || w in MONAT ? w : Object.keys(MONAT).find((m) => m.length >= 5 && m[0] === w[0] && fastGleich(w, m)) ?? w)).join(' ');

  // ---- when ----
  /** takes the words out of the question; the first span found counts */
  const nimm = (r: RegExp, f: (m: RegExpExecArray) => Zeitraum | undefined) => { const m = zeit ? null : r.exec(q); if (!m) return; const z = f(m); if (z) { zeit = z; q = q.replace(m[0], ' '); } };
  const namen = Object.keys(MONAT).sort((a, b) => b.length - a.length).join('|'), feste = Object.keys(FESTE).join('|'), zeiten = Object.keys(JAHRESZEIT).join('|');
  // "letztes Jahr im Mai", "zu Weihnachten voriges Jahr": the year of the month or feast beside it
  let nimmJahr: number | undefined;
  if (hat(new RegExp(` (?:${namen}|${feste}|${zeiten}) `))) q = q.replace(new RegExp(` (?:im |in )?(?:(dieses|heuriges) jahr|(heuer)|${LETZT} jahr)(?= )`), (_m, dies?: string, heuer?: string) => { nimmJahr = dies || heuer ? J : J - 1; return ''; });
  /** a year of two digits is one of the last ten; anything else ("Mai 12") is none and takes the match back (NaN) */
  const jahrVon = (y?: string) => { if (!y) return nimmJahr; const j = y.length === 2 ? 2000 + Number(y) : Number(y); return y.length === 2 && (j > J || j < J - 9) ? NaN : j; };
  const tagDa = (t: number, m: number, y?: number): Zeitraum | undefined => {
    if (Number.isNaN(y) || m < 0 || m > 11 || t < 1 || t > new Date(y ?? 2024, m + 1, 0).getDate()) return undefined;
    let j = y ?? (tag(J, m, t) > jetzt ? J - 1 : J); while (t > new Date(j, m + 1, 0).getDate()) j -= 1;   // (29.2.)
    return { von: tag(j, m, t), bis: tag(j, m, t + 1), wort: `${t}. ${MONATE[m]}${j === J ? '' : ` ${j}`}` };
  };
  const monatDa = (m: number, y?: number): Zeitraum | undefined => { if (Number.isNaN(y)) return undefined; const j = y ?? (m > M ? J - 1 : J); return { von: tag(j, m, 1), bis: tag(j, m + 1, 1), wort: `${MONATE[m]}${j === J ? '' : ` ${j}`}` }; };
  const kurz = (at: number) => { const x = new Date(at), j = x.getFullYear(); return `${x.getDate()}.${x.getMonth() + 1}.${j === J ? '' : String(j).slice(2)}`; };
  nimm(/ (?:am )?(\d{1,2})\. ?(\d{1,2})\.(?: ?(\d{4}|\d{2}))?(?= )/, (m) => tagDa(Number(m[1]), Number(m[2]) - 1, jahrVon(m[3])));
  // without the last dot only where nothing else can be meant: 12.5 is a length and 1.2 a version, 24.12 alone is a day
  nimm(/ (am )?(\d{1,2})\.(0[1-9]|1[0-2])(?= )/, (m) => (m[1] || klingt || m[0].trim() === q.trim() ? tagDa(Number(m[2]), Number(m[3]) - 1, jahrVon()) : undefined));
  for (const y of ['\\d{4}|\\d{2}', '\\d{4}']) {   // ("Dezember 26" is a year, "Mai 12" is May and a 12)
    nimm(new RegExp(` (?:am )?(\\d{1,2})\\.? (${namen})(?: (${y}))?(?= )`), (m) => tagDa(Number(m[1]), MONAT[m[2]], jahrVon(m[3])));
    nimm(new RegExp(` (?:im )?(?:${LETZT} )?(${namen})\\.?(?: (${y}))?(?= )`), (m) => monatDa(MONAT[m[1]], jahrVon(m[2])));
  }
  nimm(new RegExp(` (?:zu |an |um |ueber )?(?:${LETZT} )?(${feste})(?: (\\d{4}))?(?= )`), (m) => { const [wann, n, w] = FESTE[m[1]], da = (j: number) => tag(j, ...wann(j)), j = jahrVon(m[2]) ?? (da(J) > jetzt ? J - 1 : J), [mo, t] = wann(j); return { von: da(j), bis: tag(j, mo, t + n), wort: `${w}${j === J ? '' : ` ${j}`}` }; });
  nimm(new RegExp(` (im |${LETZT} )?(${zeiten})(?: (\\d{4}))?(?= )`), (m) => {
    if (m[1] === 'im ') m[1] = ''; else if (!m[1] && !m[3] && nimmJahr === undefined) return undefined;   // ("die Sommer Vase": no time)
    if (!m[1] && !m[3] && nimmJahr === undefined && !klingt) return undefined;
    const [mo, w] = JAHRESZEIT[m[2]], da = (j: number) => tag(j, mo, 1), ende = (j: number) => tag(j, mo + 3, 1); let j = jahrVon(m[3]) ?? J; while (da(j) > jetzt || (m[1] && !m[3] && ende(j) > jetzt)) j -= 1;
    return { von: da(j), bis: ende(j), wort: `${w} ${mo === 11 ? `${j}/${String(j + 1).slice(2)}` : j}` };
  });
  nimm(/ (vorgestern|gestern|heute)(?= )/, (m) => { const n = ['heute', 'gestern', 'vorgestern'].indexOf(m[1]); return { von: tag(J, M, T - n), bis: tag(J, M, T - n + 1), wort: m[1].charAt(0).toUpperCase() + m[1].slice(1) }; });
  nimm(new RegExp(` (?:am |(${LETZT}) )?(${WOCHENTAG.join('|')})(?= )`), (m) => { if (!m[1] && !klingt) return undefined; const w = WOCHENTAG.indexOf(m[2]), von = tag(J, M, T - (((d.getDay() - w + 7) % 7) || 7)), x = new Date(von); return { von, bis: tag(x.getFullYear(), x.getMonth(), x.getDate() + 1), wort: `${WOCHENTAGE[w]}, ${x.getDate()}. ${MONATE[x.getMonth()]}` }; });
  nimm(new RegExp(` (?:am |uebers |(${LETZT}) )wochenende(?= )`), (m) => { if (!m[1] && !klingt) return undefined; const w = d.getDay(), sa = T - ((w + 1) % 7) - (m[1] && (w === 6 || w === 0) ? 7 : 0), x = new Date(J, M, sa); return { von: x.getTime(), bis: tag(J, M, sa + 2), wort: `Wochenende vom ${x.getDate()}. ${MONATE[x.getMonth()]}` }; });
  nimm(/ (?:vor kurzem|neulich|kuerzlich|vor (?:ein paar|einigen|wenigen) tagen)(?= )/, () => ({ von: tag(J, M, T - 14), bis: tag(J, M, T + 1), wort: 'Letzte 14 Tage' }));
  nimm(new RegExp(` (?:in )?(?:den |die |der )?(?:letzten?|vergangenen?|vorigen?) (\\d{1,3}|[a-z]+) (tage?|wochen?|monate?|jahre?)n?(?= )`), (m) => {
    const n = zahl(m[1]); if (!n) return undefined; const u = m[2][0];
    return { von: u === 't' ? tag(J, M, T - n) : u === 'w' ? tag(J, M, T - 7 * n) : u === 'm' ? tag(J, M - n, T) : tag(J - n, M, T), bis: tag(J, M, T + 1), wort: `Letzte ${m[1]} ${m[2].charAt(0).toUpperCase()}${m[2].slice(1)}`.replace('fuenf', 'fünf').replace('zwoelf', 'zwölf') };
  });
  nimm(/ vor (\d{1,3}|[a-z]+) (tag|tagen|wochen?|monat|monaten|jahr|jahren)(?= )/, (m) => {
    const n = zahl(m[1]); if (!n) return undefined;
    // Weeks, months and years are said roughly: the days around that day. (Never the whole calendar month or year before: on 2 January "vor einem Jahr" listed the prints of two days ago.)
    const u = m[2][0], um = u === 't' ? 0 : u === 'w' ? 3 : u === 'm' ? (n > 1 ? 14 : 7) : n > 1 ? 90 : 30;
    const [j, mo, t] = u === 't' ? [J, M, T - n] : u === 'w' ? [J, M, T - 7 * n] : u === 'm' ? [J, M - n, Math.min(T, new Date(J, M - n + 1, 0).getDate())] : [J - n, M, Math.min(T, new Date(J - n, M + 1, 0).getDate())];
    const von = tag(j, mo, t - um), bis = Math.min(tag(j, mo, t + um + 1), tag(J, M, T + 1)), wort = `Vor ${m[1].replace('fuenf', 'fünf').replace('zwoelf', 'zwölf')} ${m[2].charAt(0).toUpperCase()}${m[2].slice(1)}`;
    return { von, bis, wort: u === 't' || u === 'w' ? wort : `${wort} (${kurz(von)} bis ${kurz(bis - 1)})` };
  });
  nimm(/ (?:in |im )?(diese[rnms]?|letzte[rnms]?|vorige[rnms]?|vergangene[rnms]?) (woche|monat|jahr)(?= )/, (m) => {
    const n = m[1].startsWith('diese') ? 0 : 1, mo = T - ((d.getDay() + 6) % 7);
    return m[2] === 'woche' ? { von: tag(J, M, mo - 7 * n), bis: tag(J, M, mo - 7 * n + 7), wort: n ? 'Letzte Woche' : 'Diese Woche' }
      : m[2] === 'monat' ? { von: tag(J, M - n, 1), bis: tag(J, M - n + 1, 1), wort: n ? 'Letzter Monat' : 'Dieser Monat' } : { von: tag(J - n, 0, 1), bis: tag(J - n + 1, 0, 1), wort: `${J - n}` };
  });
  nimm(/ heuer(?= )/, () => ({ von: tag(J, 0, 1), bis: tag(J + 1, 0, 1), wort: `${J}` }));
  nimm(/ (?:im jahr |im |jahr )?(20\d{2})(?= )/, (m) => { const j = Number(m[1]); return j > J ? undefined : { von: tag(j, 0, 1), bis: tag(j + 1, 0, 1), wort: `${j}` }; });

  // the past without a day: "letzter Druck", "was habe ich zuletzt gedruckt", "wann habe ich den Clip gedruckt"
  const zuletzt = !zeit && (vergangen || (hat(/ (?:letzte[rnms]?|juengste[rnms]?|zuletzt) /) && (druck || projekt)));
  if (!zeit && !zuletzt) return undefined;
  // "heute" alone is the day, not the past
  if (zeit?.wort === 'Heute' && !vergangen) return undefined;
  if (zeit && zeit.von > jetzt) return undefined;
  const rest = q.replace(/[^\p{L}\p{N}+#-]+/gu, ' ').trim().split(' ').filter((x) => x && !FUELL.test(x) && !fragewoerter.has(x));
  return { zeit, zuletzt, nach: druck && !projekt ? 'druck' : projekt && !druck ? 'projekt' : 'alles', rest, vergangen, ...(nur ? { nur } : {}), ...(menge ? { menge } : {}) };
}
