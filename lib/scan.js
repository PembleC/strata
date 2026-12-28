'use strict';
// Runs the walkers and fills the tree. The folder list doubles as the work queue.
const { start } = require('./threads');
const { execFile } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const { Tree } = require('./tree');
const { F } = require('./kinds');
const WALKERS = Math.max(2, Math.min(12, (os.availableParallelism?.() || os.cpus().length) - 2));

function scan(root, { onTree, walkers = WALKERS } = {}) {
  const tree = new Tree(root); let next = 0, busy = 0, stopped = false, pool = [], finish;
  const badFiles = []; // [folder, name] that could not be measured directly
  const dev = String(fs.lstatSync(tree.root).dev);
  onTree?.(tree);
  const done = new Promise((resolve, reject) => {
    finish = why => { pool.forEach(w => w.terminate()); pool = []; resolve(why); };
    const feed = w => {
      while (w.inflight < 2 && next < tree.nd && !stopped) {
        const jobs = []; const n = Math.min(24, Math.max(1, Math.ceil((tree.nd - next) / (walkers * 2))));
        while (jobs.length < n && next < tree.nd) { jobs.push([next, tree.dirPath(next)]); next++; }
        w.inflight++; busy++; w.postMessage({ jobs, dev });
      }
    };
    for (let k = 0; k < walkers; k++) {
      const w = start('walker'); w.inflight = 0; pool.push(w);
      w.on('error', e => { if (stopped) return; stopped = true; pool.forEach(x => x.terminate()); pool = []; reject(e); });
      w.on('message', out => {
        if (stopped) return;
        w.inflight--; busy--;
        for (const r of out) {
          if (r.err) { tree.errDirs.push([r.id, r.err]); tree.D.flags.a[r.id] |= F.LOCKED; tree.D.f0.a[r.id] = tree.nf; continue; }
          tree.D.self.a[r.id] = r.self; tree.live.alloc += r.self; tree.links += r.links;
          if (r.bad) for (const b of r.bad) badFiles.push([r.id, b]);
          // held back so that sizes found later can join their folder
          if (r.bad) { r.held = true; heldBack.push(r); } else tree.addFiles(r.id, r.files, r.nums, r.hard);
          if (r.dirs.length) tree.addDirs(r.id, r.dirs);
        }
        for (const x of pool) feed(x);
        if (!busy && next >= tree.nd) finish('done');
      });
    }
    feed(pool[0]);
  });
  const heldBack = [];
  const result = done.then(async why => {
    if (heldBack.length) {
      const lens = why === 'done' ? await listedSizes(tree, heldBack) : new Map();
      for (const r of heldBack) {
        const names = r.files ? r.files.split('/') : [], nums = Array.from(r.nums), pre = tree.dirPath(r.id).replace(/\\?$/, '\\');
        for (const b of r.bad) { const x = lens.get((pre + b).toLowerCase()); if (!x) { tree.errFiles++; continue; } names.push(b); nums.push(x[0], Math.ceil(x[0] / 4096) * 4096, x[1]); }
        tree.addFiles(r.id, names.join('/'), nums, r.hard);
      }
    }
    tree.settleHardLinks(); tree.rollup(); tree.live = { alloc: tree.D.alloc.a[0], logical: tree.D.logical.a[0] };
    return why;
  });
  return { tree, result, cancel() { if (!stopped) { stopped = true; finish('cancelled'); } }, get queue() { return tree.nd - next; } };
}
// The page file and a few others refuse a direct question but their folder still lists their
// length. A constant script; the folders travel in an environment variable, never in the command.
const PS = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; foreach($d in $env:STRATA_DIRS.Split('|')){ foreach($f in (Get-ChildItem -LiteralPath $d -Force -File -ErrorAction SilentlyContinue)){ $f.FullName+'|'+$f.Length+'|'+[DateTimeOffset]::new($f.LastWriteTimeUtc).ToUnixTimeSeconds() } }";
function listedSizes(tree, held) {
  const dirs = []; let len = 0;
  for (const r of held.sort((a, b) => a.id - b.id)) { const p = tree.dirPath(r.id); if (len + p.length > 20000) break; dirs.push(p); len += p.length + 1; }
  return new Promise(res => {
    const out = new Map();
    if (process.platform !== 'win32') return res(out);
    execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\WindowsPowerShell\\v1.0\\powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', PS],
      { env: { ...process.env, STRATA_DIRS: dirs.join('|') }, windowsHide: true, timeout: 30000, maxBuffer: 64 << 20 }, (e, txt) => {
        for (const l of String(txt || '').split(/\r?\n/)) { const p = l.split('|'); if (p.length === 3) out.set(p[0].toLowerCase(), [+p[1] || 0, +p[2] || 0]); }
        res(out);
      });
  });
}
module.exports = { scan, WALKERS };
