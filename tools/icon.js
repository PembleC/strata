'use strict';
// Draws public/icon.svg's picture at the sizes Windows wants, without any image package.
const zlib = require('zlib');
const wave = (x, y) => { const t = (x - 4) / 12, u = t < 1 ? t : t - 1; return y + (t < 1 ? -6 : 6) * u * (1 - u); };
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), INK = hex('#2b2420'), PAPER = hex('#efe6d3'), BEDS = [[20, hex('#3f8468')], [14, hex('#a8442f')], [9, hex('#d19a3c')]];
function colour(x, y, line) {
  const r = 5, cx = Math.max(r, Math.min(32 - r, x)), cy = Math.max(r, Math.min(32 - r, y)); if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) return null;
  if (x < 4 - line || x > 28 + line || y < 4.5 - line || y > 27 + line) return PAPER; if (x < 4 + line || x > 28 - line || y < 4.5 + line || y > 27 - line) return INK;
  for (const [at] of BEDS) if (Math.abs(y - wave(x, at)) < line) return INK; for (const [at, c] of BEDS) if (y > wave(x, at)) return c; return PAPER;
}
function pixels(n) { // RGBA, 8 x 8 samples a pixel
  const b = Buffer.alloc(n * n * 4), S = 8, line = Math.max(.5, 14 / n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let a = 0, c = [0, 0, 0]; for (let q = 0; q < S; q++) for (let p = 0; p < S; p++) { const k = colour((i + (p + .5) / S) * 32 / n, (j + (q + .5) / S) * 32 / n, line); if (k) { a++; for (let z = 0; z < 3; z++) c[z] += k[z]; } } const o = (j * n + i) * 4; if (a) { for (let z = 0; z < 3; z++) b[o + z] = Math.round(c[z] / a); b[o + 3] = Math.round(a / (S * S) * 255); } } return b;
}
function png(n) {
  const px = pixels(n), raw = Buffer.alloc(n * (n * 4 + 1)); for (let j = 0; j < n; j++) px.copy(raw, j * (n * 4 + 1) + 1, j * n * 4, (j + 1) * n * 4);
  const part = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const h = Buffer.alloc(13); h.writeUInt32BE(n, 0); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 6; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', h), part('IDAT', zlib.deflateSync(raw, { level: 9 })), part('IEND', Buffer.alloc(0))]);
}
function bmp(n) { // the older form, for the small sizes
  const px = pixels(n), row = Math.ceil(n / 32) * 4, b = Buffer.alloc(40 + n * n * 4 + row * n); b.writeUInt32LE(40, 0); b.writeInt32LE(n, 4); b.writeInt32LE(n * 2, 8); b.writeUInt16LE(1, 12); b.writeUInt16LE(32, 14); b.writeUInt32LE(n * n * 4 + row * n, 20);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const s = ((n - 1 - j) * n + i) * 4, d = 40 + (j * n + i) * 4; b[d] = px[s + 2]; b[d + 1] = px[s + 1]; b[d + 2] = px[s]; b[d + 3] = px[s + 3]; if (!px[s + 3]) b[40 + n * n * 4 + j * row + (i >> 3)] |= 128 >> (i & 7); } return b;
}
function icon() { // -> { images: [Buffer], group: Buffer } ; images are numbered from 1
  const sizes = [256, 64, 48, 32, 24, 16], images = sizes.map(n => n > 64 ? png(n) : bmp(n)), group = Buffer.alloc(6 + sizes.length * 14); group.writeUInt16LE(1, 2); group.writeUInt16LE(sizes.length, 4);
  sizes.forEach((n, i) => { const o = 6 + i * 14; group[o] = group[o + 1] = n % 256; group.writeUInt16LE(1, o + 4); group.writeUInt16LE(32, o + 6); group.writeUInt32LE(images[i].length, o + 8); group.writeUInt16LE(i + 1, o + 12); }); return { images, group };
}
module.exports = { icon, png };
