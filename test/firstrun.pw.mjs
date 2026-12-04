// First-run walkthrough with an empty device: welcome sheet, home, first game with the guide, and every sheet
// (rules, stats, settings, profile, tip). Screenshots only; logs page errors and warnings.
//   node test/firstrun.pw.mjs [width] [height] OUT_DIR
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [, , W = '390', H = '844', OUT = 'test/shots/firstrun'] = process.argv;
await mkdir(OUT, { recursive: true });
const PORT = 8100 + Math.floor(Math.random() * 800);
await serve(PORT);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, locale: 'tr-TR' });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
let n = 0;
const snap = async (name) => { await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-${name}.png` }); };
const tap = async (sel) => { const e = await p.$(sel); if (e) { await e.click(); return true; } console.log('missing ' + sel); return false; };

await p.goto(`http://localhost:${PORT}/#/`);
await snap('welcome');
// fill the name if the welcome sheet asks for one, then continue
const inp = await p.$('#modal input');
if (inp) await inp.fill('Anne');
const go = await p.$('#modal .btn.gold, #modal button.gold');
if (go) await go.click(); else await tap('#mx');
await snap('home');
await tap('#tRules'); await snap('rules'); await tap('#mx');
await tap('#tStats'); await snap('stats'); await tap('#mx');
await tap('#tSet'); await snap('settings'); await tap('#mx');
if (await p.$('#tTip')) { await tap('#tTip'); await snap('tip'); await tap('#mx'); }
await tap('#hSolo');
await p.waitForTimeout(5000);
await snap('first-game');
for (let i = 0; i < 3; i++) { if (await p.$('#guide button.gold, #guide .gold')) { await p.click('#guide button.gold, #guide .gold'); await snap('guide-' + (i + 2)); } }
await p.waitForTimeout(3000);
await snap('after-guide');
const uniq = [...new Set(errs)];
console.log('ERRORS ' + uniq.length);
uniq.slice(0, 20).forEach((e) => console.log('  ' + e));
await browser.close();
process.exit(0);
