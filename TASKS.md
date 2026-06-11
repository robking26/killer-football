# TASKS.md — Prem Football Killer backlog

Status as of the v12+ branch (`claude/prem-football-killer-dev-hnaz4w`).

## ✅ Done
- **DB load fix.** `loadPlayers()` now extracts `.players` from the real wrapper JSON.
  This was the precondition for everything else — the engine was fully broken against the
  real 5,082-player file (every question fell back to a placeholder, autocomplete threw).
- **Question-engine calibration (variety).** Finer thresholds tuned to the real
  distributions + internal retries over nation/club/stat combos. All 4 templates now land
  in their difficulty windows **83–100%** across difficulty 1–8 (was 12–46% for templates
  1/3/4). Hard rounds are no longer dominated by just templates 2 & 4.
- **8-ball re-enabled end-to-end.** `template_eightball` + `generateEightBall` (2–5 answers,
  1–3 when harder); `REQUEST_EIGHT_BALL` event; host generate/validate logic
  (correct = +1 life capped at 5, wrong = harder replacement, no life lost);
  `EIGHT_BALL_UPDATE` binding; gold card wired into `GameScreen` with outcome feedback.
  `PlayerCard` / `ResultOverlay` render up to 5 life pips.
- **Shared `usedPlayerIds`.** Host owns the set, broadcasts it in `QUESTION_START` /
  `EIGHT_BALL_UPDATE`; clients filter autocomplete by player **id**. (The old local ref
  stored lowercased *names* but `searchPlayers` excludes by *id*, so it never excluded
  anyone.)
- Added `.gitignore` (the repo previously tracked nothing-ignored; `node_modules`/`.next`
  would have been committed).

## 🔜 Next / open

### 1. Pre-existing turn-indexing inconsistency (recommended next)
`doBeginTurn` designates the answerer + timer target via
`players.filter(p => !p.isEliminated)[idx]`, but the client computes "your turn" via
`turnOrder[currentTurnIndex]`. These are different orderings (`turnOrder` is a shuffle;
`players` is join order). Live submits route correctly because they carry `playerId`, but a
**timeout** can penalize the wrong player, and "next turn" can advance oddly after an
elimination. Fix: make the host drive turns off `turnOrder` consistently (or broadcast and
honor `activePlayerId` everywhere instead of re-deriving an index on each side).

### 2. Lives display polish
- `PlayerCard` / `ResultOverlay` now show up to 5 pips, but there's no positive "+1 life"
  animation for an 8-ball win (only the loss shake exists). Consider a gain animation.

### 3. 8-ball UX follow-ups
- Decide whether the 8-ball should regenerate per turn or persist+escalate across players
  (currently it persists; wrong answers escalate difficulty for whoever attempts next).
- Optional: a brief celebratory overlay on an 8-ball correct (card currently just unmounts
  once `eightBallAvailable` goes false).

### 4. Reconnect / rejoin
- `PLAYER_RECONNECTED` is defined in `EVENTS` but not yet wired. Decide on the rejoin UX.

### 5. Tests / tooling
- No automated tests yet. A small Node harness that loads `public/data/players.json` and
  asserts each template hits its window ≥80% per difficulty would guard future
  `players.json` regenerations against silent calibration drift.
</content>
