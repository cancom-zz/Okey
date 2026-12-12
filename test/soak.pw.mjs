// Real-time soak: plays a full solo match through the UI with real animations, like a person would (taps and
// drags, sometimes takes the left discard, sometimes sorts), logging page errors, warnings and stalls, and
// taking a screenshot every few seconds plus one per round result.
//   node test/soak.pw.mjs classic|101 [width] [height] OUT_DIR
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [, , variant = 'classic', W = '390', H = '844', OUT = 'test/shots/soak'] = process.argv;
await mkdir(OUT, { recursive: true });
const PORT = 8100 + Math.floor(Math.random() * 800);
await serve(PORT);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
await p.addInitScript(() => {
  if (!localStorage.getItem('okey.v1')) {
    localStorage.setItem('okey.v1', JSON.stringify({ name: 'Anne', avatar: '🌻', id: 'soak-0000000001', secret: 'soak-secret-0001',
      tip: { play: 0, at: 0, next: 0, went: 0, done: true } }));
  }
});
await p.goto(`http://localhost:${PORT}/?rounds=${variant === '101' ? 2 : 3}&variant=${variant}#/`);
await p.waitForTimeout(800);
if (await p.$('#mx')) await p.click('#mx');
await p.click('#hSolo');

const t0 = Date.now();
const log = (m) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's ' + m);
let shot = 0, lastV = -1, lastChange = Date.now(), rounds = 0, stalls = 0, acts = 0;

const state = () => p.evaluate(() => {
  const f = document.querySelector('.felt');
  const v = window.__okey && window.__okey.view();
  const vis = (sel) => { const e = document.querySelector(sel); return !!e && !e.closest('[hidden]') && e.getBoundingClientRect().width > 0; };
  const btn = (a) => { const x = document.querySelector(`#o101:not([hidden]) button[data-a="${a}"]`); return x ? !x.disabled : null; };
  return {
    v: v ? v.v : -1, phase: v && v.phase,
    draw: !!f && f.classList.contains('can-draw'), discard: !!f && f.classList.contains('can-discard'),
    result: vis('#result .rv-acts'), confirm: !!document.querySelector('#cYes'), tip: !!document.querySelector('#tiplater'),
    guide: vis('#guide'), best: btn('best'), open: btn('open'), lay: btn('lay'),
    opened: v && v.round && v.round.opened ? v.round.opened[v.you] : null,
  };
});

async function drag(from, to) {
  const a = await from.boundingBox(), d = await to.boundingBox();
  if (!a || !d) return false;
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await p.mouse.down();
  await p.mouse.move(d.x + d.width / 2, d.y + d.height / 2, { steps: 12 });
  await p.mouse.up();
  return true;
}

while (Date.now() - t0 < 9 * 60e3) {
  const s = await state();
  if (s.v !== lastV) { lastV = s.v; lastChange = Date.now(); }
  if (Date.now() - lastChange > 25000 && !s.result) {
    stalls++; log('STALL ' + JSON.stringify(s));
    await p.screenshot({ path: `${OUT}/stall${stalls}.png` }); lastChange = Date.now();
    if (stalls > 3) break;
  }
  if (shot++ % 6 === 0) await p.screenshot({ path: `${OUT}/s${String(shot).padStart(4, '0')}.png` });
  if (s.phase === 'matchEnd' && !s.result) { log('match end'); await p.waitForTimeout(3500); await p.screenshot({ path: `${OUT}/matchend.png` }); break; }
  try {
    if (s.tip) { await p.click('#tiplater'); continue; }
    if (s.guide) { const g = await p.$('#guide button'); if (g) { await g.click(); continue; } }
    if (s.confirm) { await p.click('#cYes'); continue; }
    if (s.result) {
      rounds++; log('round ' + rounds + ' result');
      await p.waitForTimeout(2500);
      await p.screenshot({ path: `${OUT}/result${rounds}.png` });
      const btns = await p.$$('#result .rv-acts button');
      if (btns.length) await btns[btns.length - 1].click();
      await p.waitForTimeout(1500);
      continue;
    }
    if (s.draw) {
      acts++;
      const src = Math.random() < 0.25 && variant === 'classic' ? await p.$('.ds.d3') : await p.$('#pile');
      if (src && Math.random() < 0.5) await drag(src, await p.$('.rack'));
      else if (src) await src.click({ force: true });
    } else if (s.discard) {
      acts++;
      if (variant === '101' && s.opened === false && s.best) {
        await p.click('#o101 button[data-a="best"]'); await p.waitForTimeout(400);
        const o = await p.$('#o101 button[data-a="open"]:not([disabled])');
        if (o) { await o.click(); await p.waitForTimeout(900); continue; }
      }
      if (variant === '101' && s.opened && s.lay) { await p.click('#o101 button[data-a="lay"]'); await p.waitForTimeout(700); continue; }
      if (Math.random() < 0.15) { await p.click(Math.random() < 0.5 ? '#bRuns' : '#bPairs'); await p.waitForTimeout(500); }
      const tiles = await p.$$('.rack .rt:not(.gone)');
      const t = tiles[tiles.length - 1];
      const mine = await p.$('.ds.d0');
      if (t && mine && Math.random() < 0.5) await drag(t, mine);
      else if (t) await t.dblclick({ force: true });
    }
  } catch (e) { log('act error ' + e.message.split('\n')[0]); }
  await p.waitForTimeout(450);
}
log(`done rounds=${rounds} acts=${acts} stalls=${stalls}`);
const uniq = [...new Set(errs)];
console.log('ERRORS ' + uniq.length);
uniq.slice(0, 25).forEach((e) => console.log('  ' + e));
await browser.close();
process.exit(0);
