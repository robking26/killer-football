// userStats.ts — per-user stats. Writes to Supabase when signed in, otherwise to
// localStorage (so anonymous play still tracks). On sign-in, mergeAnonStats()
// folds the device-local totals into the cloud account once.
import { getSupabase } from "./supabase";

export interface UserStats {
  matchesPlayed: number;
  wins: number;
  questionsAnswered: number;
  questionsCorrect: number;
  fastestAnswerMs: number | null;
  killerSurvived: number;
  finishSum: number;
  finishCount: number;
  challengeMatches: number;
  challengeWins: number;
  challengeFurthestRound: number;
}

const ZERO: UserStats = {
  matchesPlayed: 0, wins: 0, questionsAnswered: 0, questionsCorrect: 0,
  fastestAnswerMs: null, killerSurvived: 0, finishSum: 0, finishCount: 0,
  challengeMatches: 0, challengeWins: 0, challengeFurthestRound: 0,
};

// A finished Challenge Mates match for the local player.
export interface ChallengeResult {
  won: boolean;
  finishPosition: number;   // 1 = winner
  questionsAnswered: number;
  questionsCorrect: number;
  fastestMs: number | null;
  killerSurvived: number;
  furthestRound: number;
}

const LS_KEY = "fk:stats";

function readLocal(): UserStats {
  try { return { ...ZERO, ...JSON.parse(localStorage.getItem(LS_KEY) || "{}") }; }
  catch { return { ...ZERO }; }
}
function writeLocal(s: UserStats) { try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch { /* ignore */ } }

function applyLocal(s: UserStats, r: ChallengeResult): UserStats {
  return {
    matchesPlayed: s.matchesPlayed + 1,
    wins: s.wins + (r.won ? 1 : 0),
    questionsAnswered: s.questionsAnswered + r.questionsAnswered,
    questionsCorrect: s.questionsCorrect + r.questionsCorrect,
    fastestAnswerMs: r.fastestMs == null ? s.fastestAnswerMs
      : s.fastestAnswerMs == null ? r.fastestMs : Math.min(s.fastestAnswerMs, r.fastestMs),
    killerSurvived: s.killerSurvived + r.killerSurvived,
    finishSum: s.finishSum + r.finishPosition,
    finishCount: s.finishCount + 1,
    challengeMatches: s.challengeMatches + 1,
    challengeWins: s.challengeWins + (r.won ? 1 : 0),
    challengeFurthestRound: Math.max(s.challengeFurthestRound, r.furthestRound),
  };
}

async function currentUserId(): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getUser();
  return data.user?.id ?? null;
}

/** Record a finished Challenge Mates match. */
export async function recordChallengeMatch(r: ChallengeResult): Promise<void> {
  if (typeof window === "undefined") return;
  const sb = getSupabase();
  const uid = await currentUserId();
  if (sb && uid) {
    try {
      await sb.rpc("bump_stats", {
        d_matches: 1, d_wins: r.won ? 1 : 0, d_qa: r.questionsAnswered, d_qc: r.questionsCorrect,
        d_killer: r.killerSurvived, d_finish_sum: r.finishPosition, d_finish_count: 1,
        d_ch_matches: 1, d_ch_wins: r.won ? 1 : 0, ch_round: r.furthestRound, fastest: r.fastestMs,
      });
    } catch { writeLocal(applyLocal(readLocal(), r)); }
  } else {
    writeLocal(applyLocal(readLocal(), r));
  }
}

/** Read the signed-in user's stats (cloud) or the device-local totals. */
export async function getMyStats(): Promise<UserStats> {
  const sb = getSupabase();
  const uid = await currentUserId();
  if (sb && uid) {
    const { data } = await sb.from("user_stats").select("*").eq("user_id", uid).maybeSingle();
    if (data) return {
      matchesPlayed: data.matches_played, wins: data.wins,
      questionsAnswered: data.questions_answered, questionsCorrect: data.questions_correct,
      fastestAnswerMs: data.fastest_answer_ms, killerSurvived: data.killer_survived,
      finishSum: data.finish_sum, finishCount: data.finish_count,
      challengeMatches: data.challenge_matches, challengeWins: data.challenge_wins,
      challengeFurthestRound: data.challenge_furthest_round,
    };
    return { ...ZERO };
  }
  return readLocal();
}

/** On first sign-in, fold device-local totals into the cloud account, then clear them. */
export async function mergeAnonStats(): Promise<void> {
  const sb = getSupabase();
  const uid = await currentUserId();
  if (!sb || !uid) return;
  const local = readLocal();
  if (local.matchesPlayed === 0 && local.challengeMatches === 0) return;
  await sb.rpc("bump_stats", {
    d_matches: local.matchesPlayed, d_wins: local.wins, d_qa: local.questionsAnswered, d_qc: local.questionsCorrect,
    d_killer: local.killerSurvived, d_finish_sum: local.finishSum, d_finish_count: local.finishCount,
    d_ch_matches: local.challengeMatches, d_ch_wins: local.challengeWins,
    ch_round: local.challengeFurthestRound, fastest: local.fastestAnswerMs,
  });
  try { localStorage.removeItem(LS_KEY); } catch { /* ignore */ }
}

// ── Derived metrics (for the stats screens) ───────────────────────────────────
export function winPct(s: UserStats): number { return s.matchesPlayed ? Math.round((s.wins / s.matchesPlayed) * 100) : 0; }
export function accuracyPct(s: UserStats): number { return s.questionsAnswered ? Math.round((s.questionsCorrect / s.questionsAnswered) * 100) : 0; }
export function avgFinish(s: UserStats): number | null { return s.finishCount ? Math.round((s.finishSum / s.finishCount) * 10) / 10 : null; }
export function challengeWinPct(s: UserStats): number { return s.challengeMatches ? Math.round((s.challengeWins / s.challengeMatches) * 100) : 0; }

// Football IQ — a 1–99 rating blend (accuracy-weighted, rewards deep rounds + wins).
export function footballIQ(s: UserStats): number {
  if (!s.questionsAnswered) return 0;
  const acc = s.questionsCorrect / s.questionsAnswered;
  const depth = Math.min(s.challengeFurthestRound, 15) / 15;
  const win = s.matchesPlayed ? s.wins / s.matchesPlayed : 0;
  return Math.max(1, Math.min(99, Math.round(40 + acc * 45 + depth * 10 + win * 4)));
}
