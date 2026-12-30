// node scripts/qr-test.mjs   the QR encoder for the second step (src/lib/qr.ts), without a browser.
// The five vectors were computed with an independent encoder (npm `qrcode` 1.5, byte mode, level M, mask fixed): sha256 of the rows
// as 0/1, one per version group (short and long length field, with and without version bits, one and two block lengths). On 30 Dec all
// versions 1 to 20 were compared with it and read back with a decoder (`jsqr`): 284 codes, no difference.
import crypto from 'node:crypto';
const { qr, qrPath } = await import('../src/lib/qr.ts');
let bad = 0; const ok = (name, good, info = '') => { if (!good) bad += 1; console.log(`${good ? 'OK  ' : 'FAIL'} ${name} ${good ? '' : info}`); };
const rows = (m) => m.map((r) => r.map((x) => (x ? 1 : 0)).join('')).join('\n'); const h = (m) => crypto.createHash('sha256').update(rows(m)).digest('hex').slice(0, 24);
const LINK = 'otpauth://totp/3Druckwerkbank:elias%40example.com?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=3Druckwerkbank';
for (const [text, mask, v, want] of [[LINK, 3, 7, '4dd527e053862dd557dc81f8'], ['A', 0, 1, '2bae48594b7325872d655a95'], ['x'.repeat(200), 5, 10, '4d9d35a0f7deae1bd699a42c'], ['x'.repeat(400), 7, 15, '0d998cc2105d862c5658e6ab'], ['x'.repeat(660), 2, 20, 'ab57a3c2afa879cd05aeb806']]) {
  const m = qr(text, mask); ok(`version ${v}, mask ${mask}: like the other encoder`, m.length === v * 4 + 17 && h(m) === want, `${m.length} ${h(m)}`);
}
const m = qr(LINK); ok('without a mask given it takes one of the eight', Array.from({ length: 8 }, (_, i) => h(qr(LINK, i))).includes(h(m)));
ok('a text that is too long gives none', qr('x'.repeat(667)) === null && qr('x'.repeat(664)) !== null);
const p = qrPath(m); const back = m.map((r) => r.map(() => false)); for (const [, x, y, w] of p.d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) for (let i = 0; i < Number(w); i++) back[y - 4][Number(x) - 4 + i] = true;
ok('the path draws exactly these modules, with four light ones around', p.size === m.length + 8 && rows(back) === rows(m));
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
