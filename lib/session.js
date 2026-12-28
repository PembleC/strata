'use strict';
// Lets a page that is still open find its way back after Strata was closed and started again,
// and lets a second launch prove it belongs to the same Windows user. Only fingerprints of
// the keys are written down, never the keys; they are forgotten after a week.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const WEEK = 7 * 86400000, KEEP = 6, HEX = /^[0-9a-f]{64}$/;
const print = key => crypto.createHash('sha256').update(key).digest('hex');
const mac = (secret, text) => crypto.createHmac('sha256', Buffer.from(secret, 'hex')).update(text).digest('hex');
const file = dir => path.join(dir, 'session.json');
function read(dir) {
  try {
    const s = JSON.parse(fs.readFileSync(file(dir), 'utf8')), now = Date.now();
    return { door: HEX.test(s.door) ? s.door : null, keys: (Array.isArray(s.keys) ? s.keys : []).filter(k => k && HEX.test(k.print) && k.at <= now && now - k.at < WEEK).slice(0, KEEP) };
  } catch { return { door: null, keys: [] }; }
}
function write(dir, door, keys) {
  try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file(dir), JSON.stringify({ door, keys: keys.slice(0, KEEP) })); return true; } catch { return false; }
}
module.exports = { read, write, print, mac };
