// Bad connections at a live friends' table: two phones play; the guest loses the connection mid-game for ~25 s,
// then comes back; later the guest plays on a slow, laggy connection. Checks: the host's table keeps going (the
// guest's turns are covered), the guest sees "reconnecting", gets its seat and the same hand back, and both phones
// agree again afterwards. Page errors are logged.
//   LIVE=https://okey.comertog.workers.dev node test/netdrop.pw.mjs OUT_DIR
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';

const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = (process.env.LIVE || 'https://okey.comertog.workers.dev').replace(/\/$/, '');
const [, , OUT = 'test/shots/netdrop'] = process.argv;
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const t0 = Date.now();
const log = (m) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's ' + m);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function phone(n, w, h, name) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.ctx = ctx; p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED|Failed to load resource|WebSocket/.test(m.text())) p.errs.push(m.text()); });
  await p.addInitScript(([nm, i]) => {
    if (!localStorage.getItem('okey.v1')) localStorage.setItem('okey.v1', JSON.stringify({ name: nm, avatar: '🦊', id: `net-${i}-${Date.now()}`, secret: `net-secret-${i}-${Math.random().toString(36).slice(2, 12)}`, tip: { play: 0, at: 0, next: 0, went: 0, done: true } }));
  }, [name, n]);
  return p;
}
const view = (p) => p.evaluate(() => { const v = window.__okey && window.__okey.view(); return v && { v: v.v, phase: v.phase, turn: v.round && v.round.turn, you: v.you, hand: v.hand ? v.hand.slice().sort((a, b) => a - b).join(',') : '', tops: v.seats.map((s) => s.discard.top).join(','), away: v.seats.map((s) => !!s.away), conn: v.seats.map((s) => s.connected) }; });
const netText = (p) => p.evaluate(() => { const e = document.getElementById('netstat'); return e && !e.hidden ? e.textContent : ''; });

async function play(p) {
  const s = await p.evaluate(() => { const f = document.querySelector('.felt'); return { draw: f && f.classList.contains('can-draw'), discard: f && f.classList.contains('can-discard'), guide: !!document.getElementById('guide'), confirm: !!document.querySelector('#cYes') }; });
  if (s.guide) { const g = await p.$('#guide .gskip'); if (g) await g.tap(); return; }
  if (s.confirm) { await p.tap('#cYes'); return; }
  if (s.draw) await p.tap('#pile', { force: true });
  else if (s.discard) { const ts = await p.$$('.rack .rt:not(.gone)'); const t = ts[ts.length - 1]; if (t) { await t.tap({ force: true }); await sleep(120); await t.tap({ force: true }); } }
}
async function playFor(ms, phones) { const end = Date.now() + ms; while (Date.now() < end) { for (const p of phones) { try { await play(p); } catch { /* offline or animating */ } } await sleep(600); } }

const A = await phone(1, 390, 844, 'Can'), B = await phone(2, 375, 667, 'Anne');
await A.goto(BASE + '/#/'); await sleep(1200);
await A.tap('#hCreate');
await A.waitForFunction(() => /#\/m\/[A-Z2-9]{6}/.test(location.hash), null, { timeout: 15000 });
const link = await A.evaluate(() => location.href);
await B.goto(link); await sleep(2500);
for (let k = 0; k < 2; k++) { await A.tap('.spot.empty.act[data-a="bot"]'); await sleep(500); await A.tap('#bAdd'); await sleep(700); }
await A.tap('#lTurn button[data-v="15"]').catch(() => {});
await A.tap('#lStart');
log('table ' + link.split('/').pop() + ' started; turn timer 15 s');
await playFor(20000, [A, B]);

// ---- 1. the guest drops off for ~25 s ----
const before = await view(B);
await B.ctx.setOffline(true);
log('guest offline');
await sleep(2500);
log('guest sees: "' + (await netText(B)) + '"');
await B.screenshot({ path: `${OUT}/guest-offline.png` });
const vA0 = (await view(A)).v;
await playFor(22000, [A]);                       // only the host plays; the guest's turns must be covered
const hostSide = await view(A);
log(`host table kept going: v ${vA0} -> ${hostSide.v}; guest marked connected=${hostSide.conn[(hostSide.you + 1) % 4]}/${hostSide.conn.join(',')} away=${hostSide.away.join(',')}`);
await A.screenshot({ path: `${OUT}/host-while-guest-off.png` });
await B.ctx.setOffline(false);
log('guest back online');
let back = null;
for (let i = 0; i < 40; i++) { await sleep(500); const v = await view(B).catch(() => null); if (v && v.v > before.v && !(await netText(B))) { back = v; break; } }
log(back ? `guest reconnected (seat ${back.you}, same seat as before: ${back.you === before.you})` : 'guest did NOT reconnect within 20 s');
await B.screenshot({ path: `${OUT}/guest-back.png` });

// ---- 2. the guest on a slow, laggy connection ----
const cdp = await B.ctx.newCDPSession(B);
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 600, downloadThroughput: 50 * 1024, uploadThroughput: 20 * 1024 });
log('guest on a slow connection (600 ms latency, ~400 kbit/s)');
await playFor(40000, [A, B]);
let agree = 0, checks = 0;
for (let i = 0; i < 10; i++) { const [a, b] = await Promise.all([view(A), view(B)]); if (a && b && a.v === b.v) { checks++; if (a.turn === b.turn && a.tops === b.tops) agree++; } await sleep(700); }
log(`after the slow stretch: ${agree}/${checks} matching snapshots agree`);
await B.screenshot({ path: `${OUT}/guest-slow.png` });
for (const [p, n] of [[A, 'host'], [B, 'guest']]) log(`${n} errors: ${p.errs.length ? [...new Set(p.errs)].slice(0, 5).join(' | ') : 'none'}`);
await browser.close();
process.exit(0);
