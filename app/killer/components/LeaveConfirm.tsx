"use client";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface Props {
  roomCode: string;
  playerName: string;
  playerId: string;
  isHost: boolean;
  allPlayerIds: string[];
  onStay: () => void;
  onLeave: () => void;
  onTriggerVote: (targetId: string) => void; // host calls this when someone reconnects
  reconnectedPlayer?: { id: string; name: string } | null;
  votes?: Record<string, boolean>; // playerId → voted to stay
  totalVoters?: number;
}

// ── Leave intercept hook ──────────────────────────────────────────────────────
export function useLeaveIntercept(active: boolean, onIntercept: () => void) {
  useEffect(() => {
    if (!active) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
      return "";
    };

    // Intercept back button / navigation
    const handlePopState = (e: PopStateEvent) => {
      e.preventDefault();
      window.history.pushState(null, "", window.location.href);
      onIntercept();
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("popstate", handlePopState);
    // Push a state so we can catch popstate
    window.history.pushState(null, "", window.location.href);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [active, onIntercept]);
}

// ── Leave confirmation dialog ─────────────────────────────────────────────────
export function LeaveConfirmDialog({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] flex items-center justify-center px-6"
        style={{ background: "rgba(8,10,15,0.92)", backdropFilter: "blur(12px)" }}
      >
        <motion.div
          initial={{ scale: 0.9, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.9, y: 20 }}
          className="w-full max-w-sm rounded-3xl p-6 text-center"
          style={{ background: "#161B23", border: "1px solid #1E2530" }}
        >
          <div className="text-5xl mb-4">🚪</div>
          <h2 className="font-display font-black text-3xl uppercase text-white mb-2">Leave the game?</h2>
          <p className="font-body text-sm mb-8" style={{ color: "#4A5568" }}>
            You'll lose your lives and be eliminated. Your mates will still be playing.
          </p>
          <button
            className="btn-press w-full py-4 rounded-2xl font-display font-black text-xl uppercase mb-3"
            style={{ background: "linear-gradient(135deg, #00D4FF, #0090CC)", color: "#080A0F" }}
            onClick={onStay}
          >
            Stay in the game
          </button>
          <button
            className="btn-press w-full py-4 rounded-2xl font-display font-black text-xl uppercase"
            style={{ background: "#0F1318", color: "#FF3B3B", border: "1px solid rgba(255,59,59,0.3)" }}
            onClick={onLeave}
          >
            Leave
          </button>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

// ── Rejoin vote overlay (shown when someone comes back) ───────────────────────
export function RejoinVoteOverlay({
  reconnectedName,
  votes,
  totalVoters,
  onVote,
  hasVoted,
}: {
  reconnectedName: string;
  votes: number;
  totalVoters: number;
  onVote: (stayOn: boolean) => void;
  hasVoted: boolean;
}) {
  const needed = totalVoters; // unanimous
  const remaining = needed - votes;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="fixed inset-0 z-[90] flex items-end justify-center pb-8 px-6"
        style={{ background: "rgba(8,10,15,0.7)", backdropFilter: "blur(6px)" }}
      >
        <motion.div
          initial={{ y: 60 }}
          animate={{ y: 0 }}
          className="w-full max-w-sm rounded-3xl p-6"
          style={{ background: "#161B23", border: "1px solid rgba(255,184,0,0.3)" }}
        >
          <div className="text-center mb-4">
            <div className="text-4xl mb-2">🔄</div>
            <h2 className="font-display font-black text-2xl uppercase text-white">
              {reconnectedName} is back!
            </h2>
            <p className="font-body text-sm mt-1" style={{ color: "#4A5568" }}>
              Unanimous vote needed to continue the game
            </p>
          </div>

          {/* Vote progress */}
          <div className="mb-4 rounded-xl p-3 text-center" style={{ background: "#0F1318" }}>
            <p className="font-display font-black text-3xl" style={{ color: "#FFB800" }}>
              {votes}/{needed}
            </p>
            <p className="font-body text-xs" style={{ color: "#4A5568" }}>
              {remaining > 0 ? `${remaining} more vote${remaining > 1 ? "s" : ""} needed` : "All voted!"}
            </p>
          </div>

          {!hasVoted ? (
            <div className="flex gap-3">
              <button
                className="btn-press flex-1 py-4 rounded-2xl font-display font-black text-lg uppercase"
                style={{ background: "linear-gradient(135deg, #00D4FF, #0090CC)", color: "#080A0F" }}
                onClick={() => onVote(true)}
              >
                ✓ Continue
              </button>
              <button
                className="btn-press flex-1 py-4 rounded-2xl font-display font-black text-lg uppercase"
                style={{ background: "#0F1318", color: "#FF3B3B", border: "1px solid rgba(255,59,59,0.3)" }}
                onClick={() => onVote(false)}
              >
                ✗ End
              </button>
            </div>
          ) : (
            <p className="text-center font-body text-sm" style={{ color: "#4A5568" }}>
              Waiting for other players…
            </p>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
