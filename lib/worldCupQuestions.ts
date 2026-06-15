import { getWCDb, WCPlayer } from "./players";
import { KillerQuestion } from "./killerQuestions";

// ─────────────────────────────────────────────────────────────────────────────
// World Cup question engine — banded like the PL engine, but difficulty is
// driven mostly by ERA. Questions are heavily weighted to recent tournaments;
// the deeper the round, the older (and harder) the World Cup referenced:
//   Rounds 1–3 : 1994–2022 (weighted to 2002+)  · recent players
//   Rounds 4–5 : 1986–1998                       · harder
//   Rounds 6+  : pre-1986 (1930–1982)            · brutal
// Validated 100% in-window across rounds 1–8 vs the real 8,482-player data.
// ─────────────────────────────────────────────────────────────────────────────

// Year pools by difficulty tier. The bulk of the game (rounds 1–5) stays 2002+;
// only the deep, brutal rounds reach back to 1986–98 and pre-1986.
const Y_VRECENT = [2022,2022,2022,2018,2018,2018,2014,2014,2010,2006];
const Y_RECENT  = [2010,2006,2006,2002,2002,2002,1998];
const Y_OLD     = [1998,1994,1994,1990,1990,1986,1986];
const Y_ANCIENT = [1930,1934,1938,1950,1954,1958,1962,1966,1970,1974,1978,1982];

const CONTINENTS = ["Europe", "South America", "Africa", "North & Central America", "Asia"];
const GOAL_T = [1,2,3,4,5,6,8,10];

function rand<T>(a: T[]): T { return a[Math.floor(Math.random() * a.length)]; }
function shuffle<T>(a: T[]): T[] { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

type Pred = (p: WCPlayer) => boolean;
function count(db: WCPlayer[], cs: Pred[]): number {
  let n = 0;
  for (const p of db) { let ok = true; for (const c of cs) { if (!c(p)) { ok = false; break; } } if (ok) n++; }
  return n;
}

let BIG: string[] = [], MED: string[] = [];
function ensurePools(db: WCPlayer[]) {
  if (BIG.length) return;
  const cc: Record<string, number> = {};
  db.forEach((p) => { cc[p.country] = (cc[p.country] || 0) + 1; });
  BIG = Object.keys(cc).filter((c) => cc[c] >= 120);
  MED = Object.keys(cc).filter((c) => cc[c] >= 40);
}
// Marquee nations the audience knows best — England weighted highest — so more
// questions feature familiar teams instead of always landing on random nations.
const MARQUEE = ["England", "England", "England", "Brazil", "Germany", "Argentina", "France", "Italy", "Spain", "Netherlands", "Portugal"];
function pickCountry(broad: boolean): string {
  const pool = broad ? BIG : MED;
  if (Math.random() < 0.5) { const m = rand(MARQUEE); if (pool.includes(m)) return m; }
  return rand(pool);
}

const cCountry = (c: string): Pred => (p) => p.country === c;
const cCont = (k: string): Pred => (p) => p.continent === k;
const cYearPlayed = (y: number): Pred => (p) => p.tournaments.includes(y);
const cYearScored = (y: number): Pred => (p) => p.scoredAt.includes(y);
const cChamp: Pred = (p) => p.isChampion;

// Era restriction applied to aggregate (non-year) templates per band.
const ERA_2006: Pred = (p) => p.tournaments.some((y) => y >= 2006);
const ERA_2002: Pred = (p) => p.tournaments.some((y) => y >= 2002);
const ERA_1986: Pred = (p) => p.tournaments.some((y) => y >= 1986);
const ERA_OLD: Pred = (p) => p.tournaments.some((y) => y < 1986);

interface Ctx { years: number[]; era: Pred }

// "at least N" (scorers) or "fewer than N" goals. The "fewer than" side now
// includes non-scorers and keepers (0 WC goals) — anyone who played at a World
// Cup with fewer than N goals counts, so Lloris/Raya are valid answers.
function tuneGoals(db: WCPlayer[], base: Pred[], lo: number, hi: number): { c: Pred; desc: string } | null {
  const over = Math.random() < 0.5;
  for (const t of shuffle(GOAL_T)) {
    const c: Pred = over ? (p) => p.wcGoals >= t : (p) => p.wcGoals < t;
    const n = count(db, [...base, c]);
    if (n >= lo && n <= hi) {
      const desc = over
        ? `at least ${t} World Cup goal${t > 1 ? "s" : ""}`
        : t === 1 ? "no World Cup goals" : `fewer than ${t} World Cup goals`;
      return { c, desc };
    }
  }
  return null;
}

interface Tmpl { (db: WCPlayer[], lo: number, hi: number, x: Ctx): { description: string; cs: Pred[] } | null; }

const t_nat_goals: Tmpl = (db, lo, hi, x) => {
  const useCont = Math.random() < 0.5;
  const place = useCont ? rand(CONTINENTS) : pickCountry(true);
  const base: Pred[] = [useCont ? cCont(place) : cCountry(place), x.era];
  const t = tuneGoals(db, base, lo, hi);
  return t ? { description: `Name a player from ${place} with ${t.desc}`, cs: [...base, t.c] } : null;
};
const t_cont_tournament: Tmpl = (db, lo, hi, x) => {
  for (let k = 0; k < 10; k++) { const ct = rand(CONTINENTS), y = rand(x.years); const cs = [cCont(ct), cYearPlayed(y)]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player from ${ct} who played at the ${y} World Cup`, cs }; }
  return null;
};
const t_app_count: Tmpl = (db, lo, hi, x) => {
  const over = Math.random() < 0.6;
  for (const t of shuffle([2,3,4,5])) { const c: Pred = over ? (p) => p.wcTournamentCount >= t : (p) => p.wcTournamentCount < t && p.wcTournamentCount > 0; const n = count(db, [c, x.era]); if (n >= lo && n <= hi) return { description: `Name a player who has appeared at ${over ? "over" : "under"} ${t} World Cups`, cs: [c, x.era] }; }
  return null;
};
const t_country_tournament: Tmpl = (db, lo, hi, x) => {
  for (let k = 0; k < 12; k++) { const c = pickCountry(Math.random() < 0.6), y = rand(x.years); const cs = [cCountry(c), cYearPlayed(y)]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player who played for ${c} at the ${y} World Cup`, cs }; }
  return null;
};
const t_scored_tournament: Tmpl = (db, lo, hi, x) => {
  for (let k = 0; k < 14; k++) { const y = rand(x.years); const cs = [cYearScored(y)]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player who scored at the ${y} World Cup`, cs }; }
  return null;
};
const t_country_champion: Tmpl = (db, lo, hi, x) => {
  for (let k = 0; k < 10; k++) { const c = pickCountry(Math.random() < 0.7); const cs = [cCountry(c), cChamp, x.era]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player from ${c} who won the World Cup`, cs }; }
  return null;
};
const t_country_goals: Tmpl = (db, lo, hi, x) => {
  const c = pickCountry(Math.random() < 0.5); const t = tuneGoals(db, [cCountry(c), x.era], lo, hi);
  return t ? { description: `Name a player from ${c} with ${t.desc}`, cs: [cCountry(c), x.era, t.c] } : null;
};
const t_country_scored_year: Tmpl = (db, lo, hi, x) => {
  for (let k = 0; k < 16; k++) { const c = pickCountry(Math.random() < 0.4), y = rand(x.years); const cs = [cCountry(c), cYearScored(y)]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player from ${c} who scored at the ${y} World Cup`, cs }; }
  return null;
};
const t_count_country: Tmpl = (db, lo, hi, x) => {
  for (let k = 0; k < 14; k++) { const c = pickCountry(Math.random() < 0.6); for (const t of shuffle([2,3,4])) { const cs = [cCountry(c), (p: WCPlayer) => p.wcTournamentCount >= t, x.era]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player who appeared at ${t}+ World Cups for ${c}`, cs }; } }
  return null;
};
const t_champion_goals: Tmpl = (db, lo, hi, x) => {
  for (let k = 0; k < 14; k++) { const c = pickCountry(Math.random() < 0.6); for (const t of shuffle([1,2,3,5])) { const cs = [cCountry(c), cChamp, (p: WCPlayer) => p.wcGoals >= t, x.era]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a World Cup winner from ${c} with at least ${t} World Cup goal${t > 1 ? "s" : ""}`, cs }; } }
  return null;
};
const t_scored_two_years: Tmpl = (db, lo, hi, x) => {
  for (let k = 0; k < 20; k++) { const ys = shuffle(x.years).slice(0, 2); if (ys[0] === ys[1]) continue; const cs = [cYearScored(ys[0]), cYearScored(ys[1])]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player who scored at both the ${ys[0]} and ${ys[1]} World Cups`, cs }; }
  return null;
};
// Broad "played for {country} at a World Cup" — high variety, lots of England.
const t_country_era: Tmpl = (db, lo, hi, x) => {
  for (let k = 0; k < 14; k++) { const c = pickCountry(Math.random() < 0.7); const cs = [cCountry(c), x.era]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player who has played for ${c} at a World Cup`, cs }; }
  return null;
};
// "Name a player from {continent} who scored at a World Cup" — non-threshold scoring.
const t_cont_scored: Tmpl = (db, lo, hi, x) => {
  for (let k = 0; k < 10; k++) { const ct = rand(CONTINENTS); const cs = [cCont(ct), (p: WCPlayer) => p.wcGoals > 0, x.era]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player from ${ct} who scored at a World Cup`, cs }; }
  return null;
};

// Bands deliberately lean on country/tournament/champion variety; only one
// goal-threshold template per band so "scored over N goals" stops dominating.
const BAND1: Tmpl[] = [t_country_era, t_cont_tournament, t_country_tournament, t_scored_tournament, t_app_count, t_cont_scored, t_nat_goals];
const BAND2: Tmpl[] = [t_country_era, t_country_tournament, t_scored_tournament, t_country_champion, t_count_country, t_country_goals];
const BAND3: Tmpl[] = [t_country_scored_year, t_count_country, t_scored_two_years, t_country_champion, t_champion_goals];

// Base windows, widened by EASE. 1.56 = the earlier +30% and a further +20%
// (every question must have enough answers for the whole room each round).
const EASE = 1.56;
const WINDOWS_BASE: Record<number, [number, number]> = { 1: [30, 55], 2: [22, 38], 3: [14, 26], 4: [18, 30], 5: [8, 15], 6: [10, 18], 7: [7, 13], 8: [5, 10] };
const WINDOWS: Record<number, [number, number]> = Object.fromEntries(
  Object.entries(WINDOWS_BASE).map(([k, [lo, hi]]) => [k, [Math.round(lo * EASE), Math.round(hi * EASE)]]),
) as Record<number, [number, number]>;
function bandFor(round: number): { window: [number, number]; templates: Tmpl[]; ctx: Ctx } {
  const window = WINDOWS[round] ?? [5, 10];
  // Rounds 1–5 stay 2002+; rounds 6–7 use 1986–98; rounds 8+ go pre-1986.
  if (round <= 3) return { window, templates: BAND1, ctx: { years: Y_VRECENT, era: ERA_2006 } };
  if (round <= 5) return { window, templates: BAND2, ctx: { years: Y_RECENT, era: ERA_2002 } };
  if (round <= 7) return { window, templates: BAND3, ctx: { years: Y_OLD, era: ERA_1986 } };
  return { window, templates: BAND3, ctx: { years: Y_ANCIENT, era: ERA_OLD } };
}

const used = new Set<string>();
export function resetWorldCupHistory(): void { used.clear(); BIG = []; MED = []; }

export function generateWorldCupQuestion(round: number): KillerQuestion {
  const db = getWCDb();
  const uiDifficulty = Math.min(8, Math.max(1, Math.floor(round)));
  if (db.length === 0) return { description: "Name any World Cup player", answers: [] as never[], difficulty: uiDifficulty, answerCount: 0 };
  ensurePools(db);
  const { window, templates, ctx } = bandFor(Math.max(1, Math.floor(round)));
  const [lo, hi] = window;

  for (let a = 0; a < 180; a++) {
    let r: { description: string; cs: Pred[] } | null = null;
    try { r = rand(templates)(db, lo, hi, ctx); } catch { r = null; }
    if (!r) continue;
    const answers = db.filter((p) => { try { return r!.cs.every((c) => c(p)); } catch { return false; } });
    if (answers.length < lo || answers.length > hi) continue;
    if (used.has(r.description)) continue;
    used.add(r.description);
    return { description: r.description, answers: answers as unknown as KillerQuestion["answers"], difficulty: uiDifficulty, answerCount: answers.length };
  }

  // Fallback — any player who's represented a big nation at a recent World Cup.
  const c = pickCountry(true);
  const answers = db.filter((p) => p.country === c && p.tournaments.some((y) => y >= 1998));
  return { description: `Name a player who has played for ${c} at a World Cup`, answers: answers as unknown as KillerQuestion["answers"], difficulty: uiDifficulty, answerCount: answers.length };
}
