import { Player, getDb } from "./players";

// ─────────────────────────────────────────────────────────────────────────────
// Question engine — ported from 147.football. Builds questions from constraint
// templates with a difficulty curve that ramps from question 1 upward. In 147 a
// "break" is 36 questions (phase 1: Q1–20 easy → phase 3: Q31–36 brutal); here
// the game is open-ended (each turn is a question), so we map the global
// question index onto the same curve and clamp beyond 36 so it stays brutal.
// ─────────────────────────────────────────────────────────────────────────────

export interface KillerQuestion {
  description: string;
  answers: Player[];   // materialised on the host (clients receive an empty list)
  difficulty: number;  // 1–8, derived for the UI strip
  answerCount: number;
}

const num = (v: unknown): number => {
  const n = typeof v === "string" ? parseFloat(v) : (v as number);
  return Number.isFinite(n) ? n : 0;
};

// Strip diacritics for forgiving name matching: "Ødegaard" → "odegaard"
function normalise(s: string): string {
  return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/ø/g, "o").replace(/æ/g, "ae").replace(/å/g, "a")
    .replace(/ð/g, "d").replace(/þ/g, "th").replace(/ß/g, "ss")
    .replace(/ł/g, "l").replace(/đ/g, "d").replace(/ħ/g, "h")
    .replace(/[^a-z0-9 ]/g, "").trim();
}

// ─── Continental groupings ─────────────────────────────────────────────────────
const EUROPEAN = new Set(["English","Scottish","Welsh","Irish","Northern Irish","French","German",
  "Spanish","Italian","Dutch","Portuguese","Belgian","Danish","Swedish","Norwegian","Finnish",
  "Polish","Czech","Croatian","Serbian","Greek","Austrian","Swiss","Romanian","Bulgarian",
  "Hungarian","Slovak","Slovenian","Icelandic","Ukrainian","Russian","Albanian","Bosnian",
  "Montenegrin","Macedonian","Turkish","Georgian","Armenian","Estonian","Latvian","Lithuanian",
  "Belarusian","Kosovar","Cypriot","Luxembourgish","Faroese"]);
const AFRICAN = new Set(["Nigerian","Ghanaian","Senegalese","Cote d'Ivoire","Ivorian","Cameroonian","Moroccan",
  "Egyptian","Algerian","Tunisian","Malian","Togolese","Gabonese","South African","Zimbabwean",
  "Congolese","Angolan","Zambian","Kenyan","Liberian","Sierra Leonean","Guinean","Burkinabe",
  "Beninese","Rwandan","Tanzanian","Ugandan","Mozambican","Malawian","Sudanese"]);
const SOUTH_AMERICAN = new Set(["Brazilian","Argentine","Uruguayan","Colombian","Chilean","Peruvian",
  "Ecuadorian","Paraguayan","Bolivian","Venezuelan"]);
const BRITISH = new Set(["English","Scottish","Welsh","Irish","Northern Irish"]);

const CONTINENTS: { label: string; set: Set<string> }[] = [
  { label: "European", set: EUROPEAN },
  { label: "African", set: AFRICAN },
  { label: "South American", set: SOUTH_AMERICAN },
  { label: "British or Irish", set: BRITISH },
];

const POS_LABEL: Record<string, string> = { GK: "goalkeeper", DEF: "defender", MID: "midfielder", FWD: "forward" };

// ─── Club tiers ────────────────────────────────────────────────────────────────
const CLUBS_TIER1 = [
  "Arsenal","Chelsea","Manchester United","Manchester City","Liverpool","Tottenham Hotspur",
  "Everton","Newcastle United","Aston Villa","West Ham United","Leeds United",
  "Blackburn Rovers","Leicester City","Sunderland","Middlesbrough",
  "Bolton Wanderers","Fulham","Southampton","West Bromwich Albion",
];
const CLUBS_TIER2 = [
  "Crystal Palace","Birmingham City","Portsmouth","Stoke City",
  "Wolverhampton Wanderers","Charlton Athletic","Norwich City","Watford",
  "Burnley","Swansea City","Wigan Athletic","Hull City",
  "Queens Park Rangers","Nottingham Forest",
];
const CLUBS_TIER3 = [
  "Ipswich Town","Derby County","Coventry City","Sheffield United",
  "Sheffield Wednesday","Wimbledon","Bradford City","Barnsley",
  "Oldham Athletic","Swindon Town","Reading","Huddersfield Town",
];

function pickClub(complexity: number): string {
  const roll = Math.random();
  if (complexity <= 2) return roll < 0.90 ? rand(CLUBS_TIER1) : rand(CLUBS_TIER2);
  if (complexity === 3) return roll < 0.70 ? rand(CLUBS_TIER1) : roll < 0.95 ? rand(CLUBS_TIER2) : rand(CLUBS_TIER3);
  return roll < 0.55 ? rand(CLUBS_TIER1) : roll < 0.85 ? rand(CLUBS_TIER2) : rand(CLUBS_TIER3);
}

function rand<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const clubsOf = (p: Player): string[] => (Array.isArray(p.clubs) ? p.clubs : []);

interface Constraint {
  test: (p: Player) => boolean;
  desc: string;
  kind: string;
}

function cNationality(): Constraint {
  const nat = rand(["English","Scottish","Welsh","Irish","French","Spanish","Dutch","Italian",
    "German","Portuguese","Belgian","Brazilian","Argentine","Norwegian","Swedish","Danish",
    "Nigerian","Ghanaian","Australian","American"]);
  return { test: p => p.nationality === nat, desc: nat, kind: "nat" };
}
function cContinent(): Constraint {
  const c = rand(CONTINENTS);
  return { test: p => c.set.has(p.nationality), desc: c.label, kind: "nat" };
}
function cPosition(): Constraint {
  const pos = rand(["GK","DEF","MID","FWD"]);
  return { test: p => p.position === pos, desc: POS_LABEL[pos], kind: "pos" };
}
function cClub(club: string): Constraint {
  return { test: p => clubsOf(p).includes(club), desc: club, kind: `club_${club}` };
}

type StatKey = "goals" | "apps" | "assists" | "yellows" | "reds";
const STAT_GET: Record<StatKey, (p: Player) => number> = {
  goals: p => num(p.plGoals), apps: p => num(p.plAppearances),
  assists: p => num(p.plAssists), yellows: p => num(p.plYellowCards), reds: p => num(p.plRedCards),
};
const STAT_LABEL: Record<StatKey, string> = {
  goals: "PL goals", apps: "PL appearances", assists: "PL assists",
  yellows: "PL yellow cards", reds: "PL red cards",
};
const STAT_CANDIDATES: Record<StatKey, number[]> = {
  goals:   [5,10,15,20,30,40,50,60,75,90,100,120,150,180,200],
  apps:    [25,50,75,100,150,200,250,300,350,400,450,500,550],
  assists: [5,10,15,20,30,40,50,60,75,90,100],
  yellows: [5,10,20,30,40,50,60,75,90],
  reds:    [1,2,3,4,5,6,8],
};

function countMatches(players: Player[], constraints: Constraint[]): number {
  let n = 0;
  for (const p of players) {
    let ok = true;
    for (const c of constraints) { try { if (!c.test(p)) { ok = false; break; } } catch { ok = false; break; } }
    if (ok) n++;
  }
  return n;
}

type Template = "nat_stat" | "continent_stat" | "pos_stat" | "nat_club" | "continent_club"
  | "stat_club" | "two_clubs" | "nat_two_clubs" | "continent_two_clubs"
  | "stat_club_between" | "two_stat_club" | "three_clubs";

const PHASE1_TEMPLATES: Template[] = ["nat_stat","nat_stat","continent_stat","continent_stat","pos_stat","pos_stat","nat_stat","continent_stat","stat_club"];
const PHASE2_TEMPLATES: Template[] = ["nat_stat","continent_stat","stat_club","stat_club","two_clubs","nat_two_clubs","continent_two_clubs","stat_club_between","two_stat_club","nat_club"];
const PHASE3_TEMPLATES: Template[] = ["two_stat_club","stat_club_between","nat_two_clubs","continent_two_clubs","three_clubs","stat_club"];

interface TemplateResult { constraints: Constraint[]; description: string; }

function tryTemplate(
  template: Template,
  players: Player[],
  window: [number, number],
  complexity: number,
  phase: 1 | 2 | 3,
): TemplateResult | null {
  const [lo, hi] = window;
  const mid = (lo + hi) / 2;

  function tuneStatOver(stat: StatKey, baseConstraints: Constraint[]): { c: Constraint; count: number } | null {
    let best: { c: Constraint; count: number } | null = null;
    const useBetween = phase >= 2 && Math.random() < 0.28;
    for (const v of shuffle(STAT_CANDIDATES[stat])) {
      let c: Constraint;
      if (useBetween) {
        const idx = STAT_CANDIDATES[stat].indexOf(v);
        const hiV = STAT_CANDIDATES[stat][Math.min(idx + 2, STAT_CANDIDATES[stat].length - 1)];
        c = hiV > v
          ? { test: p => { const x = STAT_GET[stat](p); return x >= v && x <= hiV; }, desc: `between ${v} and ${hiV} ${STAT_LABEL[stat]}`, kind: stat }
          : { test: p => STAT_GET[stat](p) >= v, desc: `over ${v} ${STAT_LABEL[stat]}`, kind: stat };
      } else {
        c = { test: p => STAT_GET[stat](p) >= v, desc: `over ${v} ${STAT_LABEL[stat]}`, kind: stat };
      }
      const cnt = countMatches(players, [...baseConstraints, c]);
      if (cnt >= lo && cnt <= hi) return { c, count: cnt };
      if (!best || Math.abs(cnt - mid) < Math.abs(best.count - mid)) {
        if (cnt >= lo - 3 && cnt <= hi + 6) best = { c, count: cnt };
      }
    }
    return best && best.count >= lo - 3 && best.count <= hi + 6 ? best : null;
  }

  const stat = rand(["goals","apps","assists","yellows","reds"] as StatKey[]);
  const stat2 = rand((["goals","apps","assists","yellows","reds"] as StatKey[]).filter(s => s !== stat));
  const natC = Math.random() < 0.5 ? cNationality() : cContinent();
  const pos = cPosition();
  const club1 = pickClub(complexity);
  const club2 = (() => { let c: string; do { c = pickClub(complexity); } while (c === club1); return c; })();
  const club3 = (() => { let c: string; do { c = pickClub(complexity); } while (c === club1 || c === club2); return c; })();
  const cC1 = cClub(club1), cC2 = cClub(club2), cC3 = cClub(club3);

  switch (template) {
    case "nat_stat": {
      const tuned = tuneStatOver(stat, [natC]);
      if (!tuned) return null;
      return { constraints: [natC, tuned.c], description: `Name a ${natC.desc} player with ${tuned.c.desc}` };
    }
    case "continent_stat": {
      const cont = rand(CONTINENTS);
      const cCont: Constraint = { test: p => cont.set.has(p.nationality), desc: cont.label, kind: "nat" };
      const tuned = tuneStatOver(stat, [cCont]);
      if (!tuned) return null;
      return { constraints: [cCont, tuned.c], description: `Name a ${cont.label} player with ${tuned.c.desc}` };
    }
    case "pos_stat": {
      const tuned = tuneStatOver(stat, [pos]);
      if (!tuned) return null;
      return { constraints: [pos, tuned.c], description: `Name a ${pos.desc} with ${tuned.c.desc}` };
    }
    case "nat_club": {
      const tuned = tuneStatOver(stat, [natC, cC1]);
      if (!tuned) return null;
      return { constraints: [natC, cC1, tuned.c], description: `Name a ${natC.desc} player who has played for ${club1} with ${tuned.c.desc}` };
    }
    case "continent_club":
    case "stat_club": {
      const tuned = tuneStatOver(stat, [cC1]);
      if (!tuned) return null;
      return { constraints: [cC1, tuned.c], description: `Name a player with ${tuned.c.desc} who has played for ${club1}` };
    }
    case "two_clubs": {
      const cnt = countMatches(players, [cC1, cC2]);
      if (cnt < lo || cnt > hi || cnt <= 5) return null;
      return { constraints: [cC1, cC2], description: `Name a player who has played for ${club1} and ${club2}` };
    }
    case "nat_two_clubs": {
      const cnt = countMatches(players, [natC, cC1, cC2]);
      if (cnt < lo || cnt > hi || cnt <= 3) return null;
      return { constraints: [natC, cC1, cC2], description: `Name a ${natC.desc} player who has played for ${club1} and ${club2}` };
    }
    case "continent_two_clubs": {
      const cont = rand(CONTINENTS);
      const cCont: Constraint = { test: p => cont.set.has(p.nationality), desc: cont.label, kind: "nat" };
      const cnt = countMatches(players, [cCont, cC1, cC2]);
      if (cnt < lo || cnt > hi || cnt <= 3) return null;
      return { constraints: [cCont, cC1, cC2], description: `Name a ${cont.label} player who has played for ${club1} and ${club2}` };
    }
    case "stat_club_between": {
      const candidates = STAT_CANDIDATES[stat];
      for (const v of shuffle(candidates)) {
        const idx = candidates.indexOf(v);
        const hiV = candidates[Math.min(idx + 2, candidates.length - 1)];
        if (hiV <= v) continue;
        const c: Constraint = { test: p => { const x = STAT_GET[stat](p); return x >= v && x <= hiV; }, desc: `between ${v} and ${hiV} ${STAT_LABEL[stat]}`, kind: stat };
        const cnt = countMatches(players, [cC1, c]);
        if (cnt >= lo && cnt <= hi) {
          return { constraints: [cC1, c], description: `Name a player who has played for ${club1} with ${c.desc}` };
        }
      }
      return null;
    }
    case "two_stat_club": {
      const fixed2Val = rand(STAT_CANDIDATES[stat2].slice(0, 5));
      const cFixed: Constraint = { test: p => STAT_GET[stat2](p) >= fixed2Val, desc: `over ${fixed2Val} ${STAT_LABEL[stat2]}`, kind: stat2 };
      const tuned = tuneStatOver(stat, [cC1, cFixed]);
      if (!tuned) return null;
      return { constraints: [cC1, cFixed, tuned.c], description: `Name a player who has played for ${club1} with ${tuned.c.desc} and ${cFixed.desc}` };
    }
    case "three_clubs": {
      const cnt = countMatches(players, [cC1, cC2, cC3]);
      if (cnt < lo || cnt > hi || cnt < 2) return null;
      return { constraints: [cC1, cC2, cC3], description: `Name a player who has played for ${club1}, ${club2} and ${club3}` };
    }
    default: return null;
  }
}

function materialise(players: Player[], constraints: Constraint[], description: string, difficulty: number): KillerQuestion {
  const answers = players.filter(p => { try { return constraints.every(c => c.test(p)); } catch { return false; } });
  return { description, answers, answerCount: answers.length, difficulty };
}

function generateOne(
  players: Player[],
  window: [number, number],
  phase: 1 | 2 | 3,
  used: Set<string>,
  difficulty: number,
  attempts = 80,
): KillerQuestion | null {
  const complexity = phase === 1 ? 2 : phase === 2 ? 3 : 4;
  const templates = phase === 1 ? PHASE1_TEMPLATES : phase === 2 ? PHASE2_TEMPLATES : PHASE3_TEMPLATES;
  const [lo, hi] = window;

  for (let attempt = 0; attempt < attempts; attempt++) {
    const template = rand(templates);
    let result: TemplateResult | null = null;
    try { result = tryTemplate(template, players, window, complexity, phase); } catch { result = null; }
    if (!result) continue;
    const finalCount = countMatches(players, result.constraints);
    if (finalCount < lo || finalCount > hi) continue;
    if (used.has(result.description)) continue;
    used.add(result.description);
    return materialise(players, result.constraints, result.description, difficulty);
  }
  return null;
}

function fallbackQuestion(players: Player[], window: [number, number], used: Set<string>, difficulty: number): KillerQuestion {
  const [lo, hi] = window;
  for (const t of [500,450,400,350,300,250,200,175,150,125,100,75,50,40,30,20,10,5]) {
    const cnt = players.filter(p => num(p.plAppearances) >= t).length;
    if (cnt >= lo && cnt <= hi) {
      const desc = `Name a player with over ${t} PL appearances`;
      if (!used.has(desc)) {
        used.add(desc);
        return materialise(players, [{ test: p => num(p.plAppearances) >= t, desc, kind: "apps" }], desc, difficulty);
      }
    }
  }
  const desc = `Name a player with over 100 PL appearances`;
  return materialise(players, [{ test: p => num(p.plAppearances) >= 100, desc, kind: "apps" }], desc, difficulty);
}

// ─── Difficulty curve (147) ────────────────────────────────────────────────────
// Q1–20:  phase 1, ~55 → 18 answers · Q21–30: phase 2, 30 → 10 · Q31–36: phase 3, 15 → 5
function difficultyForPosition(idx: number): { window: [number, number]; phase: 1 | 2 | 3 } {
  if (idx < 20) {
    const t = idx / 19;
    const centre = Math.round(55 + (18 - 55) * t);
    const half = idx < 5 ? 10 : idx < 10 ? 7 : 5;
    return { window: [Math.max(2, centre - half), centre + half], phase: 1 };
  }
  if (idx < 30) {
    const t = (idx - 20) / 9;
    const centre = Math.round(30 + (10 - 30) * t);
    return { window: [Math.max(2, centre - 3), centre + 3], phase: 2 };
  }
  const t = (idx - 30) / 5;
  const centre = Math.round(15 + (4 - 15) * t);
  return { window: [Math.max(2, centre - 2), centre + 2], phase: 3 };
}

// A per-game set of used descriptions so the same question doesn't repeat. The
// host resets it at the start of each game via resetQuestionHistory().
let usedDescriptions = new Set<string>();
export function resetQuestionHistory(): void { usedDescriptions = new Set<string>(); }

// ─── Public API ────────────────────────────────────────────────────────────────
// `questionIndex` is the global question number (0-based). It maps onto the 147
// curve and clamps at 35 so questions past #36 stay at maximum difficulty.
export function generateQuestion(questionIndex: number): KillerQuestion {
  const db = getDb();
  const idx = Math.min(Math.max(0, Math.floor(questionIndex)), 35);
  const { window, phase } = difficultyForPosition(idx);
  const uiDifficulty = Math.min(8, Math.floor(questionIndex / 4.5) + 1);

  if (db.length > 0) {
    const q = generateOne(db, window, phase, usedDescriptions, uiDifficulty);
    if (q) return q;
    return fallbackQuestion(db, window, usedDescriptions, uiDifficulty);
  }
  return { description: "Name any Premier League player", answers: db, difficulty: uiDifficulty, answerCount: db.length };
}

// 8-ball — brutally tight (2–5 answers, 1–3 when harder). Always returns.
export function generateEightBall(harder = false): KillerQuestion {
  const db = getDb();
  const window: [number, number] = harder ? [1, 3] : [2, 5];
  if (db.length > 0) {
    for (let i = 0; i < 50; i++) {
      const q = generateOne(db, window, 3, usedDescriptions, 8, 1);
      if (q) return q;
    }
    return fallbackQuestion(db, window, usedDescriptions, 8);
  }
  return { description: "Name any Premier League player", answers: db, difficulty: 8, answerCount: db.length };
}

export function validateAnswer(q: KillerQuestion, input: string): boolean {
  const n = normalise(input);
  if (!n) return false;
  return q.answers.some(p => normalise(p.name) === n);
}

export function matchAnswer(q: KillerQuestion, input: string): Player | null {
  const n = normalise(input);
  return q.answers.find(p => normalise(p.name) === n) ?? null;
}

export function getSampleAnswers(q: KillerQuestion, count = 5): string[] {
  return shuffle(q.answers).slice(0, count).map(p => p.name);
}
