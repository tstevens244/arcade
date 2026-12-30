// Changes to three's built-in materials: three shadow rings for the sun, cloud shade, real air and mist,
// baked room light, a list of lamps, rain and frost, and packed normal/roughness/occlusion textures.
import * as THREE from '../../vendor/three.js';
import { G, LAMPS, LAMP_VECS, useGlobals } from './globals.js';

export const CASCADES = 3;
const C = THREE.ShaderChunk;
const swap = (chunk, a, b) => {
  if (!C[chunk].includes(a)) throw new Error('shader part not found: ' + chunk + ' / ' + a.slice(0, 60));
  C[chunk] = C[chunk].replace(a, b);
};

export const GLSL_GLOBALS = /* glsl */`
uniform float uTime, uNight, uDither;
uniform vec3 uSunDir, uSunCol, uAmbAvg, uMistCol, uCam;
uniform vec4 uFogA, uFogB, uCloudMap, uLand, uWeather, uWind, uPlayer;
uniform vec4 uVolA, uVolB, uVolC, uVolD;
uniform sampler2D uSkyTex, uCloudTex, uShadeTex;
float coneAt(float c,float w){ float q=clamp((c-w)/(1.-w),0.,1.); return q*q*(3.-2.*q)*(.20+.80*q*q*q*q); } // a beam: a bright middle and a soft spill round it
float hash12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
uniform vec4 uCuts[ 24 ]; uniform int uCutN;
bool cutAt(vec2 p){ for(int i=0;i<uCutN;i++){ vec4 a=uCuts[i*2],b=uCuts[i*2+1]; vec2 q=p-a.xy; q=vec2(a.z*q.x-a.w*q.y,a.w*q.x+a.z*q.y); if(abs(q.x)<b.x&&abs(q.y)<b.y) return true; } return false; }
float hash11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
vec2 hash22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
`;
export const GLSL_AIR = /* glsl */`
vec3 skyLow(vec3 d){
  float l=asin(clamp(d.y,-.999,.999));
  return textureLod(uSkyTex,vec2(atan(d.x,d.z)*.15915494+.5,.5+.5*sign(l)*sqrt(abs(l)*.63661977)),0.).rgb;
}
float airLen(float dens,float k,float y0,float cy,float dy,float d){
  float t=clamp(k*dy,-40.,40.);
  return dens*exp(clamp(-k*(cy-y0),-30.,8.))*d*(abs(t)>1e-3?(1.-exp(-t))/t:1.-.5*t);
}
float sunGlow(float c,float g){ float g2=g*g; return .0795775*(1.-g2)/pow(max(1.+g2-2.*g*c,1e-4),1.5); }
// what the air does between the eye and a point: x*trans + add
void airBetween(vec3 rel,out vec3 trans,out vec3 add){
  float d=length(rel); vec3 dir=rel/max(d,1e-4);
  float haze=airLen(uFogA.x,uFogA.y,uFogA.z,cameraPosition.y,rel.y,d);
  float mist=airLen(uFogB.x,uFogB.y,uFogB.z,cameraPosition.y,rel.y,d);
  vec3 blue=vec3(5.8,13.5,33.1)*1e-6*uFogA.w*d;
  vec3 tA=exp(-blue-haze); float tM=exp(-mist);
  vec3 sk=skyLow(normalize(vec3(dir.x,max(dir.y,.015)+.01,dir.z)));
  vec3 mc=uMistCol+uSunCol*sunGlow(dot(dir,uSunDir),.62)*uFogB.w;
  trans=tA*tM; add=(sk*(1.-tA))*tM+mc*(1.-tM);
}
`;

// ---- the air
C.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
varying vec3 vRel;
#endif`;
C.fog_vertex = /* glsl */`
#ifdef USE_FOG
vRel = mvPosition.xyz * mat3( viewMatrix );
#endif`;
C.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
varying vec3 vRel;
${GLSL_GLOBALS}
${GLSL_AIR}
uniform int uLampN;
uniform vec4 uLamps[ ${LAMPS * LAMP_VECS} ];
#if !defined( NO_VOL ) || defined( REVEAL )
uniform highp sampler3D uVol, uVolM;
#endif
#ifdef NRA_MAP
uniform sampler2D nraMap; uniform vec2 nraK;
#endif
float cloudShade(vec3 wp){
  vec2 o=uSunDir.xz/max(uSunDir.y,.12)*(400.-wp.y);
  return texture2D(uCloudTex,(wp.xz+o)*uCloudMap.xy+uCloudMap.zw).r;
}
float woodShade(vec3 wp){ return textureLod(uShadeTex,wp.xz*uLand.xy+uLand.zw,0.).r; }
mat3 tangentFrame(vec3 p,vec3 n,vec2 uv){
  vec3 q0=dFdx(p),q1=dFdy(p); vec2 s0=dFdx(uv),s1=dFdy(uv);
  vec3 q1p=cross(q1,n),q0p=cross(n,q0);
  vec3 T=q1p*s0.x+q0p*s1.x,B=q1p*s0.y+q0p*s1.y; float det=max(dot(T,T),dot(B,B));
  float k=det==0.?0.:inversesqrt(det); return mat3(T*k,B*k,n);
}
// how much sky light reaches a point, indoors and out. rgb adds light bounced from lamps
float inRoom=0.; vec3 inTint=vec3(1.3,1.,.70);
vec4 skyShare(vec3 wp,vec3 n){
  #ifdef INDOOR
  float s=.05; inRoom=1.;
  #else
  float s=1.;
  #endif
  #ifndef NO_SHADE
  s=mix(1.,.40+.18*max(n.y,0.),woodShade(wp));
  #endif
  vec3 add=vec3(0.);
  // REVEAL is for the outside of buildings: door frames and sills that are looked at from a room get the light of that room.
  // Doors and loose things go by the side they are seen from too, or their edges would shine in a dark room
  #if !defined(NO_VOL)||defined(REVEAL)
  #ifdef REVEAL
  if(uVolA.w>0.&&uVolD.x>1.02){
  #else
  if(uVolA.w>0.){
  #endif
    vec3 q=wp-uVolA.xyz; q.xz=vec2(uVolB.w*q.x-uVolC.w*q.z,uVolC.w*q.x+uVolB.w*q.z);
    vec3 m=n; m.xz=vec2(uVolB.w*n.x-uVolC.w*n.z,uVolC.w*n.x+uVolB.w*n.z);
    #ifdef INDOOR
    q+=m*.22;
    #else
    vec3 e=normalize(cameraPosition-wp); e.xz=vec2(uVolB.w*e.x-uVolC.w*e.z,uVolC.w*e.x+uVolB.w*e.z);
    #ifdef REVEAL
    q+=e*.42;
    #else
    q+=m*.16+e*.34;
    #endif
    #endif
    vec3 u=(q-uVolB.xyz)*uVolC.xyz;
    if(all(greaterThan(u,vec3(0.)))&&all(lessThan(u,vec3(1.)))){
      vec4 h=texture(uVol,u); float base=h.x*h.x; vec3 dv=(h.yzw*2.-1.)*1.5;
      float v=max(base*max(1.+dot(dv,m),.12),uVolA.w);
      #ifdef INDOOR
      float in_=1.;
      #else
      float in_=smoothstep(.35,.75,texture(uVolM,u).r);
      #ifdef REVEAL
      in_*=clamp((uVolD.x-1.)/1.4,0.,1.);
      #endif
      #endif
      v*=1.+1.1*exp(-v*16.); s=mix(s,v*uVolD.x,in_); inTint=mix(vec3(1.42,1.,.60),vec3(1.06,1.,.90),smoothstep(.0,.30,v)); add=uVolD.yzw*in_*(.55+.45*h.x); inRoom=in_;
    }
  }
  #endif
  return vec4(add,s);
}
void weatherSurface(inout vec3 col,inout float rough,vec3 wn,vec3 wp){
  float up=smoothstep(.15,.8,wn.y);
  float wet=uWeather.x*(.45+.55*up);
  col*=mix(1.,.62,wet*smoothstep(.02,.5,rough)); rough=mix(rough,rough*.42+.05,wet*.85);
  float fr=uWeather.z*up*smoothstep(.25,.75,vnoise(wp.xz*3.1)*.5+vnoise(wp.xz*17.)*.5+uWeather.z*.35);
  col=mix(col,vec3(.72,.77,.82),fr*.50); rough=mix(rough,.75,fr);
}
#endif`;
C.fog_fragment = /* glsl */`
#ifdef USE_FOG
{ vec3 aT,aA; airBetween(vRel,aT,aA);
  aA*=1.-clamp((uVolD.x-1.)/1.4,0.,1.)*inRoom;
  #ifdef FOG_FADE
  gl_FragColor.rgb*=aT;
  #else
  gl_FragColor.rgb=gl_FragColor.rgb*aT+aA;
  #endif
}
#endif`;

// ---- sun shadows: three rings, and clouds over the sun
swap('shadowmap_pars_fragment', '#define SUN_LIGHT_CASCADES 2', `#define SUN_LIGHT_CASCADES ${CASCADES}`);
swap('lights_fragment_begin', '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )', /* glsl */`
#ifdef USE_FOG
vec3 wPos = cameraPosition + vRel;
#endif
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )`);
{
  const s = C.lights_fragment_begin, i = s.indexOf('getSunShadow(');
  if (i < 0) throw new Error('sun shadow call not found');
  // the line reads: directLight.color *= ( ... ) ? getSunShadow( ... ) : 1.0;
  const end = s.indexOf(';', i);
  C.lights_fragment_begin = s.slice(0, end + 1) + `
		#ifdef USE_FOG
		directLight.color *= cloudShade( wPos );
		#endif` + s.slice(end + 1);
}
C.lights_fragment_begin += /* glsl */`
/*AFTER_SUN*/
#if defined( USE_FOG ) && defined( RE_Direct )
for ( int i = 0; i < uLampN; i ++ ) {
  int k = i * ${LAMP_VECS}; vec4 a = uLamps[ k ]; vec3 Lw = a.xyz - wPos; float d2 = dot( Lw, Lw );
  if ( d2 < a.w * a.w ) {
    vec4 m0 = uLamps[ k + 3 ], m1 = uLamps[ k + 4 ];
    vec3 q = - Lw; q.xz = vec2( m0.w * q.x - m1.w * q.z, m1.w * q.x + m0.w * q.z );
    if ( all( greaterThan( q, m0.xyz ) ) && all( lessThan( q, m1.xyz ) ) ) {
      float d = sqrt( d2 ); vec3 l = Lw / max( d, 1e-3 ); float e = d2 / ( a.w * a.w ); e = saturate( 1. - e * e );
      float att = e * e / ( d2 + .04 + uLamps[ k + 1 ].w ); vec4 sp = uLamps[ k + 2 ];
      if ( sp.w > -1.5 ) { float c = dot( - l, sp.xyz ); att *= coneAt( c, sp.w ); }
      if ( att > 1e-6 ) {
        directLight.direction = ( viewMatrix * vec4( l, 0. ) ).xyz; directLight.color = uLamps[ k + 1 ].rgb * att; directLight.visible = true;
        RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      }
    }
  }
}
#endif`;
C.lights_fragment_maps += /* glsl */`
#if defined( RE_IndirectDiffuse ) && defined( USE_FOG )
{
  vec3 wn = normalize( geometryNormal * mat3( viewMatrix ) );
  vec4 sh = skyShare( wPos, wn );
  float mo = 1.;
  #ifdef NRA_MAP
  mo = matAO;
  #endif
  irradiance = mix( irradiance, uAmbAvg * inTint, inRoom ) * sh.w * mo + sh.rgb * PI * mo;
  #if defined( RE_IndirectSpecular )
  float so = sh.w * mix( 1., mo, .7 ); radiance = mix( radiance, uAmbAvg * inTint * .3183, inRoom * .8 ) * so + sh.rgb * .6; clearcoatRadiance = mix( clearcoatRadiance, uAmbAvg * .3183, inRoom * .7 ) * so + sh.rgb * .6;
  #endif
}
#endif`;

// ---- packed maps: normal in rg, roughness in b, occlusion in a
C.roughnessmap_fragment = /* glsl */`
float roughnessFactor = roughness;
#ifdef NRA_MAP
vec4 nra = texture2D( nraMap, vMapUv ); roughnessFactor *= nra.b * 1.02; float matAO = mix( 1., nra.a, nraK.y );
#endif
#ifdef USE_ROUGHNESSMAP
roughnessFactor *= texture2D( roughnessMap, vRoughnessMapUv ).g;
#endif`;
C.normal_fragment_maps = /* glsl */`
#ifdef NRA_MAP
{ vec3 mapN; mapN.xy = ( nra.rg * 2. - 1. ) * nraK.x; mapN.z = sqrt( saturate( 1. - dot( mapN.xy, mapN.xy ) ) );
  mat3 fr = tangentFrame( - vViewPosition, normal, vMapUv );
  #ifdef DOUBLE_SIDED
  fr[ 0 ] *= faceDirection; fr[ 1 ] *= faceDirection;
  #endif
  normal = normalize( fr * mapN ); }
#endif
` + C.normal_fragment_maps + /* glsl */`
#if defined( USE_FOG ) && defined( OUTDOOR )
weatherSurface( diffuseColor.rgb, roughnessFactor, normalize( normal * mat3( viewMatrix ) ), cameraPosition + vRel );
#endif`;

// every material gets the shared values
THREE.Material.prototype.onBeforeCompile = function (shader) { useGlobals(shader); if (this._patch) this._patch(shader); };
THREE.Material.prototype.customProgramCacheKey = function () { return this._key || ''; };
export function patch(mat, key, fn) { mat._patch = fn; mat._key = key; return mat; }
export function cloneMat(m) { const c = m.clone(); c._patch = m._patch; c._key = m._key; return c; }
export function swapIn(shader, stage, pairs) {
  for (const [a, b] of pairs) {
    if (!shader[stage].includes(a)) throw new Error('shader line not found: ' + a);
    shader[stage] = shader[stage].replace(a, b);
  }
}
