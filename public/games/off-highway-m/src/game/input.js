// Keyboard and mouse. Holds what is down, what was just pressed, and how far the mouse moved.
export class Input {
  constructor(el) {
    this.el = el; this.down = new Set(); this.hit = new Set(); this.taps = new Set(); this.up = new Set(); this.mx = this.my = 0; this.wheel = 0; this.locked = false; this.on = true; this.onLock = null; this.sens = 1; this.invert = false; this.typing = false;
    const key = e => e.code; addEventListener('keydown', e => { if (this.typing) return; if (KEEP.has(e.code) || this.locked && !e.metaKey && !(e.ctrlKey && e.code !== 'ControlLeft')) e.preventDefault(); if (!e.repeat) { this.hit.add(key(e)); this.taps.add(key(e)); this.down.add(key(e)); } });
    addEventListener('keyup', e => { this.down.delete(key(e)); this.up.add(key(e)); }); addEventListener('blur', () => this.clear());
    el.addEventListener('mousedown', e => { this.down.add('M' + e.button); this.hit.add('M' + e.button); this.taps.add('M' + e.button); }); addEventListener('mouseup', e => { this.down.delete('M' + e.button); this.up.add('M' + e.button); }); el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (!this.locked) return; const x = e.movementX || 0, y = e.movementY || 0; if (Math.abs(x) > 420 || Math.abs(y) > 420) return; this.mx += x; this.my += y; }); addEventListener('wheel', e => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; this.clear(); this.onLock && this.onLock(this.locked); });
  }
  lock() { try { const p = this.el.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => { try { const r = this.el.requestPointerLock(); r && r.catch && r.catch(() => {}); } catch { } }); } catch { try { this.el.requestPointerLock(); } catch { } } }
  free() { if (document.pointerLockElement) document.exitPointerLock(); }
  clear() { this.down.clear(); this.hit.clear(); this.taps.clear(); this.mx = this.my = 0; }
  is(...k) { return k.some(c => this.down.has(c)); }
  was(...k) { return k.some(c => this.hit.has(c)); }
  tap(...k) { return k.some(c => this.taps.has(c)); }      // the same as was(), for the fixed physics steps
  axis(neg, pos) { return (this.is(...pos) ? 1 : 0) - (this.is(...neg) ? 1 : 0); }
  end() { this.hit.clear(); this.up.clear(); this.mx = this.my = 0; this.wheel = 0; }
}
const KEEP = new Set(['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1', 'F3', 'Quote', 'Slash']);
