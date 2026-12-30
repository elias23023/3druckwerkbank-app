// The covered part of the page under an on-screen keyboard (src/lib/tastatur.ts). node scripts/tastatur-test.mjs
import assert from 'node:assert/strict';
import { verdeckt } from '../src/lib/tastatur.ts';
assert.equal(verdeckt(844, 844, 0, 1), 0, 'no keyboard');
assert.equal(verdeckt(844, 508, 0, 1), 336, 'iPhone, installed app: the keyboard');
assert.equal(verdeckt(844, 508, 120, 1), 216, 'iOS moved the page up by itself: only the rest is covered');
assert.equal(verdeckt(664, 620, 0, 1), 0, 'the address bar comes and goes: no keyboard');
assert.equal(verdeckt(844, 422, 0, 2), 0, 'the user has zoomed: no keyboard');
console.log('tastatur: 5 cases fine');
