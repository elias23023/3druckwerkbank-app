// The second half of a double press after a sheet closed (src/lib/doppeltipp.ts). No browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nachDemBogen, schlucktTaste, schlucktTipp } from '../src/lib/doppeltipp.ts';

const taste = nachDemBogen({ at: 1000 }, 1010), tipp = nachDemBogen({ at: 1000, x: 200, y: 700 }, 1010);
assert(schlucktTaste(taste, 1260, false), 'Enter, and Enter again 250 ms later: the next print does not start');
assert(!schlucktTaste(taste, 1700, false), 'a deliberate Enter a moment later counts');
assert(schlucktTaste(taste, 5000, true), 'a held key repeats: never a start');
assert(!schlucktTaste({ ...taste, haelt: false }, 5000, true), '... once it was let go, repeating elsewhere is free');
assert(schlucktTipp(tipp, 1260, 204, 698), 'the second tap on the same spot');
assert(!schlucktTipp(tipp, 1260, 60, 698), 'another spot counts at once');
assert(!schlucktTipp(tipp, 1500, 200, 700), 'later it counts');
assert(!schlucktTaste(tipp, 1260, false) && !schlucktTipp(taste, 1260, 200, 700), 'a key after a tap and a tap after a key are two answers');
assert.equal(nachDemBogen(undefined, 1000), undefined, 'Escape, the back button');
assert.equal(nachDemBogen({ at: 1000 }, 1900), undefined, 'saved over the network: the press is long over');

const lies = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
assert.match(lies('ui/Sheet.tsx'), /nachDemBogen\(/, 'every sheet watches as it closes');
assert.match(lies('forms/DruckSheet.tsx'), /<Fragment key=\{modus\}>/, 'the foot of the print: another step has other buttons, not the same one with another word');
console.log('OK Doppeltipp · die zweite Hälfte eines Doppeldrucks startet nichts');
