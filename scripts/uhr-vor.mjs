// Loaded before a test (node --import scripts/uhr-vor.mjs): the clock of this process starts at the moment in UHR and runs on from
// there.   UHR=2027-12-31T23:59:58+01:00 npm test   (scripts/alle-tests.mjs sets it for every test; a single one:
// UHR=… TZ=Europe/Vienna NODE_OPTIONS="--import ./scripts/uhr-vor.mjs" node scripts/<name>-test.mjs)
// Only the clock is moved (`new Date()`, `Date.now()`, `Date()`): performance.now, timers and the times of files stay, and a date
// stays a Date. The stand-in shares Date.prototype, so a date that Node, the database or a copy made is `instanceof Date` as before
// (a subclass of Date would not be: code that asks would take another branch here than in a real run). A process the test starts
// itself sets its clock to UHR again at its own start, so it runs a little behind the test.
const Real = Date; const shift = Real.parse(process.env.UHR ?? '') - Real.now();
if (Number.isNaN(shift)) throw new Error(`UHR=${process.env.UHR ?? ''} is no moment: write it like 2027-12-31T23:59:58+01:00`);
function Moved(...a) { if (!new.target) return new Real(Real.now() + shift).toString(); return Reflect.construct(Real, a.length ? a : [Real.now() + shift], new.target); }
Object.setPrototypeOf(Moved, Real); Moved.prototype = Real.prototype; Real.prototype.constructor = Moved; Moved.now = () => Real.now() + shift;
Object.defineProperties(Moved, { name: { value: 'Date' }, length: { value: 7 } });
globalThis.Date = Moved;
