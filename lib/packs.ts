// packs.ts — the selectable question packs. The homepage shows these as premium
// FUT/Panini-style cards; the chosen pack maps to a game variant + its routes.
// Add a new pack here and it appears everywhere — designed to scale.
import { GameVariant } from "./gameVariant";

export interface Pack {
  id: string;            // route prefix: /<id>/bots etc.
  variant: GameVariant;
  name: string;          // "Premier League"
  edition: string;       // small line on the card, e.g. "92/93 — Today"
  blurb: string;         // one-liner under the title
  emoji: string;         // emblem (no copyrighted logos)
  theme: string;         // theme class applied in-game
  accent: string;        // card foil colours
  accent2: string;
  ink: string;           // text colour that reads on the foil
  players: string;       // "5,000+"
  available: boolean;
}

export const PACKS: Pack[] = [
  {
    id: "prem", variant: "pl", name: "Premier League", edition: "1992/93 — Today",
    blurb: "Every Prem player, every season", emoji: "⚽", theme: "",
    accent: "#8B5CF6", accent2: "#04F5FF", ink: "#08121f", players: "5,000+", available: true,
  },
  {
    id: "worldcup", variant: "wc", name: "World Cup", edition: "1930 — 2022",
    blurb: "Every finals, every nation", emoji: "🏆", theme: "theme-wc",
    accent: "#2D6CFF", accent2: "#2EE6A6", ink: "#06140c", players: "8,000+", available: true,
  },
  {
    id: "championsleague", variant: "cl", name: "Champions League", edition: "1992/93 — Today",
    blurb: "Europe's elite, three decades", emoji: "✦", theme: "theme-cl",
    accent: "#1B2A6B", accent2: "#4D7CFF", ink: "#eaf0ff", players: "9,000+", available: true,
  },
];

export const getPack = (id: string): Pack => PACKS.find((p) => p.id === id) ?? PACKS[0];
