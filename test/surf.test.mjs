import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The game is one HTML file. Its wave and physics sit in a script of their own, with no DOM in it.
const html = readFileSync(new URL('../public/games/surf/index.html', import.meta.url), 'utf8');
const { Wave, Ride, Autopilot, knot } = new Function(`${html.match(/<script id="sim">([\s\S]*?)<\/script>/)[1]}; return SurfSim;`)();

const none = () => ({ left: 0, right: 0, up: 0, down: 0, jump: false });

// Turns up the face and back down between two heights, the way a surfer pumps.
function pump({ angle = 1.1, low = 5, high = 8.4, extra = () => {} } = {}) {
  let up = false;
  return (r) => {
    const i = none(), look = knot(r.c) + Math.sin(r.psi) * r.v * .16;
    if (up ? look > high : look < low) up = !up;
    if (r.mode === 'air') return i;
    const off = (up ? angle : -angle) - r.psi - r.turn * .08;
    if (off > .12) i.left = 1;
    if (off < -.12) i.right = 1;
    extra(i, r, up);
    return i;
  };
}
const jumper = () => pump({ low: 5.4, high: 9.8, extra: (i, r, up) => { i.jump = up && knot(r.c) > 8.2; } });

function surf(player, seconds, each = () => {}) {
  const wave = new Wave(), r = new Ride(wave), events = [], dt = 1 / 60;
  let t = 0, sum = 0, n = 0;
  for (; t < seconds && r.mode !== 'wipe'; t += dt) {
    wave.update(dt); r.step(dt, player(r)); each(r);
    events.push(...r.events.splice(0));
    sum += r.v; n++;
  }
  return { r, t, events, speed: sum / n, tricks: events.filter((e) => e.type === 'trick'), why: events.find((e) => e.type === 'wipe')?.why };
}

test('loads nothing from other sites except Three.js', () => {
  for (const url of html.match(/https?:\/\/[^\s'"`)<]+/g)) assert.match(url, /^https:\/\/(cdn\.jsdelivr\.net\/npm|unpkg\.com)\/three@[\d.]+\/build\/three\.module\.js$/);
});

test('coasting is not enough: the whitewater catches up', () => {
  const run = surf(none, 120);
  assert.equal(run.why, 'Caught by the whitewater');
  assert.ok(run.t > 15, `only lasted ${run.t.toFixed(1)} s`);
});

test('pumping up and down the face is faster than coasting, and keeps you ahead', () => {
  const pumping = surf(pump({ angle: .75 }), 60), coasting = surf(none, 60);
  assert.ok(pumping.speed > coasting.speed + 1, `${pumping.speed.toFixed(1)} against ${coasting.speed.toFixed(1)} m/s`);
  assert.equal(pumping.why, undefined);
});

test('flying off the lip and landing straight scores', () => {
  const run = surf(jumper(), 40);
  assert.ok(run.events.some((e) => e.type === 'launch'));
  assert.ok(run.tricks.some((e) => e.name === 'Air' && e.points >= 200));
});

test('landing sideways is a wipeout', () => {
  const run = surf(jumper(), 40, (r) => { if (r.mode === 'air') { r.air.spin = Math.PI; r.air.rate = 0; } });
  assert.equal(run.why, 'Landed sideways');
});

test('stalling into the barrel and coming out scores', () => {
  // The lip throws ahead of a surfer holding a mid-face line, then lets go again.
  const run = surf(pump({ angle: .5, low: 5.6, high: 7.6 }), 90, (r) => { r.safe = 9; r.wave.peel += (r.z + 4 + 9 * r.wave.barrel - r.wave.peel) * .02 * (r.time % 20 < 14); });
  assert.ok(run.tricks.some((e) => e.name === 'Barrel'));
});

test('tricks in a row multiply, and the combo runs out', () => {
  const wave = new Wave(), r = new Ride(wave);
  r.trick('Carve', 100); r.trick('Carve', 100);
  assert.equal(r.score, 300);
  assert.equal(r.combo, 3);
  for (let i = 0; i < 60 * 5.2; i++) { wave.update(1 / 60); r.step(1 / 60, none()); }
  assert.equal(r.combo, 1);
});

test('the ride behind the start screen never falls', () => {
  const wave = new Wave(), r = new Ride(wave), pilot = new Autopilot();
  r.demo = true;
  for (let i = 0; i < 60 * 90; i++) {
    wave.update(1 / 60, r); r.step(1 / 60, pilot.drive(r)); r.events.length = 0;
    assert.equal(r.mode, 'ride');
    const ahead = wave.ahead(r.z);
    assert.ok(ahead > 6 && ahead < 20, `${ahead.toFixed(1)} m ahead`);
  }
});
