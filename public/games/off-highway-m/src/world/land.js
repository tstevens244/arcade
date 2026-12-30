// The shape of the land: heights, ground types, crop rows, tree spots. Pure data, no drawing, so tests can use it too.
export const E0 = -1000, N1 = 1548, SIZE = 2048;            // west edge, north edge, metres
export const X0 = E0, Z0 = -N1;                             // game corner: x is east, z is south
// Nobody gets past these lines, twelve metres inside the edge of the land. The fence that shows them stands a hand's width further out
export const EDGE = { x0: E0 + 12, x1: E0 + SIZE - 12, z0: -N1 + 12, z1: -N1 + SIZE - 12 };
export const within = (x, z, m = 0) => x > EDGE.x0 + m && x < EDGE.x1 - m && z > EDGE.z0 + m && z < EDGE.z1 - m;
// brings something with an x and a z back to m metres inside. true if it had got out
export function hold(o, m = 0) { const x = Math.max(EDGE.x0 + m, Math.min(EDGE.x1 - m, o.x)), z = Math.max(EDGE.z0 + m, Math.min(EDGE.z1 - m, o.z)); if (x === o.x && z === o.z) return false; o.x = x; o.z = z; return true; }

export async function unpack(buf) {
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old for the land files.');
  const s = new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')));
  return new Uint8Array(await s.arrayBuffer());
}
export class Land {
  constructor(meta, files) {
    this.meta = meta; const V = this.V = SIZE + 1;
    const raw = files.height, n = V * V, h = new Int32Array(n), H = this.h = new Float32Array(n), step = meta.heightStep;
    for (let i = 0; i < n; i++) { const z = raw[i] | (raw[i + n] << 8); h[i] = (z >>> 1) ^ -(z & 1); }
    // undo the packing: first the row-to-row step, then the point-to-point step
    for (let y = 1; y < V; y++) { const a = y * V; for (let x = 1; x < V; x++) h[a + x] += h[a - V + x]; }
    for (let y = 1; y < V; y++) h[y * V] += h[(y - 1) * V];
    for (let y = 0; y < V; y++) { const a = y * V; for (let x = 1; x < V; x++) h[a + x] += h[a + x - 1]; }
    for (let i = 0; i < n; i++) H[i] = h[i] * step;
    const S = SIZE, g = files.ground, m = S * S, W = this.w = [new Uint8Array(m * 4), new Uint8Array(m * 4)];
    for (let b = 0; b < 4; b++) {
      const hi = new Uint8Array(m), lo = new Uint8Array(m), o = b * m;
      for (let i = 0; i < m; i++) { hi[i] = g[o + i] >> 4; lo[i] = g[o + i] & 15; }
      for (const [k, a] of [hi, lo].entries()) {
        for (let y = 1; y < S; y++) a[y * S] = (a[y * S] + a[(y - 1) * S]) & 15;
        const t = W[b >> 1], c = (b & 1) * 2 + k;
        for (let y = 0; y < S; y++) { let v = a[y * S], i = y * S; t[i * 4 + c] = v * 17; for (let x = 1; x < S; x++) { v = (v + a[++i]) & 15; t[i * 4 + c] = v * 17; } }
      }
    }
    this.crops = files.crops; this.shade = files.shade; this.trees = new Int16Array(files.trees.buffer, files.trees.byteOffset, files.trees.byteLength >> 1);
    this.cropList = Object.entries(meta.crops).map(([name, c]) => ({ name, ...c }));
    this.road = meta.road.map(([e, nn, y]) => ({ x: e, z: -nn, y }));
    this.pavedZ = -meta.pavedTo;
    this.ponds = Object.entries(meta.water).map(([name, p]) => ({ name, level: p.level, poly: p.poly.map(([e, nn]) => [e, -nn]) }));
    this.creek = meta.creek.map(([e, nn, y]) => ({ x: e, z: -nn, y }));
    this.lanes = meta.lanes.map(l => ({ ...l, pts: l.pts.map(([e, nn]) => [e, -nn]) }));
    this.pads = meta.pads;
  }
  static async load(base, onPart = () => {}) {
    const get = async (f, json) => { const r = await fetch(base + f); if (!r.ok) throw new Error('Could not load ' + f); const o = json ? await r.json() : await unpack(await r.arrayBuffer()); onPart(f); return o; };
    const [meta, height, ground, crops, shade, trees] = await Promise.all([get('land.json', 1), get('height.bin'), get('ground.bin'), get('crops.bin'), get('shade.bin'), get('trees.bin')]);
    return new Land(meta, { height, ground, crops, shade, trees });
  }
  // ground height at a spot (the same way the picture draws it)
  y(x, z) {
    const V = this.V, H = this.h; let u = x - X0, v = z - Z0; u = u < 0 ? 0 : u > SIZE - .001 ? SIZE - .001 : u; v = v < 0 ? 0 : v > SIZE - .001 ? SIZE - .001 : v;
    const i = u | 0, j = v | 0, a = j * V + i; u -= i; v -= j;
    return (H[a] * (1 - u) + H[a + 1] * u) * (1 - v) + (H[a + V] * (1 - u) + H[a + V + 1] * u) * v;
  }
  slope(x, z, out, e = 1) {
    const gx = (this.y(x + e, z) - this.y(x - e, z)) / (2 * e), gz = (this.y(x, z + e) - this.y(x, z - e)) / (2 * e), l = 1 / Math.hypot(gx, 1, gz);
    out.x = -gx * l; out.y = l; out.z = -gz * l; return out;
  }
  // share of each ground type at a spot: lawn, pasture, rough, leaves, dirt, mud, gravel, crop
  kinds(x, z, out = []) {
    const i = Math.min(SIZE - 1, Math.max(0, (x - X0) | 0)), j = Math.min(SIZE - 1, Math.max(0, (z - Z0) | 0)), a = (j * SIZE + i) * 4;
    for (let k = 0; k < 8; k++) out[k] = this.w[k >> 2][a + (k & 3)] / 255; return out;
  }
  crop(x, z) { const i = (x - X0) >> 1, j = (z - Z0) >> 1; return i < 0 || j < 0 || i > 1023 || j > 1023 ? 0 : this.crops[j * 1024 + i]; }
  woods(x, z) { const i = (x - X0) >> 1, j = (z - Z0) >> 1; return i < 0 || j < 0 || i > 1023 || j > 1023 ? 0 : this.shade[j * 1024 + i] / 31; }
  water(x, z) {   // height of standing water here, or null
    for (const p of this.ponds) if (inside(p.poly, x, z)) return p.level;
    if (x > 640) { let b = 1e9, y = 0; for (const c of this.creek) { const d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < b) { b = d; y = c.y; } } if (b < 90) return y + .55; }
    return null;
  }
}
export function inside(p, x, z) {
  let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [q, r] = p[j]; if ((b > z) !== (r > z) && x < (q - a) * (z - b) / (r - b) + a) c = !c; } return c;
}
// distance to a line of points, signed (left/right), and how far along
export function alongLine(pts, x, z) {
  let best = 1e18, side = 0, at = 0, run = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], ax = a.x ?? a[0], az = a.z ?? a[1], dx = (b.x ?? b[0]) - ax, dz = (b.z ?? b[1]) - az, L = Math.hypot(dx, dz) || 1e-6;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (L * L))), px = ax + dx * t - x, pz = az + dz * t - z, d = px * px + pz * pz;
    if (d < best) { best = d; side = Math.sign(dx * pz - dz * px) || 1; at = run + L * t; } run += L;
  }
  return { d: Math.sqrt(best) * side, at };
}
