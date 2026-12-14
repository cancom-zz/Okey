// Two phones at one live table with real animations: the host creates a table through the UI, shares the link,
// the guest opens it, the host adds two bots and starts; both play through the UI until the round ends.
// Screenshots of both phones every few seconds; logs page errors, stalls and whether both phones agree.
//   LIVE=https://okey.comertog.workers.dev node test/twophones.pw.mjs OUT_DIR [classic|101]
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';

const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = (process.env.LIVE || 'https://okey.comertog.workers.dev').replace(/\/$/, '');
const [, , OUT = 'test/shots/twophones', variant = 'classic'] = process.argv;
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const t0 = Date.now();
const log = (m) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's ' + m);

async function phone(n, w, h, name, avatar) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') p.errs.push(m.text()); });
  await p.addInitScript(([nm, av, i]) => {
    if (!localStorage.getItem('okey.v1')) localStorage.setItem('okey.v1', JSON.stringify({ name: nm, avatar: av, id: `two-${i}-${Date.now()}`, secret: `two-secret-${i}-${Math.random().toString(36).slice(2, 12)}`, tip: { play: 0, at: 0, next: 0, went: 0, done: true } }));
  }, [name, avatar, n]);
  return p;
}

const A = await phone(1, 390, 844, 'Can', '🦊');
const B = await phone(2, 375, 667, 'Anne', '🌻');
await A.goto(BASE + '/#/'); await A.waitForTimeout(1200);
await A.tap('#hCreate');
await A.waitForFunction(() => /#\/m\/[A-Z2-9]{6}/.test(location.hash), null, { timeout: 15000 });
const link = await A.evaluate(() => location.href);
const code = link.split('/').pop();
log('table ' + code + ' created through the UI');
await A.screenshot({ path: `${OUT}/a-lobby.png` });
await B.goto(link); await B.waitForTimeout(2500);
await B.screenshot({ path: `${OUT}/b-lobby.png` });
for (let k = 0; k < 2; k++) {
  await A.tap('.spot.empty.act[data-a="bot"]'); await A.waitForTimeout(500);
  await A.tap('#bAdd'); await A.waitForTimeout(700);
}
if (variant === '101') { await A.tap('#lVar button[data-v="101"]'); await A.waitForTimeout(600); }
await A.screenshot({ path: `${OUT}/a-ready.png` });
await A.tap('#lStart');
log('started ' + variant);

const state = (p) => p.evaluate(() => {
  const f = document.querySelector('.felt'), v = window.__okey && window.__okey.view();
  const vis = (s) => { const e = document.querySelector(s); return !!e && !e.closest('[hidden]') && e.getBoundingClientRect().width > 0; };
  const btn = (a) => { const x = document.querySelector(`#o101:not([hidden]) button[data-a="${a}"]`); return x ? !x.disabled : null; };
  return { v: v && v.v, phase: v && v.phase, turn: v && v.round && v.round.turn, you: v && v.you, top: v && v.seats.map((s) => s.discard.top).join(','),
    draw: !!f && f.classList.contains('can-draw'), discard: !!f && f.classList.contains('can-discard'),
    result: vis('#result .rv-acts'), confirm: !!document.querySelector('#cYes'), guide: vis('#guide'),
    best: btn('best'), opened: v && v.round && v.round.opened ? v.round.opened[v.you] : null };
});

async function act(p, s) {
  if (s.guide) { const g = await p.$('#guide .gskip, #guide button'); if (g) await g.tap(); return; }
  if (s.confirm) { await p.tap('#cYes'); return; }
  if (s.draw) { await p.tap('#pile'); return; }
  if (s.discard) {
    if (s.opened === false && s.best) {
      await p.tap('#o101 button[data-a="best"]'); await p.waitForTimeout(400);
      const o = await p.$('#o101 button[data-a="open"]:not([disabled])'); if (o) { await o.tap(); return; }
    }
    const tiles = await p.$$('.rack .rt:not(.gone)');
    const t = tiles[tiles.length - 1];
    if (t) { await t.tap({ force: true }); await p.waitForTimeout(120); await t.tap({ force: true }); }
  }
}

let shot = 0, lastV = -1, lastChange = Date.now(), stalls = 0, disagree = 0, checks = 0;
while (Date.now() - t0 < 6 * 60e3) {
  const [sa, sb] = await Promise.all([state(A), state(B)]);
  if (sa.v !== lastV) { lastV = sa.v; lastChange = Date.now(); }
  if (sa.v === sb.v && sa.v != null) { checks++; if (sa.turn !== sb.turn || sa.top !== sb.top) { disagree++; log('DISAGREE ' + JSON.stringify([sa, sb])); } }
  if (Date.now() - lastChange > 30000) { stalls++; log('STALL ' + JSON.stringify([sa, sb])); await A.screenshot({ path: `${OUT}/stall-a${stalls}.png` }); await B.screenshot({ path: `${OUT}/stall-b${stalls}.png` }); lastChange = Date.now(); if (stalls > 2) break; }
  if (shot++ % 8 === 0) { await A.screenshot({ path: `${OUT}/a${String(shot).padStart(4, '0')}.png` }); await B.screenshot({ path: `${OUT}/b${String(shot).padStart(4, '0')}.png` }); }
  if (sa.result && sb.result) { log('round ended on both phones'); await A.waitForTimeout(2500); await A.screenshot({ path: `${OUT}/a-result.png` }); await B.screenshot({ path: `${OUT}/b-result.png` }); break; }
  try { await Promise.all([act(A, sa), act(B, sb)]); } catch (e) { log('act error ' + e.message.split('\n')[0]); }
  await A.waitForTimeout(500);
}
log(`checks=${checks} disagree=${disagree} stalls=${stalls}`);
for (const [p, n] of [[A, 'A'], [B, 'B']]) log(`phone ${n} errors: ${p.errs.length ? [...new Set(p.errs)].slice(0, 5).join(' | ') : 'none'}`);
await browser.close();
process.exit(0);
