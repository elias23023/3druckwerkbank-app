// Making print files for the tests: a ZIP by hand, the XML and the comments as the slicers' own code writes them (see the head of
// src/lib/druckdatei.ts). Used by druckdatei-test.mjs, druckdateiform-test.mjs and the browser tool wasser/druckdatei.mjs. No test of its own.
import zlib from 'node:zlib';
import { crc32 } from '../src/lib/sicherung.ts';

export const B = (x) => (typeof x === 'string' ? Buffer.from(x) : Buffer.from(x));
/** entries: [name, content, { stored, crc, flag, method, raw, zip64 }] */
export function zip(entries, { comment = '', zip64 = false, count } = {}) {
  const parts = [], dir = []; let at = 0;
  for (const [name, content, o = {}] of entries) {
    const n = B(name), c = B(content), data = o.raw ?? (o.stored ? c : zlib.deflateRawSync(c)), crc = o.crc ?? crc32(c), method = o.method ?? (o.stored ? 0 : 8);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(o.flag ?? 0, 6); h.writeUInt16LE(method, 8); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(c.length, 22); h.writeUInt16LE(n.length, 26); h.writeUInt16LE(3, 28);
    const extra = zip64 ? Buffer.alloc(28) : Buffer.alloc(0); if (zip64) { extra.writeUInt16LE(1, 0); extra.writeUInt16LE(24, 2); extra.writeBigUInt64LE(BigInt(c.length), 4); extra.writeBigUInt64LE(BigInt(data.length), 12); extra.writeBigUInt64LE(BigInt(at), 20); }
    const d = Buffer.alloc(46); d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(o.flag ?? 0, 8); d.writeUInt16LE(method, 10); d.writeUInt32LE(crc, 16); d.writeUInt32LE(zip64 ? 0xffffffff : data.length, 20); d.writeUInt32LE(zip64 ? 0xffffffff : c.length, 24); d.writeUInt16LE(n.length, 28); d.writeUInt16LE(extra.length, 30); d.writeUInt32LE(zip64 ? 0xffffffff : at, 42);
    dir.push(d, n, extra); parts.push(h, n, Buffer.from([1, 2, 3]), data); at += 30 + n.length + 3 + data.length;
  }
  const dl = Buffer.concat(dir), e = Buffer.alloc(22), zusatz = [];
  if (zip64) { const r = Buffer.alloc(56); r.writeUInt32LE(0x06064b50, 0); r.writeBigUInt64LE(44n, 4); r.writeBigUInt64LE(BigInt(entries.length), 24); r.writeBigUInt64LE(BigInt(entries.length), 32); r.writeBigUInt64LE(BigInt(dl.length), 40); r.writeBigUInt64LE(BigInt(at), 48); const l = Buffer.alloc(20); l.writeUInt32LE(0x07064b50, 0); l.writeBigUInt64LE(BigInt(at + dl.length), 8); l.writeUInt32LE(1, 16); zusatz.push(r, l); }
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(count ?? entries.length, 8); e.writeUInt16LE(count ?? entries.length, 10); e.writeUInt32LE(zip64 ? 0xffffffff : dl.length, 12); e.writeUInt32LE(zip64 ? 0xffffffff : at, 16); e.writeUInt16LE(comment.length, 20);
  return new Blob([Buffer.concat([...parts, dl, ...zusatz, e, B(comment)])]);
}
export const png = (w = 8, h = 8, rest = 40) => { const b = Buffer.alloc(33 + rest); b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(0x0d0a1a0a, 4); b.writeUInt32BE(13, 8); b.writeUInt32BE(0x49484452, 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
export const jpg = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 20, 0, 30, 1, 1, 0x11, 0]), Buffer.alloc(20)]);
export const meta = (o) => Object.entries(o).map(([k, v]) => `    <metadata key="${k}" value="${v}"/>\n`).join('');
export const fil = (o) => `    <filament ${Object.entries(o).map(([k, v]) => `${k}="${v}"`).join(' ')}/>\n`;
export const info = (plates, header = '<header_item key="X-BBL-Client-Type" value="slicer"/><header_item key="X-BBL-Client-Version" value="02.04.00.70"/>') => `<?xml version="1.0" encoding="UTF-8"?>\n<config>\n  <header>\n    ${header}\n  </header>\n${plates.map((p) => `  <plate>\n${p}  </plate>\n`).join('')}</config>\n`;
export const modell = (titel, mehr = '') => `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter">\n <metadata name="Application">BambuStudio-02.04.00.70</metadata>\n${mehr} <metadata name="Title">${titel}</metadata>\n <resources><object id="1"/></resources>\n</model>`;
export const P1 = meta({ index: 1, extruder_type: 0, printer_model_id: 'C12', nozzle_diameters: '0.4', prediction: 12240, weight: '84.20', outside: 'false', support_used: 'true' }) + '    <object identify_id="7" name="Deckel.stl" skipped="false" />\n'
  + fil({ id: 1, tray_info_idx: 'GFA00', type: 'PLA', color: '#FFFFFF', used_m: '20.00', used_g: '60.10', used_for_object: 'true', used_for_support: 'false' }) + fil({ id: 3, tray_info_idx: 'GFG99', type: 'PETG', color: '#0A2989FF', used_m: '8.05', used_g: '24.10' });
export const INFO = 'Metadata/slice_info.config', MODELL = '3D/3dmodel.model';
