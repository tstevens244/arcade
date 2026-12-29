// Ponds and the creek: mirrors what is on the screen, shows the bottom near the bank, and ripples in wind and rain.
import * as THREE from '../../vendor/three.js';
import { G, useGlobals } from '../engine/globals.js';
import { GLSL_GLOBALS, GLSL_AIR } from '../engine/chunks.js';
import { LATE, GLSL_LATE } from '../engine/late.js';
import { inside } from './land.js';

function ripples(S = 256) {          // a repeating patch of small waves, kept as slopes
  const o = new Uint8Array(S * S * 4), a = new Float32Array(S * S), b = new Float32Array(S * S); let s = 5; const R = () => (s = (s * 48271) % 2147483647) / 2147483647, K = 2 * Math.PI / S;
  for (let w = 0; w < 46; w++) { const f = 2 + Math.floor(R() * R() * 26), th = (R() - .5) * 2.6, kx = Math.round(Math.cos(th) * f), ky = Math.round(Math.sin(th) * f), m = Math.hypot(kx, ky) || 1, A = 1 / Math.pow(m, .85), p = R() * 6.28; if (!kx && !ky) continue; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const c = Math.cos((kx * x + ky * y) * K + p), v = A * c * (1 + .35 * c); a[y * S + x] += v * kx / m; b[y * S + x] += v * ky / m; } }
  let k = 0; for (let i = 0; i < S * S; i++) k = Math.max(k, Math.abs(a[i]), Math.abs(b[i])); for (let i = 0; i < S * S; i++) { o[i * 4] = 128 + 127 * a[i] / k; o[i * 4 + 1] = 128 + 127 * b[i] / k; o[i * 4 + 2] = 0; o[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(o, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export const LOOKS = { front: [.060, .066, .034, 1.5], back: [.050, .060, .030, 1.6], cattle: [.088, .098, .034, 3.0], field: [.034, .036, .022, 2.0], big: [.056, .066, .040, 1.3], woods: [.034, .032, .018, 2.2], creek: [.075, .066, .042, 1.9] };
export class Water {
  constructor(land, stage, q) {
    const pos = [], deep = [], flow = [], idx = [], add = (pts, tris, look, fl) => { const n = pos.length / 3; for (let i = 0; i < pts.length; i++) { pos.push(...pts[i]); deep.push(...look); flow.push(...(fl ? fl[i] : [0, 0])); } for (const t of tris) idx.push(n + t[0], n + t[1], n + t[2]); };
    this.land = land; this.rings = Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, -100, 0)); this.ri = 0;
    for (const p of land.ponds) {
      const c = p.poly.map(([x, z]) => new THREE.Vector2(x, z)); if (THREE.ShapeUtils.isClockWise(c)) c.reverse(); const n = c.length, w = c.map((v, i) => { const a = c[(i + n - 1) % n], b = c[(i + 1) % n], dx = b.x - a.x, dz = b.y - a.y, l = Math.hypot(dx, dz) || 1; return new THREE.Vector2(v.x + dz / l * 1.6, v.y - dx / l * 1.6); });
      add(w.map(v => [v.x, p.level, v.y]), THREE.ShapeUtils.triangulateShape(w, []), LOOKS[p.name] || LOOKS.front);
    }
    const C = land.creek, pts = [], fl = [], tr = []; for (let i = 0; i < C.length; i++) { const a = C[Math.max(0, i - 2)], b = C[Math.min(C.length - 1, i + 2)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, W = 7, y = (C[Math.max(0, i - 1)].y + C[i].y + C[Math.min(C.length - 1, i + 1)].y) / 3 + .55; for (const s of [-1, 1]) { pts.push([C[i].x - dz / l * W * s, y, C[i].z + dx / l * W * s]); fl.push([dx / l * .5, dz / l * .5]); } if (i) { const k = i * 2; tr.push([k - 2, k - 1, k], [k - 1, k + 1, k]); } }
    add(pts, tr, LOOKS.creek, fl);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aDeep', new THREE.Float32BufferAttribute(deep, 4)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2)); g.setIndex(idx);
    const D = stage.sky.domeU, m = this.mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, depthTest: false, depthWrite: false, fog: false, defines: q.ssr ? { SSR: q.name === 'medium' ? 22 : 30 } : {}, uniforms: { ...LATE, tRip: { value: ripples() }, uC0: D.uC0, uC1: D.uC1, uCM: D.uCM, uSky: D.uSky, uRings: { value: this.rings }, uRain: { value: 0 } },
      vertexShader: 'attribute vec4 aDeep; attribute vec2 aFlow; varying vec3 vW,vV; varying vec4 vDeep; varying vec2 vFlow; void main(){ vW=position; vDeep=aDeep; vFlow=aFlow; vec4 v=viewMatrix*vec4(position,1.); vV=v.xyz; gl_Position=projectionMatrix*v; }',
      fragmentShader: /* glsl */`precision highp float; varying vec3 vW,vV; varying vec4 vDeep; varying vec2 vFlow; uniform sampler2D tRip,uC0,uC1,uSky; uniform float uCM,uRain; uniform vec4 uRings[16]; uniform mat4 projectionMatrix;
        ${GLSL_GLOBALS}${GLSL_AIR}${GLSL_LATE}
        vec3 skyAll(vec3 d){ d.y=max(d.y,.004); float l=asin(clamp(d.y,0.,1.)); float u=atan(d.x,d.z)*.15915494+.5; vec3 c=textureLod(uSky,vec2(u,.5+.5*sqrt(l*.63661977)),0.).rgb; vec2 q=vec2(u,sqrt(l*.63661977)); vec4 k=mix(textureLod(uC0,q,0.),textureLod(uC1,q,0.),uCM); return c*k.a+k.rgb; }
        vec2 rip(vec2 p){ return texture2D(tRip,p).rg*2.-1.; }
        vec2 toUv(vec3 p){ return vec2(p.x/uResL.z,p.y/uResL.w)/(-p.z)*.5+.5; }
        #ifdef SSR
        vec4 mirror(vec3 p,vec3 r,float jit){
          float t=.12+jit*.25,st=.35+(-p.z)*.012; vec3 q; float hit=0.; float pt=0.; vec2 uv;
          for(int i=0;i<SSR;i++){ pt=t; t+=st; st*=1.24; q=p+r*t; if(q.z>-.1) break; uv=toUv(q); if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))) break; float z=sceneZ(uv); float df=-q.z-z; if(df>0.&&df<st*1.3+.5){ hit=1.; break; } }
          if(hit<.5) return vec4(0.);
          float a=pt,b=t; for(int i=0;i<5;i++){ float m=(a+b)*.5; q=p+r*m; uv=toUv(q); if(-q.z>sceneZ(uv)) b=m; else a=m; }
          vec2 e=smoothstep(vec2(0.),vec2(.09),uv)*smoothstep(vec2(1.),vec2(.91),uv); vec3 c=textureLod(tSceneL,uv,0.).rgb; return vec4(min(c,vec3(60.)),e.x*e.y);
        }
        #endif
        void main(){
          vec2 suv=gl_FragCoord.xy*uResL.xy; float zf=-vV.z,zs=sceneZ(suv); if(zs<zf-.004) discard;
          vec3 rel=vW-cameraPosition; float D=length(rel); vec3 V=-rel/D; bool under=V.y<0.; vec2 p=vW.xz; vec2 wd=uWind.xy; float ws=uWind.z;
          float gust=vnoise(p*.035-wd*uTime*.10)*.7+vnoise(p*.013+4.)*.5; float amp=mix(.010,.105,ws*ws)*(.25+1.3*gust*gust)+.02*length(vFlow);
          vec2 fl=vFlow*uTime; mat2 R1=mat2(.8,-.6,.6,.8),R2=mat2(.5,.866,-.866,.5); vec2 al=vec2(wd.x,wd.y);
          vec2 g=rip((p-fl)*.31-al*uTime*.055)*1.; g+=R1*rip(R1*(p-fl*1.15)*.83+vec2(.3,.1)-al*uTime*.09)*.8; g+=R2*rip(R2*(p-fl*.9)*.12-uTime*.012)*.9; g*=amp;
          float near=1.-smoothstep(18.,60.,D);
          if(uRain>.01&&near>0.){ for(int k=0;k<2;k++){ vec2 c=p*(k==0?3.1:4.7)+float(k)*17.; vec2 id=floor(c); float ph=hash12(id+float(k)*31.); float tt=fract(uTime*(1.1+ph*.5)+ph); if(hash12(id*1.7+floor(uTime*(1.1+ph*.5)+ph))<uRain){ vec2 q=fract(c)-.5-(hash22(id)-.5)*.5; float r=length(q); float w=sin((r-tt*.45)*46.)*smoothstep(.11,0.,abs(r-tt*.45))*(1.-tt); g+=q/max(r,.02)*w*.32*near; } } }
          for(int i=0;i<16;i++){ vec4 k=uRings[i]; float a=uTime-k.z; if(a<6.&&a>0.){ vec2 q=p-k.xy; float r=length(q),f=a*.85; float w=sin((r-f)*11.)*smoothstep(.55+a*.12,0.,abs(r-f))*exp(-a*.55)*k.w/(1.+r*.5); g+=q/max(r,.05)*w; } }
          vec3 N=normalize(vec3(-g.x,1.,-g.y)); if(under) N=-N;
          float c0=max(dot(N,V),0.); float F=.02+.98*pow(1.-c0,5.); F=under?.05:F;
          // look down through it
          vec2 u2=suv+vec2(N.x,-N.z)*min(.05,.6/D)*clamp((zs-zf)*2.,0.,1.); float z2=sceneZ(u2); if(z2<zf){ u2=suv; z2=zs; } vec3 bot=textureLod(tSceneL,u2,0.).rgb; float len=(z2-zf)*D/zf; float dep=max(0.,V.y*len);
          float cs=texture2D(uCloudTex,(p+uSunDir.xz/max(uSunDir.y,.12)*400.)*uCloudMap.xy+uCloudMap.zw).r; float tree=1.-.62*textureLod(uShadeTex,p*uLand.xy+uLand.zw,0.).r;
          vec3 ab=vDeep.w*vec3(.75,.62,1.25); vec3 tr=exp(-ab*(len*.55+dep*1.4)); vec3 lit=(uAmbAvg*tree+uSunCol*max(uSunDir.y,0.)*cs*tree)*.3183; vec3 body=vDeep.rgb*lit;
          // the mirror
          vec3 R=reflect(-V,N); if(R.y<.01){ R.y=.01; R=normalize(R); } vec3 rf=skyAll(R)*mix(.55,1.,smoothstep(.0,.16,R.y+(1.-tree)*-.05));
          #ifdef SSR
          { vec3 rv=normalize((viewMatrix*vec4(R,0.)).xyz); vec4 h=mirror(vV,rv,fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))); rf=mix(rf,h.rgb,h.a); }
          #endif
          vec3 H=normalize(V+uSunDir); float nh=max(dot(N,H),0.); float al2=mix(.0007,.004,ws)+.0004*D*.05; float dg=al2/(3.14159*pow(nh*nh*(al2-1.)+1.,2.)); vec3 glint=uSunCol*cs*min(dg,900.)*F*max(uSunDir.y,.04)*.35*step(.3,tree);
          vec3 T,A; airBetween(rel,T,A); vec3 thru=bot*tr*(1.-F); vec3 own=body*(1.-tr)*(1.-F)+rf*F+glint; vec3 col=thru+own*T+A*(1.-tr*(1.-F));
          float edge=smoothstep(0.,.045,dep+len*.01); col=mix(textureLod(tSceneL,suv,0.).rgb*mix(1.,.72,smoothstep(0.,.02,dep)),col,edge);
          gl_FragColor=vec4(col,1.);
        }` }); useGlobals(m);
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10; stage.late.add(this.mesh); this.stage = stage;
  }
  ring(x, z, k = .25) { this.rings[this.ri = (this.ri + 1) % 16].set(x, z, G.uTime.value, k); }
  update() { this.mat.uniforms.uRain.value = Math.min(.9, this.stage.wx.rain * 1.2); }
}
export { inside };
