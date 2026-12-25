// daily.ts — the Daily Challenge.
//
// One shared Premier League puzzle per day. Everyone, everywhere, gets the
// EXACT same 10-clue ladder, because the whole set is generated from a seed
// derived from the (UTC) date. The question engine leans on Math.random
// throughout, so we deterministically seed it for the duration of the build
// and restore it afterwards — no change to the engine itself.
//
// Format: 10 rungs, difficulty ramping easy → brutal. 3 lives. One shot a day.
// A wrong answer or a timeout costs a life and marks the rung missed; the run
// ends at 0 lives or after all 10 rungs. Your score is how many you nailed.

import { loadPlayers } from "./players";
import { setVariant } from "./gameVariant";
import {
  generateQuestion,
  resetQuestionHistory,
  KillerQuestion,
} from "./killerQuestions";

export const DAILY_RUNGS = 10;
export const DAILY_LIVES = 3;
export const DAILY_TIMER_MS = 30000;

// Difficulty of each rung, fed straight to the engine's round → window map.
const RUNG_ROUNDS = [1, 2, 3, 4, 5, 6, 6, 7, 7, 8];

const DAY_MS = 86_400_000;
// Daily #1 = 25 Dec 2026 (UTC). Keyed to UTC so the puzzle flips at the same
// instant for everyone and the number matches when mates compare.
const EPOCH_UTC = Date.UTC(2026, 11, 25);

function startOfUTCDay(d = new Date()): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function dailyNumber(ts = startOfUTCDay()): number {
  return Math.floor((ts - EPOCH_UTC) / DAY_MS) + 1;
}

export function dailyDateKey(ts = startOfUTCDay()): string {
  return new Date(ts).toISOString().slice(0, 10); // YYYY-MM-DD (UTC)
}

// ms until the next daily unlocks (next UTC midnight).
export function msUntilNextDaily(): number {
  return startOfUTCDay() + DAY_MS - Date.now();
}

// ─── Seeded RNG (xmur3 → mulberry32) ─────────────────────────────────────────
function xmur3(str: string): () => number {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}
function mulberry32(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Run fn with Math.random replaced by a deterministic seeded generator.
function withSeed<T>(seed: string, fn: () => T): T {
  const original = Math.random;
  const seedFn = xmur3(seed);
  Math.random = mulberry32(seedFn());
  try {
    return fn();
  } finally {
    Math.random = original;
  }
}

// ─── The day's puzzle ────────────────────────────────────────────────────────
export interface DailySet {
  number: number;
  dateKey: string;
  questions: KillerQuestion[]; // DAILY_RUNGS of them, answers materialised locally
}

let _cache: DailySet | null = null;

// Build (or return the cached) puzzle for today. Deterministic per date, so the
// result is identical on every device without any server round-trip.
export async function buildDailySet(): Promise<DailySet> {
  const number = dailyNumber();
  const key = dailyDateKey();
  if (_cache && _cache.dateKey === key) return _cache;

  await loadPlayers();
  setVariant("pl");

  const questions = withSeed(`fk-daily-${key}`, () => {
    resetQuestionHistory();
    return RUNG_ROUNDS.map((round) => generateQuestion(round));
  });

  _cache = { number, dateKey: key, questions };
  return _cache;
}

// ─── Result + streak persistence (localStorage) ──────────────────────────────
export interface DailyResult {
  score: number; // rungs cleared (0–10)
  livesLeft: number;
  grid: ("hit" | "miss" | "none")[];
  perfect: boolean;
}

interface DailyProgress {
  lastDay: number; // most recent daily number completed
  streak: number; // consecutive days completed
  bestStreak: number;
  bestScore: number;
  results: Record<number, DailyResult>; // by daily number
}

const STORE_KEY = "fk:daily:v1";
const EMPTY: DailyProgress = {
  lastDay: 0,
  streak: 0,
  bestStreak: 0,
  bestScore: 0,
  results: {},
};

export function getProgress(): DailyProgress {
  if (typeof window === "undefined") return { ...EMPTY };
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return { ...EMPTY };
    return { ...EMPTY, ...(JSON.parse(raw) as Partial<DailyProgress>) };
  } catch {
    return { ...EMPTY };
  }
}

export function getTodayResult(): DailyResult | null {
  return getProgress().results[dailyNumber()] ?? null;
}

export function hasPlayedToday(): boolean {
  return getTodayResult() !== null;
}

// Record today's finished run, updating the streak. Idempotent for the day:
// replaying the same day won't double-count the streak.
export function recordDailyResult(result: DailyResult): DailyProgress {
  const prog = getProgress();
  const today = dailyNumber();
  if (prog.results[today]) return prog; // already recorded — leave the streak

  let streak = 1;
  if (prog.lastDay === today - 1) streak = prog.streak + 1;

  const next: DailyProgress = {
    lastDay: today,
    streak,
    bestStreak: Math.max(prog.bestStreak, streak),
    bestScore: Math.max(prog.bestScore, result.score),
    results: { ...prog.results, [today]: result },
  };
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable — the run still shows, just isn't remembered */
  }
  return next;
}

// Current streak as it stands right now (resets if yesterday was missed).
export function currentStreak(): number {
  const prog = getProgress();
  const today = dailyNumber();
  if (prog.lastDay === today || prog.lastDay === today - 1) return prog.streak;
  return 0;
}

// ─── Share text (Wordle-style, no answer spoilers) ───────────────────────────
export function buildShareText(num: number, result: DailyResult): string {
  const cells = result.grid
    .map((c) => (c === "hit" ? "🟩" : c === "miss" ? "🟥" : "⬛"))
    .join("");
  const streak = currentStreak();
  const lines = [
    `⚽ Football Killer — Daily #${num}`,
    result.perfect
      ? `PERFECT ${result.score}/${DAILY_RUNGS} 🏆`
      : `Survived ${result.score}/${DAILY_RUNGS}` +
        (result.livesLeft > 0 ? ` · ${"❤️".repeat(result.livesLeft)}` : ""),
    cells,
  ];
  if (streak > 1) lines.push(`🔥 ${streak}-day streak`);
  lines.push("footballkiller.com");
  return lines.join("\n");
}
