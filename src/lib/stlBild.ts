import type { StlMesh } from './stl';

export class StlRenderError extends Error {}
export type StlView = { yaw: number; pitch: number; zoom: number };
export const initialView: StlView = { yaw: -.61, pitch: .46, zoom: 1 };
export type StlFrame = { width: number; height: number; pixels: Uint8ClampedArray<ArrayBuffer> };

// Software depth buffer in the worker, also usable on devices with WebGL disabled.
// The unit sphere sits four radii from the eye. Even the nearest vertex stays in front of it.
function raster(mesh: StlMesh, view: StlView, width: number, height: number): StlFrame | null {
  const { vertices } = mesh;
  const depth = new Float32Array(width * height);
  const pixels = new Uint8ClampedArray(width * height * 4);
  const cos = Math.cos(view.yaw), sin = Math.sin(view.yaw);
  const tilt = Math.sin(view.pitch), up = Math.cos(view.pitch);
  const focal = .44 * Math.min(width, height) * Math.sqrt(15) * view.zoom;
  const x = [0, 0, 0], y = [0, 0, 0], z = [0, 0, 0];
  const u = [0, 0, 0], v = [0, 0, 0], q = [0, 0, 0];
  let budget = 32_000_000;
  for (let i = 0; i < vertices.length; i += 9) {
    // Z is vertical in the workshop. Screen coordinates use a top-left origin.
    for (let j = 0; j < 3; j++) {
      const k = i + j * 3;
      const back = sin * vertices[k] + cos * vertices[k + 1];
      x[j] = cos * vertices[k] - sin * vertices[k + 1];
      y[j] = back * tilt + vertices[k + 2] * up;
      z[j] = -back * up + vertices[k + 2] * tilt;
      q[j] = 1 / (4 - z[j]);
      u[j] = width / 2 + x[j] * focal * q[j] - .5;
      v[j] = height / 2 - y[j] * focal * q[j] - .5;
    }
    const left = Math.max(0, Math.ceil(Math.min(u[0], u[1], u[2])));
    const right = Math.min(width - 1, Math.floor(Math.max(u[0], u[1], u[2])));
    const top = Math.max(0, Math.ceil(Math.min(v[0], v[1], v[2])));
    const bottom = Math.min(height - 1, Math.floor(Math.max(v[0], v[1], v[2])));
    if (left > right || top > bottom) continue;
    const du1 = u[1] - u[0], dv1 = v[1] - v[0], du2 = u[2] - u[0], dv2 = v[2] - v[0];
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-10) continue;
    // Prevent pathological input (thousands of superimposed faces) from monopolising the CPU.
    budget -= (right - left + 1) * (bottom - top + 1);
    if (budget < 0) return null;

    // Face normals from geometry, flipped towards the camera for open or inverted meshes.
    const ax = x[1] - x[0], ay = y[1] - y[0], az = z[1] - z[0];
    const bx = x[2] - x[0], by = y[2] - y[0], bz = z[2] - z[0];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const inv = (det < 0 ? 1 : -1) / Math.sqrt(nx * nx + ny * ny + nz * nz);
    const lx = nx * inv, ly = ny * inv, lz = nz * inv;
    // Warm softbox above the left shoulder, blue skylight and a thin cool rim on the right.
    const key = Math.max(0, -.54 * lx + .69 * ly + .48 * lz);
    const fill = Math.max(0, .86 * lx + .48 * ly - .18 * lz);
    const shine = 76 * Math.max(0, -.31 * lx + .4 * ly + .86 * lz) ** 24;
    const rim = 48 * (1 - Math.abs(lz)) ** 3;
    const red = 20 + 70 * key + 26 * fill + shine + rim;
    const green = 75 + 116 * key + 67 * fill + shine + rim;
    const blue = 108 + 97 * key + 82 * fill + .8 * shine + rim;

    // Barycentric weights are affine in screen space, as is reciprocal camera depth.
    const sx = dv2 / det, sy = -du2 / det, tx = -dv1 / det, ty = du1 / det;
    for (let row = top; row <= bottom; row++) {
      let s = (left - u[0]) * sx + (row - v[0]) * sy;
      let t = (left - u[0]) * tx + (row - v[0]) * ty;
      const light = 1.06 - .14 * row / height;
      for (let col = left, id = row * width + left; col <= right; col++, id++, s += sx, t += tx) {
        if (s < -1e-8 || t < -1e-8 || s + t > 1.00000001) continue;
        const near = q[0] + s * (q[1] - q[0]) + t * (q[2] - q[0]);
        if (near <= depth[id]) continue;
        depth[id] = near;
        const shade = light + (near - .25) * 1.45;
        const p = id * 4;
        pixels[p] = red * shade;
        pixels[p + 1] = green * shade;
        pixels[p + 2] = blue * shade;
        pixels[p + 3] = 255;
      }
    }
  }
  return { width, height, pixels };
}

export function drawStl(mesh: StlMesh, view: StlView, w: number, h: number): StlFrame {
  if (!Number.isFinite(w + h) || w < 1 || h < 1) throw new StlRenderError('Ungültige Bildgröße.');
  // Keep the depth and colour buffers below 8 MiB together, even on high-DPI screens.
  const scale = Math.min(1, 1024 / Math.max(w, h));
  for (let factor = scale; factor >= scale / 4; factor /= 2) {
    const result = raster(mesh, view, Math.max(1, Math.round(w * factor)), Math.max(1, Math.round(h * factor)));
    if (result) return result;
  }
  throw new StlRenderError('Zu viele Flächen liegen übereinander. Bitte vereinfache das Modell.');
}
