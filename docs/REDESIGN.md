# Football Killer — Full Redesign & Restructure (plan)

Analysis of `Full Screens.svg` (Figma export, ~30 unique screens). **Not yet
implemented** — this maps the screens, the new structure, what's reusable vs new,
and the effort. Pairs with `docs/ROADMAP.md`.

---

## The restructure (home → 3 modes)

The home becomes **Football Killer** ("Ball Knowledge / Last Man Standing") with
three modes + My Stats + My Packs:

1. **Challenge Mates** — the existing **network multiplayer** (create/join room,
   up to 8, last man standing). Mostly built today.
2. **Beat The Streak** — **NEW solo mode.** No opponents; round after round vs
   your **personal best**. Ends on a wrong answer → "New Best" or "Streak Over".
3. **Road To Glory** — **NEW career mode.** Win matches to hit milestones that
   **unlock the Champions League pack, then the World Cup pack**; tracks a
   "Legend Rank" and career stats. Becomes Killer Legend when all are won.

Packs (Prem / Champions League / World Cup) are selectable in every mode and are
**lock-gated by Road To Glory progress** (My Packs shows "Unlock in Road To Glory
— 20 wins").

> Note: this **supersedes the PR #11 homepage** (which had "Quick Play / Play With
> Mates"). The SVG's structure is the canonical target; PR #11's hub is a partial
> stepping stone (the pack-card UI and `lib/packs.ts` carry over).

---

## Screen inventory

### A. Navigation / structure (mostly NEW)
- **Home — first visit**: brand + 3 mode cards + My Stats + My Packs + How to play + Feedback.
- **Home — returning**: adds identity ("Rob · Rookie") + per-mode progress
  (Challenge Wins ·4, Personal Best ·Round 10, Resume Road To Glory ·CL ·27 wins to World Cup).
- **Challenge Mates**: Create Room / Join Room (name + 4-letter code) + My Challenge Stats.
- **Create Room**: name → **pick a question pack** (foil cards) → match difficulty
  (Easy / Classic / Brutal) → Create. (Multiple states.)
- **Waiting Room**: room code + Invite Mates + pack chip + player list (1/8 → 8/8). *(≈ today's LobbyScreen, restyled.)*
- **The Draw**: numbered turn-order reveal → Join Match. *(≈ today's OrderReveal, restyled.)*
- **My Packs**: pack carousel with **lock state**, example questions, quick-launch
  (Challenge Mates / Beat The Streak with that pack), "Start Road To Glory" when locked.
- **My Stats**: Google sign-in + ~17 metrics (Football IQ, Overall Win %, bests per
  pack, Current Stage, Career Wins, Killer Questions Survived…).

### B. In-game (RESTYLE of existing components)
- **Question / Your Turn** with a **live player leaderboard** (numbered chips,
  "Answering" / "Next Up", lives) — richer than today's PlayerTray.
- **Typing / answer-reveal** states.
- **Result overlays**: CORRECT! · WRONG (life 1/2/last) · **End of Round** reveal
  ("you could have said…"). *(≈ ResultOverlay + round reveal.)*
- **Killer Question** intro · **Killer Slain** · **Eliminated**.
- **Winner**: last-man-standing + **stats table** + "Save stats with Google" + Send to Mates.

### C. Mode result screens (NEW)
- **Beat The Streak**: New Best (vs previous best) · Streak Over (+ answers + stats).
- **Road To Glory**: Winner + progress ("3 wins down, 17 to go") · **Pack Unlocked**
  · **Killer Legend** (career complete, Legend Rank #) · Eliminated + progress.

---

## Navigation flow
```
Home
 ├─ Challenge Mates ─ Create Room ─ pick pack ─ difficulty ─ Waiting Room ─ The Draw ─ Game ─ Winner
 │                  └ Join Room ─ Waiting Room ─ The Draw ─ Game ─ Winner
 ├─ Beat The Streak ─ pick pack ─ Game (endless) ─ New Best / Streak Over
 ├─ Road To Glory ─ (map/intro) ─ Match ─ Win→progress / Unlock pack / Eliminated → … → Killer Legend
 ├─ My Packs ─ (per pack) lock state · examples · launch a mode / Start RTG
 └─ My Stats ─ Google sign-in · lifetime + per-pack stats
```

---

## Reuse vs new

| Area | Status |
|---|---|
| Question engine, validation, autocomplete, custom keyboard, timer | ✅ reuse |
| Pusher realtime, host-authoritative, bots, difficulty, `lib/packs.ts`, PackCard | ✅ reuse (PR #11) |
| Network lobby / order reveal / game loop | 🟡 reuse + restyle (Waiting Room, The Draw, in-game) |
| In-game live **player leaderboard** roster | 🟡 extend PlayerTray |
| **Design system** (display type, foil cards, stat rows, gradient CTAs, chips) | 🟠 new, tokenised |
| **Beat The Streak** loop + PB persistence | 🟠 new mode |
| **Road To Glory** progression + unlock gating + map + progress screens + Legend Rank | 🔴 new system (largest) |
| **Accounts** (Google sign-in) | 🔴 new (roadmap workstream) |
| **Per-user stats backend** + Football IQ / Legend Rank ranking | 🔴 new backend |

---

## Effort & phasing

The redesign isn't only visual — **My Stats, Winner, Road To Glory and pack
unlocks all imply accounts + a per-user backend + progression.** Best split so the
look ships without blocking on the backend:

**Phase A — Redesign + restructure (device-local persistence)** ≈ **5–7 wks**
- Design system / component pass · new Home (both states) · My Packs · My Stats
  shell (Google button stubbed) · restyle in-game + result/killer/winner ·
  Challenge Mates / Waiting Room / Draw restyle · **Beat The Streak** ·
  **Road To Glory** with progression + unlocks persisted in `localStorage`.
- Ships the full FC-sticker-book look and all three modes; stats/PB/unlocks per device.

**Phase B — Accounts, cloud stats & ranking** ≈ **3–4 wks**
- Google auth + datastore, migrate the staged anon→account `identity` bridge,
  cross-device sync, **Football IQ / Legend Rank** computation + global leaderboard,
  light up "Save stats with Google".

**Total ≈ 8–11 weeks** solo-equivalent (less with AI assistance + the reuse above;
the irreducible chunks are RTG progression, the stats/ranking backend, and design
taste). Native wrap (`docs/ROADMAP.md`) stacks on top.

---

## Key decisions to lock before building
- **localStorage-first vs accounts-first.** Phase A assumes device-local; confirm.
- **Road To Glory match type** — is each RTG "match" vs bots (single-player career)?
  The screens imply yes. Confirm win condition + how many wins per unlock (SVG shows 20).
- **"Football IQ" / "Legend Rank"** — define the formula and whether the global rank
  (#231) needs a real leaderboard (server) or an estimate.
- **Beat The Streak** end condition — one wrong = over, or lives? (SVG implies streak ends.)
- **This supersedes PR #11's homepage** — decide whether to merge PR #11 as-is, or
  fold it into Phase A.
- Pack emblems stay emoji/abstract (no PL/UEFA/FIFA/Panini trademarks).
</content>
