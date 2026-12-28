'use strict';
// Decides when nobody is looking any more. A page counts as open for as long as its
// connection is held, which costs a sleeping or throttled tab nothing. Timed pings would
// not do: browsers slow them to one a minute or stop them, and a laptop's sleep skips them.
//   it said goodbye, or it vanished while on screen (browser quit) -> a few seconds, enough for a reload
//   it vanished after a while in the background (browsers unload idle tabs) -> half an hour
// Time is counted in ticks, so hours asleep count as nothing.
class Alive {
  constructor(onIdle, { tick = 1000, close = 8, lost = 1800, first = 180 } = {}) {
    this.n = { close, lost, first }; this.open = new Map(); this.away = new Map(); this.byes = new Set(); this.hidden = new Map(); this.quiet = 0; this.coming = first; this.done = false;
    this.timer = setInterval(() => this.tick(onIdle), tick);
  }
  tick(onIdle) {
    if (this.done) return;
    for (const [id, left] of this.away) left <= 1 ? this.away.delete(id) : this.away.set(id, left - 1);
    for (const [id, n] of this.hidden) this.hidden.set(id, n + 1);
    if (this.coming > 0) this.coming--;
    if (this.open.size || this.away.size || this.coming) { this.quiet = 0; return; }
    if (++this.quiet >= this.n.close) { this.done = true; this.stop(); onIdle(); }
  }
  expect() { this.coming = this.n.first; this.quiet = 0; } // a window has been asked for
  join(id) { this.open.set(id, (this.open.get(id) || 0) + 1); this.away.delete(id); this.byes.delete(id); this.coming = 0; this.quiet = 0; }
  leave(id) { const n = (this.open.get(id) || 1) - 1; const said = this.byes.delete(id); if (n > 0) return void this.open.set(id, n); this.open.delete(id); const back = this.hidden.get(id) >= 5; this.hidden.delete(id); if (!said && back) this.away.set(id, this.n.lost); }
  seen(id, hidden) { if (!hidden) this.hidden.delete(id); else if (this.open.has(id) && !this.hidden.has(id)) this.hidden.set(id, 0); }
  bye(id) { if (this.open.has(id)) this.byes.add(id); else this.away.delete(id); }
  stop() { clearInterval(this.timer); }
}
module.exports = { Alive };
