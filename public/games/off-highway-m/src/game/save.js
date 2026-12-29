// The saved game: one entry in this browser, and a file that can be downloaded and loaded again.
import { SETTINGS } from '../ui/settings.js';
const KEY = 'arcade.off-highway-m.save', BEST = 'arcade.off-highway-m.best';
export class Save {
  constructor(g) { this.g = g; g.save = this; this.t = 60; this.last = 0; addEventListener('visibilitychange', () => { if (document.hidden) this.auto(); }); addEventListener('pagehide', () => this.auto()); }
  safe() { const g = this.g, P = g.player; return g.started && !g.over_ && !g.hero.dead && P.ground && !P.vault && !g.rc?.on && !(g.foes && g.foes.near(60)); }
  auto() { const g = this.g; if (g.started && !g.over_ && !g.hero.dead && !g.rc?.on) this.write(true); }
  soon() { this.t = Math.min(this.t, 3); }
  frame(dt) { if (this.g.paused || !this.g.started) return; this.t -= dt; if (this.t <= 0) { if (this.safe()) { this.write(true); this.t = 60; } else this.t = 4; } }
  pack() {
    const g = this.g, P = g.player, r = x => Math.round(x * 100) / 100, m = n => g[n]?.save ? g[n].save() : null, c = g.car; let p = P.pos; if (c) { const e = c.point([c.s.exit[0], .2, c.s.exit[1]]); p = e; } const o = { v: 1, at: Date.now(), hero: g.hero.who, mode: SETTINGS.mode, p: [r(p.x), r(p.y), r(p.z), r(P.yaw), P.first ? 1 : 0, P.crouch ? 1 : 0, c ? c.id : 0] };
    for (const n of ['clock', 'life', 'bag', 'story', 'stash', 'work', 'tools', 'cars', 'wild', 'foes', 'rc', 'house', 'odd']) o[n] = m(n); o.text = `${g.clock.date()}, ${g.clock.text()}`; return o;
  }
  write(quiet) { const o = this.pack(); try { localStorage.setItem(KEY, JSON.stringify(o)); localStorage.setItem(BEST, String(this.g.story.odd.size)); this.last = Date.now(); if (!quiet) this.g.hud.feed('Saved'); return true; } catch (e) { if (!this.warned) { this.warned = 1; this.g.hud.feed('This browser would not keep the save. Download it from the menu.'); } return false; } }
  when() { const s = Math.round((Date.now() - this.last) / 1000); return !this.last ? 'Not saved yet today' : s < 5 ? 'Saved just now' : s < 90 ? `Saved ${s} seconds ago` : `Saved ${Math.round(s / 60)} minutes ago`; }
  peek() { try { const o = JSON.parse(localStorage.getItem(KEY)); return o && o.v === 1 ? o : null; } catch { return null; } }
  download() { this.write(true); const b = new Blob([JSON.stringify(this.pack())], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `off-highway-m-day-${this.g.clock.day}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  upload() { return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => { try { const o = JSON.parse(await i.files[0].text()); if (o.v !== 1 || !o.bag || !o.story) throw 0; res(o); } catch { alert_(this.g, 'That file is not a saved game from here.'); res(null); } }; i.click(); }); }
  open(o) { const g = this.g; for (const n of ['clock', 'story', 'bag', 'stash', 'cars', 'tools', 'work', 'life', 'wild', 'foes', 'rc', 'house', 'odd']) { if (!o[n] || !g[n]) continue; (g[n].load_ || g[n].load).call(g[n], o[n]); } const P = g.player, p = o.p; P.first = !!p[4]; P.place(p[0], p[1] + .05, p[2], p[3]); if (p[5]) P.height(.6); }
}
const alert_ = (g, t) => { const e = document.createElement('div'); e.textContent = t; e.setAttribute('role', 'alert'); e.style.cssText = 'position:fixed;left:50%;bottom:8%;transform:translateX(-50%);background:#2a1a10;padding:10px 18px;border-radius:6px;z-index:99'; document.body.append(e); setTimeout(() => e.remove(), 4000); };
