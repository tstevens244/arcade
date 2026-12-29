// Weeds and brush at knee height, and single fallen leaves near the feet. Placed by the graphics card, like the grass.
import * as THREE from '../../vendor/three.js';
import { patch, swapIn } from '../engine/chunks.js';
import { VERT } from './terrain.js';
import { GLOW } from './grass.js';
import { LIFT } from './trees.js';
import { X0, Z0, SIZE } from './land.js';

const COMMON = /* glsl */`
uniform sampler2D tW0,tW1,uShadeTex; uniform vec3 uEye2; uniform vec4 uWind,uPlayer; uniform float uTime2; uniform vec4 uB;
uniform vec4 uCuts[ 24 ]; uniform int uCutN;
bool cutV(vec2 p){ for(int i=0;i<uCutN;i++){ vec4 a=uCuts[i*2],b=uCuts[i*2+1]; vec2 q=p-a.xy; q=vec2(a.z*q.x-a.w*q.y,a.w*q.x+a.z*q.y); if(abs(q.x)<b.x+.15&&abs(q.y)<b.y+.15) return true; } return false; }
attribute vec4 aSpot; varying vec4 vK; varying vec2 vTuv; varying float vSh;
float h12v(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnv(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12v(i),h12v(i+vec2(1,0)),f.x),mix(h12v(i+vec2(0,1)),h12v(i+vec2(1,1)),f.x),f.y); }
`;
const SPOT = /* glsl */`
vec2 cell=modelMatrix[3].xz; vec2 xz=cell+aSpot.xy*uB.w; float id=h12v(xz*5.31),id2=h12v(xz*2.17+7.); vec2 lu=(xz-vec2(${X0}.,${Z0}.))/${SIZE}.; vec4 w0=textureLod(tW0,lu,0.),w1=textureLod(tW1,lu,0.); float sh=textureLod(uShadeTex,lu,0.).r; vSh=sh;
float dist=distance(uEye2.xz,xz); float fade=1.-smoothstep(uB.y*.72,uB.y,dist+id*uB.y*.1);
`;
const WEED = SPOT + /* glsl */`
float open_=w0.z*(.35+.65*smoothstep(.35,.7,vnv(xz*.09)))+w0.y*.045*smoothstep(.6,.8,vnv(xz*.16)); float wood_=w0.w*(.30+.55*smoothstep(.5,.75,vnv(xz*.07+3.)));
bool br=id2<wood_/(wood_+open_+1e-4); float keep=step(h12v(xz*3.7+1.),(open_+wood_)*uB.z); float hgt=(br?mix(.55,1.55,id*id):mix(.45,1.15,id))*keep*mix(.2,1.,fade)*step(.02,fade); if(cutV(xz)) hgt=0.;
float az=id*37.7+position.z*1.5708; vec2 d=vec2(cos(az),sin(az)); vec3 base=vec3(xz.x,landY(xz)-.05,xz.y); float t=position.y; vec3 p=base+vec3(d.x,0.,d.y)*position.x*hgt*(br?.62:.58)+vec3(0.,t*hgt,0.);
float gust=vnv(xz*.055-uWind.xy*uWind.w*.22); p.xz+=uWind.xy*(gust*.5+sin(uTime2*2.4+id*40.)*.06)*uWind.z*t*t*hgt*.8; vec2 pd=xz-uPlayer.xz; float pl=length(pd); float ps=(1.-smoothstep(uPlayer.w*.5,uPlayer.w*1.5,pl))*step(abs(base.y-uPlayer.y),1.2); p.xz+=pd/max(pl,.05)*ps*t*hgt*.6; p.y-=ps*t*hgt*.4;
vec2 pic=vec2(position.x*.49+.5,.995-t*.99); if(fract(id*91.)>.5) pic.x=1.-pic.x; float pk=floor(fract(id*57.3+id2*9.1)*4.); if(!br&&id2>.62) pk=2.+floor(fract(id*33.)*2.); vTuv=(vec2(mod(pk,2.),floor(pk*.5))+pic)*.5; vK=vec4(br?8.:9.,id2,t,fade); if(hgt<=0.) p=vec3(0.,-9999.,0.);
vec3 transformed=p-vec3(cell.x,modelMatrix[3].y,cell.y); vec3 objectNormal=normalize(vec3(d.y*.5,.9,-d.x*.5));
`;
const LEAF = SPOT + /* glsl */`
float den=clamp(w0.w*1.3+sh*1.1*(w0.x+w0.y+w0.z+w1.x*.6+w1.z*.6),0.,1.)*(.35+.65*vnv(xz*1.3)); float keep=step(h12v(xz*3.7+1.),den*uB.z); float sz=mix(.028,.062,id2)*keep*step(.02,fade); if(cutV(xz)) sz=0.;
float az=id*6.283; vec2 a=vec2(cos(az),sin(az)),b=vec2(-a.y,a.x); float lift=h12v(xz*9.1)*.018; vec2 q=xz+(a*position.x+b*(position.y-.5)*2.)*sz; float y=landY(q)+.006+lift*(abs(position.y-.5)*2.)+position.x*position.x*sz*(id-.3)*.6+id2*.008;
vTuv=vec2(position.x,position.y); vK=vec4(id,id2,h12v(xz*1.7),fade); vec3 p=sz>0.?vec3(q.x,y,q.y):vec3(0.,-9999.,0.); vec3 transformed=p-vec3(cell.x,modelMatrix[3].y,cell.y); vec3 objectNormal=normalize(vec3(a.x*(id-.5)*.7,1.,a.y*(id2-.5)*.7));
`;
export class Brush {
  constructor(land, terrain, art, q) {
    this.land = land; this.group = new THREE.Group(); const k = q.grass;
    const mk = (tile, far, per, verts, idx, body, name, frag, glow, extra) => {
      const g = new THREE.InstancedBufferGeometry(), n = Math.round(per * tile * tile), a = new Float32Array(n * 4); let s = 19; const R = () => (s = (s * 48271) % 2147483647) / 2147483647, m = Math.ceil(Math.sqrt(n)); for (let j = 0; j < n; j++) { a[j * 4] = ((j % m) + R()) / m; a[j * 4 + 1] = (((j / m) | 0) + R()) / Math.ceil(n / m); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(verts.length).fill(1), 3)); g.setIndex(idx); g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
      const u = { uB: { value: new THREE.Vector4(0, far, 1, tile) }, uEye2: terrain.u.uEye, tW0: terrain.u.tW0, tW1: terrain.u.tW1, uH: terrain.u.uH, uTime2: { value: 0 }, ...extra }, mat = new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide }); mat.defines.NO_VOL = ''; mat.defines.OUTDOOR = '';
      patch(mat, name, sh => { Object.assign(sh.uniforms, u); sh.uniforms.uTime2 = sh.uniforms.uTime; swapIn(sh, 'vertexShader', [['#include <common>', '#include <common>\n' + VERT.replace('uniform vec3 uEye; uniform float uR0;', '') + COMMON], ['#include <beginnormal_vertex>', body], ['#include <begin_vertex>', '']]);
        swapIn(sh, 'fragmentShader', [['#include <fog_pars_fragment>', '#include <fog_pars_fragment>\nvarying vec4 vK; varying vec2 vTuv; varying float vSh;' + frag[0]], ['#include <map_fragment>', frag[1]], ['#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;']]); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('/*AFTER_SUN*/', glow)).replace('#include <lights_fragment_end>', 'radiance*=.3;' + frag[2] + '\n#include <lights_fragment_end>'); });
      return { tile, far, g, mat, pool: [] };
    };
    const cv = [], ci = []; for (let b = 0; b < 2; b++) { const n = cv.length / 3; cv.push(-1, 0, b, 1, 0, b, 1, 1, b, -1, 1, b); ci.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    const lv = []; for (let i = 0; i < 3; i++) lv.push(-1, i / 2, 0, 1, i / 2, 0);
    this.sets = [
      mk(8, q.name === 'low' ? 30 : 52, .62 * Math.min(1.2, .5 + k * .5), cv, ci, WEED, 'weeds', ['uniform highp sampler2DArray tTa;' + LIFT(art.size), 'vec4 tx=texture(tTa,vec3(vTuv,vK.x)); tx.a*=liftA(vK.x,vTuv); if(tx.a<.40) discard; if(vK.w<.99&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>vK.w) discard; diffuseColor.rgb=tx.rgb*(.75+.6*vK.y)*mix(vec3(1.),vec3(1.08,.98,.82),vK.y)*mix(.45,1.05,smoothstep(0.,.5,vK.z));', 'irradiance*=mix(.45,1.,smoothstep(0.,.6,vK.z));'], GLOW('.5*smoothstep(0.,.4,vK.z)', 'diffuseColor.rgb'), { tTa: { value: art.alb }, uLift: { value: art.lift } }),
      mk(4, q.name === 'low' ? 7 : 13, 30 * Math.min(1.3, .5 + k * .5), lv, [0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4], LEAF, 'leaves', ['', 'float y=vTuv.y; float w=.80*sin(3.14159*pow(y,.82))*(.74+.26*cos(y*mix(19.,25.,vK.y)+.4)); if(vK.z>.55) w=.62*pow(sin(3.14159*pow(y,.9)),.8); if(abs(vTuv.x)>w&&!(abs(vTuv.x)<.05&&y<.2)) discard; if(vK.w<.99&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>vK.w) discard; vec3 c0=mix(vec3(.24,.135,.060),vec3(.33,.20,.095),vK.x); c0=mix(c0,vec3(.40,.17,.035),step(.72,vK.y)*step(.4,vK.z)); c0=mix(c0,vec3(.46,.30,.06),step(.86,vK.x)); c0=mix(c0,vec3(.13,.08,.045),step(vK.z,.28)); float vein=smoothstep(.07,.0,abs(vTuv.x))*.35+smoothstep(.12,.0,abs(fract(y*5.-abs(vTuv.x)*.9)-.5))*.12; diffuseColor.rgb=c0*(1.+vein*.8)*(.8+.4*vK.y);', ''], '', {}),
    ];
    for (const s of this.sets) s.g.boundingSphere = new THREE.Sphere(); this.fr = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.s = new THREE.Sphere(); this.count = 0;
  }
  update(cam) {
    this.fr.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const e = cam.position, land = this.land; this.count = 0; const high = e.y - land.y(e.x, e.z) > 40;
    for (const [si, R] of this.sets.entries()) {
      let n = 0; const T = R.tile, a = Math.floor((e.x - R.far) / T), b = Math.floor((e.x + R.far) / T), c = Math.floor((e.z - R.far) / T), d = Math.floor((e.z + R.far) / T);
      if (!high) for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
        const x = i * T, z = j * T, dx = Math.max(x - e.x, 0, e.x - x - T), dz = Math.max(z - e.z, 0, e.z - z - T); if (dx * dx + dz * dz > R.far * R.far) continue; const y = land.y(x + T / 2, z + T / 2); this.s.center.set(x + T / 2, y, z + T / 2); this.s.radius = T * .75 + 2; if (!this.fr.intersectsSphere(this.s)) continue; if (this.none(x, z, T, si)) continue;
        let m = R.pool[n]; if (!m) { m = new THREE.Mesh(R.g, R.mat); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; R.pool.push(m); this.group.add(m); } m.visible = true; m.matrix.makeTranslation(x, y, z); m.matrixWorld.copy(m.matrix); n++;
      }
      for (let i = n; i < R.pool.length; i++) R.pool[i].visible = false; this.count += n;
    }
  }
  none(x, z, T, si) { const k = this.land.w, S = SIZE, q = T / 3; for (let a = 0; a <= 3; a++) for (let b = 0; b <= 3; b++) { const X = x + a * q, Z = z + b * q, i = Math.min(S - 1, Math.max(0, (X - X0) | 0)), j = Math.min(S - 1, Math.max(0, (Z - Z0) | 0)), o = (j * S + i) * 4; if (si === 0 ? k[0][o + 2] + k[0][o + 3] > 20 || k[0][o + 1] > 120 : k[0][o + 3] > 20 || this.land.woods(X, Z) > .08) return false; } return true; }
}
