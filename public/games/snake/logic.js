// Snake rules, kept free of drawing and input so they can be tested in Node.
export const SIZE = 17;
export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const same = (a, b) => a[0] === b[0] && a[1] === b[1];

function placeApple(snake, random) {
  const free = [];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (!snake.some((part) => same(part, [x, y]))) free.push([x, y]);
    }
  }
  return free.length ? free[Math.floor(random() * free.length)] : null;
}

export function newGame() {
  return { snake: [[5, 8], [4, 8], [3, 8]], dir: 'right', turns: [], apple: [12, 8], score: 0, over: false, won: false };
}

// Queues up to two turns, so quick key presses between steps aren't lost.
export function turn(game, dir) {
  const last = DIRS[game.turns.at(-1) ?? game.dir];
  const next = DIRS[dir];
  const sameAxis = (last[0] === 0) === (next[0] === 0);
  if (sameAxis || game.turns.length >= 2) return;
  game.turns.push(dir);
}

export function step(game, random = Math.random) {
  if (game.over) return;
  game.dir = game.turns.shift() ?? game.dir;
  const [dx, dy] = DIRS[game.dir];
  const head = [game.snake[0][0] + dx, game.snake[0][1] + dy];
  const ate = same(head, game.apple);
  // The tail moves out of the way unless the snake is growing.
  const body = ate ? game.snake : game.snake.slice(0, -1);
  const hitWall = head.some((n) => n < 0 || n >= SIZE);
  if (hitWall || body.some((part) => same(part, head))) {
    game.over = true;
    return;
  }
  game.snake = [head, ...body];
  if (ate) {
    game.score++;
    game.apple = placeApple(game.snake, random);
    if (!game.apple) game.over = game.won = true;
  }
}

// Milliseconds between steps: starts gentle and speeds up with the score.
export const delay = (score) => Math.max(75, 150 - score * 3);
