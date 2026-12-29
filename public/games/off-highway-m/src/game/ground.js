// What is underfoot: the road, gravel, mud, leaves, floorboards. Also quick answers to "how far is the road".
import { X0, Z0, SIZE } from '../world/land.js';
const K = [], NAMES = ['grass', 'grass', 'tall', 'leaves', 'dirt', 'mud', 'gravel', 'soil'];
const HARD = { shop: 'concrete', school: 'lino', stand: 'wood', haybarn: 'dirt', pasturebarn: 'dirt', redbarn: 'dirt', horsebarn: 'concrete' };
export class Ground {
  constructor(land) { this.land = land; this.rb = new Map(); land.road.forEach((p, i) => { const k = Math.floor(p.z / 16); for (const d of [-1, 0, 1]) { let l = this.rb.get(k + d); if (!l) this.rb.set(k + d, l = []); l.push(i); } }); this.o = { d: 1e9, i: 0, y: 0, paved: true, s: 0 }; }
  road(x, z) { const l = this.rb.get(Math.floor(z / 16)), o = this.o, R = this.land.road; o.d = 1e9; if (!l) return o; for (const i of l) { if (i + 1 >= R.length) continue; const a = R[i], b = R[i + 1], dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L)), px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(x - px, z - pz); if (d < o.d) { o.d = d; o.i = i; o.y = a.y + (b.y - a.y) * t; o.x = px; o.z = pz; o.dx = dx; o.dz = dz; } } o.paved = z > this.land.pavedZ; return o; }
  // kind of ground, and how loose it is for tyres and feet
  at(x, z) { const r = this.road(x, z); if (r.d < 3.2) return r.paved ? 'asphalt' : 'gravel'; this.land.kinds(x, z, K); let b = 0, v = -1; for (let i = 0; i < 8; i++) if (K[i] > v) { v = K[i]; b = i; } return NAMES[b]; }
  mud(x, z) { this.land.kinds(x, z, K); return K[5]; }
  floor(info, room, y) { if (!info || info.kind === 'ground') return null; const b = info.b; if (!b) return info.kind === 'prop' ? 'wood' : null; const n = b.name; if (n === 'aframe') return y < b.pos.y - .6 ? 'concrete' : 'wood'; if (n === 'farmhouse') return room && /garage/.test(room.n) ? 'concrete' : room && /bed|living/.test(room.n) ? 'carpet' : 'wood'; if (n === 'oldhouse') return 'oldwood'; if ((n === 'redbarn' || n === 'horsebarn') && y > b.pos.y + 1) return 'oldwood'; return HARD[n] || 'wood'; }
}
// what each surface does to a tyre: grip, how much it drags, how much dust it throws
export const TYRE = { asphalt: [1.05, 0, 0], concrete: [1, 0, 0], gravel: [.78, .012, 1], dirt: [.72, .02, .8], mud: [.45, .10, 0], grass: [.68, .03, .12], tall: [.64, .05, .15], leaves: [.60, .045, .2], soil: [.60, .07, .7], lino: [.9, 0, 0], wood: [.9, 0, 0], oldwood: [.9, 0, 0], carpet: [.9, 0, 0] };
