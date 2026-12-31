// The light of a day for the card of the day (src/lib/tageslicht.ts): colours along the sun's way, hours of real sun, the words.
//   node scripts/tageslicht-test.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { sonnenWort, tageslicht } from '../src/lib/tageslicht.ts';
const tag = { date: '2026-12-31', code: 0, tmax: 8, tmin: 0, sunrise: '2026-12-31T08:00', sunset: '2026-12-31T16:00', daylightSec: 8 * 3600, precipSum: 0, ghiSum: 0 };
const h = (n, cloud, precip = 0, d = '2026-12-31') => ({ time: `${d}T${String(n).padStart(2, '0')}:00`, temp: 0, precipProb: 0, precip, code: 0, cloud, wind: 0, ghi: 0, isDay: true });
const voll = (cloud, precip) => Array.from({ length: 24 }, (_, i) => h(i, cloud, precip));
const klar = tageslicht(voll(0), tag);
assert.equal(klar.stunden, 8, 'a clear day has all its hours');
assert(klar.marks.every((m) => m.pos >= 0 && m.pos <= 1) && klar.marks.length >= 8);
assert.equal(tageslicht(voll(100), tag).stunden, 0); assert.equal(tageslicht(voll(50), tag).stunden, 4);
assert.notEqual(tageslicht(voll(0, 1), tag).marks[4].color, klar.marks[4].color, 'rain has its own colour');
assert.equal(tageslicht([...voll(0), ...Array.from({ length: 24 }, (_, i) => h(i, 0, 0, '2027-01-01'))], tag).stunden, 8, 'only the hours of the day itself');
assert.equal(tageslicht([], tag), null); assert.equal(tageslicht(voll(0), undefined), null);
assert.equal(sonnenWort({ marks: [], stunden: 7.5 }), '7,5 h Sonne'); assert.equal(sonnenWort({ marks: [], stunden: .5 }), 'kaum Sonne');
assert.equal(sonnenWort({ marks: [], stunden: 3 }, true), 'morgen 3 h'); assert.equal(sonnenWort({ marks: [], stunden: 0 }, true), 'morgen trüb'); assert.equal(sonnenWort(null), '');
// The card never gives its room back while the page is open (31.12.: without an answer of the weather service the page jumped 109 px after 8 s),
// and the strip of clouds exists for every season and every phase a look can ask for.
const karte = fs.readFileSync('src/ui/Tageskarte.tsx', 'utf8'), platz = karte.slice(karte.indexOf('function Tagesplatz'), karte.indexOf('export function Tageskarte'));
assert(platz.length > 200 && !/setTimeout|setDa|: null;\s*}/.test(platz), 'the room of the daylight has no timer');
assert(/\) : <Tagesplatz \/>\}/.test(karte), 'without a day the room always stands');
for (const s of ['fruehling', 'sommer', 'herbst', 'winter']) for (const p of ['daemmerung', 'morgen', 'mittag', 'abend', 'blau', 'nacht', 'regen']) assert(fs.existsSync(`public/img/sonnenpfad-${s}-${p}.webp`), `sonnenpfad-${s}-${p}`);
// the edge of the clouds lies on the ground line of the curve: the numbers of the drawing and of the stylesheet belong together
const [, H] = karte.match(/const W = 320, H = (\d+), B = 12 \+ H, D = 6, T = B \+ 16/), css = fs.readFileSync('src/styles/runde/tageskarte.css', 'utf8');
assert(css.includes(`100% * ${12 + +H} / ${28 + +H}`), 'ground line of the curve and edge of the clouds');
console.log('OK Tageslicht: Farben, Sonnenstunden, Wörter, Platz ohne Wetter, Wolkenstreifen');
