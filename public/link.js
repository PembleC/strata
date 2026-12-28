'use strict';
// How the page finds, trusts and keeps hold of the program on this PC.
const Link = (() => {
  const S = { get(k) { try { return sessionStorage.getItem('strata.' + k) || ''; } catch { return ''; } }, set(k, v) { try { sessionStorage.setItem('strata.' + k, v); } catch {} } };
  const hex = a => Array.from(new Uint8Array(a), b => b.toString(16).padStart(2, '0')).join(''), random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
  let token = S.get('t'), page = S.get('page'); if (!page) S.set('page', page = random(8));
  const keep = t => { token = t; S.set('t', t); };
  const post = (path, body, more) => fetch('api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Strata-Token': token }, body: JSON.stringify(body), ...more });
  // 'same': this run. 'renewed': Strata was restarted and has let us back in. 'stranger': not the Strata we know. 'gone': nobody there.
  async function find() {
    try {
      const n = random(16), r = await fetch('api/hello?n=' + n); if (!r.ok) return 'stranger'; const { proofs } = await r.json(); if (!token || !Array.isArray(proofs)) return 'stranger';
      const text = s => new TextEncoder().encode(s), key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', text(token)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const i = proofs.indexOf(hex(await crypto.subtle.sign('HMAC', key, text(n)))); if (i < 0) return 'stranger'; if (!i) return 'same';
      const b = await fetch('api/resume', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: token }) }); if (!b.ok) return 'stranger'; keep((await b.json()).token); return 'renewed';
    } catch { return 'gone'; }
  }
  return { find, post, keep, page, get token() { return token; } };
})();
