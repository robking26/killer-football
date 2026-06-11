# CLAUDE.md — Prem Football Killer

Guidance for Claude (and humans) working in this repo. Read this before changing anything.

## What this is
**Prem Football Killer** — a real-time, network multiplayer Premier League trivia game.
Up to 8 players join a room on their own phones with a 4-letter code. Last-man-standing:
each player answers a PL trivia question in round-robin order within 30 seconds. A wrong
answer or a timeout costs a life; 0 lives = eliminated; last player standing wins.

## Tech stack
Next.js 15.2.7 (App Router) · React 19 · TypeScript · Tailwind 3 · Zustand 5 ·
Pusher Channels (EU cluster) · Framer Motion · deployed on Vercel.

## Run / build
```bash
npm install
npm run dev      # local dev
npm run build    # production build — ALWAYS run before zipping/deploy to catch TS errors
```
Environment variables (Pusher) — without them the game still runs single-device/local:
- `NEXT_PUBLIC_PUSHER_KEY`, `NEXT_PUBLIC_PUSHER_CLUSTER` (client)
- `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, `PUSHER_CLUSTER` (server, in the API routes)

## Player database
- The real DB is `public/data/players.json` — a **wrapper object**:
  `{ generated, seasons_covered, total_players, players: [ ...5082 players ] }`.
- `lib/players.ts → loadPlayers()` fetches `/data/players.json` and **extracts `.players`**
  (it accepts a bare array too, for older synthetic test data). Never assume the JSON is a
  bare array — that was a real bug that broke the whole question engine.
- A duplicate copy lives at `data/players.json` (and `players.json` at root). The one that
  matters at runtime is `public/data/players.json`.
- Player shape: see the `Player` interface in `lib/players.ts`
  (`plAppearances`, `plGoals`, `plAssists`, `plYellowCards`, `plRedCards`, `clubs[]`,
  `internationalCaps`, `nationality`, `position`, …).

## Architecture map (`lib/`)
- **`realtime.ts`** — single owner of the Pusher connection. The ONLY file that calls
  `pusher.subscribe()`. Exposes `connectRoom()`, `getChannel()`, `send(event, data)`
  (fires through the `/api/pusher/trigger` server route), `disconnectRoom()`.
- **`pusherClient.ts`** — `EVENTS` constants (event-name strings) + a second Pusher client
  helper used for auth. Add new event names here.
- **`killerStore.ts`** — Zustand store: all game state (`players`, `turnOrder`, `round`,
  `currentQuestion`, 8-ball state, `usedPlayerIds`, vote state, …) plus setters.
- **`gameLogic.ts`** — all game rules + event routing. `initBindings()` attaches every
  Pusher binding **once**. Module-level `doBeginTurn` / `doHandleResult` etc. read
  `useKillerStore.getState()` directly (no captured state).
- **`killerQuestions.ts`** — the question engine. 4 templates + an 8-ball template,
  difficulty windows, calibration thresholds, `validateAnswer` / `matchAnswer` /
  `getSampleAnswers`.
- **`players.ts`** — DB load + `searchPlayers(query, excludeIds)` for autocomplete +
  nationality/continent helpers.
- `gameEngine.ts` — unused stub, kept for reference.

## Critical architecture rules (do not violate)
1. Only `lib/realtime.ts` calls `pusher.subscribe()` — nowhere else.
2. `initBindings()` in `lib/gameLogic.ts` is called ONCE after `connectRoom()` — all Pusher
   event bindings live there. It is idempotent (guarded by a `bound` flag).
3. `doBeginTurn`, `doHandleResult`, and the other `do*` functions are module-level (not
   hooks). They call `useKillerStore.getState()` — never capture state in closures.
4. Never use `unbind_all()` in component cleanup.
5. Channel format: `killer-{CODE}` (regular channels, not presence channels).
6. **Host-authoritative.** Only the host validates answers, generates questions, owns
   `usedPlayerIds`, and runs the turn timer. Every binding routes on a fresh `isHost`
   check *inside* the handler, so host and clients never fight. Client→host events use the
   `client-*` names but still go through the server trigger API (so the host receives
   broadcasts it sends, and handlers guard with `if (s.isHost) return` where needed).

## Event flow (host ↔ clients)
- `PLAYER_JOIN` (client→host) → host appends player, rebroadcasts `GAME_STATE`.
- `ORDER_REVEAL` → everyone animates the turn order.
- `QUESTION_START` (host→all) → carries the public question (description, answerCount,
  difficulty), turn index, timer start, and `usedPlayerIds`. Clients render; the host has
  already set its own state.
- `SUBMIT_ANSWER` (client→host) → host validates → `doHandleResult` → `ANSWER_RESULT`.
- `REQUEST_EIGHT_BALL` (active player→host) → host generates/validates the 8-ball →
  `EIGHT_BALL_UPDATE` (host→all) carries the public 8-ball question, availability, updated
  players (on a life change), the outcome, and `usedPlayerIds`.
- `PLAYER_DISCONNECTED` / `VOTE_CONTINUE` / `VOTE_RESULT` → leave-mid-game vote.
- `GAME_OVER` → winner.

## Question engine notes
- `generateQuestion(difficulty)` runs up to 80 attempts across the 4 templates; each
  template retries several random nation/club/stat combos and sweeps thresholds, so a
  single sparse intersection no longer fails the whole template. Falls back to an
  apps-threshold derived from the live data — it never throws.
- Thresholds (`overCands`/`underCands`/`betweenCands` in `STATS`) are **calibrated against
  the real 5,082-player file**. If you regenerate `players.json`, re-verify hit rates (a
  calibration harness approach: simulate each template per difficulty and check it lands in
  its window 80%+ of the time).
- `generateEightBall(harder?)` targets 2–5 answers (1–3 when `harder`) — very hard.
- Difficulty windows live in `getWindow()` (easy ≈ 40–70 answers, brutal ≈ 5–10).

## Deploy workflow (important)
Rob deploys by dragging files into the GitHub web UI (github.dev) — he cannot use git CLI.
- Always run `npm run build` first to verify there are no TS errors.
- Produce a zip **excluding** `node_modules`, `.next`, `.git`, and the `players.json`
  copies (`players.json` is large and uploaded separately to `public/data/`).
- `public/data/players.json` is uploaded separately into github.dev.

## Turns
- Play follows `turnOrder` (the shuffled order shown in `OrderReveal`). The host walks it
  with `nextActiveIndex()` (skips eliminated players) and sets the authoritative
  `activePlayerId`, which it broadcasts in `QUESTION_START`. Clients mirror `activePlayerId`
  and never re-derive whose turn it is — `getActivePlayer()` / `isMyTurn()` key off it. A
  round increments when the pointer wraps back to or before the current slot.

## Gotchas / known issues
- See `TASKS.md` for the live backlog.
- `usedPlayerIds` is host-owned and serialized as a `string[]` (Sets don't survive JSON
  over Pusher); clients build a `Set` from it for autocomplete filtering.
</content>
