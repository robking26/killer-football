import { Player, getDb, isEuropean, isSouthAmerican, isAfrican, isBritishOrIrish } from "./players";

export interface KillerQuestion {
  description: string;
  answers: Player[];
  difficulty: number;
  answerCount: number;
}

// ── Constraint primitives (matching 147.football engine) ─────────────────────

interface Constraint {
  test: (p: Player) => boolean;
  desc: string;
  kind: string;
}

const cPosition = (pos: string): Constraint => ({
  test: (p) => p.position === pos,
  desc: pos === "GK" ? "goalkeeper" : pos === "DEF" ? "defender" : pos === "MID" ? "midfielder" : "striker",
  kind: "position",
});

const cNationality = (nat: string): Constraint => ({
  test: (p) => p.nationality === nat,
  desc: nat,
  kind: "nationality",
});

const cEuropean = (): Constraint => ({ test: isEuropean, desc: "European", kind: "continent" });
const cSouthAmerican = (): Constraint => ({ test: isSouthAmerican, desc: "South American", kind: "continent" });
const cAfrican = (): Constraint => ({ test: isAfrican, desc: "African", kind: "continent" });
const cBritish = (): Constraint => ({ test: isBritishOrIrish, desc: "British or Irish", kind: "continent" });

const cGoalsMin = (n: number): Constraint => ({ test: (p) => p.plGoals >= n, desc: `${n}+ PL goals`, kind: "goals" });
const cGoalsRange = (min: number, max: number): Constraint => ({ test: (p) => p.plGoals >= min && p.plGoals < max, desc: `${min}–${max - 1} PL goals`, kind: "goals" });
const cAppsMin = (n: number): Constraint => ({ test: (p) => p.plAppearances >= n, desc: `${n}+ PL appearances`, kind: "apps" });
const cAppsRange = (min: number, max: number): Constraint => ({ test: (p) => p.plAppearances >= min && p.plAppearances < max, desc: `${min}–${max - 1} PL appearances`, kind: "apps" });
const cAssistsMin = (n: number): Constraint => ({ test: (p) => p.plAssists >= n, desc: `${n}+ PL assists`, kind: "assists" });
const cSeasonsMin = (n: number): Constraint => ({ test: (p) => p.plSeasons >= n, desc: `${n}+ PL seasons`, kind: "seasons" });
const cClub = (club: string): Constraint => ({ test: (p) => p.clubs.includes(club), desc: `played for ${club}`, kind: "club" });
const cRedsMin = (n: number): Constraint => ({ test: (p) => p.plRedCards >= n, desc: `${n}+ red cards`, kind: "reds" });
const cYellowsMin = (n: number): Constraint => ({ test: (p) => p.plYellowCards >= n, desc: `${n}+ yellow cards`, kind: "yellows" });

// ── Difficulty windows ────────────────────────────────────────────────────────
// Round 1-2: easy (25-35), scaling to brutal (6-12) by round 7+

export function getWindow(difficulty: number): [number, number] {
  if (difficulty <= 2) return [25, 35];
  if (difficulty <= 4) return [18, 25];
  if (difficulty <= 6) return [12, 18];
  if (difficulty <= 8) return [6, 12];
  return [2, 5]; // 8-ball
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ── Natural language description (matching 147.football joinAnd pattern) ──────

function joinAnd(parts: string[]): string {
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0];
  return parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1];
}

function buildDescription(constraints: Constraint[]): string {
  const pos = constraints.find((c) => c.kind === "position");
  const clubs = constraints.filter((c) => c.kind === "club");
  const others = constraints.filter((c) => c.kind !== "position" && c.kind !== "club");

  const role = pos ? pos.desc : "Premier League player";
  const clubPart = clubs.length > 0 ? `who has played for ${joinAnd(clubs.map(c => c.desc.replace("played for ", "")))}` : "";
  const otherPart = others.length > 0 ? joinAnd(others.map(c => c.desc)) : "";

  if (!clubPart && !otherPart) return `Name a Premier League ${role}`;
  if (clubPart && !otherPart) return `Name a Premier League ${role} ${clubPart}`;
  if (!clubPart && otherPart) return `Name a ${otherPart} Premier League ${role}`;
  return `Name a ${otherPart} Premier League ${role} ${clubPart}`;
}

// ── Popular clubs ─────────────────────────────────────────────────────────────

const POPULAR_CLUBS = [
  "Arsenal", "Chelsea", "Liverpool", "Manchester City", "Manchester United",
  "Tottenham Hotspur", "Newcastle United", "Aston Villa", "West Ham United",
  "Everton", "Leicester City", "Leeds United", "Blackburn Rovers",
  "Sunderland", "Middlesbrough", "Bolton Wanderers", "Southampton",
];

const NATIONALITIES = [
  "English", "French", "Spanish", "German", "Dutch", "Brazilian", "Argentine",
  "Irish", "Welsh", "Scottish", "Portuguese", "Italian", "Belgian",
];

const POSITIONS = ["GK", "DEF", "MID", "FWD"];
const CONTINENT_FNS = [cEuropean, cSouthAmerican, cAfrican, cBritish];

// ── Tune a numeric threshold to hit target window ─────────────────────────────

function tuneThreshold(
  db: Player[],
  baseConstraints: Constraint[],
  thresholds: number[],
  makeConstraint: (t: number) => Constraint,
  min: number,
  max: number
): { constraints: Constraint[]; answers: Player[] } | null {
  for (const t of shuffle(thresholds)) {
    const c = [...baseConstraints, makeConstraint(t)];
    const answers = db.filter((p) => c.every((x) => x.test(p)));
    if (answers.length >= min && answers.length <= max) {
      return { constraints: c, answers };
    }
  }
  return null;
}

// ── Core question generator ───────────────────────────────────────────────────

export function generateQuestion(difficulty: number): KillerQuestion {
  const db = getDb();
  if (db.length === 0) return makeFallback(difficulty);

  const [min, max] = getWindow(difficulty);

  // Try up to 60 attempts (matching 147.football approach)
  for (let attempt = 0; attempt < 60; attempt++) {
    const result = tryGenerate(db, min, max, difficulty);
    if (result) return result;
  }

  return makeFallback(difficulty);
}

function tryGenerate(db: Player[], min: number, max: number, difficulty: number): KillerQuestion | null {
  // Recipe pool scales with difficulty — more complex combos for harder tiers
  type Recipe = "apps" | "goals" | "assists" | "nat_pos" | "continent_pos" |
    "continent_goals" | "club_pos" | "club_goals" | "club_nat" |
    "continent_pos_goals" | "multi_club" | "seasons_goals" | "reds" |
    "goals_range" | "apps_range" | "yellows_pos";

  const easyRecipes: Recipe[] = ["apps", "goals", "assists", "nat_pos", "continent_goals", "goals_range", "apps_range"];
  const medRecipes: Recipe[] = ["nat_pos", "continent_pos", "continent_goals", "club_pos", "club_goals", "seasons_goals", "continent_pos_goals", "goals_range"];
  const hardRecipes: Recipe[] = ["club_nat", "multi_club", "club_goals", "continent_pos_goals", "reds", "yellows_pos", "seasons_goals"];

  const recipes = difficulty <= 2 ? easyRecipes : difficulty <= 5 ? medRecipes : hardRecipes;
  const recipe: Recipe = pick(recipes);

  switch (recipe) {
    case "apps": {
      const thresholds = [30, 50, 80, 100, 120, 150, 200, 250, 300, 350];
      const r = tuneThreshold(db, [], thresholds, cAppsMin, min, max);
      if (r) return makeQ(r.constraints, r.answers, difficulty);
      break;
    }
    case "apps_range": {
      const ranges: [number, number][] = [[50,100],[100,150],[150,200],[200,300],[30,80],[80,120]];
      const [lo, hi] = pick(ranges);
      const c = [cAppsRange(lo, hi)];
      const answers = db.filter(p => c.every(x => x.test(p)));
      if (answers.length >= min && answers.length <= max) return makeQ(c, answers, difficulty);
      break;
    }
    case "goals": {
      const pos = pick(["MID", "FWD"]);
      const thresholds = [5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 120];
      const r = tuneThreshold(db, [cPosition(pos)], thresholds, cGoalsMin, min, max);
      if (r) return makeQ(r.constraints, r.answers, difficulty);
      break;
    }
    case "goals_range": {
      const ranges: [number, number][] = [[5,15],[10,20],[15,30],[20,40],[30,60],[50,100]];
      const [lo, hi] = pick(ranges);
      const pos = pick(["MID", "FWD"]);
      const c = [cPosition(pos), cGoalsRange(lo, hi)];
      const answers = db.filter(p => c.every(x => x.test(p)));
      if (answers.length >= min && answers.length <= max) return makeQ(c, answers, difficulty);
      break;
    }
    case "assists": {
      const pos = pick(["MID", "FWD", "DEF"]);
      const thresholds = [5, 10, 15, 20, 25, 30, 40, 50];
      const r = tuneThreshold(db, [cPosition(pos)], thresholds, cAssistsMin, min, max);
      if (r) return makeQ(r.constraints, r.answers, difficulty);
      break;
    }
    case "nat_pos": {
      const nat = pick(NATIONALITIES);
      const pos = pick(POSITIONS);
      const c = [cNationality(nat), cPosition(pos)];
      const answers = db.filter(p => c.every(x => x.test(p)));
      if (answers.length >= min && answers.length <= max) return makeQ(c, answers, difficulty);
      break;
    }
    case "continent_pos": {
      const contFn = pick(CONTINENT_FNS);
      const pos = pick(POSITIONS);
      const c = [contFn(), cPosition(pos)];
      const answers = db.filter(p => c.every(x => x.test(p)));
      if (answers.length >= min && answers.length <= max) return makeQ(c, answers, difficulty);
      break;
    }
    case "continent_goals": {
      const contFn = pick(CONTINENT_FNS);
      const thresholds = [5, 10, 15, 20, 25, 30, 40, 50];
      const r = tuneThreshold(db, [contFn()], thresholds, cGoalsMin, min, max);
      if (r) return makeQ(r.constraints, r.answers, difficulty);
      break;
    }
    case "continent_pos_goals": {
      const contFn = pick(CONTINENT_FNS);
      const pos = pick(["MID", "FWD"]);
      const thresholds = [5, 10, 15, 20, 25, 30];
      const r = tuneThreshold(db, [contFn(), cPosition(pos)], thresholds, cGoalsMin, min, max);
      if (r) return makeQ(r.constraints, r.answers, difficulty);
      break;
    }
    case "club_pos": {
      const club = pick(POPULAR_CLUBS);
      const pos = pick(POSITIONS);
      const c = [cClub(club), cPosition(pos)];
      const answers = db.filter(p => c.every(x => x.test(p)));
      if (answers.length >= min && answers.length <= max) return makeQ(c, answers, difficulty);
      break;
    }
    case "club_goals": {
      const club = pick(POPULAR_CLUBS);
      const thresholds = [5, 10, 15, 20, 25, 30, 40];
      const r = tuneThreshold(db, [cClub(club)], thresholds, cGoalsMin, min, max);
      if (r) return makeQ(r.constraints, r.answers, difficulty);
      break;
    }
    case "club_nat": {
      const club = pick(POPULAR_CLUBS);
      const nat = pick(NATIONALITIES);
      const c = [cClub(club), cNationality(nat)];
      const answers = db.filter(p => c.every(x => x.test(p)));
      if (answers.length >= min && answers.length <= max) return makeQ(c, answers, difficulty);
      break;
    }
    case "multi_club": {
      const clubs = shuffle(POPULAR_CLUBS).slice(0, 2);
      const pos = pick(POSITIONS);
      const c = [cClub(clubs[0]), cClub(clubs[1]), cPosition(pos)];
      const answers = db.filter(p => c.every(x => x.test(p)));
      if (answers.length >= min && answers.length <= max) return makeQ(c, answers, difficulty);
      break;
    }
    case "seasons_goals": {
      const thresholdsSeas = [3, 5, 7, 8, 10];
      const thresholdsGoals = [5, 10, 15, 20, 30];
      const s = pick(thresholdsSeas);
      const r = tuneThreshold(db, [cSeasonsMin(s)], thresholdsGoals, cGoalsMin, min, max);
      if (r) return makeQ(r.constraints, r.answers, difficulty);
      break;
    }
    case "reds": {
      const contFn = pick(CONTINENT_FNS);
      const thresholds = [2, 3, 4, 5];
      const r = tuneThreshold(db, [contFn()], thresholds, cRedsMin, min, max);
      if (r) return makeQ(r.constraints, r.answers, difficulty);
      break;
    }
    case "yellows_pos": {
      const pos = pick(POSITIONS);
      const thresholds = [10, 20, 30, 40, 50, 60];
      const r = tuneThreshold(db, [cPosition(pos)], thresholds, cYellowsMin, min, max);
      if (r) return makeQ(r.constraints, r.answers, difficulty);
      break;
    }
  }
  return null;
}

function makeQ(constraints: Constraint[], answers: Player[], difficulty: number): KillerQuestion {
  return {
    description: buildDescription(constraints),
    answers,
    difficulty,
    answerCount: answers.length,
  };
}

function makeFallback(difficulty: number): KillerQuestion {
  const db = getDb();
  const [min] = getWindow(difficulty);
  const threshold = Math.max(1, min * 2);
  const answers = db.filter((p) => p.plAppearances >= threshold);
  return {
    description: `Name a player with ${threshold}+ Premier League appearances`,
    answers,
    difficulty,
    answerCount: answers.length,
  };
}

// ── Validation & sampling ─────────────────────────────────────────────────────

export function validateAnswer(question: KillerQuestion, input: string): boolean {
  const norm = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9 ]/g, "");
  const n = norm(input);
  return question.answers.some((p) => norm(p.name) === n);
}

export function getSampleAnswers(question: KillerQuestion, count = 5): string[] {
  const a = [...question.answers];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, count).map((p) => p.name);
}
