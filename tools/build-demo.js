'use strict';
// node tools/build-demo.js     Writes the sample as plain files to dist/demo/, ready to host anywhere.
const fs = require('fs'), path = require('path'), assets = require('../lib/assets');
const base = path.join(__dirname, '..'), out = path.join(base, 'dist', 'demo');
const FILES = ['index.html', 'style.css', 'config.js', 'link.js', 'geology.js', 'map.js', 'demo.js', 'app.js', 'icon.svg', 'notices.txt'];
const DOWNLOAD = 'https://github.com/PembleC/strata/releases/latest/download/Strata.exe'; // what the sample's Download button points to
fs.mkdirSync(out, { recursive: true });
let bytes = 0; for (const f of FILES) {
  let b = assets.read(f);
  if (f === 'config.js') { const s = b.toString().replace('isStatic: false', 'isStatic: true').replace("downloadUrl: ''", `downloadUrl: '${DOWNLOAD}'`); if (!s.includes('isStatic: true') || !s.includes(DOWNLOAD)) throw Error('config.js has changed: isStatic or downloadUrl not found'); b = Buffer.from(s); }
  if (f === 'index.html') b = Buffer.from(b.toString().replace('<title>Strata</title>', '<title>Strata, a sample drive</title>\n<meta name="description" content="Try Strata on an invented drive. The real one maps what fills a Windows PC, and only looks.">'));
  fs.writeFileSync(path.join(out, f), b); bytes += b.length;
}
console.log('dist/demo: ' + FILES.length + ' files, ' + Math.round(bytes / 1024) + ' KB');
