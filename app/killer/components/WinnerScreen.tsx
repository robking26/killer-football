"use client";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { KillerPlayer, useKillerStore } from "@/lib/killerStore";
import { VARIANT_META } from "@/lib/gameVariant";
import { shareLink, markWinner } from "@/lib/track";
import { useAuth } from "@/lib/auth";
import { getMatchStats, MatchStats } from "@/lib/matchStats";
import { recordChallengeMatch } from "@/lib/userStats";
import confetti from "canvas-confetti";

interface Props {
  winner: KillerPlayer;
  players: KillerPlayer[];
  onPlayAgain: () => void;
  onExit?: () => void;
  recordChallenge?: boolean; // Challenge Mates — record + show the match stats
}

export default function WinnerScreen({ winner, players, onPlayAgain, onExit, recordChallenge }: Props) {
  const fired = useRef(false);
  const recorded = useRef(false);
  const { user, configured, signInWithGoogle, signInWithApple } = useAuth();
  const [match, setMatch] = useState<MatchStats | null>(null);
  const variant = useKillerStore((s) => s.gameVariant);
  const meta = VARIANT_META[variant];
  const from = meta.from;

  // Growth: count this device as a winner (local mode or when I'm the winner).
  useEffect(() => {
    const me = useKillerStore.getState();
    if (me.localMode || winner.id === me.myPlayerId) markWinner();
  }, [winner.id]);

  // Challenge Mates: record this match for the local player (once) + snapshot it.
  useEffect(() => {
    if (!recordChallenge || recorded.current) return;
    recorded.current = true;
    const meId = useKillerStore.getState().myPlayerId;
    const m = getMatchStats();
    setMatch(m);
    const won = winner.id === meId;
    let finishPosition = 1;
    if (!won) {
      const out = [...players].filter((p) => p.isEliminated).sort((a, b) => (b.eliminatedAt ?? 0) - (a.eliminatedAt ?? 0));
      const idx = out.findIndex((p) => p.id === meId);
      finishPosition = idx >= 0 ? idx + 2 : players.length;
    }
    recordChallengeMatch({
      won, finishPosition,
      questionsAnswered: m.answered, questionsCorrect: m.correct,
      fastestMs: m.fastestMs, killerSurvived: m.killerSurvived, furthestRound: m.furthestRound,
    }).catch(() => {});
  }, [recordChallenge, winner.id, players]);

  const shareWin = () => {
    if (typeof window === "undefined") return;
    const origin = window.location.origin;
    const url = `${origin}/`; // share the Football Killer hub
    const game = meta.title;
    shareLink({ url, tag: "win", title: game, text: `${winner.name} just won ${game}! 🏆 Think you can survive? Play now:` });
  };

  useEffect(() => {
    if (fired.current) return;
    fired.current = true;

    const gold = ["#FFD700", "#FFB800", "#FFFBE6", "#00D4FF", "#ffffff"];
    const burst = (ratio: number, opts: confetti.Options) =>
      confetti({ origin: { y: 0.5 }, ...opts, particleCount: Math.floor(240 * ratio), colors: gold });

    // Opening blast
    burst(0.3, { spread: 30, startVelocity: 60 });
    burst(0.25, { spread: 70 });
    burst(0.4, { spread: 110, decay: 0.91, scalar: 0.9 });
    burst(0.12, { spread: 130, startVelocity: 30, decay: 0.92, scalar: 1.3 });

    // Side cannons + a delayed second wave for sustained drama
    const cannons = [
      setTimeout(() => confetti({ particleCount: 90, angle: 60, spread: 70, origin: { x: 0, y: 0.7 }, colors: gold }), 250),
      setTimeout(() => confetti({ particleCount: 90, angle: 120, spread: 70, origin: { x: 1, y: 0.7 }, colors: gold }), 250),
      setTimeout(() => burst(0.35, { spread: 120, startVelocity: 50 }), 1400),
    ];
    return () => cannons.forEach(clearTimeout);
  }, []);

  const eliminated = [...players]
    .filter((p) => p.isEliminated)
    .sort((a, b) => (b.eliminatedAt ?? 0) - (a.eliminatedAt ?? 0)); // last out first (runner-up on top)

  return (
    <div style={{ height: "100dvh", overflowY: "auto", overflowX: "hidden", position: "relative", width: "100%" }}>
      {/* Gold ambient wash */}
      <div style={{ position: "fixed", inset: 0, pointerEvents: "none",
        background: "radial-gradient(ellipse 80% 55% at 50% 38%, rgba(255,184,0,0.16), transparent 70%)" }} />

      <div className="min-h-full flex flex-col items-center px-6"
        style={{ paddingTop: "max(env(safe-area-inset-top, 16px), 36px)", paddingBottom: 110 }}>

        {/* ── Hero ─────────────────────────────────────────────────────────── */}
        <div className="relative flex flex-col items-center justify-center" style={{ paddingTop: 24 }}>
          <div className="winner-rays" />

          {/* Crown */}
          <motion.div
            initial={{ y: -60, opacity: 0, scale: 0.4 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            transition={{ type: "spring", stiffness: 240, damping: 12, delay: 0.1 }}
            className="winner-crown relative z-10"
            style={{ fontSize: 46, lineHeight: 1, marginBottom: -6 }}
          >
            👑
          </motion.div>

          {/* Trophy badge */}
          <motion.div
            initial={{ scale: 0.3, opacity: 0, rotate: -12 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 200, damping: 16, delay: 0.2 }}
            className="winner-glow relative z-10 flex items-center justify-center"
            style={{ width: 116, height: 116, borderRadius: "50%",
              background: "linear-gradient(135deg, #FFD700, #FFB800)" }}
          >
            <span style={{ fontSize: 60 }}>🏆</span>
          </motion.div>

          {/* CHAMPION */}
          <motion.p
            initial={{ opacity: 0, letterSpacing: "0.6em" }}
            animate={{ opacity: 1, letterSpacing: "0.34em" }}
            transition={{ delay: 0.45, duration: 0.5 }}
            className="font-body font-bold uppercase mt-6 relative z-10"
            style={{ fontSize: 13, color: "#FFB800" }}
          >
            Champion
          </motion.p>

          {/* Winner name */}
          <motion.h1
            initial={{ scale: 0.5, opacity: 0, y: 14 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 180, damping: 13, delay: 0.5 }}
            className="winner-name-shimmer font-display font-black uppercase leading-none text-center relative z-10 mt-1"
            style={{ fontSize: "clamp(52px, 16vw, 92px)", letterSpacing: "-0.02em" }}
          >
            {winner.name}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}
            className="font-body text-sm mt-3 relative z-10" style={{ color: "#8A93A2" }}
          >
            Last player standing 🎯
          </motion.p>
        </div>

        {/* ── This match's stats (Challenge Mates) ─────────────────────────── */}
        {recordChallenge && match && (
          <motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }}
            className="w-full max-w-sm mt-8 rounded-2xl px-5 py-4"
            style={{ background: "#0F1318", border: "1px solid #1E2530" }}
          >
            <StatRow label="Questions Answered" value={String(match.answered)} />
            <StatRow label="Questions Correct" value={String(match.correct)} />
            <StatRow label="Correct %" value={match.answered ? `${Math.round((match.correct / match.answered) * 100)}%` : "—"} />
            <StatRow label="Fastest Answer" value={match.fastestMs != null ? `${(match.fastestMs / 1000).toFixed(2)}s` : "—"} last />
            {user ? (
              <p className="font-body text-xs mt-3 text-center" style={{ color: "#3DF59B" }}>✓ Saved to {user.name}</p>
            ) : configured ? (
              <div className="mt-3 flex flex-col gap-2">
                <p className="font-body text-xs text-center" style={{ color: "#8A93A2" }}>Save your stats</p>
                <button onClick={signInWithGoogle}
                  className="btn-press w-full py-3 rounded-xl font-body font-semibold text-sm flex items-center justify-center gap-2"
                  style={{ background: "#fff", border: "1px solid #2A2A2A", color: "#111" }}>
                  <span style={{ fontWeight: 800 }}>G</span> Continue with Google
                </button>
                <button onClick={signInWithApple}
                  className="btn-press w-full py-3 rounded-xl font-body font-semibold text-sm flex items-center justify-center gap-2"
                  style={{ background: "#000", border: "1px solid #2A2A2A", color: "#fff" }}>
                   Continue with Apple
                </button>
              </div>
            ) : null}
          </motion.div>
        )}

        {/* ── Knocked out ──────────────────────────────────────────────────── */}
        {eliminated.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 }}
            className="w-full max-w-sm mt-10"
          >
            <p className="font-body text-xs uppercase tracking-widest mb-3 text-center" style={{ color: "#4A5568" }}>
              Knocked out
            </p>
            <div className="flex flex-col gap-2">
              {eliminated.map((p, i) => (
                <div key={p.id} className="flex items-center gap-3 rounded-2xl px-4 py-3"
                  style={{ background: "#0F1318", border: "1px solid #1E2530", opacity: 0.75 }}>
                  <span style={{ fontSize: 15, width: 22, textAlign: "center", color: "#4A5568" }}>
                    {i === 0 ? "🥈" : i === 1 ? "🥉" : "💀"}
                  </span>
                  <p className="font-body text-sm flex-1" style={{ color: i === 0 ? "#9BA3B8" : "#4A5568" }}>{p.name}</p>
                  <span className="font-body text-xs" style={{ color: "#4A5568" }}>
                    {i === 0 ? "Runner-up" : `${ordinal(i + 2)} place`}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* ── Play again ───────────────────────────────────────────────────── */}
        <motion.button
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1 }}
          className="btn-press w-full max-w-sm py-5 rounded-2xl font-display font-black uppercase text-2xl tracking-wide mt-9"
          style={{ background: "linear-gradient(135deg, #FFD700 0%, #FFB800 100%)", color: "#080A0F",
            boxShadow: "0 0 50px rgba(255,184,0,0.3)" }}
          onClick={onPlayAgain}
        >
          Play Again ⚽
        </motion.button>

        {/* Share + leave a comment */}
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 }}
          className="w-full max-w-sm flex gap-3 mt-3"
        >
          <button onClick={shareWin}
            className="btn-press flex-1 py-3.5 rounded-2xl font-body font-bold text-sm flex items-center justify-center gap-2"
            style={{ background: "var(--card)", border: "1px solid var(--line)", color: "#fff" }}>
            📲 Share
          </button>
          <a href={`/feedback?from=${from}`}
            className="btn-press flex-1 py-3.5 rounded-2xl font-body font-bold text-sm flex items-center justify-center gap-2"
            style={{ background: "var(--card)", border: "1px solid var(--line)", color: "#fff", textDecoration: "none" }}>
            💬 Comment
          </a>
        </motion.div>

        {onExit && (
          <motion.button
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.25 }}
            className="btn-press mt-4 font-body text-sm" style={{ color: "#8A93A2" }}
            onClick={onExit}
          >
            Back to menu
          </motion.button>
        )}
      </div>
    </div>
  );
}

function StatRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2"
      style={{ borderBottom: last ? "none" : "1px solid #1A2129" }}>
      <span className="font-body text-sm" style={{ color: "#9BA3B8" }}>{label}</span>
      <span className="font-display font-black text-base" style={{ color: "#fff" }}>{value}</span>
    </div>
  );
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"]; const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
