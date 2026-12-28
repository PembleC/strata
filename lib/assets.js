'use strict';
// The page's own files: from public/ when run from source, from inside the program otherwise.
// Names come from a fixed list in server.js, never from a request.
const fs = require('fs'), path = require('path');
let sea = null; try { sea = require('node:sea'); if (!sea.isSea()) sea = null; } catch {}
const DEMO = ['lib/demo.js', 'lib/tree.js', 'lib/kinds.js', 'lib/reclaim.js', 'lib/snapshots.js', 'lib/questions.js'];
let demo = null;
function read(name) {
  if (sea) return Buffer.from(sea.getAsset(name));
  if (name === 'demo.js') return demo ??= Buffer.from(require('./pack').pack(path.join(__dirname, '..'), DEMO, "globalThis.StrataDemo = load('lib/demo.js');"));
  return fs.readFileSync(path.join(__dirname, '..', 'public', name));
}
module.exports = { read, isExe: !!sea, DEMO };
