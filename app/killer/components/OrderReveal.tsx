"use client";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useKillerStore } from "@/lib/killerStore";
import PlayerAvatar from "./PlayerAvatar";

interface Props {
  onDone: () => void;
}

export default function OrderReveal({ onDone }: Props) {
  const { turnOrder, players, isHost } = useKillerStore();
  const [revealed, setRevealed] = useState<number>(-1);
  const [done, setDone] = useState(false);

  const ordered = turnOrder
    .map((id) => players.find((p) => p.id === id))
    .filter(Boolean);

  useEffect(() => {
    if (ordered.length === 0) return;

    // Reveal one by one — then wait for the host to start (no auto-start).
    let i = 0;
    const interval = setInterval(() => {
      setRevealed(i);
      i++;
      if (i >= ordered.length) {
        clearInterval(interval);
        setTimeout(() => setDone(true), 1000);
      }
    }, 600);

    return () => clearInterval(interval);
  }, [ordered.length]);

  return (
    <div style={{ height: "100dvh", overflowY: "auto", background: "var(--app-bg)" }}>
      <div
        className="min-h-full flex flex-col items-center justify-center px-6"
        style={{ paddingTop: "max(env(safe-area-inset-top, 16px), 28px)", paddingBottom: 100 }}
      >
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-8 flex-shrink-0"
        >
          <p className="font-body text-xs uppercase tracking-widest mb-2" style={{ color: "#4A5568" }}>
            Round Order
          </p>
          <h2 className="font-display font-black text-5xl uppercase text-white">
            The Draw 🎲
          </h2>
        </motion.div>

        <div className="w-full max-w-sm flex flex-col gap-3 flex-shrink-0">
        <AnimatePresence>
          {ordered.map((player, idx) => (
            <motion.div
              key={player!.id}
              initial={{ opacity: 0, x: -40, scale: 0.95 }}
              animate={idx <= revealed ? { opacity: 1, x: 0, scale: 1 } : { opacity: 0, x: -40, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 300, damping: 25 }}
              className="flex items-center gap-4 rounded-2xl px-5 py-4 scan-reveal"
              style={{
                background: "var(--card)",
                border: idx === 0 ? "1px solid rgba(var(--accent-rgb),0.4)" : "1px solid var(--line)",
              }}
            >
              <PlayerAvatar index={idx} size={40} label={String(idx + 1)} glow={idx === 0} />
              <div className="flex-1">
                <p className="font-display font-black text-xl uppercase text-white leading-tight">
                  {player!.name}
                </p>
                {idx === 0 && (
                  <p className="font-body text-xs" style={{ color: "var(--accent)" }}>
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
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-10 w-full max-w-sm flex-shrink-0"
            >
              {isHost ? (
                <button
                  onClick={onDone}
                  className="btn-press w-full py-5 rounded-2xl font-display font-black uppercase text-2xl tracking-wide"
                  style={{ background: "linear-gradient(135deg, var(--accent) 0%, var(--accent-2) 100%)", color: "#080A0F", boxShadow: "0 0 40px rgba(var(--accent-rgb),0.25)" }}
                >
                  Start Game ⚽
                </button>
              ) : (
                <p className="font-body text-center text-sm" style={{ color: "#4A5568" }}>
                  Waiting for the host to start…
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
