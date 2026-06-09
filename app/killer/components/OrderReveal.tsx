"use client";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useKillerStore } from "@/lib/killerStore";

interface Props {
  onDone: () => void;
}

export default function OrderReveal({ onDone }: Props) {
  const { turnOrder, players } = useKillerStore();
  const [revealed, setRevealed] = useState<number>(-1);
  const [done, setDone] = useState(false);

  const ordered = turnOrder
    .map((id) => players.find((p) => p.id === id))
    .filter(Boolean);

  useEffect(() => {
    if (ordered.length === 0) return;

    // Reveal one by one
    let i = 0;
    const interval = setInterval(() => {
      setRevealed(i);
      i++;
      if (i >= ordered.length) {
        clearInterval(interval);
        setTimeout(() => {
          setDone(true);
          setTimeout(onDone, 800);
        }, 1200);
      }
    }, 600);

    return () => clearInterval(interval);
  }, [ordered.length, onDone]);

  return (
    <div className="flex flex-col items-center justify-center h-full px-6">
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-10"
      >
        <p className="font-body text-xs uppercase tracking-widest mb-2" style={{ color: "#4A5568" }}>
          Round Order
        </p>
        <h2 className="font-display font-black text-5xl uppercase text-white">
          The Draw 🎲
        </h2>
      </motion.div>

      <div className="w-full max-w-sm flex flex-col gap-3">
        <AnimatePresence>
          {ordered.map((player, idx) => (
            <motion.div
              key={player!.id}
              initial={{ opacity: 0, x: -40, scale: 0.95 }}
              animate={idx <= revealed ? { opacity: 1, x: 0, scale: 1 } : { opacity: 0, x: -40, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 300, damping: 25 }}
              className="flex items-center gap-4 rounded-2xl px-5 py-4 scan-reveal"
              style={{
                background: "#161B23",
                border: idx === 0 ? "1px solid rgba(0,212,255,0.4)" : "1px solid #1E2530",
              }}
            >
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center font-display font-black text-xl flex-shrink-0"
                style={{
                  background: idx === 0
                    ? "linear-gradient(135deg, #00D4FF, #0090CC)"
                    : "#1E2530",
                  color: idx === 0 ? "#080A0F" : "#4A5568",
                }}
              >
                {idx + 1}
              </div>
              <div className="flex-1">
                <p className="font-display font-black text-xl uppercase text-white leading-tight">
                  {player!.name}
                </p>
                {idx === 0 && (
                  <p className="font-body text-xs" style={{ color: "#00D4FF" }}>
                    Goes first
                  </p>
                )}
              </div>
              <div className="flex gap-1">
                {Array.from({ length: 3 }).map((_, li) => (
                  <span key={li} style={{ fontSize: "12px" }}>❤️</span>
                ))}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {done && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mt-10"
          >
            <p className="font-display font-black text-3xl uppercase gradient-text text-center">
              Let's Go! ⚽
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
