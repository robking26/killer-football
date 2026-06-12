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
  seasons: string[];
  internationalCaps: number;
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

import { getVariant } from "./gameVariant";

let _db: Player[] | null = null;
let _searchIndex: { norm: string; player: Player }[] = [];
let _wc: WCPlayer[] | null = null;
let _wcIndex: { norm: string; player: WCPlayer }[] = [];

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
  if (getVariant() === "wc") {
    return _wcIndex
      .filter((e) => e.norm.includes(q))
      .sort((a, b) => used(a.player.id) - used(b.player.id))
      .slice(0, 8)
      .map((e) => e.player) as unknown as Player[];
  }
  if (!_db) return [];
  return _searchIndex
    .filter((e) => e.norm.includes(q))
    .sort((a, b) => used(a.player.id) - used(b.player.id))
    .slice(0, 8)
    .map((e) => e.player);
}

export function findPlayerByName(name: string): Player | undefined {
  const n = normalise(name);
  if (getVariant() === "wc") {
    const hit = _wc?.find((p) => normalise(p.name) === n)
      ?? _wc?.find((p) => normalise(p.name).startsWith(n))
      ?? _wc?.find((p) => normalise(p.name).split(" ").pop() === n);
    return hit as unknown as Player | undefined;
  }
  if (!_db) return undefined;
  return _db.find((p) => normalise(p.name) === n)
    ?? _db.find((p) => normalise(p.name).startsWith(n))
    ?? _db.find((p) => normalise(p.name).split(" ").pop() === n);
}

// A real, plausible-but-wrong guess for the bots: a genuine player who shares a
// nationality (and ideally position) with a correct answer, but isn't one of
// them — so it reads as a near-miss rather than gibberish.
export function closeDecoy(answers: Player[], exclude: Set<string>): string | null {
  const pool: Player[] = getVariant() === "wc" ? (getWCDb() as unknown as Player[]) : getDb();
  if (!pool.length) return null;
  const blocked = new Set(exclude);
  for (const a of answers) blocked.add(a.id);

  for (let t = 0; t < 6 && answers.length; t++) {
    const a = answers[Math.floor(Math.random() * answers.length)];
    // Same nation + same position is closest; fall back to same nation.
    let near = pool.filter((p) => !blocked.has(p.id) && p.nationality === a.nationality && p.position === a.position);
    if (!near.length) near = pool.filter((p) => !blocked.has(p.id) && p.nationality === a.nationality);
    if (near.length) return near[Math.floor(Math.random() * near.length)].name;
  }
  const rest = pool.filter((p) => !blocked.has(p.id));
  return rest.length ? rest[Math.floor(Math.random() * rest.length)].name : null;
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
