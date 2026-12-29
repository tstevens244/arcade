// Flat things with words on them: tags, boards, the chalkboard. Drawn on a canvas, lit like everything else.
import * as THREE from '../../vendor/three.js';
import { patch } from '../engine/chunks.js';

// w, h in metres, px across. draw(c, W, H). A sign looks along +z before it is turned
export function sign(g, w, h, px, draw, o = {}) {
  const cv = document.createElement('canvas'); cv.width = px; cv.height = Math.round(px * h / w); const c = cv.getContext('2d'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; const m = new THREE.MeshStandardMaterial({ map: t, roughness: o.rough ?? .92, metalness: 0, side: o.two ? THREE.DoubleSide : THREE.FrontSide, alphaTest: o.cut ? .5 : 0 }); if (o.def) m.defines = { STANDARD: '', ...o.def }; patch(m, 'sign' + JSON.stringify([o.def, o.cut]), () => {});
  const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); s.castShadow = !!o.shadow; s.receiveShadow = true; s.draw = f => { c.save(); f(c, cv.width, cv.height); c.restore(); t.needsUpdate = true; }; s.draw(draw); return s;
}
export const board = (c, W, H, a = '#7a5a3a', b = '#5d4128') => { c.fillStyle = a; c.fillRect(0, 0, W, H); for (let i = 0; i < 160; i++) { c.fillStyle = i % 2 ? 'rgba(30,16,6,.10)' : 'rgba(240,210,160,.07)'; const y = Math.random() * H; c.fillRect(0, y, W, 1 + Math.random() * H / 90); } c.strokeStyle = b; c.lineWidth = H * .03; c.strokeRect(0, 0, W, H); };
// max: the widest it may get, in px
export const words = (c, t, x, y, f, col, al = 'center', max = 0) => { c.font = f; c.fillStyle = col; c.textAlign = al; const w = max && c.measureText(t).width; if (w > max) { c.save(); c.translate(x, y); c.scale(max / w, max / w); c.fillText(t, 0, 0); c.restore(); } else c.fillText(t, x, y); };
