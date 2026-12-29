// The sky: real scattering of sun and moon light in air, drifting clouds, stars, and the light all of that gives the land.
import * as THREE from '../../vendor/three.js';
import { G } from './globals.js';
import { Pass, target } from './pass.js';
import { Stars } from './stars.js';

const RG = 6360e3, RT = 6460e3;                  // ground and top of the air, metres
const RAY = [5.802e-6, 13.558e-6, 33.1e-6], OZO = [0.65e-6, 1.881e-6, 0.085e-6];
export const SUN_E = 20;                          // sun strength above the air, in the game's light units

const ATM = /* glsl */`
precision highp float;
#define PI 3.14159265
const float Rg=6360e3,Rt=6460e3;
uniform float uMie;
vec3 rayS(float h){ return vec3(5.802,13.558,33.1)*1e-6*exp(-h/8000.); }
float mieS(float h){ return 3.996e-6*uMie*exp(-h/1200.); }
vec3 ext(float h){ return rayS(h)+vec3(4.44e-6*uMie*exp(-h/1200.))+vec3(.650,1.881,.085)*1e-6*max(0.,1.-abs(h-25000.)/15000.); }
float toTop(float r,float mu){ return max(0.,-r*mu+sqrt(max(0.,r*r*(mu*mu-1.)+Rt*Rt))); }
float toGround(float r,float mu){ float d=r*r*(mu*mu-1.)+Rg*Rg; return (d<0.||mu>0.)?-1.:-r*mu-sqrt(d); }
`;
const TRANS = ATM + /* glsl */`
varying vec2 vUv;
void main(){
  float H=sqrt(Rt*Rt-Rg*Rg),rho=H*vUv.y,r=sqrt(rho*rho+Rg*Rg);
  float dmin=Rt-r,dmax=rho+H,d=dmin+vUv.x*(dmax-dmin); float mu=d==0.?1.:clamp((H*H-rho*rho-d*d)/(2.*r*d),-1.,1.);
  vec3 o=vec3(0.); const int N=40; float ds=d/float(N);
  for(int i=0;i<N;i++){ float t=(float(i)+.5)*ds; float ri=sqrt(t*t+2.*r*mu*t+r*r); o+=ext(ri-Rg)*ds; }
  gl_FragColor=vec4(exp(-o),1.);
}`;
const TLUT = /* glsl */`
uniform sampler2D uTr;
vec3 trans(float r,float mu){
  float H=sqrt(Rt*Rt-Rg*Rg),rho=sqrt(max(0.,r*r-Rg*Rg)); float d=toTop(r,mu),dmin=Rt-r,dmax=rho+H;
  return texture2D(uTr,vec2((d-dmin)/(dmax-dmin),rho/H)).rgb;
}
vec3 sunAt(float r,float mu){ float hor=-sqrt(max(0.,1.-(Rg/r)*(Rg/r))); return trans(r,max(mu,hor+.0001))*smoothstep(hor-.0045,hor+.0045,mu); }
`;
const MULTI = ATM + TLUT + /* glsl */`
varying vec2 vUv;
void main(){
  float mu=vUv.x*2.-1.,r=Rg+clamp(vUv.y,.001,.999)*(Rt-Rg); vec3 sun=vec3(sqrt(max(0.,1.-mu*mu)),mu,0.);
  vec3 L=vec3(0.),F=vec3(0.); const int N=64;
  for(int k=0;k<N;k++){
    float ph=float(k)*2.39996323,y=1.-2.*(float(k)+.5)/float(N),q=sqrt(1.-y*y); vec3 d=vec3(cos(ph)*q,y,sin(ph)*q);
    float g=toGround(r,d.y),t1=g>0.?g:toTop(r,d.y),dt=t1/20.; vec3 T=vec3(1.);
    for(int i=0;i<20;i++){
      float t=(float(i)+.5)*dt; vec3 p=vec3(0.,r,0.)+d*t; float ri=length(p),h=ri-Rg; vec3 up=p/ri;
      vec3 sR=rayS(h); float sM=mieS(h); vec3 e=ext(h),S=(sR+sM); vec3 Ts=exp(-e*dt);
      vec3 a=S*sunAt(ri,dot(up,sun))/(4.*PI); L+=T*(a-a*Ts)/e; F+=T*(S-S*Ts)/e; T*=Ts;
    }
    if(g>0.){ vec3 p=vec3(0.,r,0.)+d*g; vec3 up=normalize(p); L+=T*sunAt(Rg,dot(up,sun))*max(dot(up,sun),0.)*.12/PI; }
  }
  L/=float(N); F/=float(N); gl_FragColor=vec4(L*1./(1.-F),1.);
}`;
const VIEW = ATM + TLUT + /* glsl */`
uniform sampler2D uMs; uniform vec3 uSun,uMoon,uGrey; uniform float uSunE,uMoonE,uOver; varying vec2 vUv;
vec3 ms(float r,float mu){ return texture2D(uMs,vec2(mu*.5+.5,clamp((r-Rg)/(Rt-Rg),0.,1.))).rgb; }
float pR(float c){ return 3./(16.*PI)*(1.+c*c); }
float pM(float c){ const float g=.78; float k=3./(8.*PI)*(1.-g*g)/(2.+g*g); return k*(1.+c*c)/pow(1.+g*g-2.*g*c,1.5); }
void main(){
  float az=(vUv.x-.5)*2.*PI,v=vUv.y*2.-1.,l=sign(v)*v*v*PI*.5; vec3 d=vec3(sin(az)*cos(l),sin(l),cos(az)*cos(l));
  float r=Rg+300.; float g=toGround(r,d.y),t1=g>0.?g:toTop(r,d.y); vec3 T=vec3(1.),L=vec3(0.);
  float cs=dot(d,uSun),cm=dot(d,uMoon); float t=0.; const int N=36;
  for(int i=0;i<N;i++){
    float a=float(i+1)/float(N); float tn=t1*a*a,dt=tn-t,tm=t+dt*.5; t=tn;
    vec3 p=vec3(0.,r,0.)+d*tm; float ri=length(p),h=ri-Rg; vec3 up=p/ri;
    vec3 sR=rayS(h); float sM=mieS(h); vec3 e=ext(h),Ts=exp(-e*dt);
    float m1=dot(up,uSun),m2=dot(up,uMoon);
    vec3 S=(sunAt(ri,m1)*(sR*pR(cs)+sM*pM(cs))+ms(ri,m1)*(sR+sM))*uSunE+(sunAt(ri,m2)*(sR*pR(cm)+sM*pM(cm))+ms(ri,m2)*(sR+sM))*uMoonE;
    L+=T*(S-S*Ts)/e; T*=Ts;
  }
  if(g>0.){ // the far ground, so the horizon never shows a dark band
    vec3 p=vec3(0.,r,0.)+d*g; vec3 up=normalize(p); L+=T*(sunAt(Rg,dot(up,uSun))*max(dot(up,uSun),0.)*uSunE+sunAt(Rg,dot(up,uMoon))*max(dot(up,uMoon),0.)*uMoonE+ms(Rg,dot(up,uSun))*uSunE*PI)*vec3(.16,.15,.10)/PI;
  }
  L+=vec3(.00026,.00034,.00052)*(.6+.4*exp(-abs(l)*4.));
  L=mix(L,uGrey*(.75+.35*clamp(d.y,0.,1.)),uOver);
  gl_FragColor=vec4(L,1.);
}`;

export const NOISE = /* glsl */`
uniform highp sampler3D uN3;
`;
const NOISE3 = /* glsl */`
precision highp float; varying vec2 vUv; uniform float uZ;
vec3 h3(vec3 p,float n){ p=mod(p,n); p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453); }
float worley(vec3 p,float n){ p*=n; vec3 i=floor(p),f=fract(p); float d=1.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 g=vec3(x,y,z); vec3 o=h3(i+g,n)+g-f; d=min(d,dot(o,o)); } return 1.-sqrt(d); }
float grad(vec3 p,float n){ p*=n; vec3 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
  #define Q(a) dot(h3(i+a,n)*2.-1.,f-a)
  return mix(mix(mix(Q(vec3(0,0,0)),Q(vec3(1,0,0)),u.x),mix(Q(vec3(0,1,0)),Q(vec3(1,1,0)),u.x),u.y),mix(mix(Q(vec3(0,0,1)),Q(vec3(1,0,1)),u.x),mix(Q(vec3(0,1,1)),Q(vec3(1,1,1)),u.x),u.y),u.z); }
void main(){ vec3 p=vec3(vUv,uZ);
  float a=0.,k=.5,n=4.; for(int i=0;i<4;i++){ a+=k*grad(p,n); n*=2.; k*=.5; } a=clamp(a*.9+.5,0.,1.);
  float w=worley(p,4.)*.6+worley(p,8.)*.28+worley(p,16.)*.12;
  float w2=worley(p,8.)*.62+worley(p,16.)*.26+worley(p,32.)*.12;
  float pw=clamp((a-(w-1.))/(1.-(w-1.)),0.,1.);
  gl_FragColor=vec4(clamp(mix(pw,a,.25),0.,1.),w,w2,a);
}`;
const CLOUD_FN = /* glsl */`
uniform highp sampler3D uN3; uniform vec4 uCl; // cover, thickness, base, storm
uniform vec2 uDrift;
float cloudDen(vec3 p,bool fine){
  vec2 q=p.xz+uDrift; float h=(p.y-uCl.z)/uCl.y; if(h<0.||h>1.) return 0.;
  float big=texture(uN3,vec3(q/23000.,.37)).a*.55+texture(uN3,vec3(q/9000.,.71)).x*.45;
  float cov=smoothstep(1.-uCl.x*.92-.06,1.-uCl.x*.92+.26,big+uCl.w*.25);
  if(cov<=.001) return 0.;
  float prof=smoothstep(0.,.10,h)*smoothstep(1.,.28+.4*cov,h);
  float b=texture(uN3,vec3(q.x,p.y*1.6,q.y)/3400.).x;
  float d=clamp((b*prof-(1.-cov)*.82)/max(1.-(1.-cov)*.82,.05),0.,1.);
  if(fine&&d>0.){ vec4 n=texture(uN3,vec3(q.x,p.y,q.y)/620.); float e=mix(n.y,1.-n.y,clamp(h*4.,0.,1.))*.36; d=clamp((d-e*(1.-d))/max(1.-e,.05),0.,1.); }
  return d*(.6+.9*h);
}`;
const CLOUDS = /* glsl */`
precision highp float; precision highp sampler3D; varying vec2 vUv;
uniform vec3 uSunDir,uSunC,uAmbTop,uAmbLow; uniform float uJit,uTall; uniform sampler2D uSky;
${CLOUD_FN}
float hg(float c,float g){ float g2=g*g; return .0795775*(1.-g2)/pow(1.+g2-2.*g*c,1.5); }
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  float az=(vUv.x-.5)*6.2831853,l=vUv.y*vUv.y*1.5707963; vec3 d=vec3(sin(az)*cos(l),sin(l),cos(az)*cos(l));
  // a curved layer, so it meets the horizon
  float R=6360e3,y=d.y; float t0=-R*y+sqrt(R*R*y*y+2.*R*uCl.z+uCl.z*uCl.z),t1=-R*y+sqrt(R*R*y*y+2.*R*(uCl.z+uCl.y)+(uCl.z+uCl.y)*(uCl.z+uCl.y));
  t1=min(t1,t0+9000.); float fade=smoothstep(60000.,22000.,t0);
  vec3 L=vec3(0.); float T=1.,dist=0.,wsum=0.;
  if(fade>0.){
    const int N=44; float dt=(t1-t0)/float(N); float t=t0+dt*hash(gl_FragCoord.xy+uJit);
    float c=dot(d,uSunDir); float ph=mix(hg(c,.72),hg(c,-.22),.42);
    for(int i=0;i<N;i++){
      vec3 p=d*t; p.y=length(vec3(p.x,p.y+R,p.z))-R;
      float den=cloudDen(p,true);
      if(den>.002){
        float od=0.,st=uCl.y*.07; vec3 q=p; for(int j=0;j<5;j++){ q+=uSunDir*st; od+=cloudDen(q,j<2)*st; st*=1.75; }
        float s=.030; float a=od*s; float lt=exp(-a)*.62+exp(-a*.22)*.30+exp(-a*.06)*.08; float pw=1.-exp(-den*dt*s*2.2-.15);
        float h=(p.y-uCl.z)/uCl.y; vec3 amb=mix(uAmbLow,uAmbTop,.25+.75*h)*(.55+.45*h);
        vec3 S=uSunC*lt*(ph*3.6+.10)*mix(pw,1.,.45)+amb*.24;
        float e=exp(-den*s*dt); L+=T*S*(1.-e); wsum+=T*(1.-e); dist+=T*(1.-e)*t; T*=e; if(T<.01) break;
      }
      t+=dt;
    }
  }
  // thin high cloud
  float th=(9000.)/max(y,.03); if(y>.01){ vec2 q=(d.xz*th+uDrift*1.7)/38000.; float n=texture(uN3,vec3(q*vec2(1.,3.1),.2)).a*.6+texture(uN3,vec3(q*vec2(3.7,9.),.6)).a*.4;
    float ci=smoothstep(.52,.86,n)*uTall*smoothstep(.01,.14,y); float c=dot(d,uSunDir); L+=T*ci*(uSunC*(hg(c,.7)*1.4+.055)+uAmbTop*.12); T*=1.-ci*.55; }
  float dm=wsum>0.?dist/wsum:0.; float air=exp(-dm/42000.);
  vec3 sk=texture2D(uSky,vec2(vUv.x,.5+.5*vUv.y)).rgb; L=mix(sk*(1.-T),L,air*fade); T=mix(1.,T,fade);
  gl_FragColor=vec4(L,T);
}`;
const SHADE = /* glsl */`
precision highp float; precision highp sampler3D; varying vec2 vUv; uniform vec3 uSunDir; uniform vec4 uArea; ${CLOUD_FN}
void main(){ vec2 xz=(vUv-.5)/uArea.xy; float od=0.; const int N=8; vec3 s=uSunDir/max(uSunDir.y,.12);
  for(int i=0;i<N;i++){ float h=(float(i)+.5)/float(N); float y=uCl.z+h*uCl.y; od+=cloudDen(vec3(xz.x,y,xz.y)+vec3(s.x,0.,s.z)*(y-400.),false)*uCl.y/float(N); }
  float t=exp(-od*.012); gl_FragColor=vec4(vec3(mix(.05,1.,t)),1.); }`;

const DOME_VS = 'varying vec3 vD; void main(){ vD=(modelMatrix*vec4(position,0.)).xyz; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(vD,1.); gl_Position=p.xyww; }';
const DOME = /* glsl */`
precision highp float; varying vec3 vD;
uniform sampler2D uSky,uC0,uC1,uMoonTex,uTr; uniform float uCM,uSunE,uMoonE,uStars,uOver,uLow,uEnv,uGlow,uFill; uniform vec3 uSun,uMoon,uGround,uMoonU,uMoonV; uniform mat3 uStarM; uniform float uFlash; uniform vec4 uBolt;
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 sky(vec3 d){ float l=asin(clamp(d.y,-1.,1.)); return texture2D(uSky,vec2(atan(d.x,d.z)*.15915494+.5,.5+.5*sign(l)*sqrt(abs(l)*.63661977))).rgb; }
vec4 cl(vec3 d){ float l=asin(clamp(d.y,0.,1.)); vec2 u=vec2(atan(d.x,d.z)*.15915494+.5,sqrt(l*.63661977)); return mix(texture2D(uC0,u),texture2D(uC1,u),uCM); }
void main(){
  vec3 d=normalize(vD); vec3 c=sky(d)+uStars*uGlow*vec3(.40,.60,1.)*(.55+.9*exp(-max(d.y,0.)*4.5));
  if(uEnv>.5){ c+=uFill*vec3(.62,.80,1.2)*(d.y<0.?.35:1.); if(d.y<0.){ c=mix(c,uGround+uFill*vec3(.10,.11,.12),smoothstep(0.,-.06,d.y)); gl_FragColor=vec4(c,1.); return; } }
  float H=6360e3; vec3 T=texture2D(uTr,vec2(clamp((d.y<0.?1.:0.)+(1.-clamp(d.y*8.,0.,1.))*.55,0.,1.),.02)).rgb;
  float cs=dot(d,uSun);
  if(uEnv<.5){
    float r=.00482; float a=acos(clamp(cs,-1.,1.)); float disc=smoothstep(r*1.06,r*.96,a);
    vec3 tint=normalize(sky(normalize(uSun+vec3(0.,.02,0.)))+1e-5);
    float hor=smoothstep(-.004,.004,d.y);
    c+=uLow*disc*hor*(.35+.65*sqrt(max(0.,1.-(a*a)/(r*r))))*mix(vec3(1.),tint*1.7,smoothstep(.35,0.,uSun.y))*900.;
    c+=mix(vec3(1.),tint*1.7,.8)*uLow*(.020*exp(-a*28.)+.10*exp(-a*150.))*hor*(1.-uOver);
    if(uStars>.001&&d.y>-.02){
      vec3 s=uStarM*d; float ext=exp(-.22/max(d.y+.03,.03));
      // band of the Milky Way
      float gb=dot(s,vec3(-.8676,-.1981,.4560)),mw=exp(-gb*gb*26.);
      if(mw>.02){ float n=vn(s*5.)*.5+vn(s*11.)*.3+vn(s*27.)*.2,rift=smoothstep(.10,.0,abs(gb+.03*sin(s.x*7.+s.y*5.)))*smoothstep(.42,.62,vn(s*8.+3.)); c+=vec3(.80,.86,1.)*mw*(.25+1.25*n*n*1.6)*(1.-.62*rift)*.0017*uStars*ext; }
    }
    float am=acos(clamp(dot(d,uMoon),-1.,1.)); const float mr=.0105;
    if(am<mr*1.05&&d.y>-.01){ vec2 u=vec2(dot(d,uMoonU),dot(d,uMoonV))/mr; float rr=dot(u,u); if(rr<1.){ vec3 n=u.x*uMoonU+u.y*uMoonV-sqrt(1.-rr)*uMoon; float lit=max(dot(n,uSun),0.); vec3 m=texture2D(uMoonTex,u*.48+.5).rgb; c=mix(c,c*.6+m*(.02+lit)*vec3(1.,.94,.84)*uMoonE,smoothstep(1.,.93,rr)); } }
    c+=vec3(.8,.88,1.)*uMoonE*.0035*exp(-am*22.);
  }
  vec4 k=cl(d); float hz=smoothstep(0.,.02,d.y); c=mix(c,c*k.a+k.rgb*(1.+uFlash*4.),hz); c+=vec3(.55,.68,1.)*uBolt.w*(1.-k.a*.8)*(.10+.9*pow(max(dot(d,normalize(uBolt.xyz)),0.),5.));
  gl_FragColor=vec4(c,1.);
}`;

function trCPU(alt, mu, mie) {                      // light left after passing through the air, for the sun's colour
  const r = RG + alt, d = Math.max(0, -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + RT * RT))), o = [0, 0, 0], N = 40;
  const disc = r * r * (mu * mu - 1) + RG * RG; if (mu < 0 && disc > 0) return [0, 0, 0];
  for (let i = 0; i < N; i++) {
    const a = i / N, b = (i + 1) / N, t = d * (a * a + b * b) / 2, ds = d * (b * b - a * a), h = Math.sqrt(t * t + 2 * r * mu * t + r * r) - RG;
    const R = Math.exp(-h / 8000), M = 4.44e-6 * mie * Math.exp(-h / 1200), Z = Math.max(0, 1 - Math.abs(h - 25000) / 15000);
    for (let k = 0; k < 3; k++) o[k] += (RAY[k] * R + M + OZO[k] * Z) * ds;
  }
  return o.map(x => Math.exp(-x));
}

export class Sky {
  constructor(renderer, scene, q) {
    this.r = renderer; this.q = q;
    this.sun = new THREE.Vector3(.4, .5, .3).normalize(); this.moon = new THREE.Vector3(-.4, .5, -.3).normalize();
    this.cover = .35; this.storm = 0; this.over = 0; this.mie = 2.2; this.wind = [6, 2]; this.drift = new THREE.Vector2(0, 0);
    this.tr = target(256, 64); this.msT = target(32, 32); this.view = target(192, 128);
    this.view.texture.wrapS = THREE.RepeatWrapping;
    this.pTr = new Pass(TRANS, { uMie: { value: 2.2 } });
    this.pMs = new Pass(MULTI, { uMie: { value: 2.2 }, uTr: { value: this.tr.texture } });
    this.pView = new Pass(VIEW, { uMie: { value: 2.2 }, uTr: { value: this.tr.texture }, uMs: { value: this.msT.texture }, uSun: { value: this.sun }, uMoon: { value: this.moon }, uSunE: { value: SUN_E }, uMoonE: { value: 0 }, uGrey: { value: new THREE.Color() }, uOver: { value: 0 } });
    // cloud noise, made once
    const n = this.n3 = new THREE.WebGL3DRenderTarget(64, 64, 64, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    n.texture.wrapS = n.texture.wrapT = n.texture.wrapR = THREE.RepeatWrapping;
    const pn = new Pass(NOISE3, { uZ: { value: 0 } });
    for (let i = 0; i < 64; i++) { pn.u.uZ.value = (i + .5) / 64; pn.mat.uniformsNeedUpdate = true; this.sliceTo(pn, n, i); }
    const W = q.cloudW || 1536, H = W / 4;
    this.cl = [0, 1, 2].map(() => { const t = target(W, H); t.texture.wrapS = THREE.RepeatWrapping; return t; });
    const shared = { uN3: { value: n.texture }, uCl: { value: new THREE.Vector4(.35, 1500, 1500, 0) }, uDrift: { value: this.drift } };
    this.clU = shared;
    this.pCl = new Pass(CLOUDS, { ...shared, uSunDir: { value: this.sun }, uSunC: { value: new THREE.Color() }, uAmbTop: { value: new THREE.Color() }, uAmbLow: { value: new THREE.Color() }, uJit: { value: 0 }, uTall: { value: .4 }, uSky: { value: this.view.texture } });
    this.shT = target(256, 256, { type: THREE.UnsignedByteType }); this.shT.texture.wrapS = this.shT.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.pSh = new Pass(SHADE, { ...shared, uSunDir: G.uSunDir, uArea: { value: new THREE.Vector4(1 / 5200, 1 / 5200) } });
    G.uCloudTex.value = this.shT.texture; G.uCloudMap.value.set(1 / 5200, 1 / 5200, .5, .5); G.uSkyTex.value = this.view.texture;
    this.step = 0; this.steps = q.cloudSteps || 24; this.front = 0; this.ready = 0;
    const mk = env => new THREE.ShaderMaterial({ vertexShader: DOME_VS, fragmentShader: DOME, side: THREE.BackSide, depthWrite: false, depthTest: !env, fog: false, toneMapped: false, uniforms: { ...this.domeU, uEnv: { value: env ? 1 : 0 } } });
    this.domeU = { uBolt: { value: new THREE.Vector4(.4, .6, .3, 0) }, uSky: { value: this.view.texture }, uTr: { value: this.tr.texture }, uC0: { value: this.cl[0].texture }, uC1: { value: this.cl[1].texture }, uCM: { value: 0 }, uSunE: { value: SUN_E }, uMoonE: { value: 0 }, uStars: { value: 0 }, uOver: { value: 0 }, uLow: { value: 1 }, uSun: { value: this.sun }, uMoon: { value: this.moon }, uMoonU: { value: new THREE.Vector3() }, uMoonV: { value: new THREE.Vector3() }, uGround: { value: new THREE.Color() }, uMoonTex: { value: moonPicture() }, uStarM: { value: new THREE.Matrix3() }, uFlash: { value: 0 }, uGlow: { value: .0015 }, uFill: { value: 0 } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mk(false)); this.dome.frustumCulled = false; this.dome.renderOrder = 900; this.dome.material.depthFunc = THREE.LessEqualDepth;
    const D = this.domeU; this.stars = new Stars({ uC0: D.uC0, uC1: D.uC1, uCM: D.uCM }); scene.add(this.dome, this.stars.mesh);
    this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mk(true)));
    this.cube = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType, generateMipmaps: false }); this.cubeCam = new THREE.CubeCamera(.1, 10, this.cube);
    this.pm = new THREE.PMREMGenerator(renderer); this.env = null; this.envAt = -1; this.sunK = new THREE.Color(); this.lutAt = null;
  }
  sliceTo(pass, rt, layer) {
    const r = this.r, old = r.setRenderTarget; r.setRenderTarget = (t, l = layer) => old.call(r, t, l); pass.render(r, rt); r.setRenderTarget = old;
  }
  sunColor(dir, e) { const t = trCPU(260, dir.y, this.mie * .55); return [t[0] * e, t[1] * e, t[2] * e]; }
  luts() {
    const k = this.mie.toFixed(2); if (this.lutAt === k) return; this.lutAt = k;
    for (const p of [this.pTr, this.pMs, this.pView]) p.u.uMie.value = this.mie;
    this.pTr.render(this.r, this.tr); this.pMs.render(this.r, this.msT);
  }
  // how bright flat ground is under the whole sky; sums a coarse picture of the sky on the CPU so nothing is read back from the GPU
  update(dt, t) {
    const r = this.r, U = this.domeU; this.luts();
    this.drift.x += this.wind[0] * dt; this.drift.y += this.wind[1] * dt;
    const cl = this.clU.uCl.value; cl.set(this.cover, 1300 + 2200 * this.storm, 1250 - 350 * this.storm, this.storm);
    const V = this.pView.u; V.uMoonE.value = U.uMoonE.value * (1 - this.over) ** 2; V.uOver.value = this.over;
    this.pView.render(r, this.view);
    // clouds: a strip each frame, three pictures taking turns so nothing pops
    const strips = this.ready < 2 ? 1 : this.steps;
    const drawTo = this.cl[(this.front + 2) % 3], W = drawTo.width, H = drawTo.height, w = Math.ceil(W / strips), x = this.step * w;
    this.pCl.u.uJit.value = (this.step * 7.13 + t * 13.7) % 61;
    drawTo.scissorTest = true; drawTo.scissor.set(x, 0, Math.min(w, W - x), H); drawTo.viewport.set(0, 0, W, H);
    this.pCl.render(r, drawTo);
    this.step++; U.uCM.value = this.ready < 2 ? 1 : this.step / strips;
    if (this.step >= strips) { this.step = 0; this.front = (this.front + 1) % 3; U.uC0.value = this.cl[this.front].texture; U.uC1.value = this.cl[(this.front + 1) % 3].texture; U.uCM.value = 0; this.ready++; }
    if (this.step === 0 || this.ready < 3) this.pSh.render(r, this.shT);
    r.setRenderTarget(null);
  }
  updateEnv(scene, ground) {
    this.domeU.uGround.value.copy(ground); this.cubeCam.update(this.r, this.envScene);
    this.env = this.pm.fromCubemap(this.cube.texture, this.env); scene.environment = this.env.texture;
  }
}
function moonPicture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#d8d4cc'; g.fillRect(0, 0, 128, 128);
  let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const [x, y, r, a] of [[44, 40, 20, .32], [70, 34, 13, .3], [84, 50, 12, .28], [36, 66, 24, .30], [60, 74, 14, .2], [96, 40, 8, .3], [50, 56, 16, .22]]) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(84,84,92,${a + .15})`); q.addColorStop(.7, `rgba(84,84,92,${a})`); q.addColorStop(1, 'rgba(84,84,92,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }
  for (let i = 0; i < 160; i++) { const x = R() * 128, y = R() * 128, r = R() * R() * 6 + .6; g.fillStyle = `rgba(${R() > .5 ? '255,252,244' : '90,88,90'},${.10 + R() * .16})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
