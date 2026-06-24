# Tonight's build — Football Killer v2 (fresh repo) kickoff

A clean-slate rebuild that **reuses the proven code** from `killer-football` but
with a tidy structure, built **web-wrap-friendly (iOS/Android)**, with **ad real
estate**, **sign-in + cloud stats** ready from day one. **Scope for the first
session: Challenge Mates only.** Go step by step — explain each step plainly.

---

## The 5 decisions already made (don't re-litigate)
1. **Framework**: Next.js (App Router) on Vercel — same as today.
2. **Native**: ship as a **PWA** + wrap with **Capacitor** later (the app loads the
   hosted site in a WebView). So: design must be webview-safe.
3. **Auth + DB**: **Supabase** (Postgres + **Google AND Apple** sign-in). Apple is
   **required by the App Store** (4.8) once Google is offered, so ship both buttons
   everywhere sign-in appears. Libs already written — port them (`lib/supabase.ts`,
   `lib/auth.tsx` → `signInWithGoogle()` + `signInWithApple()`, `lib/userStats.ts`,
   `lib/unlocks.ts`, `supabase/migrations/0001_init.sql`). See `docs/SETUP_SUPABASE.md`.
4. **Ads**: reserve ad slots from the start (AdSlot component). No ads mid-gameplay.
5. **Packs**: Premier League open; Champions League & World Cup locked until Road
   To Glory (later). Challenge Mates only tonight.

---

## Web-wrap-friendly rules (bake these in)
- **Safe areas**: use `env(safe-area-inset-*)` for top/bottom padding (notches, home bar).
- **No fixed 100vh** — use `100dvh` (already a habit here).
- **OAuth in a WebView is the one gotcha**: Supabase Google sign-in via redirect
  works on web; inside Capacitor it needs the in-app-browser/deep-link flow. Plan:
  web uses redirect now; when wrapping, add `@capacitor/browser` + a deep-link
  redirect (`com.footballkiller://auth`). Keep auth isolated in `lib/auth` so only
  that file changes.
- **No desktop-only interactions** (hover menus, right-click). Touch-first.
- **Disable text auto-detection** (already done: `formatDetection`), disable zoom,
  `overscroll-behavior: none`.
- **Everything server-side stays on the hosted URL** (API routes, Pusher trigger) —
  the wrap just points at it. Don't try to static-export.

## Ad real estate plan
- One component: `<AdSlot placement="..." />` — renders a reserved box; shows a
  house/placeholder until a network is wired (web = AdSense, native = AdMob via
  Capacitor plugin). Toggle by platform + a remote flag.
- **Where**: home (bottom banner), between matches / on the winner screen
  (interstitial moment), stats/packs pages (banner). **Never during a live turn.**
- Reserve the space in layout from day one so adding ads later doesn't reflow the UI.

---

## New repo structure (target)
```
/app
  layout.tsx                 # AuthProvider, fonts, viewport, safe-area
  page.tsx                   # Home (Challenge Mates active; other modes disabled)
  /challenge/[...]           # create / join / waiting / draw / game / winner
  /api                       # pusher trigger/auth, track, feedback
/components
  /ui                        # design-system primitives (Button, Card, Chip, StatRow, Sheet)
  /game                      # GameScreen, Keyboard, ResultOverlay, PlayerRoster…
  /ads                       # AdSlot
/lib
  /game                      # killerQuestions, worldCup, champions, gameLogic, store, realtime
  /data                      # packs.ts, players loaders
  /auth                      # supabase, auth, userStats, unlocks, matchStats
  /platform                  # haptics, safe-area, capacitor helpers
/supabase/migrations
/public/data                 # players.json, worldcup.json, champions.json
```

> **Source branch:** copy from `killer-football` branch
> **`claude/football-killer-homepage-redesign`** (PR #11) — it has *everything*:
> all docs, the engine, the backend libs (incl. the installed `@supabase/supabase-js`
> dep) and `matchStats`. `main` does not have the backend libs.

## Reuse map (copy from `killer-football`, then tidy into the structure above)
- **Game engine (port ~as-is)**: `lib/killerQuestions.ts`, `lib/worldCupQuestions.ts`,
  `lib/gameLogic.ts`, `lib/killerStore.ts`, `lib/realtime.ts`, `lib/pusherClient.ts`,
  `lib/players.ts`, `lib/packs.ts`, `lib/difficulty.ts`, `lib/gameVariant.ts`,
  `lib/testMode.ts`, `lib/matchStats.ts`, `lib/haptics.ts`.
- **Backend (port as-is)**: `lib/supabase.ts`, `lib/auth.tsx`, `lib/userStats.ts`,
  `lib/unlocks.ts`, `supabase/migrations/0001_init.sql`.
- **Game UI (port + restyle to the SVG)**: `GameScreen`, `CustomKeyboard`,
  `ResultOverlay`, `KillerIntro`, `OrderReveal` (→ The Draw), `LobbyScreen`
  (→ Create/Join/Waiting), `WinnerScreen`, `NameField`, `PackCard`.
- **Data**: `public/data/*.json`.
- **Design**: pull the CSS tokens/animations from `app/globals.css`; the redesign
  visual target is `Full Screens.svg` + `docs/REDESIGN.md`.

---

## Step-by-step plan for tonight (Challenge Mates)
Small, verifiable steps — build + check after each.
1. **New repo + Next.js app** (TypeScript, Tailwind). Push, get a Vercel preview.
2. **Design system foundation**: tokens (colours/fonts), `Button`, `Card`, `Chip`,
   `StatRow`, safe-area layout shell, `AdSlot` placeholder.
3. **Home** to the SVG: title lockup, 3 mode cards (Challenge Mates active; Beat The
   Streak / Road To Glory visible but "coming soon"), My Stats / My Packs buttons.
4. **Port the game engine + data** (`lib/game`, `public/data`). Confirm a question
   generates (quick test page).
5. **Challenge Mates flow**: Create Room (name → pack picker w/ locks → difficulty)
   → Waiting Room → The Draw → Game → Winner. Reuse realtime + GameScreen, restyle.
6. **Cloud stats**: port the auth/stats libs, wire AuthProvider, record the match on
   the Winner screen, "Save with Google" (works once Supabase env is set).
7. **My Challenge Stats** screen.
8. **PWA basics**: manifest, icons, installability. Verify on a phone via the preview.

---

## Optional prep before you're home (saves time, none are blocking)
- [ ] Create the **new GitHub repo** (empty).
- [ ] Make sure **Node 20+** is set up wherever you'll run it (or we use the web flow).
- [ ] (Optional) Start a **Supabase project** + Google OAuth per `docs/SETUP_SUPABASE.md`
      — or we build local-first and add it later.
- [ ] Have the **`Full Screens.svg`** handy (it's in this repo root).

## Kickoff prompt for the new session
> New repo, fresh build of Football Killer v2. Read `docs/NEW_BUILD_KICKOFF.md`,
> `docs/REDESIGN.md` and `docs/SETUP_SUPABASE.md` from the killer-football repo
> first. We're building **Challenge Mates only** tonight, web-wrap-friendly (PWA +
> Capacitor-ready), with ad slots reserved and Supabase sign-in + cloud stats. Reuse
> the game engine + backend libs as mapped. Go **step by step and explain each step
> like I'm building my first mobile app.** Start at step 1.
