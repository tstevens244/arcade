// Things at the edge of sight: a glow in a window, wasps, a pale face, a figure that is not there when you get close, falling stars.
import * as THREE from '../../vendor/three.js';
import { G, LAMP_VECS, LAMPS } from '../engine/globals.js';
import { GLSL_GLOBALS, GLSL_AIR } from '../engine/chunks.js';
import { LATE, GLSL_LATE } from '../engine/late.js';

export const GLOW = 0, FACE = 1, FIGURE = 2, WASP = 3, STAR = 4, EYES = 5, KITE = 6, LINE = 7;
const N = 160;
export class Shades {
  constructor(g) {
    this.g = g; this.list = []; const geo = this.geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    for (const n of ['iP', 'iK', 'iC', 'iV']) { const a = this[n] = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); } geo.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { ...LATE }, vertexShader: /* glsl */`
attribute vec4 iP, iK, iC, iV; varying vec2 vQ; varying vec3 vRel; varying float vZ; flat varying vec4 vK, vC; varying vec3 vLit; ${GLSL_GLOBALS}
uniform int uLampN; uniform vec4 uLamps[ ${LAMPS * LAMP_VECS} ];
vec3 lampSum(vec3 p){ vec3 c=vec3(0.); for(int i=0;i<uLampN;i++){ int k=i*${LAMP_VECS}; vec4 a=uLamps[k]; vec3 L=a.xyz-p; float d2=dot(L,L); if(d2<a.w*a.w){ vec4 s=uLamps[k+2]; float e=d2/(a.w*a.w); e=clamp(1.-e*e,0.,1.); float t=e*e/(d2+.25); if(s.w>-1.5) t*=coneAt(dot(-normalize(L),s.xyz),s.w); c+=uLamps[k+1].rgb*t; } } return c; }
void main(){ vec3 c=iP.xyz, X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec2 q=position.xy; vQ=q; float s=iP.w; vec3 w;
 if(iK.x>3.5&&iK.x<4.5||iK.x>2.5&&iK.x<3.5){ vec3 d=normalize(iV.xyz+vec3(1e-5,0.,0.)); vec3 e=normalize(cross(d,cameraPosition-c)); w=c+e*q.x*s*iK.w+d*q.y*s; }
 else if(iK.x>6.5){ vec3 d=normalize(iV.xyz+vec3(1e-5,0.,0.)), r=c-cameraPosition; vec3 e=normalize(cross(d,r)+vec3(0.,1e-5,0.)); w=c+d*q.y*s+e*q.x*max(iK.w,length(r)*.00062); }
 else if(iK.x>.5&&iK.x<2.5||iK.x>5.5){ vec3 d=cameraPosition-c; d.y=0.; d=normalize(d+vec3(1e-4,0.,0.)); vec3 e=vec3(d.z,0.,-d.x); float r=iV.x; w=c+e*(q.x*cos(r)*iK.w-q.y*sin(r))*s+vec3(0.,(q.y*cos(r)+q.x*sin(r)*iK.w)*s,0.); }
 else w=c+(X*q.x*iK.w+Y*q.y)*s;
 vK=iK; vC=iC; vRel=w-cameraPosition; vLit=uAmbAvg*.30+lampSum(c)*.28; vec4 mv=viewMatrix*vec4(w,1.); vZ=-mv.z; gl_Position=projectionMatrix*mv; if(iK.x>3.5&&iK.x<4.5) gl_Position.z=gl_Position.w*.99999; }`, fragmentShader: /* glsl */`
varying vec2 vQ; varying vec3 vRel; varying float vZ; flat varying vec4 vK, vC; varying vec3 vLit; ${GLSL_GLOBALS} ${GLSL_AIR} ${GLSL_LATE}
float el(vec2 p,vec2 c,vec2 r,float s){ return smoothstep(1.+s,1.-s,length((p-c)/r)); }
void main(){ float sz=sceneZ(gl_FragCoord.xy*uResL.xy), k=vK.x, a=vK.y, r=length(vQ); vec3 c=vec3(0.), tr, ad; if(a<.002) discard;
 if(k<.5){ if(vZ>sz+vC.w) discard; a*=pow(max(0.,1.-r),2.6)+.9*smoothstep(.10,.02,r); airBetween(vRel,tr,ad); gl_FragColor=vec4(vC.rgb*a*tr,0.); return; }
 if(k>3.5&&k<4.5){ if(sz<uNFL.y*.9) discard; a*=pow(smoothstep(1.,.0,abs(vQ.x)),2.)*smoothstep(-1.,.85,vQ.y)*smoothstep(1.,.93,vQ.y); gl_FragColor=vec4(vC.rgb*a,0.); return; }
 if(vZ>sz+.03) discard; float e=0.;
 if(k<1.5){ vec2 p=vQ*vec2(1.,1.06); float n=vnoise(p*5.+vK.z*9.); float hair=el(p,vec2(0.,.10),vec2(.60,.84),.14)*step(-1.,p.y), gown=smoothstep(.10,-.25,p.y+.62+abs(p.x)*.55)*smoothstep(1.,.8,abs(p.x)); float f=el(p,vec2(0.,.06),vec2(.35,.60),.22); float eye=el(p,vec2(-.15,.14),vec2(.105,.075),.60)+el(p,vec2(.15,.14),vec2(.105,.075),.60), mouth=el(p,vec2(.0,-.27),vec2(.10,.034),.6), brow=el(p,vec2(0.,.33),vec2(.34,.16),.8)*.12, cheek=el(p,vec2(-.22,-.12),vec2(.11,.2),.9)+el(p,vec2(.22,-.12),vec2(.11,.2),.9);
  c=vec3(.66,.63,.57)*(1.-.94*clamp(eye,0.,1.))*(1.-.80*mouth)*(1.-.30*cheek+brow)*(.86+.2*n)*(.72+.28*smoothstep(.5,-.5,p.x)); c=mix(vec3(.018,.016,.014),c,f); c=mix(c,vec3(.10,.10,.105),gown*(1.-f)); e=max(max(hair*.96,f),gown*.9)*smoothstep(1.,.72,abs(vQ.x))*smoothstep(-1.,-.45,vQ.y); c*=vLit*.64; a*=e; }
 else if(k<2.5){ vec2 p=vec2(vQ.x*.42,vQ.y); float sway=sin(vK.z*40.+uTime*.7)*.012; p.x-=sway*(p.y+1.); float w=.04; e=el(p,vec2(0.,.80),vec2(.082,.115),.10); e=max(e,smoothstep(w,0.,abs(p.x)-mix(.20,.155,smoothstep(.62,-.10,p.y)))*step(p.y,.655)*smoothstep(-.17,-.13,p.y)*(1.-smoothstep(.55,.665,p.y+abs(p.x)*.55))); e=max(e,smoothstep(.02,0.,abs(abs(p.x)-.075)-.062)*step(p.y,-.10)*step(-1.,p.y)); e=max(e,smoothstep(.02,0.,abs(p.x)-.13)*smoothstep(.02,0.,abs(p.y-.905)-.016)+smoothstep(.02,0.,abs(p.x)-.075)*smoothstep(.02,0.,abs(p.y-.95)-.05)); a*=e; c=vec3(.012)*vLit; }
 else if(k<3.5){ float far=smoothstep(9.,3.,vZ); float b=el(vQ,vec2(0.,-.05),vec2(.42,.80),.35), ab=el(vQ,vec2(0.,-.42),vec2(.40,.52),.3), wg=el(vQ,vec2(0.,.12),vec2(1.,.40),.9)*.34; float st=step(.5,fract(vQ.y*4.5+.2)); c=mix(vec3(.055,.030,.012),vec3(.62,.34,.05),ab*st*.8)*vLit*2.2; c=mix(vec3(.55,.5,.42)*vLit,c,b); a*=max(b,wg)*far; }
 else if(k<5.5){ vec2 p=vec2(abs(vQ.x),vQ.y); e=pow(max(0.,1.-length((p-vec2(.62,0.))/vec2(.30,.42))),1.4)*smoothstep(2.,6.,vZ); airBetween(vRel,tr,ad); gl_FragColor=vec4(vC.rgb*e*a*tr*smoothstep(.04,.0,fract(uTime*.19+vK.z)-.965)*1.,0.); return; }
 else if(k>6.5){ e=1.-vQ.x*vQ.x; c=vC.rgb*(vLit*1.5+uSunCol*.16); a*=e; }
 else { vec2 p=vQ; float d=abs(p.x)/.62+abs(p.y+.0)/1.; e=smoothstep(1.02,.97,d)*step(-1.,p.y); c=mix(vec3(.55,.06,.04),vec3(.75,.55,.10),step(0.,p.x*p.y)); c*=1.-.75*smoothstep(.03,.01,min(abs(p.x),abs(p.y))); c*=vLit*1.6+uSunCol*.10; a*=e; }
 a=clamp(a,0.,1.); if(a<.004) discard; airBetween(vRel,tr,ad); gl_FragColor=vec4((c*tr+ad)*a,a); }` });
    for (const k in G) m.uniforms[k] = G[k]; const M = this.mesh = new THREE.Mesh(geo, m); M.frustumCulled = false; M.renderOrder = 6; g.stage.late.add(M);
  }
  // k: which kind; p: where; s: half its height; w: width as a part of that; a: strength; c: colour; v: which way (streaks) or how far it leans; soft: how far behind a wall a glow may still show
  add(k, p, o = {}) { const q = { k, p, s: o.s ?? .3, w: o.w ?? 1, a: o.a ?? 1, c: o.c || [1, 1, 1], v: o.v || [0, 0, 0], seed: Math.random(), soft: o.soft ?? .1 }; this.list.push(q); return q; }
  drop(q) { const i = this.list.indexOf(q); if (i >= 0) this.list.splice(i, 1); }
  frame() {
    const c = this.g.stage.cam.position, L = this.list, A = this.iP.array, B = this.iK.array, C = this.iC.array, D = this.iV.array; let n = 0; for (const q of L) q.o = q.a > .002 ? q.p.distanceToSquared(c) : -1; L.sort((a, b) => b.o - a.o);
    for (const q of L) { if (q.o < 0 || n >= N) break; const i = n * 4; A[i] = q.p.x; A[i + 1] = q.p.y; A[i + 2] = q.p.z; A[i + 3] = q.s; B[i] = q.k; B[i + 1] = q.a; B[i + 2] = q.seed; B[i + 3] = q.w; C[i] = q.c[0]; C[i + 1] = q.c[1]; C[i + 2] = q.c[2]; C[i + 3] = q.soft; D[i] = q.v[0]; D[i + 1] = q.v[1]; D[i + 2] = q.v[2]; n++; }
    this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) for (const a of [this.iP, this.iK, this.iC, this.iV]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
}
