// Everything that happens to the picture after the world is drawn: contact shade, sun shafts, glow, eye adjustment, film look, smooth edges.
import * as THREE from '../../vendor/three.js';
import { Pass, target } from './pass.js';
import { G } from './globals.js';
import { GLSL_AIR } from './chunks.js';
import { LATE } from './late.js';

const DEPTH = /* glsl */`
uniform highp sampler2D tDepth; uniform vec4 uProj; uniform vec2 uNF; // proj: 1/P00, 1/P11, jitter
float eyeZ(float d){ float n=uNF.x,f=uNF.y; return n*f/(f-d*(f-n)); }
vec3 viewAt(vec2 uv){ float z=eyeZ(texture2D(tDepth,uv).r); return vec3((uv*2.-1.)*uProj.xy*z,-z); }
`;
const AO = /* glsl */`
precision highp float; varying vec2 vUv; ${DEPTH} uniform vec2 uPx; uniform float uT;
vec3 viewSnap(vec2 uv){ return viewAt((floor(uv/uPx)+.5)*uPx); } // distances are only right in the middle of a pixel
#define viewAt viewSnap
void main(){
  vec2 U=vUv-.5*uPx; // the middle of one full-size pixel, not the corner between four
  float d0=texture2D(tDepth,U).r; if(d0>.99999){ gl_FragColor=vec4(1.,1e4,0.,1.); return; }
  vec3 p=viewAt(U); vec3 a=viewAt(U+vec2(uPx.x,0.))-p,b=p-viewAt(U-vec2(uPx.x,0.)),c=viewAt(U+vec2(0.,uPx.y))-p,e=p-viewAt(U-vec2(0.,uPx.y));
  vec3 dx=abs(a.z)<abs(b.z)?a:b,dy=abs(c.z)<abs(e.z)?c:e; vec3 n=normalize(cross(dx,dy)); vec3 v=normalize(-p);
  float R=1.35; float rad=clamp(R/(-p.z*uProj.y)*.5,uPx.y*2.,.16);
  float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float ig2=fract(ig*7.31+.37);
  float vis=0.; const int S=3; const int K=5;
  for(int s=0;s<S;s++){
    float ph=(float(s)+ig)*3.14159265/float(S); vec2 o=vec2(cos(ph),sin(ph)); vec2 os=o*vec2(uProj.y/uProj.x,1.)*rad;
    vec3 dir=vec3(o,0.); vec3 od=dir-dot(dir,v)*v; vec3 ax=normalize(cross(dir,v)); vec3 pn=n-ax*dot(n,ax); float pl=length(pn); float cn=clamp(dot(pn,v)/max(pl,1e-4),-1.,1.); float nn=sign(dot(od,pn))*acos(cn);
    float h1=-1.,h2=-1.;
    for(int k=0;k<K;k++){ float t=(float(k)+ig2+.15)/float(K); t*=t; 
      vec3 q=viewAt(U+os*t)-p; float l=length(q); float f=clamp(1.-l*l/(R*R),0.,1.); h1=max(h1,mix(-1.,dot(q/l,v),f));
      q=viewAt(U-os*t)-p; l=length(q); f=clamp(1.-l*l/(R*R),0.,1.); h2=max(h2,mix(-1.,dot(q/l,v),f)); }
    float a1=nn+min(acos(clamp(h1,-1.,1.))-nn,1.5707963),a2=nn+max(-acos(clamp(h2,-1.,1.))-nn,-1.5707963);
    vis+=pl*.25*((-cos(2.*a1-nn)+cn+2.*a1*sin(nn))+(-cos(2.*a2-nn)+cn+2.*a2*sin(nn)));
  }
  vis/=float(S); gl_FragColor=vec4(clamp(vis,0.,1.),-p.z,0.,1.);
}
#undef viewAt`;
const AOBLUR = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform vec2 uD;
void main(){ vec2 c=texture2D(tA,vUv).rg; float s=c.r,w=1.; for(int i=1;i<=3;i++){ for(int k=-1;k<=1;k+=2){ vec2 q=texture2D(tA,vUv+uD*float(i*k)).rg; float g=exp(-abs(q.g-c.g)/(c.g*.02+.03))*(1.-float(i)*.18); s+=q.r*g; w+=g; } } gl_FragColor=vec4(s/w,c.g,0.,1.); }`;
const SHAFT = /* glsl */`
precision highp float; precision highp sampler2DShadow; varying vec2 vUv; ${DEPTH}
uniform sampler2DShadow tSh; uniform mat4 uSM[3]; uniform vec4 uSD[3]; uniform mat4 uInv; uniform vec3 uCam,uSunDir,uSunCol; uniform vec4 uFogA,uFogB; uniform float uK,uT; uniform sampler2D uCloudTex; uniform vec4 uCloudMap;
void main(){
  float d0=texture2D(tDepth,vUv).r; vec3 p=viewAt(vUv); float L=length(p); vec3 dir=(uInv*vec4(p/L,0.)).xyz; float zk=-p.z/L; L=min(L,uSD[2].y*.96/max(zk,.01)); L=min(L,170.);
  const int N=18; float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+uT)); float sum=0.,T=1.; float prev=0.;
  for(int i=0;i<N;i++){ float u=(float(i)+ig)/float(N); float t=L*u*u; float dt=t-prev; prev=t; vec3 w=uCam+dir*t; float z=t*zk;
    int c=z<uSD[0].y?0:z<uSD[1].y?1:2; vec4 s=uSM[c]*vec4(w,1.); float lit=texture(tSh,vec3(s.xy,s.z-.0006));
    float den=uFogA.x*exp(-uFogA.y*(w.y-uFogA.z))+uFogB.x*exp(clamp(-uFogB.y*(w.y-uFogB.z),-30.,8.)); den=max(den,uK); sum+=lit*den*dt*T; T*=exp(-den*dt); }
  float c=dot(dir,uSunDir); float g=.70; float ph=.0795775*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);
  gl_FragColor=vec4(vec3(sum*(ph*2.1+.03)),-p.z);
}`;
const DOWN = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform vec2 uPx; uniform float uFirst;
vec3 s(float x,float y){ vec3 c=texture2D(tA,vUv+vec2(x,y)*uPx).rgb; if(uFirst>.5){ c=min(c,vec3(uFirst*400.)); c/=1.+max(c.r,max(c.g,c.b))/uFirst*.12; } return c; }
void main(){ vec3 a=s(-2.,2.),b=s(0.,2.),c=s(2.,2.),d=s(-2.,0.),e=s(0.,0.),f=s(2.,0.),g=s(-2.,-2.),h=s(0.,-2.),i=s(2.,-2.),j=s(-1.,1.),k=s(1.,1.),l=s(-1.,-1.),m=s(1.,-1.);
  vec3 o=e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125; if(any(isnan(o))||any(isinf(o))) o=vec3(0.); gl_FragColor=vec4(o,1.); }`;
const UP = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tA,tB; uniform vec2 uPx; uniform float uMix;
void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float w=(x==0?2.:1.)*(y==0?2.:1.)/16.; c+=texture2D(tA,vUv+vec2(x,y)*uPx).rgb*w; } gl_FragColor=vec4(mix(texture2D(tB,vUv).rgb,c,uMix),1.); }`;
const METER = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tA,tOld; uniform float uK,uLo,uHi,uBias;
void main(){ float s=0.,w=0.; for(int y=0;y<8;y++)for(int x=0;x<12;x++){ vec2 u=(vec2(x,y)+.5)/vec2(12.,8.); vec3 c=texture2D(tA,u).rgb; float l=dot(c,vec3(.2126,.7152,.0722)); float k=exp(-dot(u-vec2(.5,.42),u-vec2(.5,.42))*4.)*mix(1.5,.35,smoothstep(.42,.72,u.y)); /* the ground counts for more than the sky */ s+=log2(max(l,1e-5))*k; w+=k; }
  float ev=clamp(s/w,uLo,uHi); float o=texture2D(tOld,vec2(.5)).r; if(isnan(o)||uK>=1.) o=ev; float k=ev>o?uK:uK*.55; gl_FragColor=vec4(mix(o,ev,min(k,1.)),0.,0.,1.); }`;
const COPY = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tC,tAO; uniform highp sampler2D tDepth; uniform vec2 uNF,uHalf; uniform float uAO;
float eyeZ(float d){ float n=uNF.x,f=uNF.y; return n*f/(f-d*(f-n)); }
void main(){
  float d=texture2D(tDepth,vUv).r; vec3 c=texture2D(tC,vUv).rgb; if(any(isnan(c))) c=vec3(0.);
  if(uAO>0.&&d<.99999){ float z=eyeZ(d); vec2 g=vUv/uHalf-.5,f=fract(g); vec2 b=(floor(g)+.5)*uHalf; float s=0.,w=1e-5; // pick the half-size samples at about the same distance
    for(int i=0;i<4;i++){ vec2 o=vec2(i&1,i>>1); vec2 q=texture2D(tAO,b+o*uHalf).rg; float k=(o.x>.5?f.x:1.-f.x)*(o.y>.5?f.y:1.-f.y)*(1./(.02+abs(q.g-z)/z)); s+=q.r*k; w+=k; }
    c*=mix(1.,s/w,uAO*smoothstep(160.,50.,z)); }
  gl_FragColor=vec4(c,1.);
}`;
const FINAL = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tC,tSh,tB,tE; uniform highp sampler2D tDepth; uniform vec4 uProj; uniform vec2 uNF,uPx,uHalf;
uniform float uShaft,uBloom,uGrain,uT,uVig,uSat,uCon,uFade,uHurt,uBias,uKey,uWarm,uBlurry; uniform vec3 uTint,uSunCol,uFadeCol;
float eyeZ(float d){ float n=uNF.x,f=uNF.y; return n*f/(f-d*(f-n)); }
vec4 joint(sampler2D t,float z,int comp){ // pick the half-size samples at about the same distance
  vec2 g=vUv/uHalf-.5,f=fract(g); vec2 b=(floor(g)+.5)*uHalf; vec4 s=vec4(0.); float w=1e-5;
  for(int i=0;i<4;i++){ vec2 o=vec2(i&1,i>>1); vec4 q=texture2D(t,b+o*uHalf); float qz=comp==0?q.g:q.a; float k=(o.x>.5?f.x:1.-f.x)*(o.y>.5?f.y:1.-f.y)*(1./(.02+abs(qz-z)/z)); s+=q*k; w+=k; } return s/w; }
// a film curve close to AgX: bright colours fade to white instead of turning neon
vec3 agx(vec3 v){
  const mat3 I=mat3(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859);
  const mat3 O=mat3(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405);
  v=I*max(v,1e-10); v=clamp((log2(v)+12.47393)/(4.026069+12.47393),0.,1.);
  vec3 a=v*v,b=a*a; v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;
  float l=dot(v,vec3(.2126,.7152,.0722)); v=pow(max(v,0.),vec3(uCon)); l=pow(max(l,0.),uCon); v=l+uSat*(v-l);
  v=O*v; return pow(max(v,0.),vec3(2.2)); }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  float d=texture2D(tDepth,vUv).r,z=eyeZ(d); vec3 c=texture2D(tC,vUv).rgb; if(any(isnan(c))) c=vec3(0.);
  if(uShaft>0.) c+=joint(tSh,min(z,900.),1).rgb*uSunCol*uShaft;
  vec3 b=texture2D(tB,vUv).rgb; c=mix(c,b,uBloom+uBlurry);
  float ev=texture2D(tE,vec2(.5)).r; c*=uKey*exp2(-ev+uBias);
  c*=uTint; vec2 q=vUv-.5; c*=1.-uVig*smoothstep(.12,.72,dot(q,q)*1.35);
  c=agx(c*.92);
  c=mix(c,vec3(dot(c,vec3(.3,.6,.1)))*vec3(1.,.25,.18),uHurt*smoothstep(.05,.5,dot(q,q)));
  c=mix(c,uFadeCol,uFade);
  c=mix(12.92*c,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));
  float n=h12(gl_FragCoord.xy+fract(uT)*vec2(913.,517.))-.5; float lum=dot(c,vec3(.3,.6,.1)); c+=n*(uGrain*(1.-lum*.7)+.004);
  gl_FragColor=vec4(c,dot(c,vec3(.299,.587,.114)));
}`;
const FXAA = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tA; uniform vec2 uPx; uniform float uSharp,uOn;
float L(vec2 o){ return texture2D(tA,vUv+o*uPx).a; }
void main(){
  vec4 m=texture2D(tA,vUv); vec3 o=m.rgb;
  float n=L(vec2(0,1)),s=L(vec2(0,-1)),e=L(vec2(1,0)),w=L(vec2(-1,0)),lo=min(m.a,min(min(n,s),min(e,w))),hi=max(m.a,max(max(n,s),max(e,w))),r=hi-lo;
  if(uOn>.5&&r>max(.045,hi*.11)){
    float ne=L(vec2(1,1)),nw=L(vec2(-1,1)),se=L(vec2(1,-1)),sw=L(vec2(-1,-1));
    float eh=abs(nw+ne-2.*n)+2.*abs(w+e-2.*m.a)+abs(sw+se-2.*s),evv=abs(nw+sw-2.*w)+2.*abs(n+s-2.*m.a)+abs(ne+se-2.*e); bool hz=eh>=evv;
    float l1=hz?s:w,l2=hz?n:e,g1=abs(l1-m.a),g2=abs(l2-m.a); float st=hz?uPx.y:uPx.x; float g=max(g1,g2)*.25; float la; if(g1>=g2){ st=-st; la=.5*(l1+m.a);} else la=.5*(l2+m.a);
    vec2 u=vUv; if(hz) u.y+=st*.5; else u.x+=st*.5; vec2 of=hz?vec2(uPx.x,0.):vec2(0.,uPx.y); vec2 a=u-of,b=u+of; float ea=texture2D(tA,a).a-la,eb=texture2D(tA,b).a-la; bool ra=abs(ea)>=g,rb=abs(eb)>=g;
    for(int i=0;i<9;i++){ float k=i<2?1.:i<5?1.6:3.; if(!ra){ a-=of*k; ea=texture2D(tA,a).a-la; ra=abs(ea)>=g; } if(!rb){ b+=of*k; eb=texture2D(tA,b).a-la; rb=abs(eb)>=g; } if(ra&&rb) break; }
    float da=hz?vUv.x-a.x:vUv.y-a.y,db=hz?b.x-vUv.x:b.y-vUv.y; bool c1=da<db; float dd=min(da,db); bool ok=((c1?ea:eb)<0.)!=(m.a-la<0.); float po=ok?-dd/(da+db)+.5:0.;
    float av=(2.*(n+s+e+w)+ne+nw+se+sw)/12.; float sp=smoothstep(0.,1.,clamp(abs(av-m.a)/r,0.,1.)); po=max(po,sp*sp*.6); vec2 v=vUv; if(hz) v.y+=po*st; else v.x+=po*st; o=texture2D(tA,v).rgb;
  } else if(uSharp>0.){ vec3 bl=(texture2D(tA,vUv+vec2(0,uPx.y)).rgb+texture2D(tA,vUv-vec2(0,uPx.y)).rgb+texture2D(tA,vUv+vec2(uPx.x,0)).rgb+texture2D(tA,vUv-vec2(uPx.x,0)).rgb)*.25; o=clamp(o+(o-bl)*uSharp,0.,1.); }
  gl_FragColor=vec4(o,1.);
}`;

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q; this.w = this.h = 0;
    this.look = { ao: .85, shaft: 1, bloom: .055, grain: .022, vig: .35, sat: 1.12, con: 1.12, bias: 0, key: .18, tint: new THREE.Color(1, 1, 1), lo: -8, hi: 4, fade: 0, fadeCol: new THREE.Color(0, 0, 0), hurt: 0, blurry: 0, speed: 1.6, shaftDen: .0009 };
    const e = () => target(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.ev = [e(), e()]; this.evI = 0; this.first = true;
    const D = { tDepth: { value: null }, uProj: { value: new THREE.Vector4() }, uNF: { value: new THREE.Vector2() } }; this.D = D;
    this.pAO = new Pass(AO, { ...D, uPx: { value: new THREE.Vector2() }, uT: G.uTime }); this.pB1 = new Pass(AOBLUR, { tA: { value: null }, uD: { value: new THREE.Vector2() } });
    this.pS = new Pass(SHAFT, { ...D, tSh: { value: null }, uSM: { value: [] }, uSD: { value: [] }, uInv: { value: new THREE.Matrix4() }, uCam: G.uCam, uSunDir: G.uSunDir, uSunCol: G.uSunCol, uFogA: G.uFogA, uFogB: G.uFogB, uK: { value: 0 }, uT: { value: 0 }, uCloudTex: G.uCloudTex, uCloudMap: G.uCloudMap });
    this.pSB = new Pass(AOBLUR.replace('vec2 c=texture2D(tA,vUv).rg; float s=c.r,w=1.;', 'vec4 c=texture2D(tA,vUv); vec3 s=c.rgb; float w=1.;').replace('vec2 q=texture2D(tA,vUv+uD*float(i*k)).rg; float g=exp(-abs(q.g-c.g)/(c.g*.02+.03))', 'vec4 q=texture2D(tA,vUv+uD*float(i*k)); float g=exp(-abs(q.a-c.a)/(c.a*.05+.1))').replace('s+=q.r*g;', 's+=q.rgb*g;').replace('vec4(s/w,c.g,0.,1.)', 'vec4(s/w,c.a)'), { tA: { value: null }, uD: { value: new THREE.Vector2() } });
    this.pD = new Pass(DOWN, { tA: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } }); this.pU = new Pass(UP, { tA: { value: null }, tB: { value: null }, uPx: { value: new THREE.Vector2() }, uMix: { value: .5 } });
    this.pM = new Pass(METER, { tA: { value: null }, tOld: { value: null }, uK: { value: 1 }, uLo: { value: -8 }, uHi: { value: 4 }, uBias: { value: 0 } });
    const F = {}; for (const k of ['uShaft', 'uBloom', 'uGrain', 'uT', 'uVig', 'uSat', 'uCon', 'uFade', 'uHurt', 'uBias', 'uKey', 'uWarm', 'uBlurry']) F[k] = { value: 0 };
    for (const k of ['tC', 'tSh', 'tB', 'tE']) F[k] = { value: null };
    this.pF = new Pass(FINAL, { ...D, ...F, uPx: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2() }, uTint: { value: this.look.tint }, uSunCol: G.uSunCol, uFadeCol: { value: this.look.fadeCol } });
    this.pC = new Pass(COPY, { ...D, tC: { value: null }, tAO: { value: null }, uAO: { value: 0 }, uHalf: { value: new THREE.Vector2() } });
    this.pX = new Pass(FXAA, { tA: { value: null }, uPx: { value: new THREE.Vector2() }, uSharp: { value: .18 }, uOn: { value: 1 } });
    this.blackT = G.uShadeTex.value;
  }
  size(w, h) {
    w = Math.max(64, w | 0); h = Math.max(64, h | 0); if (w === this.w && h === this.h) return; this.w = w; this.h = h;
    for (const t of [this.main, this.ldr, this.ao, this.ao2, this.sh, this.sh2, this.late, ...(this.mips || []), ...(this.ups || [])]) t && t.dispose();
    const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.main = target(w, h, { depthBuffer: true, depthTexture: dt, samples: this.q.msaa }); this.ldr = target(w, h, { type: THREE.UnsignedByteType }); this.late = target(w, h);
    const hw = w >> 1, hh = h >> 1; if (this.q.ao) { this.ao = target(hw, hh); this.ao2 = target(hw, hh); } if (this.q.shafts) { this.sh = target(hw, hh); this.sh2 = target(hw, hh); }
    this.mips = []; this.ups = []; let a = hw, b = hh; for (let i = 0; i < 7 && a > 4 && b > 4; i++) { this.mips.push(target(a, b)); this.ups.push(target(a, b)); a >>= 1; b >>= 1; }
  }
  run(cam, dt, sun, out = null, lateScene = null) {
    const r = this.r, L = this.look, q = this.q, D = this.D, m = this.main; D.tDepth.value = m.depthTexture; const P = cam.projectionMatrix.elements; D.uProj.value.set(1 / P[0], 1 / P[5], 0, 0); D.uNF.value.set(cam.near, cam.far);
    const px = (t, k = 1) => [k / t.width, k / t.height];
    if (this.ao) { this.pAO.u.uPx.value.set(...px(m)); this.pAO.render(r, this.ao); this.pB1.u.tA.value = this.ao.texture; this.pB1.u.uD.value.set(1 / this.ao.width, 0); this.pB1.render(r, this.ao2); this.pB1.u.tA.value = this.ao2.texture; this.pB1.u.uD.value.set(0, 1 / this.ao.height); this.pB1.render(r, this.ao); }
    const c = this.pC.u; c.tC.value = m.texture; c.tAO.value = this.ao ? this.ao.texture : this.blackT; c.uAO.value = this.ao ? L.ao : 0; c.uHalf.value.set(2 / m.width, 2 / m.height); this.pC.render(r, this.late);
    if (lateScene) { LATE.tSceneL.value = m.texture; LATE.tDepthL.value = m.depthTexture; LATE.uResL.value.set(1 / m.width, 1 / m.height, 1 / P[0], 1 / P[5]); LATE.uNFL.value.set(cam.near, cam.far); r.setRenderTarget(this.late); r.render(lateScene, cam); }
    const shaftOn = this.sh && sun.shadow.map && L.shaft > 0;
    if (shaftOn) {
      const u = this.pS.u; u.tSh.value = sun.shadow.map.depthTexture; u.uSM.value = [0, 1, 2].map(i => sun.shadow.getMatrix(i)); u.uSD.value = sun.shadow._cascadeData; u.uInv.value.copy(cam.matrixWorld); u.uK.value = L.shaftDen; u.uT.value = (G.uTime.value * 7.3) % 1;
      this.pS.render(r, this.sh); this.pSB.u.tA.value = this.sh.texture; this.pSB.u.uD.value.set(1.6 / this.sh.width, 0); this.pSB.render(r, this.sh2); this.pSB.u.tA.value = this.sh2.texture; this.pSB.u.uD.value.set(0, 1.6 / this.sh.height); this.pSB.render(r, this.sh);
    }
    let src = this.late; for (let i = 0; i < this.mips.length; i++) { this.pD.u.tA.value = src.texture; this.pD.u.uPx.value.set(...px(src)); this.pD.u.uFirst.value = i === 0 ? 2 ** (this.evGuess ?? 0) * 8 + 1e-3 : 0; this.pD.render(r, this.mips[i]); src = this.mips[i]; }
    this.pM.u.tA.value = this.mips[Math.min(4, this.mips.length - 1)].texture; this.pM.u.tOld.value = this.ev[this.evI].texture; this.pM.u.uK.value = this.first ? 1 : 1 - Math.exp(-dt * L.speed); this.pM.u.uLo.value = L.lo; this.pM.u.uHi.value = L.hi; this.evI ^= 1; this.pM.render(r, this.ev[this.evI]); this.first = false;
    let up = this.mips[this.mips.length - 1]; for (let i = this.mips.length - 2; i >= 0; i--) { this.pU.u.tA.value = up.texture; this.pU.u.tB.value = this.mips[i].texture; this.pU.u.uPx.value.set(...px(up)); this.pU.u.uMix.value = .62; this.pU.render(r, this.ups[i]); up = this.ups[i]; }
    const f = this.pF.u; f.tC.value = this.late.texture; f.tSh.value = this.sh ? this.sh.texture : this.blackT; f.tB.value = up.texture; f.tE.value = this.ev[this.evI].texture;
    f.uShaft.value = shaftOn ? L.shaft : 0; f.uBloom.value = L.bloom; f.uGrain.value = L.grain; f.uT.value = G.uTime.value; f.uVig.value = L.vig; f.uSat.value = L.sat; f.uCon.value = L.con; f.uFade.value = L.fade; f.uHurt.value = L.hurt; f.uBias.value = L.bias; f.uKey.value = L.key; f.uBlurry.value = L.blurry; f.uPx.value.set(...px(m)); f.uHalf.value.set(2 / m.width, 2 / m.height);
    this.pF.render(r, this.ldr); this.pX.u.tA.value = this.ldr.texture; this.pX.u.uPx.value.set(...px(this.ldr)); this.pX.render(r, out);
  }
}
