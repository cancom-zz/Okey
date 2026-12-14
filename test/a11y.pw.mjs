// Accessibility checks on a solo game: keyboard-only play on a laptop (D draw, arrows pick, Enter discard), focus
// visible on buttons, every tile and icon button has an accessible name, reduced motion makes the deal instant,
// and larger browser text / zoom still fits without page scroll.
//   node test/a11y.pw.mjs OUT_DIR
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [, , OUT = 'test/shots/a11y'] = process.argv;
await mkdir(OUT, { recursive: true });
const PORT = 8300 + Math.floor(Math.random() * 500);
await serve(PORT);
const browser = await chromium.launch();
const results = [];
const ok = (m) => { results.push('✓ ' + m); };
const bad = (m) => { results.push('✗ ' + m); };
const PROFILE = { name: 'Anne', avatar: '🌻', id: 'a11y-00000001', secret: 'a11y-secret-001', tip: { play: 0, at: 0, next: 0, went: 0, done: true } };

async function page(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, ...opts });
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  await p.addInitScript((prof) => { if (!localStorage.getItem('okey.v1')) localStorage.setItem('okey.v1', JSON.stringify(prof)); }, PROFILE);
  return p;
}
const view = (p) => p.evaluate(() => window.__okey.view());

// ---- 1. keyboard-only play ----
{
  const p = await page();
  await p.goto(`http://localhost:${PORT}/?anim=0#/`); await p.waitForTimeout(600);
  if (await p.$('#mx')) await p.click('#mx');
  await p.click('#hSolo'); await p.waitForTimeout(2000);
  if (await p.$('#guide')) await p.click('#guide .gskip');
  await p.mouse.move(5, 5);
  let draws = 0, discards = 0;
  for (let i = 0; i < 60 && (draws < 3 || discards < 3); i++) {
    const v = await view(p);
    if (v.round && v.round.turn === v.you) {
      if (v.round.stage === 'draw') { await p.keyboard.press('d'); await p.waitForTimeout(500); if ((await view(p)).round.stage === 'discard') draws++; }
      else {
        await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150);
        const sel = await p.evaluate(() => !!document.querySelector('.rack .rt.sel, .rack .rt.selected, .rack .rt[aria-selected="true"]'));
        await p.keyboard.press('Enter'); await p.waitForTimeout(500);
        if (await p.$('#cYes')) { await p.keyboard.press('Enter'); await p.waitForTimeout(400); }
        const after = await view(p);
        if (!(after.round && after.round.turn === after.you && after.round.stage === 'discard')) discards++;
        else if (i > 40) bad(`keyboard: Enter did not discard (a tile was ${sel ? '' : 'not '}selected)`);
      }
    }
    await p.waitForTimeout(700);
  }
  draws >= 3 && discards >= 3 ? ok(`keyboard: played ${draws} draws and ${discards} discards with D / arrows / Enter only`) : bad(`keyboard: only ${draws} draws, ${discards} discards`);
  // focus ring on a button
  await p.keyboard.press('Tab'); await p.keyboard.press('Tab');
  const ring = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const cs = getComputedStyle(e); return { tag: e.tagName, id: e.id, outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0, shadow: cs.boxShadow !== 'none' }; });
  ring && (ring.outline || ring.shadow) ? ok(`focus is visible (${ring.tag}#${ring.id})`) : bad('focus: no visible focus ring on ' + JSON.stringify(ring));
  // accessible names
  const unnamed = await p.evaluate(() => [...document.querySelectorAll('button, a[href], .rack .rt')].filter((e) => {
    if (e.closest('[hidden]') || !e.getBoundingClientRect().width) return false;
    const name = (e.getAttribute('aria-label') || e.getAttribute('title') || e.textContent || '').trim();
    return !name;
  }).map((e) => e.id || e.className).slice(0, 8));
  unnamed.length ? bad('unnamed controls: ' + unnamed.join(', ')) : ok('every button, link and rack tile has an accessible name');
  const tileName = await p.evaluate(() => { const t = document.querySelector('.rack .rt'); return t && (t.getAttribute('aria-label') || t.textContent.trim()); });
  ok('a rack tile reads as: "' + tileName + '"');
  if (p.errs.length) bad('page errors: ' + p.errs.slice(0, 3).join(' | '));
  await p.context().close();
}

// ---- 2. reduced motion: the deal is instant ----
{
  const p = await page({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  await p.goto(`http://localhost:${PORT}/#/`); await p.waitForTimeout(600);
  if (await p.$('#mx')) await p.click('#mx');
  const t = Date.now();
  await p.click('#hSolo');
  await p.waitForFunction(() => document.querySelectorAll('.rack .rt:not(.gone)').length >= 14, null, { timeout: 15000 }).catch(() => {});
  const ms = Date.now() - t;
  ms < 2500 ? ok(`reduced motion: rack filled in ${ms} ms`) : bad(`reduced motion: the deal still took ${ms} ms`);
  await p.context().close();
}

// ---- 3. bigger text: browser zoom 150% on a laptop and a large default font on a phone ----
for (const [label, opts, setup] of [
  ['laptop at 150% zoom', { viewport: { width: 911, height: 512 }, deviceScaleFactor: 1.5 }, null],
  ['phone with 125% text', { viewport: { width: 390, height: 844 } }, (p) => p.addStyleTag({ content: 'html{font-size:125% !important}' })],
]) {
  const p = await page(opts);
  await p.goto(`http://localhost:${PORT}/?anim=0#/`); await p.waitForTimeout(600);
  if (await p.$('#mx')) await p.click('#mx');
  if (setup) await setup(p);
  const home = await p.evaluate(() => document.documentElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1);
  await p.screenshot({ path: `${OUT}/${label.replace(/\W+/g, '-')}-home.png` });
  await p.click('#hSolo'); await p.waitForTimeout(2000);
  if (setup) await setup(p);
  const table = await p.evaluate(() => document.documentElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1);
  await p.screenshot({ path: `${OUT}/${label.replace(/\W+/g, '-')}-table.png` });
  !home && !table ? ok(`${label}: home and table fit without scrolling`) : bad(`${label}: page scrolls (home ${home}, table ${table})`);
  await p.context().close();
}

console.log(results.join('\n'));
await browser.close();
process.exit(0);
