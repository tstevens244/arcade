import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The game is one HTML file. Its wave and physics sit in a script of their own, with no DOM in it.
const html = readFileSync(new URL('../public/games/surf/index.html', import.meta.url), 'utf8');
const { Wave, Ride, Autopilot, TRICKS, knot } = new Function(`${html.match(/<script id="sim">([\s\S]*?)<\/script>/)[1]}; return SurfSim;`)();

const none = () => ({ left: 0, right: 0, up: 0, down: 0, jump: false, a: false, b: false, c: false });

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

// Holds some keys for a while on a wave that can't end the ride, then lets go.
function hold(keys, seconds, { every = {} } = {}) {
  return surf((r) => ({ ...none(), ...every, ...(r.time > 1 && r.time < 1 + seconds ? Object.fromEntries([...keys].map((k) => [k, true])) : {}) }), 1 + seconds + 2, (r) => { r.safe = 9; });
}
// Takes off, holds the keys from just after takeoff, and stops after landing.
function fly(keys, { from = .1, seconds = .5 } = {}) {
  const jump = jumper(); let landed = false;
  return surf((r) => {
    if (r.mode !== 'air' || landed) return landed ? none() : jump(r);
    const i = none(); if (r.air.time > from && r.air.time < from + seconds) for (const k of keys) i[k] = k.length > 1 ? 1 : true;
    return i;
  }, 40, (r) => { r.safe = 9; if (r.events.some((e) => e.type === 'land')) landed = true; });
}

test('each trick key and pair of keys does its own trick on the wave', () => {
  for (const [keys, name] of [['a', 'Soul arch'], ['b', 'Hang five'], ['c', 'Slide 360'], ['ab', 'Hang ten'], ['bc', 'Handstand'], ['ac', 'Coffin']]) {
    const run = hold(keys, 2);
    assert.deepEqual(run.tricks.map((e) => e.name), [name]);
    assert.equal(run.why, undefined);
  }
});

test('holding a trick longer scores more, and harder tricks score more than easy ones', () => {
  const points = (keys, seconds) => hold(keys, seconds).tricks[0].points;
  assert.ok(points('a', 3) > points('a', 1.2));
  for (const pair of ['ab', 'bc', 'ac']) for (const one of 'ab') assert.ok(points(pair, 2.5) > points(one, 2.5), `${pair} against ${one}`);
});

test('two keys pressed a moment apart still count as a pair', () => {
  const run = surf((r) => ({ ...none(), b: r.time > 1 && r.time < 3, c: r.time > 1.05 && r.time < 3 }), 5, (r) => { r.safe = 9; });
  assert.deepEqual(run.tricks.map((e) => e.name), ['Handstand']);
});

test('a direction key changes what a trick key does in the air', () => {
  for (const [keys, name] of [[['a'], 'Indy'], [['b'], 'Method'], [['c'], 'Shove-it'], [['down', 'c'], 'Kickflip'], [['down', 'a'], 'Backflip'], [['up', 'b'], 'Superman'], [['left', 'down', 'a'], 'Rodeo flip']]) {
    const run = fly(keys);
    assert.ok(run.tricks.some((e) => e.name === name), `${keys} gave ${run.tricks.map((e) => e.name)} ${run.why ?? ''}`);
  }
});

test('landing before a flip has come round is a wipeout', () => {
  const why = [1, 1.1, 1.2, 1.3].map((from) => fly(['down', 'a'], { from }).why);
  assert.ok(why.includes('Landed before the trick was done'), String(why));
  assert.equal(fly(['down', 'a'], { from: .5 }).why, undefined);
});

test('every trick key on the start screen leads to a trick', () => {
  const list = html.match(/onwave: \{([^}]*)\},\s*inair: \{([^}]*)\}/), ids = [...`${list[1]},${list[2]}`.matchAll(/(\w+): '/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((id) => id !== 'spin').sort(), Object.keys(TRICKS).sort());
});

test('the ride behind the start screen never falls', () => {
  const wave = new Wave(), r = new Ride(wave), pilot = new Autopilot(), shown = new Set();
  r.demo = true;
  for (let i = 0; i < 60 * 90; i++) {
    wave.update(1 / 60, r); r.step(1 / 60, pilot.drive(r, true)); for (const e of r.events.splice(0)) if (e.type === 'try') shown.add(e.id);
    assert.equal(r.mode, 'ride');
    const ahead = wave.ahead(r.z);
    assert.ok(ahead > 6 && ahead < 20, `${ahead.toFixed(1)} m ahead`);
  }
  assert.equal(shown.size, 6, 'shows every trick that is done on the wave');
});
