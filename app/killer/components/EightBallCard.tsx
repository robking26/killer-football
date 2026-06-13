"use client";
import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { KillerQuestion } from "@/lib/killerQuestions";
import { searchPlayers } from "@/lib/players";

interface Props {
  question: KillerQuestion | null;
  available: boolean;
  isMyTurn: boolean;
  usedPlayerIds: Set<string>;
  outcome?: { playerId: string; playerName: string; correct: boolean } | null;
  onAttempt: (answer: string) => void;
}

export default function EightBallCard({ question, available, isMyTurn, usedPlayerIds, outcome, onAttempt }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [input, setInput] = useState("");
  const [suggestions, setSuggestions] = useState<{ id: string; name: string }[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  if (!available || !question) return null;

  const handleInput = (val: string) => {
    setInput(val);
    if (val.length >= 2) {
      const results = searchPlayers(val, usedPlayerIds);
      setSuggestions(results.slice(0, 4));
    } else {
      setSuggestions([]);
    }
  };

  const handleSelect = (name: string) => {
    setSuggestions([]);
    setInput("");
    // Stay expanded so the player sees the outcome / harder replacement question.
    onAttempt(name);
  };

  // Feedback for the player who just attempted (only meaningful on their turn).
  const showWrong = isMyTurn && outcome && !outcome.correct;

  return (
    <motion.div
      layout
      className={`rounded-2xl overflow-hidden eight-ball-pulse`}
      style={{
        background: "#161B23",
        border: "1px solid rgba(255,184,0,0.35)",
      }}
    >
      {/* Header */}
      <button
        className="w-full px-5 py-4 flex items-center gap-3 btn-press"
        onClick={() => isMyTurn && setExpanded((e) => !e)}
        style={{ opacity: isMyTurn ? 1 : 0.6 }}
      >
        <div
          className="w-10 h-10 rounded-full flex items-center justify-center font-display font-black text-2xl flex-shrink-0"
          style={{ background: "linear-gradient(135deg, #FFD700, #FFB800)", color: "#080A0F" }}
        >
          8
        </div>
        <div className="flex-1 text-left">
          <p className="font-display font-black text-lg uppercase leading-tight" style={{ color: "#FFB800" }}>
            The 8 Ball
          </p>
          <p className="font-body text-xs" style={{ color: showWrong ? "#FF3B3B" : "#4A5568" }}>
            {showWrong
              ? "Wrong — a harder question loaded 🔥"
              : isMyTurn
              ? "Answer correctly — gain a life 💛"
              : "Available — wait your turn"}
          </p>
        </div>
        {isMyTurn && (
          <span className="font-body text-lg" style={{ color: "#FFB800" }}>
            {expanded ? "▲" : "▼"}
          </span>
        )}
      </button>

      {/* Expanded question + input */}
      <AnimatePresence>
        {expanded && isMyTurn && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <div
              className="mx-5 mb-1"
              style={{ height: "1px", background: "rgba(255,184,0,0.15)" }}
            />
            <div className="px-5 pb-5 pt-3">
              <p className="font-body text-sm mb-1" style={{ color: "#4A5568" }}>
                Only {question.answerCount} possible answers
              </p>
              <p className="font-body font-semibold text-base mb-4 text-white leading-snug">
                {question.description}
              </p>

              <div className="relative">
                <input
                  ref={inputRef}
                  className="w-full rounded-xl px-4 py-3 font-body text-white text-sm"
                  style={{
                    background: "#0F1318",
                    border: "1px solid rgba(255,184,0,0.3)",
                  }}
                  placeholder="Type player name…"
                  value={input}
                  onChange={(e) => handleInput(e.target.value)}
                  onFocus={(e) => { e.target.placeholder = ""; }}
                  onBlur={(e) => { e.target.placeholder = "Type player name…"; }}
                  autoFocus
                />
                <AnimatePresence>
                  {suggestions.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      className="absolute top-full left-0 right-0 mt-1 rounded-xl overflow-hidden z-50"
                      style={{ background: "#1E2530", border: "1px solid #2A3340" }}
                    >
                      {suggestions.map((s) => (
                        <button
                          key={s.id}
                          className="w-full px-4 py-3 text-left font-body text-sm text-white hover:bg-[#2A3340] transition-colors"
                          onPointerDown={() => handleSelect(s.name)}
                        >
                          {s.name}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <p className="font-body text-xs mt-3 text-center" style={{ color: "#4A5568" }}>
                Wrong answer? A harder question replaces it for the next player.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
