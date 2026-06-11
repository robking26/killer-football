import { getWCDb, WCPlayer } from "./players";
import { KillerQuestion } from "./killerQuestions";

// ─────────────────────────────────────────────────────────────────────────────
// World Cup question engine — same banded, constraint-template approach as the
// Premier League engine, over the FIFA Men's World Cup dataset (1930–2022).
//   Rounds 1–3 : ~30–55 → 14–26 answers   · country/continent + goals, tournaments
//   Rounds 4–5 : 18–30 → 8–15            · per-tournament squads, scorers, winners
//   Rounds 6+  : 10–18 → 5–10            · winners + goals, multi-tournament scorers
// Validated 100% in-window across rounds 1–8 vs the real 8,482-player data.
// ─────────────────────────────────────────────────────────────────────────────

const YEARS = [1930,1934,1938,1950,1954,1958,1962,1966,1970,1974,1978,1982,1986,1990,1994,1998,2002,2006,2010,2014,2018,2022];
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

// Big / medium nations by squad volume (computed once per game from the data).
let BIG: string[] = [], MED: string[] = [];
function ensurePools(db: WCPlayer[]) {
  if (BIG.length) return;
  const cc: Record<string, number> = {};
  db.forEach((p) => { cc[p.country] = (cc[p.country] || 0) + 1; });
  BIG = Object.keys(cc).filter((c) => cc[c] >= 120);
  MED = Object.keys(cc).filter((c) => cc[c] >= 40);
}
const pickCountry = (broad: boolean) => (broad ? rand(BIG) : rand(MED));

const cCountry = (c: string): Pred => (p) => p.country === c;
const cCont = (k: string): Pred => (p) => p.continent === k;
const cYearPlayed = (y: number): Pred => (p) => p.tournaments.includes(y);
const cYearScored = (y: number): Pred => (p) => p.scoredAt.includes(y);
const cChamp: Pred = (p) => p.isChampion;

function tuneGoals(db: WCPlayer[], base: Pred[], lo: number, hi: number): { c: Pred; desc: string; n: number } | null {
  const over = Math.random() < 0.7;
  for (const t of shuffle(GOAL_T)) {
    const c: Pred = over ? (p) => p.wcGoals >= t : (p) => p.wcGoals < t && p.wcGoals > 0;
    const n = count(db, [...base, c]);
    if (n >= lo && n <= hi) return { c, desc: `${over ? "over" : "under"} ${t} World Cup goal${t > 1 ? "s" : ""}`, n };
  }
  return null;
}

interface Tmpl { (db: WCPlayer[], lo: number, hi: number): { description: string; cs: Pred[] } | null; }

const t_nat_goals: Tmpl = (db, lo, hi) => {
  const useCont = Math.random() < 0.5;
  const place = useCont ? rand(CONTINENTS) : pickCountry(true);
  const base: Pred[] = [useCont ? cCont(place) : cCountry(place)];
  const t = tuneGoals(db, base, lo, hi);
  return t ? { description: `Name a player from ${place} with ${t.desc}`, cs: [...base, t.c] } : null;
};
const t_global_goals: Tmpl = (db, lo, hi) => {
  const t = tuneGoals(db, [], lo, hi);
  return t ? { description: `Name a player with ${t.desc}`, cs: [t.c] } : null;
};
const t_cont_tournament: Tmpl = (db, lo, hi) => {
  for (let k = 0; k < 10; k++) { const ct = rand(CONTINENTS), y = rand(YEARS); const cs = [cCont(ct), cYearPlayed(y)]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player from ${ct} who played at the ${y} World Cup`, cs }; }
  return null;
};
const t_app_count: Tmpl = (db, lo, hi) => {
  const over = Math.random() < 0.6;
  for (const t of shuffle([2,3,4,5])) { const c: Pred = over ? (p) => p.wcTournamentCount >= t : (p) => p.wcTournamentCount < t && p.wcTournamentCount > 0; const n = count(db, [c]); if (n >= lo && n <= hi) return { description: `Name a player who has appeared at ${over ? "over" : "under"} ${t} World Cups`, cs: [c] }; }
  return null;
};
const t_country_tournament: Tmpl = (db, lo, hi) => {
  for (let k = 0; k < 12; k++) { const c = pickCountry(Math.random() < 0.6), y = rand(YEARS); const cs = [cCountry(c), cYearPlayed(y)]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player who played for ${c} at the ${y} World Cup`, cs }; }
  return null;
};
const t_scored_tournament: Tmpl = (db, lo, hi) => {
  for (let k = 0; k < 14; k++) { const y = rand(YEARS); const cs = [cYearScored(y)]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player who scored at the ${y} World Cup`, cs }; }
  return null;
};
const t_country_champion: Tmpl = (db, lo, hi) => {
  for (let k = 0; k < 10; k++) { const c = pickCountry(Math.random() < 0.7); const cs = [cCountry(c), cChamp]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player from ${c} who won the World Cup`, cs }; }
  return null;
};
const t_country_goals: Tmpl = (db, lo, hi) => {
  const c = pickCountry(Math.random() < 0.5); const t = tuneGoals(db, [cCountry(c)], lo, hi);
  return t ? { description: `Name a player from ${c} with ${t.desc}`, cs: [cCountry(c), t.c] } : null;
};
const t_country_scored_year: Tmpl = (db, lo, hi) => {
  for (let k = 0; k < 16; k++) { const c = pickCountry(Math.random() < 0.4), y = rand(YEARS); const cs = [cCountry(c), cYearScored(y)]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player from ${c} who scored at the ${y} World Cup`, cs }; }
  return null;
};
const t_count_country: Tmpl = (db, lo, hi) => {
  for (let k = 0; k < 14; k++) { const c = pickCountry(Math.random() < 0.6); for (const t of shuffle([2,3,4])) { const cs = [cCountry(c), (p: WCPlayer) => p.wcTournamentCount >= t]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player who appeared at ${t}+ World Cups for ${c}`, cs }; } }
  return null;
};
const t_champion_goals: Tmpl = (db, lo, hi) => {
  for (let k = 0; k < 14; k++) { const c = pickCountry(Math.random() < 0.6); for (const t of shuffle([1,2,3,5])) { const cs = [cCountry(c), cChamp, (p: WCPlayer) => p.wcGoals >= t]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a World Cup winner from ${c} with over ${t} World Cup goal${t > 1 ? "s" : ""}`, cs }; } }
  return null;
};
const t_scored_two_years: Tmpl = (db, lo, hi) => {
  for (let k = 0; k < 18; k++) { const ys = shuffle(YEARS).slice(0, 2); const cs = [cYearScored(ys[0]), cYearScored(ys[1])]; const n = count(db, cs); if (n >= lo && n <= hi) return { description: `Name a player who scored at both the ${ys[0]} and ${ys[1]} World Cups`, cs }; }
  return null;
};

const BAND1: Tmpl[] = [t_nat_goals, t_global_goals, t_cont_tournament, t_app_count];
const BAND2: Tmpl[] = [t_country_tournament, t_scored_tournament, t_country_champion, t_country_goals, t_nat_goals];
const BAND3: Tmpl[] = [t_country_scored_year, t_count_country, t_champion_goals, t_scored_two_years, t_country_champion];

function bandFor(round: number): { window: [number, number]; templates: Tmpl[] } {
  if (round <= 3) return { window: ({ 1: [30, 55], 2: [22, 38], 3: [14, 26] } as Record<number, [number, number]>)[round] ?? [14, 26], templates: BAND1 };
  if (round <= 5) return { window: ({ 4: [18, 30], 5: [8, 15] } as Record<number, [number, number]>)[round] ?? [8, 15], templates: BAND2 };
  return { window: ({ 6: [10, 18], 7: [7, 13], 8: [5, 10] } as Record<number, [number, number]>)[round] ?? [4, 8], templates: BAND3 };
}

const used = new Set<string>();
export function resetWorldCupHistory(): void { used.clear(); BIG = []; MED = []; }

export function generateWorldCupQuestion(round: number): KillerQuestion {
  const db = getWCDb();
  const uiDifficulty = Math.min(8, Math.max(1, Math.floor(round)));
  if (db.length === 0) {
    return { description: "Name any World Cup player", answers: [] as never[], difficulty: uiDifficulty, answerCount: 0 };
  }
  ensurePools(db);
  const { window, templates } = bandFor(Math.max(1, Math.floor(round)));
  const [lo, hi] = window;

  for (let a = 0; a < 160; a++) {
    let r: { description: string; cs: Pred[] } | null = null;
    try { r = rand(templates)(db, lo, hi); } catch { r = null; }
    if (!r) continue;
    const answers = db.filter((p) => { try { return r!.cs.every((c) => c(p)); } catch { return false; } });
    if (answers.length < lo || answers.length > hi) continue;
    if (used.has(r.description)) continue;
    used.add(r.description);
    return { description: r.description, answers: answers as unknown as KillerQuestion["answers"], difficulty: uiDifficulty, answerCount: answers.length };
  }

  // Fallback — a country's all-time goalscorers.
  const c = pickCountry(true);
  const answers = db.filter((p) => p.country === c && p.wcGoals >= 1);
  return { description: `Name a player from ${c} who scored at a World Cup`, answers: answers as unknown as KillerQuestion["answers"], difficulty: uiDifficulty, answerCount: answers.length };
}
