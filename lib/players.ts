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

let _db: Player[] | null = null;
let _searchIndex: { norm: string; player: Player }[] = [];

// Strip diacritics / special letters so "Ødegaard" matches when typing "od",
// "Cédric" matches "cedric", etc. Applies to every accented/special letter.
export function normalise(s: string): string {
  return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/ø/g, "o").replace(/æ/g, "ae").replace(/å/g, "a")
    .replace(/ð/g, "d").replace(/þ/g, "th").replace(/ß/g, "ss")
    .replace(/ł/g, "l").replace(/đ/g, "d").replace(/ħ/g, "h").replace(/ı/g, "i");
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

export function searchPlayers(query: string, exclude: Set<string>): Player[] {
  if (!_db || query.trim().length < 2) return [];
  const q = normalise(query);
  if (!q) return [];
  return _searchIndex
    .filter((e) => !exclude.has(e.player.id) && e.norm.includes(q))
    .slice(0, 8)
    .map((e) => e.player);
}

export function findPlayerByName(name: string): Player | undefined {
  if (!_db) return undefined;
  const n = normalise(name);
  return _db.find((p) => normalise(p.name) === n)
    ?? _db.find((p) => normalise(p.name).startsWith(n))
    ?? _db.find((p) => normalise(p.name).split(" ").pop() === n);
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
