// ideas.ts — the product backlog engine that powers the "Ship next" tab.
//
// Two parallel pipelines, by design, so they can be cross-checked in a proper
// product cycle (qualitative wishes vs. quantitative signals):
//   1. userIdeas()      — feature requests / suggestions mined from the
//                          "leave a comment" feedback stream.
//   2. generatedIdeas()  — testable hypotheses the analytics themselves
//                          suggest, each framed as an experiment you can
//                          prove or disprove (signal → hypothesis → test →
//                          metric). Only fires once there's enough data
//                          (see dataReadiness) so we don't chase noise.
import { Feedback } from "./feedbackStore";
import { classify } from "./insights";
import { QStat } from "./statsStore";

// ── data-sufficiency gate ──────────────────────────────────────────────────────
// We only generate hypotheses once each signal has a meaningful sample. Picking
// a change to test on 3 games is just guessing.
export const THRESHOLDS = { games: 25, answers: 80, feedback: 5 };

export interface DataReadiness {
  ready: boolean;
  pct: number; // 0–100 toward "enough data"
  checks: { label: string; have: number; need: number; ok: boolean }[];
}

export function dataReadiness(stats: Record<string, number>, feedbackCount: number): DataReadiness {
  const games = stats.games_started || 0;
  const answers = (stats.answers_correct || 0) + (stats.answers_wrong || 0) + (stats.answers_timeout || 0);
  const checks = [
    { label: "Games played", have: games, need: THRESHOLDS.games, ok: games >= THRESHOLDS.games },
    { label: "Questions answered", have: answers, need: THRESHOLDS.answers, ok: answers >= THRESHOLDS.answers },
  ];
  // Feedback isn't required for analytics ideas, but it lifts the readiness bar.
  const fbCheck = { label: "Comments collected", have: feedbackCount, need: THRESHOLDS.feedback, ok: feedbackCount >= THRESHOLDS.feedback };
  const core = checks.every((c) => c.ok);
  const pct = Math.round(
    (Math.min(games / THRESHOLDS.games, 1) * 0.5 + Math.min(answers / THRESHOLDS.answers, 1) * 0.5) * 100,
  );
  return { ready: core, pct, checks: [...checks, fbCheck] };
}

// ── 1. user ideas (from comments) ──────────────────────────────────────────────
export interface UserIdea { id: string; text: string; category: string; type: Feedback["type"]; ts: number; name?: string; email?: string }

const SUGGEST = /\b(add|could you|can you|would be|it'?d be|please|suggest|idea|wish|feature|should (?:have|add|be)|need(?:s)? (?:a|to)|want|would love|how about|what if|allow|option to|ability to|let us|let me)\b/i;

export function userIdeas(items: Feedback[]): UserIdea[] {
  const seen = new Set<string>();
  const out: UserIdea[] = [];
  for (const f of items) {
    const msg = (f.message || "").trim();
    if (msg.length < 4) continue;
    const cat = classify(f).category;
    const looksLikeIdea = cat === "feature" || SUGGEST.test(msg);
    // Bugs go to the bug triage, not the idea backlog.
    if (!looksLikeIdea || cat === "bug" || f.type === "bug") continue;
    const norm = msg.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push({ id: f.id, text: msg, category: cat, type: f.type, ts: f.ts, name: f.name, email: f.email });
  }
  return out.sort((a, b) => b.ts - a.ts);
}

// ── 2. generated ideas (from analytics) ────────────────────────────────────────
export interface GeneratedIdea {
  id: string;
  title: string;
  signal: string;      // what the data shows (the evidence)
  hypothesis: string;  // what we believe is true
  experiment: string;  // the A/B test to run to prove/disprove it
  metric: string;      // the success metric to watch
  impact: 1 | 2 | 3;   // 3 = high
  effort: 1 | 2 | 3;   // 1 = low (quick)
  confidence: number;  // 0–100, scales with sample size
}

// priority: high impact + low effort first, lightly weighted by confidence.
export function ideaPriority(i: GeneratedIdea): number {
  return i.impact * 2 - i.effort + i.confidence / 100;
}

export function generatedIdeas(stats: Record<string, number>, fb: { negativePct: number; mentions: { hard: number; confusing: number } }, questions: QStat[]): GeneratedIdea[] {
  const ready = dataReadiness(stats, 0).ready;
  if (!ready) return [];

  const out: GeneratedIdea[] = [];
  const started = stats.games_started || 0;
  const completed = stats.games_completed || 0;
  const correct = stats.answers_correct || 0;
  const wrong = stats.answers_wrong || 0;
  const timeouts = stats.answers_timeout || 0;
  const answered = correct + wrong + timeouts;
  const conf = (sample: number, full: number) => Math.max(20, Math.min(95, Math.round((sample / full) * 95)));

  // — Completion / difficulty curve —
  const completion = started ? completed / started : 0;
  if (completion < 0.4) {
    out.push({
      id: "completion-curve",
      title: "Gentler early-round difficulty curve",
      signal: `Only ${Math.round(completion * 100)}% of games finish (target ~50%+).`,
      hypothesis: "Players quit because early rounds are too punishing before they're hooked.",
      experiment: "Split new players 50/50: control gets the current curve, variant gets easier rounds 1–3 (wider answer windows).",
      metric: "Game completion rate (variant vs. control).",
      impact: 3, effort: 2, confidence: conf(started, THRESHOLDS.games * 2),
    });
  }

  // — Accuracy: too hard / too easy —
  if (answered >= THRESHOLDS.answers) {
    const acc = correct / answered;
    if (acc < 0.3) {
      out.push({
        id: "too-hard",
        title: "Widen the easy/medium answer windows",
        signal: `Players answer only ${Math.round(acc * 100)}% correctly — well below the ~50% sweet spot.`,
        hypothesis: "Questions skew too hard, which drives frustration and churn.",
        experiment: "A/B the difficulty windows: variant raises the answer-count floor on easy/decent questions.",
        metric: "Accuracy moves toward 45–55%; timeout rate drops.",
        impact: 3, effort: 2, confidence: conf(answered, THRESHOLDS.answers * 2),
      });
    } else if (acc > 0.85) {
      out.push({
        id: "too-easy",
        title: "Tighten difficulty so questions bite",
        signal: `${Math.round(acc * 100)}% of answers are correct — the game may be too easy to be tense.`,
        hypothesis: "Low stakes reduce the thrill and the reason to come back.",
        experiment: "Variant narrows answer windows by ~20% from round 3 onward.",
        metric: "Accuracy settles near 50%; sessions-per-user holds or rises.",
        impact: 2, effort: 2, confidence: conf(answered, THRESHOLDS.answers * 2),
      });
    }
    const toPct = timeouts / answered;
    if (toPct > 0.22) {
      out.push({
        id: "timer",
        title: "Longer turn timer (or a one-time extension)",
        signal: `${Math.round(toPct * 100)}% of turns time out.`,
        hypothesis: "30s isn't enough to recall + type an answer on mobile, costing lives unfairly.",
        experiment: "Variant gives 40s, or a single per-game '+10s' lifeline.",
        metric: "Timeout rate falls without inflating accuracy artificially.",
        impact: 2, effort: 1, confidence: conf(answered, THRESHOLDS.answers * 2),
      });
    }
  }

  // — Round bottleneck —
  const elims: { round: number; count: number }[] = [];
  let totalElim = 0;
  for (let r = 1; r <= 15; r++) { const c = stats[`elim_round:${r}`] || 0; if (c) { elims.push({ round: r, count: c }); totalElim += c; } }
  if (totalElim >= 8) {
    const top = elims.reduce((a, b) => (b.count > a.count ? b : a));
    if (top.count / totalElim > 0.33) {
      out.push({
        id: `round-${top.round}`,
        title: `Smooth the round ${top.round} difficulty spike`,
        signal: `Round ${top.round} causes ${Math.round((top.count / totalElim) * 100)}% of all eliminations — a clear bottleneck.`,
        hypothesis: `The difficulty jump at round ${top.round} is too steep and culls players in a cluster.`,
        experiment: `Variant flattens the band so round ${top.round} matches round ${Math.max(1, top.round - 1)}.`,
        metric: `Share of eliminations at round ${top.round}; avg round reached.`,
        impact: 3, effort: 1, confidence: conf(totalElim, 24),
      });
    }
  }

  // — Default difficulty —
  const dRook = stats["diff:rookie"] || 0, dDec = stats["diff:decent"] || 0, dBru = stats["diff:brutal"] || 0;
  const dTot = dRook + dDec + dBru;
  if (dTot >= 10 && completion < 0.45 && dRook / dTot < 0.15) {
    out.push({
      id: "default-difficulty",
      title: "Default first-time players to Rookie",
      signal: `Only ${Math.round((dRook / dTot) * 100)}% pick Rookie, yet completion is just ${Math.round(completion * 100)}%.`,
      hypothesis: "Players overrate themselves and bounce; an easier default builds the habit first.",
      experiment: "Variant pre-selects Rookie for a device's first game; control keeps Decent.",
      metric: "First-game completion and day-1 return rate.",
      impact: 2, effort: 1, confidence: conf(dTot, 30),
    });
  }

  // — Sharing / virality —
  if (completed >= 8) {
    const sr = (stats.share_clicked || 0) / completed;
    if (sr < 0.15) {
      out.push({
        id: "share-prompt",
        title: "Stronger share moment on the winner screen",
        signal: `Only ${Math.round(sr * 100)}% of finished games lead to a share.`,
        hypothesis: "There's no compelling, well-timed prompt to brag/invite at the win.",
        experiment: "Variant adds a one-tap 'Share your win' card with the result baked in.",
        metric: "Share clicks per completed game; new visits from the social source.",
        impact: 3, effort: 2, confidence: conf(completed, 24),
      });
    }
  }

  // — Killer engagement —
  const kt = stats.killer_taken || 0;
  const kw = stats.killer_won || 0;
  if (kt >= 8) {
    out.push({
      id: "killer-lean",
      title: "Lean into the Killer Question",
      signal: `The Killer has been gambled on ${kt} times (${kw} won) — players engage with the risk.`,
      hypothesis: "The high-stakes mechanic is a hook worth amplifying.",
      experiment: "Variant adds a Killer streak/bonus and surfaces it more prominently.",
      metric: "Killer take-rate and games-per-session.",
      impact: 2, effort: 2, confidence: conf(kt, 24),
    });
  }

  // — Specific bad questions (quality) —
  const rated = questions.filter((q) => q.correct + q.wrong + q.timeout >= 5);
  const tooHard = rated.filter((q) => q.correctPct < 15).sort((a, b) => a.correctPct - b.correctPct).slice(0, 5);
  if (tooHard.length) {
    out.push({
      id: "retire-hard-q",
      title: "Reword or retire the hardest questions",
      signal: `${tooHard.length} recurring question${tooHard.length > 1 ? "s are" : " is"} answered correctly <15% of the time (e.g. "${tooHard[0].text}").`,
      hypothesis: "A handful of near-impossible questions cause outsized frustration and unfair eliminations.",
      experiment: "Pull/reword the offenders, then compare their per-question correct% before vs. after.",
      metric: "Per-question correct% rises into the 40–70% band; fewer 'too hard' comments.",
      impact: 2, effort: 1, confidence: conf(tooHard.reduce((s, q) => s + q.correct + q.wrong + q.timeout, 0), 30),
    });
  }

  // — Qualitative corroboration —
  if (fb.mentions.confusing >= 2) {
    out.push({
      id: "wording-audit",
      title: "Audit question wording for clarity",
      signal: `${fb.mentions.confusing} comments mention confusing wording.`,
      hypothesis: "Ambiguous phrasing makes some questions feel unfair regardless of difficulty.",
      experiment: "Rewrite the flagged templates, then watch sentiment and the 'confusing' mention rate.",
      metric: "'Confusing' comments per 100 games; accuracy on reworded templates.",
      impact: 2, effort: 1, confidence: 60,
    });
  }

  return out.sort((a, b) => ideaPriority(b) - ideaPriority(a));
}
