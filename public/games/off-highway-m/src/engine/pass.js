// Draws one shader over a whole picture.
import * as THREE from '../../vendor/three.js';
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const scene = new THREE.Scene(); scene.matrixAutoUpdate = false;
const mesh = new THREE.Mesh(geo, null); mesh.frustumCulled = false; scene.add(mesh);
export const VS = 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
export class Pass {
  constructor(fs, uniforms = {}, opts = {}) {
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, fog: false, toneMapped: false, ...opts });
    this.u = this.mat.uniforms;
  }
  render(r, target, clear = false) {
    mesh.material = this.mat; const old = r.autoClear; r.autoClear = clear;
    r.setRenderTarget(target); r.render(scene, cam); r.autoClear = old;
  }
}
export function target(w, h, o = {}) {
  return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o });
}
