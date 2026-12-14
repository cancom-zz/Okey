// Settings changed in the middle of a game (cloth colour, language, sound, animation speed, reversed okey,
// okey guard), then the Stats sheet (both tabs) after real rounds. Screenshots and page errors.
//   node test/midgame.pw.mjs OUT_DIR [width height]
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [, , OUT = 'test/shots/midgame', W = '390', H = '844'] = process.argv;
await mkdir(OUT, { recursive: true });
const PORT = 8300 + Math.floor(Math.random() * 500);
await serve(PORT);
const browser = await chromium.launch();
const p = await (await browser.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1 })).newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.addInitScript(() => { if (!localStorage.getItem('okey.v1')) localStorage.setItem('okey.v1', JSON.stringify({ name: 'Anne', avatar: '🌻', id: 'mid-000000001', secret: 'mid-secret-0001', tip: { play: 0, at: 0, next: 0, went: 0, done: true } })); });
const log = (m) => console.log(m);
let n = 0;
const snap = async (name) => { await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-${name}.png` }); };
const tap = async (sel) => { const e = await p.$(sel); if (!e) { log('missing ' + sel); return false; } await e.click({ force: true }); await p.waitForTimeout(250); return true; };
const seg = async (label) => p.evaluate((label) => {
  // click the button whose text matches `label` inside the open settings sheet
  const b = [...document.querySelectorAll('#modal button')].find((x) => x.textContent.trim() === label || x.getAttribute('aria-label') === label);
  if (b) { b.click(); return true; } return false;
}, label);

// play a couple of rounds quickly (no animations) so the stats have something in them
await p.goto(`http://localhost:${PORT}/?anim=0&rounds=2#/`); await p.waitForTimeout(500);
if (await p.$('#mx')) await tap('#mx');
await tap('#hSolo'); await p.waitForTimeout(1500);
const t0 = Date.now(); let rounds = 0;
while (Date.now() - t0 < 150000 && rounds < 2) {
  const s = await p.evaluate(() => { const f = document.querySelector('.felt'), r = document.querySelector('#result:not([hidden]) .rv-acts'), g = document.getElementById('guide');
    return { draw: f && f.classList.contains('can-draw'), discard: f && f.classList.contains('can-discard'), result: !!r, guide: !!g, confirm: !!document.querySelector('#cYes'), pod: !!document.querySelector('#modal .podsheet') }; });
  if (s.pod) { rounds = 2; break; }
  if (s.guide) await tap('#guide .gskip');
  else if (s.confirm) await tap('#cYes');
  else if (s.result) { rounds++; const bs = await p.$$('#result .rv-acts button'); if (rounds < 2 && bs.length) await bs[bs.length - 1].click({ force: true }); }
  else if (s.draw) await tap('#pile');
  else if (s.discard) { const ts = await p.$$('.rack .rt:not(.gone)'); if (ts.length) await ts[ts.length - 1].dblclick({ force: true }); }
  await p.waitForTimeout(300);
}
log('rounds played: ' + rounds);
if (await p.$('#modal .podsheet')) await tap('#mx');

// stats after real rounds
await tap('#tStats'); await snap('stats-classic');
await seg('101'); await snap('stats-101');
await tap('#mx');

// a fresh game with animations on, then change settings mid-game
await p.goto(`http://localhost:${PORT}/#/`); await p.waitForTimeout(600);
await tap('#hSolo'); await p.waitForTimeout(7000);
if (await p.$('#guide')) await tap('#guide .gskip');
await snap('game');
await tap('#tSet'); await snap('settings');
for (const [label, name] of [['Bordo', 'cloth-bordo'], ['Lacivert', 'cloth-lacivert'], ['Yeşil', null]]) {
  const ok = await seg(label); if (!ok) log('no button ' + label);
  if (name) { await tap('#mx'); await snap(name); await tap('#tSet'); }
}
await seg('Hızlı'); await seg('Kapalı');   // fast animations; first on/off pair (sound) off
await seg('English'); await tap('#mx'); await snap('english');
await tap('#tSet'); await seg('Türkçe'); await seg('Normal'); await tap('#mx'); await snap('back-turkish');
// keep playing a few turns after the changes
for (let i = 0; i < 20; i++) {
  const s = await p.evaluate(() => { const f = document.querySelector('.felt'); return { draw: f && f.classList.contains('can-draw'), discard: f && f.classList.contains('can-discard'), confirm: !!document.querySelector('#cYes') }; });
  if (s.confirm) await tap('#cYes'); else if (s.draw) await tap('#pile'); else if (s.discard) { const ts = await p.$$('.rack .rt:not(.gone)'); if (ts.length) await ts[ts.length - 1].dblclick({ force: true }); }
  await p.waitForTimeout(1500);
}
await snap('after-turns');
log('errors: ' + (errs.length ? [...new Set(errs)].slice(0, 8).join(' | ') : 'none'));
await browser.close();
process.exit(0);
