// difficulty.ts — the three play difficulties and how they shape the game.
//   Rookie : easy questions every round; suggestions show nation + position.
//   Decent : easy → medium (capped); suggestions show nation + position.
//   Brutal : progressive, as-is; suggestions hide nation + position.
export type Difficulty = "rookie" | "decent" | "brutal";

export const DIFFICULTIES: { key: Difficulty; label: string; hint: string }[] = [
  { key: "rookie", label: "Rookie", hint: "Easy" },
  { key: "decent", label: "Decent", hint: "Medium" },
  { key: "brutal", label: "Brutal", hint: "Hard" },
];

// Map the real round to the round the question engine should target.
export function effectiveRound(round: number, d: Difficulty): number {
  const r = Math.max(1, Math.floor(round));
  if (d === "rookie") return 1 + ((r - 1) % 2); // 1,2,1,2 — always easy
  if (d === "decent") return Math.min(r, 5);     // easy → medium, then held
  return r;                                       // brutal — progressive
}

// vs-bots: how often the AI answers correctly, tied to the chosen difficulty.
// Tuned down ~15% from the original 0.45/0.65/0.85 so bots feel a touch more
// beatable while their wrong guesses stay believably close.
export function botSkillFor(d: Difficulty): number {
  return d === "rookie" ? 0.38 : d === "decent" ? 0.55 : 0.72;
}
