// Real blades of grass around the eye. The graphics card places every clump itself from the ground maps, so none are stored.
import * as THREE from '../../vendor/three.js';
import { patch, swapIn } from '../engine/chunks.js';
import { VERT } from './terrain.js';
import { X0, Z0, SIZE } from './land.js';

// thickness follows the sun through a leaf
export const GLOW = (k, col) => /* glsl */`
{ vec3 sunV=normalize((viewMatrix*vec4(uSunDir,0.)).xyz); float thru=pow(saturate(dot(-sunV,-geometryViewDir)*.5+.5),3.)*.0; float back=pow(saturate(dot(geometryViewDir,-sunV)),4.); float wrap=saturate(.5-.5*dot(geometryNormal,sunV));
  reflectedLight.directDiffuse+=directLight.color*${col}*(${k})*(back*1.6+wrap*.55)*RECIPROCAL_PI; }`;
function clump(blades, segs, seed) {      // x: side of the blade, y: how far up, z: blade number
  const p = [], idx = []; let n = 0;
  for (let b = 0; b < blades; b++) { for (let i = 0; i <= segs; i++) { const t = i / segs; if (i < segs) { p.push(-1, t, b, 1, t, b); } else p.push(0, 1, b); } for (let i = 0; i < segs - 1; i++) { const a = n + i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } const a = n + (segs - 1) * 2; idx.push(a, a + 1, a + 2); n += segs * 2 + 1; }
  return { p, idx };
}
const VS = /* glsl */`
uniform sampler2D tW0,tW1,uShadeTex; uniform vec4 uGr; uniform vec3 uEye2; uniform vec4 uWind,uPlayer,uLand; uniform float uTime2; uniform vec4 uBlades; uniform vec4 uTracks[24]; uniform vec4 uCuts[24]; uniform int uCutN;
attribute vec4 aSpot; varying float vT; varying vec3 vC; varying float vGl;
float h12v(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnv(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12v(i),h12v(i+vec2(1,0)),f.x),mix(h12v(i+vec2(0,1)),h12v(i+vec2(1,1)),f.x),f.y); }
`;
const PLACE = /* glsl */`
vec2 cell=modelMatrix[3].xz; vec2 xz=cell+aSpot.xy*uBlades.w; float id=h12v(xz*7.13); float id2=h12v(xz*3.71+9.);
vec2 lu=(xz-vec2(${X0}.,${Z0}.))/${SIZE}.; vec4 w0=textureLod(tW0,lu,0.),w1=textureLod(tW1,lu,0.); float n0=vnv(xz*.35),n1=vnv(xz*.07+5.),n2=vnv(xz*1.7);
float r=id*(w0.x+w0.y+w0.z+w0.w+w1.x+w1.y+w1.z+w1.w+1e-4); float hgt=0.,den=0.,lean=.35,wid=.0026; vec3 cA=vec3(.10,.16,.035),cB=vec3(.36,.29,.15); float dry=.3;
float lushy=smoothstep(.35,.7,n1*.6+n0*.4);
if(r<w0.x){ hgt=.045+.035*id2+.02*n0; den=1.; dry=.16+.30*smoothstep(.6,.85,n0); cA=vec3(.085,.135,.030); cB=vec3(.30,.25,.12); wid=.0024; lean=.55; }
else if((r-=w0.x)<w0.y){ hgt=mix(.05,.20,n0*n0)+.07*id2*n1; den=.55+.45*n0; dry=mix(.86,.42,lushy); cA=vec3(.115,.140,.042); cB=vec3(.42,.325,.170); lean=.7; if(id2>.985){ hgt*=2.6; dry=1.; } }
else if((r-=w0.y)<w0.z){ hgt=mix(.32,.95,n0*.6+n1*.4)*(.7+.6*id2); den=.45+.55*n1; dry=.90; cB=mix(vec3(.40,.29,.135),vec3(.34,.20,.085),step(.62,n1*.5+id2*.5)); cA=vec3(.12,.12,.045); wid=.0032; lean=.42; }
else if((r-=w0.z)<w0.w){ hgt=.10+.16*id2; den=.10*smoothstep(.45,.8,n2); dry=.7; }
else if((r-=w0.w)<w1.x){ hgt=.05+.07*id2; den=.05; dry=.8; }
else if((r-=w1.x)<w1.y){ hgt=.06+.1*id2; den=.035; dry=.6; }
else if((r-=w1.y)<w1.z){ hgt=.05+.06*id2; den=.03; dry=.6; }
float bid=position.z; float b1=h12v(vec2(bid*3.7+id*57.,id2*31.)),b2=h12v(vec2(bid*1.3+id2*91.,id*17.)),b3=h12v(vec2(bid*8.1+id*7.,3.));
vec3 base=vec3(xz.x,0.,xz.y); float az=b1*6.2831853; vec2 d2=vec2(cos(az),sin(az)); float spread=uBlades.x*(.3+.7*b2); base.xz+=d2.yx*vec2(1.,-1.)*spread*(b3-.5)*2.; base.y=landY(base.xz);
float dist=distance(uEye2,base); float fadeOut=1.-smoothstep(uGr.y*.80,uGr.y,dist+id*uGr.y*.08); float fadeIn=uGr.x>0.?smoothstep(uGr.x*.86,uGr.x*1.0,dist-id*uGr.x*.08):1.;
float keep=step(h12v(xz*1.91+3.),den*uGr.z)*fadeIn; hgt*=(.62+.55*b2)*mix(.35,1.,fadeOut)*keep*step(.02,fadeOut);
for(int i=0;i<uCutN;i++){ vec4 a=uCuts[i*2],b=uCuts[i*2+1]; vec2 q=base.xz-a.xy; q=vec2(a.z*q.x-a.w*q.y,a.w*q.x+a.z*q.y); if(abs(q.x)<b.x+.1&&abs(q.y)<b.y+.1) hgt=0.; }
for(int i=0;i<24;i++){ vec4 k=uTracks[i]; if(k.w>0.){ vec2 q=base.xz-k.xy; hgt*=mix(1.,smoothstep(.12,.34,length(q)),k.w); } }
float t=position.y; float wd=(wid+dist*uGr.w)*(hgt>.3?1.15:1.); float bend=lean*(.4+b3*1.1); float th=bend*t; vec3 dir=vec3(d2.x*sin(th),cos(th),d2.y*sin(th));
vec2 wn=uWind.xy; float gust=vnv(xz*.055-wn*uWind.w*.22)*.7+vnv(xz*.21-wn*uWind.w*.5)*.3; float sw=(gust*1.25-.15)*uWind.z*hgt*1.5+sin(uTime2*(2.6+b1*2.)+id*40.)*.018*hgt*(1.+3.*uWind.z);
vec3 p=base+dir*hgt*t; p.xz+=wn*sw*t*t; p.y-=abs(sw)*t*t*.35;
vec2 pd=base.xz-uPlayer.xz; float pl=length(pd); float ps=(1.-smoothstep(uPlayer.w*.35,uPlayer.w,pl))*step(abs(base.y-uPlayer.y),1.2); p.xz+=pd/max(pl,.05)*ps*hgt*t*.8; p.y-=ps*hgt*t*.62;
vec2 side=vec2(-d2.y,d2.x); p.xz+=side*position.x*wd*(1.-t*.55);
vT=t; float mixd=clamp(dry+(b2-.5)*.5+(id2-.5)*.3,0.,1.); vC=mix(cA,cB,mixd)*(.75+.5*b3); vC=mix(vC,vC*vec3(1.22,1.06,.86),t*.5*step(.3,hgt)); vC*=mix(.34,1.08,smoothstep(0.,.75,t+dist*.012))*(1.-.45*textureLod(uShadeTex,lu,0.).r*step(hgt,.3)*.6); vGl=.55+.3*(1.-mixd);
vec3 transformed=p-vec3(cell.x,modelMatrix[3].y,cell.y);
vec3 bn=normalize(vec3(d2.x*cos(th),sin(th)*.6+.55,d2.y*cos(th))); vec3 objectNormal=normalize(mix(bn,vec3(0.,1.,0.),.55+.25*smoothstep(5.,30.,dist)));
`;
export class Grass {
  constructor(land, terrain, q) {
    this.q = q; this.group = new THREE.Group(); const far = q.grassFar, k = q.grass; this.tracks = Array.from({ length: 24 }, () => new THREE.Vector4(0, 0, 0, 0)); this.trackI = 0;
    // near, middle, far: fewer and wider blades as they get small on the screen
    this.rings = [
      { tile: 4, r0: 0, r1: Math.min(17, far * .3), blades: 5, segs: 3, per: 26 * k, w: .00016, spread: .09, dy: .8 },
      { tile: 8, r0: Math.min(17, far * .3), r1: Math.min(46, far * .62), blades: 5, segs: 2, per: 6.5 * k, w: .00026, spread: .17, dy: 1 },
      { tile: 16, r0: Math.min(46, far * .62), r1: far, blades: 6, segs: 1, per: 1.7 * k, w: .00034, spread: .32, dy: 1.2 },
    ].map((R, i) => {
      const { p, idx } = clump(R.blades, R.segs, i), g = new THREE.InstancedBufferGeometry(), n = Math.round(R.per * R.tile * R.tile), a = new Float32Array(n * 4);
      let s = 11 + i; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, m = Math.ceil(Math.sqrt(n)); for (let j = 0; j < n; j++) { a[j * 4] = ((j % m) + rnd()) / m; a[j * 4 + 1] = (((j / m) | 0) + rnd()) / Math.ceil(n / m); a[j * 4 + 2] = rnd(); a[j * 4 + 3] = rnd(); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length).fill(1), 3)); g.setIndex(idx); g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(R.tile / 2, 0, R.tile / 2), R.tile * .75 + 2.5);
      const u = { uGr: { value: new THREE.Vector4(R.r0, R.r1, 1, R.w) }, uBlades: { value: new THREE.Vector4(R.spread, 0, 0, R.tile) }, uEye2: terrain.u.uEye, uTracks: { value: this.tracks }, tW0: terrain.u.tW0, tW1: terrain.u.tW1, uH: terrain.u.uH, uTime2: { value: 0 } };
      const mat = new THREE.MeshStandardMaterial({ roughness: .72, side: THREE.DoubleSide }); mat.defines.NO_VOL = ''; mat.defines.OUTDOOR = ''; mat.defines.NO_SHADE = '';
      patch(mat, 'grass', sh => {
        Object.assign(sh.uniforms, u); u.uTime2 = sh.uniforms.uTime2 = sh.uniforms.uTime;
        swapIn(sh, 'vertexShader', [['#include <common>', '#include <common>\n' + VERT.replace('uniform vec3 uEye; uniform float uR0;', '') + VS], ['#include <beginnormal_vertex>', PLACE], ['#include <begin_vertex>', '']]);
        swapIn(sh, 'fragmentShader', [['#include <fog_pars_fragment>', '#include <fog_pars_fragment>\nvarying float vT; varying vec3 vC; varying float vGl;'], ['#include <map_fragment>', 'diffuseColor.rgb=vC;'], ['float faceDirection', 'float faceDirection'].length ? ['#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'] : null]);
        sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('/*AFTER_SUN*/', GLOW('vGl*smoothstep(0.,.6,vT)', 'vC'))).replace('#include <lights_fragment_end>', 'irradiance*=mix(.42,1.,smoothstep(0.,.8,vT)); radiance*=.35;\n#include <lights_fragment_end>');
      });
      R.mat = mat; R.geo = g; R.pool = []; return R;
    });
    this.fr = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.s = new THREE.Sphere(); this.land = land; this.count = 0;
  }
  flatten(x, z, k = 1) { this.tracks[this.trackI = (this.trackI + 1) % 24].set(x, z, 0, k); }
  update(cam) {
    this.fr.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const e = cam.position; this.count = 0;
    const land = this.land, high = e.y - land.y(e.x, e.z) > 60;
    for (const R of this.rings) {
      let n = 0; const T = R.tile, a = Math.floor((e.x - R.r1) / T), b = Math.floor((e.x + R.r1) / T), c = Math.floor((e.z - R.r1) / T), d = Math.floor((e.z + R.r1) / T);
      if (!high) for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
        const x = i * T, z = j * T, dx = Math.max(x - e.x, 0, e.x - x - T), dz = Math.max(z - e.z, 0, e.z - z - T), near = Math.hypot(dx, dz); if (near > R.r1) continue;
        const fx = Math.max(Math.abs(x - e.x), Math.abs(x + T - e.x)), fz = Math.max(Math.abs(z - e.z), Math.abs(z + T - e.z)); if (Math.hypot(fx, fz) < R.r0 * .8) continue;
        const y = land.y(x + T / 2, z + T / 2); this.s.center.set(x + T / 2, y, z + T / 2); this.s.radius = T * .75 + 2.5; if (!this.fr.intersectsSphere(this.s)) continue;
        if (this.bare(x, z, T)) continue;
        let m = R.pool[n]; if (!m) { m = new THREE.Mesh(R.geo, R.mat); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; R.pool.push(m); this.group.add(m); }
        m.visible = true; m.matrix.makeTranslation(x, y, z); m.matrixWorld.copy(m.matrix); n++;
      }
      for (let i = n; i < R.pool.length; i++) R.pool[i].visible = false; this.count += n;
    }
  }
  bare(x, z, T) {        // nothing grows on roads, lots and crop rows
    const k = this.land.w, S = SIZE, q = T / 3; for (let a = 0; a <= 3; a++) for (let b = 0; b <= 3; b++) { const i = Math.min(S - 1, Math.max(0, (x + a * q - X0) | 0)), j = Math.min(S - 1, Math.max(0, (z + b * q - Z0) | 0)), o = (j * S + i) * 4; if (k[0][o] + k[0][o + 1] + k[0][o + 2] + k[0][o + 3] > 20) return false; } return true;
  }
}
