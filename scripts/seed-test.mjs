// node scripts/seed-test.mjs   the example workshop does not contradict itself: a finished project's report is the sum of its prints
// (the shelf named 3 prints and 142 g for the key holder while the whole year had 4 prints with 105 g).
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
try {
  const { makeSeed } = await vite.ssrLoadModule('/src/seed.ts'), { projektbilanz } = await vite.ssrLoadModule('/src/lib/buchung.ts');
  const s = makeSeed(new Date(2026, 11, 31, 17));
  for (const r of s.reports) {
    const b = projektbilanz(r.projectId, s.prints, s.spools, s.devices, s.settings), name = s.projects.find((p) => p.id === r.projectId)?.name;
    const hat = [r.printsTotal, r.printsFailed, r.gramsUsed, r.hours, r.costEur], soll = [b.prints, b.failed, b.grams, Math.round(b.hours * 10) / 10, Math.round(b.costEur * 10) / 10];
    ok(`${name}: prints, failed ones, grams, hours and costs of the report are those of the prints`, JSON.stringify(hat) === JSON.stringify(soll), `${hat} / ${soll}`);
  }
  for (const p of s.prints.filter((x) => x.finishedAt)) { const v = s.projects.find((x) => x.id === p.projectId)?.versions.find((x) => x.id === p.versionId); if (v) ok(`${p.name}: not printed before its version was there`, p.startedAt >= v.createdAt); }
} finally { await vite.close(); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
