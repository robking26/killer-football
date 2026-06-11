"use client";
// PlayerTray — compact, scrollable roster pinned to the bottom of GameScreen.
// Active players first (in turn order) so everyone can see lives + whose turn
// it is; eliminated players sit in their own section beneath, ordered by when
// they went out.
import { motion } from "framer-motion";
import { KillerPlayer } from "@/lib/killerStore";
import PlayerAvatar from "./PlayerAvatar";

interface Props {
  players: KillerPlayer[];
  turnOrder: string[];
  activePlayerId: string;
  nextPlayerId: string;
  myPlayerId: string;
  justLostLife: string | null;
}

function Lives({ lives, flash }: { lives: number; flash: boolean }) {
  const slots = Math.min(Math.max(3, lives), 5);
  return (
    <div className="flex gap-0.5 flex-shrink-0">
      {Array.from({ length: slots }).map((_, i) => (
        <motion.span
          key={i}
          animate={flash && i === lives ? { scale: [1, 1.5, 0.8, 1] } : {}}
          transition={{ duration: 0.4, delay: i * 0.04 }}
          style={{ fontSize: "11px", opacity: i < lives ? 1 : 0.18 }}
        >
          {i < lives ? "❤️" : "🩶"}
        </motion.span>
      ))}
    </div>
  );
}

export default function PlayerTray({ players, turnOrder, activePlayerId, nextPlayerId, myPlayerId, justLostLife }: Props) {
  const byId = (id: string) => players.find((p) => p.id === id);

  // Still-in players, rotated so the player answering is on top, then the next
  // in the round-robin, and so on (skipping eliminated).
  const n = turnOrder.length;
  let startIdx = turnOrder.indexOf(activePlayerId);
  if (startIdx < 0) startIdx = 0;
  const stillIn: KillerPlayer[] = [];
  for (let k = 0; k < n; k++) {
    const p = byId(turnOrder[(startIdx + k) % n]);
    if (p && !p.isEliminated) stillIn.push(p);
  }

  // Eliminated players at the bottom, in order of elimination.
  const out = players
    .filter((p) => p.isEliminated)
    .sort((a, b) => (a.eliminatedAt ?? 0) - (b.eliminatedAt ?? 0));

  return (
    <div
      className="flex-shrink-0"
      style={{
        background: "var(--app-bg)",
        borderTop: "1px solid var(--line)",
        maxHeight: "38vh",
        overflowY: "auto",
        paddingBottom: "calc(env(safe-area-inset-bottom, 8px) + 8px)",
      }}
    >
      <div className="px-4 pt-3 flex flex-col gap-1.5">
        <p className="font-body text-[10px] uppercase tracking-widest" style={{ color: "#4A5568" }}>
          In · {stillIn.length}
        </p>

        {stillIn.map((player) => {
          const isActive = player.id === activePlayerId;
          const isNext = player.id === nextPlayerId;
          const isMe = player.id === myPlayerId;
          const avatarIndex = players.findIndex((p) => p.id === player.id);
          const turnPos = turnOrder.indexOf(player.id) + 1;
          return (
            <motion.div
              layout
              key={player.id}
              animate={justLostLife === player.id ? { x: [0, -3, 3, 0] } : {}}
              transition={{ duration: 0.3 }}
              className="relative flex items-center gap-2.5 rounded-xl px-2.5 py-2"
              style={{
                background: isActive ? "var(--card)" : "var(--card-2)",
                border: isActive ? "1px solid rgba(var(--accent-rgb),0.45)" : "1px solid var(--line)",
              }}
            >
              <PlayerAvatar index={avatarIndex >= 0 ? avatarIndex : turnPos} size={26} label={String(turnPos)} glow={isActive} />
              <div className="flex-1 min-w-0 flex items-center gap-1.5">
                <span className="font-body font-semibold text-[13px] truncate text-white">{player.name}</span>
                {isMe && (
                  <span className="font-body rounded px-1 py-0.5 flex-shrink-0" style={{ background: "rgba(var(--accent-rgb),0.12)", color: "var(--accent)", fontSize: "9px" }}>YOU</span>
                )}
                {player.isHost && (
                  <span className="font-body rounded px-1 py-0.5 flex-shrink-0" style={{ background: "var(--line)", color: "#4A5568", fontSize: "9px" }}>HOST</span>
                )}
              </div>

              {isActive ? (
                <span className="font-body text-[10px] uppercase tracking-wide flex-shrink-0 flex items-center gap-1" style={{ color: "var(--accent)" }}>
                  <span className="answering-dot" /> Answering
                </span>
              ) : isNext ? (
                <span className="font-body text-[10px] uppercase tracking-wide flex-shrink-0" style={{ color: "#4A5568" }}>
                  Next
                </span>
              ) : null}

              <Lives lives={player.lives} flash={justLostLife === player.id} />
            </motion.div>
          );
        })}

        {out.length > 0 && (
          <>
            <p className="font-body text-[10px] uppercase tracking-widest mt-2" style={{ color: "#4A5568" }}>
              Out · {out.length}
            </p>
            {out.map((player) => (
              <div
                key={player.id}
                className="flex items-center gap-2.5 rounded-xl px-2.5 py-1.5"
                style={{ background: "#0B0E13", border: "1px solid var(--card)", opacity: 0.6 }}
              >
                <span className="flex-shrink-0 text-center" style={{ width: 26, fontSize: "14px" }}>💀</span>
                <span className="flex-1 min-w-0 font-body text-[13px] truncate" style={{ color: "#4A5568" }}>
                  {player.name}
                </span>
                <span className="font-body text-[10px] flex-shrink-0" style={{ color: "#4A5568" }}>
                  {player.eliminatedAt ? `${ordinal(player.eliminatedAt)} out` : "out"}
                </span>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
