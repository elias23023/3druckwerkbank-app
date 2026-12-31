// „Welches Material wofür?“ (src/lib/materialrat.ts). node scripts/materialrat-test.mjs
const { RAT, MATERIALWERTE, rat, fuerZweck, vonMaterial, zweckFuer } = await import('../src/lib/materialrat.ts');
let bad = 0; const ok = (what, c, d) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}${c || d === undefined ? '' : ` | ${JSON.stringify(d)}`}`); if (!c) bad++; };
ok('every material named in an answer has its values', RAT.every((r) => [...r.gut, ...(r.nicht ? [r.nicht] : [])].every((x) => MATERIALWERTE[x.m])));
ok('nobody is advised and warned of the same material', RAT.every((r) => !r.gut.some((x) => x.m === r.nicht?.m)));
ok('outdoors: ASA first, never PLA', rat('draussen').gut[0].m === 'ASA' && rat('draussen').nicht.m === 'PLA');
ok('flexible: TPU first', rat('biegsam').gut[0].m === 'TPU');
ok('heat: only what stays firm at 70 degrees', rat('hitze').gut.every((x) => MATERIALWERTE[x.m].weich >= 70) && MATERIALWERTE[rat('hitze').nicht.m].weich < 70);
ok('food: the warning comes first and says no for hot things', /von selbst lebensmittelecht/.test(rat('essen').vorsicht) && /nie für Heißes/.test(rat('essen').vorsicht));
const R = ['PLA', 'PLA Matte', 'pa-cf', 'PA', 'PETG', 'PLAX'].map((material) => ({ material }));
ok('the family of a material', vonMaterial(R, 'PLA').length === 2 && vonMaterial(R, 'PA').length === 2 && vonMaterial(R, 'TPU').length === 0);
ok('numbers behind the short name belong to it', ['PA6-CF', 'PA12', 'PA', 'pa6'].every((material) => vonMaterial([{ material }], 'PA').length === 1) && vonMaterial([{ material: 'TPU95A' }, { material: 'TPU 90A' }], 'TPU').length === 2 && vonMaterial([{ material: 'PCTG' }], 'PC').length === 0);
const G = [{ material: 'PETG' }, { material: 'PETG-CF' }, { material: 'PETG', label: 'PETG GF Grau' }, { material: 'PETG HF', label: 'PETG HF Rot' }, { material: 'PETG', label: 'PETG Carbon Black' }, { material: 'PETG', label: 'PETG Leuchtend Orange' }];
ok('fibres never touch food and never bend', ['essen', 'biegsam'].every((z) => fuerZweck(G, 'PETG', z).length === 4) && fuerZweck(G, 'PETG', 'last').length === 6, ['essen', 'biegsam', 'last'].map((z) => fuerZweck(G, 'PETG', z).length));
ok('wood and glow neither', fuerZweck([{ material: 'PLA Wood' }, { material: 'PLA', label: 'PLA Glow Grün' }, { material: 'PLA Matte' }], 'PLA', 'essen').length === 1);
ok('the purpose from the place of use', zweckFuer({ areas: ['Garten & Outdoor'] }) === 'draussen' && zweckFuer({ areas: ['Fahrzeug'] }) === 'hitze' && zweckFuer({ areas: ['Büro'] }) === undefined && zweckFuer(undefined) === undefined);
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
