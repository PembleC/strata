'use strict';
// node --test test/strata.test.js     Builds a small tree in a temporary folder and surveys it.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { execFileSync } = require('child_process');
const { scan } = require('../lib/scan'), { compare, Snapshots, victim } = require('../lib/snapshots'), zlib = require('zlib'), { reclaim } = require('../lib/reclaim'), { create, findRunning } = require('../server'), { K } = require('../lib/kinds'), { Tree } = require('../lib/tree'), { Alive } = require('../lib/alive'), session = require('../lib/session'), { pack } = require('../lib/pack'), { plain } = require('../lib/plain'), demo = require('../lib/demo');
const base = fs.mkdtempSync(path.join(process.env.STRATA_TEST_DIR || os.tmpdir(), 'strata-test-')), root = path.join(base, 'tree'), outside = path.join(base, 'outside');
const put = (p, n) => { const f = path.join(root, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.alloc(n, 1)); return f; };
const long = 'deep\\' + Array(9).fill('a-rather-long-folder-name-number-x').join('\\');
fs.mkdirSync(outside, { recursive: true }); fs.writeFileSync(path.join(outside, 'secret.bin'), Buffer.alloc(5e6));
put('films/one.mp4', 3e6); put('films/two.mp4', 1e6); put('Ünïcödé 日本 🪨/файл — naïve.txt', 5000); put('proj/node_modules/lib/index.js', 2e6);
put('a/copy.dat', 2e6); put('b/copy.dat', 2e6); put(long + '/end.txt', 100000);
fs.mkdirSync(path.join(root, 'empty')); const orig = put('zeta/hard.bin', 4e6); fs.linkSync(orig, path.join(root, 'a/hard-again.bin'));
fs.symlinkSync(outside, path.join(root, 'junction'), 'junction'); fs.symlinkSync(root, path.join(root, 'films/loop'), 'junction');
const sparse = put('sparse.bin', 0); execFileSync('fsutil', ['sparse', 'setflag', sparse]); fs.truncateSync(sparse, 50e6);
fs.utimesSync(path.join(root, 'films/two.mp4'), 1e9, 1e9);
test.after(() => { try { fs.rmSync(base, { recursive: true, force: true }); } catch {} });
let tree;
test('survey counts everything once', async () => {
  const s = scan(root, { walkers: 3 }); assert.equal(await s.result, 'done'); tree = s.tree; const t = tree.totals();
  assert.equal(t.files, 10); assert.equal(t.links, 2, 'junctions are skipped'); assert.equal(t.errDirs, 0); assert.equal(t.linkNames, 1);
  assert.equal(tree.search('secret').count, 0); assert.equal(tree.search('empty').count, 1);
  assert.equal(t.logical, 3e6 + 1e6 + 5000 + 2e6 + 2e6 + 2e6 + 1e5 + 4e6 + 50e6);
  assert.ok(t.alloc > 14.1e6 && t.alloc < 14.4e6, 'a sparse file takes what it occupies, not its length: ' + t.alloc);
});
test('hard link is charged to the first path', () => {
  const a = tree.item(tree.find(path.join(root, 'a', 'hard-again.bin'))), z = tree.item(tree.find(orig));
  assert.ok(a.size >= 4e6); assert.equal(z.size, 0); assert.equal(z.link, 1);
});
test('unicode names and long paths survive', () => {
  assert.equal(tree.search('файл').rows[0].path, path.join(root, 'Ünïcödé 日本 🪨', 'файл — naïve.txt'));
  const e = tree.search('end.txt').rows[0]; assert.ok(e.path.length > 300); assert.ok(fs.existsSync(e.path)); assert.equal(tree.path(tree.find(e.path)), e.path);
});
test('map parts add up to their folder', () => {
  const walk = n => { if (!n.kids) return; const s = n.kids.reduce((a, k) => a + k.size, 0); assert.ok(s <= n.size + 1 && s >= n.size * .95, n.name); n.kids.forEach(walk); };
  walk(tree.map(0, 1 / 1e6)); assert.equal(tree.map(0).kids[0].name, 'a');
});
test('lists', () => {
  assert.equal(tree.files({ kind: K.video }).count, 2); assert.equal(tree.files({ ext: 'mp4' }).bytes, tree.item(tree.find(path.join(root, 'films'))).size);
  const tw = tree.twins(); assert.equal(tw.count, 1); assert.equal(tw.groups[0].n, 2);
  assert.equal(tree.parse('d999999'), null); assert.equal(tree.parse('../x'), null);
});
test('reclaim rules know where things live', () => {
  const t = new Tree('C:\\'), at = p => { let d = 0; for (const n of p.split('\\')) { let c = -1; for (let i = t.D.d0.a[d]; i < t.D.d0.a[d] + t.D.dc.a[d]; i++) if (t.dn[i] === n) c = i; d = c; } return d; };
  const grow = (level, tr) => { const names = Object.keys(tr); t.addDirs(level, names.filter(n => typeof tr[n] === 'object')); const f = names.filter(n => typeof tr[n] === 'number'); t.addFiles(level, f.join('/'), f.flatMap(n => [tr[n], tr[n], 1.7e9])); const base = t.D.d0.a[level]; names.filter(n => typeof tr[n] === 'object').forEach((n, i) => grow(base + i, tr[n])); };
  grow(0, { temp: { mine: 7e6 }, '$Recycle.Bin': { a: 2e6 }, 'hiberfil.sys': 9e6, 'Program Files (x86)': { Steam: { steamapps: { common: { Game: { 'x.bin': 8e6 } }, shadercache: { s: 2e6 } } }, node_modules: { q: 3e6 } }, Users: { me: { OneDrive: { Pictures: { p: 9e6 } }, vm: { 'odd.vhdx': 3e6, 'Virtual Machines': { 'x.vhdx': 2e6 } }, Downloads: { 'setup.exe': 4e6, 'photo.jpg': 5e6 }, code: { node_modules: { inner: { node_modules: { z: 2e6 } } } }, AppData: { Local: { Temp: { node_modules: { t: 6e6 } }, Google: { Chrome: { 'User Data': { Default: { 'Service Worker': { w: 2e6 }, Cache: { f: 3e6 }, Bookmarks: 5e6 } } } } } } } } });
  t.rollup(); const plan = reclaim(t), r = Object.fromEntries(plan.flatMap(g => g.items).map(x => [x.key, x.size])); assert.deepEqual(plan.map(g => g.key), ['safe', 'cloud', 'cost', 'yours']); assert.equal(plan[0].size, 8e6); assert.equal(plan[0].items[0].key, 'temp');
  assert.deepEqual(r, { roottemp: 7e6, onedrive: 9e6, disks: 3e6, vms: 2e6, sites: 2e6, bin: 2e6, hiber: 9e6, games: 8e6, shader: 2e6, installers: 4e6, modules: 2e6, temp: 6e6, browser: 3e6 }); assert.equal(t.mainKind(at('Program Files (x86)\\Steam')), K.games);
});
test('snapshots compare, and only use fixed slots', async () => {
  const dir = path.join(base, 'data'), s = new Snapshots(dir); for (let i = 0; i < 14; i++) s.save(tree, { used: 1 });
  assert.equal(fs.readdirSync(dir).length, 13); assert.equal(s.all().length, 12);
  fs.writeFileSync(path.join(dir, 'survey-03.json.gz'), zlib.gzipSync('{"v":1,"dirs":[]}')); fs.writeFileSync(path.join(dir, 'survey-04.json.gz'), 'half'); assert.equal(new Snapshots(dir).all().length, 11, 'damaged ones are passed over');
  const x = new Snapshots(path.join(base, 'shared')), y = new Snapshots(path.join(base, 'shared')); x.save(tree, {}); y.save(tree, {}); assert.equal(new Snapshots(path.join(base, 'shared')).all().length, 2, 'two at once keep both');
  const D = 86400000, h = (at, root = 'C') => ({ at, root }), l = [h(D * 1), h(D * 40), h(D * 40 + 9), h(D * 40 + 99), h(D * 2, 'D')]; assert.equal(victim(l), l[2], 'the middle of a busy day goes first'); assert.equal(victim([l[0], l[1], l[4]]), l[0]);
  put('films/three.mp4', 9e6); const n = scan(root, { walkers: 2 }); await n.result; const slot = s.save(n.tree, { used: 2 });
  const again = new Snapshots(dir); assert.equal(again.all()[0].slot, slot); assert.equal(again.read(99), null);
  const r = compare(again.read(again.all().find(x => x.files === 10).slot), again.read(slot)); assert.equal(r.grew[0].name, 'films'); assert.ok(r.grew[0].delta >= 9e6 && r.grew[0].delta < 9.1e6); assert.equal(r.shrank.length, 0);
});
test('growth claims only what it knows', () => {
  const snap = (dirs, top, total) => ({ v: 1, root: 'C:\\', at: 1, floor: 2e6, totals: { alloc: total, files: 1 }, top, dirs: [[-1, 'C:\\', total, 1], ...dirs] });
  let r = compare(snap([], [], 9e6), snap([[0, 'edge', 2.1e6, 1]], [], 9.1e6)); assert.equal(r.grew.length, 0, 'crossing the floor is not growth');
  r = compare(snap([], [], 1e6), snap([[0, 'new', 50e6, 1]], [], 51e6)); assert.equal(r.grew[0].before, null); assert.equal(r.grew[0].delta, 48e6);
  r = compare(snap([], [['pagefile.sys', 1e6]], 1e6), snap([], [['pagefile.sys', 60e6]], 60e6)); assert.deepEqual([r.grew[0].path, r.grew[0].delta], ['C:\\pagefile.sys', 59e6]);
});
test('cancel stops early and leaves a usable tree', async () => { const s = scan(root, { walkers: 2 }); s.cancel(); assert.equal(await s.result, 'cancelled'); assert.ok(s.tree.map(0)); });
test('the server refuses strangers', async () => {
  const opened = [], tabs = [], places = [], app = create({ dataDir: path.join(base, 'data2'), extraRoots: [root], reveal: p => opened.push(p), place: p => places.push(p), openLink: l => tabs.push(l), port: 0 }), port = await app.ready;
  const req = (p, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => { const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: { 'x-strata-token': app.token, ...(body ? { 'content-type': 'application/json' } : {}), ...headers } }, x => { let t = ''; x.on('data', c => t += c).on('end', () => { let j; try { j = JSON.parse(t); } catch {} ok({ code: x.statusCode, t, j, h: x.headers }); }); }); r.on('error', no); if (body) r.write(JSON.stringify(body)); r.end(); });
  try {
    assert.equal(app.server.address().address, '127.0.0.1');
    assert.equal((await req('/api/state')).code, 200);
    assert.equal((await req('/api/state', { headers: { 'x-strata-token': '' } })).code, 401);
    assert.equal((await req('/api/state', { headers: { 'x-strata-token': 'f'.repeat(64) } })).code, 401);
    assert.equal((await req('/api/state?token=' + app.token, { headers: { 'x-strata-token': '' } })).code, 401);
    for (const host of ['evil.example', 'localhost:' + port, '127.0.0.1', '127.0.0.1:1']) assert.equal((await req('/', { headers: { host } })).code, 403, host);
    for (const origin of ['http://evil.example', 'null', 'https://127.0.0.1:' + port]) assert.equal((await req('/api/state', { headers: { origin } })).code, 403, origin);
    assert.equal((await req('/api/state', { headers: { 'sec-fetch-site': 'cross-site' } })).code, 403);
    for (const p of ['/../server.js', '/..%2fserver.js', '/%2e%2e/server.js', '/lib/core.js', '/data/', '//x', '/constructor']) assert.equal((await req(p)).code, 404, p);
    const home = await req('/'); assert.equal(home.code, 200); assert.match(home.h['content-security-policy'], /default-src 'none'/); assert.ok(!home.t.includes(app.token)); assert.ok(!/<script(?![^>]*src=)|\sstyle=|\son\w+=/.test(home.t), 'no inline code');
    assert.equal((await req('/api/scan', { method: 'POST', body: { root: outside } })).code, 400);
    assert.equal((await req('/api/scan', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: { root } })).code, 415);
    const { gen } = (await req('/api/scan', { method: 'POST', body: { root } })).j; let st; do { await new Promise(r => setTimeout(r, 60)); st = (await req('/api/state')).j; } while (st.phase === 'scanning'); assert.equal(st.phase, 'done');
    const act = body => req('/api/reveal', { method: 'POST', body });
    for (const id of ['../../Windows', 'C:\\Windows\\System32\\cmd.exe', '/select,x', 'd1 & calc', 'd-1', '', null, 5, ['d1'], { a: 1 }]) assert.equal((await act({ id, gen })).code, 400, String(id));
    assert.equal((await act({ id: 'd99999', gen })).code, 404); assert.equal((await act({ id: 'd1', gen: gen + 1 })).code, 409); assert.equal((await act({ path: outside, gen })).code, 400);
    assert.equal((await req('/api/reveal?id=d1&gen=' + gen)).code, 404); assert.deepEqual(opened, []);
    assert.equal((await act({ id: 'd1', gen })).code, 200); assert.equal(opened.length, 1); assert.equal((await act({ id: 'd1', gen })).code, 429);
    const far = (await req('/api/search?q=end.txt')).j.rows[0]; assert.equal((await act({ id: far.id, gen })).code, 422, 'too long for Explorer');
    const c = /#c=(\w+)$/.exec(app.newLink())[1], enter = b => req('/api/enter', { method: 'POST', headers: { 'x-strata-token': '' }, body: b }); assert.equal((await enter({ code: 'x' })).code, 401); assert.equal((await enter({ code: c })).j.token, app.token); assert.equal((await enter({ code: c })).code, 401, 'a link works once');
    const again = (headers, b = { home: app.home }) => req('/api/again', { method: 'POST', headers: { 'x-strata-token': '', ...headers }, body: b }); assert.equal((await again({})).code, 403); assert.equal((await again({ 'x-strata-again': '1', origin: 'http://127.0.0.1:' + port })).code, 403); assert.equal((await again({ 'x-strata-again': '1' }, { home: 'x' })).code, 403); assert.equal(tabs.length, 0);
    assert.equal(await findRunning(path.join(base, 'data2'), port + 1, port), true); assert.equal(tabs.length, 1); assert.equal(await findRunning(path.join(base, 'elsewhere'), port + 1, port), false);
    app.settle(); const link = await findRunning(path.join(base, 'data2'), port + 1, port); assert.match(link, new RegExp('^http://127.0.0.1:' + port + '/#c=[0-9a-f]{48}$'), 'a launch by the same user gets a link to open itself'); assert.equal(tabs.length, 1);
    assert.equal((await again({ 'x-strata-again': '1' }, { home: app.home, proof: 'f'.repeat(64) })).j.link, undefined, 'a wrong proof gets no link');
    const n = 'ab'.repeat(16), hello = (await req('/api/hello?n=' + n, { headers: { 'x-strata-token': '' } })).j; assert.equal(hello.proofs[0], session.mac(session.print(app.token), n)); assert.ok(!JSON.stringify(hello).includes(app.token)); assert.equal((await req('/api/hello?n=1')).code, 400); assert.equal((await req('/api/hello?n=' + n, { headers: { origin: 'http://evil.example' } })).code, 403);
    for (const key of ['f'.repeat(64), app.token, session.print(app.token), 5, null]) assert.equal((await req('/api/resume', { method: 'POST', headers: { 'x-strata-token': '' }, body: { key } })).code, 401, 'only a key from an earlier run');
    for (const name of ['C:\\Windows\\System32\\cmd.exe', 'ms-settings:about', '__proto__', 'constructor', '', null, ['bin']]) assert.equal((await req('/api/place', { method: 'POST', body: { name } })).code, 400, String(name)); assert.deepEqual(places, []);
    await new Promise(r => setTimeout(r, 750)); assert.equal((await req('/api/place', { method: 'POST', body: { name: 'storage' } })).code, 200); assert.deepEqual(places, ['storage']);
    for (const p of ['/api/forget', '/api/place', '/api/bye', '/api/scan', '/api/reveal']) assert.equal((await req(p, { method: 'POST', headers: { 'x-strata-token': '' }, body: {} })).code, 401, p);
    assert.equal((await req('/api/bye', { method: 'POST', body: { page: '../x' } })).code, 400); assert.equal((await req('/api/events?page=x')).code, 400);
    assert.equal((await req('/api/map?d=999999')).code, 404); assert.equal((await req('/api/map?d=x')).code, 400);
    await app.crash(); await new Promise(r => setTimeout(r, 150)); const st2 = (await req('/api/state')).j; assert.equal(st2.phase, 'failed'); assert.ok(st2.gen > gen); assert.equal((await req('/api/here?d=0&gen=' + gen)).code, 409);
    const g2 = (await req('/api/scan', { method: 'POST', body: { root } })).j; assert.ok(g2.gen > st2.gen); await new Promise(r => setTimeout(r, 600)); assert.equal((await req('/api/state')).j.phase, 'done', 'it recovers after a crash');
  } finally { await app.close(); }
});
test('the program has no way to delete, move or rename', () => {
  const src = ['server.js', ...fs.readdirSync(path.join(__dirname, '../lib')).map(f => 'lib/' + f), ...fs.readdirSync(path.join(__dirname, '../public')).filter(f => f.endsWith('.js')).map(f => 'public/' + f)].map(f => [f, fs.readFileSync(path.join(__dirname, '..', f), 'utf8')]);
  let writes = []; for (const [f, s] of src) { assert.ok(!/\b(unlink|rmdir|rmSync|rename|copyFile|truncate|utimes|chmod|createWriteStream|appendFile|openSync|symlink|link)(Sync)?\s*\(|promises\.(rm|open)|fs\.rm\b|innerHTML|insertAdjacentHTML|\beval\(|shell:/.test(s), f); for (const m of s.match(/writeFile\w*\([^,]+,/g) || []) writes.push(f + ' ' + m); }
  assert.deepEqual(writes, ['lib/session.js writeFileSync(file(dir),', 'lib/snapshots.js writeFileSync(file,'], 'two writes: the session note and the survey slots, both under fixed names');
  assert.match(fs.readFileSync(path.join(__dirname, '../lib/snapshots.js'), 'utf8'), /'survey-' \+ String\(i\)/); assert.match(fs.readFileSync(path.join(__dirname, '../lib/session.js'), 'utf8'), /path\.join\(dir, 'session\.json'\)/);
});
test('nothing in the program or the page points at another computer', () => {
  const files = ['server.js', ...['lib', 'public'].flatMap(d => fs.readdirSync(path.join(__dirname, '..', d)).filter(f => f !== 'notices.txt').map(f => d + '/' + f))];
  for (const f of files) { const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/http:\/\/www\.w3\.org\/2000\/svg|https:\/\/ page where|\/\^https:/g, ''); assert.ok(!/https?:\/\/(?!'|127|\$\{HOST\})|wss?:\/\/|sendBeacon|XMLHttpRequest|EventSource|require\('(https|net|tls|dns|dgram|http2)'\)/.test(s), f); if (f !== 'server.js') assert.ok(!/require\('http'\)/.test(s), f); }
});
test('erasing surveys empties Strata\'s own files and nothing else', () => {
  const dir = path.join(base, 'mine'), s = new Snapshots(dir); s.save(tree, {}); s.save(tree, {}); fs.writeFileSync(path.join(dir, 'letter.txt'), 'keep'); fs.writeFileSync(path.join(dir, 'survey-99.json.gz'), 'keep');
  const precious = path.join(base, 'precious.txt'); fs.writeFileSync(precious, 'keep'); fs.linkSync(precious, path.join(dir, 'survey-05.json.gz')); // a trap: our name, somebody else's file
  assert.equal(s.forget(), 1, 'the trap is reported, not emptied'); assert.equal(s.all().length, 0); assert.equal(fs.statSync(path.join(dir, 'survey-01.json.gz')).size, 0); for (const f of [precious, path.join(dir, 'letter.txt'), path.join(dir, 'survey-99.json.gz')]) assert.equal(fs.readFileSync(f, 'utf8'), 'keep');
  for (let i = 0; i < 13; i++) s.save(tree, {}); assert.equal(fs.readFileSync(precious, 'utf8'), 'keep', 'saving steps around it too');
});
test('it ends when the page is closed, and only then', () => {
  let ended = 0; const a = new Alive(() => ended++, { tick: 1e9, close: 3, lost: 50, first: 10 }), t = n => { while (n--) a.tick(() => ended++); };
  t(9); assert.equal(ended, 0, 'waits for the first window'); a.join('p'); t(5000); assert.equal(ended, 0, 'an open page keeps it for ever'); a.bye('p'); a.leave('p'); t(1); a.join('p'); t(100); assert.equal(ended, 0, 'a reload is not a goodbye');
  a.seen('p', true); t(6); a.leave('p'); t(40); assert.equal(ended, 0, 'a tab put to sleep is waited for'); a.join('p'); a.join('q'); a.bye('q'); a.leave('q'); t(100); assert.equal(ended, 0, 'one of two closed');
  a.leave('p'); t(2); assert.equal(ended, 0); t(1); assert.equal(ended, 1); t(50); assert.equal(ended, 1, 'once');
  const b = new Alive(() => ended++, { tick: 1e9, close: 3, lost: 50, first: 10 }); b.join('p'); b.seen('p', true); for (let i = 0; i < 6; i++) b.tick(() => ended++); b.leave('p'); for (let i = 0; i < 52; i++) b.tick(() => ended++); assert.equal(ended, 2, 'in the end it does end');
  const c = new Alive(() => ended++, { tick: 1e9, close: 3, lost: 50, first: 10 }); c.join('p'); c.seen('p', true); c.leave('p'); for (let i = 0; i < 3; i++) c.tick(() => ended++); assert.equal(ended, 3, 'closing hides the page a moment earlier; that is still closing'); c.stop(); a.stop(); b.stop();
});
test('a page from an earlier run is let back in, a stranger is not', async () => {
  const dir = path.join(base, 'runs'), one = create({ dataDir: dir, port: 0 }); await one.ready; one.settle(); const old = one.token; await one.close(); assert.ok(!fs.readFileSync(path.join(dir, 'session.json'), 'utf8').includes(old));
  const two = create({ dataDir: dir, port: 0 }), port = await two.ready; try { const r = k => fetch(`http://127.0.0.1:${port}/api/resume`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: k }) }); assert.equal((await (await r(old)).json()).token, two.token); assert.equal((await r(session.print(old))).status, 401, 'what is on disk is not a key'); } finally { await two.close(); }
  fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify({ door: 'x', keys: [{ print: session.print(old), at: Date.now() - 8 * 86400000 }, null, { print: 'zz' }] })); assert.deepEqual(session.read(dir), { door: null, keys: [] }, 'forgotten after a week');
});
test('a drive that cannot be read is explained in words', async () => {
  const gone = path.join(base, 'unplugged'); fs.mkdirSync(gone); const app = create({ dataDir: path.join(base, 'data3'), port: 0 }); await app.ready; fs.rmdirSync(gone);
  try { await app.ask('scan', { root: gone + '\\' }); const st = await app.ask('status'); assert.equal(st.phase, 'failed'); assert.match(st.error, /plugged in/); assert.ok(!/E[A-Z]{4}/.test(st.error)); assert.equal(st.snapshots.length, 0, 'a failure is not filed as a survey'); } finally { await app.close(); }
  assert.match(plain({ code: 'EPERM' }), /did not let/); assert.match(plain({ code: 'EWHAT' }), /\(EWHAT\)/);
});
test('the sample drive answers every question the page asks', async () => {
  let st; const { api } = demo.create(s => { st = s; }); await api('scan'); await assert.rejects(api('reveal'), /invented/); while (st.phase === 'scanning') await new Promise(r => setTimeout(r, 30)); assert.equal(st.phase, 'done'); assert.ok(st.disk.free > 0 && st.totals.alloc < st.disk.used);
  const g = st.gen; for (const [q, a] of [['map', { d: 0 }], ['here', { d: 1 }], ['item', { id: 'd1' }], ['files', {}], ['folders', {}], ['kinds', {}], ['old', {}], ['twins', {}], ['search', { q: 'thesis' }]]) assert.ok(await api(q, { ...a, gen: g }), q); assert.deepEqual((await api('reclaim', { gen: g })).map(x => x.key), ['safe', 'cloud', 'cost', 'yours', 'leave']);
  const s = st.snapshots, c = await api('compare', { a: s[0].slot, b: s[1].slot }); assert.ok(c.grew.length > 3 && c.shrank.length); assert.equal((await api('state')).drives.length, 1);
});
test('the joined program holds the same modules', () => { const box = {}; new Function('globalThis', 'require', pack(path.join(__dirname, '..'), ['lib/demo.js', 'lib/tree.js', 'lib/kinds.js', 'lib/reclaim.js', 'lib/snapshots.js', 'lib/questions.js'], "globalThis.D = load('lib/demo.js');"))(box, undefined); assert.equal(typeof box.D.create, 'function'); });
