// gameVariant.ts — which dataset/engine the game is currently running.
// 'pl' = Premier League (default), 'wc' = FIFA World Cup. The question engine
// and player search both read this so the same game loop can drive either.
export type GameVariant = "pl" | "wc";

let _variant: GameVariant = "pl";
export function setVariant(v: GameVariant): void { _variant = v; }
export function getVariant(): GameVariant { return _variant; }
