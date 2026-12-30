// Starts everything in order, shows the title, and keeps the picture smooth.
import * as THREE from '../vendor/three.js';
import { Game } from './game/game.js';
import { PRESETS, guess } from './engine/quality.js';
import { SETTINGS, keepSettings } from './ui/settings.js';
import { Fx } from './game/fx.js';
import { Flames } from './game/flame.js';
import { Shades } from './game/shades.js';
import { Vehicles } from './game/vehicles.js';
import { Hero } from './game/hero.js';
import { People } from './game/people.js';
import { Fight } from './game/fight.js';
import { Bag, Things } from './game/bag.js';
import { Interact } from './game/interact.js';
import { Doors } from './game/doors.js';
import { Border } from './game/border.js';
import { Clock } from './game/clock.js';
import { Life } from './game/life.js';
import { Story } from './game/story.js';
import { Stash } from './game/stash.js';
import { Work } from './game/work.js';
import { Tools } from './game/tools.js';
import { Fish } from './game/fish.js';
import { Wild } from './game/wild.js';
import { GetIn } from './game/getin.js';
import { Foes } from './game/foes.js';
import { RC } from './game/rc.js';
import { House } from './game/house.js';
import { Odd } from './game/odd.js';
import { Sound } from './game/sound.js';
import { Save } from './game/save.js';
import { Hud } from './ui/hud.js';
import { Panels } from './ui/panels.js';
import { Mini } from './ui/minimap.js';

const Q = new URLSearchParams(location.search), $ = id => document.getElementById(id), canvas = $('c'), TEST = Q.get('test') === '1';
const fail = m => { window.fail ||= m; const e = $('err'); e.textContent = m; e.hidden = false; $('load')?.remove(); }; window.addEventListener('error', e => { if (!window.g?.started) fail('Something went wrong while loading. ' + (e.message || '')); }); window.addEventListener('unhandledrejection', e => { if (!window.g?.started) fail('Something went wrong while loading. ' + String(TEST ? e.reason?.stack || e.reason : e.reason?.message || e.reason)); });
const part = (f, t) => { const b = $('lb'); if (b) { b.style.transform = `scaleX(${Math.min(1, f)})`; if (t) $('lt').textContent = t; } };
const pick = () => { const c = document.createElement('canvas'), gl = c.getContext('webgl2'); if (!gl) return null; const n = guess(gl); gl.getExtension('WEBGL_lose_context')?.loseContext(); return n; };

async function start() {
  const fonts = Promise.race([Promise.allSettled(['400 40px Osw', '700 40px Osw', '40px Hand', '40px Type', '40px Kid', '40px Grace', '40px Rock', '40px Rye'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 6000))]);   // the painted signs need them
  const auto = pick(); if (!auto) return fail('This game needs WebGL 2, which this browser does not offer. A current version of Chrome, Edge, Firefox or Safari will run it.');
  if (!TEST && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) await new Promise(go => { const b = document.createElement('button'), a = document.createElement('a'); b.className = a.className = 'btn'; b.textContent = 'Load it anyway'; b.onclick = () => { part(0, 'Opening the gate'); go(); }; a.textContent = 'Back to the arcade'; a.href = '../../'; $('lt').replaceChildren('This one needs a keyboard and a mouse or trackpad, so play it on a computer. It is a big download, too.', document.createElement('br'), document.createElement('br'), a, ' ', b); });
  const name = Q.get('q') || (SETTINGS.q === 'auto' ? SETTINGS.auto || auto : SETTINGS.q), q = { ...PRESETS[name] || PRESETS.medium }; for (const [k, n] of [['cw', 'cloudW'], ['msaa', 'msaa'], ['sh', 'shadow'], ['kitSize', 'kitSize'], ['tr', 'terrainRange']]) if (Q.get(k)) q[n] = +Q.get(k);
  const g = window.g = new Game(canvas, q), base = new URL('../assets/', import.meta.url).href; const fit = () => g.stage.resize(innerWidth, innerHeight, devicePixelRatio); addEventListener('resize', fit); fit(); g.camRoll = 0;
  await g.load(base, (f, t) => part(f * .72, t), { only: Q.get('b') ? Q.get('b').split(',') : undefined, noTrees: Q.get('nt') === '1', noCrops: Q.get('nc') === '1' });
  const M = g.world.models; part(.73, 'Filling pockets'); await M.load(base + 'build/items.kit');
  g.fx = g.add(new Fx(g)); g.flames = g.add(new Flames(g)); g.shades = g.add(new Shades(g)); g.parkAt = park(g); part(.76, 'Checking the oil'); const C = g.add(new Vehicles(g)); await C.start(); C.cart.park(-13.6, 12.6, 2.6); C.by.utv2.show(false);
  part(.80, 'Finding a pair of boots'); g.people = await new People(g).start(); g.hero = g.add(new Hero(g)); await g.hero.start((window.save0 = null, 'hero_m'));
  g.bag = new Bag(g); g.things = g.add(new Things(g)); g.act = g.add(new Interact(g)); g.doors = g.add(new Doors(g)); g.clock = g.add(new Clock(g)); g.fight = g.add(new Fight(g)); g.hud = new Hud(g); g.life = g.add(new Life(g)); g.story = g.add(new Story(g)); g.pan = g.add(new Panels(g)); g.save = g.add(new Save(g)); g.stash = g.add(new Stash(g)); g.work = g.add(new Work(g)); g.tools = g.add(new Tools(g)); g.fish = g.add(new Fish(g));
  part(.85, 'Counting cattle'); g.wild = g.add(new Wild(g)); await g.wild.start(f => part(.85 + f * .08)); part(.93, 'Waking the neighbors'); g.getin = g.add(new GetIn(g)); g.foes = g.add(new Foes(g)); await g.foes.start_(); g.rc = g.add(new RC(g)); g.border = g.add(new Border(g)); g.house = g.add(new House(g)); g.odd = g.add(new Odd(g)); g.sound = g.add(new Sound(g)); part(.96, 'Tuning the radio'); g.sound.load(base);
  // a little physics first, so that rays have something to hit
  await fonts; g.spots.length = 0; g.phys.near([[0, 0, 30, 30], [-60, -1230, 40, 10], [-264, -487, 40, 10], [57, 0, 30, 4]], 9); g.phys.w.step(); g.doors.start(); g.stash.start(); g.work.start(); g.tools.start(); g.fish.start?.(); g.rc.start?.(); g.house.start?.(); g.odd.start?.();
  g.add(g.hud); g.add(new Mini(g)); g.add({ late: (dt) => view(g, dt) }); g.apply = () => { g.set.fov = SETTINGS.fov; g.set.bob = SETTINGS.bob; g.set.mode = SETTINGS.mode; g.input.sens = SETTINGS.sens; g.input.invert = !!SETTINGS.invert; g.sound.volume?.(SETTINGS.vol); }; g.apply();
  g.begin = (o, who) => begin(g, o, who); g.clock.hour = 7.6; g.clock.push(); part(.98, 'Letting the picture settle'); g.player.place(8, g.world.land.y(8, 22), 22, 0); g.hud.fadeK = g.hud.fadeTo = 0; await new Promise(r => setTimeout(r, 30)); g.frame(performance.now(), !TEST); if (!TEST) await warm(g); part(1); $('load')?.classList.add('go'); setTimeout(() => $('load')?.remove(), 900); window.ready = true;
  if (TEST) return; g.pan.title(); let last = 0; const loop = t => { requestAnimationFrame(loop); smooth(g, t - last); last = t; try { g.frame(t); } catch (e) { broke(g, e); } }; requestAnimationFrame(loop); canvas.addEventListener('mousedown', () => { if (g.started && !g.ui && !g.input.locked) { g.paused = false; g.input.lock(); } });
}
// where the machines stand on the first morning
const park = g => { const D = Math.PI / 180, u = g.mark('pasturebarn', 'utv'), t = g.world.b.aframe ? new THREE.Vector3(3.2, -2.7, 7.0).applyMatrix4(g.world.b.aframe.root.matrixWorld) : new THREE.Vector3(-53, -4, -1233); return { truck: [15.2, 14.0, -128 * D], atv: [-11.6, 9.0, 160 * D], utv: u ? [u.p.x, u.p.z, u.ry, u.p.y] : [40, -78, 0], utv2: [22, 20, 2.2], tractor: [t.x, t.z, 90 * D, t.y], combine: [21, -284, 90 * D] }; };
// draw a few places once while the loading picture is still up, so nothing has to be prepared in the middle of play
const PEEK = [[4, 1.6, 6, 0, 1.2, 0], [-262, 1.8, -460, -262, 2, -490], [-200, 1.8, -800, -190, 2, -830], [71, 1.8, -80, 71, 1.5, -120]];
async function warm(g) { const W = g.clock.wx, r = W.rain, L = g.world.land; for (const [i, p] of PEEK.entries()) { g.peek = [p[0], L.y(p[0], p[2]) + p[1], p[2], p[3], L.y(p[3], p[5]) + p[4], p[5]]; W.rain = i === 3 ? 1 : r; g.frame(performance.now()); part(.985 + i * .003); await new Promise(f => setTimeout(f)); } W.rain = r; g.peek = null; }
// behind the title: a slow look round the place
const SHOTS = [[[34, 5.2, 46], [6, 1.6, 6], [22, 4.4, 50], [-6, 2, 0]], [[-46, 3.2, 6], [-78, 1, 26], [-40, 2.6, 16], [-84, 1, 34]], [[-250, 3.4, -448], [-264, 2.6, -486], [-276, 3.2, -450], [-262, 3, -486]], [[-10, -4.2, -1198], [-58, -.4, -1230], [4, -5.4, -1210], [-58, -.6, -1230]]], a_ = new THREE.Vector3(), b_ = new THREE.Vector3(), c_ = new THREE.Vector3();
function view(g, dt) { if (g.started) return; if (g.peek) { const c = g.stage.cam, p = g.peek; c.position.set(p[0], p[1], p[2]); c.fov = 60; c.updateProjectionMatrix(); c.lookAt(p[3], p[4], p[5]); return; } const T = 15, t = g.vt = (g.vt || 0) + dt, i = Math.floor(t / T) % SHOTS.length, k = t / T % 1, S = SHOTS[i], y = g.world.land; a_.fromArray(S[0]); b_.fromArray(S[2]); a_.lerp(b_, k); c_.fromArray(S[1]); b_.fromArray(S[3]); c_.lerp(b_, k); const gy = y.y(S[1][0], S[1][2]); a_.y += gy; c_.y += gy; a_.y = Math.max(a_.y, y.y(a_.x, a_.z) + 1.2); const cam = g.stage.cam; cam.position.copy(a_); cam.fov = 50; cam.updateProjectionMatrix(); cam.lookAt(c_); g.time += dt; g.hud.fade(k > .955 || k < .03 && t > 1 ? .85 : 0); if (g.hero) g.hero.show = false; }
async function begin(g, o, who) {
  if (g.starting) return; g.starting = true; g.hud.fade(1); await new Promise(r => setTimeout(r, 520)); g.pan.shut(); await g.hero.start(o ? o.hero : who || 'hero_m'); g.hero.show = true; if (o) { if (o.mode) { SETTINGS.mode = o.mode; keepSettings(); } g.save.open(o); } else { g.clock.hour = 7.15; g.clock.set(1); const m = g.mark('farmhouse', 'chores'), p = m && g.life.stand(m.p, .9, 1.7) || new THREE.Vector3(4, g.world.land.y(4, 24), 24); g.player.place(p.x, p.y, p.z, m ? Math.atan2(-(m.p.x - p.x), -(m.p.z - p.z)) : 0); g.player.pitch = -.25; }
  g.apply(); g.clock.push(); g.wild.begin?.(o); g.started = true; g.starting = false; g.paused = false; g.ui = null; g.input.clear(); if (!TEST) g.input.lock(); canvas.focus({ preventScroll: true }); g.hud.fade(0); g.hud.slots(); g.sound.start?.(); if (!o) setTimeout(() => g.hud.feed(`<b>${g.clock.date()}</b>`, 'Day 1 on the farm', true), 1600); g.tell('begin', o);
}
// lower the sharpness when frames come late, raise it again when there is room
let slow = 0, n = 0, sum = 0, bad = 0;
function smooth(g, dt) {
  if (!SETTINGS.dyn || document.hidden || dt > 250 || dt <= 0) return; sum += dt; if (++n < 40) return; const a = sum / n; n = sum = 0; const S = g.stage; if (a > 19.5) slow++; else if (a < 17.4) slow--; else slow = 0; const k = S.scaleK; if (slow >= 2 && k > .56) { S.scaleK = Math.max(.55, k * (a > 28 ? .82 : .91)); slow = 0; S.resize(innerWidth, innerHeight, devicePixelRatio); } else if (slow <= -7 && k < 1) { S.scaleK = Math.min(1, k * 1.05); slow = 0; S.resize(innerWidth, innerHeight, devicePixelRatio); }
  if (g.started && !g.paused && a > 34 && S.scaleK <= .56) { if (++bad === 12) { const L = ['low', 'medium', 'high', 'ultra'], i = L.indexOf(g.q.name); if (i > 0 && SETTINGS.q === 'auto') { SETTINGS.auto = L[i - 1]; keepSettings(); g.hud.feed('<b>This computer would like a lighter picture</b>', 'It will use one the next time the game loads. Settings, Save and reload does it now.', true); } } } else bad = 0;
}
function broke(g, e) { console.error(e); g.bugs = (g.bugs || 0) + 1; if (g.bugs === 1) { try { g.save.write(true); } catch { } } if (g.bugs > 40) { g.paused = true; fail('The game hit a problem and stopped. Your last save is kept: reload the page to go on.'); throw e; } }
start().catch(e => fail('Something went wrong while loading. ' + (TEST ? e.stack || e : e.message || e)));
