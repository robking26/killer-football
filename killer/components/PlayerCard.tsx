"use client";
import { motion, AnimatePresence } from "framer-motion";
import { KillerPlayer } from "@/lib/killerStore";

interface Props {
  player: KillerPlayer;
  isActive: boolean;
  position: number;
  justLostLife?: boolean;
  justEliminated?: boolean;
}

export default function PlayerCard({
  player,
  isActive,
  position,
  justLostLife,
  justEliminated,
}: Props) {
  const eliminated = player.isEliminated;

  return (
    <motion.div
      layout
      className={`
        relative rounded-2xl px-4 py-3 flex items-center gap-3
        ${isActive ? "active-player-card" : ""}
        ${justEliminated ? "eliminated-flash" : ""}
      `}
      style={{
        background: eliminated ? "#0F1318" : isActive ? "#161B23" : "#0F1318",
        border: isActive
          ? "1px solid rgba(0,212,255,0.4)"
          : eliminated
          ? "1px solid #1E2530"
          : "1px solid #1E2530",
        opacity: eliminated ? 0.45 : 1,
        transition: "opacity 0.4s ease",
      }}
      animate={justLostLife ? { scale: [1, 1.02, 0.98, 1] } : {}}
      transition={{ duration: 0.3 }}
    >
      {/* Position number */}
      <div
        className="w-7 h-7 rounded-full flex items-center justify-center font-display font-black text-sm flex-shrink-0"
        style={{
          background: isActive ? "rgba(0,212,255,0.15)" : "#1E2530",
          color: isActive ? "#00D4FF" : "#4A5568",
        }}
      >
        {position}
      </div>

      {/* Name + typing */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p
            className="font-body font-semibold text-sm truncate"
            style={{ color: eliminated ? "#4A5568" : "#fff" }}
          >
            {player.name}
          </p>
          {player.isHost && !eliminated && (
            <span
              className="font-body text-xs px-1.5 py-0.5 rounded"
              style={{ background: "rgba(0,212,255,0.1)", color: "#00D4FF", fontSize: "10px" }}
            >
              HOST
            </span>
          )}
        </div>

        {/* Typing indicator */}
        <AnimatePresence>
          {player.isTyping && !eliminated && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              className="flex items-center gap-1 mt-0.5"
            >
              <div className="typing-dot" />
              <div className="typing-dot" />
              <div className="typing-dot" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Spectating label */}
        {eliminated && (
          <p className="font-body text-xs" style={{ color: "#4A5568" }}>
            💀 Spectating
          </p>
        )}
      </div>

      {/* Lives */}
      <div className="flex gap-1 flex-shrink-0">
        {Array.from({ length: 3 }).map((_, i) => (
          <motion.span
            key={i}
            animate={justLostLife && i === player.lives ? { scale: [1, 1.5, 0.8, 1] } : {}}
            transition={{ duration: 0.4, delay: i * 0.05 }}
            style={{
              fontSize: "13px",
              opacity: i < player.lives ? 1 : 0.15,
              filter: i < player.lives && isActive ? "drop-shadow(0 0 4px #ff4444)" : undefined,
            }}
          >
            {i < player.lives ? "❤️" : "🩶"}
          </motion.span>
        ))}
      </div>

      {/* Active indicator bar */}
      {isActive && (
        <motion.div
          layoutId="active-bar"
          className="absolute left-0 top-3 bottom-3 w-0.5 rounded-full"
          style={{ background: "#00D4FF", boxShadow: "0 0 8px #00D4FF" }}
        />
      )}
    </motion.div>
  );
}
