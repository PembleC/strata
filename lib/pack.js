'use strict';
// Joins a few of these files into one script with a tiny loader. No packages, no transforms.
// Used for the sample drive (which runs in the browser) and for Strata.exe.
const fs = require('fs'), path = require('path');
function pack(base, files, start) {
  const parts = files.map(f => JSON.stringify(f) + ': (module, exports, require, __dirname) => {\n' + fs.readFileSync(path.join(base, f), 'utf8').replace(/\r\n/g, '\n') + '\n}');
  return `'use strict';
(() => {
const outer = typeof require === 'function' ? require : () => ({}), made = {}, files = {
${parts.join(',\n')}
};
const load = id => { if (made[id]) return made[id].exports; const m = made[id] = { exports: {} }; files[id](m, m.exports, near(id), ''); return m.exports; };
const near = id => want => {
  if (want[0] !== '.') return outer(want);
  const at = id.split('/').slice(0, -1); for (const p of want.split('/')) p === '..' ? at.pop() : p !== '.' && at.push(p);
  return load(at.join('/').replace(/(\\.js)?$/, '.js'));
};
${start}
})();
`;
}
module.exports = { pack };
