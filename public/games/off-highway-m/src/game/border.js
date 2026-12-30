// The edge of the place. A fence runs all the way round, the highway is closed at both ends, and nobody gets past:
// not on foot, not on the horse, not in anything with wheels, and not the animals either (those turn round in critter.js).
import * as THREE from '../../vendor/three.js';
import { R, GR, grp } from './physics.js';
import { sign, words } from './signs.js';
import { GLOW } from './shades.js';
import { patch } from '../engine/chunks.js';
import { EDGE, within, hold } from '../world/land.js';

const V = THREE.Vector3, PI = Math.PI, SIDE = [PI / 2, 0, -PI / 2, PI];      // which way a sign on the west, north, east and south fence faces: in
const FENCE = ['That fence is the end of the place. Everything worth finding is on this side of it.', 'Past that wire it is somebody else’s ground.', 'The fence runs all the way round. Time to turn back.', 'Nothing out there but more fence.'];
const ROAD = ['The highway is closed past here. Time to turn round.', 'Road closed. Whatever is out there can wait until everybody is home.'];
export class Border {
  constructor(g) {
    this.g = g; g.border = this; this.wait = 0; this.near = false; this.said = 0; this.ends = []; const W = g.phys.w, L = g.world.land, T = 3, S = 16;
    // short pieces rather than four long ones: a person pressed against something two kilometres long sinks into it a little
    const put = this.wall = (x, z, a, b) => { const k = W.createCollider(R.ColliderDesc.cuboid(a, 45, b).setTranslation(x, L.y(x, z) + 30, z).setCollisionGroups(grp(GR.edge)).setFriction(0).setRestitution(0), g.phys.ground); g.phys.info.set(k.handle, { kind: 'edge' }); };
    for (let z = EDGE.z0 - S; z < EDGE.z1 + 2 * S; z += 2 * S) { put(EDGE.x0 - T, z, T, S + .5); put(EDGE.x1 + T, z, T, S + .5); } for (let x = EDGE.x0 - S; x < EDGE.x1 + 2 * S; x += 2 * S) { put(x, EDGE.z0 - T, S + .5, T); put(x, EDGE.z1 + T, S + .5, T); }
    this.signs(); for (const e of g.world.scenery.ends) this.close(e);
  }
  // small signs wired to every other dozen posts
  signs() {
    const g = this.g, L = g.world.scenery.posted, s = sign(g, .30, .38, 256, (c, W, H) => { c.fillStyle = '#d9b73c'; c.fillRect(0, 0, W, H); c.strokeStyle = '#1c1812'; c.lineWidth = 7; c.strokeRect(9, 9, W - 18, H - 18); words(c, 'POSTED', W / 2, 88, '700 62px Osw', '#1c1812'); c.fillRect(34, 108, W - 68, 5); words(c, 'KEEP OUT', W / 2, 172, '700 46px Osw', '#1c1812'); words(c, 'PRIVATE GROUND', W / 2, 226, '400 28px Osw', '#1c1812'); words(c, 'PAST THIS FENCE', W / 2, 262, '400 28px Osw', '#1c1812'); for (let i = 0; i < 46; i++) { c.fillStyle = `rgba(92,52,20,${Math.random() * .22})`; c.beginPath(); c.arc(Math.random() * W, Math.random() * H, 1 + Math.random() * 6, 0, 7); c.fill(); } }, { two: true });
    const m = this.tags = new THREE.InstancedMesh(s.geometry, s.material, L.length), M = new THREE.Matrix4(), p = new V(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new V(1, 1, 1); L.forEach(([x, y, z, i], n) => { e.set((n * 37 % 11 - 5) * .008, SIDE[i], (n * 53 % 13 - 6) * .012); m.setMatrixAt(n, M.compose(p.set(x + Math.sin(SIDE[i]) * .105, y, z + Math.cos(SIDE[i]) * .105), q.setFromEuler(e), one)); }); m.receiveShadow = true; m.frustumCulled = false; g.stage.scene.add(m);
  }
  // two barricades across the road, cones on the shoulders, and a yellow light that blinks
  close(end) {
    const g = this.g, L = g.world.land, M = g.world.models, r = new THREE.Group(), top = [], wide = 2.44, z0 = end.out > 0 ? EDGE.z0 + 1.15 : EDGE.z1 - 1.15, face = end.out > 0 ? 0 : PI, y = (x, z) => L.y(x, z);
    const steel = this.steel ||= patch(new THREE.MeshStandardMaterial({ color: 0xb9bbb8, roughness: .5, metalness: .75 }), 'track', () => { }), put = (geo, mat, x, y_, z, o) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y_, z); m.castShadow = m.receiveShadow = true; o.add(m); return m; };
    const stripes = this.stripes ||= (() => { const s = sign(g, 1, .25, 512, (c, W, H) => { c.fillStyle = '#e9e6dc'; c.fillRect(0, 0, W, H); c.fillStyle = '#d6561c'; for (let i = -1; i < 4; i++) { c.beginPath(); c.moveTo(i * 171, H); c.lineTo(i * 171 + 85, H); c.lineTo(i * 171 + 85 + H, 0); c.lineTo(i * 171 + H, 0); c.fill(); } for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(60,46,30,${Math.random() * .12})`; c.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 40, 1 + Math.random() * 2); } }, {}); s.material.map.wrapS = THREE.RepeatWrapping; s.material.map.repeat.set(3, 1); return s.material; })();
    for (const s of [-1, 1]) {
      const b = new THREE.Group(), x = end.x + s * (wide / 2 + .22), z = z0 + (s > 0 ? .12 : -.05), h = [y(x - .9, z), y(x + .9, z)]; b.position.set(x, (h[0] + h[1]) / 2, z); b.rotation.set(0, face + s * .05 * (end.out > 0 ? 1 : -1), 0); b.rotation.z = Math.atan2(h[1] - h[0], 1.8) * (face ? -1 : 1);
      for (const e of [-1, 1]) { put(new THREE.BoxGeometry(.05, 1.52, .05), steel, e * .92, .78, 0, b); put(new THREE.BoxGeometry(.06, .05, 1.5), steel, e * .92, .025, 0, b); for (const f of [-1, 1]) { const st = put(new THREE.BoxGeometry(.03, .72, .03), steel, e * .92, .32, f * .27, b); st.rotation.x = f * -.78; } }
      for (const h_ of [.52, .96, 1.40]) put(new THREE.BoxGeometry(wide, .20, .025), [steel, steel, steel, steel, stripes, stripes], 0, h_, .04, b);
      const say = s < 0 ? (c, W, H) => { c.fillStyle = '#ece9df'; c.fillRect(0, 0, W, H); c.strokeStyle = '#17130e'; c.lineWidth = 9; c.strokeRect(12, 12, W - 24, H - 24); words(c, 'ROAD', W / 2, H * .46, '700 128px Osw', '#17130e'); words(c, 'CLOSED', W / 2, H * .86, '700 128px Osw', '#17130e'); } : null; if (say) { const p = sign(g, 1.22, .76, 512, say, { two: true }); p.position.set(0, 1.92, .055); p.castShadow = true; b.add(p); for (const e of [-1, 1]) put(new THREE.BoxGeometry(.03, .9, .02), steel, e * .36, 1.86, .035, b); }
      r.add(b); b.updateMatrixWorld(true); for (const e of say ? [-1] : [1]) { const c = put(new THREE.CylinderGeometry(.095, .095, .055, 20), this.lens ||= patch(new THREE.MeshStandardMaterial({ color: 0xe08a18, roughness: .25, emissive: 0xffa21a, emissiveIntensity: 0 }), 'track', () => { }), e * 1.02, 1.66, .05, b); c.rotation.x = PI / 2; put(new THREE.BoxGeometry(.12, .12, .06), steel, e * 1.02, 1.555, .05, b); b.updateMatrixWorld(true); top.push(new V(e * 1.02, 1.66, .13).applyMatrix4(b.matrixWorld)); }
      const q = new THREE.Quaternion().setFromEuler(b.rotation), k = g.phys.w.createCollider(R.ColliderDesc.cuboid(wide / 2, .80, .14).setTranslation(b.position.x, b.position.y + .80, b.position.z).setRotation(q).setCollisionGroups(grp(GR.wall)).setFriction(.4), g.phys.ground); g.phys.info.set(k.handle, { kind: 'prop', name: 'barricade' });
    }
    this.wall(end.x, z0 - end.out * .48, wide + .30, .72);      // nothing jumps onto them either
    for (const [dx, dz] of [[-4.0, .55], [-5.3, .15], [4.1, .35], [5.4, .75]]) { const c = M.clone('cone', [M.mats.out, M.mats.outp]), x = end.x + dx, z = z0 + dz * (end.out > 0 ? 1 : -1); c.position.set(x, y(x, z), z); c.rotation.y = dx * 1.7; r.add(c); }
    r.traverse(o => { if (o.isMesh) o.updateMatrixWorld(true); }); g.stage.scene.add(r); r.updateMatrixWorld(true); const lamp = { pos: top[0].clone().add(new V(0, 0, end.out * .3)), r: 13, c: [1, .50, .07], w: 26, now: 0 }; g.world.buildings.extra.push(lamp);
    this.ends.push({ r, x: end.x, z: z0, lamp, glow: top.map(p => g.shades.add(GLOW, p, { s: .40, a: 0, c: [2.3, .84, .05] })) });
  }
  // where whoever is playing is, how far that is from the fence, and whether it is at one of the road ends
  gap(p) { return Math.min(p.x - EDGE.x0, EDGE.x1 - p.x, p.z - EDGE.z0, EDGE.z1 - p.z); }
  step(dt) {
    const g = this.g, P = g.player; if (!g.started) return; const car = P.mode === 'car' && g.car && g.ride === g.car ? g.car : null, p = car ? car.p1 : P.pos;
    // should anything get out all the same, it is put back
    if (P.mode === 'foot' && hold(P.pos, .2)) { const y = g.phys.floor(P.pos.x, P.pos.y + 1, P.pos.z, 1, 60); P.place(P.pos.x, Math.max(y, g.world.land.y(P.pos.x, P.pos.z)), P.pos.z, P.yaw); }
    for (const c of g.cars.list) if (!within(c.p1.x, c.p1.z, .2)) this.back(c, 4); if (g.rc) for (const c of g.rc.toys) if (c.body && !within(c.p1.x, c.p1.z, -.05)) this.back(c, .6); const H = g.wild?.horse?.c; if (H) hold(H, .3);
    // and a word about it, once each time
    this.wait -= dt; const d = this.gap(p), reach = car ? car.s.dim[2] / 2 + .9 : P.mode === 'horse' ? 1.9 : .75, road = Math.abs(p.x - (p.z < -500 ? this.ends[0].x : this.ends[1].x)) < 6 && Math.min(p.z - EDGE.z0, EDGE.z1 - p.z) < reach + 1.4;
    if (d > 9) this.near = false; else if ((d < reach || road) && !this.near && this.wait <= 0 && !g.hero.dead) { this.near = true; this.wait = 18; const L = road ? ROAD : FENCE; g.hud.say('', L[this.said++ % L.length]); g.tell('border', road); }
  }
  back(c, m) { const q = { x: c.p1.x, z: c.p1.z }, yaw = c.yaw(), on = !c.frozen; hold(q, m); c.place(q.x, q.z, yaw); c.pose?.(1, 0); if (on) c.wake(); }
  frame() {
    const g = this.g, e = g.stage.cam.position, k = g.clock?.dark ? 1 : .42; this.tags.visible = this.gap(e) < 90; for (const E of this.ends) { const d = Math.hypot(e.x - E.x, e.z - E.z); E.r.visible = d < 420; const t = g.time * .85 % 1, on = t < .12 ? 1 : t < .22 ? 1 - (t - .12) * 10 : 0, b = d < 420 ? on : 0; for (const q of E.glow) q.a = b * k; E.lamp.now = d < 90 && g.clock?.dark ? b : 0; } this.lens.emissiveIntensity = (g.time * .85 % 1) < .16 ? 1.6 : 0;
  }
}
