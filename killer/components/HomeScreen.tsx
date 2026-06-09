"use client";
import { motion } from "framer-motion";

interface HomeScreenProps {
  onStart: () => void;
  pusherConfigured: boolean;
}

export default function HomeScreen({ onStart, pusherConfigured }: HomeScreenProps) {
  return (
    <div className="flex flex-col items-center justify-center h-full px-6 select-none">
      {/* Top badge */}
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mb-8"
      >
        <span
          className="text-xs font-body font-700 tracking-[0.2em] uppercase px-3 py-1 rounded-full border"
          style={{ color: "#00D4FF", borderColor: "rgba(0,212,255,0.3)", background: "rgba(0,212,255,0.06)" }}
        >
          Borky Labs
        </span>
      </motion.div>

      {/* Title */}
      <motion.div
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="text-center mb-3"
      >
        <h1
          className="font-display font-black uppercase leading-none tracking-tight"
          style={{ fontSize: "clamp(52px, 14vw, 88px)", letterSpacing: "-0.02em" }}
        >
          <span className="gradient-text">PREM</span>
        </h1>
        <h1
          className="font-display font-black uppercase leading-none"
          style={{ fontSize: "clamp(52px, 14vw, 88px)", letterSpacing: "-0.02em", color: "#fff" }}
        >
          KILLER
        </h1>
      </motion.div>

      {/* Tagline */}
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="text-center mb-12 font-body"
        style={{ color: "#4A5568", fontSize: "14px", letterSpacing: "0.05em" }}
      >
        LAST MAN STANDING · PREMIER LEAGUE TRIVIA
      </motion.p>

      {/* Pusher warning */}
      {!pusherConfigured && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="w-full max-w-sm mb-6 rounded-2xl p-4"
          style={{ background: "rgba(255,184,0,0.08)", border: "1px solid rgba(255,184,0,0.25)" }}
        >
          <p className="text-center font-body text-sm" style={{ color: "#FFB800" }}>
            ⚠️ Pusher not configured — add env vars to Vercel for network play
          </p>
        </motion.div>
      )}

      {/* CTA Button */}
      <motion.button
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        onClick={onStart}
        className="btn-press w-full max-w-sm py-5 rounded-2xl font-display font-black uppercase text-2xl tracking-wide mb-4"
        style={{
          background: "linear-gradient(135deg, #00D4FF 0%, #0090CC 100%)",
          color: "#080A0F",
          boxShadow: "0 0 40px rgba(0,212,255,0.25)",
        }}
      >
        Play Now
      </motion.button>

      {/* How to play */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="text-center"
        style={{ color: "#4A5568", fontSize: "12px" }}
      >
        <p className="font-body">Up to 8 players · 3 lives each · Last one standing wins 🏆</p>
      </motion.div>

      {/* Life icons strip */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
        className="flex gap-3 mt-8"
      >
        {["❤️","❤️","❤️"].map((e, i) => (
          <span key={i} style={{ fontSize: "20px", opacity: 1 - i * 0.15 }}>{e}</span>
        ))}
        <span style={{ fontSize: "20px", opacity: 0.3 }}>💀</span>
      </motion.div>
    </div>
  );
}
