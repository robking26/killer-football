// gameVariant.ts — which dataset/engine the game is currently running.
// 'pl' = Premier League (default), 'wc' = FIFA World Cup, 'cl' = UEFA Champions
// League. The question engine and player search both read this so the same game
// loop can drive any of them.
export type GameVariant = "pl" | "wc" | "cl";

let _variant: GameVariant = "pl";
export function setVariant(v: GameVariant): void { _variant = v; }
export function getVariant(): GameVariant { return _variant; }

// Per-variant UI metadata (home route, theme class, titles, share tag).
export const VARIANT_META: Record<GameVariant, { home: string; theme: string; title: string; sub: string; from: string }> = {
  pl: { home: "/prem", theme: "", title: "Prem Killer", sub: "Premier League trivia · last man standing", from: "prem" },
  wc: { home: "/worldcup", theme: "theme-wc", title: "World Cup Killer", sub: "World Cup trivia · last man standing", from: "worldcup" },
  cl: { home: "/championsleague", theme: "theme-cl", title: "Champions League Killer", sub: "Champions League trivia · last man standing", from: "championsleague" },
};
