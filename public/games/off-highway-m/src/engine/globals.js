// Values every material shares: time, sun, sky, fog, weather, lamps, shade. One set of objects, updated once a frame.
import * as THREE from '../../vendor/three.js';

export const LAMPS = 14;            // most lamps lit around the player at once
export const LAMP_VECS = 5;
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
const vol1 = new THREE.Data3DTexture(new Uint8Array([255, 128, 128, 128]), 1, 1, 1); vol1.needsUpdate = true;
const vol0 = new THREE.Data3DTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, 1); vol0.needsUpdate = true;
export const BLANK = { white, black, vol1, vol0 };

const v4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);
export const G = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },          // towards the light that casts shadows (sun, or moon at night)
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uAmbAvg: { value: new THREE.Color(1, 1, 1) },            // light from the whole sky on flat ground
  uSkyTex: { value: black },
  uFogA: { value: v4(0.00006, 1 / 900, -20, 1) },          // haze: density, falloff, base height, blue-ness
  uFogB: { value: v4(0, 1 / 6, -24, 0.2) },                // ground mist: density, falloff, base height, sun glow
  uMistCol: { value: new THREE.Color(0.5, 0.5, 0.5) },
  uCloudTex: { value: white },
  uCloudMap: { value: v4(1 / 2600, 1 / 2600, 0.5, 0.5) },  // scale and offset of the cloud shade on the land
  uShadeTex: { value: black },
  uLand: { value: v4(1 / 2048, 1 / 2048, 1000 / 2048, 1548 / 2048) },
  uWeather: { value: v4(0, 0, 0, 0) },                     // wet, puddles, frost, leaf fall
  uWind: { value: v4(1, 0, 0.4, 0) },                      // direction x,z, strength, distance travelled
  uCam: { value: new THREE.Vector3() },
  uPlayer: { value: v4(0, 0, 0, 0.6) },                    // pushes grass aside
  uVol: { value: vol1 }, uVolM: { value: vol0 },
  uVolA: { value: v4(0, 0, 0, 0) },                        // building origin, on/off
  uVolB: { value: v4(0, 0, 0, 1) },                        // box corner in building space, cos
  uVolC: { value: v4(1, 1, 1, 0) },                        // 1/size, sin
  uVolD: { value: v4(1, 0, 0, 0) },                        // sky share, lamp share (r,g,b) bounced inside
  uLampN: { value: 0 },
  uLamps: { value: Array.from({ length: LAMPS * LAMP_VECS }, () => v4()) },
  uCuts: { value: Array.from({ length: 24 }, () => v4()) }, uCutN: { value: 0 },   // floors that the ground must not poke through: middle, cos, sin; half sizes
  uNight: { value: 0 },
  uDither: { value: 0 },
};
export function useGlobals(shader) { for (const k in G) shader.uniforms[k] = G[k]; }
