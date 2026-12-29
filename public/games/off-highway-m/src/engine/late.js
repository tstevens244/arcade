// Things drawn after the solid world: water, glass, smoke, dust, rain. They read the finished picture and its distances.
import * as THREE from '../../vendor/three.js';
import { G } from './globals.js';
export const LATE = { tSceneL: { value: G.uSkyTex.value }, tDepthL: { value: null }, uResL: { value: new THREE.Vector4(1, 1, 1, 1) }, uNFL: { value: new THREE.Vector2(.1, 1000) } };
export const GLSL_LATE = /* glsl */`
uniform highp sampler2D tDepthL; uniform sampler2D tSceneL; uniform vec4 uResL; uniform vec2 uNFL;
float eyeZL(float d){ float n=uNFL.x,f=uNFL.y; return n*f/(f-d*(f-n)); }
float sceneZ(vec2 uv){ return eyeZL(textureLod(tDepthL,uv,0.).r); }
`;
