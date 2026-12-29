// The game itself: keeps the clock, runs every part in order, and joins them together.
import * as THREE from '../../vendor/three.js';
import { Stage } from '../engine/stage.js';
import { World, breathe } from '../world/world.js';
import { Physics } from './physics.js';
import { Input } from './input.js';
import { Player } from './player.js';
import { Ground } from './ground.js';

const H = 1 / 60;
export class Game {
  constructor(canvas, q) { this.canvas = canvas; this.q = q; this.stage = new Stage(canvas, q); this.input = new Input(canvas); this.time = 0; this.acc = 0; this.mods = []; this.set = { fov: 70, bob: 1 }; this.spots = []; this.paused = true; this.ui = null; this.on = {}; this.steps = 0; }
  busy() { return !!this.ui || !!this.rc?.on || this.paused && !this.sim; }
  // small message service between the parts
  listen(n, f) { (this.on[n] ||= []).push(f); return this; }
  tell(n, a, b, c) { for (const f of this.on[n] || []) f(a, b, c); }
  async load(base, onPart, o = {}) {
    const w = this.world = new World(this.stage, this.q, base); await w.load(onPart, o); const P = this.phys = await Physics.start(w.land); this.ground = new Ground(w.land);
    P.trees = w.trees || null; for (const b of w.buildings.list) P.addBuilding(b); P.addWalls(w.scenery.walls); P.addSolids(w.scatter.solid); for (const g of w.scenery.gates) P.addGate(g); this.player = new Player(this); this.ladders(); onPart(.97, 'Letting the dog out'); await breathe();
  }
  ladders() { for (const b of this.world.buildings.list) for (const m of b.meta.marks) if (/^climb_/.test(m.n)) { const p = new THREE.Vector3().fromArray(m.p).applyMatrix4(b.root.matrixWorld), d = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), b.ry + (m.ry || 0) * Math.PI / 180); this.player.ladders.push({ x: p.x, z: p.z, y0: p.y, y1: b.pos.y + m.h, nx: d.x, nz: d.z }); } }
  add(m) { this.mods.push(m); return m; }
  mark(b, n) { const B = this.world.b[b], m = B && B.meta.marks.find(m => m.n === n); return m ? { p: new THREE.Vector3().fromArray(m.p).applyMatrix4(B.root.matrixWorld), ry: B.ry + (m.ry || 0) * Math.PI / 180, m, b: B } : null; }
  step(dt) {
    const P = this.player, S = this.spots; S.length = 0; S.push([P.pos.x, P.pos.z, 7, 7]); for (const m of this.mods) typeof m.spots === 'function' && m.spots(S); this.phys.near(S, dt); P.step(dt); for (const m of this.mods) m.step && m.step(dt); this.phys.step(); for (const m of this.mods) m.after && m.after(dt); this.input.taps.clear(); this.steps++;
  }
  frame(now, draw = true) {
    const dt = Math.min(.1, Math.max(.0005, (now - (this.last ?? now - 16)) / 1000)); this.last = now; this.dt = dt;
    if (!this.paused) { this.time += dt; this.player.look(dt); this.acc += dt; let n = 0; while (this.acc >= H) { if (n++ < 6) this.step(H); this.acc -= H; } } const a = this.acc / H;
    for (const m of this.mods) m.frame && m.frame(dt, a); this.player.camera(this.paused ? 0 : dt, a, this.stage.cam); for (const m of this.mods) m.late && m.late(dt, a); if (draw) this.stage.frame(dt, this.time); for (const m of this.mods) m.drawn && m.drawn(dt); this.input.end();
  }
}
