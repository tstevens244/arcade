// Loads pictures and packs them the way the materials want them.
import * as THREE from '../../vendor/three.js';
export const GROUND = ['lawn', 'pasture', 'rough', 'leaves', 'dirt', 'mud', 'gravel', 'corn', 'asphalt', 'beans'];
export async function bitmap(url) { const r = await fetch(url); if (!r.ok) throw new Error('Could not load ' + url); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
function pixels(bm, s) { const c = new OffscreenCanvas(s, s), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0, s, s); return g.getImageData(0, 0, s, s).data; }
export async function groundArrays(base, size, aniso, onPart = () => {}) {
  const n = GROUND.length, A = new Uint8Array(size * size * 4 * n), B = new Uint8Array(size * size * 4 * n);
  await Promise.all(GROUND.map(async (k, i) => {
    const [c, m, h] = (await Promise.all(['c', 'n', 'h'].map(t => bitmap(`${base}ground/${k}_${t}.webp`)))).map(b => pixels(b, size));
    const o = i * size * size * 4; for (let j = 0; j < size * size * 4; j += 4) { A[o + j] = c[j]; A[o + j + 1] = c[j + 1]; A[o + j + 2] = c[j + 2]; A[o + j + 3] = h[j]; B[o + j] = m[j]; B[o + j + 1] = m[j + 1]; B[o + j + 2] = m[j + 2]; B[o + j + 3] = h[j + 1]; }
    onPart(k);
  }));
  const mk = (d, srgb) => { const t = new THREE.DataArrayTexture(d, size, size, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { alb: mk(A, true), nra: mk(B, false) };
}
