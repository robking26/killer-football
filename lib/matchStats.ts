// matchStats.ts — per-device accumulator of THIS match for the local player, fed
// by answer results. Read at the winner screen to record/display the match.
import { useKillerStore } from "./killerStore";
import { ResultDetail } from "./gameLogic";

export interface MatchStats {
  answered: number;
  correct: number;
  fastestMs: number | null;
  killerSurvived: number;
  furthestRound: number;
}

let m: MatchStats = fresh();
function fresh(): MatchStats { return { answered: 0, correct: 0, fastestMs: null, killerSurvived: 0, furthestRound: 0 }; }

export function resetMatchStats(): void { m = fresh(); }
export function getMatchStats(): MatchStats { return m; }

// Fold in a result if it belongs to the local (non-pass-and-play) player.
export function noteResult(r: ResultDetail): void {
  const s = useKillerStore.getState();
  if (s.localMode || !s.myPlayerId || r.playerId !== s.myPlayerId) return;
  if (r.answer && !r.timedOut) m.answered++;
  if (r.correct) m.correct++;
  if (r.correct && typeof r.ms === "number" && r.ms > 0) m.fastestMs = m.fastestMs == null ? r.ms : Math.min(m.fastestMs, r.ms);
  if (r.isKiller && r.correct) m.killerSurvived++;
  m.furthestRound = Math.max(m.furthestRound, s.round);
}
