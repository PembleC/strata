'use strict';
const $ = id => document.getElementById(id), UNITS = [[1, 'bytes'], [1024, 'KB'], [2 ** 20, 'MB'], [2 ** 30, 'GB'], [2 ** 40, 'TB']];
function unitOf(b) { let i = 0; while (i < 4 && b >= UNITS[i + 1][0] * .9995) i++; return UNITS[i]; }
function fmt(b) { const s = b < 0 ? '−' : ''; b = Math.abs(b); const [u, n] = unitOf(b), v = b / u; return s + (n === 'bytes' ? Math.round(v) : v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + ' ' + n; }
const count = n => Number(n).toLocaleString('en-US'), plural = (n, w) => count(n) + ' ' + w + (n === 1 ? '' : 's');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const ago = t => { if (!t) return 'date unknown'; const d = (Date.now() / 1000 - t) / 86400; return d < 1 ? 'changed today' : d < 45 ? 'changed ' + plural(Math.round(d), 'day') + ' ago' : d < 700 ? 'changed ' + Math.round(d / 30.4) + ' months ago' : 'changed ' + (d / 365.25).toFixed(d < 3650 ? 1 : 0) + ' years ago'; };
const when = t => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const store = { get(k, d) { try { return localStorage.getItem('strata.' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('strata.' + k, v); } catch {} } };

// ?demo=1, or the hosted copy: the same page, asking an invented drive instead of the program.
const DEMO = STRATA.isStatic || new URLSearchParams(location.search).has('demo'), sample = DEMO ? StrataDemo.create(st => status(st)) : null;
// The link holds a code that works once, traded here for the key of this run.
async function enter() {
  const m = /^#c=([0-9a-f]{48})$/.exec(location.hash);
  if (m) { history.replaceState(null, '', location.pathname); try { Link.keep((await api('enter', null, { code: m[1] })).token); return; } catch (e) { if (e.status !== 401) throw e; } } // a used link: an older key may still do
  if (Link.token) await Link.find(); // after a restart this trades the old key for the new one
}
async function api(path, args, body) {
  if (DEMO) return sample.api(path, args || {}, body);
  let r; try { r = await (body ? Link.post(path, body) : fetch('api/' + path + (args ? '?' + new URLSearchParams(args) : ''), { headers: { 'X-Strata-Token': Link.token } })); } catch { check(); throw Object.assign(Error('Strata has closed.'), { gone: true }); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(Error(j.error || 'Strata did not answer.'), { status: r.status }); return j;
}
const oops = e => { if (!e.gone && e.status !== 409) toast(e.message); }; // when Strata is gone one message says so, once
const solo = !DEMO && !matchMedia('(display-mode: browser)').matches; // in its own window there is no Back button to serve
const S = { gen: 0, dir: 0, st: { phase: 'idle' }, here: null, sel: null, tab: store.get('tab', 'Here'), kinds: [], drives: [], q: '', big: 'files', kind: -1, ext: null, cmp: null, open: new Set(), at: {}, shown: '' };
const TABS = ['Reclaim', 'Here', 'Largest', 'Kinds', 'Untouched', 'Twins', 'Growth']; if (!TABS.includes(S.tab)) S.tab = 'Here';
const NAMES = { Reclaim: 'Make room', Untouched: 'Old' }, WHOLE = new Set(['Reclaim', 'Twins', 'Growth']); // these cover the drive, so moving on the map leaves them alone
let toastT; function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 2600); }
const scanning = () => S.st.phase === 'scanning';

const chart = new Chart($('map'), {
  hover(n, e) { const t = $('tip'); if (!n) { t.style.opacity = 0; return; } t.replaceChildren(el('b', '', n.name), el('span', '', fmt(n.size) + (n.files && !n.rest ? ', ' + plural(n.files, 'file') : '') + (n.rest ? '' : ', ' + ago(n.touched)))); const w = t.offsetWidth, h = t.offsetHeight; t.style.transform = `translate(${Math.min(innerWidth - w - 8, e.clientX + 16)}px,${e.clientY + 20 + h > innerHeight ? e.clientY - h - 12 : e.clientY + 20}px)`; t.style.opacity = 1; },
  pick(n) { if (n.rest) { S.sel = null; spec({ name: n.name, path: 'Too small to draw one by one. They are listed under Here once you open the folder.', size: n.size, kind: n.kind, age: n.age, rest: 1 }); mark(); } else pick(n.id); },
  go(n) { go(+n.id.slice(1)); }, up,
});
chart.view = store.get('view', 'map') === 'section' ? 'section' : 'map'; chart.colour = store.get('colour', 'kind') === 'age' ? 'age' : 'kind';

function parts() { const r = $('frame').getBoundingClientRect(); return { parts: Math.min(40000, Math.max(500, Math.round(r.width * r.height / 70))), budget: r.width < 500 ? 900 : 2400 }; }
let wanted = 0, going = 0;
async function go(d, { push = true, select = null, quiet = false } = {}) {
  if (quiet && going) return; // a live refresh never overrules a press
  const ticket = ++wanted, from = S.dir; if (!quiet) going++;
  try {
    const [m, it] = await Promise.all([api('map', { d, gen: S.gen, ...parts() }), api('item', { id: 'd' + d, gen: S.gen })]); if (ticket !== wanted) return;
    const back = S.here && S.here.up.some(u => u.id === 'd' + d) && from !== d, move = quiet || from === d ? '' : back ? 'out' : 'in';
    let hold = 'd' + from; if (back) { const i = S.here.up.findIndex(u => u.id === 'd' + d); hold = S.here.up[i + 1].id; }
    S.dir = d; S.here = it; if (!quiet) { S.sel = null; chart.sel = null; $('tip').style.opacity = 0; } if (push && from !== d && !solo) history.pushState({ d, gen: S.gen }, ''); if (!DEMO && S.st.phase === 'done') store.set('place', S.st.at + ' ' + d);
    $('blank').hidden = it.size > 0; if (!it.size) $('blank').textContent = it.locked ? 'Windows did not let Strata look inside this folder.' : it.files ? 'Only empty or cloud-only files here.' : scanning() ? 'Drilling the first hole.' : 'Nothing in this folder.';
    chart.show(m.node, move, hold); crumbs(); core(); scaleKey(); if (select) await pick(select); else if (!quiet || !S.sel) spec(it);
    if (!quiet && !S.q && WHOLE.has(S.tab) && S.shown === S.tab + S.gen + S.st.phase) mark(); else if (!quiet || S.tab === 'Here') await panel(quiet);
  } catch (e) { oops(e); } finally { if (!quiet) going--; }
}
function up() { const u = S.here && S.here.up; if (u && u.length > 1) go(+u[u.length - 2].id.slice(1)); }
async function pick(id) {
  S.sel = id; mark(); try { const it = await api('item', { id, gen: S.gen }); if (S.sel !== id) return; const n = chart.sheet && chart.sheet.nodes.find(x => x.id === id); chart.sel = n || null; chart.draw(); spec(it); } catch (e) { oops(e); }
}
function mark() { for (const r of $('panel').querySelectorAll('.row')) r.classList.toggle('on', !!S.sel && r.dataset.id === S.sel); }
function spec(it) {
  $('spec').style.visibility = '';
  Geo.swatch($('specSwatch'), chart.colour, chart.colour === 'age' ? it.age : it.kind); $('specName').textContent = it.name; $('specPath').textContent = $('specPath').title = it.path; $('specPath').hidden = it.path === it.name;
  const b = [fmt(it.size) + ' on disk']; if (it.logical !== undefined && Math.abs(it.logical - it.size) > Math.max(1e6, it.size * .02)) b.push(fmt(it.logical) + ' in length'); if (it.files !== undefined && !it.rest) b.push(plural(it.files, 'file')); else if (!it.rest) b.push(S.kinds[it.kind]); if (it.touched) b.push(ago(it.touched)); if (it.link) b.push('another name for a file counted elsewhere'); if (it.away) b.push('kept in the cloud'); if (it.locked) b.push('could not be read'); $('specMore').textContent = b.join(', ');
  const dir = it.id && it.id[0] === 'd'; $('open').hidden = !dir || it.id === 'd' + S.dir; $('reveal').hidden = $('copy').hidden = !it.id; S.spec = it;
}
function crumbs() { const c = $('crumbs'); c.replaceChildren(); S.here.up.forEach((u, i, a) => { if (i) c.append(el('i')); const b = el('button', '', u.name); b.type = 'button'; b.title = u.name; if (i === a.length - 1) b.setAttribute('aria-current', 'page'); b.onclick = () => +u.id.slice(1) === S.dir ? pick(u.id) : go(+u.id.slice(1)); c.append(b); }); c.scrollLeft = 1e5; }
function scaleKey() { const s = chart.sheet, i = $('scale').firstElementChild, t = $('scale').lastElementChild; if (chart.view !== 'map' || !s || !s.root.size) { $('scale').style.visibility = 'hidden'; return; } $('scale').style.visibility = ''; const per = s.root.size / (s.w * s.h); let best = null; for (let e = 0; e < 5; e++) for (const k of [1, 2, 5, 10, 20, 50, 100, 200, 500]) { const side = Math.sqrt(k * UNITS[e][0] / per); if (side >= 15 && side <= 36 && (!best || k === 1)) best = [side, k + ' ' + UNITS[e][1]]; } if (!best) { $('scale').style.visibility = 'hidden'; return; } i.style.width = i.style.height = best[0].toFixed(1) + 'px'; t.textContent = best[1]; }
function core() {
  const it = S.here; if (!it) return; const age = chart.colour === 'age', root = S.dir === 0 && S.st.disk && !isFolderRoot(), list = [];
  if (root) list.push({ size: S.st.disk.free, i: 'free', name: 'Free space' });
  if (age) it.ages.forEach((v, i) => v > 0 && list.push({ size: v, i, name: Geo.AGE_NAMES[i] })); else it.kinds.map((v, i) => ({ size: v, i, name: S.kinds[i] })).filter(k => k.size > 0).sort((a, b) => b.size - a.size).forEach(k => list.push(k));
  const gap = root ? S.st.disk.used - it.size : 0;
  if (root && gap > S.st.disk.used * .001) list.push({ size: gap, i: 'unknown', name: scanning() ? 'Not yet surveyed' : S.st.phase === 'partial' ? 'Not surveyed' : 'Unaccounted for' });
  const total = list.reduce((a, b) => a + b.size, 0) || 1; $('coreTitle').textContent = root ? 'Core of the whole drive' : 'Core of ' + it.name; $('coreTitle').title = it.name;
  const cv = $('coreCanvas'), at = Geo.core(cv, list, total, chart.colour, unitOf(total)), box = $('coreLabels'), tall = getComputedStyle($('coreTitle')).display !== 'none', H = cv.clientHeight; let rows = list.map((p, k) => ({ p, y: at[k] ? (at[k][0] + at[k][1]) / 2 : 0, c: at[k] ? (at[k][0] + at[k][1]) / 2 : 0 }));
  if (tall) { rows = rows.filter(r => r.p.size > total * .0004); const G = Math.min(33, (H - 10) / rows.length); let y = 0; for (const r of rows) { r.y = Math.max(y, r.y - 15); y = r.y + G; } y = H - 30; for (let k = rows.length - 1; k >= 0; k--) { rows[k].y = Math.max(0, Math.min(rows[k].y, y)); y = rows[k].y - G; } const g = cv.getContext('2d'); g.strokeStyle = Geo.INK; g.lineWidth = .7; g.globalAlpha = .7; for (const r of rows) { g.beginPath(); g.moveTo(105, r.c); g.lineTo(111, r.c); g.lineTo(117, r.y + 15); g.lineTo(122, r.y + 15); g.stroke(); } }
  const had = document.activeElement && document.activeElement.dataset.core; box.replaceChildren(); box.className = chart.only >= 0 ? 'picked' : '';
  for (const { p, y } of rows) { const b = el('button'); b.type = 'button'; b.dataset.core = p.i; const sw = el('i'); if (typeof p.i === 'number') Geo.swatch(sw, chart.colour, p.i); b.append(sw, el('span', '', p.name), el('b', '', fmt(p.size))); if (tall) b.style.top = y + 'px'; if (typeof p.i === 'number') { b.setAttribute('aria-pressed', chart.only === p.i); b.title = 'Show only this on the map'; b.onclick = () => { chart.only = chart.only === p.i ? -1 : p.i; chart.repaint(); core(); }; } else b.onclick = () => { S.tab = 'Here'; panel().then(() => $('books')?.scrollIntoView({ behavior: 'smooth' })); }; box.append(b); if (had === String(p.i)) b.focus(); }
}
const isFolderRoot = () => { const d = S.drives.find(x => x.root === S.st.root); return !!(d && d.folder); };

// ---- lists
function short(p) { const a = p.split('\\'); a.pop(); return a.length <= 4 ? a.join('\\') || p : '…\\' + a.slice(-3).join('\\'); }
function row(r, max, how = {}) {
  const b = el('button', 'row' + (r.id && r.id[0] === 'd' ? ' dir' : '')); b.type = 'button'; if (r.id) b.dataset.id = r.id; if (r.path) b.title = r.path;
  const t = el('span'); t.append(el('div', '', r.name)); t.append(el('em', '', how.sub ? how.sub(r) : r.locked ? 'could not be read' : r.link ? 'another name for a file counted elsewhere' : r.away ? fmt(r.logical) + ' kept in the cloud' : r.path && how.where ? short(r.path) : r.files !== undefined ? plural(r.files, 'file') : ago(r.touched)));
  const n = el('b', '', fmt(r.size)); if (how.date) n.append(el('small', '', ago(r.touched).replace('changed ', ''))); b.append(Geo.swatch(el('i'), chart.colour, chart.colour === 'age' ? r.age : r.kind), t, n);
  if (max > 0) { const u = el('u'); u.style.transform = `scaleX(${Math.max(.002, r.size / max).toFixed(4)})`; b.append(u); }
  b.onclick = () => visit(r.id); return b;
}
function visit(id) { if (innerWidth <= 760) $('frame').scrollIntoView({ behavior: chart.still.matches ? 'auto' : 'smooth', block: 'start' }); return id[0] === 'd' ? go(+id.slice(1)) : reachFile(id); }
function fold(key, d) { d.open = S.open.has(key); d.addEventListener('toggle', () => d.open ? S.open.add(key) : S.open.delete(key)); return d; }
async function reachFile(id) { try { const it = await api('item', { id, gen: S.gen }), d = +it.dir.slice(1); if (d === S.dir) pick(id); else go(d, { select: id }); } catch (e) { oops(e); } }
const head = (t, p) => { const f = document.createDocumentFragment(); f.append(el('h2', '', t)); if (p) f.append(el('p', '', p)); return f; };
const rows = (list, how) => { const f = document.createDocumentFragment(), m = list.length ? Math.max(...list.map(r => r.size)) : 0; for (const r of list) f.append(row(r, m, how)); return f; };
const PLACES = { storage: 'Open Storage settings', apps: 'Open Installed apps', bin: 'Open the Recycle Bin' };
const LISTS = {
  async Here(f) {
    const r = await api('here', { d: S.dir, gen: S.gen }); f.append(head('In ' + S.here.name, plural(r.total, 'item') + ', largest first.'), rows(r.rows)); if (r.more) f.append(el('p', '', count(r.more) + ' smaller items are not listed.')); if (S.dir === 0 && !scanning() && S.st.totals) books(f);
  },
  async Largest(f) {
    const sw = el('div', 'switch'); for (const [k, n] of [['files', 'Files'], ['folders', 'Folders']]) { const b = el('button', '', n); b.type = 'button'; b.setAttribute('aria-pressed', S.big === k); b.onclick = () => { S.big = k; S.kind = -1; S.ext = null; panel(); }; sw.append(b); } f.append(sw);
    if (S.big === 'folders') { const r = await api('folders', { under: S.dir, gen: S.gen }); f.append(el('p', '', 'Where the space really sits in ' + S.here.name + '. A folder that is mostly one subfolder is left out in favour of that subfolder.'), rows(r.rows, { where: 1 })); return; }
    const a = { under: S.dir, gen: S.gen }; if (S.kind >= 0) a.kind = S.kind; if (S.ext !== null) a.ext = S.ext; const r = await api('files', a), of = S.ext !== null ? (S.ext ? '.' + S.ext + ' files' : 'files without an ending') : S.kind >= 0 ? S.kinds[S.kind].toLowerCase() : 'files';
    f.append(el('p', '', `The largest ${of} in ${S.here.name}. ${count(r.count)} in all, ${fmt(r.bytes)}.`)); if (S.kind >= 0 || S.ext !== null) { const b = el('button', 'more', 'Show every kind'); b.type = 'button'; b.onclick = () => { S.kind = -1; S.ext = null; panel(); }; f.append(b); } f.append(rows(r.rows, { where: 1 }));
  },
  async Kinds(f) {
    const r = await api('kinds', { under: S.dir, gen: S.gen }), m = r.kinds.length ? r.kinds[0].size : 0, line = (o, name, n, act, max) => { const b = row({ name, size: o.size, kind: o.kind, age: 0, files: o.count }, max); Geo.swatch(b.firstChild, 'kind', o.kind); b.onclick = act; return b; };
    f.append(head('What ' + S.here.name + ' is made of', 'Judged by file name. Choose one to see its largest files.')); for (const k of r.kinds) f.append(line(k, S.kinds[k.kind], k.count, () => { S.tab = 'Largest'; S.big = 'files'; S.kind = k.kind; S.ext = null; panel(); }, m));
    f.append(head('By file ending')); for (const x of r.exts) f.append(line(x, x.ext ? '.' + x.ext : 'No ending', x.count, () => { S.tab = 'Largest'; S.big = 'files'; S.kind = -1; S.ext = x.ext; panel(); }, r.exts[0].size));
  },
  async Reclaim(f) {
    const r = await api('reclaim', { gen: S.gen }); S.steps = {}; f.append(head('Making room', 'Places known to collect space, in the order to try them. Open one to see where it is and the proper way to clear it. Strata removes nothing itself.')); if (!r.length) f.append(el('p', '', 'None of the usual places holds more than a megabyte.'));
    r.forEach((g, k) => { const h = S.steps[g.key] = el('div', 'step'); h.append(el('h2', '', (k + 1) + '. ' + g.title)); if (g.size !== null) h.append(el('b', 'big', fmt(g.size))); f.append(h, el('p', '', g.note)); for (const c of g.items) { const d = fold('r:' + c.key, el('details')), s = el('summary'), b = el('div'); s.append(el('span', '', c.name), el('span', 'big', fmt(c.size)), el('em', '', plural(c.places, c.key === 'onedrive' ? 'folder' : 'place') + (c.three ? ', the first three hold ' + Math.round(c.three * 100) + '%' : ''))); b.append(el('p', '', c.what), el('p', 'how', c.how)); if (PLACES[c.open]) { const o = el('button', 'more', PLACES[c.open]); o.type = 'button'; o.onclick = () => api('place', null, { name: c.open }).then(() => toast('Opened in Windows'), oops); b.append(o); } b.append(rows(c.rows, { where: 1 })); if (c.places > c.rows.length) b.append(el('p', '', 'The ' + c.rows.length + ' largest places are shown.')); d.append(s, b); f.append(d); } });
  },
  async Untouched(f) {
    const r = await api('old', { under: S.dir, gen: S.gen }); f.append(head('Not changed in two years', `${count(r.count)} files in ${S.here.name}, ${fmt(r.bytes)}. Windows and program folders are left out. This is when a file was last changed or put here. Windows does not reliably record when one was last opened.`));
    if (r.folders.length) f.append(head('Whole folders'), rows(r.folders, { where: 1, date: 1 })); if (r.files.length) f.append(head('Single files'), rows(r.files, { where: 1, date: 1 }));
  },
  async Twins(f) {
    const r = await api('twins', { gen: S.gen }); f.append(head('Possible twins, not verified', 'Same name and same length, over 1 MB, outside Windows and program folders. Strata never opens files, so it cannot tell whether the contents match. Compare them yourself before removing any.')); if (!r.count) f.append(el('p', '', 'No candidates found.')); else f.append(el('p', '', `${plural(r.count, 'group')}. If every one were a true copy, the extras would hold ${fmt(r.bytes)}.`));
    for (const g of r.groups) { const d = fold('t:' + g.rows[0].id, el('details')), s = el('summary'), b = el('div'); s.append(el('span', '', g.rows[0].name), el('span', 'big', fmt(g.spare)), el('em', '', g.n + ' places'), el('em', '', 'in the extras')); b.append(rows(g.rows, { sub: x => short(x.path) })); if (g.n > g.rows.length) b.append(el('p', '', 'The first ' + g.rows.length + ' are shown.')); d.append(s, b); f.append(d); }
  },
  async Growth(f) {
    const all = (S.st.snapshots || []).filter(s => !S.st.root || s.root === S.st.root); if (all.length < 2) { f.append(head('What grew', all.length ? 'One survey is on file, from ' + when(all[0].at) + '. After the next one, this list shows which folders grew and which shrank.' : 'Finished surveys are kept here so that two can be compared. There are none yet.')); return; }
    if (!S.cmp || !all.some(s => s.slot === S.cmp[0]) || !all.some(s => s.slot === S.cmp[1])) S.cmp = [all[1].slot, all[0].slot]; f.append(head('What changed')); const p = el('div', 'pick');
    ['From', 'To'].forEach((n, i) => { const l = el('label', '', n), s = el('select'); l.htmlFor = s.id = 'cmp' + i; for (const x of all) { const o = el('option', '', when(x.at) + ', ' + fmt(x.alloc)); o.value = x.slot; o.selected = x.slot === S.cmp[i]; s.append(o); } s.onchange = () => { S.cmp[i] = +s.value; panel(); }; p.append(l, s); }); f.append(p);
    if (S.cmp[0] === S.cmp[1]) { f.append(el('p', '', 'Choose two different surveys.')); return; }
    const r = await api('compare', { a: S.cmp[0], b: S.cmp[1] }), d = r.b.alloc - r.a.alloc; f.append(el('p', '', `From ${when(r.a.at)} to ${when(r.b.at)} the drive ${Math.abs(d) < 1e6 ? 'hardly changed' : (d > 0 ? 'gained ' : 'lost ') + fmt(Math.abs(d))}. Folders under ${fmt(r.floor)} are not tracked.`));
    for (const [t, l, c] of [['Grew', r.grew, 'up'], ['Shrank', r.shrank, 'down']]) { if (!l.length) continue; f.append(head(t)); const m = Math.abs(l[0].delta); for (const x of l) { const b = el('button', 'row bare'); b.type = 'button'; b.title = x.path; const s = el('span'); s.append(el('div', '', x.name), el('em', '', x.before === null ? `new, or was under ${fmt(r.floorA)}. Now ${fmt(x.after)}` : x.after === null ? `was ${fmt(x.before)}. Gone, or under ${fmt(r.floorB)}` : short(x.path))); const n = el('b', c, (x.delta > 0 ? '+' : '') + fmt(x.delta)); n.append(el('small', '', x.before === null ? 'or more' : x.after === null ? 'or more' : 'now ' + fmt(x.after))); const u = el('u'); u.style.transform = `scaleX(${Math.max(.002, Math.abs(x.delta) / m)})`; b.append(s, n, u); if (x.id) { b.dataset.id = x.id; b.onclick = () => visit(x.id); } else b.disabled = true; f.append(b); } }
    if (!r.grew.length && !r.shrank.length) f.append(el('p', '', Math.abs(d) >= r.floor ? 'No single folder or file changed by that much. The difference is many smaller changes together.' : 'No single folder or file changed by more than that.'));
  },
  async Search(f) { const r = await api('search', { q: S.q, under: S.dir, gen: S.gen }); f.append(head('Names with “' + S.q + '”', r.count ? `${plural(r.count, 'match')} in ${S.here.name}`.replace('matchs', 'matches') + `. The files among them take ${fmt(r.bytes)}.` : 'Nothing in ' + S.here.name + ' has that in its name.' + (S.dir ? ' Go up to the drive to search all of it.' : '')), rows(r.rows, { where: 1 })); },
};
function books(f) { // the honest reckoning
  const t = S.st.totals, k = S.st.disk, gap = k.used - t.alloc, h = head('Does it add up?'); h.firstChild.id = 'books'; f.append(h); const g = el('div', 'books'), line = (a, b, c) => { g.append(el('span', c, a), el('b', c, b)); };
  if (!isFolderRoot()) { line('In use, according to Windows', fmt(k.used)); line('Found by this survey', fmt(t.alloc)); line(gap >= 0 ? 'Unaccounted for' : 'Found beyond that', fmt(Math.abs(gap)), 'sum'); } else line('Found by this survey', fmt(t.alloc));
  if (t.away) line('Kept only in the cloud, not on this disk', fmt(t.awayBytes)); f.append(g);
  const mft = (t.files + t.dirs) * 1024; f.append(el('p', '', (S.st.phase === 'partial' ? 'The survey was stopped early, so much of the drive was never visited. ' : isFolderRoot() || gap < 0 ? '' : `The remainder is space that cannot be seen from an ordinary account: restore points, folders closed to you, and the file table itself, which at about 1 KB per item would be near ${fmt(mft)} here. `) + `${plural(t.errDirs, 'folder')} and ${plural(t.errFiles, 'file')} could not be read. ${plural(t.links, 'link')} to other places were not followed. ${plural(t.linkNames, 'extra name')} for files that have several were counted once.`));
  if (S.st.locked && S.st.locked.length) { const d = el('details'), s = el('summary'), b = el('div', 'paths'); s.append(el('span', '', 'Folders that stayed closed'), el('span', 'big', count(t.errDirs))); for (const [p] of S.st.locked) b.append(el('div', '', p)); if (t.errDirs > S.st.locked.length) b.append(el('div', '', 'and ' + count(t.errDirs - S.st.locked.length) + ' more')); d.append(s, b); f.append(d); }
}
let panelN = 0;
async function panel(quiet) {
  const n = ++panelN, p = $('panel'), name = S.q ? 'Search' : S.tab, held = p.contains(document.activeElement) ? document.activeElement.dataset.id || '-' : null; if (S.now) S.at[S.now] = p.scrollTop; if (!S.q) store.set('tab', S.tab);
  for (const b of $('tabs').children) { const on = !S.q && b.dataset.tab === S.tab; b.setAttribute('aria-selected', on); if (on) p.setAttribute('aria-labelledby', b.id); b.tabIndex = on || (S.q && b === $('tabs').firstChild) ? 0 : -1; }
  const f = document.createDocumentFragment(); if (!S.here) return;
  if (scanning() && ['Reclaim', 'Twins', 'Untouched', 'Growth'].includes(name)) f.append(head(NAMES[name] || name, 'This list is ready when the survey is finished.'));
  else try { const slow = setTimeout(() => { if (n === panelN) p.replaceChildren(el('p', '', 'Going through the survey.')); }, 180); await LISTS[name](f).finally(() => clearTimeout(slow)); } catch (e) { if (e.status === 409 && S.st.phase !== 'failed') return; f.append(el('p', '', e.status === 409 ? 'This survey was lost. Press Survey again.' : e.gone ? '' : e.message)); }
  if (n !== panelN) return; const same = S.now === name; p.replaceChildren(f); S.now = name; S.shown = name + S.gen + S.st.phase; p.scrollTop = quiet && same || WHOLE.has(name) ? S.at[name] || 0 : 0; mark();
  if (held && !p.contains(document.activeElement) && (document.activeElement === document.body || !document.activeElement)) (p.querySelector(`[data-id="${CSS.escape(held)}"]`) || p).focus({ preventScroll: true });
}
for (const t of TABS) { const b = el('button', '', NAMES[t] || t); b.type = 'button'; b.id = 'tab' + t; b.dataset.tab = t; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'panel'); b.onclick = () => { S.tab = t; S.chose = true; S.q = ''; $('q').value = ''; panel(); }; $('tabs').append(b); }
$('tabs').addEventListener('keydown', e => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!k) return; const b = $('tabs').children[(TABS.indexOf(S.tab) + k + 7) % 7]; b.click(); b.focus(); });

// ---- the survey itself
let lastDraw = 0;
function status(st) {
  const was = S.st.phase, snaps = S.st.snapshots; S.st = { ...st, snapshots: st.snapshots || snaps }; const isNew = st.gen !== S.gen && st.gen; if (isNew) { S.gen = st.gen; const [at, d] = store.get('place', '').split(' '); S.dir = !DEMO && st.phase === 'done' && +at === st.at ? +d || 0 : 0; S.here = null; S.sel = null; S.cmp = null; S.at = {}; S.open.clear(); chart.sel = null; chart.only = -1; history.replaceState({ d: S.dir, gen: S.gen }, ''); }
  const k = st.disk, busy = scanning(); document.body.classList.toggle('busy', busy); document.body.classList.toggle('idle', st.phase === 'idle'); $('welcome').hidden = st.phase !== 'idle'; if (st.phase === 'idle') return welcome(); if (busy || isNew) $('gain').hidden = true; $('survey').textContent = busy ? 'Stop' : st.phase === 'idle' ? 'Survey' : 'Survey again'; $('drive').disabled = busy; if (st.root) $('drive').value = st.root;
  if (k) { $('sheetName').textContent = st.root.replace(/\\$/, '') + (isFolderRoot() ? '' : `  ${fmt(k.size)}, ${fmt(k.free)} free, ${Math.round(k.used / k.size * 100)}% full`); $('progress').firstElementChild.style.transform = `scaleX(${busy ? Math.min(.99, st.bytes / k.used) : 1})`; const sec = Math.round(st.ms / 1000);
    $('sheetInfo').textContent = busy ? `Surveying, ${fmt(st.bytes)} found in ${count(st.files)} files so far` : st.phase === 'done' ? `${count(st.files)} files in ${count(st.dirs)} folders, ${DEMO ? 'a sample' : 'surveyed ' + when(st.at)}${innerWidth <= 760 ? '' : DEMO ? '' : ` in ${sec} s`}${st.saveError ? '. It could not be saved for later: ' + st.saveError + '.' : ''}` : st.phase === 'partial' ? `Stopped after ${sec} s. This is only part of the drive.` : st.phase === 'failed' ? 'The survey did not finish.' : ''; document.title = DEMO ? 'Strata, a sample drive' : busy ? 'Surveying, Strata' : 'Strata ' + st.root; }
  if (st.phase === 'failed') return lost(st);
  const now = Date.now(); if (busy && (isNew || (now - lastDraw > 1500 && !document.hidden && !chart.anim))) { lastDraw = now; go(S.dir, { quiet: !isNew, push: false }); } else if (!busy && (was === 'scanning' || isNew) && st.gen) { if (was === 'scanning' && !S.chose) S.tab = 'Reclaim'; gain(); go(S.dir, { quiet: !isNew, push: false }).then(() => { if (!S.sel && S.here) spec(S.here); panel(); }); }
}
function welcome() {
  const d = $('drive').value.replace(/\\$/, ''), s = (S.st.snapshots || []).find(x => x.root === $('drive').value); $('start').textContent = 'Survey ' + ($('drive').selectedOptions[0]?.dataset.name || d || 'this PC'); $('past').hidden = !s; if (s) $('past').textContent = `Last surveyed ${when(s.at)}: ${fmt(s.alloc)} in ${count(s.files)} files. A new survey shows what has grown since.`;
  Geo.cutaway($('cutaway'));
}
async function gain() { // the first thing to read: what could be got back
  let r; try { r = await api('reclaim', { gen: S.gen }); } catch { return; } const box = $('gain'), of = k => r.find(g => g.key === k), k = S.st.disk; box.replaceChildren();
  const tight = !isFolderRoot() && k.free < k.size * .1, any = ['safe', 'cost', 'yours'].filter(x => of(x));
  box.append(el('p', tight ? 'tight' : '', (isFolderRoot() ? '' : (tight ? 'Only ' : '') + fmt(k.free) + (tight ? ' left. ' : ' free. ')) + (any.length ? 'What could be cleared:' : 'None of the usual places holds much. The Largest list shows where the space went.')));
  for (const [key, text] of [['safe', 'normally safe'], ['cost', 'rebuilt or downloaded again'], ['yours', 'for you to decide']]) { const g = of(key); if (!g) continue; const b = el('button', key); b.type = 'button'; b.append(el('b', '', fmt(g.size)), el('span', '', text)); b.onclick = async () => { S.tab = 'Reclaim'; S.q = $('q').value = ''; await panel(); S.steps?.[key]?.scrollIntoView({ behavior: chart.still.matches ? 'auto' : 'smooth', block: 'start' }); }; box.append(b); }
  box.hidden = false; chart.resize(); core(); scaleKey();
}
function lost(st) { // the survey went with its worker: say so plainly and leave nothing on screen that cannot answer
  wanted++; if (!st.disk) $('sheetName').textContent = 'No survey'; $('sheetInfo').textContent = 'The survey did not finish.'; $('gain').hidden = true; S.here = S.spec = S.sel = null; chart.sheet = chart.sel = chart.hover = null; const c = $('map'); c.getContext('2d').setTransform(1, 0, 0, 1, 0, 0); c.getContext('2d').clearRect(0, 0, c.width, c.height); $('coreCanvas').width = 0; $('coreLabels').replaceChildren(); $('crumbs').replaceChildren(); $('spec').style.visibility = 'hidden';
  $('blank').hidden = false; $('blank').textContent = st.error; panelN++; $('panel').replaceChildren(el('p', '', 'The lists return with the next survey.'));
}
// One connection is held open for as long as this page is. Strata closes itself when the last one ends.
const wait = ms => new Promise(r => setTimeout(r, ms));
async function listen() {
  for (;;) {
    try {
      const r = await fetch('api/events?page=' + Link.page, { headers: { 'X-Strata-Token': Link.token } }); if (!r.ok) throw 0; const rd = r.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = '';
      for (;;) { const { value, done } = await rd.read(); if (done) break; buf += value; let i, last = null; while ((i = buf.indexOf('\n\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2); if (!l.startsWith('data: ')) continue; const m = JSON.parse(l.slice(6)); if (m.moved) window.close(); else last = m; } if (last && !DEMO) status(last); } // moved: a second launch opened a new window in this one's place
    } catch {}
    await wait(400); await check();
  }
}
let checking = null; // finds out whether Strata is really gone, and waits for it to come back
function check() { return checking ??= (async () => {
  for (let n = 0; ; n++) {
    const r = await Link.find(); if (r === 'renewed') { location.reload(); return new Promise(() => {}); }
    if (r === 'same') { $('gone').hidden = true; for (const e of document.body.children) e.inert = false; return; }
    if (n > 0) { $('gone').hidden = false; for (const e of document.body.children) if (e !== $('gone')) e.inert = true; for (const d of document.querySelectorAll('dialog[open]')) d.close(); document.title = 'Strata has closed'; }
    await wait(n ? 2500 : 600);
  }
})().finally(() => { checking = null; }); }
if (!STRATA.isStatic) {
  const seen = () => { if (Link.token) Link.post('seen', { page: Link.page, hidden: document.hidden }).catch(() => {}); }; document.addEventListener('visibilitychange', seen); setInterval(seen, 60000); // a page in the background may be unloaded to save memory; one on the screen is only ever closed
  addEventListener('pagehide', () => { if (Link.token) Link.post('bye', { page: Link.page }, { keepalive: true }).catch(() => {}); }); // closing on purpose, as opposed to being put to sleep
  addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  navigator.locks?.request('strata ' + Link.page, () => new Promise(() => {})); // asks the browser not to freeze this page in the background
  navigator.serviceWorker?.register('sw.js').catch(() => {});
}
async function begin(root) { try { if ((await api('scan', null, { root })).busy) toast('A survey is already under way.'); } catch (e) { oops(e); } }
$('survey').onclick = () => scanning() ? api('cancel', null, {}).catch(e => oops(e)) : begin($('drive').value);
$('drive').onchange = () => S.st.phase === 'idle' ? welcome() : begin($('drive').value);
$('start').onclick = () => begin($('drive').value);
$('forget').onclick = () => { const n = (S.st.snapshots || []).length; if (!n) return toast('There are no saved surveys.'); $('forgetWhat').textContent = `Strata keeps ${plural(n, 'survey')}${DEMO ? ' of this invented drive, for as long as this page is open' : ' in ' + S.dataDir}. They hold folder names and sizes.`; $('forgetAsk').returnValue = ''; $('forgetAsk').showModal(); };
$('forgetAsk').onclose = async () => { if ($('forgetAsk').returnValue !== 'yes') return; try { const { left } = await api('forget', null, {}); S.cmp = null; toast(left ? plural(left, 'survey') + ' could not be erased.' : 'Your saved surveys are gone.'); if (S.tab === 'Growth' && !S.q) panel(); if (S.st.phase === 'idle') welcome(); } catch (e) { oops(e); } };
addEventListener('mouseup', e => { if (e.button === 3 && solo) { e.preventDefault(); up(); } });
$('open').onclick = () => S.spec && go(+S.spec.id.slice(1));
$('reveal').onclick = async () => { try { await api('reveal', null, { id: S.spec.id, gen: S.gen }); toast('Opened in Explorer'); } catch (e) { oops(e); } };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(S.spec.path); toast('Path copied'); } catch { toast('The browser did not allow copying.'); } };
$('find').onclick = () => { const on = document.body.classList.toggle('finding'); $('find').setAttribute('aria-expanded', on); if (on) $('q').focus(); else if (S.q) { S.q = $('q').value = ''; panel(); } };
$('tabs').addEventListener('scroll', () => $('tabs').classList.toggle('end', $('tabs').scrollLeft + $('tabs').clientWidth > $('tabs').scrollWidth - 8), { passive: true });
$('help').onclick = () => $('about').showModal();
let qT; $('q').oninput = () => { clearTimeout(qT); qT = setTimeout(() => { const v = $('q').value.trim(); S.q = v.length > 1 ? v : ''; panel(); }, 220); }; $('searchForm').onsubmit = e => { e.preventDefault(); $('panel').querySelector('.row')?.focus(); };
const buttons = () => { for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', b.dataset.view === chart.view); for (const b of document.querySelectorAll('[data-colour]')) b.setAttribute('aria-pressed', b.dataset.colour === chart.colour); };
function setView(v) { if (v === chart.view) return; chart.view = v; store.set('view', v); buttons(); chart.repaint(); scaleKey(); }
function setColour(c) { if (c === chart.colour) return; chart.colour = c; chart.only = -1; store.set('colour', c); buttons(); chart.repaint(); core(); if (S.spec) spec(S.spec); panel(true); }
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => setView(b.dataset.view); for (const b of document.querySelectorAll('[data-colour]')) b.onclick = () => setColour(b.dataset.colour); buttons();
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || S.st.phase === 'idle') return; if (e.target.matches('input,select')) { if (e.key === 'Escape') { $('q').value = ''; S.q = ''; panel(); $('map').focus(); } return; }
  const k = e.key; if (k === '/') { e.preventDefault(); $('q').focus(); } else if (k === 'Backspace') { e.preventDefault(); up(); } else if (k === 'Escape') { if (S.sel) { S.sel = null; chart.sel = null; chart.draw(); mark(); spec(S.here); } else up(); } else if (k === 'm' || k === 'M') setView(chart.view === 'map' ? 'section' : 'map'); else if (k === 'c' || k === 'C') setColour(chart.colour === 'kind' ? 'age' : 'kind'); else if (k === '?') $('about').showModal(); else if (k >= '1' && k <= '7') $('tabs').children[k - 1].click();
});
addEventListener('popstate', e => { if (e.state && e.state.gen === S.gen) go(e.state.d, { push: false }); });
let rT; addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { Geo.terrain($('terrain')); if (S.st.phase === 'idle') return Geo.cutaway($('cutaway')); chart.resize(); core(); scaleKey(); }, 120); });
Geo.terrain($('terrain'));
if (/^https:\/\//.test(STRATA.supportUrl)) { $('support').href = STRATA.supportUrl; $('support').hidden = false; }
if (DEMO) {
  $('ribbon').hidden = false; $('helpSample').hidden = true; $('leave').hidden = STRATA.isStatic; $('ribbonMore').textContent = STRATA.isStatic ? 'The real one surveys your own PC, and nothing ever leaves it.' : 'Nothing on this PC is being looked at.';
  if (STRATA.isStatic && STRATA.downloadUrl) { $('download').href = STRATA.downloadUrl; $('download').hidden = false; }
}
function drives(list) { S.drives = list; for (const d of list) { const name = d.root.replace(/\\$/, ''), last = name.split('\\').pop(), o = el('option', '', d.folder ? 'Folder ' + last : name + ' ' + fmt(d.size)); o.value = o.title = d.root; if (d.folder) o.dataset.name = last; $('drive').append(o); } const home = list.find(d => d.folder) || list.find(d => d.root === 'C:\\') || list[0]; if (home) $('drive').value = home.root; return home; }
(async () => {
  if (DEMO) { if (Link.token && !STRATA.isStatic) listen(); const st = await api('state'); S.kinds = st.kinds; begin(drives(st.drives).root); return; }
  const stuck = (a, b, c) => { $('welcome').hidden = true; $('sheetName').textContent = a; $('sheetInfo').textContent = b; $('blank').hidden = false; $('blank').textContent = c; document.body.classList.remove('idle'); $('survey').disabled = $('forget').disabled = true; };
  const how = store.get('exe', '1') === '1' ? 'Open Strata.exe again' : 'Double-click Start Strata.cmd again';
  try {
    await enter(); if (!Link.token) return stuck('This page has no key', how + '.', 'Each link to Strata works once, so that nobody else can use it. ' + how + ' and it brings up a working window.');
    const st = await api('state'); S.kinds = st.kinds; S.dataDir = st.dataDir; store.set('exe', st.exe ? '1' : '0'); $('goneHow').textContent = st.exe ? 'Open Strata.exe again.' : 'Double-click Start Strata.cmd again.'; drives(st.drives); status(st); listen();
  } catch (e) { if (e.gone) return; stuck(e.status === 401 ? 'This page is from an earlier time' : 'Strata could not start its page', how + '.', e.status === 401 ? how + ' and it brings up a working window.' : e.message); }
})();
