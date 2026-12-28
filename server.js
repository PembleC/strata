'use strict';
// Strata: a read-only survey of what fills a drive. Node 20 or newer, no packages.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const threads = require('./lib/threads'), assets = require('./lib/assets'), session = require('./lib/session'), show = require('./lib/window');
const { Alive } = require('./lib/alive');
const VERSION = '1.0.0', HOST = '127.0.0.1', FIRST_PORT = 47821;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };
const FILES = { '/': 'index.html', '/index.html': 'index.html' };
for (const f of ['style.css', 'config.js', 'link.js', 'geology.js', 'map.js', 'app.js', 'demo.js', 'sw.js', 'closed.html', 'closed.js', 'icon.svg', 'notices.txt']) FILES['/' + f] = f;
const HEAD = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cache-Control': 'no-store',
};
const isId = s => typeof s === 'string' && /^[df]\d{1,9}$/.test(s), isPage = s => typeof s === 'string' && /^[0-9a-f]{16}$/.test(s);
const homeOf = dir => crypto.createHash('sha256').update(path.resolve(dir).toLowerCase()).digest('hex');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

async function drives(extra = []) {
  const out = [];
  await Promise.all([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(async l => {
    const root = l + ':\\';
    const s = await Promise.race([fs.promises.statfs(root).catch(() => null), new Promise(r => setTimeout(r, 1500, null).unref())]);
    if (s && s.blocks) out.push({ root, size: s.blocks * s.bsize, free: s.bfree * s.bsize });
  }));
  for (const root of extra) try { const s = fs.statfsSync(root); out.push({ root, size: s.blocks * s.bsize, free: s.bfree * s.bsize, folder: true }); } catch {}
  return out.sort((a, b) => a.root < b.root ? -1 : 1);
}

// onIdle: called once when every page has been closed. Leave it out and Strata runs until stopped.
function create({ dataDir = path.join(__dirname, 'data'), extraRoots = [], reveal = show.showInExplorer, place = show.openPlace, openLink = show.openTab, port = FIRST_PORT, onIdle = null, alive = {} } = {}) {
  const token = crypto.randomBytes(32).toString('hex'), door = crypto.randomBytes(32).toString('hex'), before = session.read(dataDir).keys;
  const waiting = new Map(), streams = new Set(), codes = new Set(); let seq = 0, last = null, lastReveal = 0, lastOpen = 0, core = null, deaths = [], closing = false;
  const home = homeOf(dataDir), life = onIdle ? new Alive(onIdle, alive) : null;
  const write = (r, s) => { if (!r.destroyed && !r.writableEnded) r.write(s); };
  const tellAll = m => { last = m; const s = 'data: ' + JSON.stringify(m) + '\n\n'; for (const r of streams) write(r, s); };
  function wake(gen = 0, status) {
    const c = core = threads.start('core', { dataDir, gen, status }, { resourceLimits: { maxOldGenerationSizeMb: 4096 } });
    c.on('message', m => {
      if (m.event) return tellAll(m.event);
      const w = waiting.get(m.n); if (!w) return; waiting.delete(m.n); m.error ? w[1](Object.assign(Error(m.error), { status: m.code })) : w[0](m.r);
    });
    c.on('error', e => console.error('The surveyor failed:', e.message));
    c.on('exit', () => { // say so, answer everyone who is waiting, and start another
      if (closing || core !== c) return; core = null;
      for (const w of waiting.values()) w[1](Object.assign(Error('The surveyor stopped. Survey again.'), { status: 503 })); waiting.clear();
      const now = Date.now(); deaths = deaths.filter(t => now - t < 60000).concat(now); const again = deaths.length < 4;
      const st = { phase: 'failed', gen: (last?.gen || gen) + 1, root: last?.root, at: last?.at, disk: last?.disk, ms: last?.ms || 0, snapshots: last?.snapshots, error: again ? 'The surveyor stopped unexpectedly, and the survey went with it. Press Survey again.' : 'The surveyor keeps stopping. Close Strata and open it again.' };
      if (again) wake(st.gen, st); tellAll(st);
    });
  }
  wake();
  let seen = null, seenAt = 0; const known = () => { if (!seen || Date.now() - seenAt > 5000) { seenAt = Date.now(); seen = drives(extraRoots); } return seen; }; known(); // a sleeping network drive can take a moment, so ask before the page does
  const ask = (op, args = {}) => new Promise((res, rej) => { if (!core) return rej(Object.assign(Error('The surveyor is not running. Close Strata and open it again.'), { status: 503 })); const n = ++seq; waiting.set(n, [res, rej]); core.postMessage({ n, op, args }); });
  // The link carries a code that works once; the page trades it for the real key. What stays in the browser's history is worthless.
  const newLink = () => { const c = crypto.randomBytes(24).toString('hex'); codes.add(c); if (codes.size > 20) codes.delete(codes.values().next().value); life?.expect(); return `http://${HOST}:${server.address().port}/#c=${c}`; };
  const send = (res, code, body, type = 'application/json; charset=utf-8') => { res.writeHead(code, { ...HEAD, 'Content-Type': type }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
  const fail = (code, msg) => { throw Object.assign(Error(msg), { status: code }); };

  const server = http.createServer(async (req, res) => {
    res.on('error', () => {}); req.on('error', () => {}); // a page that leaves mid-answer is not our trouble
    try {
      const me = HOST + ':' + server.address().port;
      if (req.headers.host !== me) return send(res, 403, { error: 'wrong host' });
      if (req.headers.origin !== undefined && req.headers.origin !== 'http://' + me) return send(res, 403, { error: 'wrong origin' });
      if (!/^\/(?!\/)/.test(req.url)) return send(res, 404, { error: 'unknown' });
      const url = new URL(req.url, 'http://' + me), p = url.pathname, q = url.searchParams;
      if (!p.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'method' });
        const f = Object.hasOwn(FILES, p) && FILES[p]; if (!f) return send(res, 404, 'Not found', 'text/plain');
        return send(res, 200, assets.read(f), TYPES[path.extname(f)]);
      }
      const site = req.headers['sec-fetch-site']; if (site && site !== 'same-origin' && site !== 'none') return send(res, 403, { error: 'cross-site' });
      const body = async () => {
        if (!/^application\/json\b/.test(req.headers['content-type'] || '')) fail(415, 'json only');
        let raw = ''; for await (const c of req) { raw += c; if (raw.length > 4096) fail(413, 'too long'); }
        let b; try { b = JSON.parse(raw || '{}'); } catch { fail(400, 'bad json'); } if (!b || typeof b !== 'object') fail(400, 'bad json'); return b;
      };
      // Who is there? Strata answers a random question in a way only it can, so a page never shows its key to a stranger on this port.
      if (p === '/api/hello' && req.method === 'GET') { const n = q.get('n'); if (!/^[0-9a-f]{32}$/.test(n || '')) fail(400, 'bad question'); return send(res, 200, { strata: true, proofs: [session.print(token), ...before.map(k => k.print)].map(k => session.mac(k, n)) }); }
      if (p === '/api/enter' && req.method === 'POST') { const b = await body(); if (typeof b.code !== 'string' || !codes.delete(b.code)) fail(401, 'That link has been used.'); return send(res, 200, { token }); }
      // A page left over from an earlier run trades its old key for the new one.
      if (p === '/api/resume' && req.method === 'POST') { const b = await body(); if (typeof b.key !== 'string' || !before.some(k => same(k.print, session.print(b.key)))) fail(401, 'token'); return send(res, 200, { token }); }
      // A second launch. The custom header keeps web pages out. Only a caller that can read this user's own session file is handed a link; anyone else can at most make a window appear.
      if (p === '/api/again' && req.method === 'POST') {
        const b = await body(); if (req.headers['x-strata-again'] !== '1' || req.headers.origin !== undefined || site || b.home !== home) fail(403, 'no');
        const s = 'data: {"moved":true}\n\n';
        if (typeof b.proof === 'string' && same(b.proof, session.mac(door, 'again ' + me))) { const link = newLink(); for (const r of streams) write(r, s); return send(res, 200, { strata: true, link }); }
        if (Date.now() - lastOpen > 3000) { lastOpen = Date.now(); openLink(newLink()); } return send(res, 200, { strata: true });
      }
      if (!same(req.headers['x-strata-token'] || '', token)) return send(res, 401, { error: 'token' });
      const int = (k, d, max = 1e9) => { const v = q.get(k); if (v === null) return d; if (!/^-?\d{1,10}$/.test(v) || +v > max || +v < -1) fail(400, 'bad ' + k); return +v; };
      const gen = int('gen', undefined), oneAtATime = () => { if (Date.now() - lastReveal < 700) fail(429, 'One window at a time.'); lastReveal = Date.now(); };
      if (req.method === 'POST') {
        const b = await body();
        if (p === '/api/scan') { const d = (await drives(extraRoots)).find(x => x.root === b.root); if (!d) fail(400, 'That drive is not on this computer any more.'); return send(res, 200, await ask('scan', { root: d.root })); }
        if (p === '/api/cancel') return send(res, 200, await ask('cancel'));
        if (p === '/api/bye') { if (!isPage(b.page)) fail(400, 'bad page'); life?.bye(b.page); return send(res, 200, { ok: true }); }
        if (p === '/api/seen') { if (!isPage(b.page)) fail(400, 'bad page'); life?.seen(b.page, b.hidden === true); return send(res, 200, { ok: true }); }
        if (p === '/api/forget') return send(res, 200, await ask('forget')); // empties Strata's own fixed survey files; takes no names
        if (p === '/api/place') { if (typeof b.name !== 'string' || !Object.hasOwn(show.PLACES, b.name)) fail(400, 'bad place'); oneAtATime(); place(b.name); return send(res, 200, { ok: true }); }
        if (p === '/api/reveal') { // takes an item of the current survey, never a path
          if (!isId(b.id) || !Number.isInteger(b.gen)) fail(400, 'bad id');
          const it = await ask('path', { id: b.id, gen: b.gen }); if (!it.path) fail(404, 'not in this survey');
          try { fs.lstatSync(it.path); } catch { fail(410, 'It is no longer there.'); }
          if (it.path.length > 255) fail(422, 'Explorer cannot select a path this long. Copy the path instead.');
          oneAtATime(); reveal(it.path, it.dir); return send(res, 200, { ok: true });
        }
        return send(res, 404, { error: 'unknown' });
      }
      if (req.method !== 'GET') return send(res, 405, { error: 'method' });
      const d = int('d', 0), under = int('under', 0); if (d < 0 || under < 0) fail(400, 'bad folder');
      switch (p) {
        case '/api/state': return send(res, 200, { ...(await ask('status')), drives: await known(), exe: assets.isExe, version: VERSION, dataDir });
        case '/api/events': { // held open for as long as the page is
          const page = q.get('page'); if (page !== null && !isPage(page)) fail(400, 'bad page'); const id = page || crypto.randomBytes(8).toString('hex');
          res.writeHead(200, { ...HEAD, 'Content-Type': 'text/event-stream' }); res.write(': open\n\n'); if (last) res.write('data: ' + JSON.stringify(last) + '\n\n');
          streams.add(res); life?.join(id); return void res.on('close', () => { streams.delete(res); life?.leave(id); });
        }
        case '/api/map': return send(res, 200, await ask('map', { d, gen, min: 1 / Math.max(500, int('parts', 6000, 40000)), budget: Math.max(50, int('budget', 2200, 5000)) }));
        case '/api/here': return send(res, 200, await ask('here', { d, gen }));
        case '/api/item': if (!isId(q.get('id'))) fail(400, 'bad id'); return send(res, 200, await ask('item', { id: q.get('id'), gen }));
        case '/api/files': { const ext = q.get('ext'); if (ext !== null && !/^[a-z0-9_-]{0,13}$/.test(ext)) fail(400, 'bad ext'); return send(res, 200, await ask('files', { under, gen, kind: int('kind', -1, 99), ext })); }
        case '/api/folders': case '/api/kinds': case '/api/old': case '/api/twins': case '/api/reclaim': return send(res, 200, await ask(p.slice(5), { under, gen }));
        case '/api/search': return send(res, 200, await ask('search', { q: String(q.get('q') || '').slice(0, 200), under, gen }));
        case '/api/compare': return send(res, 200, await ask('compare', { a: int('a', 0), b: int('b', 0) }));
      }
      send(res, 404, { error: 'unknown' });
    } catch (e) { if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'server error' }); else res.end(); if (!e.status) console.error(e); }
  });
  const beat = setInterval(() => { for (const r of streams) write(r, ': still here\n\n'); }, 20000); beat.unref();
  const ready = new Promise((res, rej) => { // the usual port keeps your settings; if it is taken, try the next ones, then any
    let n = 0; server.on('error', e => { if ((e.code === 'EADDRINUSE' || e.code === 'EACCES') && port && n < 11) server.listen(++n < 11 ? port + n : 0, HOST); else rej(e); });
    server.on('listening', () => res(server.address().port)); server.listen(port, HOST);
  });
  return { ready, token, home, newLink, server, ask, life, crash: () => core && core.terminate(),
    settle: () => session.write(dataDir, door, [{ print: session.print(token), at: Date.now() }, ...before]), // once this copy is the one that stays
    close: async () => { closing = true; clearInterval(beat); life?.stop(); for (const r of streams) r.end(); server.close(); server.closeAllConnections(); if (core) await core.terminate(); } };
}
// Asks the usual ports whether this same user's Strata is there. Answers false, true (it has
// opened a window itself), or a link for us to open: the program you just started is the one
// Windows lets bring a window to the front.
async function findRunning(dataDir, below = FIRST_PORT + 11, first = FIRST_PORT) {
  const home = homeOf(dataDir), { door } = session.read(dataDir);
  const one = port => new Promise(ok => {
    const proof = door ? session.mac(door, `again ${HOST}:${port}`) : undefined, good = new RegExp(`^http://127\\.0\\.0\\.1:${port}/#c=[0-9a-f]{48}$`);
    const r = http.request({ host: HOST, port, path: '/api/again', method: 'POST', timeout: 1500, headers: { 'Content-Type': 'application/json', 'X-Strata-Again': '1' } }, x => { let t = ''; x.on('data', c => { if (t.length < 400) t += c; }).on('end', () => { let j; try { j = JSON.parse(t); } catch {} ok(x.statusCode === 200 && j?.strata === true && (good.test(j.link) ? j.link : true)); }).on('error', () => ok(false)); });
    r.on('error', () => ok(false)); r.on('timeout', () => { r.destroy(); ok(false); }); r.end(JSON.stringify({ home, proof }));
  });
  return (await Promise.all(Array.from({ length: Math.max(0, below - first) }, (_, i) => one(first + i)))).find(Boolean) || false;
}

function where() { // surveys: beside the source, or in this user's own app data for Strata.exe
  if (!assets.isExe) return path.join(__dirname, 'data');
  const l = process.env.LOCALAPPDATA; return path.join(l && path.isAbsolute(l) ? l : path.join(require('os').homedir(), 'AppData', 'Local'), 'Strata');
}
async function main() {
  const exe = assets.isExe, args = process.argv.slice(2), has = f => args.includes(f), dataDir = where();
  if (+process.versions.node.split('.')[0] < 20) { console.error('Strata needs Node.js 20 or newer. This is ' + process.version + '.'); process.exit(1); }
  // --no-window is for tests: links are printed and no window opens. One folder may be named to survey just that (or dropped onto the program).
  const quiet = has('--no-window'), folder = args.find(a => !a.startsWith('--')), extraRoots = [];
  const open = link => quiet ? console.log('LINK ' + link) : exe ? show.openApp(link) : has('--open') ? show.openTab(link) : null;
  const stop = async text => { console.error(text); if (exe && !quiet) await show.say(text); process.exit(1); };
  if (folder) { const f = path.resolve(folder); try { if (!fs.statSync(f).isDirectory()) throw 0; extraRoots.push(f.replace(/\\+$/, '') + '\\'); } catch { return stop('Strata can survey a drive or a folder, and that is neither:\n' + f); } }
  const already = async found => { console.log('\n  Strata is already open. Its window is on its way.\n'); if (typeof found === 'string') await (quiet ? console.log('LINK ' + found) : exe ? show.openApp(found) : show.openTab(found)); setTimeout(() => process.exit(0), exe ? 300 : 2500); };
  try {
    let found = await findRunning(dataDir); if (found) return already(found);
    let app; const finish = async () => { setTimeout(() => process.exit(0), 3000).unref(); await app.close(); process.exit(0); };
    app = create({ dataDir, extraRoots, openLink: open, onIdle: exe ? finish : null });
    const port = await app.ready;
    if (port !== FIRST_PORT && (found = await findRunning(dataDir, port))) { await app.close(); return already(found); } // two launches at the same moment
    app.settle();
    if (!exe) console.log('\n  STRATA is running. It can look, but it cannot change your files.\n\n  If no browser opened, go to this address. It works once:\n  ' + app.newLink() + '\n\n  For another tab, double-click Start Strata.cmd again. Close this window to stop.\n');
    if (exe || has('--open')) await open(app.newLink());
  } catch (e) {
    await stop(/^E(ADDR|ACCES)/.test(e.code || '') ? 'Strata could not start, because no local port on this PC was free for it. Restart the PC and try again. If a security program asks about Strata, it only ever talks to this PC itself.' : 'Strata could not start: ' + e.message);
  }
}
if (require.main === module) main();
module.exports = { create, findRunning, main, HEAD, FILES, VERSION };
