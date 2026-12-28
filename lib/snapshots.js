'use strict';
// Past surveys, kept in fixed slots inside data/. There is one slot more than is shown: the
// next survey goes into that spare, so a write that fails halfway costs nothing, and nothing
// in this program ever needs to delete or rename a file.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const KEEP = 12, SLOTS = KEEP + 1, MAX = 4 << 20;
const num = v => Number.isFinite(v) && v >= 0;
function valid(s) {
  return !!s && s.v === 1 && typeof s.root === 'string' && num(s.at) && !!s.totals && num(s.totals.alloc) && num(s.totals.files) && num(s.floor) && Array.isArray(s.dirs) && s.dirs.length > 0
    && s.dirs.every((d, i) => Array.isArray(d) && Number.isInteger(d[0]) && d[0] < i && (i ? d[0] >= 0 : d[0] === -1) && typeof d[1] === 'string' && num(d[2]))
    && (s.top === undefined || (Array.isArray(s.top) && s.top.every(f => Array.isArray(f) && typeof f[0] === 'string' && num(f[1]))));
}
const day = t => new Date(t).toDateString();
// Which one to give up: the middle surveys of a busy day first, otherwise the oldest of the
// drive that has the most.
function victim(list) {
  const l = [...list].sort((a, b) => a.at - b.at), kin = s => l.filter(x => x.root === s.root && day(x.at) === day(s.at));
  const mid = l.find(s => { const k = kin(s); return k.length > 2 && k[0] !== s && k[k.length - 1] !== s; }); if (mid) return mid;
  const n = s => l.filter(x => x.root === s.root).length; return l.reduce((a, b) => n(b) > n(a) ? b : a);
}
class Snapshots {
  constructor(dir) { this.dir = dir; this.load(); }
  load() { this.list = []; for (let i = 1; i <= SLOTS; i++) { const s = this.read(i); if (s) this.list.push(this.head(i, s)); } }
  file(i) { return path.join(this.dir, 'survey-' + String(i).padStart(2, '0') + '.json.gz'); }
  head(i, s) { return { slot: i, root: s.root, at: s.at, alloc: s.totals.alloc, files: s.totals.files, used: s.disk?.used || 0, floor: s.floor }; }
  read(i) {
    if (!Number.isInteger(i) || i < 1 || i > SLOTS) return null;
    try { const s = JSON.parse(zlib.gunzipSync(fs.readFileSync(this.file(i)), { maxOutputLength: 200 << 20 })); return valid(s) ? s : null; } catch { return null; }
  }
  all() { const spare = this.list.length > KEEP ? victim(this.list) : null; return this.list.filter(s => s !== spare).sort((a, b) => b.at - a.at); }
  // Strata's own files and nothing else: a fixed name, an ordinary file, not a link to elsewhere.
  mine(i) { try { const s = fs.lstatSync(this.file(i)); return s.isFile() && s.nlink === 1; } catch (e) { return e.code === 'ENOENT'; } }
  forget() { // empties each slot. There is no command here that removes a file, not even our own.
    let left = 0; for (let i = 1; i <= SLOTS; i++) { if (!fs.existsSync(this.file(i))) continue; try { if (!this.mine(i)) throw 0; put(this.file(i), ''); } catch { left++; } }
    this.load(); return left;
  }
  save(tree, disk) {
    const buf = zlibbed(tree, disk);
    fs.mkdirSync(this.dir, { recursive: true }); this.load(); // another Strata may have written since
    let slot = 0; for (let i = 1; i <= SLOTS && !slot; i++) if (!this.list.some(s => s.slot === i) && this.mine(i)) slot = i;
    if (!slot) slot = victim(this.list).slot;
    if (!this.mine(slot)) throw Object.assign(Error('not an ordinary file'), { code: 'EACCES' });
    try { put(this.file(slot), buf); } finally { this.load(); }
    return slot;
  }
}
const put = (file, bytes) => fs.writeFileSync(file, bytes, { flush: true });
function record(tree, disk, floor = 2 << 20) { // folders under the floor are left out
  const D = tree.D, A = tree.Fi, top = [];
  for (let i = D.f0.a[0], e = i + D.fc.a[0]; i < e; i++) if (!A.link.a[i]) top.push([tree.fileName(i), A.alloc.a[i]]);
  top.sort((a, b) => b[1] - a[1]);
  const at = new Map([[0, 0]]), dirs = [[-1, tree.root, D.alloc.a[0], D.files.a[0]]];
  for (let i = 1; i < tree.nd; i++) if (D.alloc.a[i] >= floor) { at.set(i, dirs.length); dirs.push([at.get(D.parent.a[i]), tree.dn[i], D.alloc.a[i], D.files.a[i]]); }
  return { v: 1, root: tree.root, at: Date.now(), totals: tree.totals(), disk, top: top.slice(0, 1000), floor, dirs };
}
function zlibbed(tree, disk) { // raise the floor until the file is small enough
  for (let floor = 2 << 20; ; floor *= 2) { const buf = zlib.gzipSync(JSON.stringify(record(tree, disk, floor))); if (buf.length <= MAX) return buf; }
}
// a older, b newer. A folder missing from a survey was under that survey's floor, or did not
// exist. Its size then is unknown, so only the change beyond the floor is claimed.
function compare(a, b, limit = 80) {
  const all = new Map();
  const load = (s, k) => { const p = []; s.dirs.forEach(([up, name, size], i) => { p[i] = up < 0 ? '' : p[up] + '\\' + name; const key = p[i].toLowerCase(); let e = all.get(key); if (!e) all.set(key, e = { path: p[i], up: up < 0 ? null : p[up].toLowerCase(), name, a: null, b: null }); e[k] = size; }); };
  load(a, 'a'); load(b, 'b');
  const floor = Math.max(a.floor, b.floor), best = new Map(), rows = [];
  const diff = e => e.a === null ? Math.max(0, e.b - a.floor) : e.b === null ? -Math.max(0, e.a - b.floor) : e.b - e.a;
  for (const e of all.values()) { e.d = diff(e); if (e.up !== null) { const m = best.get(e.up) || [0, 0]; if (e.d > m[0]) m[0] = e.d; if (e.d < m[1]) m[1] = e.d; best.set(e.up, m); } }
  const row = (path, name, x, y, delta) => rows.push({ path, name, before: x, after: y, delta });
  for (const [k, e] of all) { if (e.up === null || Math.abs(e.d) < floor) continue; const m = best.get(k) || [0, 0]; if (e.d > 0 ? m[0] > e.d * .75 : m[1] < e.d * .75) continue; row(b.root + e.path.slice(1), e.name, e.a, e.b, e.d); }
  if (a.top && b.top) { // files lying directly in the root, such as the page file
    const f = new Map(); for (const [n, s] of a.top) f.set(n.toLowerCase(), [n, s, 0]); for (const [n, s] of b.top) { const x = f.get(n.toLowerCase()); x ? x[2] = s : f.set(n.toLowerCase(), [n, 0, s]); }
    let rest = 0, x = 0, y = 0; for (const [n, p, q] of f.values()) if (Math.abs(q - p) >= floor) row(b.root + n, n, p, q, q - p); else { rest += q - p; x += p; y += q; }
    if (Math.abs(rest) >= floor) row(b.root, 'Smaller files directly in ' + b.root, x, y, rest);
  }
  return { a: { at: a.at, alloc: a.totals.alloc }, b: { at: b.at, alloc: b.totals.alloc }, floor, floorA: a.floor, floorB: b.floor,
    grew: rows.filter(r => r.delta > 0).sort((x, y) => y.delta - x.delta).slice(0, limit), shrank: rows.filter(r => r.delta < 0).sort((x, y) => x.delta - y.delta).slice(0, limit) };
}
module.exports = { Snapshots, record, compare, victim, SLOTS, KEEP };
