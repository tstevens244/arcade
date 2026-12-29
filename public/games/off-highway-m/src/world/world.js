// Loads the land and everything standing on it, in order, and tells the loading screen how far along it is.
import * as THREE from '../../vendor/three.js';
import { G } from '../engine/globals.js';
import { groundArrays } from '../engine/textures.js';
import { Land } from './land.js';
import { Terrain } from './terrain.js';
import { Grass } from './grass.js';
import { Trees, loadTreeArt } from './trees.js';
import { Water } from './water.js';
import { Far } from './far.js';
import { Brush } from './brush.js';
import { Crops } from './crops.js';
import { Kit, Building, Buildings } from './build.js';
import { Models, Scatter, Wires } from './models.js';
import { Scenery } from './scenery.js';
import { PLACES } from './places.js';

export const breathe = () => new Promise(ok => setTimeout(ok, 0));
export class World {
  constructor(stage, q, base) { this.stage = stage; this.q = q; this.base = base; this.b = {}; }
  async load(onPart, o = {}) {
    const s = this.stage, q = this.q, base = this.base, say = async (f, t) => { onPart(f, t); await breathe(); };
    await say(.02, 'Reading the lay of the land');
    const land = this.land = await Land.load(base + 'land/'); await say(.10, 'Spreading gravel');
    const tex = await groundArrays(base + 'tex/', q.name === 'low' ? 512 : 1024, q.aniso); await say(.18, 'Rolling out the pasture');
    const ter = this.terrain = new Terrain(land, tex, q); s.scene.add(ter.mesh); s.before.push(c => ter.update(c));
    const sh = new THREE.DataTexture(land.shade.map(v => v * 8), 1024, 1024, THREE.RedFormat); sh.minFilter = sh.magFilter = THREE.LinearFilter; sh.needsUpdate = true; G.uShadeTex.value = sh;
    const gr = this.grass = new Grass(land, ter, q); s.scene.add(gr.group); s.before.push(c => gr.update(c)); await say(.24, 'Growing the timber');
    if (!o.noTrees) {
      const art = await loadTreeArt(base, q.name === 'low' ? 512 : 1024, 4); await say(.36, 'Turning the leaves'); const tr = this.trees = new Trees(s.r, s.scene, land, ter, art, q); s.scene.add(tr.group); s.before.push(c => tr.update(c, s.sun)); await say(.42, 'Hanging the horizon');
      this.far = new Far(s.r, s.scene, land, tr); const br = this.brush = new Brush(land, ter, art, q); s.scene.add(br.group); s.before.push(c => br.update(c));
    }
    await say(.46, 'Filling the ponds'); const wa = this.water = new Water(land, s, q); s.before.push(() => wa.update());
    if (!o.noCrops) { const cr = this.crops = new Crops(land, ter, s, q); await cr.load(base); s.before.push(c => cr.update(c)); }
    await say(.52, 'Unloading lumber'); let n = 0; const kit = this.kit = await Kit.load(s.r, base, q, () => { n++; onPart(Math.min(.66, .52 + n * .0009), 'Unloading lumber'); });
    await say(.67, 'Stringing fence'); const M = this.models = new Models(kit); await M.load(base + 'build/farm.kit'); for (const e of o.kits || []) await M.load(base + `build/${e}.kit`);
    const sc = this.scatter = new Scatter(M, s), wi = this.wires = new Wires(s); this.scenery = new Scenery(land, sc, wi, M, s); sc.build(); wi.build(); s.before.push((c, dt) => { sc.update(); wi.update(c); this.scenery.step(dt); });
    const bl = this.buildings = new Buildings(s), names = o.only || Object.keys(PLACES); let i = 0;
    for (const nme of names) { await say(.70 + .22 * i++ / names.length, 'Raising the ' + (NICE[nme] || nme)); const [x, y, z, ry, op] = PLACES[nme]; this.b[nme] = bl.add((await Building.load(base + `build/${nme}.kit`, kit)).place(x, y ?? land.y(x, z) + .02, z, ry, op)); }
    s.before.push((c, dt) => bl.update(c, dt)); await say(.93, 'Wiping your boots'); return this;
  }
}
const NICE = { farmhouse: 'farmhouse', shop: 'shop', haybarn: 'hay barn', pasturebarn: 'pasture barn', redbarn: 'red-roof barn', shed: 'garden shed', oldhouse: 'old house', school: 'schoolroom', horsebarn: 'horse barn', aframe: 'A-frame', stand: 'roadside stand' };
