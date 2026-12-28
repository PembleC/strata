'use strict';
// The sample drive. Everything here is made up: the computer, the person called Alex, the
// games and every file. It is measured by the same code as a real survey, inside the page,
// and touches no disk and no network.
const { Tree } = require('./tree'), { F, KINDS } = require('./kinds'), { record } = require('./snapshots');
const GB = 2 ** 30, MB = 2 ** 20, ROOT = 'C:\\';
let seed = 20; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const pad = (n, w = 2) => String(n).padStart(w, '0');

function invent() {
  const top = { dirs: new Map(), files: [] };
  const at = p => { let n = top; for (const s of p.split('\\').filter(Boolean)) { if (!n.dirs.has(s)) n.dirs.set(s, { dirs: new Map(), files: [] }); n = n.dirs.get(s); } return n; };
  const file = (p, name, size, days, cloud) => at(p).files.push([name, size, days, cloud]);
  // n files that together take `total`, uneven the way real ones are
  const many = (p, n, name, total, from, to, rough = 1.1) => { const w = Array.from({ length: n }, () => Math.exp((rnd() + rnd() + rnd() - 1.5) * 2 * rough)), sum = w.reduce((a, b) => a + b, 0); w.forEach((v, i) => file(p, typeof name === 'function' ? name(i) : name.replace('#', pad(i + 1, 3)), Math.max(300, total * v / sum), from + (to - from) * rnd())); };
  const U = 'Users\\alex\\', L = U + 'AppData\\Local\\', R = U + 'AppData\\Roaming\\';

  for (const [t, n, g, d] of [['Lake week', 34, 17.2, 520], ['Garden build', 21, 11.6, 940], ['Birthday', 12, 6.4, 210], ['Phone clips', 160, 8.8, 60]]) many(U + 'Videos\\' + t, n, 'Clip #.mp4', g * GB, d, d + 40);
  many(U + 'Videos\\Captures', 46, i => `Harbor Lights 2026-0${1 + i % 9}-${pad(1 + i % 28)}.mp4`, 17.9 * GB, 40, 300);
  for (let y = 2017; y < 2027; y++) for (let m = 1; m <= 12; m += 2) many(U + `Pictures\\${y}\\${y}-${pad(m)}`, 58, i => `IMG_${pad(i * 7 + m * 311 + y % 10 * 97, 4)}.${i % 9 ? 'jpg' : 'dng'}`, (.28 + (y - 2016) * .06) * GB, (2026 - y) * 365 + 365 - m * 30, (2026 - y) * 365 + 395 - m * 30);
  many(U + 'OneDrive\\Family photos', 420, 'Scan #.tif', 14.8 * GB, 900, 1900); many(U + 'OneDrive\\Paperwork', 240, 'Letter #.pdf', 1.9 * GB, 30, 2400); many(U + 'OneDrive\\Recipes', 60, 'Recipe #.docx', .2 * GB, 20, 1500);
  for (let i = 0; i < 90; i++) file(U + 'OneDrive\\Archive 2015', `Reel ${pad(i + 1, 3)}.mov`, (.2 + rnd() * .5) * GB, 3200, 1);
  for (const [n, g, d] of [['Photo Studio Setup 11.exe', 2.9, 420], ['linux-desktop-24.iso', 5.7, 610], ['PrinterDriver_full.exe', .62, 1300], ['Office installer.img', 4.3, 800], ['Video Editor Trial.msi', 1.1, 150]]) file(U + 'Downloads', n, g * GB, d);
  for (const [n, g, d] of [['Wedding photos from Sam.zip', 6.8, 730], ['course-recordings.zip', 4.4, 1150], ['old phone export.tar', 3.1, 1600], ['map tiles.zip', 1.7, 480]]) file(U + 'Downloads', n, g * GB, d);
  many(U + 'Downloads', 190, i => `document (${i + 1}).${['pdf', 'jpg', 'xlsx', 'png'][i % 4]}`, 1.3 * GB, 3, 900);
  many(U + 'Documents\\Thesis', 130, 'Chapter notes #.docx', .5 * GB, 1500, 2300); file(U + 'Documents\\Thesis', 'interviews-full.wav', 2.4 * GB, 2100); file(U + 'Desktop\\Thesis backup', 'interviews-full.wav', 2.4 * GB, 2090); file(U + 'Documents\\Thesis', 'dataset-final.csv', .9 * GB, 1900); file(U + 'Desktop\\Thesis backup', 'dataset-final.csv', .9 * GB, 1890); file(U + 'Desktop\\USB stick copy\\Thesis', 'dataset-final.csv', .9 * GB, 1880);
  many(U + 'Music\\Ripped CDs', 340, 'Track #.flac', 9.6 * GB, 2200, 3300); many(U + 'Documents\\Accounts', 90, 'Statement #.pdf', .1 * GB, 20, 1500);
  for (const [n, c, g] of [['recipe-site', 900, 1.1], ['weather-clock', 620, .8], ['old-portfolio', 1100, 1.6], ['chess-bot', 380, .5]]) { for (let k = 0; k < 12; k++) many(U + `Code\\${n}\\node_modules\\package-${pad(k + 1)}`, c / 12 | 0, 'module-#.js', g * GB / 12, 100, 900); many(U + `Code\\${n}\\src`, 24, 'part-#.js', 2 * MB, 10, 900); }
  many(U + 'Apple\\MobileSync\\Backup\\phone-backup-1', 700, i => 'part' + pad(i, 5), 21.4 * GB, 640, 660);
  many(U + '.ollama\\models\\blobs', 9, i => 'sha256-model-' + pad(i + 1), 16.3 * GB, 90, 260);
  many(L + 'Temp', 420, i => `tmp${pad(i * 37, 5)}.${i % 3 ? 'tmp' : 'log'}`, 6.1 * GB, 1, 200, 1.6); file(L + 'Docker\\wsl\\disk', 'docker_data.vhdx', 23.7 * GB, 12);
  for (const [b, g] of [['Google\\Chrome', 2.6], ['Microsoft\\Edge', .7]]) { many(L + b + '\\User Data\\Default\\Cache\\Cache_Data', 500, i => 'f_' + pad(i, 6), g * GB, 0, 40); many(L + b + '\\User Data\\Default\\Service Worker\\CacheStorage', 120, i => pad(i, 6) + '_0', g * .4 * GB, 0, 90); }
  many(L + 'npm-cache\\_cacache\\content-v2', 600, i => 'content-' + pad(i, 5), 2.2 * GB, 10, 700); many(L + 'NVIDIA\\DXCache', 160, 'shader#.bin', 1.4 * GB, 2, 120); many(L + 'CrashDumps', 7, 'program#.dmp', 1.2 * GB, 60, 400);
  many(R + 'Chatter\\Cache\\Cache_Data', 300, i => 'f_' + pad(i, 6), 1.5 * GB, 0, 60); many(R + 'Tunebox\\Cache', 200, 'song#.cache', 3.3 * GB, 0, 90); many(R + 'Photo Studio\\Previews', 220, 'preview#.dat', 2.7 * GB, 20, 600);
  const S = 'Program Files (x86)\\Steam\\steamapps\\'; for (const [n, g, d] of [['Harbor Lights', 58.3, 25], ['Iron Orchard', 27.9, 700], ['Paper Moons', 6.2, 1200]]) { many(S + `common\\${n}\\data`, 60, 'world#.pak', g * .8 * GB, d, d + 30); many(S + `common\\${n}\\audio`, 30, 'sound#.bank', g * .2 * GB, d, d + 30); } many(S + 'shadercache', 90, 'pipeline#.bin', 2.1 * GB, 5, 200);
  for (const [n, g] of [['Photo Studio', 6.2], ['Video Editor', 4.8], ['Office Suite', 3.9], ['Browser', 1.1], ['Drawing Tablet', .6]]) many('Program Files\\' + n, 160, i => `lib${pad(i, 3)}.${i % 6 ? 'dll' : 'exe'}`, g * GB, 40, 900);
  many('Windows\\System32', 1300, 'system#.dll', 9.4 * GB, 30, 500); many('Windows\\WinSxS', 1400, 'component#.dll', 7.8 * GB, 30, 700); many('Windows\\SoftwareDistribution\\Download', 60, 'update#.cab', 4.6 * GB, 4, 80); many('Windows\\Installer', 90, 'record#.msi', 2.7 * GB, 100, 1400); many('Windows\\Fonts', 260, 'font#.ttf', .5 * GB, 700, 900); many('Windows\\Temp', 80, 'setup#.tmp', .7 * GB, 5, 300);
  many('Windows.old\\Windows', 500, 'system#.dll', 13.2 * GB, 35, 400); many('$Recycle.Bin\\S-1-5-21-1000', 48, i => `$R${pad(i, 5)}.${i % 3 ? 'mp4' : 'zip'}`, 8.3 * GB, 3, 100, 1.5);
  many('ProgramData\\Package Cache', 50, 'setup#.msi', 2.9 * GB, 100, 1200); many('ProgramData\\Microsoft\\Search\\Data\\Applications', 6, 'index#.db', 1.8 * GB, 0, 2); file('', 'hiberfil.sys', 12.7 * GB, 1); file('', 'pagefile.sys', 9 * GB, 1);
  at('System Volume Information'); at('Users\\guest');
  return top;
}

// An earlier survey of the same invented drive, so that Growth has something to compare.
function earlier(now, days) {
  const s = structuredClone(now); s.at -= days * 86400000; const paths = [], find = new Map(); s.dirs.forEach(([up, name], i) => { paths[i] = up < 0 ? '' : paths[up] + '\\' + name; find.set(paths[i], i); });
  const less = (p, g) => { let i = find.get('\\' + p); s.totals.alloc -= g * GB; for (; i !== undefined && i >= 0; i = s.dirs[i][0]) s.dirs[i][2] -= g * GB; };
  less('Users\\alex\\Videos\\Captures', 6.4); less('Users\\alex\\AppData\\Local\\Docker\\wsl\\disk', 5.1); less('Users\\alex\\AppData\\Local\\Temp', 2.3); less('$Recycle.Bin\\S-1-5-21-1000', 3.9); less('Windows\\SoftwareDistribution\\Download', 2.8); less('Program Files (x86)\\Steam\\steamapps\\common\\Iron Orchard', -4.2);
  return s;
}

function create(tell) {
  let tree = null, gen = 0, memo = {}, st = { phase: 'idle' }, snaps = [], timer = null, slot = 0;
  const once = (k, f) => st.phase === 'scanning' ? f() : (memo[k] ??= f());
  const ask = require('./questions')(() => ({ tree, gen, once, read: i => snaps.find(s => s.slot === i)?.data || null }));
  const heads = () => snaps.map(({ slot, data: d }) => ({ slot, root: d.root, at: d.at, alloc: d.totals.alloc, files: d.totals.files, used: d.disk.used, floor: d.floor })).sort((a, b) => b.at - a.at);
  const size = 476.3 * GB;
  function finish(why) {
    clearInterval(timer); timer = null; tree.settleHardLinks(); tree.rollup(); tree.live = { alloc: tree.D.alloc.a[0], logical: tree.D.logical.a[0] }; tree.links = 14;
    st.phase = why; st.ms = Date.now() - st.at; st.bytes = tree.live.alloc; st.totals = tree.totals(); st.locked = tree.errDirs.map(([i, c]) => [tree.dirPath(i), c]);
    if (why === 'done') { const data = record(tree, st.disk); if (!snaps.length) snaps.push({ slot: ++slot, data: earlier(data, 16) }); snaps.push({ slot: ++slot, data }); if (snaps.length > 12) snaps.shift(); }
    st.snapshots = heads(); tell(st);
  }
  function scan() {
    if (timer) return { ok: false, busy: true };
    seed = 20; const top = invent(); let used = 0, dirs = 0; (function sum(n) { dirs++; for (const f of n.files) if (!f[3]) used += f[1]; n.dirs.forEach(sum); })(top); used += 7.9 * GB;
    memo = {}; tree = new Tree(ROOT); st = { phase: 'scanning', gen: ++gen, root: ROOT, at: Date.now(), disk: { size, used, free: size - used }, files: 0, dirs: 1, bytes: 0, ms: 0, errDirs: 0, snapshots: heads() };
    const queue = [top]; let next = 0, said = 0; const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches, each = Math.ceil(dirs / (still ? 1 : 42));
    timer = setInterval(() => {
      for (let k = 0; k < each && next < queue.length; k++, next++) {
        const n = queue[next], names = [...n.dirs.keys()], now = tree.now;
        if (/^(System Volume Information|guest)$/.test(tree.dn[next])) { tree.errDirs.push([next, 'EPERM']); tree.D.flags.a[next] |= F.LOCKED; }
        tree.addFiles(next, n.files.map(f => f[0]).join('/'), n.files.flatMap(([, s, d, cloud]) => [Math.round(s), cloud ? 0 : Math.ceil(s / 4096) * 4096, Math.round(now - d * 86400)]));
        if (names.length) { tree.addDirs(next, names); queue.push(...n.dirs.values()); }
      }
      Object.assign(st, { files: tree.nf, dirs: tree.nd, bytes: tree.live.alloc, ms: Date.now() - st.at, errDirs: tree.errDirs.length });
      if (next >= queue.length) return finish('done'); tree.rollup(); if (Date.now() - said > 200) { said = Date.now(); tell(st); }
    }, 70);
    tell(st); return { ok: true, gen };
  }
  const refuse = (status, text) => { throw Object.assign(Error(text), { status }); };
  // Takes the same questions as the real program's web address.
  async function api(name, a = {}, body) {
    const n = k => a[k] === undefined ? undefined : +a[k];
    if (name === 'state') return { ...st, snapshots: heads(), kinds: KINDS.map(k => k.name), drives: [{ root: ROOT, size, free: st.disk ? st.disk.free : 0 }] };
    if (name === 'scan') return scan(); if (name === 'cancel') { if (timer) finish('partial'); return { ok: true }; } if (name === 'forget') { snaps = []; st.snapshots = []; tell(st); return { left: 0 }; }
    if (name === 'reveal') refuse(400, 'The real Strata opens this in Explorer. This file is invented.'); if (name === 'place') refuse(400, 'The real Strata opens that Windows page for you.');
    if (name === 'compare') return ask.compare({ a: n('a'), b: n('b') });
    if (!tree || (a.gen !== undefined && n('gen') !== gen)) refuse(409, 'an older survey');
    const q = { ...a, d: n('d') || 0, under: n('under') || 0 }; if (name === 'map') { q.min = 1 / (n('parts') || 6000); q.budget = n('budget') || 2200; } if (name === 'files') { q.kind = n('kind') ?? -1; q.ext = a.ext ?? null; }
    return ask[name](q) ?? refuse(404, 'not found');
  }
  return { api };
}
module.exports = { create };
