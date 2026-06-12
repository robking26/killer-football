"use client";
import { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";

interface Props {
  show: boolean;
  phase: "result" | "next";
  playerName: string;
  correct: boolean;
  answer?: string;
  question?: string;
  sampleAnswers?: string[];
  timedOut?: boolean;
  remainingLives?: number;
  isEliminated?: boolean;
  nextName?: string;
  isKiller?: boolean;
}

export default function ResultOverlay({
  show,
  phase,
  playerName,
  correct,
  answer,
  question,
  sampleAnswers = [],
  timedOut,
  remainingLives = 0,
  isEliminated,
  nextName,
  isKiller,
}: Props) {
  const killerWin = !!isKiller && correct;
  const killerLoss = !!isKiller && !correct;

  // A golden confetti storm when someone conquers the Killer Question.
  useEffect(() => {
    if (show && phase === "result" && killerWin) {
      const cols = ["#FFC93C", "#FFE08A", "#00FF85", "#ffffff"];
      confetti({ particleCount: 150, spread: 115, startVelocity: 52, origin: { y: 0.42 }, colors: cols, scalar: 1.1 });
      confetti({ particleCount: 60, angle: 60, spread: 70, origin: { x: 0, y: 0.6 }, colors: cols });
      confetti({ particleCount: 60, angle: 120, spread: 70, origin: { x: 1, y: 0.6 }, colors: cols });
    }
  }, [show, phase, killerWin]);

  // Accent + headline per outcome — the Killer Question gets its own dramatic look.
  const accent = isKiller ? (correct ? "#FFC93C" : "#FF2846") : correct ? "var(--accent)" : "#FF3B3B";
  const headline = killerWin ? "Killer Slain!" : killerLoss ? "Killed" : isEliminated ? "Eliminated" : correct ? "Correct!" : timedOut ? "Time's Up" : "Wrong!";
  const bigEmoji = killerWin ? "⚔️" : killerLoss ? "☠️" : isEliminated ? "💀" : correct ? "🎯" : "💔";
  const subline = killerWin
    ? `${playerName} conquered the Killer Question`
    : killerLoss
    ? `The Killer took ${playerName} — eliminated`
    : isEliminated
    ? `${playerName} is out of the game`
    : correct
    ? `${playerName} survives the round`
    : timedOut
    ? `${playerName} ran out of time — a life lost`
    : `${playerName} loses a life`;

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center px-6"
          style={{ background: isEliminated ? "rgba(4,5,8,0.94)" : "rgba(8,10,15,0.9)", backdropFilter: "blur(10px)" }}
        >
          <AnimatePresence mode="wait">
            {phase === "result" ? (
              // ── STATE A: the result for the player who just answered ──────────
              <motion.div
                key="result"
                initial={{ scale: 0.85, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.9, opacity: 0, y: -20 }}
                transition={{ type: "spring", stiffness: 260, damping: 22 }}
                className="w-full max-w-sm text-center"
              >
                {isKiller && (
                  <motion.p
                    initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
                    className="font-display font-black uppercase mb-1" style={{ fontSize: 13, letterSpacing: "0.3em", color: accent }}>
                    ☠️ Killer Question
                  </motion.p>
                )}
                {/* Big dramatic emoji */}
                <motion.div
                  initial={{ scale: 0.2, rotate: isEliminated ? -25 : 0 }}
                  animate={
                    isEliminated
                      ? { scale: [0.2, 1.3, 1], rotate: [-25, 8, 0] }
                      : correct
                      ? { scale: [0.2, 1.25, 1] }
                      : { scale: [0.2, 1.2, 1], x: [0, -10, 10, -6, 6, 0] }
                  }
                  transition={{ duration: isEliminated ? 0.9 : 0.6 }}
                  style={{ fontSize: isEliminated ? "96px" : "80px", lineHeight: 1, filter: `drop-shadow(0 0 24px ${accent}66)` }}
                >
                  {bigEmoji}
                </motion.div>

                <motion.h1
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 }}
                  className="font-display font-black uppercase leading-none mt-3"
                  style={{ fontSize: isEliminated ? "52px" : "44px", color: accent, letterSpacing: "-0.02em",
                           textShadow: `0 0 30px ${accent}55` }}
                >
                  {headline}
                </motion.h1>

                <p className="font-body text-sm mt-2" style={{ color: "#8A93A2" }}>{subline}</p>

                {killerWin && (
                  <motion.div
                    initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 300, damping: 14, delay: 0.25 }}
                    className="inline-flex items-center gap-2 mt-4 px-4 py-2 rounded-full"
                    style={{ background: "rgba(0,255,133,0.12)", border: "1px solid rgba(0,255,133,0.4)" }}>
                    <span className="font-display font-black uppercase text-lg" style={{ color: "#3DF59B" }}>+1 Life</span>
                    <span style={{ fontSize: 18 }}>❤️</span>
                  </motion.div>
                )}

                {/* Lives */}
                {!isEliminated && !killerWin && (
                  <div className="flex justify-center items-center gap-1.5 mt-4">
                    {Array.from({ length: Math.min(Math.max(3, remainingLives + (correct ? 0 : 1)), 5) }).map((_, i) => {
                      const lost = !correct && i === remainingLives; // the heart just broken
                      return (
                        <motion.span key={i}
                          animate={lost ? { scale: [1, 1.6, 0.9, 1], rotate: [0, -8, 8, 0] } : {}}
                          transition={{ duration: 0.6, delay: 0.3 }}
                          style={{ fontSize: "22px", opacity: i < remainingLives ? 1 : lost ? 1 : 0.18 }}>
                          {i < remainingLives ? "❤️" : lost ? "💔" : "🩶"}
                        </motion.span>
                      );
                    })}
                  </div>
                )}

                {/* Question + answer recap — the focal point of the slate */}
                <div className="mt-5 w-full rounded-2xl px-5 py-5 text-left"
                  style={{ background: "var(--card-2)", border: "1px solid var(--line)" }}>
                  {question && (
                    <>
                      <p className="font-body text-[10px] uppercase tracking-[0.2em] mb-1.5" style={{ color: "#4A5568" }}>Question</p>
                      <p className="font-body font-semibold text-lg leading-snug text-white mb-4">{question}</p>
                    </>
                  )}
                  {answer ? (
                    <div>
                      <p className="font-body text-[10px] uppercase tracking-[0.2em] mb-1" style={{ color: "#4A5568" }}>
                        {correct ? "Answered" : "They said"}
                      </p>
                      <p className="font-display font-black uppercase leading-none"
                        style={{ fontSize: 26, color: correct ? "var(--accent)" : "#FF3B3B" }}>
                        {answer}
                      </p>
                    </div>
                  ) : timedOut ? (
                    <p className="font-display font-black uppercase" style={{ fontSize: 22, color: "#FF3B3B" }}>No answer given</p>
                  ) : null}

                  {!correct && sampleAnswers.length > 0 && (
                    <div className="mt-4">
                      <p className="font-body text-[10px] uppercase tracking-[0.2em] mb-2" style={{ color: "#4A5568" }}>Possible answers</p>
                      <div className="flex flex-wrap gap-2">
                        {sampleAnswers.slice(0, 5).map((name, i) => (
                          <span key={name} className="font-body text-sm px-3 py-1.5 rounded-xl"
                            style={{ background: "var(--surface2)", border: "1px solid var(--border)",
                                     color: i === 0 ? "var(--brand)" : "var(--text)", fontWeight: 700 }}>
                            {name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            ) : (
              // ── STATE B: teeing up the next player ───────────────────────────
              <motion.div
                key="next"
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 240, damping: 20 }}
                className="w-full max-w-sm text-center"
              >
                <p className="font-body text-xs uppercase tracking-[0.3em] mb-3" style={{ color: "#4A5568" }}>Up next</p>
                <motion.h1
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 200, damping: 14 }}
                  className="font-display font-black uppercase leading-none gradient-text"
                  style={{ fontSize: "clamp(40px, 12vw, 64px)", letterSpacing: "-0.02em" }}
                >
                  {nextName}
                </motion.h1>
                <motion.p
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
                  className="font-body text-sm mt-3" style={{ color: "#8A93A2" }}>
                  Get ready… ⚽
                </motion.p>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
