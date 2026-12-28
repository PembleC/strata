'use strict';
// Lays out a folder as a map (squarified areas) or a section (one layer per level),
// paints it once to an offscreen sheet, and moves between sheets when you go in or out.
class Chart {
  constructor(cv, on) {
    this.cv = cv; this.on = on; this.g = cv.getContext('2d'); this.view = 'map'; this.colour = 'kind'; this.only = -1; this.sheet = null; this.old = null; this.hover = null; this.sel = null; this.P = [0, 0];
    this.still = matchMedia('(prefers-reduced-motion: reduce)');
    cv.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const n = this.at(e); cv.style.cursor = n && n.label ? 'zoom-in' : 'crosshair'; if (n !== this.hover) { this.hover = n; this.draw(); } on.hover(n, e); });
    cv.addEventListener('pointerleave', () => { this.hover = null; this.draw(); on.hover(null); });
    cv.addEventListener('click', e => { if (this.anim && this.anim.move) return; const n = this.at(e), h = n && this.onLabel; if (!n) return; if (h && n.kids) return on.go(n); if (this.sel === n && e.pointerType === 'touch') return this.inward(n); this.pick(n); });
    cv.addEventListener('dblclick', e => { const n = this.at(e); if (n && !this.anim) this.inward(n); });
    let sum = 0, last = 0; cv.addEventListener('wheel', e => { if (e.ctrlKey || innerWidth <= 760) return; e.preventDefault(); const t = performance.now(); if (t - last > 250) sum = 0; last = t; sum += e.deltaY; if (this.anim || Math.abs(sum) < 60) return; const up = sum > 0; sum = 0; if (up) on.up(); else { const n = this.at(e); if (n) this.inward(n); } }, { passive: false });
    cv.addEventListener('keydown', e => this.key(e));
  }
  inward(n) { let c = n; while (c.up && c.up.up) c = c.up; if (c.id && c.id[0] === 'd' && c.files) this.on.go(c); else this.pick(n); }
  pick(n) { this.sel = n; this.draw(); this.on.pick(n); }
  key(e) {
    const D = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (D && this.sheet) {
      e.preventDefault(); const c = this.sheet.root.kids || []; let s = this.sel; while (s && s.up && s.up.up) s = s.up;
      if (!s || !s.w || !c.includes(s)) return c[0] && this.pick(c[0]);
      if (s !== this.sel) return this.pick(s);
      const x = s.x + s.w / 2, y = s.y + s.h / 2; let b = null, v = 1e9;
      for (const n of c) { if (n === s || !(n.w > 0)) continue; const dx = n.x + n.w / 2 - x, dy = n.y + n.h / 2 - y, f = dx * D[0] + dy * D[1], o = Math.abs(dx * D[1]) + Math.abs(dy * D[0]); const edge = D[0] > 0 ? n.x >= s.x + s.w - 6 : D[0] < 0 ? n.x + n.w <= s.x + 6 : D[1] > 0 ? n.y >= s.y + s.h - 6 : n.y + n.h <= s.y + 6; if (!edge || f <= 0) continue; const q = f + o * 2; if (q < v) { v = q; b = n; } }
      if (b) this.pick(b);
    } else if (e.key === 'Enter' && this.sel) { e.preventDefault(); this.inward(this.sel); }
  }
  size() { const w = this.cv.clientWidth, h = this.cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (this.cv.width !== Math.round(w * d) || this.cv.height !== Math.round(h * d)) { this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); } this.d = d; this.B = innerWidth <= 760 ? 7 : 10; return [Math.max(10, w - 2 * this.B), Math.max(10, h - 2 * this.B)]; }
  // root: a node from the server. move: 'in' | 'out' | '' ; the sheets are matched on fromId.
  show(root, move, fromId) {
    const [w, h] = this.size(); const keep = this.sel && this.sel.id; this.hover = null;
    const s = this.make(root, w, h), prev = this.sheet; this.sheet = s; this.sel = (keep && s.nodes.find(n => n.id === keep)) || null;
    cancelAnimationFrame(this.raf); this.anim = null;
    if (!prev || this.still.matches || document.hidden || prev.w !== w || prev.h !== h || move === null) return this.draw();
    let R = null;
    if (move === 'in') R = prev.nodes.find(n => n.id === root.id && n.w > 2); else if (move === 'out') R = s.nodes.find(n => n.id === fromId && n.w > 2);
    const a = this.anim = { prev, move: R ? move : '', R: R && { x: R.x, y: R.y, w: R.w, h: R.h }, t0: performance.now(), ms: R ? 560 : 420 };
    const tick = t => { if (this.anim !== a) return; a.t = Math.min(1, Math.max(0, (t - a.t0) / a.ms)); if (a.t >= 1) this.anim = null; this.draw(); if (this.anim) this.raf = requestAnimationFrame(tick); }; a.t = 0; this.raf = requestAnimationFrame(tick);
  }
  repaint() { if (this.sheet) this.show(this.sheet.root, ''); }
  resize() { if (this.sheet) this.show(this.sheet.root, null); }
  make(root, w, h) {
    const nodes = [], s = { root, w, h, nodes, bend: Geo.ripple(w, h, this.view) };
    const tie = (n, up, depth) => { if (n.kids0) n.kids = n.kids0; n.title = ''; if (depth && this.view === 'map' && n.kids) { n.kids0 = n.kids; n.title = n.name; for (let k; (k = n.kids.find(c => c.kids && c.size > n.size * .97));) { n.title += '\\' + k.name; n.kids = k.kids.concat(n.kids.filter(c => c !== k)); } } n.up = up; n.depth = depth; n.w = n.h = 0; n.label = 0; if (n.kids) for (const k of n.kids) tie(k, n, depth + 1); };
    tie(root, null, 0); Object.assign(root, { x: 0, y: 0, w, h });
    this.view === 'map' ? this.areas(root, nodes) : this.layers(root, nodes, w, h);
    const c = document.createElement('canvas'); c.width = Math.round(w * this.d); c.height = Math.round(h * this.d); s.cv = c; const g = c.getContext('2d'); g.scale(this.d, this.d); this.paint(g, s); return s;
  }
  areas(n, nodes) {
    const k = n.kids; if (!k) return; const dp = n.depth;
    const head = !dp ? 0 : dp === 1 ? (n.w > 70 && n.h > 48 ? 24 : 0) : n.w > 74 && n.h > 44 ? (dp === 2 ? 18 : 15) : 0, pad = !dp ? 0 : n.w > 30 && n.h > 30 ? (dp === 1 ? 4 : 2) : .5;
    n.label = head; let x = n.x + pad, y = n.y + (head || pad), w = n.w - 2 * pad, h = n.h - pad - (head || pad); if (w < 1.500 || h < 1.500) return;
    const total = k.reduce((a, c) => a + c.size, 0); if (!total) return; const f = w * h / total; let i = 0;
    while (i < k.length && w > .3 && h > .3) {
      const side = Math.min(w, h); let sum = 0, best = Infinity, j = i;
      for (; j < k.length; j++) { const a = k[j].size * f; if (a <= 0) { j = k.length; break; } const t = sum + a, m = Math.max(side * side * k[i].size * f / (t * t), t * t / (side * side * a)); if (m > best) break; best = m; sum = t; }
      const th = sum / side; let p = 0;
      for (let q = i; q < j; q++) { const c = k[q], l = c.size * f / th || 0; if (w >= h) Object.assign(c, { x, y: y + p, w: th, h: l }); else Object.assign(c, { x: x + p, y, w: l, h: th }); p += l; if (!dp) { c.x += 1; c.y += 1; c.w = Math.max(0, c.w - 2); c.h = Math.max(0, c.h - 2); } if (c.w > .6 && c.h > .6) { nodes.push(c); this.areas(c, nodes); } }
      if (w >= h) { x += th; w -= th; } else { y += th; h -= th; } i = j;
    }
  }
  layers(root, nodes, w, h) {
    let deep = 0; const wide = []; const see = (n, x, ww) => { if (ww < 1.200) return; if ((wide[n.depth] = (wide[n.depth] || 0) + ww) > w * .06 && n.depth > deep) deep = n.depth; if (n.kids && n.depth < 11) { const t = Math.max(n.size, 1); let p = x; for (const k of n.kids) { const l = ww * k.size / t; k.x = p; k.w = l; see(k, p, l); p += l; } } }; see(root, 0, w);
    const ys = [0, 0]; let u = 0; for (let i = 1; i <= deep; i++) u += .93 ** i; let y = 0; for (let i = 1; i <= deep; i++) { ys[i] = y; y += (h - 10) * .93 ** i / u; } ys[deep + 1] = y;
    const put = n => { if (n.depth) { if (n.w < 1.200) { n.w = 0; return; } n.y = ys[n.depth]; n.h = ys[n.depth + 1] - n.y; nodes.push(n); n.label = 0; } if (n.kids && n.depth < deep) n.kids.forEach(put); }; put(root);
  }
  trace(g, s, x, y, w, h) {
    const P = this.P, b = s.bend, side = (x1, y1, x2, y2, first) => { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) / 16)); for (let i = first ? 0 : 1; i <= n; i++) { const t = i / n; b(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, P); i || !first ? g.lineTo(P[0], P[1]) : g.moveTo(P[0], P[1]); } };
    g.beginPath(); side(x, y, x + w, y, 1); side(x + w, y, x + w, y + h); side(x + w, y + h, x, y + h); side(x, y + h, x, y); g.closePath();
  }
  paint(g, s) {
    const mode = this.colour, sec = this.view === 'section', pats = {}, P = [0, 0]; g.fillStyle = '#e6dac2'; g.fillRect(0, 0, s.w, s.h);
    if (sec) { g.globalAlpha = .4; g.fillStyle = g.createPattern(Geo.tile('unknown', false, 1), 'repeat'); g.fillRect(0, 0, s.w, s.h); g.globalAlpha = 1; }
    const words = [], hash = t => { let v = 0; for (let i = 0; i < t.length; i++) v = (v * 31 + t.charCodeAt(i)) | 0; return ((v >>> 0) % 100) / 100; };
    for (const n of s.nodes) {
      const i = mode === 'age' ? n.age : n.kind, open = n.kids && !sec, col = Geo.look(mode, i)[0], off = this.only >= 0 && i !== this.only && !open; n.ci = i;
      this.trace(g, s, n.x, n.y, n.w, n.h);
      if (open) { g.fillStyle = n.depth === 1 ? '#f8f1e1' : n.depth === 2 ? '#f0e6d1' : '#e9ddc5'; g.fill(); g.strokeStyle = Geo.INK; g.globalAlpha = n.depth === 1 ? .95 : .6; g.lineWidth = n.depth === 1 ? 1.300 : .8; g.stroke(); g.globalAlpha = 1; }
      else {
        const v = hash(n.name); g.fillStyle = off ? '#e9dfca' : v < .5 ? Geo.mix(col, '#fff6e0', (.5 - v) * .34) : Geo.mix(col, '#2b2420', (v - .5) * .2); if (sec && n.kids && !off) g.fillStyle = Geo.mix(col, '#f6efdf', .26); g.fill();
        if (!off && n.w > 9 && n.h > 9) { g.fillStyle = pats[i] ??= Geo.pattern(g, mode, i, this.d); g.fill(); }
        g.strokeStyle = Geo.INK; g.globalAlpha = Math.min(.75, Math.max(.18, Math.min(n.w, n.h) / 26)); g.lineWidth = .7; g.stroke(); g.globalAlpha = 1;
      }
      if (n.label || (!open && n.w > 48 && n.h > 17)) words.push([n, off]);
    }
    if (!sec) for (const n of s.nodes) if (n.depth === 1 && n.w > 60 && n.h > 60) { // light from the north-west, and a shoreline
      this.trace(g, s, n.x, n.y, n.w, n.h); const l = g.createLinearGradient(n.x, n.y, n.x + n.w, n.y + n.h); l.addColorStop(0, 'rgba(255,248,225,.22)'); l.addColorStop(.5, 'rgba(255,248,225,0)'); l.addColorStop(1, 'rgba(43,30,20,.15)'); g.fillStyle = l; g.fill();
    }
    const serif = '"Sitka Text",Constantia,"New York",Georgia,serif', num = 'Bahnschrift,"DIN Alternate",sans-serif'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const fit = (t, w, least = 3) => { if (g.measureText(t).width <= w) return t; if (w < 26) return ''; let a = 1, b = t.length; while (a < b) { const m = (a + b + 1) >> 1; g.measureText(t.slice(0, m) + '…').width <= w ? a = m : b = m - 1; } return a < least ? '' : t.slice(0, a).trimEnd() + '…'; };
    for (const [n, off] of words) {
      if (n.label) {
        const big = n.depth === 1, f = big ? 15 : n.depth === 2 ? 13 : 11.500; s.bend(n.x + 7, n.y + n.label / 2 + 1, P); g.font = `${f - 1}px ${num}`; const z = fmt(n.size), zw = g.measureText(z).width, room = n.w - 16; g.fillStyle = Geo.INK;
        const both = room > zw + 60; if (both) { s.bend(n.x + n.w - 7, n.y + n.label / 2 + 1, P); g.textAlign = 'right'; g.globalAlpha = .75; g.fillText(z, P[0], P[1]); g.globalAlpha = 1; g.textAlign = 'left'; s.bend(n.x + 7, n.y + n.label / 2 + 1, P); }
        g.font = `${big ? '600' : 'italic'} ${f}px ${serif}`; const space = both ? room - zw - 10 : room, long = n.title && g.measureText(n.title).width <= space; g.fillText(fit(long ? n.title : n.name, space), P[0], P[1]);
      } else {
        const two = n.h > 38, f = n.w > 150 && n.h > 60 ? 14 : 12, dark = !off && Geo.lum(Geo.look(mode, n.ci)[0]) < .4 && !(sec && n.kids), room = n.w - 12; s.bend(n.x + 7, n.y + (two ? 14 : Math.min(n.h / 2, 13)), P);
        const say = (t, y) => { if (!t) return; if (!off) { g.strokeStyle = dark ? 'rgba(43,36,32,.55)' : 'rgba(246,239,223,.72)'; g.lineWidth = 3.200; g.strokeText(t, P[0], y); } g.fillStyle = dark ? '#f8f1e1' : Geo.INK; g.globalAlpha = off ? .5 : 1; g.fillText(t, P[0], y); g.globalAlpha = 1; };
        g.textAlign = 'left'; g.font = `${n.rest ? 'italic ' : ''}${f}px ${serif}`; const t = fit(n.name, room, 8); if (!t) continue; say(t, P[1]); if (two) { g.font = `${f}px ${num}`; const z = fmt(n.size); if (g.measureText(z).width <= room) say(z, P[1] + f + 4); }
      }
    }
  }
  at(e) {
    const s = this.sheet; if (!s) return null; const r = this.cv.getBoundingClientRect(), X = e.clientX - r.left - this.B, Y = e.clientY - r.top - this.B; if (X < 0 || Y < 0 || X > s.w || Y > s.h) return null;
    let x = X, y = Y; const P = this.P; for (let i = 0; i < 4; i++) { s.bend(x, y, P); x += X - P[0]; y += Y - P[1]; }
    let f = null; for (const n of s.nodes) if (x >= n.x && x < n.x + n.w && y >= n.y && y < n.y + n.h) f = n; this.onLabel = !!(f && f.label && y < f.y + f.label); return f;
  }
  draw() {
    const g = this.g, s = this.sheet; if (!s) return; const d = this.d, B = this.B, W = s.w + 2 * B, H = s.h + 2 * B, a = this.anim; g.setTransform(d, 0, 0, d, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, W, H); g.fillStyle = '#e6dac2'; g.fillRect(B, B, s.w, s.h);
    g.save(); g.beginPath(); g.rect(B, B, s.w, s.h); g.clip(); g.translate(B, B);
    if (!a) { g.drawImage(s.cv, 0, 0, s.w, s.h); const line = (n, c, w) => { if (!n || !(n.w > 0)) return; this.trace(g, s, n.x, n.y, n.w, n.h); g.strokeStyle = '#fff8e8'; g.lineWidth = w + 2.500; g.stroke(); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }; if (this.hover !== this.sel) line(this.hover, Geo.INK, 1.600); line(this.sel, '#9c3b28', 2.600); }
    else {
      const t = a.t, e = t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, fade = Math.min(1, Math.max(0, (e - .1) / .7)), R = a.R, w = s.w, h = s.h;
      const put = (cv, r, al) => { g.globalAlpha = al; g.drawImage(cv, r.x, r.y, r.w, r.h); }, F = { x: 0, y: 0, w, h };
      if (!R) { put(a.prev.cv, F, 1); put(s.cv, F, e); }
      else { // the small sheet always sits exactly on its patch of the big one
        const k = a.move === 'in' ? e : 1 - e, q = { x: R.x * (1 - k), y: R.y * (1 - k), w: R.w + (w - R.w) * k, h: R.h + (h - R.h) * k }, fx = q.w / R.w, fy = q.h / R.h, big = { x: q.x - R.x * fx, y: q.y - R.y * fy, w: w * fx, h: h * fy };
        put(a.move === 'in' ? a.prev.cv : s.cv, big, 1); put(a.move === 'in' ? s.cv : a.prev.cv, q, a.move === 'in' ? fade : 1 - Math.min(1, e / .8));
      }
    }
    g.restore(); this.neatline(g, s.w, s.h, B);
  }
  neatline(g, w, h, B) { // the black and white border of a survey sheet
    const o = 1.500, t = B - 4; g.globalAlpha = 1; g.fillStyle = Geo.SHEET; g.fillRect(o, o, w + 2 * B - 2 * o, t); g.fillRect(o, h + 2 * B - o - t, w + 2 * B - 2 * o, t); g.fillRect(o, o, t, h + 2 * B - 2 * o); g.fillRect(w + 2 * B - o - t, o, t, h + 2 * B - 2 * o); g.fillStyle = Geo.INK;
    const nx = Math.max(4, Math.round(w / 90) * 2), ny = Math.max(4, Math.round(h / 90) * 2); for (let i = 0; i < nx; i += 2) { g.fillRect(B + w * i / nx, o, w / nx, t); g.fillRect(B + w * (i + 1) / nx, h + 2 * B - o - t, w / nx, t); } for (let i = 0; i < ny; i += 2) { g.fillRect(o, B + h * i / ny, t, h / ny); g.fillRect(w + 2 * B - o - t, B + h * (i + 1) / ny, t, h / ny); }
    g.strokeStyle = Geo.INK; g.lineWidth = 1; g.strokeRect(o, o, w + 2 * B - 2 * o, h + 2 * B - 2 * o); g.strokeRect(o + t, o + t, w + 2 * (B - o - t), h + 2 * (B - o - t)); g.lineWidth = .8; g.strokeRect(B - .5, B - .5, w + 1, h + 1);
  }
}
