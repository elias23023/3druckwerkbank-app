// STL has no unit. Keep the original bounds for the readout, normalise only the view.
export const STL_MAX_MB = 12;
export const STL_MAX_BYTES = STL_MAX_MB * 1024 * 1024;
export const STL_MAX_TRIANGLES = 200_000;

export type StlInfo = {
  format: 'ASCII' | 'Binär';
  triangles: number;
  skipped: number;
  size: [number, number, number];
};
export type StlMesh = { info: StlInfo; vertices: Float32Array };
export class StlError extends Error {}

export function checkStlSize(bytes: number) {
  if (!bytes) throw new StlError('Diese Datei ist leer.');
  if (bytes > STL_MAX_BYTES) throw new StlError('Die Vorschau unterstützt STL-Dateien bis 12 MB.');
}

function checkCount(n: number) {
  if (n > STL_MAX_TRIANGLES) throw new StlError('Für die Vorschau sind bis zu 200.000 Dreiecke möglich.');
}

function invalid(): never {
  throw new StlError('Die STL-Datei ist unvollständig oder ungültig. Bitte exportiere sie erneut.');
}

// A single pass through the text. Never split an entire file into lines or arrays of tokens.
function ascii(source: string, triangle: (points: number[]) => void) {
  const token = /\S+/g;
  const number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  const next = () => {
    const word = token.exec(source);
    if (!word) return '';
    if (word[0].length > 64) invalid();
    return word[0].toLowerCase();
  };
  const scalar = () => {
    const word = next();
    if (!number.test(word) || !Number.isFinite(Number(word))) invalid();
    return Number(word);
  };
  const skipName = () => {
    while (token.lastIndex < source.length && !/[\n\r]/.test(source[token.lastIndex])) token.lastIndex++;
  };
  const v: number[] = [];
  let word = next();
  do {
    if (word !== 'solid') invalid();
    skipName();
    while ((word = next()) === 'facet') {
      if (next() !== 'normal') invalid();
      // Recompute normals from the vertices. Exporters often supply only zeros.
      scalar(); scalar(); scalar();
      if (next() !== 'outer' || next() !== 'loop') invalid();
      for (let i = 0; i < 9; i += 3) {
        if (next() !== 'vertex') invalid();
        v[i] = scalar(); v[i + 1] = scalar(); v[i + 2] = scalar();
      }
      if (next() !== 'endloop' || next() !== 'endfacet') invalid();
      triangle(v);
    }
    if (word !== 'endsolid') invalid();
    skipName();
    word = next();
  } while (word);
}

export function readStl(buffer: ArrayBuffer): StlMesh {
  checkStlSize(buffer.byteLength);
  const data = new DataView(buffer);
  const count = buffer.byteLength >= 84 ? data.getUint32(80, true) : 0;
  // Some binary files also start with "solid". Validate the exact record size before allocating.
  const binary = 84 + 50 * count === buffer.byteLength;
  if (binary) checkCount(count);
  else {
    const start = new TextDecoder().decode(buffer.slice(0, 256));
    if (!/^\s*solid(?=\s)/i.test(start) || start.includes('\0')) invalid();
  }
  // Even the shortest valid text facet takes more than 70 bytes.
  const capacity = binary ? count : Math.min(STL_MAX_TRIANGLES, Math.floor(buffer.byteLength / 70));
  const vertices = new Float32Array(capacity * 9);
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  let used = 0, skipped = 0;
  function add(points: number[]) {
    checkCount(used / 9 + skipped + 1);
    if (used + 9 > vertices.length) invalid();
    for (let i = 0; i < 9; i++) {
      const val = points[i];
      if (!Number.isFinite(val) || Math.abs(val) > 1e9) {
        throw new StlError('Das Modell enthält ungültige oder zu große Koordinaten.');
      }
      vertices[used + i] = val === 0 ? 0 : val;
    }
    const a = vertices[used + 3] - vertices[used];
    const b = vertices[used + 4] - vertices[used + 1];
    const c = vertices[used + 5] - vertices[used + 2];
    const d = vertices[used + 6] - vertices[used];
    const e = vertices[used + 7] - vertices[used + 1];
    const f = vertices[used + 8] - vertices[used + 2];
    if (b * f === c * e && c * d === a * f && a * e === b * d) {
      skipped++;
      return;
    }
    for (let i = 0; i < 9; i++) {
      const axis = i % 3, val = vertices[used + i];
      low[axis] = Math.min(low[axis], val);
      high[axis] = Math.max(high[axis], val);
    }
    used += 9;
  }
  if (binary) {
    const points: number[] = [];
    for (let i = 0; i < count; i++) {
      const pos = 84 + i * 50 + 12;
      for (let j = 0; j < 9; j++) points[j] = data.getFloat32(pos + j * 4, true);
      add(points);
    }
  } else ascii(new TextDecoder().decode(buffer), add);
  if (!used) throw new StlError('Das Modell enthält keine darstellbaren Dreiecke.');

  const center = low.map((x, i) => (x + high[i]) / 2);
  let radiusSquared = 0;
  for (let i = 0; i < used; i += 3) {
    const x = vertices[i] -= center[0], y = vertices[i + 1] -= center[1], z = vertices[i + 2] -= center[2];
    radiusSquared = Math.max(radiusSquared, x * x + y * y + z * z);
  }
  const radius = Math.sqrt(radiusSquared);
  for (let i = 0; i < used; i++) vertices[i] /= radius;
  return {
    info: {
      format: binary ? 'Binär' : 'ASCII', triangles: used / 9, skipped,
      size: [high[0] - low[0], high[1] - low[1], high[2] - low[2]],
    },
    vertices: vertices.subarray(0, used),
  };
}
