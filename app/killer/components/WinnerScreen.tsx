"use client";
import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { KillerPlayer } from "@/lib/killerStore";
import confetti from "canvas-confetti";

interface Props {
  winner: KillerPlayer;
  players: KillerPlayer[];
  onPlayAgain: () => void;
}

export default function WinnerScreen({ winner, players, onPlayAgain }: Props) {
  const fired = useRef(false);

  useEffect(() => {
    if (fired.current) return;
    fired.current = true;

    // FC-style confetti burst — cyan + white
    const burst = (particleRatio: number, opts: confetti.Options) => {
      confetti({
        origin: { y: 0.6 },
        ...opts,
        particleCount: Math.floor(200 * particleRatio),
        colors: ["#00D4FF", "#ffffff", "#0090CC", "#FFB800"],
      });
    };

    burst(0.25, { spread: 26, startVelocity: 55 });
    burst(0.2, { spread: 60 });
    burst(0.35, { spread: 100, decay: 0.91, scalar: 0.8 });
    burst(0.1, { spread: 120, startVelocity: 25, decay: 0.92, scalar: 1.2 });
    burst(0.1, { spread: 120, startVelocity: 45 });
  }, []);

  const eliminated = players.filter((p) => p.isEliminated);

  return (
    <div className="flex flex-col items-center justify-center h-full px-6 relative">
      {/* Champion badge */}
      <motion.div
        initial={{ opacity: 0, scale: 0.5 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 18, delay: 0.2 }}
        className="mb-6"
      >
        <div
          className="w-24 h-24 rounded-full flex items-center justify-center"
          style={{
            background: "linear-gradient(135deg, #FFD700, #FFB800)",
            boxShadow: "0 0 60px rgba(255,184,0,0.4)",
          }}
        >
          <span style={{ fontSize: "48px" }}>🏆</span>
        </div>
      </motion.div>

      {/* Winner name */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="text-center mb-2"
      >
        <p className="font-body text-xs uppercase tracking-widest mb-2" style={{ color: "#4A5568" }}>
          Winner
        </p>
        <h1
          className="font-display font-black uppercase leading-none gradient-text-gold"
          style={{ fontSize: "clamp(44px, 12vw, 72px)", letterSpacing: "-0.02em" }}
        >
          {winner.name}
        </h1>
      </motion.div>

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
        className="font-body text-sm mb-10 text-center"
        style={{ color: "#4A5568" }}
      >
        Last man standing 🎯
      </motion.p>

      {/* Eliminated order */}
      {eliminated.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7 }}
          className="w-full max-w-sm mb-8"
        >
          <p className="font-body text-xs uppercase tracking-widest mb-3 text-center" style={{ color: "#4A5568" }}>
            Eliminated
          </p>
          <div className="flex flex-col gap-2">
            {[...eliminated].reverse().map((p, i) => (
              <div
                key={p.id}
                className="flex items-center gap-3 rounded-2xl px-4 py-3"
                style={{ background: "#0F1318", border: "1px solid #1E2530", opacity: 0.6 }}
              >
                <span style={{ fontSize: "16px" }}>💀</span>
                <p className="font-body text-sm" style={{ color: "#4A5568" }}>{p.name}</p>
                <div className="ml-auto flex gap-1">
                  {Array.from({ length: 3 }).map((_, li) => (
                    <span key={li} style={{ fontSize: "10px", opacity: 0.2 }}>🩶</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Play again */}
      <motion.button
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.9 }}
        className="btn-press w-full max-w-sm py-5 rounded-2xl font-display font-black uppercase text-2xl tracking-wide"
        style={{
          background: "linear-gradient(135deg, #00D4FF 0%, #0090CC 100%)",
          color: "#080A0F",
          boxShadow: "0 0 40px rgba(0,212,255,0.2)",
        }}
        onClick={onPlayAgain}
      >
        Play Again ⚽
      </motion.button>
    </div>
  );
}
