// The player's own body: seen whole from outside, and from the neck down through its own eyes.
import * as THREE from '../../vendor/three.js';
import { People } from './people.js';
import { Mover, HOLDS } from './mover.js';

const V = THREE.Vector3, v = new V(), lerp = (a, b, t) => a + (b - a) * t;
export class Hero {
  constructor(g) { this.g = g; this.who = null; this.sw = [0, 0]; this.o = { pos: new V(), eye: new V(), look2: [0, 0] }; this.show = true; this.dead = false; }
  async start(who = 'hero_m') {
    const g = this.g, P = this.P = g.people || (g.people = await new People(g).start()); if (this.who === who) return this; if (this.f) P.drop(this.f); this.who = who; const lo = g.q.name === 'low'; await P.body(who); if (!P.mat[who]) await P.pictures(who, [who + '0', who + '1', who + '2'], lo ? 1024 : 2048, 1);
    this.f = P.make(who, who); this.m = new Mover(this.f, g); this.f.mesh.frustumCulled = false; this.eyeH = this.f.man.eye.y; g.player.eyeH = this.eyeH; if (this.held) this.hold(this.held[0], this.held[1]); return this;
  }
  hold(kind, item) { this.held = [kind, item]; this.m && this.m.hold(kind, item); }
  step(dt) { this.m && this.m.tick(dt); }
  late(dt, a) {
    const g = this.g, p = g.player, m = this.m; if (!m) return; const o = this.o, first = (p.first || p.scoped) && !(p.mode === 'car' && !g.car?.inside) && !this.dead, U = this.f.mesh.material.userData; const seat = g.seatOf ? g.seatOf(a) : null; this.f.root.visible = this.show; if (m.item && !this.show) m.item.visible = false; if (!this.show) return;
    // hands trail a little behind the turning head
    const I = g.input; this.sw[0] = lerp(this.sw[0], Math.max(-.05, Math.min(.05, I.mx * .0009)), Math.min(1, dt * 9)); this.sw[1] = lerp(this.sw[1], Math.max(-.05, Math.min(.05, -I.my * .0009)), Math.min(1, dt * 9)); o.look2[0] = this.sw[0] * (1 - .8 * p.aim); o.look2[1] = this.sw[1] * (1 - .8 * p.aim);
    o.pos.copy(p.show); o.pos.y = p.ground && !p.vault && !p.swim ? p.ey : p.show.y; o.face = seat ? seat.face : p.face; o.speed = p.ground || p.swim ? p.speed : p.speed * .3; o.moveF = p.moveF ?? 1; o.moveS = p.moveS ?? 0; if (!first && !p.aimTo && !seat) { o.moveF = 1; o.moveS = 0; } o.phase = ((p.foot + p.stride) / 2) % 1; o.crouch = p.crouch; o.ground = p.ground || !!p.vault; o.swim = p.swim; o.ladder = p.ladder; o.lookYaw = p.yaw; o.lookPitch = p.pitch + p.kick * .6; o.aim = p.aim; o.first = first; o.bob = p.bob * (1 - p.aim); o.eye.copy(p.eye); o.seat = seat && seat.seat; o.q = seat ? seat.q : null; if (seat) o.pos.copy(seat.pos); o.lean = 0;
    if (first && !seat) { v.set(-Math.sin(o.face), 0, -Math.cos(o.face)); const back = this.f.man.eye.z * .82 + .05 * (p.crouch ? 1 : 0) + Math.max(0, -p.pitch) * .10; o.pos.addScaledVector(v, (HOLDS[m.kind].long ? .16 : 0) * p.aim * Math.max(0, 1 + 1.6 * Math.min(0, p.pitch)) - back); }
    o.floor = seat || p.swim || !p.ground ? null : (x, z) => { const i = p.on; if (!i || i.kind === 'ground') return g.world.land.y(x, z); const y = g.phys.floor(x, p.pos.y + .45, z, 0, .9); return isFinite(y) ? y : p.pos.y; };
    U.hide.value = first ? 1 : 0; m.update(p.g.paused ? 0 : dt, o); U.neck.value.copy(this.f.p[this.f.id.neck]).addScaledVector(v.set(0, 1, 0), -.02); if (p.scoped) { this.f.root.visible = false; if (m.item) m.item.visible = false; } this.f.root.updateMatrixWorld(true); this.f.mesh.matrixWorldNeedsUpdate = true;
  }
}
export { HOLDS };
