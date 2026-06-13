// insights.ts — Phase-1 (rule-based) qualitative + quantitative analysis.
// Sentiment + categorisation of feedback, an automated insight/recommendation
// engine over the aggregates, and a Football Killer Health Score. Phase 2 swaps
// the lexicon classifier for an LLM (see docs/ANALYTICS.md).
import { Feedback } from "./feedbackStore";

const POS = ["love", "loved", "great", "awesome", "brilliant", "fun", "addictive", "amazing", "excellent", "enjoy", "enjoyed", "good", "nice", "cool", "perfect", "best", "smooth", "slick", "gorgeous", "class", "quality", "love it", "great game"];
const NEG = ["hate", "broken", "bug", "buggy", "crash", "error", "impossible", "confus", "annoy", "frustrat", "laggy", "lag", "glitch", "unfair", "boring", "terrible", "awful", "stuck", "freeze", "doesn't work", "won't", "too hard", "rubbish", "poor"];

export type Sentiment = "positive" | "negative" | "neutral";
export interface Scored { sentiment: Sentiment; score: number; category: string }

export function classify(f: Feedback): Scored {
  const t = (f.message || "").toLowerCase();
  let pos = 0, neg = 0;
  for (const w of POS) if (t.includes(w)) pos++;
  for (const w of NEG) if (t.includes(w)) neg++;
  if (f.type === "bug") neg += 1;
  const raw = pos - neg;
  const score = raw === 0 ? 0 : Math.max(-1, Math.min(1, raw / 3));
  const sentiment: Sentiment = score > 0.05 ? "positive" : score < -0.05 ? "negative" : "neutral";

  let category = "other";
  if (f.type === "bug" || /bug|broken|crash|glitch|error|freeze|doesn'?t work/.test(t)) category = "bug";
  else if (/too hard|impossible|so hard|really hard|difficult|brutal/.test(t)) category = "too hard";
  else if (/too easy|so easy|bit easy/.test(t)) category = "too easy";
  else if (/confus|unclear|wording|worded|make.?s? no sense|misleading/.test(t)) category = "confusing";
  else if (/slow|lag|loading|freeze|stutter/.test(t)) category = "performance";
  else if (/room|join|host|multiplayer|friend|invite|code|network/.test(t)) category = "multiplayer";
  else if (/add|could you|please|would be|suggestion|idea|wish|feature/.test(t)) category = "feature";
  else if (sentiment === "positive") category = "positive";
  return { sentiment, score, category };
}

export interface FeedbackAgg {
  total: number;
  positivePct: number; negativePct: number; neutralPct: number;
  categories: Record<string, number>;
  mentions: { round: number; hard: number; confusing: number; killer: number; share: number; mobile: number };
}

export function aggregateFeedback(items: Feedback[]): FeedbackAgg {
  const cats: Record<string, number> = {};
  const m = { round: 0, hard: 0, confusing: 0, killer: 0, share: 0, mobile: 0 };
  let p = 0, n = 0, z = 0;
  for (const f of items) {
    const { sentiment, category } = classify(f);
    cats[category] = (cats[category] || 0) + 1;
    if (sentiment === "positive") p++; else if (sentiment === "negative") n++; else z++;
    const t = (f.message || "").toLowerCase();
    if (/round/.test(t)) m.round++;
    if (/hard|difficult|impossible/.test(t)) m.hard++;
    if (/confus|wording|unclear/.test(t)) m.confusing++;
    if (/killer/.test(t)) m.killer++;
    if (/share|whatsapp|invite/.test(t)) m.share++;
    if (/mobile|phone|iphone|android/.test(t)) m.mobile++;
  }
  const tot = items.length || 1;
  return {
    total: items.length,
    positivePct: Math.round((p / tot) * 100), negativePct: Math.round((n / tot) * 100), neutralPct: Math.round((z / tot) * 100),
    categories: cats, mentions: m,
  };
}

// ── Health score ──────────────────────────────────────────────────────────────
export interface Health { score: number | null; factors: { label: string; value: number }[] }

export function healthScore(stats: Record<string, number>, fb: FeedbackAgg): Health {
  const started = stats.games_started || 0;
  const completed = stats.games_completed || 0;
  const correct = stats.answers_correct || 0;
  const wrong = stats.answers_wrong || 0;
  const timeouts = stats.answers_timeout || 0;
  if (started === 0 && fb.total === 0) return { score: null, factors: [] };

  const completion = started ? completed / started : 0;
  const accuracy = (correct + wrong + timeouts) ? correct / (correct + wrong + timeouts) : 0;
  const shareRate = completed ? (stats.share_clicked || 0) / completed : 0;
  const sentiment = fb.total ? fb.positivePct / 100 : 0.6; // neutral-ish default when no feedback

  // each factor 0..1
  const fCompletion = Math.min(completion / 0.5, 1);                 // target ~50%
  const fAccuracy = 1 - Math.min(Math.abs(0.5 - accuracy) * 2, 1);    // ideal ~50% correct
  const fShare = Math.min(shareRate / 0.25, 1);                       // target ~1 share / 4 games
  const fSentiment = sentiment;

  const factors = [
    { label: "Completion", value: Math.round(fCompletion * 100) },
    { label: "Question balance", value: Math.round(fAccuracy * 100) },
    { label: "Sentiment", value: Math.round(fSentiment * 100) },
    { label: "Sharing", value: Math.round(fShare * 100) },
  ];
  const score = Math.round((fCompletion * 0.3 + fAccuracy * 0.25 + fSentiment * 0.3 + fShare * 0.15) * 100);
  return { score, factors };
}

// ── Automated insights + recommendations ─────────────────────────────────────
export interface Insight { severity: "good" | "info" | "warn" | "crit"; title: string; action?: string }

export function computeInsights(stats: Record<string, number>, fb: FeedbackAgg): Insight[] {
  const out: Insight[] = [];
  const started = stats.games_started || 0;
  const completed = stats.games_completed || 0;
  const correct = stats.answers_correct || 0;
  const wrong = stats.answers_wrong || 0;
  const timeouts = stats.answers_timeout || 0;
  const answered = correct + wrong + timeouts;

  if (started >= 5) {
    const cr = completed / started;
    if (cr < 0.35) out.push({ severity: "warn", title: `Only ${Math.round(cr * 100)}% of games are finished.`, action: "Ease the difficulty curve or shorten games to lift completion." });
    else if (cr > 0.7) out.push({ severity: "good", title: `Strong ${Math.round(cr * 100)}% completion rate.` });
  }

  // Eliminations by round → bottleneck detection
  const elims: { round: number; count: number }[] = [];
  let totalElim = 0;
  for (let r = 1; r <= 15; r++) { const c = stats[`elim_round:${r}`] || 0; if (c) { elims.push({ round: r, count: c }); totalElim += c; } }
  if (totalElim >= 6) {
    const top = elims.reduce((a, b) => (b.count > a.count ? b : a));
    const share = top.count / totalElim;
    if (share > 0.33) out.push({ severity: "crit", title: `Round ${top.round} causes ${Math.round(share * 100)}% of all eliminations — a bottleneck.`, action: `Soften question difficulty around round ${top.round}.` });
  }

  if (answered >= 20) {
    const acc = correct / answered;
    if (acc < 0.3) out.push({ severity: "warn", title: `Players answer only ${Math.round(acc * 100)}% correctly — questions may be too hard.`, action: "Add easier questions to early rounds." });
    else if (acc > 0.85) out.push({ severity: "info", title: `${Math.round(acc * 100)}% answered correctly — questions may be too easy.`, action: "Tighten the difficulty windows." });
    const toPct = timeouts / answered;
    if (toPct > 0.25) out.push({ severity: "warn", title: `${Math.round(toPct * 100)}% of turns time out.`, action: "Questions may be too hard, or the timer too short." });
  }

  // Difficulty discovery
  const dRook = stats["diff:rookie"] || 0, dDec = stats["diff:decent"] || 0, dBru = stats["diff:brutal"] || 0;
  const dTot = dRook + dDec + dBru;
  if (dTot >= 8 && dRook / dTot < 0.1 && (completed / Math.max(1, started)) < 0.4) {
    out.push({ severity: "info", title: "Few players try Rookie despite low completion.", action: "Default new players to an easier difficulty." });
  }

  // Sharing
  if (completed >= 5) {
    const sr = (stats.share_clicked || 0) / completed;
    if (sr < 0.1) out.push({ severity: "info", title: "Sharing is low after games.", action: "Add a share prompt on the winner screen." });
    else if (sr > 0.3) out.push({ severity: "good", title: `Healthy share rate (${Math.round(sr * 100)}% of games).` });
  }

  // Killer engagement
  const kt = stats.killer_taken || 0;
  if (kt >= 5) out.push({ severity: "info", title: `The Killer Question is being gambled on ${kt} times — players engage with it.` });

  // Sentiment + qualitative cross-reference
  if (fb.total >= 3) {
    if (fb.negativePct >= 40) out.push({ severity: "warn", title: `${fb.negativePct}% of comments are negative.`, action: "Review the most-mentioned issues below." });
    if (fb.positivePct >= 50) out.push({ severity: "good", title: `${fb.positivePct}% of comments are positive.` });
    if (fb.mentions.hard >= 2) out.push({ severity: "warn", title: `${fb.mentions.hard} comments mention difficulty.`, action: "Cross-check with the round bottleneck above." });
    if (fb.mentions.confusing >= 2) out.push({ severity: "warn", title: `${fb.mentions.confusing} comments mention confusing wording.`, action: "Audit question phrasing." });
    if ((fb.categories.bug || 0) >= 2) out.push({ severity: "crit", title: `${fb.categories.bug} bug reports logged.`, action: "Triage bugs in the feedback stream below." });
  }

  if (!out.length) out.push({ severity: "info", title: "Not enough data yet — keep playing and gathering feedback." });
  return out;
}
