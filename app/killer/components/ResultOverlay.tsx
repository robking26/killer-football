"use client";
import { motion, AnimatePresence } from "framer-motion";

interface Props {
  show: boolean;
  playerName: string;
  correct: boolean;
  answer?: string;
  question?: string;
  sampleAnswers?: string[];
  timedOut?: boolean;
  remainingLives?: number;
  isEliminated?: boolean;
}

export default function ResultOverlay({
  show,
  playerName,
  correct,
  answer,
  question,
  sampleAnswers = [],
  timedOut,
  remainingLives = 0,
  isEliminated,
}: Props) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center pb-8 px-6"
          style={{ background: "rgba(8,10,15,0.85)", backdropFilter: "blur(8px)" }}
        >
          <motion.div
            initial={{ y: 60, scale: 0.95 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 60, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 280, damping: 26 }}
            className="w-full max-w-sm rounded-3xl overflow-hidden"
            style={{
              background: "#161B23",
              border: correct
                ? "1px solid rgba(0,212,255,0.3)"
                : isEliminated
                ? "1px solid rgba(255,59,59,0.5)"
                : "1px solid rgba(255,59,59,0.25)",
            }}
          >
            {/* Result header */}
            <div
              className="px-6 py-6 text-center"
              style={{
                background: correct
                  ? "rgba(0,212,255,0.06)"
                  : isEliminated
                  ? "rgba(255,59,59,0.1)"
                  : "rgba(255,59,59,0.06)",
              }}
            >
              <div className="text-5xl mb-3">
                {isEliminated ? "💀" : correct ? "✅" : timedOut ? "⏰" : "❌"}
              </div>
              <p
                className="font-display font-black text-3xl uppercase leading-tight"
                style={{ color: correct ? "#00D4FF" : isEliminated ? "#FF3B3B" : "#FF3B3B" }}
              >
                {isEliminated
                  ? `${playerName} OUT`
                  : correct
                  ? "Correct!"
                  : timedOut
                  ? "Time's Up"
                  : "Wrong!"}
              </p>
              <p className="font-body text-sm mt-1" style={{ color: "#4A5568" }}>
                {isEliminated
                  ? `${playerName} has been eliminated 💀`
                  : correct
                  ? `${playerName} keeps their lives`
                  : `${playerName} loses a life · ${remainingLives} remaining`}
              </p>
            </div>

            {/* Question + answer recap (shown for both correct and wrong) */}
            <div className="px-6 py-4">
              {question && (
                <div className="mb-3">
                  <p className="font-body text-xs uppercase tracking-widest mb-1" style={{ color: "#4A5568" }}>
                    Question
                  </p>
                  <p className="font-body text-sm leading-snug text-white">{question}</p>
                </div>
              )}

              {answer ? (
                <p className="font-body text-sm mb-3" style={{ color: "#4A5568" }}>
                  Answered:{" "}
                  <span style={{ color: correct ? "#00D4FF" : "#fff" }}>&ldquo;{answer}&rdquo;</span>
                </p>
              ) : timedOut ? (
                <p className="font-body text-sm mb-3" style={{ color: "#4A5568" }}>
                  No answer — ran out of time
                </p>
              ) : null}

              {!correct && sampleAnswers.length > 0 && (
                <>
                  <p className="font-body text-xs uppercase tracking-widest mb-2" style={{ color: "#4A5568" }}>
                    Possible answers
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {sampleAnswers.slice(0, 5).map((name) => (
                      <span
                        key={name}
                        className="font-body text-xs px-3 py-1.5 rounded-full"
                        style={{ background: "#0F1318", border: "1px solid #1E2530", color: "#fff" }}
                      >
                        {name}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Lives remaining visual */}
            {!isEliminated && (
              <div className="px-6 pb-5 flex justify-center gap-2">
                {Array.from({ length: Math.min(Math.max(3, remainingLives), 5) }).map((_, i) => (
                  <span
                    key={i}
                    style={{
                      fontSize: "20px",
                      opacity: i < remainingLives ? 1 : 0.15,
                    }}
                  >
                    {i < remainingLives ? "❤️" : "🩶"}
                  </span>
                ))}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
