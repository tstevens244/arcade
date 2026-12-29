import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, newGame, turn, step, delay } from '../public/games/snake/logic.js';

test('moves forward without growing', () => {
  const g = newGame();
  step(g);
  assert.deepEqual(g.snake, [[6, 8], [5, 8], [4, 8]]);
});

test('eating an apple grows the snake, scores, and places a new apple off the snake', () => {
  const g = newGame();
  g.apple = [6, 8];
  step(g, () => 0.5);
  assert.equal(g.score, 1);
  assert.equal(g.snake.length, 4);
  assert.ok(!g.snake.some((p) => String(p) === String(g.apple)));
});

test('cannot reverse, even with two quick turns', () => {
  const g = newGame();
  turn(g, 'left');
  assert.deepEqual(g.turns, []);
  turn(g, 'up');
  turn(g, 'down');
  assert.deepEqual(g.turns, ['up']);
  turn(g, 'left');
  step(g); step(g);
  assert.equal(g.over, false);
  assert.equal(g.dir, 'left');
});

test('hitting a wall ends the game', () => {
  const g = newGame();
  g.apple = [0, 0];
  for (let i = 0; i < SIZE; i++) step(g);
  assert.equal(g.over, true);
  assert.equal(g.won, false);
});

test('hitting its body ends the game, but following its tail is safe', () => {
  const loop = { ...newGame(), snake: [[5, 5], [5, 6], [6, 6], [6, 5]], dir: 'right', turns: [], apple: [0, 0] };
  step(loop);
  assert.equal(loop.over, false);
  const crash = { ...newGame(), snake: [[5, 5], [5, 6], [6, 6], [6, 5], [6, 4]], dir: 'right', turns: [], apple: [0, 0] };
  step(crash);
  assert.equal(crash.over, true);
});

test('filling the board wins', () => {
  const cells = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) cells.push([y % 2 ? SIZE - 1 - x : x, y]);
  const g = { ...newGame(), snake: cells.slice(1), dir: 'left', turns: [], apple: [0, 0] };
  step(g);
  assert.equal(g.won, true);
  assert.equal(g.apple, null);
});

test('speeds up to a limit', () => {
  assert.equal(delay(0), 150);
  assert.equal(delay(500), 75);
});
