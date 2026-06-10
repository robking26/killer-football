import { Player, getDb, isEuropean, isSouthAmerican, isAfrican, isBritishOrIrish } from "./players";

export interface KillerQuestion {
  description: string;
  answers: Player[];
  difficulty: number;
  answerCount: number;
}

// ── Safe accessors (real-world JSON can have missing/string fields) ───────────
const num = (v: unknown): number => {
  const n = typeof v === "string" ? parseFloat(v) : (v as number);
  return Number.isFinite(n) ? n : 0;
};
const clubsOf = (p: Player): string[] => (Array.isArray(p.clubs) ? p.clubs : []);

// ── Stats available for over/under/between ────────────────────────────────────
interface Stat {
  key: string;
  label: string;       // "PL goals"
  get: (p: Player) => number;
  overCands: number[]; // candidate thresholds for "over"
  underCands: number[];// candidate thresholds for "under"
  betweenCands: [number, number][];
}

const STATS: Stat[] = [
  { key: "apps",    label: "PL appearances", get: p => num(p.plAppearances),
    overCands: [50,100,150,200,250,300,350,400], underCands: [50,100,150,200],
    betweenCands: [[50,150],[100,200],[150,300],[200,400],[100,300]] },
  { key: "goals",   label: "PL goals",       get: p => num(p.plGoals),
    overCands: [5,10,20,30,50,75,100], underCands: [5,10,20,30],
    betweenCands: [[5,20],[10,30],[20,50],[30,75],[50,100]] },
  { key: "assists", label: "PL assists",     get: p => num(p.plAssists),
    overCands: [5,10,20,30,50,70], underCands: [5,10,20],
    betweenCands: [[5,20],[10,30],[20,50],[30,70]] },
  { key: "yellows", label: "PL yellow cards", get: p => num(p.plYellowCards),
    overCands: [5,10,20,30,50,70], underCands: [5,10,20],
    betweenCands: [[5,20],[10,30],[20,50],[30,70]] },
  { key: "reds",    label: "PL red cards",   get: p => num(p.plRedCards),
    overCands: [1,2,3,4], underCands: [1,2],
    betweenCands: [[1,3],[2,4],[1,4]] },
  { key: "caps",    label: "international caps", get: p => num(p.internationalCaps),
    overCands: [10,25,50,75,100], underCands: [10,25,50],
    betweenCands: [[10,40],[25,60],[40,80],[50,100]] },
];

const statByKey = (k: string) => STATS.find(s => s.key === k)!;

// ── Nation / continent pool ───────────────────────────────────────────────────
type NationPick = { test: (p: Player) => boolean; desc: string };

const NATIONALITIES = [
  "English","French","Spanish","German","Dutch","Brazilian","Argentine",
  "Irish","Welsh","Scottish","Portuguese","Italian","Belgian","Norwegian",
  "Danish","Swedish","Nigerian","Senegalese","Ghanaian","American","Australian",
];

function pickNationOrContinent(): NationPick {
  const r = Math.random();
  if (r < 0.55) {
    const nat = pick(NATIONALITIES);
    return { test: p => p.nationality === nat, desc: nat };
  }
  const conts: NationPick[] = [
    { test: isEuropean,       desc: "European" },
    { test: isSouthAmerican,  desc: "South American" },
    { test: isAfrican,        desc: "African" },
    { test: isBritishOrIrish, desc: "British or Irish" },
  ];
  return pick(conts);
}

const CLUBS = [
  "Arsenal","Chelsea","Liverpool","Manchester City","Manchester United",
  "Tottenham Hotspur","Newcastle United","Aston Villa","West Ham United",
  "Everton","Leicester City","Leeds United","Blackburn Rovers",
  "Sunderland","Middlesbrough","Bolton Wanderers","Southampton",
  "Fulham","Crystal Palace","Wolverhampton Wanderers","Stoke City",
];

// ── Difficulty windows — easy 40+, hard ~5-10 ─────────────────────────────────
export function getWindow(difficulty: number): [number, number] {
  switch (Math.min(Math.max(difficulty, 1), 8)) {
    case 1:  return [40, 70];
    case 2:  return [32, 50];
    case 3:  return [26, 40];
    case 4:  return [20, 32];
    case 5:  return [15, 25];
    case 6:  return [11, 18];
    case 7:  return [8, 13];
    default: return [5, 10];
  }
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
function count(db: Player[], test: (p: Player) => boolean): Player[] {
  return db.filter(p => { try { return test(p); } catch { return false; } });
}

// ═══════════════════════════════════════════════════════════════════════════════
// THE 4 QUESTION TEMPLATES
// 1. Name a {nation/continent} player with over/under {stat} who has played for {club}
// 2. Name a player with over/under {apps} and over/under {stat} who has played for {club}
// 3. Name a player who has played for {club} with between {lo} and {hi} {stat}
// 4. Name a player with over/under {apps|goals|assists} who has played for {club} and {club}
//    (variant: ... for {club} and won over {n} international caps)
// ═══════════════════════════════════════════════════════════════════════════════

function template1(db: Player[], min: number, max: number): KillerQuestion | null {
  const nation = pickNationOrContinent();
  const club   = pick(CLUBS);
  const stat   = pick(STATS.filter(s => s.key !== "caps"));
  const over   = Math.random() < 0.7;
  const cands  = over ? stat.overCands : stat.underCands;

  for (const t of shuffle(cands)) {
    const test = (p: Player) =>
      nation.test(p) &&
      clubsOf(p).includes(club) &&
      (over ? stat.get(p) >= t : stat.get(p) < t);
    const answers = count(db, test);
    if (answers.length >= min && answers.length <= max) {
      return {
        description: `Name a ${nation.desc} player with ${over ? "over" : "under"} ${t} ${stat.label} who has played for ${club}`,
        answers, difficulty: 0, answerCount: answers.length,
      };
    }
  }
  return null;
}

function template2(db: Player[], min: number, max: number): KillerQuestion | null {
  const club  = pick(CLUBS);
  const apps  = statByKey("apps");
  const stat2 = pick(STATS.filter(s => s.key !== "apps" && s.key !== "caps"));
  const over1 = Math.random() < 0.8;
  const over2 = Math.random() < 0.8;
  const c1    = over1 ? apps.overCands : apps.underCands;
  const c2    = over2 ? stat2.overCands : stat2.underCands;

  for (const t1 of shuffle(c1)) {
    for (const t2 of shuffle(c2)) {
      const test = (p: Player) =>
        clubsOf(p).includes(club) &&
        (over1 ? apps.get(p) >= t1 : apps.get(p) < t1) &&
        (over2 ? stat2.get(p) >= t2 : stat2.get(p) < t2);
      const answers = count(db, test);
      if (answers.length >= min && answers.length <= max) {
        return {
          description: `Name a player with ${over1 ? "over" : "under"} ${t1} PL appearances and ${over2 ? "over" : "under"} ${t2} ${stat2.label} who has played for ${club}`,
          answers, difficulty: 0, answerCount: answers.length,
        };
      }
    }
  }
  return null;
}

function template3(db: Player[], min: number, max: number): KillerQuestion | null {
  const club = pick(CLUBS);
  const stat = pick(STATS);

  for (const [lo, hi] of shuffle(stat.betweenCands)) {
    const test = (p: Player) =>
      clubsOf(p).includes(club) &&
      stat.get(p) >= lo && stat.get(p) <= hi;
    const answers = count(db, test);
    if (answers.length >= min && answers.length <= max) {
      return {
        description: `Name a player who has played for ${club} with between ${lo} and ${hi} ${stat.label}`,
        answers, difficulty: 0, answerCount: answers.length,
      };
    }
  }
  return null;
}

function template4(db: Player[], min: number, max: number): KillerQuestion | null {
  const stat = pick(STATS.filter(s => ["apps","goals","assists"].includes(s.key)));
  const over = Math.random() < 0.8;
  const cands = over ? stat.overCands : stat.underCands;
  const club1 = pick(CLUBS);
  const useCaps = Math.random() < 0.35;

  if (useCaps) {
    // Variant: club + international caps
    const caps = statByKey("caps");
    for (const t of shuffle(cands)) {
      for (const ct of shuffle(caps.overCands)) {
        const test = (p: Player) =>
          clubsOf(p).includes(club1) &&
          (over ? stat.get(p) >= t : stat.get(p) < t) &&
          caps.get(p) >= ct;
        const answers = count(db, test);
        if (answers.length >= min && answers.length <= max) {
          return {
            description: `Name a player with ${over ? "over" : "under"} ${t} ${stat.label} who has played for ${club1} and won over ${ct} international caps`,
            answers, difficulty: 0, answerCount: answers.length,
          };
        }
      }
    }
  } else {
    // Two clubs
    const club2 = pick(CLUBS.filter(c => c !== club1));
    for (const t of shuffle(cands)) {
      const test = (p: Player) =>
        clubsOf(p).includes(club1) &&
        clubsOf(p).includes(club2) &&
        (over ? stat.get(p) >= t : stat.get(p) < t);
      const answers = count(db, test);
      if (answers.length >= min && answers.length <= max) {
        return {
          description: `Name a player with ${over ? "over" : "under"} ${t} ${stat.label} who has played for ${club1} and ${club2}`,
          answers, difficulty: 0, answerCount: answers.length,
        };
      }
    }
  }
  return null;
}

const TEMPLATES = [template1, template2, template3, template4];

// ── Public API ────────────────────────────────────────────────────────────────

export function generateQuestion(difficulty: number): KillerQuestion {
  const db = getDb();
  const [min, max] = getWindow(difficulty);

  if (db.length > 0) {
    // 80 attempts across random templates
    for (let i = 0; i < 80; i++) {
      try {
        const q = pick(TEMPLATES)(db, min, max);
        if (q) { q.difficulty = difficulty; return q; }
      } catch (e) {
        console.error("[questionEngine] template threw", e);
      }
    }
  }

  // Adaptive fallback — derive an apps threshold from the sorted distribution
  // so the answer count is guaranteed inside the window. Never throws.
  try {
    const target    = Math.floor((min + max) / 2);
    const sorted    = [...db].sort((a, b) => num(b.plAppearances) - num(a.plAppearances));
    const threshold = Math.max(1, num(sorted[Math.min(target, sorted.length) - 1]?.plAppearances) || 100);
    const answers   = count(db, p => num(p.plAppearances) >= threshold);
    return {
      description: `Name a player with over ${threshold} Premier League appearances`,
      answers, difficulty, answerCount: answers.length,
    };
  } catch (e) {
    console.error("[questionEngine] fallback threw", e);
    return { description: "Name any Premier League player", answers: db, difficulty, answerCount: db.length };
  }
}

export function validateAnswer(q: KillerQuestion, input: string): boolean {
  const norm = (s: string) => String(s).toLowerCase().trim().replace(/[^a-z0-9 ]/g, "");
  const n = norm(input);
  return q.answers.some(p => norm(p.name) === n);
}

export function getSampleAnswers(q: KillerQuestion, count = 5): string[] {
  return shuffle(q.answers).slice(0, count).map(p => p.name);
}
