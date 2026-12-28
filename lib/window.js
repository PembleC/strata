'use strict';
// Opening things on the screen. Every program is started directly by its full path, never
// through a command shell, and none is given text from a web request except a path that the
// survey itself found.
const { spawn, execFile } = require('child_process'), fs = require('fs'), path = require('path');
const windows = () => process.env.SystemRoot || 'C:\\Windows';
const go = (exe, args, more = {}) => new Promise(ok => { try { const p = spawn(exe, args, { stdio: 'ignore', detached: true, ...more }); p.on('error', () => ok(false)); p.on('spawn', () => ok(true)); p.unref(); } catch { ok(false); } });
function browsers() {
  const at = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean), out = [];
  for (const rest of ['Google\\Chrome\\Application\\chrome.exe', 'Microsoft\\Edge\\Application\\msedge.exe']) for (const a of at) { const p = path.join(a, rest); if (fs.existsSync(p)) out.push(p); }
  return out;
}
const openTab = link => go(path.join(windows(), 'System32\\rundll32.exe'), ['url.dll,FileProtocolHandler', link]);
async function openApp(link) { // a window of its own; otherwise a tab in whatever browser is the default
  for (const b of browsers()) if (await go(b, ['--app=' + link, '--window-size=1400,920'])) return true;
  return openTab(link);
}
function showInExplorer(p, isDir) {
  if (/["\r\n\0]/.test(p)) return; // cannot occur in a Windows name
  // Explorer parses its own command line and wants the quotes after the comma. No shell is involved.
  const root = isDir && /^[A-Za-z]:\\$/.test(p);
  go(path.join(windows(), 'explorer.exe'), [root ? p : `/select,"${p}"`], { windowsVerbatimArguments: true });
}
// The only places the page may ask Windows to open: a name from this list, nothing else.
const PLACES = { storage: 'ms-settings:storagesense', apps: 'ms-settings:appsfeatures', bin: '::{645FF040-5081-101B-9F08-00AA002F954E}' };
const openPlace = name => Object.hasOwn(PLACES, name) && go(path.join(windows(), 'explorer.exe'), [PLACES[name]]);
// For when there is no window yet to say it in. A constant script; the words travel in the environment.
function say(text) {
  return new Promise(ok => execFile(path.join(windows(), 'System32\\WindowsPowerShell\\v1.0\\powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', "Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.MessageBox]::Show($env:STRATA_SAY,'Strata')"], { env: { ...process.env, STRATA_SAY: text }, windowsHide: true }, () => ok()));
}
module.exports = { openTab, openApp, showInExplorer, openPlace, PLACES, say, browsers };
