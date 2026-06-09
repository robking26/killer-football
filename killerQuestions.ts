import { Player, getDb, isEuropean, isSouthAmerican, isAfrican, isBritishOrIrish } from "./players";

export interface KillerQuestion {
  description: string;
  answers: Player[];
  difficulty: number; // 1-7, 1=easiest
  answerCount: number;
}

// ── Constraint primitives ────────────────────────────────────────────────────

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
  desc: nat === "English" ? "English" : nat === "French" ? "French" : nat,
  kind: "nationality",
});

const cEuropean = (): Constraint => ({
  test: isEuropean,
  desc: "European",
  kind: "continent",
});

const cSouthAmerican = (): Constraint => ({
  test: isSouthAmerican,
  desc: "South American",
  kind: "continent",
});

const cAfrican = (): Constraint => ({
  test: isAfrican,
  desc: "African",
  kind: "continent",
});

const cBritish = (): Constraint => ({
  test: isBritishOrIrish,
  desc: "British or Irish",
  kind: "continent",
});

const cGoalsMin = (n: number): Constraint => ({
  test: (p) => p.plGoals >= n,
  desc: `${n}+ PL goals`,
  kind: "goals",
});

const cAppsMin = (n: number): Constraint => ({
  test: (p) => p.plAppearances >= n,
  desc: `${n}+ PL appearances`,
  kind: "apps",
});

const cAssistsMin = (n: number): Constraint => ({
  test: (p) => p.plAssists >= n,
  desc: `${n}+ PL assists`,
  kind: "assists",
});

const cSeasonsMin = (n: number): Constraint => ({
  test: (p) => p.plSeasons >= n,
  desc: `${n}+ PL seasons`,
  kind: "seasons",
});

const cClub = (club: string): Constraint => ({
  test: (p) => p.clubs.includes(club),
  desc: `played for ${club}`,
  kind: "club",
});

const cRedsMin = (n: number): Constraint => ({
  test: (p) => p.plRedCards >= n,
  desc: `${n}+ red cards`,
  kind: "reds",
});

// ── Difficulty windows ───────────────────────────────────────────────────────
// Round 1-2: 25-35, Round 3-4: 18-25, Round 5-6: 12-18, Round 7+: 6-12, 8-ball: 2-5

export function getWindow(difficulty: number): [number, number] {
  if (difficulty <= 2) return [25, 35];
  if (difficulty <= 4) return [18, 25];
  if (difficulty <= 6) return [12, 18];
  if (difficulty <= 8) return [6, 12];
  return [2, 5]; // 8-ball / extreme
}

// ── Random helpers ───────────────────────────────────────────────────────────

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

// ── Natural language builder ─────────────────────────────────────────────────

function buildDesc(constraints: Constraint[]): string {
  const pos = constraints.find((c) => c.kind === "position");
  const others = constraints.filter((c) => c.kind !== "position");

  const role = pos ? pos.desc : "player";
  const qualifiers = others.map((c) => c.desc);

  if (qualifiers.length === 0) return `Name a Premier League ${role}`;
  if (qualifiers.length === 1) return `Name a ${qualifiers[0]} Premier League ${role}`;

  const last = qualifiers.pop()!;
  return `Name a ${qualifiers.join(", ")} Premier League ${role} with ${last}`;
}

// ── Recipe types ─────────────────────────────────────────────────────────────

type RecipeType =
  | "pos_apps"
  | "pos_goals"
  | "pos_assists"
  | "nationality_pos"
  | "continent_goals"
  | "continent_pos_goals"
  | "club_pos"
  | "club_goals"
  | "club_nationality"
  | "multi_club"
  | "seasons_pos"
  | "reds_continent"
  | "eight_ball_a"
  | "eight_ball_b"
  | "eight_ball_c";

const EASY_RECIPES: RecipeType[] = [
  "pos_apps", "pos_goals", "pos_assists", "nationality_pos", "continent_goals",
];

const MEDIUM_RECIPES: RecipeType[] = [
  "continent_pos_goals", "club_pos", "club_goals", "nationality_pos",
  "seasons_pos", "continent_goals",
];

const HARD_RECIPES: RecipeType[] = [
  "club_nationality", "multi_club", "club_goals", "continent_pos_goals",
  "reds_continent", "club_pos",
];

const EIGHT_BALL_RECIPES: RecipeType[] = [
  "eight_ball_a", "eight_ball_b", "eight_ball_c",
];

const POPULAR_CLUBS = [
  "Arsenal", "Chelsea", "Liverpool", "Manchester City", "Manchester United",
  "Tottenham Hotspur", "Newcastle United", "Aston Villa", "West Ham United",
  "Everton", "Leicester City", "Leeds United", "Blackburn Rovers",
];

// ── Core generator ───────────────────────────────────────────────────────────

export function generateQuestion(difficulty: number): KillerQuestion {
  const db = getDb();
  if (db.length === 0) return makeFallback(difficulty);

  const [minA, maxA] = getWindow(difficulty);
  const isEightBall = difficulty >= 9;

  const recipes = isEightBall
    ? EIGHT_BALL_RECIPES
    : difficulty <= 2
    ? EASY_RECIPES
    : difficulty <= 6
    ? MEDIUM_RECIPES
    : HARD_RECIPES;

  // Try up to 40 attempts to hit the window
  for (let attempt = 0; attempt < 40; attempt++) {
    const recipe = pick(recipes);
    const result = tryRecipe(recipe, db, minA, maxA, difficulty);
    if (result) return result;
  }

  return makeFallback(difficulty);
}

function tryRecipe(
  recipe: RecipeType,
  db: Player[],
  minA: number,
  maxA: number,
  difficulty: number
): KillerQuestion | null {
  let constraints: Constraint[] = [];

  const positions = ["GK", "DEF", "MID", "FWD"];
  const continentFns = [cEuropean, cSouthAmerican, cAfrican, cBritish];

  switch (recipe) {
    case "pos_apps": {
      const pos = pick(positions);
      const thresholds = [50, 80, 100, 150, 200, 250, 300];
      for (const t of shuffle(thresholds)) {
        const c = [cPosition(pos), cAppsMin(t)];
        const answers = db.filter((p) => c.every((x) => x.test(p)));
        if (answers.length >= minA && answers.length <= maxA) {
          return makeQ(c, answers, difficulty);
        }
      }
      break;
    }
    case "pos_goals": {
      const pos = pick(["MID", "FWD"]);
      for (const t of shuffle([5, 10, 15, 20, 30, 40, 50, 75, 100])) {
        const c = [cPosition(pos), cGoalsMin(t)];
        const answers = db.filter((p) => c.every((x) => x.test(p)));
        if (answers.length >= minA && answers.length <= maxA) return makeQ(c, answers, difficulty);
      }
      break;
    }
    case "pos_assists": {
      const pos = pick(["MID", "FWD", "DEF"]);
      for (const t of shuffle([5, 10, 15, 20, 30, 40, 50])) {
        const c = [cPosition(pos), cAssistsMin(t)];
        const answers = db.filter((p) => c.every((x) => x.test(p)));
        if (answers.length >= minA && answers.length <= maxA) return makeQ(c, answers, difficulty);
      }
      break;
    }
    case "nationality_pos": {
      const nats = ["English", "French", "Spanish", "German", "Dutch", "Brazilian", "Argentine", "Irish", "Welsh", "Scottish"];
      const nat = pick(nats);
      const pos = pick(positions);
      const c = [cNationality(nat), cPosition(pos)];
      const answers = db.filter((p) => c.every((x) => x.test(p)));
      if (answers.length >= minA && answers.length <= maxA) return makeQ(c, answers, difficulty);
      break;
    }
    case "continent_goals": {
      const contFn = pick(continentFns);
      for (const t of shuffle([5, 10, 15, 20, 25, 30, 40, 50])) {
        const c = [contFn(), cGoalsMin(t)];
        const answers = db.filter((p) => c.every((x) => x.test(p)));
        if (answers.length >= minA && answers.length <= maxA) return makeQ(c, answers, difficulty);
      }
      break;
    }
    case "continent_pos_goals": {
      const contFn = pick(continentFns);
      const pos = pick(["MID", "FWD"]);
      for (const t of shuffle([5, 10, 15, 20, 25, 30])) {
        const c = [contFn(), cPosition(pos), cGoalsMin(t)];
        const answers = db.filter((p) => c.every((x) => x.test(p)));
        if (answers.length >= minA && answers.length <= maxA) return makeQ(c, answers, difficulty);
      }
      break;
    }
    case "club_pos": {
      const club = pick(POPULAR_CLUBS);
      const pos = pick(positions);
      const c = [cClub(club), cPosition(pos)];
      const answers = db.filter((p) => c.every((x) => x.test(p)));
      if (answers.length >= minA && answers.length <= maxA) return makeQ(c, answers, difficulty);
      break;
    }
    case "club_goals": {
      const club = pick(POPULAR_CLUBS);
      for (const t of shuffle([5, 10, 15, 20, 25, 30])) {
        const c = [cClub(club), cGoalsMin(t)];
        const answers = db.filter((p) => c.every((x) => x.test(p)));
        if (answers.length >= minA && answers.length <= maxA) return makeQ(c, answers, difficulty);
      }
      break;
    }
    case "club_nationality": {
      const club = pick(POPULAR_CLUBS);
      const nats = ["English", "French", "Spanish", "Irish", "Welsh", "Scottish", "Dutch", "Brazilian"];
      const nat = pick(nats);
      const c = [cClub(club), cNationality(nat)];
      const answers = db.filter((p) => c.every((x) => x.test(p)));
      if (answers.length >= minA && answers.length <= maxA) return makeQ(c, answers, difficulty);
      break;
    }
    case "multi_club": {
      const clubs = shuffle(POPULAR_CLUBS).slice(0, 2);
      const pos = pick(positions);
      const c = [cClub(clubs[0]), cClub(clubs[1]), cPosition(pos)];
      const answers = db.filter((p) => c.every((x) => x.test(p)));
      if (answers.length >= minA && answers.length <= maxA) return makeQ(c, answers, difficulty);
      break;
    }
    case "seasons_pos": {
      const pos = pick(positions);
      for (const t of shuffle([3, 5, 7, 8, 10, 12])) {
        const c = [cPosition(pos), cSeasonsMin(t)];
        const answers = db.filter((p) => c.every((x) => x.test(p)));
        if (answers.length >= minA && answers.length <= maxA) return makeQ(c, answers, difficulty);
      }
      break;
    }
    case "reds_continent": {
      const contFn = pick(continentFns);
      for (const t of [2, 3, 4, 5]) {
        const c = [contFn(), cRedsMin(t)];
        const answers = db.filter((p) => c.every((x) => x.test(p)));
        if (answers.length >= minA && answers.length <= maxA) return makeQ(c, answers, difficulty);
      }
      break;
    }
    // 8-ball recipes — very hard
    case "eight_ball_a": {
      const clubs = shuffle(POPULAR_CLUBS).slice(0, 2);
      const contFn = pick(continentFns);
      const c = [cClub(clubs[0]), cClub(clubs[1]), contFn()];
      const answers = db.filter((p) => c.every((x) => x.test(p)));
      if (answers.length >= 2 && answers.length <= 5) return makeQ(c, answers, 9);
      break;
    }
    case "eight_ball_b": {
      const club = pick(POPULAR_CLUBS);
      const pos = pick(["MID", "FWD"]);
      for (const t of shuffle([30, 40, 50, 60, 75])) {
        const c = [cClub(club), cPosition(pos), cGoalsMin(t)];
        const answers = db.filter((p) => c.every((x) => x.test(p)));
        if (answers.length >= 2 && answers.length <= 5) return makeQ(c, answers, 9);
      }
      break;
    }
    case "eight_ball_c": {
      const clubs = shuffle(POPULAR_CLUBS).slice(0, 3);
      const c = clubs.map((cl) => cClub(cl));
      const answers = db.filter((p) => c.every((x) => x.test(p)));
      if (answers.length >= 2 && answers.length <= 5) return makeQ(c, answers, 9);
      break;
    }
  }

  return null;
}

function makeQ(constraints: Constraint[], answers: Player[], difficulty: number): KillerQuestion {
  return {
    description: buildDesc(constraints),
    answers,
    difficulty,
    answerCount: answers.length,
  };
}

function makeFallback(difficulty: number): KillerQuestion {
  const db = getDb();
  const [minA] = getWindow(difficulty);
  const threshold = Math.max(1, Math.floor(minA * 2));
  const answers = db.filter((p) => p.plAppearances >= threshold);
  return {
    description: `Name a player with ${threshold}+ Premier League appearances`,
    answers,
    difficulty,
    answerCount: answers.length,
  };
}

export function validateAnswer(question: KillerQuestion, input: string): boolean {
  const normalise = (s: string) =>
    s.toLowerCase().trim().replace(/[^a-z0-9 ]/g, "");
  const n = normalise(input);
  return question.answers.some((p) => normalise(p.name) === n);
}

export function getSampleAnswers(question: KillerQuestion, count = 5): string[] {
  return shuffle(question.answers)
    .slice(0, count)
    .map((p) => p.name);
}
