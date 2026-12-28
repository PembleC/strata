'use strict';
// One of several walkers. Reads folder listings and file metadata, never file contents.
const { parentPort } = require('worker_threads');
const fs = require('fs');
function walk(path, dev) {
  let ents;
  try { ents = fs.readdirSync(path, { withFileTypes: true }); } catch (e) { return { err: e.code || 'ERR' }; }
  const base = path.endsWith('\\') ? path : path + '\\';
  const dirs = [], files = [], nums = [], hard = [], bad = []; let links = 0;
  for (const e of ents) {
    const name = e.name, p = base + name; let s;
    if (e.isDirectory()) { dirs.push(name); continue; }
    try { s = fs.lstatSync(p); } catch { bad.push(name); continue; }
    if (!e.isFile()) { // a reparse point: a link, a junction, a mounted volume, or a cloud placeholder
      if (s.isSymbolicLink() || String(s.dev) !== dev) { links++; continue; }
      if (s.isDirectory()) { dirs.push(name); continue; }
      if (!s.isFile()) { links++; continue; }
    }
    if (s.nlink > 1) { try { hard.push([files.length, fs.lstatSync(p, { bigint: true }).ino]); } catch {} }
    files.push(name);
    nums.push(s.size, s.blocks * 512, Math.max(0, Math.min(4294967295, Math.floor(Math.max(s.mtimeMs, s.birthtimeMs) / 1000))));
  }
  let self = 0; try { self = fs.lstatSync(path).blocks * 512; } catch {}
  return { dirs, files: files.join('/'), nums: Float64Array.from(nums), hard: hard.length ? hard : null, bad: bad.length ? bad : null, links, self };
}
if (parentPort) parentPort.on('message', ({ jobs, dev }) => {
  const out = [], move = [];
  for (const [id, path] of jobs) { const r = walk(path, dev); r.id = id; if (r.nums) move.push(r.nums.buffer); out.push(r); }
  parentPort.postMessage(out, move);
});
module.exports = { walk };
