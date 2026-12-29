// The camera, the light of the hour, the air, and the order things are drawn in.
import * as THREE from '../../vendor/three.js';
import './chunks.js';
import { G } from './globals.js';
import { Sky, SUN_E } from './sky.js';
import { Sun } from './sun.js';
import { Post } from './post.js';

const deg = Math.PI / 180, lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export class Stage {
  constructor(canvas, q) {
    this.q = q; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    r.setPixelRatio(1); r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; r.autoClear = false; r.sortObjects = true;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0, 0); this.scene.matrixWorldAutoUpdate = true;
    this.cam = new THREE.PerspectiveCamera(68, 1, .08, 6000); this.cam.rotation.order = 'YXZ'; this.scene.add(this.cam);
    this.late = new THREE.Scene(); this.late.fog = new THREE.FogExp2(0, 0); this.sun = new Sun(q); this.scene.add(this.sun); this.sky = new Sky(r, this.scene, q); this.post = new Post(r, q);
    this.hour = 9; this.day = 1; this.wx = { cover: .35, storm: 0, fog: .3, rain: 0, wind: .35, frost: 0, wet: 0, puddle: 0, haze: 1 }; this.envT = 0; this.moonPhase = .35; this.scaleK = 1; this.before = []; this.indoor = 0; this.flash = 0; this.bolt = new THREE.Vector3(.4, .6, .3).normalize();
    this.sunUp = new THREE.Vector3(); this.moonUp = new THREE.Vector3(); this.tmp = new THREE.Vector3(); this.c = new THREE.Color(); this.fall = 0;
  }
  resize(w, h, dpr = 1) {
    const q = this.q; let s = Math.min(q.scale, dpr * 1.0001) * this.scaleK; const px = w * h * s * s; if (px > q.maxPixels * this.scaleK * this.scaleK) s *= Math.sqrt(q.maxPixels * this.scaleK * this.scaleK / px);
    this.r.setSize(Math.round(w * dpr), Math.round(h * dpr), false); this.post.size(Math.round(w * s), Math.round(h * s)); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  // where the sun and moon stand; late October light at a middle latitude
  place() {
    const lat = 38 * deg, dec = -11.5 * deg, set = (o, H, d) => { const sh = Math.sin(H), ch = Math.cos(H), y = Math.sin(lat) * Math.sin(d) + Math.cos(lat) * Math.cos(d) * ch, e = -Math.cos(d) * sh, n = Math.cos(lat) * Math.sin(d) - Math.sin(lat) * Math.cos(d) * ch; o.set(e, y, -n).normalize(); };
    set(this.sunUp, (this.hour - 12) * 15 * deg, dec); set(this.moonUp, (this.hour - 12 - 24 * this.moonPhase) * 15 * deg, 8 * deg);
  }
  light(dt) {
    this.place(); const S = this.sky, W = this.wx, s = this.sunUp, m = this.moonUp, U = S.domeU; S.sun.copy(s); S.moon.copy(m);
    const day = sm(-.14, .06, s.y), lit = (1 - Math.cos(this.moonPhase * 2 * Math.PI)) / 2;           // share of the moon that is lit
    S.cover = W.cover; S.storm = W.storm; S.over = sm(.72, 1, W.cover) * .8 * (.6 + .4 * W.storm); S.mie = lerp(1.6, 3.4, Math.min(1, W.haze * .5 + W.fog * .4)); S.wind[0] = 3 + 16 * W.wind; S.wind[1] = 1.5 + 5 * W.wind;
    const moonE = .064 * lit * lit; U.uMoonE.value = moonE * (1 - .9 * sm(-.05, .1, s.y)); U.uStars.value = (1 - sm(-.22, -.07, s.y)) * (1 - S.over); const St = S.stars; St.turn(this.hour, this.day, U.uStarM.value); St.u.uK.value = U.uStars.value; St.u.uT.value = G.uTime.value; St.u.uPx.value = Math.max(1, this.post.h / 1000); St.mesh.visible = U.uStars.value > .01; U.uOver.value = S.over; U.uFlash.value = this.flash;
    const sc = S.sunColor(s, SUN_E), mc = S.sunColor(m, moonE), sunOn = sm(-.012, .035, s.y), moonOn = (1 - sm(-.10, -.02, s.y)) * sm(.01, .09, m.y);
    const veil = lerp(1, .035, sm(.62, 1, W.cover)); const sunLit = sunOn > .002, d = sunLit ? s : m, col = sunLit ? sc : mc, k = (sunLit ? sunOn : moonOn) * veil;
    this.sun.position.copy(d); if (d.y < .035) { this.sun.position.y = .035; this.sun.position.normalize(); } this.sun.color.setRGB(col[0], col[1], col[2]); this.sun.intensity = k; this.sun.visible = true;
    const Fl = this.flash > .02 ? this.flash * lerp(.075, .55, day) : 0; U.uBolt.value.w = Fl; if (Fl) { // lightning is a second sun for a tenth of a second
      const b = this.bolt; U.uBolt.value.set(b.x, b.y, b.z, Fl); this.sun.position.copy(b); this.sun.color.setRGB(col[0] * k + .80 * Fl, col[1] * k + .92 * Fl, col[2] * k + 1.30 * Fl); this.sun.intensity = 1; G.uSunDir.value.copy(b); G.uSunCol.value.copy(this.sun.color);
    } else { G.uSunDir.value.copy(this.sun.position); G.uSunCol.value.setRGB(col[0] * k, col[1] * k, col[2] * k); }
    // light of the whole sky on flat ground, from fitted curves of the same sky model
    const el = Math.max(-.2, s.y), dayE = SUN_E * (.0205 * sm(-.12, .02, el) * sm(-.12, .02, el) + .118 * Math.pow(Math.max(0, el), .72)) * Math.PI * .34, tw = sm(-.02, .22, el);
    const clear = [lerp(.62, .60, tw), lerp(.66, .80, tw), lerp(1.0, 1.22, tw)], grey = (sc[1] * Math.max(s.y, 0) * .30 + dayE * .7) * lerp(1, .42, W.storm), ov = sm(.45, 1, W.cover), nightE = .0095 + .0010 * S.over + moonE * Math.max(m.y, 0) * .10;
    const A = G.uAmbAvg.value; A.setRGB(...[0, 1, 2].map(i => (lerp(dayE * clear[i], grey * [.97, 1, 1.05][i], ov) + nightE * [.62, .80, 1.2][i]) / 1)); if (Fl) { A.r += .30 * Fl; A.g += .36 * Fl; A.b += .55 * Fl; } this.ambDay = dayE;
    const g = this.c; g.setRGB((G.uSunCol.value.r * d.y + A.r) * .115 / Math.PI, (G.uSunCol.value.g * d.y + A.g) * .105 / Math.PI, (G.uSunCol.value.b * d.y + A.b) * .070 / Math.PI);
    U.uGround.value.copy(g); S.pView.u.uGrey.value.setRGB(A.r, A.g, A.b).multiplyScalar(lerp(.36, 1, day) * 1.05 / Math.PI);
    const C = S.pCl.u; C.uSunC.value.setRGB(col[0] * (sunLit ? sunOn : moonOn), col[1] * (sunLit ? sunOn : moonOn), col[2] * (sunLit ? sunOn : moonOn)); C.uAmbTop.value.setRGB(A.r, A.g, A.b).multiplyScalar(.55); C.uAmbLow.value.setRGB(A.r + g.r * 3, A.g + g.g * 3, A.b + g.b * 3).multiplyScalar(.30); C.uTall.value = .45 * (1 - S.over);
    // air
    const morn = sm(4, 6.2, this.hour) * (1 - sm(8.2, 10.4, this.hour)), eve = sm(18.6, 20.5, this.hour) + (1 - sm(0, 5, this.hour)); const mist = W.fog * Math.min(1, morn + eve * .45 + W.rain * .25) + sm(.7, 1, W.fog) * .5;
    G.uFogA.value.set(.00010 * W.haze + .00055 * W.rain + .0011 * sm(.55, 1, W.fog) * Math.min(1, morn + .4), 1 / 700, -20, 2.6 + 2 * W.haze); G.uFogB.value.set(.024 * mist * mist, 1 / 6.5, -13.5, .55); G.uMistCol.value.setRGB(A.r, A.g, A.b).multiplyScalar(.26);
    this.post.look.shaftDen = .00012 + .0010 * Math.min(1, morn + eve * .3) * (.35 + W.fog) + .0004 * W.haze; this.post.look.shaft = sm(.02, .06, d.y) * (sunLit ? 1 : .6);
    G.uNight.value = 1 - day; G.uWeather.value.set(W.wet, W.puddle, W.frost, this.fall); this.day_ = day;
    // starlight is too little to walk by, so a night without a moon gets some help: on the land and on things, not in the sky
    const help = (1 - day) * (1 + 1.8 * S.over) * (1 - .55 * Math.min(1, mc[1] * moonOn * veil * 30)); A.r += .0130 * help; A.g += .0170 * help; A.b += .0255 * help; U.uFill.value = .013 * help;
    // the eye opens up at night, but never all the way
    const L = this.post.look; L.lo = lerp(-7.6, -4.2, sm(-.05, .08, s.y)); L.hi = 5; L.key = lerp(.066, .135, sm(-.13, .06, s.y)); L.tint.setRGB(lerp(.86, 1.02, day), lerp(.95, 1, day), lerp(1.12, .97, day)); L.sat = lerp(.86, 1.22, day); L.con = lerp(this.con ?? 1.22, 1.16, this.indoor); L.key *= 1 + .10 * this.indoor; L.lo = lerp(L.lo, -6.8, this.indoor * .8);
  }
  frame(dt, t) {
    const r = this.r, cam = this.cam; r.info.reset(); G.uTime.value = t; G.uWind.value.z = this.wx.wind; G.uWind.value.w += dt * (1.2 + 5 * this.wx.wind); const wl = Math.hypot(this.sky.wind[0], this.sky.wind[1]); G.uWind.value.x = this.sky.wind[0] / wl; G.uWind.value.y = this.sky.wind[1] / wl;
    this.light(dt); cam.updateMatrixWorld(); G.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    this.sky.update(dt, t); this.envT -= dt; if (this.envT <= 0 || this.sky.ready < 3) { this.envT = 2.5; this.sky.updateEnv(this.scene, this.sky.domeU.uGround.value); }
    for (const f of this.before) f(cam, dt, t);
    r.setRenderTarget(this.post.main); r.clear(true, true, false); r.render(this.scene, cam);
    this.late.environment = this.scene.environment; this.post.run(cam, dt, this.sun, null, this.late.children.length ? this.late : null);
    if (this.over) this.over(r, cam);
  }
}
