import { Player, getDb, getCLDb } from "./players";
import { getVariant } from "./gameVariant";

// ─────────────────────────────────────────────────────────────────────────────
// Question engine — round-banded difficulty (per the Killer spec).
//   Rounds 1–3 : 50 → 20 possible answers   · simple template set
//   Rounds 4–5 : 30 → 10 possible answers   · + multi-constraint templates
//   Rounds 6+  : 15 → 5  possible answers    · hardest, multi-club templates
// Answer-count windows tighten within each band; template complexity steps up
// across bands so the tight-window questions stay obscure (not just "100 goals").
// ─────────────────────────────────────────────────────────────────────────────

export interface KillerQuestion {
  description: string;
  answers: Player[];   // materialised on the host (clients receive an empty list)
  difficulty: number;  // 1–8, for the UI strip
  answerCount: number;
}

const num = (v: unknown): number => {
  const n = typeof v === "string" ? parseFloat(v) : (v as number);
  return Number.isFinite(n) ? n : 0;
};

// Strip diacritics / special letters for forgiving matching: "Ødegaard" → "odegaard"
export function normalise(s: string): string {
  return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/ø/g, "o").replace(/æ/g, "ae").replace(/å/g, "a")
    .replace(/ð/g, "d").replace(/þ/g, "th").replace(/ß/g, "ss")
    .replace(/ł/g, "l").replace(/đ/g, "d").replace(/ħ/g, "h").replace(/ı/g, "i")
    .replace(/[-'.]/g, " ").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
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

// ── Champions League club tiers (exact strings from champions.json) ────────────
const CL_TIER1 = [
  "Real Madrid","Barcelona","Bayern Munich","Manchester Utd","Juventus","Milan",
  "Liverpool","Chelsea","Arsenal","Porto","Benfica","Ajax","Inter","Paris Saint-Germain",
];
const CL_TIER2 = [
  "Olympiacos","Galatasaray","PSV","Sporting CP","Marseille","Monaco","Dortmund",
  "Leverkusen","Dynamo Kyiv","Valencia","Atlético Madrid","Roma",
];
const CL_TIER3 = [
  "Rangers","Beşiktaş","Club Brugge","Celtic","Lyon","Spartak Moscow",
  "Shakhtar Donetsk","Anderlecht","Schalke 04","Feyenoord",
];

// The Champions League variant reuses this engine with its own data + labels.
const isCL = () => getVariant() === "cl";
const activeDb = (): Player[] => (isCL() ? getCLDb() : getDb());
const comp = (): string => (isCL() ? "Champions League" : "PL");
const playerNoun = (): string => (isCL() ? "Champions League player" : "Premier League player");
const tiers = (): [string[], string[], string[]] => (isCL() ? [CL_TIER1, CL_TIER2, CL_TIER3] : [CLUBS_TIER1, CLUBS_TIER2, CLUBS_TIER3]);

function pickClub(complexity: number): string {
  const [t1, t2, t3] = tiers();
  const roll = Math.random();
  if (complexity <= 2) return roll < 0.88 ? rand(t1) : rand(t2);
  if (complexity === 3) return roll < 0.65 ? rand(t1) : roll < 0.92 ? rand(t2) : rand(t3);
  return roll < 0.50 ? rand(t1) : roll < 0.82 ? rand(t2) : rand(t3);
}

function rand<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const clubsOf = (p: Player): string[] => (Array.isArray(p.clubs) ? p.clubs : []);

interface Constraint { test: (p: Player) => boolean; desc: string; }

function cNationality(): Constraint {
  const nat = rand(["English","Scottish","Welsh","Irish","French","Spanish","Dutch","Italian",
    "German","Portuguese","Belgian","Brazilian","Argentine","Norwegian","Swedish","Danish",
    "Nigerian","Ghanaian","Australian","American"]);
  return { test: p => p.nationality === nat, desc: nat };
}
function cContinent(): Constraint {
  const c = rand(CONTINENTS);
  return { test: p => c.set.has(p.nationality), desc: c.label };
}
function natOrCont(): Constraint { return Math.random() < 0.5 ? cNationality() : cContinent(); }
function cClub(club: string): Constraint { return { test: p => clubsOf(p).includes(club), desc: club }; }

type StatKey = "goals" | "apps" | "assists" | "yellows" | "reds";
const STAT_GET: Record<StatKey, (p: Player) => number> = {
  goals: p => num(p.plGoals), apps: p => num(p.plAppearances),
  assists: p => num(p.plAssists), yellows: p => num(p.plYellowCards), reds: p => num(p.plRedCards),
};
const STAT_NOUN: Record<StatKey, string> = {
  goals: "goals", apps: "appearances", assists: "assists",
  yellows: "yellow cards", reds: "red cards",
};
const STAT_LABEL = new Proxy({} as Record<StatKey, string>, {
  get: (_t, k: string) => `${comp()} ${STAT_NOUN[k as StatKey]}`,
});
const STAT_CANDIDATES: Record<StatKey, number[]> = {
  goals:   [2,5,8,10,15,20,30,40,50,60,75,90,100,120,150,180,200],
  apps:    [25,50,75,100,150,200,250,300,350,400,450,500,550],
  assists: [3,5,8,10,15,20,30,40,50,60,75,90,100],
  yellows: [5,10,15,20,30,40,50,60,75,90],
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

type Dir = "over" | "under";
function pickDir(): Dir { return Math.random() < 0.5 ? "over" : "under"; }
// Obscurity nudge: away from goals (famous-defining) toward squad-ish stats.
function pickStat(pool: StatKey[] = ["goals","assists","yellows","reds","apps"]): StatKey {
  const weighted: StatKey[] = [];
  for (const s of pool) { weighted.push(s); if (s !== "goals") weighted.push(s); }
  return rand(weighted);
}

// Sweep a stat threshold (over/under) for a count inside the window.
function tuneStat(players: Player[], stat: StatKey, dir: Dir, base: Constraint[], lo: number, hi: number): { c: Constraint; count: number } | null {
  const mid = (lo + hi) / 2;
  let best: { c: Constraint; count: number } | null = null;
  for (const v of shuffle(STAT_CANDIDATES[stat])) {
    const c: Constraint = dir === "over"
      ? { test: p => STAT_GET[stat](p) >= v, desc: `over ${v} ${STAT_LABEL[stat]}` }
      : { test: p => STAT_GET[stat](p) < v,  desc: `under ${v} ${STAT_LABEL[stat]}` };
    const cnt = countMatches(players, [...base, c]);
    if (cnt >= lo && cnt <= hi) return { c, count: cnt };
    if (cnt >= lo - 3 && cnt <= hi + 6 && (!best || Math.abs(cnt - mid) < Math.abs(best.count - mid))) best = { c, count: cnt };
  }
  return best;
}

function tuneBetween(players: Player[], stat: StatKey, base: Constraint[], lo: number, hi: number): { c: Constraint; count: number } | null {
  const cand = STAT_CANDIDATES[stat];
  for (const v of shuffle(cand)) {
    const idx = cand.indexOf(v);
    const hiV = cand[Math.min(idx + 2, cand.length - 1)];
    if (hiV <= v) continue;
    const c: Constraint = { test: p => { const x = STAT_GET[stat](p); return x >= v && x <= hiV; }, desc: `between ${v} and ${hiV} ${STAT_LABEL[stat]}` };
    const cnt = countMatches(players, [...base, c]);
    if (cnt >= lo && cnt <= hi) return { c, count: cnt };
  }
  return null;
}

function twoClubs(cx: number): [string, string] {
  const a = pickClub(cx); let b: string; do { b = pickClub(cx); } while (b === a);
  return [a, b];
}
function threeClubs(cx: number): [string, string, string] {
  const a = pickClub(cx); let b: string; do { b = pickClub(cx); } while (b === a);
  let c: string; do { c = pickClub(cx); } while (c === a || c === b);
  return [a, b, c];
}

interface TemplateResult { constraints: Constraint[]; description: string; }
type Template = (players: Player[], lo: number, hi: number, cx: number) => TemplateResult | null;

// ─── Templates ─────────────────────────────────────────────────────────────────
// T1 · Name a {nation/continent} player with (over/under) {stat}
const t_nat_stat: Template = (players, lo, hi) => {
  const natC = natOrCont();
  const t = tuneStat(players, pickStat(), pickDir(), [natC], lo, hi);
  if (!t) return null;
  return { constraints: [natC, t.c], description: `Name a ${natC.desc} player with ${t.c.desc}` };
};

// T2 · Name a player with (over/under) {stat} and has played for {club}
const t_stat_club_and: Template = (players, lo, hi, cx) => {
  const club = pickClub(cx); const cC = cClub(club);
  const t = tuneStat(players, pickStat(), pickDir(), [cC], lo, hi);
  if (!t) return null;
  return { constraints: [cC, t.c], description: `Name a player with ${t.c.desc} who has played for ${club}` };
};

// T3 · Name a player with (over/under) {stat} for {club}
const t_stat_for_club: Template = (players, lo, hi, cx) => {
  const club = pickClub(cx); const cC = cClub(club);
  const t = tuneStat(players, pickStat(), pickDir(), [cC], lo, hi);
  if (!t) return null;
  return { constraints: [cC, t.c], description: `Name a player with ${t.c.desc} for ${club}` };
};

// T4 · Name a player who has played for {club} and {club}
const t_two_clubs: Template = (players, lo, hi, cx) => {
  const [c1, c2] = twoClubs(cx);
  const constraints = [cClub(c1), cClub(c2)];
  const cnt = countMatches(players, constraints);
  if (cnt < lo || cnt > hi) return null;
  return { constraints, description: `Name a player who has played for ${c1} and ${c2}` };
};

// T5 · Name a player with (over/under) {appearances} and {goals/assists/yellows/reds} for {club}
const t_apps_stat_club: Template = (players, lo, hi, cx) => {
  const club = pickClub(cx); const cC = cClub(club);
  const dir1 = pickDir(), dir2 = pickDir();
  const stat2 = rand(["goals","assists","yellows","reds"] as StatKey[]);
  for (const av of shuffle(STAT_CANDIDATES.apps)) {
    const aC: Constraint = dir1 === "over"
      ? { test: p => STAT_GET.apps(p) >= av, desc: `over ${av} ${comp()} appearances` }
      : { test: p => STAT_GET.apps(p) < av,  desc: `under ${av} ${comp()} appearances` };
    const t = tuneStat(players, stat2, dir2, [cC, aC], lo, hi);
    if (t) return { constraints: [cC, aC, t.c], description: `Name a player with ${aC.desc} and ${t.c.desc} for ${club}` };
  }
  return null;
};

// T6 · Name a player who has played for {club} with between {x} and {y} {stat}
const t_club_between: Template = (players, lo, hi, cx) => {
  const club = pickClub(cx); const cC = cClub(club);
  const t = tuneBetween(players, pickStat(["goals","apps","assists","yellows"]), [cC], lo, hi);
  if (!t) return null;
  return { constraints: [cC, t.c], description: `Name a player who has played for ${club} with ${t.c.desc}` };
};

// T7 · Name a player with (over/under) {appearances/goals/assists} who has played for {club} and {club}
const t_stat_two_clubs: Template = (players, lo, hi, cx) => {
  const [c1, c2] = twoClubs(cx);
  const base = [cClub(c1), cClub(c2)];
  const t = tuneStat(players, rand(["apps","goals","assists"] as StatKey[]), pickDir(), base, lo, hi);
  if (!t) return null;
  return { constraints: [...base, t.c], description: `Name a player with ${t.c.desc} who has played for ${c1} and ${c2}` };
};

// T8 · Name a {nation/continent} player that has played for {club} and {club}
const t_nat_two_clubs: Template = (players, lo, hi, cx) => {
  const natC = natOrCont(); const [c1, c2] = twoClubs(cx);
  const constraints = [natC, cClub(c1), cClub(c2)];
  const cnt = countMatches(players, constraints);
  if (cnt < lo || cnt > hi) return null;
  return { constraints, description: `Name a ${natC.desc} player who has played for ${c1} and ${c2}` };
};

// T9 · Name a player that has played for {club}, {club} and {club}
const t_three_clubs: Template = (players, lo, hi, cx) => {
  const [c1, c2, c3] = threeClubs(cx);
  const constraints = [cClub(c1), cClub(c2), cClub(c3)];
  const cnt = countMatches(players, constraints);
  if (cnt < lo || cnt > hi) return null;
  return { constraints, description: `Name a player who has played for ${c1}, ${c2} and ${c3}` };
};

// Born-decade constraint (richer dataset carries bornYear). Used sparingly —
// only in the hard band — so questions stay centred on stats and clubs.
const DECADES = [1960, 1970, 1980, 1990, 2000];
const cBornDecade = (d: number): Constraint => ({
  test: p => typeof p.bornYear === "number" && p.bornYear >= d && p.bornYear < d + 10,
  desc: `born in the ${d}s`,
});

// T10 · (hard only) Name a player born in the {decade} who has played for {club}
const t_club_born: Template = (players, lo, hi, cx) => {
  const club = pickClub(cx); const cC = cClub(club);
  for (const d of shuffle(DECADES)) {
    const cnt = countMatches(players, [cC, cBornDecade(d)]);
    if (cnt >= lo && cnt <= hi) return { constraints: [cC, cBornDecade(d)], description: `Name a player born in the ${d}s who has played for ${club}` };
  }
  return null;
};

const BAND1: Template[] = [t_nat_stat, t_stat_club_and, t_stat_for_club, t_two_clubs];
const BAND2: Template[] = [...BAND1, t_apps_stat_club, t_club_between, t_stat_two_clubs, t_nat_two_clubs];
const BAND3: Template[] = [t_apps_stat_club, t_club_between, t_stat_two_clubs, t_nat_two_clubs, t_three_clubs, t_club_born];

// ─── Round → difficulty band + window ──────────────────────────────────────────
// EASE widens every answer-count window. 1.56 = the original +30% (earlier) and a
// further +20% (every question now needs enough answers for the whole room).
const EASE = 1.56;
const ease = ([lo, hi]: [number, number]): [number, number] => [Math.round(lo * EASE), Math.round(hi * EASE)];
function difficultyForRound(round: number): { window: [number, number]; templates: Template[]; complexity: number } {
  if (round <= 3) {
    const w: Record<number, [number, number]> = { 1: [40, 60], 2: [28, 44], 3: [16, 28] };
    return { window: ease(w[round] ?? [16, 28]), templates: BAND1, complexity: 2 };
  }
  if (round <= 5) {
    const w: Record<number, [number, number]> = { 4: [22, 34], 5: [8, 15] };
    return { window: ease(w[round] ?? [8, 15]), templates: BAND2, complexity: 3 };
  }
  const w: Record<number, [number, number]> = { 6: [11, 18], 7: [8, 14], 8: [6, 11] };
  return { window: ease(w[round] ?? [3, 8]), templates: BAND3, complexity: 4 };
}

function materialise(players: Player[], constraints: Constraint[], description: string, difficulty: number): KillerQuestion {
  const answers = players.filter(p => { try { return constraints.every(c => c.test(p)); } catch { return false; } });
  return { description, answers, answerCount: answers.length, difficulty };
}

function generateOne(players: Player[], window: [number, number], templates: Template[], cx: number, used: Set<string>, difficulty: number, attempts = 120): KillerQuestion | null {
  const [lo, hi] = window;
  for (let a = 0; a < attempts; a++) {
    const tpl = rand(templates);
    let r: TemplateResult | null = null;
    try { r = tpl(players, lo, hi, cx); } catch { r = null; }
    if (!r) continue;
    const cnt = countMatches(players, r.constraints);
    if (cnt < lo || cnt > hi) continue;
    if (used.has(r.description)) continue;
    used.add(r.description);
    return materialise(players, r.constraints, r.description, difficulty);
  }
  return null;
}

function fallbackQuestion(players: Player[], window: [number, number], used: Set<string>, difficulty: number): KillerQuestion {
  const [lo, hi] = window;
  for (const t of [500,450,400,350,300,250,200,175,150,125,100,75,50,40,30,20,10,5]) {
    const cnt = players.filter(p => num(p.plAppearances) >= t).length;
    if (cnt >= lo && cnt <= hi) {
      const desc = `Name a player with over ${t} ${comp()} appearances`;
      if (!used.has(desc)) { used.add(desc); return materialise(players, [{ test: p => num(p.plAppearances) >= t, desc }], desc, difficulty); }
    }
  }
  const desc = `Name a player with over 100 ${comp()} appearances`;
  return materialise(players, [{ test: p => num(p.plAppearances) >= 100, desc }], desc, difficulty);
}

// Per-game set of used descriptions so the same question doesn't repeat.
let usedDescriptions = new Set<string>();
export function resetQuestionHistory(): void { usedDescriptions = new Set<string>(); }

// ─── Public API ────────────────────────────────────────────────────────────────
export function generateQuestion(round: number): KillerQuestion {
  const db = activeDb();
  const { window, templates, complexity } = difficultyForRound(Math.max(1, Math.floor(round)));
  const uiDifficulty = Math.min(8, Math.max(1, Math.floor(round)));
  if (db.length > 0) {
    const q = generateOne(db, window, templates, complexity, usedDescriptions, uiDifficulty);
    if (q) return q;
    return fallbackQuestion(db, window, usedDescriptions, uiDifficulty);
  }
  return { description: `Name any ${playerNoun()}`, answers: db, difficulty: uiDifficulty, answerCount: db.length };
}

// 8-ball — brutally tight (2–5 answers, 1–3 when harder). Always returns.
export function generateEightBall(harder = false): KillerQuestion {
  const db = activeDb();
  const window: [number, number] = harder ? [1, 3] : [2, 5];
  if (db.length > 0) {
    for (let i = 0; i < 60; i++) {
      const q = generateOne(db, window, BAND3, 4, usedDescriptions, 8, 60);
      if (q) return q;
    }
    return fallbackQuestion(db, window, usedDescriptions, 8);
  }
  return { description: `Name any ${playerNoun()}`, answers: db, difficulty: 8, answerCount: db.length };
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
