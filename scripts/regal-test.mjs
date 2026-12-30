// The spool shelf (src/lib/regal.ts): how many boards, what stands where. node scripts/regal-test.mjs
const { bretter, brettzahl, regalstufe, EIN_BRETT } = await import('../src/lib/regal.ts');
let bad = 0; const ok = (what, c, d) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}${c || d === undefined ? '' : ` | ${JSON.stringify(d)}`}`); if (!c) bad++; };
const G = (...n) => n.map((k, i) => ({ name: `M${i}`, rollen: Array.from({ length: k }, (_, j) => `${i}.${j}`) }));
const zahlen = (b) => b.map((x) => x.reduce((a, g) => a + g.rollen.length, 0));

ok('one large board up to ten, two up to 22, then faces', regalstufe(EIN_BRETT) === 'gross' && regalstufe(11) === 'mittel' && regalstufe(22) === 'mittel' && regalstufe(23) === 'klein');
ok('never more than four boards', brettzahl(0) === 0 && brettzahl(9) === 1 && brettzahl(13) === 2 && brettzahl(60) === 3 && brettzahl(240) === 4);
ok('nothing: no board', bretter([], 1).length === 0);
{ const b = bretter(G(1, 1, 3, 3, 1), 1); ok('nine spools on one board, five groups', b.length === 1 && b[0].length === 5 && b[0][2].anzahl === 3); }
{ const b = bretter(G(1, 1, 3, 3, 1), 3, 4); ok('the phone: four at most, a material is not cut where it need not be', zahlen(b).every((n) => n <= 4) && b.every((x) => x.every((g) => !g.weiter)), b.map((x) => x.map((g) => g.name + g.rollen.length))); }
{ const b = bretter(G(9), 3, 4); ok('a material larger than a board goes on and says so', b.length === 3 && !b[0][0].weiter && b[1][0].weiter && b[2][0].anzahl === 9); }
// every spool once, in order, never too many: many made-up stocks
let voll = true, grenze = true, gleich = true;
for (let s = 1; s < 4000; s++) {
  const n = 1 + (s * 7) % 9, teile = Array.from({ length: n }, (_, i) => 1 + ((s * 31 + i * 17) % 13)), g = G(...teile), total = teile.reduce((a, b) => a + b, 0);
  const handy = s % 2 === 0, b = handy ? bretter(g, Math.ceil(total / 4), 4) : bretter(g, brettzahl(total));
  if (b.flatMap((x) => x.flatMap((y) => y.rollen)).join() !== g.flatMap((x) => x.rollen).join()) voll = false;
  if (handy && zahlen(b).some((k) => k > 4)) grenze = false;
  if (!handy && (b.length > brettzahl(total) || Math.max(...zahlen(b)) > Math.ceil(total / brettzahl(total)) * 1.45 + 1)) { gleich = false; }
}
ok('every spool stands once and in order', voll); ok('the phone never has five on a board', grenze); ok('the boards of the desktop stay about even', gleich);
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
