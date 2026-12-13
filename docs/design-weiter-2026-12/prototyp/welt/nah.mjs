// node nah.mjs <file> <x> <y> <w> <h> <factor> <out>
import { ausschnitt } from './gemein.mjs';
const [file, x, y, w, h, f, out] = process.argv.slice(2);
await ausschnitt(file, out, [Number(x), Number(y), Number(w), Number(h)], Number(f)); console.log(out);
