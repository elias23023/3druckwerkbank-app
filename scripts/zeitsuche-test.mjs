// node scripts/zeitsuche-test.mjs   the time in a question about the past (src/lib/zeitsuche.ts), without a browser.
process.env.TZ = 'Europe/Vienna';
import { ostersonntag, zeitfrage } from '../src/lib/zeitsuche.ts';
let bad = 0; const J = JSON.stringify, ok = (name, good, info) => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name}${good ? '' : ` | ${J(info)}`}`); };
const W = new Set('wann wie viel was welche ich habe hab hat haben den die der das ist sind war im am in vor von zu ein eine mein wurde'.split(' ')), jetzt = new Date(2027, 0, 29, 11, 0).getTime();
const f = (q, t = jetzt) => { const z = zeitfrage(q, t, W); if (!z) return undefined; const s = (x) => { const d = new Date(x); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`; }; return [z.zeit ? `${s(z.zeit.von)}-${s(z.zeit.bis - 1)}` : 'zuletzt', z.nach, z.rest.join(' '), z.zeit?.wort ?? '']; };
const soll = (q, ...e) => ok(`„${q}“`, J(f(q)) === J(e), f(q));
soll('letzter Druck', 'zuletzt', 'druck', '', '');
soll('was habe ich zuletzt gedruckt', 'zuletzt', 'druck', '', '');
soll('wann habe ich den Clip gedruckt?', 'zuletzt', 'druck', 'clip', '');
soll('Jänner', '1.1.2027-31.1.2027', 'alles', '', 'Jänner');
soll('Feber', '1.2.2026-28.2.2026', 'alles', '', 'Februar 2026');
soll('im Dezember gedruckt', '1.12.2026-31.12.2026', 'druck', '', 'Dezember 2026');
soll('drucke märz 2025', '1.3.2025-31.3.2025', 'druck', '', 'März 2025');
soll('5.1.', '5.1.2027-5.1.2027', 'alles', '', '5. Jänner');
soll('31.12.', '31.12.2026-31.12.2026', 'alles', '', '31. Dezember 2026');
soll('5. 1. 26', '5.1.2026-5.1.2026', 'alles', '', '5. Jänner 2026');
soll('5. Jänner', '5.1.2027-5.1.2027', 'alles', '', '5. Jänner');
soll('gestern', '28.1.2027-28.1.2027', 'alles', '', 'Gestern');
soll('was habe ich vor drei Wochen gedruckt', '5.1.2027-11.1.2027', 'druck', '', 'Vor drei Wochen');
soll('vor 2 tagen', '27.1.2027-27.1.2027', 'alles', '', 'Vor 2 Tagen');
soll('vor einem Monat', '22.12.2026-5.1.2027', 'alles', '', 'Vor einem Monat (22.12.26 bis 5.1.)');
soll('vor einem Jahr', '30.12.2025-28.2.2026', 'alles', '', 'Vor einem Jahr (30.12.25 bis 28.2.26)');
soll('letzte Woche', '18.1.2027-24.1.2027', 'alles', '', 'Letzte Woche');
soll('letztes Jahr fertige Projekte', '1.1.2026-31.12.2026', 'projekt', '', '2026');
soll('silvester', '31.12.2026-31.12.2026', 'alles', '', 'Silvester 2026');
soll('kabelclips jänner', '1.1.2027-31.1.2027', 'alles', 'kabelclips', 'Jänner');
soll('was habe ich heute gedruckt', '29.1.2027-29.1.2027', 'druck', '', 'Heute');
for (const q of ['was heute', 'heute', 'wann ist der druck fertig', 'wird der druck heute fertig', 'version 1.2', 'v1.2.', 'maibaum', '32.1.', '30.2.', 'halter', 'letzte rolle', 'vor dem druck', 'was druckt gerade', '2031'])
  ok(`„${q}“ is no question about the past`, f(q) === undefined, f(q));
// the forms people type on a day (31.12.2026: all of these found nothing, or the print that was running)
soll('24.12', '24.12.2026-24.12.2026', 'alles', '', '24. Dezember 2026');
soll('Mrz', '1.3.2026-31.3.2026', 'alles', '', 'März 2026');
soll('dezember 26', '1.12.2026-31.12.2026', 'alles', '', 'Dezember 2026');
soll('voriges Jahr im Mai', '1.5.2026-31.5.2026', 'alles', '', 'Mai 2026');
soll('im Dezember letztes Jahr', '1.12.2026-31.12.2026', 'alles', '', 'Dezember 2026');
soll('letzten Montag', '25.1.2027-25.1.2027', 'alles', '', 'Montag, 25. Jänner');
soll('am Freitag gedruckt', '22.1.2027-22.1.2027', 'druck', '', 'Freitag, 22. Jänner');
soll('letztes Wochenende', '23.1.2027-24.1.2027', 'alles', '', 'Wochenende vom 23. Jänner');
soll('Heiligabend', '24.12.2026-24.12.2026', 'alles', '', 'Heiligabend 2026');
soll('zu Ostern', '3.4.2026-6.4.2026', 'alles', '', 'Ostern 2026');
soll('vor vierzehn Tagen', '15.1.2027-15.1.2027', 'alles', '', 'Vor vierzehn Tagen');
soll('letzte 7 Tage', '22.1.2027-29.1.2027', 'alles', '', 'Letzte 7 Tage');
soll('heuer', '1.1.2027-31.12.2027', 'alles', '', '2027');
soll('was habe ich heuer gedruckt', '1.1.2027-31.12.2027', 'druck', '', '2027');
soll('im Winter gedruckt', '1.12.2026-28.2.2027', 'druck', '', 'Winter 2026/27');
soll('letzten Winter', '1.12.2025-28.2.2026', 'alles', '', 'Winter 2025/26');
soll('im dezmber gedruckt', '1.12.2026-31.12.2026', 'druck', '', 'Dezember 2026');
soll('letzter Fehldruck', 'zuletzt', 'druck', '', '');
soll('kürbislicht wann gedruckt', 'zuletzt', 'druck', 'kuerbislicht', '');
ok('what failed is asked for as such', zeitfrage('fehldrucke dezember', jetzt, W).nur === 'fehldruck' && zeitfrage('letzter druck', jetzt, W).nur === undefined);
// the turn of the year: a year ago is not the day before yesterday
{ const t = new Date(2027, 0, 2, 9).getTime(), n = new Date(2027, 0, 1, 0, 2).getTime(), bis = (q, x) => zeitfrage(q, x, W).zeit.bis;
  ok('on 2 January "vor einem Jahr" ends in winter 2026', bis('vor einem jahr', t) < new Date(2026, 1, 5).getTime(), f('vor einem jahr', t)); ok('on 1 January "vor einem Monat" does not hold yesterday', bis('vor einem monat', n) < new Date(2026, 11, 10).getTime(), f('vor einem monat', n)); }
// (ausdauer-9) one ending more or less, and the year after the season
for (const q of ['letzten winter', 'letzter winter', 'winter letztes jahr', 'voriger winter']) ok(`„${q}“`, /^1\.12\.202[56]-28\.2\.202[67]$/.test(f(q)?.[0] ?? ''), f(q));
for (const q of ['letzter sommer', 'sommer letztes jahr', 'sommer 2026', 'im sommer 2026']) ok(`„${q}“ is the summer of 2026`, f(q)?.[0] === '1.6.2026-31.8.2026', f(q));
ok('„winter 2025“ names its year', f('winter 2025')?.[0] === '1.12.2025-28.2.2026', f('winter 2025')); ok('a season inside a name stays a name', f('wann habe ich die sommer vase gedruckt')?.[0] === 'zuletzt', f('wann habe ich die sommer vase gedruckt'));
{ const m = (q) => zeitfrage(q, jetzt, W)?.menge; ok('„wieviel filament letztes jahr“ asks for the grams', m('wieviel filament letztes jahr') && m('wie viel material 2026') && !m('wieviel filament 2026 gekauft') && !m('was habe ich letztes jahr gedruckt'), m('wieviel filament letztes jahr')); }
ok('Easter by the calendar', J([2024, 2025, 2026, 2027, 2038].map(ostersonntag)) === J([[2, 31], [3, 20], [3, 5], [2, 28], [3, 25]]));
for (const q of ['12.5', '1.5 mm', '1.12 mm', 'v1.12', 'version 1.12', '0.4', 'montag', 'am montag müll', 'winterdeko', 'mein winter projekt', 'wann ist der clip fertig gedruckt', 'was wird gerade gedruckt', 'verbrauch']) ok(`„${q}“ is no time either`, f(q) === undefined, f(q));
ok('29.2. is the one of the last leap year', f('29.2.')?.[0] === '29.2.2024-29.2.2024' && f('29.2.2025') === undefined, f('29.2.'));
console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
