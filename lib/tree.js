'use strict';
// A whole drive in typed arrays. A folder's files are contiguous, and so are its
// subfolders; a child's index is always larger than its parent's, so totals roll up
// in one backwards pass.
const { KINDS, K, F, dirFlags, extOf, kindOf } = require('./kinds');
const NK = KINDS.length;
const AGES = [30, 182, 365, 730, 1826, Infinity]; // days
const NA = AGES.length;

class Grow {
  constructor(T, stride = 1, cap = 4096) { this.T = T; this.s = stride; this.a = new T(cap * stride); }
  need(n) { if (n * this.s > this.a.length) { const b = new this.T(Math.ceil(n * 1.6) * this.s); b.set(this.a); this.a = b; } }
}
class Top { // keeps the n largest
  constructor(n) { this.n = n; this.h = []; }
  min() { return this.h.length < this.n ? -Infinity : this.h[0][0]; }
  add(v, x) {
    const h = this.h;
    if (h.length < this.n) { h.push([v, x]); let i = h.length - 1; while (i) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } return; }
    if (v <= h[0][0]) return;
    h[0] = [v, x]; let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= h.length) break; if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++; if (h[c][0] >= h[i][0]) break; [h[c], h[i]] = [h[i], h[c]]; i = c; }
  }
  list() { return this.h.sort((a, b) => b[0] - a[0]).map(x => x[1]); }
}

class Tree {
  constructor(root, now = Date.now() / 1000) {
    this.root = root.replace(/[\\/]+$/, '') + '\\';
    this.now = now;
    this.nd = 0; this.nf = 0;
    this.dn = []; this.fnames = [];            // folder names; each folder's file names joined with '/'
    const g = (T, s) => new Grow(T, s);
    this.D = { parent: g(Int32Array), depth: g(Uint8Array), flags: g(Uint8Array), f0: g(Int32Array), fc: g(Int32Array), d0: g(Int32Array), dc: g(Int32Array),
      self: g(Float64Array), alloc: g(Float64Array), logical: g(Float64Array), files: g(Float64Array), newest: g(Uint32Array), kinds: g(Float64Array, NK), ages: g(Float64Array, NA) };
    this.Fi = { parent: g(Int32Array), alloc: g(Float64Array), logical: g(Float64Array), touched: g(Uint32Array), kind: g(Uint8Array), ext: g(Uint16Array), link: g(Uint8Array) };
    this.exts = ['']; this.extId = new Map([['', 0]]);
    this.hard = []; this.seen = new Set();     // [file index, inode]
    this.errDirs = []; this.errFiles = 0; this.links = 0;
    this.live = { alloc: 0, logical: 0 };
    this.cache = new Map(); this.addDirs(-1, [this.root]);
  }
  addDirs(parent, names) {
    const D = this.D, n = this.nd + names.length;
    for (const k in D) D[k].need(n);
    if (parent >= 0) { D.d0.a[parent] = this.nd; D.dc.a[parent] = names.length; }
    for (const name of names) {
      const i = this.nd++; this.dn.push(name); this.fnames.push('');
      D.parent.a[i] = parent;
      const depth = parent < 0 ? 0 : Math.min(255, D.depth.a[parent] + 1); D.depth.a[i] = depth;
      D.flags.a[i] = parent < 0 ? 0 : dirFlags(D.flags.a[parent], name, depth, this.dn[parent]);
    }
  }
  // nums: logical, alloc, touched for each file. hard: [position, inode BigInt]
  addFiles(dir, joined, nums, hard) {
    const names = joined ? joined.split('/') : [], n = names.length, A = this.Fi, D = this.D;
    for (const k in A) A[k].need(this.nf + n);
    const base = this.nf; D.f0.a[dir] = base; D.fc.a[dir] = n; this.fnames[dir] = joined;
    const flags = D.flags.a[dir];
    for (let j = 0; j < n; j++) {
      const i = base + j, ext = extOf(names[j]);
      let e = this.extId.get(ext);
      if (e === undefined) { if (this.exts.length < 65535) { e = this.exts.length; this.exts.push(ext); this.extId.set(ext, e); } else e = 0; }
      A.parent.a[i] = dir; A.logical.a[i] = nums[j * 3]; A.alloc.a[i] = nums[j * 3 + 1]; A.touched.a[i] = nums[j * 3 + 2];
      A.ext.a[i] = e; A.kind.a[i] = kindOf(names[j], ext, flags, nums[j * 3]); A.link.a[i] = 0;
      this.live.alloc += nums[j * 3 + 1]; this.live.logical += nums[j * 3];
    }
    if (hard) for (const [j, ino] of hard) {
      this.hard.push([base + j, ino]);
      if (this.seen.has(ino)) { A.link.a[base + j] = 1; this.live.alloc -= A.alloc.a[base + j]; this.live.logical -= A.logical.a[base + j]; }
      else this.seen.add(ino);
    }
    this.nf += n;
  }
  // One physical file may have several names. Charge it to one of them, chosen the same way
  // every time so that two surveys can be compared: outside WinSxS first, then by path.
  settleHardLinks() {
    const by = new Map(), L = this.Fi.link.a;
    for (const [i, ino] of this.hard) { const g = by.get(ino); g ? g.push(i) : by.set(ino, [i]); }
    this.live = { alloc: 0, logical: 0 };
    let extra = 0;
    for (const g of by.values()) {
      if (g.length > 1) {
        const c = g.map(i => { const p = this.filePath(i); return [/\\winsxs\\/i.test(p) ? 1 : 0, p, i]; });
        c.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
        c.forEach((x, j) => { L[x[2]] = j ? 1 : 0; }); extra += g.length - 1;
      } else L[g[0]] = 0;
    }
    this.hard = []; this.seen = new Set(); this.linkNames = extra;
  }
  rollup() {
    const D = this.D, A = this.Fi, n = this.nd, KA = D.kinds.a, G = D.ages.a, al = D.alloc.a, lo = D.logical.a, fi = D.files.a, nw = D.newest.a;
    for (let i = 0; i < n; i++) { al[i] = D.self.a[i]; lo[i] = 0; fi[i] = D.fc.a[i]; nw[i] = 0; }
    KA.fill(0, 0, n * NK); G.fill(0, 0, n * NA);
    for (let i = 0; i < this.nf; i++) {
      const d = A.parent.a[i], t = A.touched.a[i]; if (t > nw[d]) nw[d] = t;
      if (A.link.a[i]) continue;
      const s = A.alloc.a[i]; al[d] += s; lo[d] += A.logical.a[i]; KA[d * NK + A.kind.a[i]] += s; G[d * NA + this.age(t)] += s;
    }
    for (let i = n - 1; i > 0; i--) {
      const p = D.parent.a[i]; al[p] += al[i]; lo[p] += lo[i]; fi[p] += fi[i]; if (nw[i] > nw[p]) nw[p] = nw[i];
      for (let k = 0; k < NK; k++) KA[p * NK + k] += KA[i * NK + k];
      for (let k = 0; k < NA; k++) G[p * NA + k] += G[i * NA + k];
    }
  }
  age(t) { const d = (this.now - t) / 86400; for (let i = 0; i < NA; i++) if (d < AGES[i]) return i; return NA - 1; }
  dirPath(i) { const s = []; for (let d = i; d > 0; d = this.D.parent.a[d]) s.push(this.dn[d]); return this.root + s.reverse().join('\\'); }
  fileName(i) {
    const d = this.Fi.parent.a[i]; let a = this.cache.get(d);
    if (!a) { if (this.cache.size > 400) this.cache.clear(); a = this.fnames[d].split('/'); this.cache.set(d, a); }
    return a[i - this.D.f0.a[d]];
  }
  filePath(i) { const p = this.dirPath(this.Fi.parent.a[i]); return (p.endsWith('\\') ? p : p + '\\') + this.fileName(i); }
  parse(id) { // 'd12' / 'f34' -> known item, or null
    const m = /^([df])(\d{1,9})$/.exec(id); if (!m) return null;
    const i = +m[2]; return i < (m[1] === 'd' ? this.nd : this.nf) ? { dir: m[1] === 'd', i } : null;
  }
  path(id) { const x = this.parse(id); return x && (x.dir ? this.dirPath(x.i) : this.filePath(x.i)); }
  mainKind(d) { const a = this.D.kinds.a, o = d * NK; let b = K.other, v = 0; for (let k = 0; k < NK; k++) if (a[o + k] > v) { v = a[o + k]; b = k; } return b; }
  mainAge(d) { const a = this.D.ages.a, o = d * NA; let b = 0, v = -1; for (let k = 0; k < NA; k++) if (a[o + k] > v) { v = a[o + k]; b = k; } return b; }
  dirRow(d, path) {
    const D = this.D;
    const r = { id: 'd' + d, name: d ? this.dn[d] : this.root, size: D.alloc.a[d], logical: D.logical.a[d], files: D.files.a[d], kind: this.mainKind(d), age: this.mainAge(d), touched: D.newest.a[d], subs: D.dc.a[d], own: D.fc.a[d] };
    if (D.flags.a[d] & F.LOCKED) r.locked = 1; if (path) r.path = this.dirPath(d); return r;
  }
  fileRow(i, path) {
    const A = this.Fi, link = A.link.a[i];
    const r = { id: 'f' + i, name: this.fileName(i), size: link ? 0 : A.alloc.a[i], logical: A.logical.a[i], kind: A.kind.a[i], age: this.age(A.touched.a[i]), touched: A.touched.a[i] };
    if (link) r.link = 1; if (this.isAway(i)) r.away = 1; if (path) r.path = this.filePath(i); return r;
  }
  isAway(i) { return this.Fi.logical.a[i] >= 4096 && this.Fi.alloc.a[i] < this.Fi.logical.a[i] * .05 && !!(this.D.flags.a[this.Fi.parent.a[i]] & F.CLOUD); }
  item(id) {
    const x = this.parse(id); if (!x) return null;
    const r = x.dir ? this.dirRow(x.i, 1) : this.fileRow(x.i, 1), up = [];
    for (let d = x.dir ? x.i : this.Fi.parent.a[x.i]; d >= 0; d = this.D.parent.a[d]) up.push({ id: 'd' + d, name: d ? this.dn[d] : this.root });
    r.up = up.reverse(); if (!x.dir) r.dir = 'd' + this.Fi.parent.a[x.i];
    if (x.dir) { r.kinds = Array.from(this.D.kinds.a.slice(x.i * NK, x.i * NK + NK)); r.ages = Array.from(this.D.ages.a.slice(x.i * NA, x.i * NA + NA)); r.self = this.D.self.a[x.i]; }
    return r;
  }
  children(d, min) { // direct contents >= min, largest first; the rest summed up
    const D = this.D, A = this.Fi, out = []; let rs = 0, rc = 0; const rk = new Float64Array(NK), ra = new Float64Array(NA);
    for (let i = D.d0.a[d], e = i + D.dc.a[d]; i < e; i++) {
      const s = D.alloc.a[i];
      if (s >= min) out.push([s, 1, i]); else { rs += s; rc += 1 + D.files.a[i]; for (let k = 0; k < NK; k++) rk[k] += D.kinds.a[i * NK + k]; for (let k = 0; k < NA; k++) ra[k] += D.ages.a[i * NA + k]; }
    }
    for (let i = D.f0.a[d], e = i + D.fc.a[d]; i < e; i++) {
      const s = A.link.a[i] ? 0 : A.alloc.a[i];
      if (s >= min) out.push([s, 0, i]); else { rs += s; rc++; rk[A.kind.a[i]] += s; ra[this.age(A.touched.a[i])] += s; }
    }
    out.sort((a, b) => b[0] - a[0]);
    const best = a => { let b = 0; for (let k = 1; k < a.length; k++) if (a[k] > a[b]) b = k; return b; };
    return { out, rest: rc && rs > 0 ? { name: rc.toLocaleString('en-US') + ' smaller items', size: rs, files: rc, kind: best(rk), age: best(ra), rest: 1 } : null };
  }
  map(d, minShare = 1 / 6000, budget = 2200) { // opens the largest folders first until the budget is spent
    const total = this.D.alloc.a[d], min = Math.max(1, total * minShare), root = this.dirRow(d);
    let left = budget; const q = [[total, d, root]];
    while (q.length && left > 0) {
      let b = 0; for (let i = 1; i < q.length; i++) if (q[i][0] > q[b][0]) b = i;
      const [s, dir, node] = q[b]; q[b] = q[q.length - 1]; q.pop();
      if (s < min * 3) continue;
      const { out, rest } = this.children(dir, min);
      if (!out.length) continue;
      node.kids = [];
      for (const [cs, isDir, i] of out) { const c = isDir ? this.dirRow(i) : this.fileRow(i); node.kids.push(c); left--; if (isDir) q.push([cs, i, c]); }
      if (rest && rest.size >= min * .5) { node.kids.push(rest); left--; }
      node.kids.sort((a, b) => b.size - a.size);
    }
    return root;
  }
  here(d, limit = 300) { const { out, rest } = this.children(d, 0); const rows = out.slice(0, limit).map(([, isDir, i]) => isDir ? this.dirRow(i, 1) : this.fileRow(i, 1)); return { rows, more: Math.max(0, out.length - limit), total: out.length }; }
  mask(d) { if (!d) return null; const m = new Uint8Array(this.nd), P = this.D.parent.a; m[d] = 1; for (let i = d + 1; i < this.nd; i++) if (m[P[i]]) m[i] = 1; return m; }
  files({ under = 0, kind = -1, ext = null, before = 0, skip = 0, limit = 200 } = {}) {
    const A = this.Fi, m = this.mask(under), t = new Top(limit), e = ext === null ? -1 : this.extId.has(ext) ? this.extId.get(ext) : -2, fl = this.D.flags.a;
    let count = 0, bytes = 0;
    for (let i = 0; i < this.nf; i++) {
      const p = A.parent.a[i];
      if (A.link.a[i] || (m && !m[p]) || (kind >= 0 && A.kind.a[i] !== kind) || (e !== -1 && A.ext.a[i] !== e) || (before && A.touched.a[i] >= before) || (skip && fl[p] & skip)) continue;
      const s = A.alloc.a[i]; count++; bytes += s; if (s > t.min()) t.add(s, i);
    }
    return { rows: t.list().map(i => this.fileRow(i, 1)), count, bytes };
  }
  // A folder that is mostly one subfolder says nothing new, so the subfolder stands for it.
  folders({ under = 0, limit = 150 } = {}) {
    const D = this.D, m = this.mask(under), t = new Top(limit), big = new Float64Array(this.nd);
    for (let i = this.nd - 1; i > 0; i--) { const p = D.parent.a[i]; if (D.alloc.a[i] > big[p]) big[p] = D.alloc.a[i]; }
    for (let i = 1; i < this.nd; i++) { if (i === under || (m && !m[i])) continue; const s = D.alloc.a[i]; if (s > t.min() && s > 0 && big[i] < s * .75) t.add(s, i); }
    return { rows: t.list().map(i => this.dirRow(i, 1)) };
  }
  kinds(under = 0) {
    const A = this.Fi, m = this.mask(under), sz = new Float64Array(this.exts.length), ct = new Float64Array(this.exts.length), kc = new Float64Array(NK), ek = new Map();
    for (let i = 0; i < this.nf; i++) { if (A.link.a[i] || (m && !m[A.parent.a[i]])) continue; const e = A.ext.a[i]; sz[e] += A.alloc.a[i]; ct[e]++; kc[A.kind.a[i]]++; if (!ek.has(e)) ek.set(e, A.kind.a[i]); }
    const t = new Top(60); for (let e = 0; e < sz.length; e++) if (sz[e] > t.min() && sz[e] > 0) t.add(sz[e], e);
    return { kinds: KINDS.map((k, i) => ({ kind: i, size: this.D.kinds.a[under * NK + i], count: kc[i] })).filter(k => k.count).sort((a, b) => b.size - a.size),
      exts: t.list().map(e => ({ ext: this.exts[e], size: sz[e], count: ct[e], kind: ek.get(e) })) };
  }
  old(under = 0, years = 2) {
    const D = this.D, cut = Math.floor(this.now - years * 365.25 * 86400), skip = F.WINDOWS | F.PROGRAM, m = this.mask(under), t = new Top(60);
    const files = this.files({ under, before: cut, skip, limit: 150 });
    for (let i = 1; i < this.nd; i++) { // topmost folders in which nothing at all is newer
      if ((m && !m[i]) || D.flags.a[i] & skip || !D.files.a[i] || D.newest.a[i] >= cut) continue;
      const p = D.parent.a[i]; if (p > 0 && D.newest.a[p] < cut && D.files.a[p]) continue;
      if (D.alloc.a[i] > t.min()) t.add(D.alloc.a[i], i);
    }
    return { files: files.rows, count: files.count, bytes: files.bytes, folders: t.list().map(i => this.dirRow(i, 1)) };
  }
  twins(min = 1 << 20, limit = 120) { // same name and same length. A hint, never proof.
    const A = this.Fi, by = new Map(), skip = F.WINDOWS | F.PROGRAM;
    for (let i = 0; i < this.nf; i++) {
      const s = A.logical.a[i]; if (s < min || A.link.a[i] || A.alloc.a[i] < s * .05 || this.D.flags.a[A.parent.a[i]] & skip) continue;
      const g = by.get(s); g ? g.push(i) : by.set(s, [i]);
    }
    const out = [];
    for (const g of by.values()) {
      if (g.length < 2) continue; const n = new Map();
      for (const i of g) { const k = this.fileName(i).toLowerCase(), a = n.get(k); a ? a.push(i) : n.set(k, [i]); }
      for (const a of n.values()) if (a.length > 1) { const al = a.map(i => A.alloc.a[i]); out.push([al.reduce((x, y) => x + y, 0) - Math.max(...al), a]); }
    }
    out.sort((a, b) => b[0] - a[0]);
    return { groups: out.slice(0, limit).map(([spare, a]) => ({ spare, n: a.length, rows: a.slice(0, 12).map(i => this.fileRow(i, 1)) })), count: out.length, bytes: out.reduce((s, x) => s + x[0], 0) };
  }
  search(q, under = 0, limit = 150) {
    const w = q.toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) return { rows: [], count: 0, bytes: 0 };
    const m = this.mask(under), t = new Top(limit), A = this.Fi, D = this.D; let count = 0, bytes = 0;
    const hit = n => { for (const x of w) if (!n.includes(x)) return false; return true; };
    for (let d = 0; d < this.nd; d++) {
      if (m && !m[d]) continue;
      if (d && hit(this.dn[d].toLowerCase())) { count++; const s = D.alloc.a[d] + 1; if (s > t.min()) t.add(s, 'd' + d); }
      const j = this.fnames[d]; if (!j) continue; const l = j.toLowerCase(); if (!hit(l)) continue;
      const a = l.split('/'), f0 = D.f0.a[d];
      for (let k = 0; k < a.length; k++) if (hit(a[k])) { const i = f0 + k, s = A.link.a[i] ? 0 : A.alloc.a[i]; count++; bytes += s; if (s > t.min()) t.add(s, 'f' + i); }
    }
    return { rows: t.list().map(id => id[0] === 'd' ? this.dirRow(+id.slice(1), 1) : this.fileRow(+id.slice(1), 1)), count, bytes };
  }
  find(path) { // exact path -> id
    if (path === this.root) return 'd0';
    if (!path.toLowerCase().startsWith(this.root.toLowerCase())) return null;
    let d = 0; const parts = path.slice(this.root.length).toLowerCase().split('\\');
    for (let n = 0; n < parts.length; n++) {
      let f = -1; for (let i = this.D.d0.a[d], e = i + this.D.dc.a[d]; i < e; i++) if (this.dn[i].toLowerCase() === parts[n]) { f = i; break; }
      if (f < 0) { if (n < parts.length - 1 || !this.fnames[d]) return null; const k = this.fnames[d].toLowerCase().split('/').indexOf(parts[n]); return k < 0 ? null : 'f' + (this.D.f0.a[d] + k); }
      d = f;
    }
    return 'd' + d;
  }
  totals() {
    let away = 0, awayBytes = 0; for (let i = 0; i < this.nf; i++) if (this.isAway(i)) { away++; awayBytes += this.Fi.logical.a[i]; }
    return { alloc: this.D.alloc.a[0], logical: this.D.logical.a[0], files: this.nf, dirs: this.nd, away, awayBytes, linkNames: this.linkNames || 0, links: this.links, errDirs: this.errDirs.length, errFiles: this.errFiles };
  }
}
module.exports = { Tree, AGES, NK, NA };
