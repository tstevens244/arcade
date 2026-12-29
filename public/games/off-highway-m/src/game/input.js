// Keyboard and mouse. Holds what is down, what was just pressed, and how far the mouse moved.
// A wheel sends one big step for each click of it, a trackpad a stream of small ones: this makes an even pace out of both
export const notches = (px = 90) => {
  let t = -1e9, w = 0, a = 0;
  return e => { const d = e.deltaY, s = Math.sign(d), rest = e.timeStamp - t > 80; if (!s) return 0; t = e.timeStamp; if (rest || e.deltaMode || Math.abs(e.wheelDeltaY || 0) >= 120 && e.wheelDeltaY % 120 === 0) { a = 0; w = s; return s; } if (s !== w) a = 0; w = s; a += Math.abs(d); if (a < px) return 0; a = 0; return s; };
};
const MAC = /mac/i.test(navigator.userAgentData?.platform || navigator.platform || ''), ALSO = { KeyG: 'M2' };   // G does what the right button does, because a trackpad cannot press both buttons at once
export class Input {
  constructor(el) {
    this.el = el; this.down = new Set(); this.hit = new Set(); this.taps = new Set(); this.up = new Set(); this.mx = this.my = 0; this.wheel = 0; this.locked = false; this.on = true; this.onLock = null; this.sens = 1; this.invert = false; this.typing = false; this.want = 0; const notch = notches(130);
    const press = k => { this.hit.add(k); this.taps.add(k); this.down.add(k); }, lift = k => { this.down.delete(k); this.up.add(k); };
    addEventListener('keydown', e => { if (this.typing) return; if (KEEP.has(e.code) || this.locked && !e.metaKey && !(e.ctrlKey && e.code !== 'ControlLeft')) e.preventDefault(); if (!e.repeat) { press(e.code); if (ALSO[e.code]) press(ALSO[e.code]); } });
    addEventListener('keyup', e => { if (e.key === 'Meta') return this.down.clear(); lift(e.code); if (ALSO[e.code]) lift(ALSO[e.code]); }); addEventListener('blur', () => this.clear());
    el.addEventListener('mousedown', e => press('M' + e.button)); addEventListener('mouseup', e => lift('M' + e.button)); el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (!this.locked) return; const x = e.movementX || 0, y = e.movementY || 0; if (Math.abs(x) > 420 || Math.abs(y) > 420) return; this.mx += x; this.my += y; }); addEventListener('wheel', e => { if (this.locked) this.wheel += notch(e); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; if (this.locked) this.want = 0; this.clear(); this.onLock && this.onLock(this.locked); });
  }
  // Browsers refuse the mouse for about a second after Escape, so ask again for a while. After that a click does it.
  lock() { this.asked = true; this.want = performance.now() || 1; this.ask(!MAC); }
  ask(raw) { if (!this.want || this.locked) return; const no = () => { if (raw) return this.ask(false); if (performance.now() - this.want < 2600) { clearTimeout(this.again); this.again = setTimeout(() => this.ask(!MAC), 260); } }; try { const p = raw ? this.el.requestPointerLock({ unadjustedMovement: true }) : this.el.requestPointerLock(); if (p && p.catch) p.catch(no); } catch { no(); } }
  free() { this.want = 0; if (document.pointerLockElement) document.exitPointerLock(); }
  clear() { this.down.clear(); this.hit.clear(); this.taps.clear(); this.mx = this.my = 0; }
  is(...k) { return k.some(c => this.down.has(c)); }
  was(...k) { return k.some(c => this.hit.has(c)); }
  tap(...k) { return k.some(c => this.taps.has(c)); }      // the same as was(), for the fixed physics steps
  axis(neg, pos) { return (this.is(...pos) ? 1 : 0) - (this.is(...neg) ? 1 : 0); }
  end() { this.hit.clear(); this.up.clear(); this.mx = this.my = 0; this.wheel = 0; }
}
const KEEP = new Set(['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1', 'F3', 'Quote', 'Slash']);
