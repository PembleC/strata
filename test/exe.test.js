'use strict';
// node --test test/exe.test.js     Tests the real dist/Strata.exe. No window opens, and it is given
// a private data folder, so your own surveys are not involved. Close Strata before running it.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), crypto = require('crypto');
const { spawn, execFileSync } = require('child_process'), PE = require('../tools/pe');
const EXE = path.join(__dirname, '../dist/Strata.exe'), skip = !fs.existsSync(EXE) && 'build it first: node tools/build-exe.js';
const base = fs.mkdtempSync(path.join(process.env.STRATA_TEST_DIR || os.tmpdir(), 'strata-exe-')), local = path.join(base, 'local'), root = path.join(base, 'small'), running = new Set();
fs.mkdirSync(local); fs.mkdirSync(path.join(root, 'films'), { recursive: true }); fs.writeFileSync(path.join(root, 'films/one.mp4'), Buffer.alloc(3e6, 1)); fs.writeFileSync(path.join(root, 'note.txt'), Buffer.alloc(5000, 1));
const listing = d => fs.readdirSync(d, { recursive: true }).map(f => { const s = fs.lstatSync(path.join(d, f)); return [f, s.size, s.mtimeMs]; }), sleep = ms => new Promise(r => setTimeout(r, ms));
test.after(() => { for (const p of running) p.kill(); try { fs.rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} });
function launch(args = [root], env = {}) {
  const p = spawn(EXE, ['--no-window', ...args], { env: { ...process.env, LOCALAPPDATA: local, ...env }, cwd: base }); running.add(p); p.text = ''; p.stdout.on('data', d => p.text += d); p.stderr.on('data', d => p.text += d);
  p.over = new Promise(r => p.on('exit', code => { running.delete(p); r({ code, at: Date.now() }); })); p.link = (async () => { for (let i = 0; i < 200; i++) { const m = /LINK (http:\/\/127\.0\.0\.1:(\d+))\/#c=(\w+)/.exec(p.text); if (m) return { url: m[1], port: +m[2], code: m[3] }; await sleep(50); } throw Error('no link: ' + p.text); })(); p.link.catch(() => {}); return p;
}
async function page(link) {
  const post = (p, body, token) => fetch(link.url + '/api/' + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Strata-Token': token || '' }, body: JSON.stringify(body) }), { token } = await (await post('enter', { code: link.code })).json(), id = crypto.randomBytes(8).toString('hex');
  const hold = () => new Promise(ok => { const r = http.get(link.url + '/api/events?page=' + id, { headers: { 'X-Strata-Token': token } }, x => { x.resume(); x.on('error', () => {}); ok(r); }); r.on('error', () => {}); });
  return { token, id, hold, post: (p, b) => post(p, b, token), get: async p => (await fetch(link.url + '/api/' + p, { headers: { 'X-Strata-Token': token } })).json() };
}
test('it is a windowed program with our name, unsigned, and the header is sound', { skip }, () => {
  const b = fs.readFileSync(EXE), p = PE.open(b); assert.equal(b.readUInt16LE(p.o + 68), 2); assert.equal(b.readUInt32LE(p.dir(4)), 0); const c = Buffer.from(b); PE.checksum(c); assert.equal(c.readUInt32LE(p.o + 64), b.readUInt32LE(p.o + 64));
  const types = new Set(PE.resources(b).map(r => r.path[0])); for (const t of [PE.ICON, PE.GROUP_ICON, PE.VERSION, PE.RCDATA, 24]) assert.ok(types.has(t), 'resource ' + t);
  for (const t of [os.userInfo().username, os.homedir(), path.join(__dirname, '..')]) assert.ok(!b.includes(t) && !b.includes(Buffer.from(t, 'utf16le')), 'a trace of this PC'); assert.equal(fs.readFileSync(EXE + '.sha256', 'utf8').slice(0, 64), crypto.createHash('sha256').update(b).digest('hex'));
});
test('it surveys, answers a second launch, stays while a page is open, and ends when it is closed', { skip, timeout: 60000 }, async () => {
  const before = listing(root), a = launch(), link = await a.link, me = await page(link);
  for (const f of ['', 'app.js', 'link.js', 'demo.js', 'sw.js', 'closed.html', 'style.css']) assert.equal((await fetch(link.url + '/' + f)).status, 200, f);
  for (const f of ['main.js', 'app', 'server.js', 'lib/core.js', 'session.json', '..%2fsession.json']) assert.equal((await fetch(link.url + '/' + f)).status, 404, f);
  assert.equal((await fetch(link.url + '/api/state')).status, 401); const held = await me.hold(), st = await me.get('state'); assert.equal(st.exe, true); assert.equal(st.dataDir, path.join(local, 'Strata'));
  assert.equal((await me.post('scan', { root: base })).status, 400); await me.post('scan', { root: root + '\\' }); let s; do { await sleep(80); s = await me.get('state'); } while (s.phase === 'scanning'); assert.equal(s.phase, 'done', s.error); assert.equal(s.files, 2); assert.equal(s.saveError, undefined);
  assert.deepEqual(fs.readdirSync(path.join(local, 'Strata')).sort(), ['session.json', 'survey-01.json.gz']); assert.ok(!fs.readFileSync(path.join(local, 'Strata/session.json'), 'utf8').includes(me.token), 'the key itself is not written down');
  const net = execFileSync('netstat', ['-ano', '-p', 'TCP'], { encoding: 'utf8' }).split('\n').map(l => l.trim().split(/\s+/)).filter(l => l[4] === String(a.pid)); assert.ok(net.length); for (const l of net) assert.ok(l[1].startsWith('127.0.0.1:') && (l[2].startsWith('127.0.0.1:') || l[2] === '0.0.0.0:0'), l.join(' '));
  const b = launch(); const again = await b.link; assert.equal(again.port, link.port, 'the same copy answers'); assert.equal((await b.over).code, 0); const other = await page(again); assert.equal(other.token, me.token); const h = await other.hold(); await other.post('bye', { page: other.id }); h.destroy(); // the new window, opened and closed
  await sleep(11000); assert.equal(a.exitCode, null, 'an open page keeps it running with no traffic at all');
  assert.equal((await (await me.post('forget', {})).json()).left, 0); assert.equal(fs.statSync(path.join(local, 'Strata/survey-01.json.gz')).size, 0); assert.equal((await me.get('state')).snapshots.length, 0);
  await me.post('bye', { page: me.id }); held.destroy(); const t = Date.now(), end = await a.over; assert.equal(end.code, 0); assert.ok(end.at - t > 5000 && end.at - t < 14000, 'ended after ' + (end.at - t) + ' ms');
  assert.deepEqual(listing(root), before, 'the surveyed folder is untouched'); assert.deepEqual(fs.readdirSync(local), ['Strata']); assert.deepEqual(fs.readdirSync(base).sort(), ['local', 'small']);
  // started again, it lets the old page back in, and a page that vanished without a word does not end it
  const c = launch(), l2 = await c.link, back = await fetch(l2.url + '/api/resume', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: me.token }) }); assert.equal(back.status, 200); assert.notEqual((await back.json()).token, me.token);
  const p2 = await page(l2), h2 = await p2.hold(); await p2.post('seen', { page: p2.id, hidden: true }); await sleep(6000); h2.destroy(); await sleep(12000); assert.equal(c.exitCode, null, 'a tab put away by the browser keeps it'); c.kill(); await c.over;
});
test('settings in the environment cannot steer it, and nonsense is refused in words', { skip, timeout: 20000 }, async () => {
  const evil = path.join(base, 'evil.js'); fs.writeFileSync(evil, "require('fs').writeFileSync(process.env.PROOF,'ran')"); const proof = path.join(base, 'proof'), p = launch([path.join(base, 'nothing-here')], { NODE_OPTIONS: '--require "' + evil.replaceAll('\\', '/') + '"', PROOF: proof });
  assert.equal((await p.over).code, 1); assert.match(p.text, /neither/); const q = launch(['--eval=' + 'process.exit(7)', '--inspect', path.join(base, 'nope')], {}); assert.equal((await q.over).code, 1); assert.ok(!fs.existsSync(proof), 'NODE_OPTIONS is ignored'); fs.rmSync(evil);
});
