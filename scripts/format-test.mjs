// node scripts/format-test.mjs   every formatter of src/lib/format.ts (dates, numbers, durations, relative time, counts with
// their noun, words for stored keys, folding for the search), without a browser.
// Set the workshop time zone before the module builds its date formatters, including on UTC runners.
process.env.TZ = 'Europe/Vienna';
const f = await import('../src/lib/format.ts');
const { id, nowIso, fmtLongDate, fmtDate, fmtTime, fmtDayShort, fmtNum, fmtEur, fmtGrams, fmtDuration, relTime, mehr, resultLabel, clamp, fold } = f;
let bad = 0, known = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
// A weakness the test found and the app still has: printed as NOTE, not counted as a failure (the test must not be bent to
// hide it, and app code is not this test's to change). Once it is mended the line reads OK.
const bekannt = (name, stillThere, info = '') => { if (stillThere) known += 1; console.log(`${stillThere ? 'NOTE' : 'OK  '} ${name} ${stillThere ? '· known finding, still there: ' + info : '(mended)'}`); };
const J = (x) => JSON.stringify(x);
// ICU separates thousands with a no-break space (U+00A0) or a narrow one (U+202F) depending on its version: both read as a space here
const sp = (s) => String(s).replace(/[\u00a0\u202f]/g, ' ');
const each = (fn, cases) => cases.every(([arg, want]) => sp(fn(...[].concat(arg))) === want);
const wrong = (fn, cases) => J(cases.filter(([arg, want]) => sp(fn(...[].concat(arg))) !== want).map(([arg, want]) => [arg, want, sp(fn(...[].concat(arg)))]));

// ---- ids and the clock ----
const ids = Array.from({ length: 5000 }, () => id('p'));
ok('ids: 5000 in a row are all different', new Set(ids).size === ids.length);
ok('ids: the prefix comes first, "x" without one; only letters, digits and one hyphen', ids.every((x) => /^p-[a-z0-9]+$/.test(x)) && /^x-[a-z0-9]+$/.test(id()), J([ids[0], id()]));
const n0 = Date.now(), iso = nowIso();
ok('nowIso: an ISO time in UTC of this moment', /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(iso) && Math.abs(new Date(iso).getTime() - n0) < 2000, iso);

// ---- dates and times, workshop time (Europe/Vienna) ----
ok('long date: weekday, day, month in words, year', fmtLongDate(new Date(2026, 10, 13, 12, 40)) === 'Freitag, 13. November 2026', fmtLongDate(new Date(2026, 10, 13, 12, 40)));
ok('long date: 1 March of a leap year', fmtLongDate(new Date(2028, 2, 1)) === 'Mittwoch, 1. März 2028', fmtLongDate(new Date(2028, 2, 1)));
ok('short date: two digits each', fmtDate('2026-11-13T11:40:00.000Z') === '13.11.2026' && fmtDate('2026-03-05T08:00:00.000Z') === '05.03.2026', J([fmtDate('2026-11-13T11:40:00.000Z'), fmtDate('2026-03-05T08:00:00.000Z')]));
ok('short date: the local day counts, not the UTC day (23:30 UTC on New Year\'s Eve is 1 January in Vienna)', fmtDate('2026-12-31T23:30:00.000Z') === '01.01.2027', fmtDate('2026-12-31T23:30:00.000Z'));
ok('short date: a date without a time is that day', fmtDate('2026-11-13') === '13.11.2026', fmtDate('2026-11-13'));
ok('short date: nothing, empty or broken gives a dash, never "Invalid Date"', fmtDate() === '–' && fmtDate('') === '–' && fmtDate('morgen') === '–', J([fmtDate(), fmtDate(''), fmtDate('morgen')]));
ok('time: 24 hours with two digits, from a text and from a Date', fmtTime('2026-11-13T11:40:00.000Z') === '12:40' && fmtTime(new Date(2026, 5, 1, 7, 5)) === '07:05', J([fmtTime('2026-11-13T11:40:00.000Z'), fmtTime(new Date(2026, 5, 1, 7, 5))]));
ok('time: summer time is two hours ahead of UTC, midnight is 00', fmtTime('2026-07-01T22:05:00.000Z') === '00:05', fmtTime('2026-07-01T22:05:00.000Z'));
ok('time: the night the clocks go back (25.10.2026): 00:30 UTC is 02:30 summer time, 01:30 UTC is 02:30 winter time', fmtTime('2026-10-25T00:30:00.000Z') === '02:30' && fmtTime('2026-10-25T01:30:00.000Z') === '02:30', J([fmtTime('2026-10-25T00:30:00.000Z'), fmtTime('2026-10-25T01:30:00.000Z')]));
{ const gut = ['2026-11-13', '2026-11-13T11:40:00.000Z', '9999-12-31'], nein = ['', 'foo', 'foo 5', '12/30/2026', '2026-13-45', '+275760-09-13T00:00:00.000Z', '-271821-04-20', 7, null, undefined, {}]; ok('datumLesen: a day or a moment as the app writes it, unchanged; anything else is none', J(gut.map(f.datumLesen)) === J(gut) && nein.every((x) => f.datumLesen(x) === undefined)); }
ok('time and weekday: a moment that is none reads „–“', fmtTime('foo') === '–' && fmtDayShort('') === '–');
ok('weekday in short: two letters, the local day', fmtDayShort('2026-11-13T11:40:00.000Z') === 'Fr' && fmtDayShort('2026-11-15T23:30:00.000Z') === 'Mo', J([fmtDayShort('2026-11-13T11:40:00.000Z'), fmtDayShort('2026-11-15T23:30:00.000Z')]));
ok('weekday in short: all seven', J(['09', '10', '11', '12', '13', '14', '15'].map((d) => fmtDayShort(`2026-11-${d}T11:00:00.000Z`))) === J(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']), J(['09', '10', '11', '12', '13', '14', '15'].map((d) => fmtDayShort(`2026-11-${d}T11:00:00.000Z`))));

// ---- numbers, money, weight ----
let c = [[1234.5, '1 235'], [[1234.5, 1], '1 234,5'], [[0.125, 2], '0,13'], [999, '999'], [1000, '1 000'], [12345678, '12 345 678'], [0, '0'], [[7, 2], '7,00'], [-3.5, '−4'], [2.5, '3']];
ok('numbers: comma for decimals, a space between thousands, the asked digits exactly, half rounds away from zero', each(fmtNum, c), wrong(fmtNum, c));
c = [[12.5, '€ 12,50'], [0, '€ 0,00'], [1234.567, '€ 1.234,57'], [-3, '-€ 3,00']];
ok('euro: sign in front, two digits, a point between thousands (Austrian money format)', each(fmtEur, c), wrong(fmtEur, c));
c = [[0, '0 g'], [38, '38 g'], [999, '999 g'], [1000, '1,00 kg'], [1234, '1,23 kg'], [12345.678, '12,35 kg']];
ok('weight: grams below a kilogram, kilograms with two digits from 1000 g', each(fmtGrams, c), wrong(fmtGrams, c));
c = [[999.4, '999 g'], [999.5, '1,00 kg'], [999.6, '1,00 kg'], [999.99, '1,00 kg'], [1004.9, '1,00 kg']];
ok('weight: the step to kilograms follows the rounded value (999,6 g is "1,00 kg", never "1 000 g")', each(fmtGrams, c), wrong(fmtGrams, c));

// ---- durations ----
c = [[0, '0 min'], [0.4, '0 min'], [1, '1 min'], [59, '59 min'], [59.5, '1 h'], [60, '1 h'], [61, '1 h 01 min'], [125, '2 h 05 min'], [600, '10 h'], [1505, '25 h 05 min'], [-10, '0 min']];
ok('duration: minutes alone, full hours alone, else "h mm min"; rounded to the minute first; never negative; hours are not folded into days', each(fmtDuration, c), wrong(fmtDuration, c));
ok('duration: a value that is no number gives a dash, never "NaN h NaN min"', fmtDuration(NaN) === '–' && fmtDuration(undefined) === '–' && fmtDuration(Infinity) === '–' && fmtDuration(-Infinity) === '–', J([fmtDuration(NaN), fmtDuration(undefined), fmtDuration(Infinity)]));

// ---- relative time, against a fixed moment: Friday 13.11.2026, 12:40 in Vienna ----
const NOW = new Date('2026-11-13T11:40:00.000Z').getTime(); const S = 1000, M = 60 * S, H = 60 * M, D = 24 * H;
const rel = (ms) => relTime(new Date(NOW + ms).toISOString(), NOW);
const relAll = (cases) => cases.every(([ms, want]) => rel(ms) === want), relWrong = (cases) => J(cases.filter(([ms, want]) => rel(ms) !== want).map(([ms, want]) => [ms / S + ' s', want, rel(ms)]));
c = [[0, 'gleich'], [-1 * S, 'gerade eben'], [-59 * S, 'gerade eben'], [59 * S, 'gleich']];
ok('relative: within a minute "gerade eben" behind and "gleich" ahead', relAll(c), relWrong(c));
c = [[-60 * S, 'vor 1 min'], [-89 * S, 'vor 1 min'], [-90 * S, 'vor 2 min'], [-25 * M, 'vor 25 min'], [60 * S, 'in 1 min'], [45 * M, 'in 45 min']];
ok('relative: minutes, rounded, "vor" and "in"', relAll(c), relWrong(c));
c = [[-1 * H, 'vor 1 h'], [-90 * M, 'vor 2 h'], [-5 * H, 'vor 5 h'], [3 * H, 'in 3 h'], [23 * H, 'in 23 h']];
ok('relative: hours from one hour on', relAll(c), relWrong(c));
c = [[-1 * D, 'gestern'], [1 * D, 'morgen'], [-2 * D, 'vor 2 Tagen'], [2 * D, 'in 2 Tagen'], [-13 * D, 'vor 13 Tagen'], [6 * D, 'in 6 Tagen']];
ok('relative: "gestern" and "morgen" for one day, then "vor/in N Tagen" (dative)', relAll(c), relWrong(c));
ok('relative: from fourteen days on the date itself', rel(-14 * D) === '30.10.2026' && rel(14 * D) === '27.11.2026' && rel(-400 * D) === fmtDate(new Date(NOW - 400 * D).toISOString()), J([rel(-14 * D), rel(14 * D)]));
ok('relative: a broken date gives a dash', relTime('nix', NOW) === '–' && relTime('', NOW) === '–', J([relTime('nix', NOW), relTime('', NOW)]));
ok('relative: without a second argument it reckons from now', ['gerade eben', 'gleich'].includes(relTime(new Date().toISOString())) && relTime(new Date(Date.now() - 3 * H).toISOString()) === 'vor 3 h', relTime(new Date().toISOString()));
c = [[-(59 * M + 29 * S), 'vor 59 min'], [-(59 * M + 30 * S), 'vor 1 h'], [-(59 * M + 40 * S), 'vor 1 h'], [59 * M + 40 * S, 'in 1 h'], [-(89 * M + 59 * S), 'vor 1 h']];
ok('relative: the unit follows the rounded number: from 59 min 30 s on it is "1 h", never "60 min"', relAll(c), relWrong(c));
c = [[-(23 * H + 29 * M), 'vor 23 h'], [-(23 * H + 30 * M), 'gestern'], [-(23 * H + 40 * M), 'gestern'], [23 * H + 40 * M, 'morgen'], [23 * H + 29 * M, 'in 23 h']];
ok('relative: from 23 h 30 min on it is a day, never "24 h"', relAll(c), relWrong(c));
// days are calendar days of the workshop, not elapsed hours
const at = (d, h, mi = 0, mo = 10) => new Date(2026, mo, d, h, mi).getTime(), relAt = (ts, now) => relTime(new Date(ts).toISOString(), now);
c = [[at(11, 22), at(13, 8), 'vor 2 Tagen'], [at(15, 0, 30), at(13, 15), 'in 2 Tagen'], [at(12, 0, 10), at(13, 23), 'gestern'], [at(14, 23, 50), at(13, 0, 10), 'morgen'], [at(12, 22), at(13, 8), 'vor 10 h'], [at(14, 6), at(13, 20), 'in 10 h']];
ok('relative: "gestern"/"morgen" are the calendar days next to today (Wednesday 22:00 is "vor 2 Tagen" on Friday 08:00); under a day it stays hours', c.every(([ts, now, want]) => relAt(ts, now) === want), J(c.filter(([ts, now, want]) => relAt(ts, now) !== want).map(([ts, now, want]) => [new Date(ts).toISOString(), want, relAt(ts, now)])));
c = [[-(13 * D + 11 * H), 'vor 13 Tagen'], [-(13 * D + 13 * H), '30.10.2026'], [13 * D + 11 * H, 'in 13 Tagen'], [13 * D + 12 * H, '27.11.2026']];
ok('relative: the date takes over at the fourteenth calendar day, "vor 14 Tagen" never appears', relAll(c), relWrong(c));
// the day the clocks go back (25.10.2026 has 25 hours) and the day they go forward (29.03.2026 has 23)
c = [[at(25, 0, 10, 9), at(25, 23, 50, 9), 'vor 25 h'], [at(25, 12, 0, 9), at(26, 12, 0, 9), 'gestern'], [at(28, 12, 0, 2), at(29, 12, 0, 2), 'vor 23 h'], [at(28, 11, 0, 2), at(29, 12, 0, 2), 'gestern']];
ok('relative: the clocks change: both ends of the 25-hour day are hours apart, not "gestern"; noon to noon is "gestern" in autumn (25 h) and "vor 23 h" in spring', c.every(([ts, now, want]) => relAt(ts, now) === want), J(c.filter(([ts, now, want]) => relAt(ts, now) !== want).map(([ts, now, want]) => [new Date(ts).toISOString(), want, relAt(ts, now)])));

// ---- a count with its noun ----
ok('mehr: one in the singular, everything else in the plural, also none', mehr(1, 'Projekt', 'Projekte') === '1 Projekt' && mehr(0, 'Projekt', 'Projekte') === '0 Projekte' && mehr(2, 'Projekt', 'Projekte') === '2 Projekte', J([mehr(1, 'Projekt', 'Projekte'), mehr(0, 'Projekt', 'Projekte'), mehr(2, 'Projekt', 'Projekte')]));
ok('mehr: large counts are written like every number', sp(mehr(1234, 'Rolle', 'Rollen')) === '1 234 Rollen', sp(mehr(1234, 'Rolle', 'Rollen')));
ok('mehr: the noun follows the number as it is shown: 1,2 and 0,5 read "1 Rolle", 1,5 reads "2 Rollen", 0,4 "0 Rollen"', mehr(1.2, 'Rolle', 'Rollen') === '1 Rolle' && mehr(0.5, 'Rolle', 'Rollen') === '1 Rolle' && mehr(1.5, 'Rolle', 'Rollen') === '2 Rollen' && mehr(0.4, 'Rolle', 'Rollen') === '0 Rollen', J([1.2, 0.5, 1.5, 0.4].map((n) => mehr(n, 'Rolle', 'Rollen'))));

// ---- words for stored keys ----
ok('result of a print: the three stored keys have their words', resultLabel('erfolg') === 'Erfolg' && resultLabel('nacharbeit') === 'Nacharbeit nötig' && resultLabel('fehldruck') === 'Fehldruck', J(['erfolg', 'nacharbeit', 'fehldruck'].map(resultLabel)));
ok('result of a print: none gives nothing, a key nobody knows is shown as it is', resultLabel() === '' && resultLabel('') === '' && resultLabel('abgebrochen') === 'abgebrochen', J([resultLabel(), resultLabel(''), resultLabel('abgebrochen')]));
ok('result of a print: no stored key is its own word', ['erfolg', 'nacharbeit', 'fehldruck'].every((k) => resultLabel(k) !== k));
const PROTO = ['constructor', 'toString', 'hasOwnProperty', '__proto__', 'valueOf'];
ok('result of a print: a key that is a property of every object ("constructor", "toString", "__proto__") is a key nobody knows, shown as it is', PROTO.every((k) => resultLabel(k) === k), J(PROTO.map((k) => typeof resultLabel(k))));
if (f.sourceLabel) {
  ok('source of a consumption value: "Messung" and "Schätzung", none gives nothing, an unknown key stays', f.sourceLabel('messung') === 'Messung' && f.sourceLabel('schaetzung') === 'Schätzung' && f.sourceLabel() === '' && f.sourceLabel('zaehler') === 'zaehler', J(['messung', 'schaetzung', undefined, 'zaehler'].map(f.sourceLabel)));
  ok('source of a consumption value: "constructor" and its kin are keys nobody knows', PROTO.every((k) => f.sourceLabel(k) === k), J(PROTO.map((k) => typeof f.sourceLabel(k))));
}

// ---- clamp ----
ok('clamp: inside stays, outside goes to the nearer end, the ends themselves stay', clamp(5, 0, 10) === 5 && clamp(-1, 0, 10) === 0 && clamp(11, 0, 10) === 10 && clamp(0, 0, 10) === 0 && clamp(10, 0, 10) === 10 && clamp(0.5, 0, 1) === 0.5);
ok('clamp: no number stays no number (callers check before)', Number.isNaN(clamp(NaN, 0, 10)));

// ---- folding for the search ----
ok('fold: lower case, umlauts written out, ß as ss', fold('Düse Größe ÄÖÜ') === 'duese groesse aeoeue' && fold('Straße') === 'strasse' && fold('STRASSE') === 'strasse', J([fold('Düse Größe ÄÖÜ'), fold('Straße'), fold('STRASSE')]));
ok('fold: typed without umlauts and typed with them meet', fold('Bewässerung') === fold('BEWAESSERUNG') && fold('Gehäuse') === fold('gehaeuse') && fold('Schlüssel') === fold('schluessel') && fold('weiß') === fold('WEISS'));
ok('fold: the capital ß too, digits and signs stay, nothing is trimmed', fold('GROẞ') === 'gross' && fold(' PETG #3 ') === ' petg #3 ' && fold('') === '', J([fold('GROẞ'), fold(' PETG #3 ')]));
ok('fold: letters of other languages stay as they are (only lower case)', fold('Café Ø') === 'café ø', fold('Café Ø'));
ok('fold: twice is the same as once', ['Düse', 'Straße', 'ÄÖÜ ẞ', 'aeoeue'].every((x) => fold(fold(x)) === fold(x)));

// ---- names of files ----
ok('klarname: one plain line, no character that turns the reading direction', f.klarname(' Vase\u202e\n gnp\u0007 ') === 'Vase gnp' && 'a\u200bb'.replace(f.UNSICHTBAR, '') === 'ab', J(f.klarname(' Vase\u202e\n gnp\u0007 ')));
ok('ohneEndung: what a slicer hangs on a name goes, anything else stays', J(['Vase.gcode.3mf', 'Vase.3mf', 'Vase.gcode', 'Vase.STL', 'Vase v0.2', 'Brief.pdf', ''].map(f.ohneEndung)) === J(['Vase', 'Vase', 'Vase', 'Vase', 'Vase v0.2', 'Brief.pdf', '']), J(['Vase.gcode.3mf', 'Vase.STL'].map(f.ohneEndung)));

// ---- nothing exported is left out ----
const tested = ['id', 'nowIso', 'fmtLongDate', 'fmtDate', 'fmtTime', 'fmtDayShort', 'fmtNum', 'fmtEur', 'fmtGrams', 'fmtDuration', 'relTime', 'mehr', 'resultLabel', 'sourceLabel', 'clamp', 'fold', 'kurzTag', 'wann', 'tagUhr', 'fmtTagKurz', 'UNSICHTBAR', 'klarname', 'ohneEndung', 'datumLesen'];
const fresh = Object.keys(f).filter((k) => !tested.includes(k));
ok('every export of format.ts has a test here', fresh.length === 0, `without a test: ${fresh.join(', ')}`);

ok('a moment that may not be today: "gestern 22:00", a date after that, the year only when it is another one', J(['2026-12-31T14:05:00+01:00', '2026-12-30T22:00:00+01:00', '2027-01-01T06:30:00+01:00', '2026-12-28T22:00:00+01:00'].map((t) => f.wann(t, new Date(2026, 11, 31, 15)))) === J(['heute 14:05', 'gestern 22:00', 'morgen 06:30', 'am 28.12. um 22:00']) && f.wann('2026-12-28T22:00:00+01:00', new Date(2027, 0, 5)) === 'am 28.12.2026 um 22:00' && f.wann(undefined) === '–', J([f.wann('2026-12-30T22:00:00+01:00', new Date(2026, 11, 31, 15)), f.wann('2026-12-28T22:00:00+01:00', new Date(2027, 0, 5))]));
ok('nothing is „-0“ (−0,3 °C in January)', f.fmtNum(-0.3) === '0' && f.fmtNum(-0.04, 1) === '0,0' && f.fmtNum(-0.6) === '−1' && f.fmtNum(-0.06, 1) === '−0,1' && f.fmtNum(0.4) === '0', [f.fmtNum(-0.3), f.fmtNum(-0.6)]);
ok('a short date names its year only when it is not this one (a list over the turn of the year)', f.kurzTag('2026-12-31T18:00:00+01:00', new Date(2026, 11, 31)) === '31.12.' && f.kurzTag('2026-12-31T18:00:00+01:00', new Date(2027, 0, 8)) === '31.12.26' && f.kurzTag('2027-01-01T00:30:00+01:00', new Date(2027, 0, 8)) === '01.01.' && f.kurzTag(undefined) === '–' && f.kurzTag('x') === '–');
ok('the short day of the head line', f.fmtTagKurz(new Date(2026, 11, 31)) === 'Do, 31. Dez.' && f.fmtTagKurz(new Date(2026, 4, 3)) === 'So, 3. Mai', f.fmtTagKurz(new Date(2026, 11, 31)));
{ const j = new Date(2026, 11, 31, 22), t = (m, d, h) => f.tagUhr(new Date(m > 6 ? 2026 : 2027, m, d, h, 30), j), da = [t(11, 31, 23), t(0, 1, 1), t(0, 2, 9), t(0, 7, 9), t(11, 30, 9)];
  ok('a time in a line of numbers names its day once it is not today', J(da) === J(['23:30', 'morgen 01:30', 'Sa 09:30', '07.01. 09:30', '30.12. 09:30']), J(da)); }
console.log(bad ? `${bad} failed` : `all passed${known ? ` (${known} known finding${known === 1 ? '' : 's'} noted)` : ''}`); process.exit(bad ? 1 : 0);
