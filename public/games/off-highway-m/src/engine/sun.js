// The sun (or the moon at night) with three rings of shadow, sharp by your feet and softer far away.
import * as THREE from '../../vendor/three.js';
import { CASCADES } from './chunks.js';

const M = new THREE.Matrix4(), V2L = new THREE.Matrix4(), dir = new THREE.Vector3(), up = new THREE.Vector3(), c = new THREE.Vector3(), t = new THREE.Vector3();
const near = [0, 1, 2, 3].map(() => new THREE.Vector3()), far = [0, 1, 2, 3].map(() => new THREE.Vector3()), box = Array.from({ length: 8 }, () => new THREE.Vector3());

class Rings extends THREE.LightShadow {
  constructor() {
    super(new THREE.OrthographicCamera(-5, 5, 5, -5, .5, 500));
    this.isSunLightShadow = true; this.splits = [0, 14, 52, 190]; this.reach = 260; this.skip = [1, 1, 1];
    this._cameras = []; this._matrices = []; this._frustums = []; this._cascadeData = []; this._viewports = [];
    for (let i = 0; i < CASCADES; i++) { this._cameras.push(new THREE.OrthographicCamera()); this._matrices.push(new THREE.Matrix4()); this._frustums.push(new THREE.Frustum()); this._cascadeData.push(new THREE.Vector4()); this._viewports.push(new THREE.Vector4()); }
    this._viewportCount = CASCADES; this._frameExtents.set(CASCADES, 1);
  }
  getCamera(i = 0) { return this._cameras[i]; }
  getMatrix(i = 0) { return this._matrices[i]; }
  getFrustum(i = 0) { return this._frustums[i]; }
  updateMatrices(light, view) {
    if (!view) return;
    const s = this.splits, res = this.mapSize.x, inset = (Math.ceil(this.radius) + 1) / res, fade = .12;
    for (let i = 0; i < CASCADES; i++) this._viewports[i].set(i + inset, inset, 1 - 2 * inset, 1 - 2 * inset);
    dir.setFromMatrixPosition(light.matrixWorld).negate().normalize(); up.set(0, 1, 0); if (Math.abs(dir.y) > .99) up.set(0, 0, 1);
    M.lookAt(c.set(0, 0, 0), dir, up); V2L.copy(M).transpose().multiply(view.matrixWorld);
    const n0 = view.near, inv = view.projectionMatrixInverse;
    for (let i = 0; i < 4; i++) { near[i].set(i < 2 ? 1 : -1, i === 0 || i === 3 ? 1 : -1, -1).applyMatrix4(inv); far[i].copy(near[i]).multiplyScalar(s[CASCADES] / n0); near[i].applyMatrix4(V2L); far[i].applyMatrix4(V2L); }
    for (let i = 0; i < CASCADES; i++) {
      const a = i ? this._cascadeData[i - 1].z : n0, b = s[i + 1]; this._cascadeData[i].set(i ? a : -1e10, b, b - fade * (b - s[i]), 0);
      const p = (a - n0) / (s[CASCADES] - n0), q = (b - n0) / (s[CASCADES] - n0); c.set(0, 0, 0);
      for (let j = 0; j < 4; j++) { box[j * 2].lerpVectors(near[j], far[j], p); box[j * 2 + 1].lerpVectors(near[j], far[j], q); c.add(box[j * 2]).add(box[j * 2 + 1]); }
      c.multiplyScalar(1 / 8); let r2 = 0, z0 = Infinity, z1 = -Infinity;
      for (const v of box) { r2 = Math.max(r2, v.distanceToSquared(c)); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); }
      let r = Math.sqrt(r2); r = Math.ceil(r * 8) / 8; const px = res * (1 - 2 * inset); r /= 1 - 1 / px; const tx = 2 * r / px;
      c.x = Math.round(c.x / tx) * tx; c.y = Math.round(c.y / tx) * tx; c.z = z1 + this.reach; t.copy(c).applyMatrix4(M);
      const k = this._cameras[i]; k.position.copy(t); k.quaternion.setFromRotationMatrix(M); k.left = -r; k.right = r; k.top = r; k.bottom = -r; k.near = .5; k.far = c.z - z0 + 30;
      k.coordinateSystem = this.camera.coordinateSystem; k._reversedDepth = this.camera.reversedDepth; k.updateProjectionMatrix(); k.updateMatrixWorld();
      this._updateMatrix(k, this._matrices[i], this._frustums[i], this._viewports[i]);
    }
  }
}
export class Sun extends THREE.Light {
  constructor(q) {
    super(0xffffff, 1); this.isSunLight = true; this.type = 'SunLight'; this.position.set(0, 1, 0); this.shadow = new Rings(); this.castShadow = true;
    this.shadow.mapSize.set(q.shadow, q.shadow); this.shadow.bias = -.00035; this.shadow.normalBias = .035; this.shadow.radius = 1.5; this.shadow.splits = [0, q.shadowFar * .075, q.shadowFar * .29, q.shadowFar];
  }
}
