export interface PlayerSeason {
  season: string;
  club: string;
  appearances: number;
  starts?: number;
  minutes?: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  penaltiesScored?: number;
  penaltiesAttempted?: number;
}

export interface Player {
  id: string;
  name: string;
  nationality: string;
  position: "GK" | "DEF" | "MID" | "FWD";
  plAppearances: number;
  plGoals: number;
  plAssists: number;
  plYellowCards: number;
  plRedCards: number;
  plSeasons: number;
  clubs: string[];
  clubApps: Record<string, number>;
  bornYear?: number;
  seasons?: PlayerSeason[]; // full per-season breakdown (rich dataset only)
  internationalCaps?: number; // not present in the current dataset
}

// FIFA World Cup player (public/data/worldcup.json). Carries a `nationality`
// alias (= country) so it's interchangeable with Player in search/keyboard UI.
export interface WCPlayer {
  id: string;
  name: string;
  country: string;
  nationality: string;
  position: "GK" | "DEF" | "MID" | "FWD";
  wcGoals: number;
  wcYellowCards: number;
  wcRedCards: number;
  tournaments: number[];
  wcTournamentCount: number;
  wcTitles: number[];
  isChampion: boolean;
  goldenBoots: number[];
  scoredAt: number[];
  continent: string;
  birthYear: number | null;
}

import { getVariant, GameVariant } from "./gameVariant";

let _db: Player[] | null = null;
let _searchIndex: { norm: string; player: Player }[] = [];
let _wc: WCPlayer[] | null = null;
let _wcIndex: { norm: string; player: WCPlayer }[] = [];
let _cl: Player[] | null = null;
let _clIndex: { norm: string; player: Player }[] = [];

// Strip diacritics / special letters so "Ødegaard" matches when typing "od",
// "Cédric" matches "cedric", etc. Applies to every accented/special letter.
export function normalise(s: string): string {
  return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/ø/g, "o").replace(/æ/g, "ae").replace(/å/g, "a")
    .replace(/ð/g, "d").replace(/þ/g, "th").replace(/ß/g, "ss")
    .replace(/ł/g, "l").replace(/đ/g, "d").replace(/ħ/g, "h").replace(/ı/g, "i")
    .replace(/[-'.]/g, " ").replace(/\s+/g, " ").trim(); // hyphens/apostrophes ≈ space (double-barrel names)
}

// The real players.json is a wrapper object: { generated, seasons_covered,
// total_players, players: [...] }. Older synthetic test data was a bare array.
// Accept either shape so the engine always gets the player array.
function extractPlayers(raw: unknown): Player[] {
  if (Array.isArray(raw)) return raw as Player[];
  if (raw && typeof raw === "object" && Array.isArray((raw as { players?: unknown }).players)) {
    return (raw as { players: Player[] }).players;
  }
  throw new Error("players.json has an unexpected shape (no players array)");
}

export async function loadPlayers(): Promise<Player[]> {
  if (_db) return _db;
  const res = await fetch("/data/players.json");
  if (!res.ok) throw new Error("Failed to load player database");
  _db = extractPlayers(await res.json());
  _searchIndex = _db.map((p) => ({ norm: normalise(p.name), player: p }));
  return _db!;
}

export function getDb(): Player[] {
  return _db ?? [];
}

// ── Champions League dataset (same Player schema; pl* fields hold CL stats) ─────
export async function loadChampions(): Promise<Player[]> {
  if (_cl) return _cl;
  const res = await fetch("/data/champions.json");
  if (!res.ok) throw new Error("Failed to load Champions League database");
  _cl = extractPlayers(await res.json());
  _clIndex = _cl.map((p) => ({ norm: normalise(p.name), player: p }));
  return _cl!;
}

export function getCLDb(): Player[] {
  return _cl ?? [];
}

// Load whichever dataset the variant needs.
export function loadForVariant(v: GameVariant): Promise<unknown> {
  return v === "wc" ? loadWorldCup() : v === "cl" ? loadChampions() : loadPlayers();
}

// ── World Cup dataset ──────────────────────────────────────────────────────────
export async function loadWorldCup(): Promise<WCPlayer[]> {
  if (_wc) return _wc;
  const res = await fetch("/data/worldcup.json");
  if (!res.ok) throw new Error("Failed to load World Cup database");
  const raw = await res.json();
  const arr: WCPlayer[] = (Array.isArray(raw) ? raw : raw.players ?? []).map(
    (p: WCPlayer) => ({ ...p, nationality: p.country }),
  );
  _wc = arr;
  _wcIndex = arr.map((p) => ({ norm: normalise(p.name), player: p }));
  return _wc;
}
export function getWCDb(): WCPlayer[] { return _wc ?? []; }

// Search + find route to the active variant's dataset (Player or WCPlayer; both
// carry id/name/position/nationality, which is all the UI reads).
export function searchPlayers(query: string, exclude: Set<string>): Player[] {
  if (query.trim().length < 2) return [];
  const q = normalise(query);
  if (!q) return [];
  // Used players still surface (so the keyboard can show them disabled), just
  // sorted after the still-available ones.
  const used = (id: string) => (exclude.has(id) ? 1 : 0);
  const variant = getVariant();
  const index = variant === "wc" ? _wcIndex : variant === "cl" ? _clIndex : _searchIndex;
  if (variant === "pl" && !_db) return [];
  return (index as { norm: string; player: Player }[])
    .filter((e) => e.norm.includes(q))
    .sort((a, b) => used(a.player.id) - used(b.player.id))
    .slice(0, 8)
    .map((e) => e.player);
}

export function findPlayerByName(name: string): Player | undefined {
  const n = normalise(name);
  const variant = getVariant();
  if (variant === "wc" || variant === "cl") {
    const db = (variant === "wc" ? _wc : _cl) as unknown as Player[] | null;
    if (!db) return undefined;
    return db.find((p) => normalise(p.name) === n)
      ?? db.find((p) => normalise(p.name).startsWith(n))
      ?? db.find((p) => normalise(p.name).split(" ").pop() === n);
  }
  if (!_db) return undefined;
  return _db.find((p) => normalise(p.name) === n)
    ?? _db.find((p) => normalise(p.name).startsWith(n))
    ?? _db.find((p) => normalise(p.name).split(" ").pop() === n);
}

// A real, plausible-but-wrong guess for the bots: a genuine player who is as
// close as possible to a correct answer — same nation/position/club and similar
// career stats — but isn't one of them. So it reads as a true near-miss (a few
// stats out in one or two categories) rather than gibberish.
export function closeDecoy(answers: Player[], exclude: Set<string>): string | null {
  const variant = getVariant();
  const pool: Player[] = variant === "wc" ? (getWCDb() as unknown as Player[]) : variant === "cl" ? getCLDb() : getDb();
  if (!pool.length || !answers.length) {
    const rest0 = pool.filter((p) => !exclude.has(p.id));
    return rest0.length ? rest0[Math.floor(Math.random() * rest0.length)].name : null;
  }
  const blocked = new Set(exclude);
  for (const a of answers) blocked.add(a.id);

  // Pick a correct answer to shadow, then score the pool by similarity to it.
  const a = answers[Math.floor(Math.random() * answers.length)];
  const aClubs = new Set((a.clubs ?? []).map((c) => String(c).toLowerCase()));
  // Closeness on a numeric stat: 1.0 when identical, decaying with the gap.
  const near = (x: unknown, y: unknown, scale: number) => {
    const d = Math.abs((Number(x) || 0) - (Number(y) || 0));
    return 1 / (1 + d / scale);
  };

  let best: Player | null = null;
  let bestScore = -1;
  const tieBreak: Player[] = [];
  for (const p of pool) {
    if (blocked.has(p.id)) continue;
    let score = 0;
    if (p.nationality === a.nationality) score += 3;
    if (p.position === a.position) score += 3;
    if ((p.clubs ?? []).some((c) => aClubs.has(String(c).toLowerCase()))) score += 3;
    // Similar career profile — a few stats out is exactly what we want.
    score += near(p.plAppearances, a.plAppearances, 60) * 2;
    score += near(p.plGoals, a.plGoals, 25);
    score += near(p.plAssists, a.plAssists, 20);
    score += near(p.internationalCaps, a.internationalCaps, 40);
    if (score > bestScore) { bestScore = score; best = p; tieBreak.length = 0; tieBreak.push(p); }
    else if (score > bestScore - 0.5) tieBreak.push(p);
  }
  // A little variety among the closest matches so it isn't always the same name.
  if (tieBreak.length) return tieBreak[Math.floor(Math.random() * Math.min(tieBreak.length, 5))].name;
  return best ? best.name : null;
}

// Continent helpers
const EUROPEAN_NATIONALITIES = new Set([
  "English","Welsh","Scottish","Northern Irish","Irish","French","Spanish",
  "German","Italian","Portuguese","Dutch","Belgian","Swedish","Norwegian",
  "Danish","Finnish","Swiss","Austrian","Czech","Polish","Croatian",
  "Serbian","Slovakian","Hungarian","Romanian","Bulgarian","Greek",
  "Turkish","Ukrainian","Russian","Icelandic","Albanian","Slovenian",
  "Montenegrin","Bosnian","Macedonian","Latvian","Lithuanian","Estonian",
]);
const SOUTH_AMERICAN_NATIONALITIES = new Set([
  "Brazilian","Argentine","Colombian","Chilean","Uruguayan","Peruvian",
  "Ecuadorian","Venezuelan","Bolivian","Paraguayan","Trinidadian",
]);
const AFRICAN_NATIONALITIES = new Set([
  "Cote d'Ivoire","Ivorian","Ghanaian","Nigerian","Senegalese","Cameroonian",
  "Malian","Moroccan","Tunisian","Algerian","Egyptian","Congolese","Togolese",
  "Guinean","South African","Zimbabwean","Zambian","Ethiopian",
]);

export function isEuropean(p: Player) { return EUROPEAN_NATIONALITIES.has(p.nationality); }
export function isSouthAmerican(p: Player) { return SOUTH_AMERICAN_NATIONALITIES.has(p.nationality); }
export function isAfrican(p: Player) { return AFRICAN_NATIONALITIES.has(p.nationality); }
export function isBritishOrIrish(p: Player) {
  return ["English","Welsh","Scottish","Northern Irish","Irish"].includes(p.nationality);
}
