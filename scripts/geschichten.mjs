#!/usr/bin/env node
// Random stories against the real store and the real sync: two devices, two windows of one browser, a slow line, lost answers, closed
// and killed windows. Finds what no written test thought of.
//   node scripts/geschichten.mjs [--von=1] [--bis=500] [--schritte=14] [--geraete=2] [--fenster] [--traege=8] [--versatz=0.3] [--uhren=0,5]
//                                [--nur=book,undo] [--ohne=correct] [--zeig=2] [--tabs] [--dunkel]
//     --fenster: windows A and B are two windows of ONE browser (with --geraete=3 a second device as C)
//     --tabs:    tabs also go to the back and come to the front again; --dunkel: a browser without a network knows it (navigator.onLine)
//     --zeig=n:  the first n failing stories of each kind, cut down to the steps that matter
//   WURZEL=<copy of the repository> runs the same stories against that state.
// A fixed portion runs in npm test (scripts/geschichten-test.mjs). A change of the sync, of the merging or of a store action that moves
// grams: run at least 2000 of each kind here.
import { play, shorten, story } from './geschichten/stories.mjs';
const arg = Object.fromEntries(process.argv.slice(2).map((x) => { const [k, v] = x.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const from = Number(arg.von ?? 1), to = Number(arg.bis ?? 500), steps = Number(arg.schritte ?? 14);
const opt = { windows: Number(arg.geraete ?? 2), shared: !!arg.fenster, slow: Number(arg.traege ?? 1), apart: Number(arg.versatz ?? 0), tabs: !!arg.tabs, dark: !!arg.dunkel, ...(arg.uhren ? { clocks: arg.uhren.split(',').map(Number) } : {}), ...(arg.nur ? { only: arg.nur.split(',') } : {}), ...(arg.ohne ? { without: arg.ohne.split(',') } : {}) };
const kinds = new Map(); let bad = 0; const t0 = Date.now();
for (let seed = from; seed <= to; seed += 1) {
  const { faults } = await play(story(seed, steps, opt), { ...opt, seed }); if (faults.length) bad += 1;
  for (const k of new Set(faults.map((f) => f.kind))) kinds.set(k, [...(kinds.get(k) ?? []), seed]);
}
console.log(`${to - from + 1} stories, ${bad} with a fault, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
for (const [k, seeds] of kinds) console.log(`  ${k}: ${seeds.length} (${seeds.slice(0, 20).join(' ')})`);
for (const [k, seeds] of kinds) for (const seed of seeds.slice(0, Number(arg.zeig ?? 0))) {
  const o = { ...opt, seed }, short = await shorten(story(seed, steps, opt), o, k), { faults, protocol } = await play(short, o);
  console.log(`\n=== ${k}, seed ${seed}\n${protocol.join('\n')}`); for (const f of faults.slice(0, 6)) console.log(`   !! ${f.kind}: ${f.what.slice(0, 500)}`);
}
process.exit(bad ? 1 : 0);
