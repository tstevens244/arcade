// Everything you hear. The sounds come in two packed files, and each one is unpacked the first time it is wanted.
import * as THREE from '../../vendor/three.js';
import { G } from '../engine/globals.js';
import { SETTINGS } from '../ui/settings.js';

const V = THREE.Vector3, v = new V(), w = new V(), TAU = Math.PI * 2, cl = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, rnd = (a, b) => a + Math.random() * (b - a);
// how far each kind of sound carries: full strength within the first number of metres, gone at the second
const FAR = [[/^shot_(shotgun|rifle|big)/, 16, 1800], [/^shot_/, 9, 900], [/^(howl|pack|train)/, 40, 1500], [/^(moo|caws?|gobble|horse|yip|handbell|horn|crash|bird)/, 8, 420], [/^(owl|chirp|frog)/, 7, 260], [/^(squeal|snarl|crack|clang|gate|hammer|chop_|start_|open_roll|open_slide|close_roll|close_slide)/, 4, 150], [/^foot_/, 1.3, 32], [/^(hoof|fall|grunt|snort|wings|voice)/, 3, 90], [/^(tick|switch|click|cloth|page|drip|purr|scratch|breath|tap)/, 1, 26], [/^(musicbox)/, 1.6, 34], [/^(tape|country|midnight|numbers|tv|phonograph|organ|harmonica|farharp|strike|chimes)/, 2.4, 90]];
const LOOPS = { fire: [3, 70], creek: [7, 130], lap: [5, 60], frogs: [16, 190], fridge: [1.2, 12], buzz: [1.4, 26], rcmotor: [2, 90], rcghost: [2, 90], water: [1.6, 24], pour: [1.2, 16], reel: [1, 12], cloth: [1, 14], drag: [1, 14], flies: [1, 12] };
// engines: turns a minute at rest and flat out, and where the two recordings were made
const ENG = { truck: [660, 3900, 700, 2500, 1], atv: [1350, 6900, 1500, 5000, .9], utv: [1250, 6200, 1400, 4600, .95], tractor: [640, 2250, 650, 1900, 1.15], combine: [880, 2350, 900, 2100, 1.25] };
const FEET = { asphalt: 'hard', concrete: 'hard', lino: 'hard', stone: 'hard' }, COMMON = /^(foot_(grass|wood|leaves|hard|gravel|dirt)|open_d|close_d|click|cloth|keys|land|page|switch|tick|shot_(rifle|pistol|small|shotgun)|hit_|reload|shell|hurt)/;
const range = n => { for (const [r, a, b] of FAR) if (r.test(n)) return [a, b]; return [2, 70]; };

export class Sound {
  constructor(g) {
    this.g = g; this.sets = new Map(); this.info = new Map(); this.bufs = new Map(); this.last = {}; this.loops = new Map(); this.beds = new Map(); this.places = new Map(); this.eng = new Map(); this.live = 0; this.t = 0; this.slow = 0; this.next = 4; this.near = { d: 1e9 }; this.woods = 0; this.cues = {}; this.vol = SETTINGS.vol; this.R = new V(1, 0, 0); this.F = new V(0, 0, -1); this.P = new V(); this.in = 0; this.queue = [];
    const at = (n, p, k) => this.at(n, p, k);
    g.listen('tune', (n, p) => this.tune(n, p)).listen('chime', (p, n) => this.chime(p, n)).listen('oldradio', (p, on, b) => this.radio(p, on, b)).listen('tv', (on, p) => on ? this.play('tv', 'tv', p, .55) : this.stop('tv')).listen('tape', c => this.tape(c)).listen('dark', b => { if (b === 'farmhouse') this.stop('tv'); });
    g.listen('engine', (c, on) => { const k = c.s.sound; at(on ? k === 'truck' ? 'start_truck' : k === 'atv' ? 'start_atv' : 'start_diesel' : 'stop_engine', c.p1, on ? .8 : .5); }).listen('unboard', c => { if (c && c.s && c.id === 'truck' && this.places.has('tape')) this.places.get('tape').out = true; }).listen('horn', c => { if (c && c.s) at(c.s.sound === 'truck' ? 'horn_truck' : c.s.sound === 'atv' ? 'horn_small' : 'horn', c.p1, 1); });
    g.listen('begin', o => { this.theme(false); if (!o) setTimeout(() => this.cue('dawn', .5), 9000); }).listen('hour', h => { if (h === 6) this.want = 'dawn'; if (h === 18) this.want = 'dusk'; if (h === 22 || h === 2) this.want = Math.random() < .7 ? 'dark' : null; }).listen('leap', c => c && at('saddle', c.pos ? c.pos() : g.player.pos, .7));
    const wake = () => { this.wake(); }; for (const e of ['pointerdown', 'keydown']) addEventListener(e, wake, { passive: true }); document.addEventListener('visibilitychange', () => { const c = this.c; if (!c) return; if (document.hidden) c.suspend(); else c.resume(); });
  }
  // ---- the packed files
  async load(base) {
    const g = this.g, L = g.onLand; g.onLand = s => { L && L(s); if (s > 1.5) this.ui('land', cl(s / 9, .12, 1)); };
    g.onStep = (u, k) => this.foot(u, k, g.player.pos, true); g.onSplash = (p, s) => this.at('splash', p, cl(.3 + s * .12, .3, 1)); g.onStroke = () => this.at('foot_water', g.player.pos, .7); g.onJump = () => this.ui('cloth', .22); g.onVault = () => { this.ui('cloth', .5); this.at('rattle', g.player.pos, .25); };
    for (const f of ['sounds', 'music']) try { const r = await fetch(base + 'audio/' + f + '.bin'); if (!r.ok) throw Error(r.status); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); for (const k in j) this.info.set(k, { b, o: 4 + n + j[k][0], n: j[k][1], g: j[k][2], loop: j[k][3] || 0 }); this.sort(); if (f === 'sounds' && this.c) this.warm(); if (f === 'music' && this.wantTheme) this.theme(true); } catch (e) { console.warn('no sound: ' + f, e); }
  }
  sort() { this.sets.clear(); for (const k of this.info.keys()) { const m = /^(.*?)(\d)$/.exec(k); if (!m || +m[2] > 1 && !this.info.has(m[1] + (m[2] - 1)) || m[2] === '2' && !this.info.has(m[1] + '1')) { if (!this.sets.has(k)) this.sets.set(k, [k]); continue; } if (m[2] === '1' && !this.info.has(m[1] + '0') && !this.info.has(m[1])) { this.sets.set(k, [k]); continue; } const s = this.sets.get(m[1]) || []; if (!s.length && this.info.has(m[1])) s.push(m[1]); s.push(k); this.sets.set(m[1], s); } }
  pick(n) { const s = this.sets.get(n); if (!s) return this.info.has(n) ? n : null; if (s.length === 1) return s[0]; let k; do k = s[Math.random() * s.length | 0]; while (k === this.last[n]); return this.last[n] = k; }
  // the sound itself, ready to play, or a promise of it
  buf(k) { let b = this.bufs.get(k); if (b) return b; const i = this.info.get(k); if (!i || !this.c) return null; b = this.c.decodeAudioData(i.b.slice(i.o, i.o + i.n)).then(d => { this.bufs.set(k, d); return d; }, () => null); this.bufs.set(k, b); return b; }
  warm() { if (this.warmed) return; this.warmed = true; this.queue = [...this.info.keys()].filter(k => COMMON.test(k)); }
  // ---- starting up: a browser lets a page make noise only after the first click or key
  wake() {
    if (this.c) { if (this.c.state === 'suspended' && !document.hidden) this.c.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; let c; try { c = new AC({ latencyHint: 'interactive', sampleRate: 32000 }); } catch { c = new AC(); } this.rig(c); if (this.info.size) this.warm(); if (!this.g.started && !this.g.starting) this.theme(true);
  }
  rig(c) {
    this.c = c; const gain = (k, to) => { const n = c.createGain(); n.gain.value = k; to && n.connect(to); return n; }, lp = (f, to) => { const n = c.createBiquadFilter(); n.type = 'lowpass'; n.frequency.value = f; n.Q.value = .4; n.connect(to); return n; };
    const M = this.master = gain(this.vol ** 1.6, c.destination), Z = c.createDynamicsCompressor(); Z.threshold.value = -9; Z.knee.value = 8; Z.ratio.value = 9; Z.attack.value = .002; Z.release.value = .16; Z.connect(M); this.hush = gain(0, Z); this.dry = gain(1, this.hush); this.uiG = gain(1.3, Z); this.mus = gain(1, Z); this.outLP = lp(15000, this.outG = gain(1, this.hush));
    const ir = (s, tone, holes) => { const n = Math.ceil(c.sampleRate * s), b = c.createBuffer(2, n, c.sampleRate); for (let q = 0; q < 2; q++) { const d = b.getChannelData(q); let y = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate, a = Math.exp(-6.9 * t / s), k = 1 - Math.exp(-tone * TAU / c.sampleRate * (1 - .7 * t / s)); let x = Math.random() * 2 - 1; if (holes && t < s * .8) { const h = Math.sin(t * 41 + q) * Math.sin(t * 17.3 + 1 + q * 2); x *= .16 + Math.max(0, h) ** 3 * 2.4 * Math.min(1, t * 9); } y += (x - y) * k; d[i] = y * a; } } const e = c.createConvolver(); e.buffer = b; return e; };
    this.verb = {}; for (const [k, s, tone, holes, g_] of [['field', 2.6, 1100, 1, .85], ['room', .42, 3600, 0, .55], ['barn', 1.15, 2400, 0, .62]]) { const e = ir(s, tone, holes); e.connect(gain(g_, this.hush)); this.verb[k] = gain(0, e); this.verb[k].gain.value = 1; }
  }
  volume(x) { this.vol = x; if (this.c) this.master.gain.setTargetAtTime(x ** 1.6, this.c.currentTime, .05); if (this.mus) this.mus.gain.setTargetAtTime(SETTINGS.music ?? .7, this.c.currentTime, .1); }
  start() { this.wake(); this.volume(SETTINGS.vol); }
  // ---- where things are
  room(p) { for (const b of this.g.world.buildings.list) { const dx = p.x - b.centre.x, dz = p.z - b.centre.z; if (dx * dx + dz * dz > b.rad * b.rad) continue; const r = b.roomAt(p); if (r) return { b, r }; } return null; }
  // what a place does to a sound on its way here: [pan, gain, tone, which echo, how much echo, distance]
  hear(p, a, b) {
    v.subVectors(p, this.P); const d = v.length(); if (d > b) return null; const k = d < .3 ? 0 : 1 / d, side = v.dot(this.R) * k, back = v.dot(this.F) * k; let g = Math.pow(a / Math.max(a, d), 1.12) * (1 - sm(.55, 1, d / b)), f = 15000 * Math.exp(-d / 260); if (back < 0) { g *= 1 + back * .16; f = Math.min(f, lerp(15000, 6500, -back)); }
    const me = this.here, it = d < .8 ? me : this.room(p); if ((me && me.b) !== (it && it.b)) { const o = (me ? me.r.open ? .55 : 1 : 0) + (it ? it.r.open ? .5 : 1 : 0); g *= Math.pow(.42, Math.min(1.6, o)); f = Math.min(f, 15000 * Math.pow(.052, Math.min(1.4, o))); } else if (me && it && me.r !== it.r && d > 3.4) { g *= .72; f = Math.min(f, 3600); }
    return [cl(side * .86 * sm(.2, 1.6, d), -.9, .9), g, Math.max(180, f), it ? it.r.open || /barn/.test(it.b.name) ? 'barn' : 'room' : 'field', it ? .34 : cl(.05 + d / 900, .05, .6), d];
  }
  // one sound, once, somewhere in the world
  at(n, p, vol = 1, o = {}) {
    if (!this.c || !p || this.g.paused && !this.g.sim) return; if (/^(open|close)_(door|drawer|lid)$/.test(n) && o.snd === 'fridge') { n = n[0] === 'o' ? 'open_lid' : 'close_lid'; } const k = this.pick(n); if (!k) return; const q = p.isVector3 ? p : v.set(p.x, p.y ?? 0, p.z), [a, b] = range(n), h = this.hear(q, a, b); if (!h) return; const i = this.info.get(k); let g = i.g * vol * h[1]; if (g < .0035 || this.live > 46 && g < .05) return;
    const gun = /^shot_|^crash|^thunder/.test(n); this.emit(k, g, o.rate || rnd(.955, 1.05), h, h[5] > 40 ? h[5] / 343 : 0, gun ? h[4] * 1.7 + .12 : h[4]);
  }
  async emit(k, g, rate, h, wait, echo) {
    const c = this.c, t0 = c.currentTime; let b = this.buf(k); if (b && b.then) { b = await b; if (!b || c.currentTime - t0 > .4 + wait) return; } if (!b) return; const s = c.createBufferSource(), G_ = c.createGain(), P = c.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate; G_.gain.value = g; P.pan.value = h[0]; let head = s; if (h[2] < 12000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .3; f.frequency.value = h[2]; s.connect(f); head = f; } head.connect(G_); G_.connect(P); P.connect(this.dry); if (echo > .02) { const e = c.createGain(); e.gain.value = echo; G_.connect(e); e.connect(this.verb[h[3]]); }
    this.live++; s.onended = () => { this.live--; P.disconnect(); G_.disconnect(); }; s.start(Math.max(c.currentTime, t0 + wait)); return s;
  }
  // something in the hand, in the head or on the page
  async ui(n, vol = 1, rate = 1) { const c = this.c; if (!c) return; if (n === 'thunder') { n = vol > .82 ? 'thunder_near' : 'thunder'; } const k = this.pick(n); if (!k) return; const t0 = c.currentTime; let b = this.buf(k); if (b && b.then) { b = await b; if (!b || c.currentTime - t0 > .5) return; } if (!b) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate * (/^(beep|tick|odd|done|harmonica|whistle|howl|hum|down|sleep)/.test(n) ? 1 : rnd(.97, 1.03)); g.gain.value = this.info.get(k).g * vol; s.connect(g); if (/^thunder|^hum|^whoosh/.test(n)) { g.connect(this.outLP); } else { g.connect(this.uiG); if (this.here && !/^(beep|tick|odd|done|till|page)/.test(n)) { const e = c.createGain(); e.gain.value = .16; g.connect(e); e.connect(this.verb[this.here.r.open ? 'barn' : 'room']); } } s.start(); s.onended = () => g.disconnect(); }
  foot(u, vol, p, me) { const n = 'foot_' + (FEET[u] || u || 'grass'); this.at(this.sets.has(n) ? n : 'foot_dirt', p, vol * (me ? 1 : 1.4)); if (me && G.uTime && this.g.stage.wx.frost > .5 && /grass|tall|leaves/.test(u)) this.at('foot_gravel', p, vol * .18, { rate: 1.3 }); if (me && u !== 'water' && this.g.stage.wx.puddle > .45 && Math.random() < .35 && !this.here) this.at('foot_water', p, vol * .35); }
  hoof(u, k, p) { this.at('hoof_' + (/asphalt|gravel|concrete|lino/.test(u) ? 'hard' : /wood/.test(u) ? 'wood' : 'soft'), p, k); if (/leaves|tall/.test(u)) this.at('foot_leaves', p, k * .5); }
  // ---- things that go on. Each is a pair: its own level, and where it is
  ring(k, stereo) { // a loop, not yet audible
    const c = this.c, i = this.info.get(k); if (!i) return null; const b = this.buf(k); if (!b || b.then) return null; const g = c.createGain(); g.gain.value = 0; const S = []; for (const q of stereo ? [-1, 1] : [0]) { const s = c.createBufferSource(); s.buffer = b; if (i.loop) { s.loop = true; s.loopStart = .07; s.loopEnd = .07 + i.loop; } if (stereo) { const P = c.createStereoPanner(); P.pan.value = q * .8; s.connect(P); P.connect(g); } else s.connect(g); s.start(0, i.loop ? .07 + (stereo ? (q + 1) * .22 * i.loop : 0) : 0); S.push(s); } return { k, S, g, base: i.g, own: 1 };
  }
  end(r, t = .25) { if (!r || r.dead) return; r.dead = true; const n = this.c.currentTime; r.g.gain.cancelScheduledValues(n); r.g.gain.setTargetAtTime(0, n, t / 3); for (const s of r.S) try { s.stop(n + t * 1.6); } catch { } setTimeout(() => { r.g.disconnect(); r.P?.disconnect(); }, (t * 1.6 + .2) * 1000); }
  // put a pan and a tone on a loop, then move it with the world
  place(r, p, vol, rate, a, b, tc = .06) {
    const c = this.c, T = c.currentTime, h = this.hear(p, a, b); if (!r.P) { r.f = c.createBiquadFilter(); r.f.type = 'lowpass'; r.f.Q.value = .3; r.P = c.createStereoPanner(); r.e = c.createGain(); r.e.gain.value = 0; r.g.connect(r.f); r.f.connect(r.P); r.P.connect(this.dry); r.f.connect(r.e); r.at = null; if (h) { r.f.frequency.value = h[2]; r.P.pan.value = h[0]; } } r.g.gain.setTargetAtTime(h ? r.base * vol * h[1] : 0, T, tc); if (h) { r.P.pan.setTargetAtTime(h[0], T, tc); r.f.frequency.setTargetAtTime(h[2], T, tc); if (r.at !== h[3]) { try { r.e.disconnect(); } catch { } r.e.connect(this.verb[h[3]]); r.at = h[3]; } r.e.gain.setTargetAtTime(h[4], T, tc); } for (const s of r.S) s.playbackRate.setTargetAtTime(rate, T, tc);
  }
  // called every moment for as long as it lasts
  loop(n, p, vol = 1, rate = 1) { let r = this.loops.get(n); if (!r) this.loops.set(n, r = { r: null }); r.p = p; r.v = vol; r.rate = rate; r.t = this.t + .14; }
  runLoops() { for (const [n, L] of this.loops) { if (this.t > L.t) { this.end(L.r); this.loops.delete(n); continue; } L.r ||= this.ring(n); if (L.r) { const [a, b] = LOOPS[n] || [2, 60]; this.place(L.r, L.p, L.v, L.rate, a, b); } } }
  // the big soft sounds of the place itself
  bed(n, k, tc = .7) { let r = this.beds.get(n); if (k < .004 && !r) return; if (!r) { r = this.ring(n, true); if (!r) return; r.g.connect(n === 'house' || n === 'roofrain' || n === 'tinrain' || n === 'shimmer' ? this.hush : this.outLP); this.beds.set(n, r); } r.g.gain.setTargetAtTime(r.base * k, this.c.currentTime, tc); r.idle = k < .004 ? (r.idle || 0) + 1 : 0; if (r.idle > 30) { this.end(r); this.beds.delete(n); } }
  // a radio, a record, a television: something that plays in one place until it is done or turned off
  play(id, k, p, vol, o = {}) { this.stop(id); const i = this.info.get(k); if (!i) return; this.places.set(id, { k, p: p.clone ? p : new V(p.x, p.y, p.z), vol, r: null, rate: o.rate || 1, end: i.loop || o.on ? 0 : -1, ...o }); }
  stop(id) { const q = this.places.get(id); if (q) { this.end(q.r, .3); this.end(q.s, .3); this.places.delete(id); } }
  runPlaces() { for (const [id, q] of this.places) { if (!q.r) { q.r = this.ring(q.k); if (q.r && q.end) { const b = this.buf(q.k); q.end = this.t + b.duration / q.rate; } } if (q.r) { const p = q.of ? q.of() : q.p, [a, b] = range(q.k); this.place(q.r, p, q.vol, q.rate, q.a || a, q.b || b); if (q.hiss) { q.s ||= this.ring('static'); if (q.s) this.place(q.s, p, q.hiss, 1, a, b); } if (q.end > 0 && this.t > q.end) { if (q.s) this.end(q.s); this.places.delete(id); } } } }
  // ---- music and machines you can set going
  tune(n, p) { if (n === 'flatbed') return this.play('flatbed', 'country', p, .6, { rate: .93, hiss: .5, end: 0, till: 34 }); this.play(n, n, p, n === 'organ' ? 1 : .9); }
  chime(p, n) { let t = 0; const q = p.clone ? p.clone() : p; for (let i = 0; i < n; i++, t += 1750) setTimeout(() => this.at('strike', q, .8, { rate: 1 }), 300 + t); }
  radio(p, on, b) { if (!on) return this.stop('radio:' + b); const h = this.g.clock.hour, k = h >= 21 && h < 21.5 ? 'numbers' : b === 'aframe' && (h > 23.4 || h < 1) ? 'midnight' : b === 'shop' ? 'tape' : 'country'; this.play('radio:' + b, k, p, k === 'midnight' ? .8 : .55, { hiss: k === 'midnight' ? .4 : .12, again: 1 }); }
  tape(c) { if (this.places.has('tape')) return this.stop('tape'); this.play('tape', 'tape', c.p1, 1.7, { of: () => c.p1, a: 2.6, b: 70 }); }
  theme(on) { this.wantTheme = on; if (!this.c) return; if (!on) { this.end(this.song, 2.5); this.song = null; return; } if (this.song || !this.info.has('theme')) return; const go = () => { if (!this.wantTheme || this.song) return; const r = this.ring('theme'); if (!r) return; r.g.connect(this.mus); r.g.gain.setTargetAtTime(r.base * .9, this.c.currentTime, .9); this.song = r; }; const b = this.buf('theme'); b && b.then ? b.then(go) : go(); }
  // a few bars at the edges of the day, never over something else that plays
  cue(n, vol = .5) { if (!this.c || this.song || this.places.size || !this.info.has(n) || SETTINGS.music === 0) return; const now = this.t; if (now - (this.cued ?? -1e9) < 150) return; this.cued = now; const go = () => { const r = this.ring(n); if (!r) return; r.g.connect(this.mus); r.g.gain.value = r.base * vol; this.song = r; r.S[0].onended = () => { if (this.song === r) this.song = null; }; }; const b = this.buf(n); b && b.then ? b.then(go) : go(); }
  trouble(on) { if (on === !!this.fight_) return; if (!on) { this.end(this.fight_, 4); this.fight_ = null; return; } const r = this.ring('trouble'); if (!r) return; r.g.connect(this.mus); r.g.gain.setTargetAtTime(r.base * .62, this.c.currentTime, 1.2); this.fight_ = r; }
  // ---- engines: two recordings of each, one slow and one fast, sped up and slowed down to meet
  engines(dt) {
    for (const c of this.g.cars?.list || []) {
      const E = ENG[c.s.sound] && c.s.sound, d = c.p1.distanceTo(this.P); let r = this.eng.get(c); const run = c.on && !c.dead && d < 420 && !c.gone; if (!run) { if (r) { this.end(r.a, .5); this.end(r.b, .5); this.end(r.w, .4); this.end(r.h, .4); this.eng.delete(c); } continue; } const key = c.s.sound === 'atv' && /utv/.test(c.id) ? 'utv' : E || 'truck', Q = ENG[key]; if (!r) this.eng.set(c, r = { a: null, b: null, k: 0 }); r.a ||= this.ring(key + '_lo'); r.b ||= this.ring(key + '_hi'); if (!r.a || !r.b) continue;
      const n = lerp(Q[0], Q[1], cl((c.rpm - .12) / .96, 0, 1.05)) * (1 + .006 * Math.sin(this.t * 7.3)), x = sm(Math.log(Q[2] * 1.25), Math.log(Q[3] * .95), Math.log(n)), me = this.g.car === c, cab = me && this.g.player.first && /truck|combine|tractor/.test(key) ? .62 : 1, k = Q[4] * (.42 + .58 * c.load) * cab * (me ? .8 : 1), far = 5, end = 420; r.k = lerp(r.k, k, 1 - Math.exp(-dt * 7)); this.place(r.a, c.p1, r.k * Math.cos(x * 1.5708), cl(n / Q[2], .5, 2.4), far, end); this.place(r.b, c.p1, r.k * Math.sin(x * 1.5708), cl(n / Q[3], .35, 1.9), far, end); if (cab < 1) for (const q of [r.a, r.b]) q.f.frequency.setTargetAtTime(1500, this.c.currentTime, .05);
      // tyres on the ground, and the front of the combine
      const s = Math.abs(c.v), su = c.surf, W = su === 'asphalt' || su === 'concrete' ? 'road' : su === 'gravel' ? 'gravelroad' : 'dirtroad'; if (r.wn !== W) { this.end(r.w, .3); r.w = null; r.wn = W; } if (s > .6 && d < 120) { r.w ||= this.ring(W); if (r.w) this.place(r.w, c.p1, sm(.5, 16, s) * (W === 'road' ? .7 : .9) * (c.wheelsOn ? 1 : 0), .7 + s * .022, 3, 120); } else if (r.w) r.w.g.gain.setTargetAtTime(0, this.c.currentTime, .1); if (key === 'combine' && c.s.header) { r.h ||= this.ring('header'); if (r.h) this.place(r.h, c.p1, c.chew > 0 ? 1 : .4, .8 + .3 * c.rpm, 5, 260); }
      if (c.slipT > .55 && s > 4 && W === 'road' && !(r.sk > this.t)) { r.sk = this.t + .55; this.at('skid', c.p1, cl(c.slipT * .5, .1, .5)); }
    }
  }
  // ---- slow things: five times a second
  look(dt) {
    const g = this.g, L = g.world.land, k = g.clock, h = k.hour, W = g.stage.wx, P = this.P, me = this.here, out = 1 - this.in, wind = G.uWind.value.z, T = k.temp;
    // how many trees are close, and the nearest water
    if ((this.scan = (this.scan || 0) - dt) <= 0) { this.scan = .8; let s = 0; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i * 3.4; s += L.woods(P.x + Math.cos(a) * r, P.z + Math.sin(a) * r); } this.woods = s / 9; const N = this.near; N.d = 1e9; for (const r of [2, 6, 11, 18, 27, 38, 52, 70, 95]) { if (N.d < 1e9) break; for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + r, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r, y = L.water(x, z); if (y !== null) { N.d = r; (N.p ||= new V()).set(x, y, z); break; } } } if (N.d < 1e9) N.pond = this.pond(N.p.x, N.p.z); }
    const rain = W.rain, storm = W.storm, wet = rain > .04, day = sm(5.7, 6.7, h) * (1 - sm(17.7, 18.9, h)), eve = Math.max(sm(17.9, 19.6, h), 1 - sm(4.8, 6.1, h)), open = P.y > L.y(P.x, P.z) + 6 ? 1 : .7;
    const F = cl(out + (me && me.r.open ? .55 : 0), 0, 1); this.outLP.frequency.setTargetAtTime(lerp(620, 15000, F * F), this.c.currentTime, .15); this.outG.gain.setTargetAtTime(lerp(.40, 1, F), this.c.currentTime, .15);
    this.bed('wind', (.20 + sm(.1, .7, wind) * .9) * open); this.bed('gale', sm(.5, 1, wind) * 1.1); this.bed('trees', sm(.05, .75, this.woods) * (.10 + sm(.12, .8, wind) * 1.05)); this.bed('grass', (1 - this.woods) * sm(.18, .8, wind) * .42);
    this.bed('birds', day * (.30 + .70 * Math.max(this.woods, .25)) * (h < 9.5 ? 1 : .55) * (1 - sm(.02, .3, rain)) * (1 - storm) * (wind > .7 ? .4 : 1)); this.bed('crickets', eve * sm(-1, 7, T) * (1 - sm(.05, .4, rain)) * .85 * (wind > .7 ? .4 : 1));
    this.bed('rain', wet ? sm(.02, .5, rain) * .9 : 0, .5); this.bed('downpour', sm(.45, 1, rain) * 1.0, .5); const tin = me && /barn|shop|shed|stand/.test(me.b.name), roof = me || g.car && g.player.first && g.car.id === 'truck'; this.bed('roofrain', roof && wet && !tin ? sm(.02, .8, rain) * 1.1 : 0, .3); this.bed('tinrain', roof && wet && tin ? sm(.02, .8, rain) * 1.25 : 0, .3);
    const O = g.world.b.oldhouse, od = O ? Math.hypot(P.x - O.pos.x, P.z - O.pos.z) : 1e9; this.bed('house', me && me.b === O ? .8 : od < 30 && eve > .5 ? .35 * (1 - od / 30) : 0, 1.6); this.bed('shimmer', g.odd && g.odd.L.mode === 'over' ? .8 : g.odd && g.odd.L.a > .3 ? .12 : 0, 1);
    // water, fires, the refrigerator, clocks
    const N = this.near; if (N.d < 1e9) { this.loop(N.pond ? 'lap' : 'creek', N.p, N.pond ? .25 + wind * .7 : 1); if (N.pond) this.hold('frogs', N.p, eve * sm(0, 8, T) * (1 - sm(.3, .9, wind)) * .5); }
    let fi = 0; for (const f of g.flames?.list || []) { if (f.k < .12 || fi > 2) continue; const d = f.p.distanceTo(P); if (d < 70) this.hold('fire' + (fi ? fi : ''), f.p, cl(f.k * (.35 + f.h * .5), 0, 1.2), 'fire'), fi++; }
    if (me && me.b.parts.fridge1 && !g.flag('dark:' + me.b.name)) this.hold('fridge', g.act.center(me.b.parts.fridge1), .8); if (me) for (const n in me.b.parts) if (/clock.*_m$/.test(n) && !me.b.parts[n].still) { const p = g.act.center(me.b.parts[n]); if (p.distanceTo(P) < 9 && (this.tk = (this.tk || 0) + dt) >= .98) { this.tk = 0; this.at('tick', p, /tall/.test(n) ? .9 : .45, { rate: (this.tt = !this.tt) ? .82 : .9 }); } }
    this.trouble(!!g.foes && g.foes.teams.some(T_ => T_.mean && T_.mode === 'war' && T_.L.some(q => !q.down && !q.gone && q.pd < 160))); if (this.want && out > .8 && !g.hero.dead) { this.cue(this.want, .5); this.want = null; } if (this.song && this.song.k !== 'theme' && (this.places.size || this.fight_)) { this.end(this.song, 2); this.song = null; }
    if ((this.next -= dt) <= 0) this.away(day, eve, wet, T);
  }
  hold(n, p, vol, k) { let r = this.loops.get(n); if (!r) this.loops.set(n, r = { r: null }); r.p = p; r.v = vol; r.rate = 1; r.t = this.t + .5; if (k && !r.r) r.r = this.ring(k); }
  pond(x, z) { return this.g.world.land.ponds.some(p => p.poly.some(([a, b]) => Math.hypot(x - a, z - b) < 30)); }
  // one thing far off: a bird, a crow, a train on a cold night
  away(day, eve, wet, T) {
    const g = this.g, L = g.world.land, P = this.P; this.next = rnd(2.5, 9); if (this.in > .5 && Math.random() < .5) return; const a = rnd(0, TAU), put = (d, up) => { const x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; return w.set(x, L.y(x, z) + up, z).clone(); }, r = Math.random(), h = g.clock.hour;
    if (day > .4 && !wet) { if (r < .62) this.at('chirp', put(rnd(9, 46), rnd(3, 9)), rnd(.5, 1) * (.4 + .6 * Math.max(this.woods, .2)), { rate: rnd(.9, 1.1) }); else if (r < .74) this.at('caw', put(rnd(70, 210), 14), 1); else if (r < .80) this.at('caws', put(rnd(120, 260), 16), .8); else if (r < .87) this.at('bird', put(rnd(12, 60), 6), .8); else if (r < .90) this.at('moo', put(rnd(190, 330), 2), 1); }
    else if (eve > .5) { this.next = rnd(6, 20); if (r < .30 && !wet) this.at('owl', put(rnd(50, 150), 10), 1); else if (r < .40 && T < 14) this.at('howl', put(rnd(260, 620), 6), 1); else if (r < .46 && !wet) this.at('pack', put(rnd(330, 800), 6), 1.2, { rate: 1 }); else if (r < .50 && (h > 21.5 || h < 4.5) && !(this.tr > this.t)) { this.tr = this.t + 520; this.at('train', put(900, 10), 1.5, { rate: 1 }); } else if (r < .56) this.at('moo', put(rnd(160, 300), 2), .7); else if (r < .62 && this.here && /farmhouse|aframe|oldhouse/.test(this.here.b.name)) this.at('creak', put(4, 2.5).setY(P.y + 1.6), .25); }
  }
  // ---- every picture
  frame(dt) {
    const g = this.g, c = this.c; if (!c) return; this.t += dt; if (this.queue.length && (this.wq = (this.wq || 0) + dt) > .03) { this.wq = 0; this.buf(this.queue.pop()); }
    if (c.state !== 'running' && !this.test) return; const stop = !g.started || g.paused && !g.sim; if (stop !== this.quiet) { this.quiet = stop; this.hush.gain.setTargetAtTime(stop ? g.started ? .22 : 0 : 1.45, c.currentTime, stop ? .2 : .5); } if (stop) { for (const L of this.loops.values()) L.t = this.t + .1; return; }
    const cam = g.stage.cam; this.P.copy(cam.position); this.R.setFromMatrixColumn(cam.matrixWorld, 0); this.F.setFromMatrixColumn(cam.matrixWorld, 2).negate(); this.in = g.stage.indoor; this.here = this.in > .3 ? this.room(this.P) : null; if ((this.slow -= dt) <= 0) { this.look(.2 - Math.min(0, this.slow)); this.slow = .2; } this.runLoops(); this.runPlaces(); this.engines(dt);
  }
}
