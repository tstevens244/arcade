// Choices that belong to this browser, not to one saved game.
const KEY = 'arcade.off-highway-m.set';
export const SETTINGS = { q: 'auto', dyn: 1, fov: 70, sens: 1, invert: 0, bob: 1, vol: .8, music: .7, mode: 'drop', mini: 'near', miniTurn: 1 };
try { Object.assign(SETTINGS, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { }
export const keepSettings = () => { try { localStorage.setItem(KEY, JSON.stringify(SETTINGS)); } catch { } };
