// node scripts/druckgeschichten-test.mjs   prints told as random stories: two devices plan, start, change the spool, book, correct,
// remove and enter prints, weigh and book by hand, without a network, with lost answers, both at once. At the end the grams of every
// spool and the hours of every printer must come out. First the stories that once did not, then a fixed portion of others.
// More of them: node scripts/geschichten.mjs --bis=3000 --zeig=1 --nur=book,weigh,plan,begin,finish,cancel,change,colours,swap,correct,remove,past,clock,undo
import { play, story } from './geschichten/stories.mjs';
const only = 'book,weigh,plan,begin,finish,cancel,change,colours,swap,correct,remove,past,clock,undo'.split(',');
// (what they were, by the seed: booked twice without a network, a correction that crossed a booking, a removal on both sides, a spool
// changed here and the result booked there, a printer that two prints had started on, an answer that never came)
const EINST = [325, 353, 449, 486, 703, 813, 842, 1026, 1283, 1378, 1429, 1451, 1477, 1501, 1522, 1642, 1659, 1933, 2085, 2112, 2221, 2432, 2532, 2593, 2726, 2784, 2934];
let bad = 0; const wrong = [];
for (const [title, seeds] of [['the ones that once did not come out', EINST], ['a portion of others', Array.from({ length: 150 }, (_, i) => i + 1)]]) {
  let n = 0; for (const seed of seeds) { const o = { seed, only, windows: 2 }, { faults } = await play(story(seed, 14, o), o); if (faults.length) { bad += 1; n += 1; wrong.push(`  seed ${seed}: ${faults[0].kind}: ${faults[0].what.slice(0, 200)}`); } }
  console.log(`${n ? 'FAILED' : 'OK    '} ${title}: ${seeds.length} stories${n ? `, ${n} with a fault` : ''}`);
}
if (bad) console.log(wrong.join('\n')); process.exit(bad ? 1 : 0);
