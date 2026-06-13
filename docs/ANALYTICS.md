# Football Killer — Analytics & Insights Platform

Design blueprint + build log. Goal: a product-analytics platform that answers
**WHAT** happened (behavioural data), **WHY** (player comments + sentiment), and
**WHAT NEXT** (automated insights + recommendations).

> Status legend: ✅ built (Phase 1) · 🟡 partial · ⬜ designed, not yet built
> (needs new infra/data — see Roadmap).

---

## 0. Reality check — what the current stack supports

| Capability | Today | Needed for full vision |
|---|---|---|
| Event store | Vercel KV / Upstash Redis (counters + sets) | Postgres/ClickHouse event warehouse |
| Identity | anonymous device id (localStorage) ✅ | accounts / auth for per-player history |
| Question bank | **procedurally generated** (no stable IDs) | a persisted question bank with IDs + categories |
| Sentiment | rule-based keyword classifier ✅ | LLM (Claude) classification + themes |
| Traffic | Vercel Web Analytics ✅ | same + server events |

KV is great for **aggregate counters, daily series, and unique-user sets** (the
Phase-1 metrics). It is *not* a query engine — cohorts, funnels with arbitrary
breakdowns, per-question joins, and Elo need a real DB. That migration is the
backbone of Phase 2.

---

## 1. Database schema (target — Phase 2, Postgres)

```sql
-- Identity (anonymous-first; user_id nullable until accounts exist)
player(id, created_at, first_seen, last_seen, device, browser, country, referrer)

session(id, player_id, started_at, ended_at, duration_s, device, browser,
        referrer, traffic_source, ended_reason)   -- completed|abandoned|timeout

game(id, session_id, host_player_id, mode, variant, difficulty, players_count,
     started_at, ended_at, completed bool, rounds_played, winner_player_id)

game_player(game_id, player_id, finishing_position, rounds_survived,
            questions_answered, correct, wrong, timeouts, eliminated_round,
            eliminated_reason, took_killer bool, won_killer bool)

question(id, template, text, category, difficulty, answer_count, created_at)
question_event(id, game_id, player_id, question_id, round, shown_at,
               answered_at, response_ms, outcome, named_player_id) -- correct|wrong|timeout|skip

event(id, player_id, session_id, ts, name, props jsonb)  -- raw firehose

share(id, player_id, session_id, ts, channel, kind)       -- click|completed
invite(id, room_code, inviter_player_id, ts), invite_accept(invite_id, player_id, ts)

feedback(id, player_id, session_id, game_id, round, question_id, ts, type,
         message, name, email, email_consent, device, browser, referrer,
         sentiment, sentiment_score, category, urgency)
```

Phase-1 KV mirror of the above (counters only):
```
stats                  HASH  field->count   (games_started, mode:*, variant:*, diff:*,
                                            answers_correct/wrong/timeout, elim_round:N,
                                            killer_taken/won, games_completed, share_clicked, visit)
daily:<metric>         HASH  YYYY-MM-DD -> count          (trend series)
dau:<YYYY-MM-DD>       SET   device-ids (TTL 3d)          -> SCARD = DAU
wau:<YYYY-Www>         SET   device-ids (TTL 14d)         -> SCARD = WAU
mau:<YYYY-MM>          SET   device-ids (TTL 45d)         -> SCARD = MAU
feedback:list          LIST  json                          (qualitative)
```

## 2. Analytics events (taxonomy)

`visit` · `game_started{mode,variant,difficulty,players}` · `round_started{round}` ·
`answer{round,outcome,response_ms}` · `eliminated{round,reason}` ·
`game_completed{rounds,winner}` · `killer_offered` · `killer_taken` · `killer_won/lost` ·
`share_clicked{channel}` · `invite_sent` · `invite_accepted` · `rematch` ·
`feedback_submitted{type}` · `leaderboard_view`.

Phase 1 fires the counter-safe subset (visit, game_started, answer outcomes,
elim_round, completed, killer_*, share_clicked).

## 3. Tracking architecture

Client `lib/track.ts` → `navigator.sendBeacon('/api/track')` (non-blocking) →
`/api/track` validates against a strict whitelist → `lib/statsStore.record()`
writes KV (HINCRBY counters + daily series + SADD active-user sets). Host-
authoritative game events (eliminations, completion, killer) are emitted from
`lib/gameLogic.ts` so they're counted once. Phase 2: dual-write the raw `event`
firehose to Postgres for ad-hoc querying.

## 4. Dashboard information architecture

`/dashboard` (key-gated). Tabs: **Overview** (health score + KPIs) · Engagement ·
Difficulty & Drop-off · Question Quality 🟡 · Social & Growth · Feedback & Sentiment ·
Insights. Global filters: date range, mode, variant, difficulty, device.

## 5. Wireframes (text)

```
Overview:  [ Health Score gauge ]  [ KPI grid w/ sparkline + Δ% ]
           [ Daily trend: started/completed/DAU ]   [ Automated insights ]
Drop-off:  [ Round funnel ]  [ Survival curve ]  [ elim-by-round heat ]
Quality:   [ table: question | correct% | avg time | elims | dropouts | sentiment ]
Feedback:  [ sentiment trend ] [ category bars ] [ comment stream + email list ]
```

## 6. UI component hierarchy

`DashboardShell` → `FilterBar`, `Tabs` → { `HealthScore`, `KpiCard`(Sparkline, Delta),
`TrendChart`, `Funnel`, `SurvivalCurve`, `Heatmap`, `QuestionTable`, `SentimentBar`,
`CommentStream`, `InsightList` }. Charts are dependency-light inline SVG/CSS in
Phase 1; swap to `recharts`/`visx` in Phase 2.

## 7. SQL (Phase 2 examples)

```sql
-- Completion rate by difficulty
select difficulty, avg(completed::int) from game group by 1;
-- Round drop-off funnel
select eliminated_round, count(*) from game_player group by 1 order by 1;
-- Question quality
select q.id, q.text,
  avg((qe.outcome='correct')::int) correct_rate, avg(qe.response_ms) avg_ms,
  sum((qe.outcome='wrong')::int) wrongs
from question_event qe join question q on q.id=qe.question_id group by 1,2;
-- D7 retention
select date_trunc('day',a.first_seen) cohort,
  count(distinct b.player_id) filter (where b.ts::date = a.first_seen::date + 7)
from player a join event b using(player_id) group by 1;
```

## 8. React component architecture

Server Components fetch aggregates (no client JS for data); small Client
Components for interactive filters/drill-downs. Phase-1 dashboard is a single
RSC reading KV; Phase 2 splits into `/dashboard/[tab]` route segments with
streaming + Suspense.

## 9. API

`POST /api/track` (ingest, whitelisted) ✅ · `GET /api/insights` (Phase 2, cached
computed insights) · `POST /api/feedback` ✅ · dashboard reads call statsStore
directly in the RSC (no public read API; key-gated page).

## 10. Automated insight logic (`lib/insights.ts`) ✅ rule-based

Thresholds over the aggregates, e.g.: completion < 35% → "completion low";
any `elim_round:N` > 35% of eliminations → "round N is a bottleneck"; rookie
share of games < 10% → "difficulty discovery problem"; negative sentiment > 40%
→ "sentiment risk". Each insight carries a severity + a recommended action.
Phase 2: significance tests + week-over-week deltas.

## 11. Sentiment analysis architecture

Phase 1 ✅: lexicon classifier — positive/negative keyword sets → score in
[-1,1] → label; keyword buckets map to categories (too hard / confusing / bug /
feature / performance / multiplayer / positive). Phase 2 ⬜: batch comments to
Claude (`claude-haiku`) for sentiment + theme extraction + urgency, cached per
feedback id.

## 12. AI recommendation engine

Phase 1 ✅: deterministic rules turn insights into actions ("Round 4 causes 48%
of eliminations → ease the difficulty curve at round 4"). Phase 2 ⬜: feed the
aggregates + top comments to an LLM for prioritised, written recommendations
with rationale, refreshed daily via a cron.

## 13. Dashboard redesign proposal

Dark-first SaaS aesthetic (Linear/PostHog): health-score hero, KPI grid with
sparklines + period deltas, funnels/curves, comment stream with sentiment chips,
and an insights rail. Shipped in Phase 1.

## 14. Roadmap (impact × effort)

| # | Item | Impact | Effort | Phase |
|---|---|---|---|---|
| 1 | Drop-off by round + funnel | ★★★ | Low | ✅ 1 |
| 2 | DAU/WAU/MAU + daily trends | ★★★ | Med | ✅ 1 |
| 3 | Sentiment + feedback categorisation | ★★★ | Low | ✅ 1 |
| 4 | Health score + automated insights | ★★★ | Med | ✅ 1 |
| 5 | Share funnel | ★★ | Low | 🟡 1 (click only; completion not observable) |
| 6 | **Question bank with IDs + categories** | ★★★ | High | ⬜ 2 (unlocks question quality + knowledge dashboards) |
| 7 | Postgres event warehouse | ★★★ | High | ⬜ 2 (unlocks cohorts/retention/funnels/SQL) |
| 8 | Accounts/identity | ★★ | High | ⬜ 2 (unlocks Elo, personal records, per-player) |
| 9 | LLM sentiment + recommendations | ★★ | Med | ⬜ 3 |
| 10 | Cohort retention heatmap | ★★ | Med | ⬜ 2 (needs #7) |

**Recommended order:** ship Phase 1 (done) → build the **question bank (#6)** next
(biggest product lever: unlocks the entire Question Quality + Difficulty story) →
then Postgres (#7) for cohorts/retention.
