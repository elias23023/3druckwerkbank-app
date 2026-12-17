// A label is a locator, never an access credential. Hash even imported IDs. They may contain serial numbers.
export async function rollencode(id: string) {
  const data = new TextEncoder().encode('3druckwerkbank:rolle:v1:' + id);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return [...digest.slice(0, 12)].map(n => n.toString(16).padStart(2, '0')).join('');
}

export async function findeRollenId(spools: readonly { id: string }[], code: string): Promise<string | undefined> {
  if (!/^[a-f0-9]{24}$/.test(code) || !globalThis.crypto?.subtle) return;
  const codes = await Promise.all(spools.map(s => rollencode(s.id)));
  const index = codes.indexOf(code);
  return index >= 0 && index === codes.lastIndexOf(code) ? spools[index].id : undefined;
}

// QR Model 2, fixed version 6-M. An ASCII URL fits into 4 identical blocks of 27 data + 16 check bytes.
// The narrow format keeps the printed module size constant. See scripts/filament-test.mjs for reference matrices.
const SIZE = 41;
const DATA = 27;
const CHECK = 16;
const BLOCKS = 4;
const N = DATA * BLOCKS;

function multiply(a: number, b: number) {
  let value = 0;
  while (b) {
    if (b & 1) value ^= a;
    b >>>= 1;
    a <<= 1;
    if (a & 256) a ^= 0x11d;
  }
  return value;
}

function codewords(url: string) {
  if (!/^[\x21-\x7e]+$/.test(url) || url.length > N - 2) throw new RangeError('Ungültige Etikettadresse');
  // Byte mode, eight-bit length, ASCII, four terminating zero bits, alternating pad bytes.
  const raw = [0x40 | (url.length >> 4)];
  let carry = url.length & 15;
  for (const char of url) {
    const byte = char.charCodeAt(0);
    raw.push(carry << 4 | byte >> 4);
    carry = byte & 15;
  }
  raw.push(carry << 4);
  for (let i = 0; raw.length < N; i++) raw.push(i % 2 ? 0x11 : 0xec);

  // Reed–Solomon generator with roots 1, 2, ..., α^15 over GF(256).
  const generator = [1];
  for (let i = 0, root = 1; i < CHECK; i++, root = multiply(root, 2)) {
    generator.push(0);
    for (let j = i + 1; j > 0; j--) generator[j] ^= multiply(root, generator[j - 1]);
  }
  const interleaved: number[] = [];
  for (let block = 0; block < BLOCKS; block++) {
    const data = raw.slice(DATA * block, DATA * (block + 1));
    const work = data.concat(Array(CHECK).fill(0));
    for (let i = 0; i < DATA; i++) {
      const factor = work[i];
      for (let j = 0; j <= CHECK; j++) work[i + j] ^= multiply(generator[j], factor);
    }
    data.concat(work.slice(DATA)).forEach((byte, i) => { interleaved[i * BLOCKS + block] = byte; });
  }
  return interleaved;
}

const masks: ((x: number, y: number) => number)[] = [
  (x, y) => (x + y) % 2, (_, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3,
  (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2,
];

function matrix(bytes: number[], mask: number) {
  const cells = Array.from({ length: SIZE }, () => new Int8Array(SIZE).fill(-1));
  for (let i = 0; i < SIZE; i++) cells[6][i] = cells[i][6] = 1 - i % 2;
  // Three finder patterns including their white separators, one alignment pattern.
  for (const [x, y, radius] of [[3, 3, 4], [37, 3, 4], [3, 37, 4], [34, 34, 2]]) {
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      if (!cells[y + dy] || x + dx < 0 || x + dx >= SIZE) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      cells[y + dy][x + dx] = Number(radius === 4 ? d !== 2 && d !== 4 : d !== 1);
    }
  }
  // Level M is 00. Write both copies of the BCH-protected format bits around the finders.
  let remainder = mask << 10;
  for (let bit = 12; bit >= 10; bit--) if (remainder & 1 << bit) remainder ^= 0x537 << (bit - 10);
  const format = (mask << 10 | remainder) ^ 0x5412;
  for (let i = 0; i < 15; i++) {
    const bit = format >> i & 1;
    cells[i < 6 ? i : i < 8 ? i + 1 : SIZE - 15 + i][8] = bit;
    cells[8][i < 8 ? SIZE - i - 1 : i === 8 ? 7 : 14 - i] = bit;
  }
  cells[SIZE - 8][8] = 1;
  let bit = 0;
  for (let right = SIZE - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--; // timing column
    for (let i = 0; i < SIZE; i++) {
      const y = up ? SIZE - i - 1 : i;
      for (const x of [right, right - 1]) {
        if (cells[y][x] !== -1) continue;
        const value = (bytes[bit >> 3] ?? 0) >> (7 - bit % 8) & 1;
        cells[y][x] = value ^ Number(masks[mask](x, y) === 0);
        bit++;
      }
    }
  }
  return cells;
}

// Prefer short runs, balanced ink, few solid squares and no misleading finder-like bands.
function penalty(cells: Int8Array[]) {
  let points = 0, dark = 0;
  for (let i = 0; i < SIZE; i++) {
    for (const line of [cells[i], cells.map(row => row[i])]) {
      let run = 0, bits = 0;
      for (let j = 0; j < SIZE; j++) {
        run = line[j] === line[j - 1] ? run + 1 : 1;
        if (run >= 5) points += run === 5 ? 3 : 1;
        bits = (bits << 1 | line[j]) & 2047;
        if (j >= 10 && (bits === 0x05d || bits === 0x5d0)) points += 40;
      }
    }
    for (let j = 0; j < SIZE; j++) {
      const value = cells[i][j];
      dark += value;
      if (i && j && value === cells[i - 1][j] && value === cells[i][j - 1] && value === cells[i - 1][j - 1]) points += 3;
    }
  }
  return points + 10 * Math.floor(Math.abs(20 * dark / (SIZE * SIZE) - 10));
}

export function qrMatrix(url: string) {
  const bytes = codewords(url);
  const options = masks.map((_, mask) => {
    const cells = matrix(bytes, mask);
    return { mask, cells, penalty: penalty(cells) };
  });
  return options.reduce((best, item) => item.penalty < best.penalty ? item : best);
}

/** Printable SVG. Four blank modules on each side, even when printed on a dark label. */
export async function etikett(id: string, origin: string) {
  const base = new URL(origin);
  if (!/^https?:$/.test(base.protocol)) throw new TypeError('Keine Webadresse');
  const code = await rollencode(id);
  const url = base.origin + '/#/material/' + code;
  const { cells } = qrMatrix(url);
  const runs: string[] = [];
  cells.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      if (!row[x]) { x++; continue; }
      const first = x;
      while (row[x]) x++;
      runs.push('M' + (first + 4) + ' ' + (y + 4) + 'h' + (x - first) + 'v1H' + (first + 4) + 'Z');
    }
  });
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="38mm" height="43mm" viewBox="0 0 49 55" preserveAspectRatio="xMidYMin meet">' +
    '<rect width="100%" height="100%" fill="white"/><path shape-rendering="crispEdges" fill="black" d="' + runs.join('') + '"/>' +
    '<text x="24.5" y="52" text-anchor="middle" font-family="sans-serif" font-size="2.8">3Druckwerkbank · ' +
    code.slice(0, 8) + '</text></svg>';
  return { code, svg };
}
