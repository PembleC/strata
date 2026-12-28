'use strict';
try { if (localStorage.getItem('strata.exe') === '0') document.getElementById('goneHow').textContent = 'Double-click Start Strata.cmd again.'; } catch {}
(async () => { for (;;) { await new Promise(r => setTimeout(r, 2500)); try { const r = await fetch('api/hello?n=' + '0'.repeat(32)); if (r.ok && (await r.json()).strata) return location.reload(); } catch {} } })();
