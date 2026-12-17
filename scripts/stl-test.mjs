// node scripts/stl-test.mjs — generated data only. No project, file system or network access.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  readStl, StlError, STL_MAX_BYTES, STL_MAX_TRIANGLES,
} from '../src/lib/stl.ts';
import { drawStl, initialView, StlRenderError } from '../src/lib/stlBild.ts';

const encode = text => new TextEncoder().encode(text).buffer;
const face = [0, 0, 0, 4, 0, 0, 0, 3, 0];
const flat = [0, 0, 4, 1, 0, 4, 2, 0, 4];
const ascii = [
  'solid mein Werkstück', ' facet normal 0 0 0', ' outer loop',
  ' vertex 0 0 0', ' vertex +4. 0 0', ' vertex 0 .30E+1 -0',
  ' endloop', ' endfacet', 'endsolid mein Werkstück',
].join('\r\n');

function binary(faces) {
  const buffer = new ArrayBuffer(84 + faces.length * 50);
  const data = new DataView(buffer);
  new Uint8Array(buffer).set(new Uint8Array(encode('solid binary starts like ASCII')));
  data.setUint32(80, faces.length, true);
  for (const [i, values] of faces.entries()) {
    const start = 84 + 50 * i;
    for (const [j, value] of values.entries()) data.setFloat32(start + 12 + j * 4, value, true);
    data.setUint16(start + 48, 0x8100, true); // Some exporters store colour in this field.
  }
  return buffer;
}

test('Binärdatei mit solid-Kopf, Nullnormalen und Attributen', () => {
  const mesh = readStl(binary([face, flat]));
  assert.deepEqual(mesh.info, { format: 'Binär', triangles: 1, skipped: 1, size: [4, 3, 0] });
  assert.equal(mesh.vertices.length, 9);
  assert(Math.abs(mesh.vertices[0] + .8) < 1e-6);
  assert(Math.abs(mesh.vertices[7] - .6) < 1e-6);
});

test('ASCII mit BOM, Windows-Zeilen, Exponent, Tabulator und mehreren Körpern', () => {
  const text = '\uFEFF  ' + ascii + '\n' + ascii.toUpperCase().replaceAll(' ', '\t');
  const mesh = readStl(encode(text));
  assert.equal(mesh.info.format, 'ASCII');
  assert.equal(mesh.info.triangles, 2);
  assert.deepEqual(mesh.vertices, readStl(binary([face, face])).vertices);
});

test('Leere Dateien, fehlende Flächen und Fremdformate', () => {
  for (const file of [new ArrayBuffer(0), encode('solid x\nendsolid'), binary([]), binary([flat]), encode('PK 3MF')]) {
    assert.throws(() => readStl(file), StlError);
  }
});

test('Ungültige Koordinaten und abgeschnittene ASCII-Facetten', () => {
  for (const wrong of ['NaN', 'Infinity', '1e1000', '4000mm', '2,5', '0xFF', '1e10']) {
    assert.throws(() => readStl(encode(ascii.replace('+4.', wrong))), StlError);
  }
  for (const missing of ['outer loop', 'vertex +4. 0 0', 'endfacet', 'endsolid']) {
    assert.throws(() => readStl(encode(ascii.replace(missing, ''))), StlError);
  }
  for (const wrong of [NaN, Infinity, -Infinity, -1.1e9]) {
    assert.throws(() => readStl(binary([[wrong, ...face.slice(1)]])), StlError);
  }
});

test('Binärlänge und Zähler prüfen, bevor Speicher für die Geometrie angefordert wird', () => {
  const short = binary([face]).slice(0, -1);
  assert.throws(() => readStl(short), StlError);
  new DataView(short).setUint32(80, 0xffffffff, true);
  assert.throws(() => readStl(short), StlError);
  const oversized = new ArrayBuffer(84 + (STL_MAX_TRIANGLES + 1) * 50);
  new DataView(oversized).setUint32(80, STL_MAX_TRIANGLES + 1, true);
  assert.throws(() => readStl(oversized), /200\.000/);
  assert.throws(() => readStl(new ArrayBuffer(STL_MAX_BYTES + 1)), /12 MB/);
});

const front = [-1, -1, -1, 1, -1, -1, 0, -1, 1];
const back = [-1, 1, -1, 1, 1, -1, 0, 1, 1];
const straight = { yaw: 0, pitch: 0, zoom: 1 };
const render = (faces, view = straight) => drawStl(readStl(binary(faces)), view, 120, 100).pixels;
const coverage = pixels => pixels.filter((a, i) => i % 4 === 3 && a === 255).length;

test('Tiefenpuffer verdeckt die hintere Fläche unabhängig von der Dreiecksreihenfolge', () => {
  const pixels = render([front, back]);
  assert.deepEqual(pixels, render([back, front]));
  const center = 4 * (50 * 120 + 60);
  assert.equal(pixels[center + 3], 255);
  assert(pixels[center + 1] > pixels[center]);
  assert(coverage(pixels) > 500);
  assert(coverage(pixels) < 120 * 100 / 2);
});

test('Beleuchtung bleibt bei umgedrehten offenen Flächen erhalten', () => {
  const reversed = front.slice(0, 3).concat(front.slice(6), front.slice(3, 6));
  assert.deepEqual(render([front]), render([reversed]));
});

test('Drehen, Zoom und reproduzierbare Ausgangslage', () => {
  const pixels = render([front], initialView);
  const turned = render([front], { ...straight, yaw: Math.PI / 2 });
  assert(coverage(pixels) > 100);
  assert.equal(coverage(turned), 0);
  assert(coverage(render([front], { ...initialView, zoom: 1.5 })) > coverage(pixels));
  assert.deepEqual(render([front], initialView), pixels);
});

test('Bildauflösung bleibt auch auf großen Bildschirmen begrenzt', () => {
  const mesh = readStl(binary([front]));
  const frame = drawStl(mesh, initialView, 4096, 2048);
  assert.equal(frame.width, 1024);
  assert.equal(frame.height, 512);
  assert.equal(frame.pixels.byteLength, frame.width * frame.height * 4);
  assert.throws(() => drawStl(mesh, initialView, Infinity, 80), StlRenderError);
});
