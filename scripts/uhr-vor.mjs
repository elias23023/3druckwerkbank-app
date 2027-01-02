// Loaded before a test (node --import scripts/uhr-vor.mjs): the clock of this process starts at the moment in UHR and runs on from
// there.   UHR=2027-12-31T23:59:58+01:00 npm test   (scripts/alle-tests.mjs sets it for every test; a single one:
// UHR=… TZ=Europe/Vienna NODE_OPTIONS="--import ./scripts/uhr-vor.mjs" node scripts/<name>-test.mjs)
// Only Date is moved (`new Date()` and `Date.now()`): performance.now, timers and the times of files stay. A process the test starts
// itself sets its clock to UHR again at its own start, so it runs a little behind the test.
const Real = Date; const shift = Real.parse(process.env.UHR ?? '') - Real.now();
if (Number.isNaN(shift)) throw new Error(`UHR=${process.env.UHR ?? ''} is no moment: write it like 2027-12-31T23:59:58+01:00`);
class Moved extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + shift); } static now() { return Real.now() + shift; } }
globalThis.Date = Moved;
