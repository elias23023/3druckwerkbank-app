// „Welches Material wofür?“ (src/lib/materialrat.ts). node scripts/materialrat-test.mjs
const { RAT, MATERIALWERTE, rat, vonMaterial, zweckFuer } = await import('../src/lib/materialrat.ts');
let bad = 0; const ok = (what, c, d) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}${c || d === undefined ? '' : ` | ${JSON.stringify(d)}`}`); if (!c) bad++; };
ok('every material named in an answer has its values', RAT.every((r) => [...r.gut, ...(r.nicht ? [r.nicht] : [])].every((x) => MATERIALWERTE[x.m])));
ok('nobody is advised and warned of the same material', RAT.every((r) => !r.gut.some((x) => x.m === r.nicht?.m)));
ok('outdoors: ASA first, never PLA', rat('draussen').gut[0].m === 'ASA' && rat('draussen').nicht.m === 'PLA');
ok('flexible: TPU first', rat('biegsam').gut[0].m === 'TPU');
ok('heat: only what stays firm at 70 degrees', rat('hitze').gut.every((x) => MATERIALWERTE[x.m].weich >= 70) && MATERIALWERTE[rat('hitze').nicht.m].weich < 70);
ok('food: the warning comes first and says no for hot things', /von selbst lebensmittelecht/.test(rat('essen').vorsicht) && /nie für Heißes/.test(rat('essen').vorsicht));
const R = ['PLA', 'PLA Matte', 'pa-cf', 'PA', 'PETG', 'PLAX'].map((material) => ({ material }));
ok('the family of a material', vonMaterial(R, 'PLA').length === 2 && vonMaterial(R, 'PA').length === 2 && vonMaterial(R, 'TPU').length === 0);
ok('the purpose from the place of use', zweckFuer({ areas: ['Garten & Outdoor'] }) === 'draussen' && zweckFuer({ areas: ['Fahrzeug'] }) === 'hitze' && zweckFuer({ areas: ['Büro'] }) === undefined && zweckFuer(undefined) === undefined);
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
