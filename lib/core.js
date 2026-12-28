'use strict';
// The worker that owns the tree. The web server only passes questions to it.
const { parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const { scan } = require('./scan');
const { Snapshots } = require('./snapshots');
const { plain, unsaved } = require('./plain');
const { KINDS } = require('./kinds');
const snaps = new Snapshots(workerData.dataDir);
let run = null, tree = null, gen = workerData.gen || 0, status = workerData.status || { phase: 'idle' }, memo = {}, dirty = false;

const disk = root => { const s = fs.statfsSync(root); return { size: s.blocks * s.bsize, free: s.bfree * s.bsize, used: (s.blocks - s.bfree) * s.bsize }; };
function tell() { parentPort.postMessage({ event: status }); }
function progress() {
  status.files = tree.nf; status.dirs = tree.nd; status.bytes = tree.live.alloc; status.queue = run ? run.queue : 0; status.ms = Date.now() - status.at; status.errDirs = tree.errDirs.length;
}
function start(root) {
  if (run) return { ok: false, busy: true };
  const mine = ++gen; memo = {}; status = { phase: 'scanning', gen, root, at: Date.now() };
  try { status.disk = disk(root); run = scan(root, { onTree: t => { tree = t; } }); }
  catch (e) { tree = run = null; status.phase = 'failed'; status.error = plain(e); tell(); return { ok: true, gen }; }
  progress(); tell();
  const beat = setInterval(() => { dirty = true; progress(); tell(); }, 400);
  run.result.then(why => {
    clearInterval(beat); run = null; dirty = false; if (mine !== gen) return;
    if (tree.errDirs.some(([i]) => i === 0)) throw { code: tree.errDirs.find(([i]) => i === 0)[1] }; // not even the top could be read
    progress(); status.phase = why === 'done' ? 'done' : 'partial'; status.disk = disk(root); status.totals = tree.totals();
    status.locked = tree.errDirs.slice(0, 200).map(([i, code]) => [tree.dirPath(i), code]);
    status.memory = process.memoryUsage().rss;
    if (why === 'done') try { status.slot = snaps.save(tree, status.disk); } catch (e) { status.saveError = unsaved(e); }
    status.snapshots = snaps.all(); tell();
  }).catch(e => { clearInterval(beat); run = null; status.phase = 'failed'; tree = null; status.error = plain(e); tell(); });
  return { ok: true, gen };
}
const fresh = () => { if (dirty) { tree.rollup(); dirty = false; } };
const once = (k, f) => run ? f() : (memo[k] ??= f());
const ops = {
  scan: ({ root }) => start(root),
  cancel: () => { if (run) run.cancel(); return { ok: !!run }; },
  status: () => ({ ...status, snapshots: snaps.all(), kinds: KINDS.map(k => k.name) }),
  forget: () => { const left = snaps.forget(); status.snapshots = snaps.all(); delete status.slot; tell(); return { left }; },
  ...require('./questions')(() => ({ tree, gen, once, read: i => snaps.read(i) })),
};
const FREE = new Set(['scan', 'cancel', 'status', 'compare', 'forget']);
parentPort.on('message', ({ n, op, args }) => {
  try {
    if (!FREE.has(op)) {
      if (!tree) return parentPort.postMessage({ n, error: 'no survey yet', code: 409 });
      if (args.gen !== undefined && args.gen !== gen) return parentPort.postMessage({ n, error: 'an older survey', code: 409 });
      for (const k of ['d', 'under']) if (args[k] !== undefined && args[k] >= tree.nd) return parentPort.postMessage({ n, error: 'no such folder', code: 404 });
      fresh();
    }
    const r = ops[op](args); parentPort.postMessage(r === null ? { n, error: 'not found', code: 404 } : { n, r });
  } catch (e) { parentPort.postMessage({ n, error: 'failed: ' + e.message, code: 500 }); }
});
