'use strict';
// Every question the page can ask about a finished tree. Shared by the real survey (core.js)
// and the sample drive (demo.js), so the sample shows what the program really does.
const { reclaim } = require('./reclaim'), { compare } = require('./snapshots');
// now() -> { tree, gen, once(key, fn), read(slot) }
module.exports = now => ({
  map: ({ d, min, budget }) => ({ gen: now().gen, node: now().tree.map(d, min, budget) }),
  here: ({ d }) => now().tree.here(d),
  item: ({ id }) => now().tree.item(id),
  files: q => now().tree.files(q),
  folders: ({ under }) => now().once('folders' + under, () => now().tree.folders({ under })),
  kinds: ({ under }) => now().once('kinds' + under, () => now().tree.kinds(under)),
  old: ({ under }) => now().once('old' + under, () => now().tree.old(under)),
  twins: () => now().once('twins', () => now().tree.twins()),
  reclaim: () => now().once('reclaim', () => reclaim(now().tree)),
  search: ({ q, under }) => now().tree.search(q, under),
  path: ({ id }) => ({ path: now().tree.path(id), dir: id[0] === 'd' }),
  compare: ({ a, b }) => {
    const { tree, read } = now(); let x = read(a), y = read(b); if (!x || !y || x.root !== y.root) return null; if (x.at > y.at) [x, y] = [y, x];
    const r = compare(x, y); if (tree && tree.root === y.root) for (const e of [...r.grew, ...r.shrank]) e.id = tree.find(e.path); return r;
  },
});
