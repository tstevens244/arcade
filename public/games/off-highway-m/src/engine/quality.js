// How much the game draws. "auto" starts from the machine and then follows the measured speed.
export const PRESETS = {
  low: { name: 'low', hq: false, scale: .8, maxPixels: 1.1e6, msaa: 0, shadow: 1024, shadowFar: 110, ao: false, shafts: false, cloudW: 768, cloudSteps: 32, terrainRange: 56, grass: .35, grassFar: 45, treeNear: 16, treeMid: 60, ssr: false, landShadow: false, aniso: 4 },
  medium: { name: 'medium', hq: true, scale: 1, maxPixels: 2.0e6, msaa: 4, shadow: 1536, shadowFar: 150, ao: true, shafts: true, cloudW: 1024, cloudSteps: 24, terrainRange: 70, grass: .65, grassFar: 70, treeNear: 22, treeMid: 90, ssr: true, landShadow: false, aniso: 8 },
  high: { name: 'high', hq: true, scale: 1.25, maxPixels: 3.4e6, msaa: 4, shadow: 2048, shadowFar: 190, ao: true, shafts: true, cloudW: 1536, cloudSteps: 24, terrainRange: 84, grass: 1, grassFar: 95, treeNear: 28, treeMid: 120, ssr: true, landShadow: false, aniso: 8 },
  ultra: { name: 'ultra', hq: true, scale: 2, maxPixels: 6e6, msaa: 4, shadow: 3072, shadowFar: 240, ao: true, shafts: true, cloudW: 2048, cloudSteps: 24, terrainRange: 100, grass: 1.4, grassFar: 120, treeNear: 36, treeMid: 160, ssr: true, landShadow: false, aniso: 16 },
};
export function guess(gl) {
  const e = gl.getExtension('WEBGL_debug_renderer_info'), s = String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  if (/swiftshader|llvmpipe|software/i.test(s)) return 'low';
  if (/apple m\d+ (max|ultra)/i.test(s)) return 'ultra';
  if (/apple m\d|rtx|radeon (rx|pro)|geforce/i.test(s)) return 'high';
  if (/intel|iris|uhd|mali|adreno/i.test(s)) return 'low';
  return 'medium';
}
