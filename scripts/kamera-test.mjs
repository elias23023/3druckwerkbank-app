// node scripts/kamera-test.mjs : the flight of the islands with transform only (src/scene/kamera.ts, a prototype that is off)
import assert from 'node:assert/strict';
import { KAMERA, FLUG_SCHRITTE, flug, unterwegs, weich } from '../src/scene/kamera.ts';
const nah = (a, b, e = .02) => assert.ok(Math.abs(a - b) <= e, `${a} statt ${b}`);
assert.equal(KAMERA, false, 'the prototype is off until the owner has seen it on a real graphics card');
// the easing: cubic-bezier(.2, .7, .2, 1), never back, ends exactly
assert.equal(weich(0), 0); assert.equal(weich(1), 1); assert.equal(weich(-3), 0); assert.equal(weich(1e9), 1);
for (let i = 0, last = -1; i <= 50; i++) { const v = weich(i / 50); assert.ok(v >= last); last = v; } nah(weich(.5, [0, 0, 1, 1]), .5); nah(weich(.5), .9, .05);
const a = { x: 900, y: 340, w: 574 }, b = { x: 194, y: 268, w: 185 }, h = 123;
// where the keyframes put the middle and the width of an island whose box stands at b: the box is scaled around its middle, the island hangs half a box up and left of it
const gesehen = (k) => { const [tx, ty] = k.translate.split(' ').map(parseFloat), s = +k.scale; return { x: b.x + b.w / 2 + tx - s * b.w / 2, y: b.y + h / 2 + ty - s * h / 2, w: b.w * s }; };
const { insel, schild } = flug(a, b, h); assert.equal(insel.length, FLUG_SCHRITTE + 1); assert.equal(schild.length, insel.length);
insel.forEach((k, i) => { const g = gesehen(k), o = unterwegs(a, b, i / FLUG_SCHRITTE); nah(g.x, o.x); nah(g.y, o.y); nah(g.w, o.w); nah(+k.scale * +schild[i].scale, 1, .0002); });
nah(gesehen(insel[0]).x, a.x); nah(gesehen(insel[0]).w, a.w); assert.deepEqual(insel.at(-1), { translate: '0.00px 0.00px', scale: '1.00000' });
console.log('kamera: alle Prüfungen bestanden');
