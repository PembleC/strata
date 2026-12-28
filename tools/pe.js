'use strict';
// Just enough of the Windows program format to turn a copy of node.exe into Strata.exe.
// Nothing that is already in the file moves: the new resources go into one new section at
// the end, and the header is pointed at it.
const align = (n, a) => Math.ceil(n / a) * a, ICON = 3, RCDATA = 10, GROUP_ICON = 14, VERSION = 16;
function open(b) {
  const pe = b.readUInt32LE(60); if (b.toString('latin1', 0, 2) !== 'MZ' || b.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw Error('not a Windows program');
  const o = pe + 24; if (b.readUInt16LE(pe + 4) !== 0x8664 || b.readUInt16LE(o) !== 0x20b) throw Error('not a 64-bit x64 program');
  const n = b.readUInt16LE(pe + 6), table = o + b.readUInt16LE(pe + 20), sections = [];
  for (let i = 0; i < n; i++) { const s = table + i * 40; sections.push({ name: b.toString('latin1', s, s + 8).replace(/\0+$/, ''), vsize: b.readUInt32LE(s + 8), va: b.readUInt32LE(s + 12), size: b.readUInt32LE(s + 16), raw: b.readUInt32LE(s + 20) }); }
  return { pe, o, n, table, sections, dir: i => o + 112 + i * 8 };
}
// Takes the signature off. It vouched for the unchanged file, so keeping it would be false.
function unsign(b) {
  const p = open(b), d = p.dir(4), at = b.readUInt32LE(d), len = b.readUInt32LE(d + 4); if (!at) return b;
  if (at + len !== b.length) throw Error('the signature is not at the end of the file'); const out = Buffer.from(b.subarray(0, at)); out.fill(0, d, d + 8); return out;
}
function resources(b) { // -> [{ path: [type, name, language], data }]
  const p = open(b), rva = b.readUInt32LE(p.dir(2)), s = p.sections.find(s => rva >= s.va && rva < s.va + s.vsize), base = s.raw + rva - s.va, out = [];
  (function walk(at, path) {
    const h = base + at, n = b.readUInt16LE(h + 12) + b.readUInt16LE(h + 14);
    for (let i = 0; i < n; i++) {
      const e = h + 16 + i * 8, id = b.readUInt32LE(e), to = b.readUInt32LE(e + 4); let key = id; if (id >>> 31) { const q = base + (id & 0x7fffffff); key = b.toString('utf16le', q + 2, q + 2 + b.readUInt16LE(q) * 2); }
      if (to >>> 31) walk(to & 0x7fffffff, [...path, key]); else { const q = base + to, r = b.readUInt32LE(q) - s.va + s.raw; out.push({ path: [...path, key], data: Buffer.from(b.subarray(r, r + b.readUInt32LE(q + 4))) }); }
    }
  })(0, []); return out;
}
function layout(list, va) { // directory tables, then names, then data entries, then the data
  const root = new Map(); for (const r of list) { let m = root; r.path.forEach((k, i) => { if (i === 2) m.set(k, r.data); else { if (!m.has(k)) m.set(k, new Map()); m = m.get(k); } }); }
  const sorted = m => [...m].sort(([a], [b]) => typeof a !== typeof b ? (typeof a === 'string' ? -1 : 1) : a < b ? -1 : 1);
  const dirs = [], names = [], leaves = []; let at = 0; const seen = [root];
  while (seen.length) { const m = seen.shift(), d = { m, at }; at += 16 + m.size * 8; dirs.push(d); for (const [k, v] of sorted(m)) { if (typeof k === 'string') names.push(k); if (v instanceof Map) seen.push(v); else leaves.push({ data: v }); } }
  const where = new Map(); for (const k of names) if (!where.has(k)) { where.set(k, at); at += 2 + k.length * 2; } at = align(at, 4);
  for (const l of leaves) { l.entry = at; at += 16; } for (const l of leaves) { at = align(at, 16); l.at = at; at += l.data.length; }
  const b = Buffer.alloc(at), dirOf = new Map(dirs.map(d => [d.m, d.at])), leafOf = new Map(leaves.map(l => [l.data, l]));
  for (const { m, at } of dirs) { const l = sorted(m), n = l.filter(([k]) => typeof k === 'string').length; b.writeUInt16LE(n, at + 12); b.writeUInt16LE(l.length - n, at + 14); l.forEach(([k, v], i) => { const e = at + 16 + i * 8; b.writeUInt32LE(typeof k === 'string' ? (where.get(k) | 0x80000000) >>> 0 : k, e); b.writeUInt32LE(v instanceof Map ? (dirOf.get(v) | 0x80000000) >>> 0 : leafOf.get(v).entry, e + 4); }); }
  for (const [k, p] of where) { b.writeUInt16LE(k.length, p); b.write(k, p + 2, 'utf16le'); }
  for (const l of leaves) { b.writeUInt32LE(va + l.at, l.entry); b.writeUInt32LE(l.data.length, l.entry + 4); l.data.copy(b, l.at); } return b;
}
function setResources(b, list, name = '.strata') {
  const p = open(b), FA = b.readUInt32LE(p.o + 36), SA = b.readUInt32LE(p.o + 32), end = p.table + p.n * 40; if (end + 40 > b.readUInt32LE(p.o + 60) || b.subarray(end, end + 40).some(x => x)) throw Error('no room for another section');
  const last = p.sections.reduce((a, s) => s.va > a.va ? s : a), va = align(last.va + last.vsize, SA), raw = align(b.length, FA), data = layout(list, va), out = Buffer.alloc(raw + align(data.length, FA)); b.copy(out); data.copy(out, raw);
  out.write(name, end, 8, 'latin1'); out.writeUInt32LE(data.length, end + 8); out.writeUInt32LE(va, end + 12); out.writeUInt32LE(align(data.length, FA), end + 16); out.writeUInt32LE(raw, end + 20); out.writeUInt32LE(0x40000040, end + 36); // readable data
  out.writeUInt16LE(p.n + 1, p.pe + 6); out.writeUInt32LE(b.readUInt32LE(p.o + 8) + align(data.length, FA), p.o + 8); out.writeUInt32LE(align(va + data.length, SA), p.o + 56); out.writeUInt32LE(va, p.dir(2)); out.writeUInt32LE(data.length, p.dir(2) + 4); return out;
}
const setWindowed = b => b.writeUInt16LE(2, open(b).o + 68); // 3 is a console program, 2 is not
function checksum(b) { const at = open(b).o + 64; b.writeUInt32LE(0, at); let s = 0; for (let i = 0; i + 1 < b.length; i += 2) { s += b[i] | b[i + 1] << 8; s = (s & 0xffff) + (s >>> 16); } if (b.length & 1) s += b[b.length - 1]; s = (s & 0xffff) + (s >>> 16); b.writeUInt32LE((s & 0xffff) + b.length, at); }
function versionInfo(version, words) {
  const v = version.split('.').map(Number).concat(0, 0, 0, 0), z = s => Buffer.from(s + '\0', 'utf16le'), pad = b => Buffer.concat([b, Buffer.alloc(align(b.length, 4) - b.length)]);
  const block = (key, value, text, kids = []) => { const head = pad(Buffer.concat([Buffer.alloc(6), z(key)])), body = kids.length ? Buffer.concat([value.length ? pad(value) : value, ...kids.map((k, i) => i < kids.length - 1 ? pad(k) : k)]) : value, b = Buffer.concat([head, body]); b.writeUInt16LE(b.length, 0); b.writeUInt16LE(text ? value.length / 2 : value.length, 2); b.writeUInt16LE(text ? 1 : 0, 4); return b; };
  const f = Buffer.alloc(52); [0xfeef04bd, 0x10000, v[0] << 16 | v[1], v[2] << 16 | v[3], v[0] << 16 | v[1], v[2] << 16 | v[3], 0x3f, 0, 0x40004, 1].forEach((x, i) => f.writeUInt32LE(x >>> 0, i * 4));
  const none = Buffer.alloc(0), strings = Object.entries(words).map(([k, s]) => block(k, z(s), 1));
  return block('VS_VERSION_INFO', f, 0, [block('StringFileInfo', none, 1, [block('040904b0', none, 1, strings)]), block('VarFileInfo', none, 1, [block('Translation', Buffer.from([9, 4, 0xb0, 4]), 0)])]);
}
module.exports = { open, unsign, resources, setResources, setWindowed, checksum, versionInfo, ICON, RCDATA, GROUP_ICON, VERSION };
