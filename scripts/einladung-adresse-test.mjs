// node scripts/einladung-adresse-test.mjs   Invitations by address (server/workshops.js). The column `invites.email` compares without
// accents (utf8mb4_general_ci: `é` is `e`), so every statement that asks the table for an address has to ask for its exact letters too,
// or the invitation of rené@… ends, counts as or is withdrawn with that of rene@…. This reads the statements; the same against a real
// database: scripts/ws-api.mjs ("an address with an accent is another person").
import fs from 'node:fs';
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const src = fs.readFileSync(new URL('../server/workshops.js', import.meta.url), 'utf8');
const texts = [...src.matchAll(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g)].map((m) => m[0]).filter((t) => /\b(FROM|INTO) invites\b/.test(t));
/** The places where a statement compares the address with a value, or sorts and counts by it, without its exact letters. */
const loose = (sql) => [...sql.matchAll(/(?<!BINARY )(?<![\w.])email (?:=|<>) \?(?! AND BINARY email = \?)|DISTINCT email\b|ORDER BY email\b/g)].map((m) => m[0]);
ok('the statements on the invitations are found', texts.length >= 8 && texts.some((t) => t.startsWith("'DELETE FROM invites WHERE workshop_id")), String(texts.length));
const found = texts.flatMap((t) => loose(t).map((hit) => `${hit} in ${t.slice(0, 70)}`));
ok('every question for an invited address asks for its exact letters (BINARY)', found.length === 0, found.join(' | '));
ok('and the check sees a loose one', loose('DELETE FROM invites WHERE workshop_id = ? AND email = ?').length === 1 && loose('SELECT COUNT(DISTINCT email) FROM invites WHERE email <> ?').length === 2 && loose('SELECT 1 FROM invites ORDER BY email').length === 1
  && loose('DELETE FROM invites WHERE workshop_id = ? AND email = ? AND BINARY email = ?').length === 0 && loose('SELECT COUNT(DISTINCT BINARY email) FROM invites WHERE BINARY email <> ? ORDER BY BINARY email').length === 0 && loose('FROM invites i JOIN users u ON u.email = i.email WHERE u.id = ?').length === 0);
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
