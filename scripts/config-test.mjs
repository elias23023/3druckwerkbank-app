// node scripts/config-test.mjs
//   The reader of werkbank-private/config.php (phpPairs in server/index.js) on its own, without starting the server:
//   comments, double quotes, joined strings, a key given twice. Importing server/index.js would start the server, so the
//   function is taken out of the file as text.
import fs from 'node:fs';
import { stagingDomain, isStaging } from '../server/staging.js';
const src = fs.readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
const a = src.indexOf('function phpPairs'); const b = src.indexOf('\nfunction loadConfig');
if (a < 0 || b < a) { console.error('phpPairs nicht gefunden'); process.exit(1); }
const phpPairs = new Function(src.slice(a, b).replace('function phpPairs', 'return function phpPairs'))();
let bad = 0;
const t = (name, php, want) => { const got = phpPairs(php); const ok = JSON.stringify(got) === JSON.stringify(want); console.log(ok ? 'OK  ' : 'FAIL', name, ok ? '' : JSON.stringify(got)); if (!ok) bad += 1; };
t('einfach', "<?php return ['db_pass' => 'neu', 'db_name' => 'x'];", { db_pass: 'neu', db_name: 'x' });
t('alter Wert als Kommentar', "<?php return [\n // 'db_pass' => 'alt',\n 'db_pass' => 'neu',\n];", { db_pass: 'neu' });
t('Raute und Block', "<?php return [\n # 'a' => '1',\n /* 'a' => '2', */ 'a' => '3' ];", { a: '3' });
t('doppelter Schlüssel: der letzte gilt', "['a' => '1', 'a' => '2']", { a: '2' });
t('doppelte Anführungszeichen', '["a" => "b c"]', { a: 'b c' });
t('Hochkomma und Rückstrich', "['a' => 'x\\'y\\\\z']", { a: "x'y\\z" });
t('zusammengesetzt', "['a' => 'eins' . 'zwei']", { a: 'einszwei' });
t('Adresse mit //', "['base_url' => 'https://example.com/x'] // Ende", { base_url: 'https://example.com/x' });
t('array()', "<?php return array('a' => 'b');", { a: 'b' });
// Exercise only the path and URL rules. No config, database, mail transport or network.
const rules = src.slice(src.indexOf('const BASE_URL ='), src.indexOf('const SESSION_DAYS ='));
const baseUrl = new Function('stagingDomain', 'onStaging', 'env', rules + '\nreturn BASE_URL;');
const site = 'antiquewhite-falcon-428175.hostingersite.com';
const env = { BASE_URL: 'https://other.invalid' };
for (const [dir, want] of [[site, 'https://' + site], [site + '.invalid', env.BASE_URL], ['example.invalid', env.BASE_URL]]) {
  const got = baseUrl(stagingDomain, isStaging('/home/test/domains/' + dir + '/public_html/server/index.js'), env);
  if (got !== want) bad++;
  console.log(got === want ? 'OK  ' : 'FAIL', 'Mail-Link für', dir);
}
console.log(bad ? `${bad} FEHLER` : '12 OK'); process.exit(bad ? 1 : 0);
