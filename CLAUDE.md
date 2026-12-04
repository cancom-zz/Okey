# Okey — project context

Turkish Okey in the browser: classic Okey and 101 Okey, with friends by link and/or fair bots. No app, no
login, no money. Owner: Can (same owner as The Felt and daily-puzzles). Prefers direct, opinionated answers
and will correct inaccuracies quickly.

**DESIGN.md is the contract** (tiles, rules, events, views, protocol, host, bots, stats). Read it before
changing any interface, and update it in the same commit as the code.

## Owner decisions (Nov 23, 2026)
- "Simple multiplayer, no app no login, simple fast secure play." → PWA + device identity (random id + secret
  in localStorage, claimed on first use server side). A device "transfer code" later instead of accounts.
- Human players and bots. Bots customizable beginner → expert (Çırak, Kalfa, Usta, Uzman + custom sliders).
  "Feel very natural." Experts strategize and remember more. **Bots never cheat** (no pile order, no other
  hands), **never collude**, and even the best has imperfect memory. Enforced structurally: a bot gets exactly
  `viewFor(match, seat)` (seat kinds stripped) and that seat's events; tests check it.
- Turkish first (default), English second. Every user-visible string goes through `t()` (site/i18n).
- "Fancy, skeuomorphic design, great animations especially on tiles, set up and finishing moves." Use The
  Felt's look and quality bar (felt with grain, wood, gold, serif display, sheets, toasts, celebrate,
  one screen that never scrolls on real phone heights ~550–660 px).
- Variants: **classic + 101 Okey now** (Can chose both).
- Chat: **emotes + preset quick phrases** only (no free text; nothing to moderate).
- Tables: **private links only** for now (`/#/m/CODE`); empty seats filled by bots. Public tables later.
- Statistics and achievements planned from the start (server-recorded so they can't be faked).
- No money changes hands. Ko-fi from day one: **https://ko-fi.com/thefelt** (same page as The Felt), with
  The Felt's polite tip-ask rules (between rounds only, not in the first 10 minutes, after a good moment or 30
  more minutes, 2 days apart, back-from-Ko-fi "did you tip?" once, never again once tipped). Tips never
  affect the game.

## Owner decisions since (Nov 24–29, 2026)
- **Rack sort ("Seri diz", also the dealt order)** (`arrangeRack` in rules.js): sets first (runs and groups;
  three or four 7s are a group), then chains of related tiles so a new tile's place is obvious, then singles.
  Can's own style: B13 R13 R1 K1 as one chain; R6 _ R8 keeps a slot for the missing tile, but only in a
  same-colour one-gap unless both sides are in same-number pairs (B11 R11 R13 Y13 stays tight); a pair sits between its run partners (K3 _ K5 B5 K7 = 3 _ 5 5 7). Twins side by side. Chains ≤ 4 tiles.
- **The deal is a real one:** tile backs swirl, 21 stacks of 5 + 1, dice pick the gösterge's stack, whole
  stacks go out, your tiles flip and slide into the sort. Presentation only; the engine deal is unchanged.
- **Own moves are seamless:** taking from the left and discarding to the right glide with no overshoot or
  bounce (test/motion.pw.mjs).
- **Okey is turned upside down on your rack** (gold edge + star), with a guard before throwing one away
  (not when finishing). Both are Settings toggles.
- **SLAM:** an okey finish or a pairs (çifte) finish slams the tile down (shake, shockwave, thud, ×2 stamp);
  çifte gidip okey atmak slams twice (×4, confetti). Bots slam at ~70% force.
- **Forgetting the gösterge is allowed** and gets a gentle sad moment afterwards (only for you; a bot's miss
  stays silent because it would leak its hand).
- **Taşlamak by level:** Çırak none; Kalfa avoids feeding what the next player took; Usta reads both
  neighbours and avoids tells; Uzman also bluffs a little. Public info only.
- **Feeding fix (Nov 25):** bot defense was inert (gifts to the next player matched a random discard). Now
  danger has a baseline from live neighbours; set-completing gifts are ~0.8 of random for Kalfa–Uzman. The
  floor from public info alone is ~0.78 (test/giftsim.mjs explains). Don't chase lower without cheating.
- **Levels must feel distinct** in both variants (DESIGN.md has the ladders). Bots chat a little like people
  at a kahvehane (Bol şans, Eyvallah, Güzel oyun; Hadi! online only), never revealing their hand.
- **Look:** masa örtüsü (woven cloth, Anatolian border motif, lamp light), wood racks, a kahvehane room on
  laptops; green, bordo and lacivert cloths. Every screen should look art-directed, never like a form.
- **Must fit tall phones in the Claude iOS app** (the viewer pads safe areas itself; the playtest build
  strips our own safe-area padding).
- **Next:** a trainer to become a better player. Lead's proposal: drills on real positions from your own
  games + a post-game coach (3 biggest mistakes); also taşlamak, memory, finish-spotting and 101 opening
  drills. Waiting for Can's ideas.

## Legal / naming
- "Rummikub" is a registered trademark: never use it (or lookalikes) anywhere shipped. "Okey" and "101 Okey"
  are traditional game names. No copied artwork or logos.
- Play only: no stakes, no prizes, nothing to buy.

## Architecture (details in DESIGN.md)
- Cloudflare Workers + Durable Objects (like daily-puzzles). `site/` is static; `worker/index.js` routes
  `/api/*`; one `Room` DO per table (WebSocket Hibernation API), one `Stats` DO.
- `site/shared/` is pure code used by both the worker and the browser: `okey/` (classic engine), `okey101/`
  (101 engine), `bots/`, `host.js` (TableHost: the whole room protocol with no I/O).
- The server is authoritative. A client only receives its own seat's view; buried discards and the pile order
  are never sent to anyone.
- Solo practice runs the same TableHost in the page (`site/js/local.js`): works offline and inside a
  claude.ai artifact for playtesting. Practice results never reach server stats.

## Tests
- `npm test` (= `node --test test/*.test.mjs`): engine, 101 engine, bots, host (incl. the no-leak security
  test that checks every message against the true match).
- `node test/layout.pw.mjs`: Playwright (pre-installed Chromium) screenshots + no-scroll/off-screen checks at
  phone, landscape-phone and laptop sizes (shots in test/shots/, gitignored).
- CI: `.github/workflows/tests.yml`.

## Deploy
See DEPLOY.md. Live at **https://okey.comertog.workers.dev** (Cloudflare deploys `main`; work happens on the working branch and goes live when pushed to `main`). `LIVE=https://okey.comertog.workers.dev node test/online.pw.mjs` checks the live site; the "Can's games" cloud environment allows that host.

## Playtest
Private claude.ai artifact https://claude.ai/artifact/J5MjxRd1fRmjaUHqMNgm7V (solo practice only; friends'
tables need the Worker). `node tools/artifact.mjs OUT_DIR` copies site/ and prints the supporting files;
publish OUT_DIR/index.html with `root: OUT_DIR` and that file list to the same url (read it first from a new
session). `window.OKEY_PLAYTEST` makes the friends button explain that tables open on the live site.
