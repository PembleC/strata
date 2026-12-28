'use strict';
// Colours, rock patterns and the slow ripple that makes straight boxes read as ground.
const Geo = (() => {
  const INK = '#2b2420', PAPER = '#efe6d3', SHEET = '#f6efdf';
  // same order as lib/kinds.js
  const KIND = [
    ['#8595a0', 'dash'], ['#ad4a33', 'brick'], ['#d6a144', 'dots'], ['#d3a096', 'wave'], ['#5b7ea3', 'lines'], ['#4d9175', 'plus'], ['#55524f', 'vee'],
    ['#c8794a', 'slant'], ['#3b7c88', 'tri'], ['#dcc592', 'fine'], ['#9da258', 'tick'], ['#955f69', 'pebble'], ['#75604f', 'cross'], ['#cbc3b0', 'none']];
  const AGE = [['#c9d3a0', 'fine'], ['#a9b56e', 'dots'], ['#d9b25c', 'dash'], ['#c07a42', 'slant'], ['#8d4a34', 'brick'], ['#4d3f3a', 'vee']];
  const AGE_NAMES = ['Under a month', '1 to 6 months', '6 to 12 months', '1 to 2 years', '2 to 5 years', 'Over 5 years'];
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return 'rgb(' + x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',') + ')'; };
  const lum = h => { const [r, g, b] = rgb(h); return (r * .3 + g * .59 + b * .11) / 255; };
  const T = 24;
  function draw(c, kind) { // one 24px tile, repeating without seams
    const l = (...p) => { c.beginPath(); for (let i = 0; i < p.length; i += 4) { c.moveTo(p[i], p[i + 1]); c.lineTo(p[i + 2], p[i + 3]); } c.stroke(); };
    const d = (x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    switch (kind) {
      case 'dash': l(1, 4, 8, 4, 13, 4, 20, 4, 5, 12, 12, 12, 17, 12, 24, 12, 1, 20, 8, 20, 13, 20, 20, 20); break;
      case 'brick': l(0, 6, 24, 6, 0, 18, 24, 18, 6, 6, 6, 18, 18, 0, 18, 6, 18, 18, 18, 24); break;
      case 'dots': d(4, 4, 1.1); d(16, 6, 1.1); d(10, 12, 1.1); d(21, 15, 1.1); d(4, 19, 1.1); d(14, 21, 1.1); break;
      case 'fine': for (const [x, y] of [[3, 3], [11, 5], [19, 2], [6, 11], [15, 12], [22, 10], [2, 18], [10, 20], [18, 19]]) d(x, y, .65); break;
      case 'wave': for (const y of [6, 18]) { c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(4, y - 5, 8, y - 5, 12, y); c.bezierCurveTo(16, y + 5, 20, y + 5, 24, y); c.stroke(); } break;
      case 'lines': l(0, 4, 24, 4, 0, 12, 24, 12, 0, 20, 24, 20); break;
      case 'plus': l(3, 6, 9, 6, 6, 3, 6, 9, 15, 18, 21, 18, 18, 15, 18, 21); break;
      case 'vee': l(3, 4, 6, 9, 6, 9, 9, 4, 15, 16, 18, 21, 18, 21, 21, 16); break;
      case 'slant': l(0, 24, 24, 0, -2, 2, 2, -2, 22, 26, 26, 22, -2, 14, 14, -2, 10, 26, 26, 10); break;
      case 'tri': c.beginPath(); c.moveTo(6, 3); c.lineTo(10, 10); c.lineTo(2, 10); c.closePath(); c.moveTo(18, 14); c.lineTo(22, 21); c.lineTo(14, 21); c.closePath(); c.stroke(); break;
      case 'tick': l(4, 8, 8, 2, 16, 8, 20, 2, 10, 20, 14, 14, 22, 20, 26, 14, -2, 20, 2, 14); break;
      case 'pebble': c.beginPath(); c.ellipse(6, 6, 4.200, 2.700, .4, 0, 7); c.moveTo(21, 17); c.ellipse(17, 17, 4, 2.700, -.5, 0, 7); c.moveTo(19.500, 5); c.arc(18, 5, 1.500, 0, 7); c.moveTo(6.500, 18); c.arc(5, 18, 1.500, 0, 7); c.stroke(); break;
      case 'cross': l(0, 0, 24, 24, 0, 24, 24, 0, 0, 12, 12, 0, 12, 24, 24, 12, 0, 12, 12, 24, 12, 0, 24, 12); break;
      case 'unknown': l(0, 24, 24, 0, -2, 2, 2, -2, 22, 26, 26, 22); break;
    }
  }
  const tiles = new Map();
  function tile(kind, dark, dpr) {
    const k = kind + dark + dpr; if (tiles.has(k)) return tiles.get(k);
    const c = document.createElement('canvas'); c.width = c.height = T * dpr; const g = c.getContext('2d'); g.scale(dpr, dpr);
    g.strokeStyle = g.fillStyle = dark ? '#f6efdf' : INK; g.globalAlpha = dark ? .3 : .34; g.lineWidth = .8; draw(g, kind); tiles.set(k, c); return c;
  }
  const look = (mode, i) => (mode === 'age' ? AGE : KIND)[i] || KIND[13];
  function pattern(ctx, mode, i, dpr) { const [col, p] = look(mode, i); const q = ctx.createPattern(tile(p, lum(col) < .4, dpr), 'repeat'); q.setTransform(new DOMMatrix().scale(1 / dpr)); return q; }
  const urls = new Map();
  function swatch(el, mode, i) {
    const k = mode + i; if (!urls.has(k)) { const [col, p] = look(mode, i), c = document.createElement('canvas'); c.width = c.height = T * 2; const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 99, 99); g.drawImage(tile(p, lum(col) < .4, 2), 0, 0); urls.set(k, 'url(' + c.toDataURL() + ')'); }
    el.style.background = urls.get(k) + ' 0 0/20px'; return el;
  }
  // A divergence-free ripple: edges wander but neighbours stay joined and areas stay true
  // (to first order). It fades to nothing at the frame. Sampled on a grid, read bilinearly.
  function ripple(w, h, kind) {
    const S = 10, nx = Math.ceil(w / S) + 2, ny = Math.ceil(h / S) + 2, X = new Float32Array(nx * ny), Y = new Float32Array(nx * ny);
    const s = (v, a) => { v = Math.max(0, Math.min(1, v / a)); return v * v * (3 - 2 * v); };
    const psi = (x, y) => 58 * s(x, 70) * s(w - x, 70) * s(y, 70) * s(h - y, 70) * (Math.sin(x * .031 + y * .012 + 1) + Math.sin(y * .037 - x * .014 + 2.200) + .5 * Math.sin(x * .058 + y * .049) + .4 * Math.sin(y * .083 - x * .047 + 4));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = i * S, y = j * S, k = j * nx + i;
      if (kind === 'section') Y[k] = s(y, 30) * (7 * Math.sin(x * .0085 + y * .004) + 4 * Math.sin(x * .021 + 1.700 + y * .011) + 1.500 * Math.sin(x * .06 + y * .05));
      else { X[k] = (psi(x, y + 1) - psi(x, y - 1)) / 2; Y[k] = -(psi(x + 1, y) - psi(x - 1, y)) / 2; }
    }
    return (x, y, out) => {
      const u = Math.max(0, Math.min(nx - 1.001, x / S)), v = Math.max(0, Math.min(ny - 1.001, y / S)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * nx + i;
      const f = A => (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + nx] * (1 - a) + A[k + nx + 1] * a) * b;
      out[0] = x + f(X); out[1] = y + f(Y); return out;
    };
  }
  // Faint contour lines behind everything (marching squares over a few sines).
  function terrain(cv) {
    const w = innerWidth, h = innerHeight, d = Math.min(2, devicePixelRatio || 1); cv.width = w * d; cv.height = h * d; const g = cv.getContext('2d'); g.scale(d, d);
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    const S = 12, f = (x, y) => Math.sin(x * .0042 + 1) * Math.cos(y * .0051) + .6 * Math.sin(x * .0091 - y * .0067 + 2) + .35 * Math.sin(y * .017 + x * .006);
    const nx = Math.ceil(w / S) + 1, ny = Math.ceil(h / S) + 1, V = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[j * nx + i] = f(i * S, j * S);
    for (let n = 0, L = -1.800; L < 1.900; L += .15, n++) {
      g.beginPath(); g.strokeStyle = 'rgba(150,120,80,' + (n % 5 ? .14 : .26) + ')'; g.lineWidth = n % 5 ? .7 : 1;
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const a = V[j * nx + i], b = V[j * nx + i + 1], c = V[(j + 1) * nx + i + 1], e = V[(j + 1) * nx + i], x = i * S, y = j * S, p = [];
        if (a < L !== b < L) p.push(x + S * (L - a) / (b - a), y); if (b < L !== c < L) p.push(x + S, y + S * (L - b) / (c - b)); if (e < L !== c < L) p.push(x + S * (L - e) / (c - e), y + S); if (a < L !== e < L) p.push(x, y + S * (L - a) / (e - a));
        for (let k = 0; k + 3 < p.length; k += 4) { g.moveTo(p[k], p[k + 1]); g.lineTo(p[k + 2], p[k + 3]); }
      }
      g.stroke();
    }
    const N = 128, nc = document.createElement('canvas'); nc.width = nc.height = N; const q = nc.getContext('2d'), im = q.createImageData(N, N); let r = 7;
    for (let i = 0; i < N * N; i++) { r = r * 16807 % 2147483647; im.data[i * 4] = 90; im.data[i * 4 + 1] = 70; im.data[i * 4 + 2] = 40; im.data[i * 4 + 3] = r % 17; }
    q.putImageData(im, 0, 0); g.fillStyle = g.createPattern(nc, 'repeat'); g.fillRect(0, 0, w, h);
  }
  // The drill core. parts: [{size, i | 'free' | 'unknown'}] from the surface down.
  function core(cv, parts, total, mode, unit) {
    const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return []; cv.width = w * d; cv.height = h * d;
    const g = cv.getContext('2d'); g.scale(d, d); const flat = h < 60, L = flat ? w : h - 22, x0 = flat ? 0 : 50, cw = flat ? h - 8 : 54, at = []; let p = flat ? 0 : 10;
    const band = (a, b, n, last) => { // the contact between two layers tilts and wobbles a little
      const q = (v, k, t) => v + (k && !last || t ? Math.sin(t * 5 + k * 9) * Math.min(3, L * .004) + (t - .5) * ((k * 7) % 5 - 2) : 0);
      g.beginPath(); for (let s = 0; s <= 8; s++) { const t = s / 8, v = n ? q(a, n, t) : a; flat ? g[s ? 'lineTo' : 'moveTo'](v, 4 + t * cw) : g[s ? 'lineTo' : 'moveTo'](x0 + t * cw, v); }
      for (let s = 8; s >= 0; s--) { const t = s / 8, v = last ? b : q(b, n + 1, t); flat ? g.lineTo(v, 4 + t * cw) : g.lineTo(x0 + t * cw, v); } g.closePath();
    };
    g.save(); g.beginPath(); flat ? g.roundRect(.5, 4, w - 1, cw, 3) : g.roundRect(x0, 10, cw, L, 6); g.clip();
    parts.forEach((s, n) => {
      const len = L * s.size / total, a = p, b = p + len; p = b; at.push([a, b]); if (len < .3) return; band(a, b, n, n === parts.length - 1);
      if (typeof s.i === 'string') { g.fillStyle = s.i === 'free' ? '#faf5e9' : '#e2d6bf'; g.fill(); if (s.i !== 'free') { g.fillStyle = g.createPattern(tile('unknown', false, 1), 'repeat'); g.fill(); } }
      else { g.fillStyle = look(mode, s.i)[0]; g.fill(); if (len > 3) { g.fillStyle = pattern(g, mode, s.i, d); g.fill(); } }
      g.strokeStyle = INK; g.lineWidth = .7; if (len > 2) g.stroke();
    });
    const sh = flat ? g.createLinearGradient(0, 4, 0, 4 + cw) : g.createLinearGradient(x0, 0, x0 + cw, 0); sh.addColorStop(0, 'rgba(43,36,32,.24)'); sh.addColorStop(.3, 'rgba(255,250,235,.26)'); sh.addColorStop(.6, 'rgba(255,250,235,0)'); sh.addColorStop(1, 'rgba(43,36,32,.32)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h); g.restore();
    g.strokeStyle = INK; g.lineWidth = 1.200; g.beginPath(); flat ? g.roundRect(.5, 4, w - 1, cw, 3) : g.roundRect(x0, 10, cw, L, 6); g.stroke();
    if (!flat && total > 0) { // depth scale
      const raw = total / unit[0] / 8, m = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].find(k => k * m >= raw) * m; g.fillStyle = '#6a5d50'; g.font = '12.5px Bahnschrift,"DIN Alternate",sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.lineWidth = .8;
      for (let v = 0, k = 0; v * unit[0] <= total; v = ++k * step) { const y = 10 + L * v * unit[0] / total; if (k && y > h - 6) break; g.beginPath(); g.moveTo(x0 - 8, y); g.lineTo(x0 - 1, y); g.stroke(); g.fillText(k ? String(+v.toPrecision(3)) : unit[1], x0 - 11, y); for (let j = 1; j < 5; j++) { const z = y + L * step * unit[0] / total * j / 5; if (z < 10 + L) { g.beginPath(); g.moveTo(x0 - 4, z); g.lineTo(x0 - 1, z); g.stroke(); } } }
    }
    return at;
  }
  // The drawing on the first page: a block of ground, cut open.
  function cutaway(cv) {
    const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; cv.width = w * d; cv.height = h * d; const g = cv.getContext('2d'); g.scale(d, d);
    const beds = [[9, .1], [4, .09], [2, .15], [5, .06], [1, .17], [7, .15], [0, .13], [11, .15]], fault = w * .63, slip = h * .07, top = h * .16;
    const wave = (x, k) => 9 * Math.sin(x * .012 + k * .5) + 5 * Math.sin(x * .027 + 1.300 + k * .9) + 2 * Math.sin(x * .07 + k), hill = x => 20 * Math.sin(x * .0085 + .4) + 7 * Math.sin(x * .024);
    for (const side of [0, 1]) {
      g.save(); g.beginPath(); const lean = y => fault + (y - h / 2) * .22; side ? (g.moveTo(lean(0), 0), g.lineTo(w, 0), g.lineTo(w, h), g.lineTo(lean(h), h)) : (g.moveTo(0, 0), g.lineTo(lean(0), 0), g.lineTo(lean(h), h), g.lineTo(0, h)); g.closePath(); g.clip();
      let y = top + side * slip; beds.forEach(([kind, part], k) => {
        const line = (at, kk) => x => at + (kk ? wave(x, kk) * (.55 + kk * .07) : 0) + hill(x) * Math.max(0, 1 - kk * .13), a = line(y, k), b = line(y += h * part, k + 1);
        g.beginPath(); for (let x = 0; x <= w; x += 6) g[x ? 'lineTo' : 'moveTo'](x, a(x)); g.lineTo(w, a(w)); for (let x = w; x >= 0; x -= 6) g.lineTo(x, k === beds.length - 1 ? h : b(x)); g.lineTo(0, h); g.closePath();
        g.fillStyle = look('kind', kind)[0]; g.fill(); g.fillStyle = pattern(g, 'kind', kind, d); g.fill(); g.strokeStyle = INK; g.lineWidth = k ? 1 : 2; g.stroke();
      }); g.restore();
    }
    g.strokeStyle = INK; g.lineWidth = 1.600; g.beginPath(); const x = y => fault + (y - h / 2) * .22; const s = top + hill(x(top)); g.moveTo(x(s), s); g.lineTo(x(h), h); g.stroke();
  }
  return { cutaway, INK, PAPER, SHEET, AGE_NAMES, look, mix, lum, pattern, swatch, ripple, terrain, core, tile };
})();
