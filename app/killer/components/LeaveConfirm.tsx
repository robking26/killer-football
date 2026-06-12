"use client";
import { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";

// ── Leave intercept hook ──────────────────────────────────────────────────────
// Traps the back button so a mid-game exit asks for confirmation. The callback
// is held in a ref so the effect runs ONCE (keyed only on `active`) — otherwise
// a fresh `onIntercept` closure each render re-ran the effect and called
// history.pushState on every render, which iOS Safari caps at 100/30s and
// throws a SecurityError (an iPhone-only crash; other browsers don't limit it).
export function useLeaveIntercept(active: boolean, onIntercept: () => void) {
  const cb = useRef(onIntercept);
  cb.current = onIntercept;
  const trapped = useRef(false);

  useEffect(() => {
    if (!active) return;

    // Always wrap history calls: iOS Safari throws a SecurityError once they
    // exceed 100 in 30s, and an uncaught throw takes the whole app down.
    const trap = () => { try { window.history.pushState(null, "", window.location.href); } catch { /* ignore iOS rate limit */ } };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
      return "";
    };

    const handlePopState = () => { trap(); cb.current(); };

    // Lay the trap a single time for the whole game (not on every re-render).
    if (!trapped.current) { trapped.current = true; trap(); }
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [active]);
}

// ── Leave confirmation dialog ─────────────────────────────────────────────────
export function LeaveConfirmDialog({
  onStay,
  onLeave,
}: {
  onStay: () => void;
  onLeave: () => void;
}) {
  return (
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
        <h2 className="font-display font-black text-3xl uppercase text-white mb-2">
          Leave the game?
        </h2>
        <p className="font-body text-sm mb-8" style={{ color: "#4A5568" }}>
          You&apos;ll lose your lives and be eliminated. Your mates keep playing.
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
  );
}

// ── Rejoin vote overlay ───────────────────────────────────────────────────────
// Shown to all remaining players when someone disconnects and comes back.
// Unanimous vote needed to continue. If anyone votes No → game ends.
export function RejoinVoteOverlay({
  reconnectedName,
  votesFor,
  voteNeeded,
  hasVoted,
  onVote,
}: {
  reconnectedName: string;
  votesFor:        number;
  voteNeeded:      number;
  hasVoted:        boolean;
  onVote:          (continueGame: boolean) => void;
}) {
  const remaining = voteNeeded - votesFor;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[90] flex items-end justify-center pb-8 px-6"
        style={{ background: "rgba(8,10,15,0.75)", backdropFilter: "blur(8px)" }}
      >
        <motion.div
          initial={{ y: 80 }}
          animate={{ y: 0 }}
          exit={{ y: 80 }}
          transition={{ type: "spring", stiffness: 260, damping: 24 }}
          className="w-full max-w-sm rounded-3xl p-6"
          style={{ background: "#161B23", border: "1px solid rgba(255,184,0,0.35)" }}
        >
          {/* Header */}
          <div className="text-center mb-5">
            <div className="text-4xl mb-2">🚪</div>
            <h2 className="font-display font-black text-2xl uppercase text-white leading-tight">
              {reconnectedName} has left
            </h2>
            <p className="font-body text-sm mt-1" style={{ color: "#4A5568" }}>
              Unanimous vote needed to carry on without them
            </p>
          </div>

          {/* Vote count */}
          <div
            className="rounded-2xl p-4 mb-5 text-center"
            style={{ background: "#0F1318", border: "1px solid #1E2530" }}
          >
            <p
              className="font-display font-black text-4xl leading-none"
              style={{ color: "#FFB800" }}
            >
              {votesFor}/{voteNeeded}
            </p>
            <p className="font-body text-xs mt-1" style={{ color: "#4A5568" }}>
              {remaining > 0
                ? `${remaining} more vote${remaining !== 1 ? "s" : ""} needed`
                : "All voted — continuing!"}
            </p>
          </div>

          {/* Buttons */}
          {!hasVoted ? (
            <div className="flex gap-3">
              <button
                className="btn-press flex-1 py-4 rounded-2xl font-display font-black text-xl uppercase"
                style={{ background: "linear-gradient(135deg, #00D4FF, #0090CC)", color: "#080A0F" }}
                onClick={() => onVote(true)}
              >
                ✓ Continue
              </button>
              <button
                className="btn-press flex-1 py-4 rounded-2xl font-display font-black text-xl uppercase"
                style={{ background: "#0F1318", color: "#FF3B3B", border: "1px solid rgba(255,59,59,0.3)" }}
                onClick={() => onVote(false)}
              >
                ✗ End
              </button>
            </div>
          ) : (
            <div className="text-center py-2">
              <p className="font-body text-sm" style={{ color: "#4A5568" }}>
                Waiting for other players…
              </p>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
