// The rules file every chat loads stays short, and every rules file it names exists. Without this it grew to 92 kB within a month.
import fs from 'node:fs'; import path from 'node:path';
const R = path.resolve(import.meta.dirname, '..'); let bad = 0;
const ok = (name, cond, note = '') => { console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${cond ? '' : ' ' + note}`); if (!cond) bad++; };
const text = fs.readFileSync(path.join(R, 'CLAUDE.md'), 'utf8');
const size = Buffer.byteLength(text);
ok('CLAUDE.md is under 14 kB', size < 14 * 1024, `(${size} bytes): move the detail to docs/regeln/`);
const named = [...new Set([...text.matchAll(/docs\/[\w./-]+\.md/g)].map((m) => m[0]))];
ok('it names the rules files', named.filter((n) => n.startsWith('docs/regeln/')).length >= 9);
for (const n of named) ok(`${n} exists`, fs.existsSync(path.join(R, n)));
const listed = fs.readdirSync(path.join(R, 'docs/regeln')).filter((f) => f.endsWith('.md'));
for (const f of listed) ok(`CLAUDE.md leads to docs/regeln/${f}`, text.includes(`docs/regeln/${f}`));
if (bad) process.exit(1);
