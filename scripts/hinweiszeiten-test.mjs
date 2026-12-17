import assert from 'node:assert/strict';
import { gueltigeRuhezeit, hinweisAnzeige, istLeise, leseRuhezeit, ruheStandard } from '../src/lib/hinweiszeiten.ts';

process.env.TZ = 'Europe/Vienna';
const nacht = Object.freeze({ aktiv: true, von: '22:00', bis: '07:00' });
const tag = Object.freeze({ aktiv: true, von: '12:40', bis: '13:00' });
const um = zeit => new Date('2026-12-17T' + zeit + ':00');

assert.deepEqual(ruheStandard, { ...nacht, aktiv: false });
assert.deepEqual(leseRuhezeit(JSON.stringify({ ...nacht, extra: 42 })), nacht);
for (const wert of [null, '', 'false', '{', '[]', 'null', ' '.repeat(97) + JSON.stringify(tag)]) {
  assert.deepEqual(leseRuhezeit(wert), ruheStandard);
}
for (const fehler of [{ aktiv: 'ja' }, { von: 22 }, { bis: '24:00' }, { bis: '07:60' },
  { von: '7:30' }, { bis: '22:00' }, { von: '' }, { bis: '00:00:00' }]) {
  const wert = { ...nacht, ...fehler };
  assert.equal(gueltigeRuhezeit(wert), false);
  assert.equal(istLeise(wert, um('23:00')), false);
  assert.deepEqual(leseRuhezeit(JSON.stringify(wert)), ruheStandard);
}
assert.equal(istLeise(ruheStandard, um('23:00')), false);
assert.equal(istLeise(nacht, new Date(NaN)), false);
for (const [zeit, still] of [['21:59', false], ['22:00', true], ['23:59', true], ['00:00', true],
  ['06:59', true], ['07:00', false]]) assert.equal(istLeise(nacht, um(zeit)), still, zeit);
for (const [zeit, still] of [['12:39', false], ['12:40', true], ['12:59', true], ['13:00', false]]) {
  assert.equal(istLeise(tag, um(zeit)), still, zeit);
}

// Vienna skips 02:00 in the spring and repeats it in the autumn.
const wechsel = { aktiv: true, von: '01:30', bis: '03:00' };
for (const [zeit, still] of [['2026-03-29T01:59:59+01:00', true], ['2026-03-29T03:00:00+02:00', false],
  ['2026-10-25T02:30:00+02:00', true], ['2026-10-25T02:30:00+01:00', true],
  ['2026-10-25T03:00:00+01:00', false]]) assert.equal(istLeise(wechsel, new Date(zeit)), still, zeit);

const alle = Object.freeze([{ level: 'bad' }, { level: 'info' }, { level: 'warn' }]);
for (const [modus, zahl] of [[undefined, 3], ['alle', 3], ['wichtig', 2], ['aus', 0]]) {
  assert.equal(hinweisAnzeige(alle, modus, nacht, um('07:00')).zahl, zahl);
  assert.equal(hinweisAnzeige(alle, modus, nacht, um('22:00')).zahl, 0);
  assert.equal(hinweisAnzeige([], modus, nacht, um('07:00')).zahl, 0);
}
assert.match(hinweisAnzeige(alle, 'wichtig', nacht, um('22:00')).info, /Leise Zeit bis 07:00/);
assert.match(hinweisAnzeige(alle, 'aus', nacht, um('22:00')).info, /ausgeschaltet/);
assert.deepEqual(hinweisAnzeige(alle, 'alle', nacht, um('07:00')), { zahl: 3, info: '' });
console.log('OK · Hinweiszahl, leise Zeiten, Mitternacht und Zeitumstellung');
