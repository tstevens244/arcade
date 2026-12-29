import { SIZE, DIRS, newGame, turn, step, delay } from './logic.js';

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const BEST_KEY = 'arcade.snake.best';
const KEYS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
};

let game = newGame();
let state = 'ready'; // ready, playing, paused or over
let timer;
let best = 0;
try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* storage is blocked */ }

function saveBest() {
  if (game.score <= best) return;
  best = game.score;
  try { localStorage.setItem(BEST_KEY, best); } catch { /* storage is blocked */ }
}

function draw() {
  const px = Math.round(canvas.clientWidth * devicePixelRatio);
  if (canvas.width !== px) canvas.width = canvas.height = px;
  const c = px / SIZE;
  const mid = ([x, y]) => [(x + .5) * c, (y + .5) * c];

  ctx.fillStyle = '#14523f';
  ctx.fillRect(0, 0, px, px);
  ctx.fillStyle = '#185c47';
  for (let y = 0; y < SIZE; y++) for (let x = y % 2; x < SIZE; x += 2) ctx.fillRect(x * c, y * c, c, c);

  if (game.apple) {
    const [x, y] = mid(game.apple);
    ctx.fillStyle = '#e04a33';
    ctx.beginPath(); ctx.arc(x, y + c * .05, c * .36, 0, 7); ctx.fill();
    ctx.fillStyle = '#9ccf52';
    ctx.beginPath(); ctx.ellipse(x + c * .12, y - c * .34, c * .16, c * .08, -.5, 0, 7); ctx.fill();
  }

  const body = game.snake.map(mid);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = '#f7c62f';
  ctx.lineWidth = c * .74;
  ctx.beginPath();
  body.forEach((p) => ctx.lineTo(...p));
  ctx.stroke();

  const [hx, hy] = body[0];
  const [dx, dy] = DIRS[game.dir];
  ctx.fillStyle = '#ffd95c';
  ctx.beginPath(); ctx.arc(hx, hy, c * .44, 0, 7); ctx.fill();
  for (const side of [-1, 1]) {
    const ex = hx + (dx * .14 - dy * side * .2) * c;
    const ey = hy + (dy * .14 + dx * side * .2) * c;
    ctx.fillStyle = '#fff6dc';
    ctx.beginPath(); ctx.arc(ex, ey, c * .14, 0, 7); ctx.fill();
    ctx.fillStyle = '#1d1a14';
    ctx.beginPath(); ctx.arc(ex + dx * c * .05, ey + dy * c * .05, c * .075, 0, 7); ctx.fill();
  }
}

function showScore() {
  $('score').textContent = game.score;
  $('best').textContent = best;
}

function setState(next, title, text, button) {
  state = next;
  clearTimeout(timer);
  $('pause').disabled = state !== 'playing';
  $('panel').hidden = state === 'playing';
  if (state === 'playing') {
    timer = setTimeout(tick, delay(game.score));
    return;
  }
  $('title').textContent = title;
  $('text').textContent = text;
  $('start').textContent = button;
  $('start').focus({ preventScroll: true });
}

function tick() {
  step(game);
  if (game.over) {
    const record = game.score > best;
    saveBest();
    const points = `You ate ${game.score} ${game.score === 1 ? 'apple' : 'apples'}.`;
    setState('over', game.won ? 'You filled the board!' : 'Game over', record ? `${points} New best!` : points, 'Play again');
  } else {
    timer = setTimeout(tick, delay(game.score));
  }
  showScore();
  draw();
}

function start() {
  if (state === 'over') game = newGame();
  showScore();
  setState('playing');
  draw();
}

function pause() {
  if (state === 'playing') setState('paused', 'Paused', 'Take your time.', 'Keep going');
}

function steer(dir) {
  if (state === 'ready') start();
  if (state === 'playing') turn(game, dir);
}

$('start').addEventListener('click', start);
$('pause').addEventListener('click', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (KEYS[e.code]) {
    e.preventDefault();
    steer(KEYS[e.code]);
  } else if (state === 'playing' && (e.code === 'Space' || e.code === 'Escape')) {
    e.preventDefault();
    pause();
  }
});

for (const b of document.querySelectorAll('[data-dir]')) {
  b.addEventListener('pointerdown', () => steer(b.dataset.dir));
}

// Swipes steer as soon as the finger has moved far enough, without waiting for it to lift.
let from = null;
canvas.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; });
canvas.addEventListener('pointermove', (e) => {
  if (!from) return;
  const dx = e.clientX - from[0];
  const dy = e.clientY - from[1];
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  from = [e.clientX, e.clientY];
});
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { from = null; });

new ResizeObserver(draw).observe(canvas);
showScore();
