// First-time guide (like The Felt's renderGuide): three short steps per variant, pointing at the real thing on the
// table. Shown once per variant, skippable, and skipped for players who already have rounds played.
import { t } from './i18n.js';
import { S } from './store.js';
import { $, esc } from './ui.js';
import { sfx } from './sound.js';

const KEY = 'okey.guide.v1';
const STEPS = {
  classic: [
    { target: '#pile', alt: '.ds.d3', text: 'guide.c1', on: ['draw'] },
    { target: '.ds.d0 .dstack', text: 'guide.c2', on: ['discard'] },
    { target: '#pile', text: 'guide.c3' },
  ],
  // the dealer starts with 15 tiles and discards first, so the first step is the discard (owner, Dec 4)
  classicDealer: [
    { target: '.ds.d0 .dstack', text: 'guide.c0', on: ['discard'] },
    { target: '#pile', alt: '.ds.d3', text: 'guide.c1b', on: ['draw'] },
    { target: '#pile', text: 'guide.c3' },
  ],
  101: [
    { target: '#o101:not([hidden])', alt: '#rack', text: 'guide.k1' },
    { target: '#melds:not([hidden])', alt: '.center', text: 'guide.k2', need: '#melds .mg' },
    { target: '.ds.d0 .dstack', text: 'guide.k3' },
  ],
};

function seen() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } }
function mark(v) { try { const s = seen(); s[v] = true; localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }
const played = () => { const p = S.stats && S.stats.practice; return !!(p && p.rounds > 0); };

let current = null;
export const guideOpen = () => !!current;

// Start the guide for this variant if it has never been shown (call when it becomes your turn).
export function maybeGuide(root, variant, stage = 'draw') {
  if (current && current.waiting) { current.root = root; show(); return; }   // a step waiting for its moment
  if (current || document.querySelector('#modal .sheet')) return;
  const v = variant === '101' ? '101' : 'classic';
  if (seen()[v]) return;
  if (played()) { mark(v); return; }
  current = { root, v, steps: v === 'classic' && stage === 'discard' ? 'classicDealer' : v, step: 0 };
  show();
}
export function closeGuide(done = true) {
  if (!current) return;
  if (done) mark(current.v);
  const el = document.getElementById('guide'); if (el) el.remove();
  current = null;
}
// keep the bubble on its target when the table re-lays out
export function placeGuide() { if (current) show(); }

function show() {
  const { root, steps, step } = current, s = STEPS[steps][step];
  // a step about something not on the table yet (sets to add to) waits, hidden, until it is
  if (s.need && !root.querySelector(s.need)) { current.waiting = true; const g = document.getElementById('guide'); if (g) g.remove(); return; }
  current.waiting = false;
  const target = root.querySelector(s.target) || (s.alt && root.querySelector(s.alt));
  let el = document.getElementById('guide');
  if (!el) { el = document.createElement('div'); el.id = 'guide'; el.className = 'guide'; el.setAttribute('role', 'note'); document.body.appendChild(el); }
  const last = step === STEPS[steps].length - 1;
  el.innerHTML = `<b class="gstep">${step + 1} / ${STEPS[steps].length}</b><p>${t(s.text)}</p>
    <div class="gact"><button class="gskip" id="gSkip">${esc(t('guide.skip'))}</button><button class="gnext" id="gNext">${esc(t(last ? 'guide.done' : 'guide.next'))}</button></div>`;
  document.getElementById('gSkip').onclick = () => closeGuide(true);
  document.getElementById('gNext').onclick = () => { sfx('tick'); if (last) closeGuide(true); else { current.step++; show(); } };
  // place it above the target, else below, else beside it; never over the top bar or the target, always on screen
  const W = innerWidth, H = innerHeight, w = el.offsetWidth, h = el.offsetHeight, M = 8, G = 14;
  const bar = document.querySelector('.top'), minTop = Math.max(M, bar ? bar.getBoundingClientRect().bottom + 6 : 50), maxTop = H - h - M;
  const r = target ? target.getBoundingClientRect() : { left: W / 2, right: W / 2, top: H / 2, bottom: H / 2, width: 0, height: 0 };
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let left = Math.max(M, Math.min(W - w - M, cx - w / 2)), top, mode;
  if (r.top - h - G >= minTop) { mode = 'above'; top = r.top - h - G; }
  else if (r.bottom + G <= maxTop) { mode = 'below'; top = r.bottom + G; }
  else if (r.left - w - G >= M || r.right + G + w <= W - M) {
    mode = 'side'; left = r.left - w - G >= M ? r.left - w - G : r.right + G;
    top = Math.max(minTop, Math.min(maxTop, cy - h / 2));
  } else {   // no clean spot: the side of the target with more room, clamped (it may touch the target, never the bar)
    mode = r.top - minTop > H - r.bottom ? 'above' : 'below';
    top = mode === 'above' ? minTop : maxTop;
  }
  top = Math.max(minTop, Math.min(maxTop, top));
  el.classList.toggle('below', mode === 'below'); el.classList.toggle('side', mode === 'side');
  el.style.left = left + 'px';
  el.style.top = top + 'px';
  el.style.setProperty('--ax', Math.max(14, Math.min(w - 14, cx - left)) + 'px');
  if (target) { target.classList.add('guided'); setTimeout(() => target.classList.remove('guided'), 1600); }
  void $;
}

// The player did something on their turn: the guide moves on by itself (doing the step counts as reading it).
export function advanceGuide(type) {
  if (!current || current.waiting) return;
  // only the action a step teaches moves it on: a plain discard doesn't skip past "open with 101"
  const s = STEPS[current.steps][current.step];
  if (type && s.on && !s.on.includes(type)) return;
  if (current.step >= STEPS[current.steps].length - 1) { closeGuide(true); return; }
  current.step++;
  setTimeout(() => { if (current) show(); }, 350);
}
