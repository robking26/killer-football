# Football Killer — Roadmap

Forward plan + handoff notes. Each workstream below is best done in its **own
focused Claude Code session** (branch off `main`), reading this file first.
Estimates assume one experienced dev; "AI-assisted" = directing Claude Code as
we've been doing (≈3–5× faster on the buildable parts, but security/payments/
data-calibration are human-gated and shouldn't be rushed).

---

## Current state (what exists)

**Game**
- Last-man-standing trivia. 30s turns, lives, eliminations, snake turn order.
- **One shared question per round** — everyone answers the same question; correct
  answers are consumed so each player names a distinct one. Answers are revealed
  **at the end of each round**, before the next round tees up.
- **Killer Question**: arms at a mystery round (5/6/7), then every turn is
  mandatory do-or-die (right → +1 life, wrong/timeout → out regardless of lives).
- Difficulties: Rookie (default) / Decent / Brutal.

**Question packs** (`lib/packs.ts` — scalable registry)
- Premier League (`public/data/players.json`, ~5,083 players, 92/93–today)
- World Cup (`public/data/worldcup.json`)
- Champions League (`public/data/champions.json`, ~9,366 players, 92/93–today)
- Engine is variant-aware (`lib/killerQuestions.ts` handles pl+cl with relabelled
  stats/club tiers; `lib/worldCupQuestions.ts` is WC-specific). Full per-season CL
  breakdown staged in `data/pl_players_career.json` for future features.

**Modes**: Quick Play (vs bots), Local (pass & play, +AI players), Network
(host-authoritative over Pusher; lobby, join/create, reconnection, leave-votes).

**Analytics** (private `/dashboard?key=…`, KV-backed)
- KPIs (DAU/WAU/MAU, completion, accuracy…), retention (new/returning, D1/D7
  cohorts), projections, **growth targets tab**, question quality, audience,
  share funnel, feedback + rule-based sentiment, automated insights, health score.
- Instrumentation in `lib/track.ts` → `/api/track` → `lib/statsStore.ts` (KV).

**Accounts bridge (staged, dormant)**: every event already carries an anonymous
device id; `setAccountId()` + the `identity` KV map + per-device journey flags are
in place so accounts can inherit existing history at launch.

**In flight**: homepage redesign → **PR #11** (`claude/football-killer-homepage-redesign`)
— new `/` Football Killer hub with FUT-style pack picker + Quick Play / Play With
Mates. Not yet merged.

---

## Sequence (dependencies matter)

```
0. Merge redesign (PR #11)   ← decide first; later work builds on the new hub
1. Security baseline         ← cross-cutting foundation
2. SEO                       ┐ marketing-facing, independent of accounts
3. Content engine            ┘
4. Accounts → Account stats  ← identity bridge already staged
5. Monetisation              ← needs accounts; drives the iOS decision
6. Native wrap (PWA→stores)  ← shape depends on monetisation
```

---

## Workstreams

### 0. Merge the redesign (PR #11)
Decide whether to merge the Football Killer hub before starting new work so
sessions build on the new structure. **~0** (review only). Open loose ends:
legacy `/prem` `/worldcup` `/championsleague` home pages still exist (deep-link
targets) — optionally redirect into the hub; a dedicated Football Killer OG image.

### 1. Security baseline · ~1 wk
Security headers (CSP, HSTS, X-Frame-Options), rate-limit `/api/track`,
`/api/feedback`, `/api/pusher/trigger`; tighten input validation; review
`DASHBOARD_KEY` gate; secrets audit (server-only). Foundation for everything.

### 2. SEO · ~1 wk
Per-pack metadata, `sitemap.xml`, `robots.txt`, structured data (JSON-LD),
canonical URLs, per-pack OG images, Lighthouse pass. (Note: `/championsleague`
currently `noindex` — flip when CL goes public.)

### 3. Content engine · 2–4 wks (open-ended)
Programmatic SEO / shareable content (e.g. per-club or per-season pages, "can you
name…" landing pages from the player data), blog/MDX, share-card generation.
Scope-dependent.

### 4. Accounts → Account stats · 3–5 wks
- **Accounts**: auth (Clerk / Supabase / Auth.js) + a real datastore (Postgres /
  Supabase). On first sign-in call `setAccountId(id)`; migrate anon→account via the
  `identity` map so history carries over (don't reset retention to zero).
- **Account stats**: per-user profiles — win rate, accuracy, streaks, favourite
  pack, Elo/skill rating, "your stats" page. Builds directly on accounts.
- This is the jump from "Hobby KV counters" to a backend.

### 5. Monetisation · 1–3 wks (decision-led)
**The constraint is Apple, not the processor.** Apple requires StoreKit IAP
(15% under the Small Business Program for <$1M/yr; not 30%) for digital subs bought
**inside** the iOS app. Swapping Stripe for another web processor does **not** dodge
this for in-app sales. Two simpler routes:

- **Option A — RevenueCat** (recommended if selling in-app on iOS): one SDK wraps
  Apple StoreKit + Google Play Billing (+ can sync web/Stripe) behind a single
  entitlement check. Has a Capacitor plugin. Free up to ~$2.5k/mo revenue. Cuts the
  iOS payment build from ~2 wks of StoreKit plumbing to a few days.
- **Option B — Web-only + Merchant of Record** (simplest overall): sell subs on the
  **web** via **Paddle / Lemon Squeezy / Polar** (MoR handles VAT/tax/chargebacks —
  less work than Stripe's business side), unlock in-app via login. Apps ship free;
  as of 2025 US apps may link out to web checkout (EU via DMA) — *region-specific &
  evolving, verify current App Store policy*. No StoreKit code.

**Decision needed**: in-app purchase (RevenueCat) vs web-only (MoR). This shapes
the native build. Pair whichever with payment-specific security (webhook signature
verification, server-only price logic, no secrets client-side).

### 6. Native wrap (PWA → stores) · ~3–4 wks for both stores
App is already mobile-first / webview-friendly (custom keyboard, safe-area insets,
haptics, wake lock, PWA manifest present).
- **PWA polish** (manifest, icons, service worker, install prompt, web push): ~3 days.
  Gets "installable on both" immediately, no stores.
- **Android (TWA via Bubblewrap)**: ~3 days. Play Store, lenient review ($25 one-time).
- **iOS (Capacitor)**: ~1.5–2 wks. WKWebView shell + native plugins (push/haptics).
  Apple rejects thin wrappers (4.2) — add native value. ($99/yr.)
- **iOS IAP**: only if monetising in-app → RevenueCat (~days) vs raw StoreKit (~1–2 wks).
- Store assets / privacy labels / review iterations: ~3–5 days (human-gated).

Recommendation: ship the **PWA now**, decide IAP-vs-web during Monetisation, then
Android (quick) → iOS.

---

## Rough totals
- Remaining plan (security → SEO → content → accounts+stats → monetisation),
  AI-assisted with steering: **~3–6 focused weeks** of real time, gated mostly by
  testing, data quality, and the care accounts/payments deserve.
- Native wrap adds **~3–4 weeks** for both stores done properly (PWA alone ≈ 3 days).
- Full game from absolute scratch (for reference): ~6–9 months solo / 3–4 months
  small team — most already built.

---

## Key gotchas / project facts
- **Deploy**: Rob deploys by dragging files into github.dev (no git CLI). Always
  `npm run build` first. `public/data/*.json` are uploaded separately (large).
- **Data files**: `public/data/players.json` is the runtime PL DB; `champions.json`,
  `worldcup.json` likewise. Duplicate copies in `data/` and root for PL.
- **KV / env**: `KV_REST_API_URL` / `KV_REST_API_TOKEN` (or `UPSTASH_*`), Pusher keys,
  `DASHBOARD_KEY`. In-memory fallback when KV unset (dev only).
- **Architecture rules** (see `CLAUDE.md`): only `lib/realtime.ts` calls
  `pusher.subscribe()`; `initBindings()` once; host-authoritative; `do*` functions
  read `useKillerStore.getState()`.
- **Question calibration**: answer-count windows are tuned to the real data
  (`EASE` factor in the engines). Re-verify hit rates if regenerating a DB.
- **IP**: no real PL/UEFA/FIFA/Panini logos or fonts — pack emblems are emoji /
  abstract on purpose.
- **Costs outside Anthropic**: Vercel, Upstash (KV), app-store fees ($99/yr Apple,
  $25 Google), payment processor + Apple's 15% IAP cut where applicable.
