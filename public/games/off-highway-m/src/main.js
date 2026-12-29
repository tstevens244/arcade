import { Game } from './game/game.js';
import { PRESETS, guess } from './engine/quality.js';

const Q = new URLSearchParams(location.search), $ = id => document.getElementById(id), canvas = $('c');
const fail = m => { window.fail = m; $('err') && ($('err').textContent = m, $('err').hidden = false); }; addEventListener('error', e => fail(e.message)); addEventListener('unhandledrejection', e => fail(String(e.reason?.stack || e.reason)));
const base = new URL('../assets/', import.meta.url).href, q = { ...PRESETS[Q.get('q') || 'medium'] }; for (const [k, n] of [['cw', 'cloudW'], ['msaa', 'msaa'], ['sh', 'shadow'], ['kitSize', 'kitSize'], ['tr', 'terrainRange']]) if (Q.get(k)) q[n] = +Q.get(k);
const g = window.g = new Game(canvas, q); const fit = () => g.stage.resize(innerWidth, innerHeight, devicePixelRatio); addEventListener('resize', fit); fit();
await g.load(base, (f, t) => { window.part = [f, t]; }, { only: Q.get('b') ? Q.get('b').split(',') : undefined, noTrees: Q.get('nt') === '1', noCrops: Q.get('nc') === '1' });
g.player.place(4, g.world.land.y(4, 24), 24, 0); window.ready = true; if (!Q.get('test')) { g.paused = false; const loop = t => { g.frame(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop); canvas.addEventListener('click', () => g.input.lock()); }
