'use strict';
// node tools/build-exe.js     Makes dist/Strata.exe from the Node.js that runs this script.
// Needs nothing but Node 24 for Windows x64: no packages, no downloads, no network.
//  1. join the program into one script           2. have Node pack it with the page's files
//  3. copy node.exe, take off its signature      4. put the pack, an icon and a version in
//  5. mark it as a windowed program              6. check for traces of this PC, write the hash
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const { pack } = require('../lib/pack'), assets = require('../lib/assets'), { FILES, VERSION } = require('../server'), PE = require('./pe'), { icon } = require('./icon');
const base = path.join(__dirname, '..'), dist = path.join(base, 'dist'), FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2:';
if (process.platform !== 'win32' || process.arch !== 'x64' || +process.versions.node.split('.')[0] < 24) throw Error('Build with Node 24 or newer for Windows x64.');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'strata-build-'));
try {
  const lib = fs.readdirSync(path.join(base, 'lib')).filter(f => f.endsWith('.js') && !['pack.js', 'demo.js'].includes(f)).sort().map(f => 'lib/' + f);
  const program = pack(base, ['server.js', ...lib], `const role = outer('worker_threads').workerData?.strataRole;
if (role) load('lib/' + role + '.js'); else { globalThis.STRATA_TEXT = outer('node:sea').getAsset('app', 'utf8'); load('server.js').main(); }`);
  const put = (name, data) => { fs.writeFileSync(path.join(tmp, name), data); return name; }, inside = { app: put('main.js', program) };
  for (const f of new Set(Object.values(FILES))) inside[f] = put('page-' + f, assets.read(f));
  // Bare file names, so that no folder of this PC ends up in the pack. execArgvExtension: NODE_OPTIONS and the like cannot steer the program.
  put('sea.json', JSON.stringify({ main: 'main.js', output: 'pack.blob', disableExperimentalSEAWarning: true, useSnapshot: false, useCodeCache: false, execArgvExtension: 'none', assets: inside }));
  execFileSync(process.execPath, ['--experimental-sea-config', 'sea.json'], { cwd: tmp, stdio: 'pipe', env: { SystemRoot: process.env.SystemRoot } });
  const blob = fs.readFileSync(path.join(tmp, 'pack.blob'));

  let exe = PE.unsign(fs.readFileSync(process.execPath)); const { images, group } = icon(), EN = 1033;
  const at = exe.indexOf(FUSE + '0'); if (at < 0 || exe.indexOf(FUSE, at + 1) >= 0) throw Error('this node.exe cannot carry a program'); exe.write('1', at + FUSE.length, 'latin1');
  const kept = PE.resources(exe).filter(r => ![PE.ICON, PE.GROUP_ICON, PE.VERSION].includes(r.path[0]));
  exe = PE.setResources(exe, [...kept, { path: [PE.RCDATA, 'NODE_SEA_BLOB', 0], data: blob }, ...images.map((data, i) => ({ path: [PE.ICON, i + 1, EN], data })), { path: [PE.GROUP_ICON, 1, EN], data: group },
    { path: [PE.VERSION, 1, EN], data: PE.versionInfo(VERSION, { FileDescription: 'Strata', FileVersion: VERSION, InternalName: 'Strata', OriginalFilename: 'Strata.exe', ProductName: 'Strata', ProductVersion: VERSION, Comments: 'A read-only survey of what fills a drive. Built on Node.js ' + process.version + '.' }) }]);
  PE.setWindowed(exe); PE.checksum(exe);

  const traces = [os.userInfo().username, os.homedir(), os.hostname(), base].filter(Boolean), found = traces.filter(t => [t, t.replaceAll('\\', '/'), t.replaceAll('\\', '\\\\')].some(s => exe.includes(Buffer.from(s, 'utf8')) || exe.includes(Buffer.from(s, 'utf16le'))));
  if (found.length) throw Error('traces of this PC are inside: ' + found.length + ' of ' + traces.length + ' (user name, home folder, computer name, source folder)');

  fs.mkdirSync(dist, { recursive: true }); fs.writeFileSync(path.join(dist, 'Strata.exe'), exe); const sha = crypto.createHash('sha256').update(exe).digest('hex');
  fs.writeFileSync(path.join(dist, 'Strata.exe.sha256'), sha + '  Strata.exe\n');
  const readme = path.join(base, 'README.md'), s = fs.readFileSync(readme, 'utf8'), t = s.replace(/(SHA-256 of Strata\.exe \d[\d.]*: `)[0-9a-f]*`/, () => 'SHA-256 of Strata.exe ' + VERSION + ': `' + sha + '`'); if (t !== s) fs.writeFileSync(readme, t);
  console.log(`dist/Strata.exe  ${exe.length} bytes (${(exe.length / 2 ** 20).toFixed(1)} MB), program and pages ${Math.round(blob.length / 1024)} KB\nSHA-256 ${sha}\nNo user name, home folder, computer name or source folder found inside.`);
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
