import { Player, getDb, isEuropean, isSouthAmerican, isAfrican, isBritishOrIrish } from "./players";

export interface KillerQuestion {
  description: string;
  answers: Player[];
  difficulty: number;
  answerCount: number;
}

// ── Constraint primitives — identical pattern to 147.football ─────────────────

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

const cEuropean    = (): Constraint => ({ test: isEuropean,       desc: "European",          kind: "continent" });
const cSouthAmerican = (): Constraint => ({ test: isSouthAmerican, desc: "South American",   kind: "continent" });
const cAfrican     = (): Constraint => ({ test: isAfrican,        desc: "African",           kind: "continent" });
const cBritish     = (): Constraint => ({ test: isBritishOrIrish, desc: "British or Irish",  kind: "continent" });

const cGoalsMin   = (n: number): Constraint => ({ test: (p) => p.plGoals       >= n, desc: `${n}+ PL goals`,       kind: "goals"   });
const cGoalsRange = (lo: number, hi: number): Constraint => ({ test: (p) => p.plGoals >= lo && p.plGoals < hi, desc: `${lo}–${hi-1} PL goals`, kind: "goals" });
const cAppsMin    = (n: number): Constraint => ({ test: (p) => p.plAppearances >= n, desc: `${n}+ PL appearances`, kind: "apps"    });
const cAppsRange  = (lo: number, hi: number): Constraint => ({ test: (p) => p.plAppearances >= lo && p.plAppearances < hi, desc: `${lo}–${hi-1} PL appearances`, kind: "apps" });
const cAssistsMin = (n: number): Constraint => ({ test: (p) => p.plAssists     >= n, desc: `${n}+ PL assists`,     kind: "assists" });
const cSeasonsMin = (n: number): Constraint => ({ test: (p) => p.plSeasons     >= n, desc: `${n}+ PL seasons`,     kind: "seasons" });
const cClub       = (club: string): Constraint => ({ test: (p) => p.clubs.includes(club), desc: club, kind: "club" });
const cRedsMin    = (n: number): Constraint => ({ test: (p) => p.plRedCards    >= n, desc: `${n}+ red cards`,      kind: "reds"    });
const cYellowsMin = (n: number): Constraint => ({ test: (p) => p.plYellowCards >= n, desc: `${n}+ yellow cards`,   kind: "yellows" });

// ── Difficulty windows (answer count targets per round tier) ──────────────────

export function getWindow(difficulty: number): [number, number] {
  if (difficulty <= 2) return [25, 40]; // Round 1-2 — easy
  if (difficulty <= 4) return [18, 28]; // Round 3-4
  if (difficulty <= 6) return [12, 20]; // Round 5-6
  return [6, 14];                        // Round 7+  — brutal
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ── Natural-language description — matches 147.football joinAnd pattern ────────

function joinAnd(parts: string[]): string {
  if (!parts.length) return "";
  if (parts.length === 1) return parts[0];
  return parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1];
}

function buildDescription(constraints: Constraint[]): string {
  const pos      = constraints.find(c => c.kind === "position");
  const clubs    = constraints.filter(c => c.kind === "club");
  const rest     = constraints.filter(c => c.kind !== "position" && c.kind !== "club");

  const role     = pos ? pos.desc : "Premier League player";
  const clubStr  = clubs.length  ? `who has played for ${joinAnd(clubs.map(c => c.desc))}` : "";
  const restStr  = rest.length   ? joinAnd(rest.map(c => c.desc)) : "";

  if (!clubStr && !restStr) return `Name a Premier League ${role}`;
  if (clubStr  && !restStr) return `Name a Premier League ${role} ${clubStr}`;
  if (!clubStr &&  restStr) return `Name a ${restStr} Premier League ${role}`;
  return `Name a ${restStr} Premier League ${role} ${clubStr}`;
}

// ── Static data ───────────────────────────────────────────────────────────────

const CLUBS = [
  "Arsenal","Chelsea","Liverpool","Manchester City","Manchester United",
  "Tottenham Hotspur","Newcastle United","Aston Villa","West Ham United",
  "Everton","Leicester City","Leeds United","Blackburn Rovers",
  "Sunderland","Middlesbrough","Bolton Wanderers","Southampton",
];

const NATIONALITIES = [
  "English","French","Spanish","German","Dutch","Brazilian","Argentine",
  "Irish","Welsh","Scottish","Portuguese","Italian","Belgian","Norwegian",
];

const POSITIONS: string[] = ["GK","DEF","MID","FWD"];
const CONTINENT_FNS  = [cEuropean, cSouthAmerican, cAfrican, cBritish];

// ── Tune a single numeric threshold to hit the target window ──────────────────
// This is the core of the 147 algorithm — try candidate values in random order
// until the answer pool lands inside [min, max].

function tune(
  base: Constraint[],
  db: Player[],
  candidates: number[],
  make: (n: number) => Constraint,
  min: number,
  max: number
): { constraints: Constraint[]; answers: Player[] } | null {
  for (const n of shuffle(candidates)) {
    const cs      = [...base, make(n)];
    const answers = db.filter(p => cs.every(c => c.test(p)));
    if (answers.length >= min && answers.length <= max) return { constraints: cs, answers };
  }
  return null;
}

// ── generateOne — picks a recipe and tunes it to the window ──────────────────

type Recipe =
  | "apps" | "apps_range"
  | "goals" | "goals_range"
  | "assists"
  | "nat_pos"
  | "continent_pos"
  | "continent_goals"
  | "continent_pos_goals"
  | "club_pos"
  | "club_goals"
  | "club_nat"
  | "multi_club"
  | "seasons_goals"
  | "reds"
  | "yellows_pos";

const EASY_RECIPES:   Recipe[] = ["apps","apps_range","goals","goals_range","assists","nat_pos","continent_goals"];
const MEDIUM_RECIPES: Recipe[] = ["nat_pos","continent_pos","continent_goals","club_pos","club_goals","seasons_goals","continent_pos_goals","goals_range"];
const HARD_RECIPES:   Recipe[] = ["club_nat","multi_club","club_goals","continent_pos_goals","reds","yellows_pos","seasons_goals","club_pos"];

function generateOne(difficulty: number): KillerQuestion | null {
  const db = getDb();
  if (!db.length) return null;

  const [min, max] = getWindow(difficulty);

  const pool = difficulty <= 2 ? EASY_RECIPES : difficulty <= 5 ? MEDIUM_RECIPES : HARD_RECIPES;
  const recipe: Recipe = pick(pool);

  let result: { constraints: Constraint[]; answers: Player[] } | null = null;

  switch (recipe) {
    case "apps":
      result = tune([], db, [250,300,350,400,450,500,550,600], cAppsMin, min, max);
      break;

    case "apps_range": {
      const ranges: [number,number][] = [[300,350],[350,400],[400,450],[450,550],[250,300],[500,650]];
      const [lo,hi] = pick(ranges);
      const answers = db.filter(p => cAppsRange(lo,hi).test(p));
      if (answers.length >= min && answers.length <= max) result = { constraints:[cAppsRange(lo,hi)], answers };
      break;
    }

    case "goals":
      result = tune([cPosition(pick(["MID","FWD"]))], db, [30,40,50,60,75,90,100,120], cGoalsMin, min, max);
      break;

    case "goals_range": {
      const ranges: [number,number][] = [[40,60],[50,75],[60,90],[75,110],[90,130],[100,160]];
      const [lo,hi] = pick(ranges);
      const pos = pick(["MID","FWD"] as const);
      const cs = [cPosition(pos), cGoalsRange(lo,hi)];
      const answers = db.filter(p => cs.every(c => c.test(p)));
      if (answers.length >= min && answers.length <= max) result = { constraints:cs, answers };
      break;
    }

    case "assists":
      result = tune([cPosition(pick(["MID","FWD","DEF"]))], db, [20,30,40,50,60,75,90], cAssistsMin, min, max);
      break;

    case "nat_pos": {
      const cs = [cNationality(pick(NATIONALITIES)), cPosition(pick(POSITIONS))];
      const answers = db.filter(p => cs.every(c => c.test(p)));
      if (answers.length >= min && answers.length <= max) result = { constraints:cs, answers };
      break;
    }

    case "continent_pos": {
      const cs = [pick(CONTINENT_FNS)(), cPosition(pick(POSITIONS))];
      const answers = db.filter(p => cs.every(c => c.test(p)));
      if (answers.length >= min && answers.length <= max) result = { constraints:cs, answers };
      break;
    }

    case "continent_goals":
      result = tune([pick(CONTINENT_FNS)()], db, [5,10,15,20,25,30,40,50], cGoalsMin, min, max);
      break;

    case "continent_pos_goals":
      result = tune([pick(CONTINENT_FNS)(), cPosition(pick(["MID","FWD"]))], db, [5,10,15,20,25,30], cGoalsMin, min, max);
      break;

    case "club_pos": {
      const cs = [cClub(pick(CLUBS)), cPosition(pick(POSITIONS))];
      const answers = db.filter(p => cs.every(c => c.test(p)));
      if (answers.length >= min && answers.length <= max) result = { constraints:cs, answers };
      break;
    }

    case "club_goals":
      result = tune([cClub(pick(CLUBS))], db, [5,10,15,20,25,30,40], cGoalsMin, min, max);
      break;

    case "club_nat": {
      const cs = [cClub(pick(CLUBS)), cNationality(pick(NATIONALITIES))];
      const answers = db.filter(p => cs.every(c => c.test(p)));
      if (answers.length >= min && answers.length <= max) result = { constraints:cs, answers };
      break;
    }

    case "multi_club": {
      const [c1,c2] = shuffle(CLUBS).slice(0,2);
      const cs = [cClub(c1), cClub(c2), cPosition(pick(POSITIONS))];
      const answers = db.filter(p => cs.every(c => c.test(p)));
      if (answers.length >= min && answers.length <= max) result = { constraints:cs, answers };
      break;
    }

    case "seasons_goals":
      result = tune([cSeasonsMin(pick([3,5,7,8,10]))], db, [5,10,15,20,30], cGoalsMin, min, max);
      break;

    case "reds":
      result = tune([pick(CONTINENT_FNS)()], db, [2,3,4,5], cRedsMin, min, max);
      break;

    case "yellows_pos":
      result = tune([cPosition(pick(POSITIONS))], db, [10,20,30,40,50,60], cYellowsMin, min, max);
      break;
  }

  if (!result) return null;
  return {
    description: buildDescription(result.constraints),
    answers:     result.answers,
    difficulty,
    answerCount: result.answers.length,
  };
}

// ── Public API ────────────────────────────────────────────────────────────────

export function generateQuestion(difficulty: number): KillerQuestion {
  const db = getDb();

  // 60 attempts — same as 147.football
  for (let i = 0; i < 60; i++) {
    const q = generateOne(difficulty);
    if (q) return q;
  }

  // Adaptive fallback — derive the apps threshold from the sorted distribution
  // so the answer count is guaranteed to land in the difficulty window.
  const [min, max] = getWindow(difficulty);
  const target     = Math.floor((min + max) / 2);
  const sorted     = [...db].sort((a, b) => b.plAppearances - a.plAppearances);
  const threshold  = Math.max(1, sorted[Math.min(target, sorted.length) - 1]?.plAppearances ?? 100);
  const answers    = db.filter(p => p.plAppearances >= threshold);
  return {
    description: `Name a player with ${threshold}+ Premier League appearances`,
    answers,
    difficulty,
    answerCount: answers.length,
  };
}

export function validateAnswer(q: KillerQuestion, input: string): boolean {
  const norm = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9 ]/g, "");
  const n = norm(input);
  return q.answers.some(p => norm(p.name) === n);
}

export function getSampleAnswers(q: KillerQuestion, count = 5): string[] {
  return shuffle(q.answers).slice(0, count).map(p => p.name);
}
