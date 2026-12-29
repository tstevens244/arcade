// Fire you can sit beside: a few upright sheets of burning gas for each fire, turned to the camera and torn by moving noise.
import * as THREE from '../../vendor/three.js';
import { G } from '../engine/globals.js';
import { GLSL_GLOBALS, GLSL_AIR } from '../engine/chunks.js';
import { LATE, GLSL_LATE } from '../engine/late.js';

const N = 40, SHEETS = 4;
export class Flames {
  constructor(g) {
    this.g = g; this.list = []; const geo = this.geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.iP = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.iF = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); for (const a of [this.iP, this.iF]) a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iP', this.iP); geo.setAttribute('iF', this.iF); geo.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { ...LATE }, vertexShader: /* glsl */`
attribute vec4 iP, iF; varying vec2 vQ; varying vec3 vRel; varying float vZ; flat varying vec4 vF; ${GLSL_GLOBALS}
void main(){ vec3 c=iP.xyz, d=cameraPosition-c; d.y=0.; d=normalize(d+vec3(1e-4,0.,0.)); vec3 X=vec3(d.z,0.,-d.x); float a=iF.z*6.283, lean=uWind.z*.35; vQ=vec2(position.x,position.y); vec3 w=c+X*(position.x*iF.y+cos(a)*iF.y*.22)+d*(sin(a)*iF.y*.30)+vec3(0.,position.y*iP.w,0.)+vec3(uWind.x,0.,uWind.y)*lean*position.y*position.y*iP.w*iF.w; vF=vec4(iF.x,iP.w/max(iF.y,.01),iF.z,iP.w); vRel=w-cameraPosition; vec4 mv=viewMatrix*vec4(w,1.); vZ=-mv.z; gl_Position=projectionMatrix*mv; }`, fragmentShader: /* glsl */`
varying vec2 vQ; varying vec3 vRel; varying float vZ; flat varying vec4 vF; ${GLSL_GLOBALS} ${GLSL_AIR} ${GLSL_LATE}
void main(){ float sz=sceneZ(gl_FragCoord.xy*uResL.xy); float soft=clamp((sz-vZ)*5.+.15,0.,1.); if(soft<=0.) discard;
 float y=vQ.y, s=vF.z*41.+7., k=vF.x, t=uTime*(1.15/sqrt(max(vF.w,.2)))*1.35; vec2 p=vec2(vQ.x,y*vF.y*.62);
 float a=vnoise(vec2(p.x*1.5+s,p.y*1.6-t*1.5)), b=vnoise(vec2(p.x*3.4-s,p.y*2.9-t*2.4)), c=vnoise(vec2(p.x*7.5+s*2.,p.y*5.2-t*4.0));
 float x=vQ.x+(a-.5)*1.05*y+(b-.5)*.62*y+(c-.5)*.20*(y+.15);
 float w=mix(.60,.05,pow(y,.72))*(.72+.5*vnoise(vec2(s,t*1.1))); float e=1.-abs(x)/max(w,.02);
 float f=e*.95+(b*.75+c*.55-.62)*(.55+1.3*y)-y*y*.55+(k-1.)*.9; f*=smoothstep(0.,.05,y)*smoothstep(1.,.72,y)*smoothstep(1.,.7,abs(vQ.x));
 float m=smoothstep(.02,.42,f); if(m<.004) discard; float h=clamp(f*1.05,0.,1.);
 vec3 col=mix(vec3(1.,.10,.008),vec3(1.,.33,.035),smoothstep(.0,.45,h)); col=mix(col,vec3(1.,.62,.17),smoothstep(.40,.95,h)); col*=mix(.55,2.9,h*h)*(1.-.35*y);
 col+=vec3(.05,.10,.35)*smoothstep(.10,.0,y)*.25; m*=soft; vec3 tr,ad; airBetween(vRel,tr,ad); gl_FragColor=vec4(col*tr*m*vF.x,m*.10); }` });
    for (const k in G) m.uniforms[k] = G[k]; const M = this.mesh = new THREE.Mesh(geo, m); M.frustumCulled = false; M.renderOrder = 7; g.stage.late.add(M);
  }
  // p: the foot of the fire; h, w: height and half width in metres; k: how hard it burns, 0 to 1
  add(p, h, w, k = 0, wind = 1) { const f = { p, h, w, k, wind, seed: Math.random() }; this.list.push(f); return f; }
  drop(f) { const i = this.list.indexOf(f); if (i >= 0) this.list.splice(i, 1); }
  frame() {
    const c = this.g.stage.cam.position, L = this.list.filter(f => f.k > .02 && f.p.distanceToSquared(c) < 48400).sort((a, b) => b.p.distanceToSquared(c) - a.p.distanceToSquared(c)).slice(-N / SHEETS), A = this.iP.array, B = this.iF.array; let n = 0;
    for (const f of L) for (let i = 0; i < SHEETS; i++) { const s = (f.seed + i * .37) % 1, q = i === 0 ? 1 : .62 + .12 * i; A.set([f.p.x, f.p.y, f.p.z, f.h * q * (.55 + .45 * f.k)], n * 4); B.set([f.k, f.w * (i === 0 ? 1 : .8), s, f.wind], n * 4); n++; }
    this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) for (const a of [this.iP, this.iF]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
}
