"use client";
// /killer/test — single-device test harness: play (or spectate) against up to
// 7 AI players. Emulates the experience right after the host starts the game
// from the lobby. No Pusher / second device required.
import { useEffect, useState, useCallback } from "react";
import { useKillerStore } from "@/lib/killerStore";
import { loadPlayers } from "@/lib/players";
import { doOrderRevealDone } from "@/lib/gameLogic";
import { startTestGame, TestConfig } from "@/lib/testMode";

import OrderReveal from "../components/OrderReveal";
import GameScreen from "../components/GameScreen";
import WinnerScreen from "../components/WinnerScreen";
import BotDriver from "../components/BotDriver";

const SKILLS = [
  { label: "Rookie", value: 0.4, hint: "AI right ~40% — lots of eliminations" },
  { label: "Decent", value: 0.65, hint: "AI right ~65% — balanced" },
  { label: "Pro", value: 0.85, hint: "AI right ~85% — you'll need to keep up" },
];

export default function KillerTestPage() {
  const [dbReady, setDbReady] = useState(false);
  const [started, setStarted] = useState(false);

  // Setup form
  const [mode, setMode] = useState<"play" | "spectate">("play");
  const [name, setName] = useState("You");
  const [botCount, setBotCount] = useState(3);
  const [skill, setSkill] = useState(0.65);

  const phase   = useKillerStore((s) => s.phase);
  const winner  = useKillerStore((s) => s.winner);
  const players = useKillerStore((s) => s.players);

  useEffect(() => {
    loadPlayers()
      .then((ps) => { console.log("[TEST DB]", ps.length, "players"); setDbReady(true); })
      .catch((e) => console.error("[TEST DB] failed", e));
  }, []);

  const config: TestConfig = {
    humanName: mode === "spectate" ? "" : (name.trim() || "You"),
    botCount,
    skill,
  };

  const start = useCallback(() => {
    startTestGame(config);
    setStarted(true);
  }, [config]);

  const newGame = useCallback(() => {
    setStarted(false);
    useKillerStore.setState({ phase: "home", turnActive: false, winner: null });
  }, []);

  // Jump straight to the winner slate (with everyone else knocked out) for previewing.
  const previewWinner = useCallback(() => {
    startTestGame(config);
    const ps = useKillerStore.getState().players;
    const winId = config.humanName ? "you" : ps[0]?.id;
    const winner = ps.find((p) => p.id === winId) ?? ps[0];
    if (!winner) return;
    const upd = ps.map((p, i) =>
      p.id === winner.id
        ? { ...p, isEliminated: false, isSpectating: false, lives: Math.max(1, p.lives) }
        : { ...p, isEliminated: true, isSpectating: true, lives: 0, eliminatedAt: i + 1 },
    );
    useKillerStore.setState({ players: upd, winner, phase: "game_over", turnActive: false });
    setStarted(true);
  }, [config]);

  // ── Setup screen ──────────────────────────────────────────────────────────
  if (!started) {
    // Min 1 bot in play mode (so there are 2 players); min 2 bots when spectating.
    const minBots = mode === "spectate" ? 2 : 1;
    const maxBots = mode === "spectate" ? 8 : 7;
    const bots = Math.min(Math.max(botCount, minBots), maxBots);

    return (
      <div style={{ height: "100dvh", overflowY: "auto", background: "#080A0F" }}>
        <div className="max-w-md mx-auto px-6 py-10 flex flex-col gap-7">
          <div>
            <span className="font-body text-xs uppercase tracking-widest px-2 py-1 rounded-lg"
              style={{ background: "rgba(255,184,0,0.12)", color: "#FFB800" }}>
              🧪 Test mode
            </span>
            <h1 className="font-display font-black text-4xl uppercase text-white mt-4 leading-none">
              Play vs AI
            </h1>
            <p className="font-body text-sm mt-2" style={{ color: "#4A5568" }}>
              Single device. Emulates the game right after the host starts it from the lobby —
              the same questions, turns, lives and 8-ball, but your opponents are bots.
            </p>
          </div>

          {/* Mode */}
          <Field label="Mode">
            <div className="flex gap-2">
              {(["play", "spectate"] as const).map((m) => (
                <button key={m} onClick={() => setMode(m)}
                  className="flex-1 py-3 rounded-xl font-body text-sm capitalize btn-press"
                  style={{
                    background: mode === m ? "rgba(0,212,255,0.12)" : "#0F1318",
                    border: mode === m ? "1px solid rgba(0,212,255,0.5)" : "1px solid #1E2530",
                    color: mode === m ? "#00D4FF" : "#fff",
                  }}>
                  {m === "play" ? "Play (you + AI)" : "Spectate (AI only)"}
                </button>
              ))}
            </div>
          </Field>

          {/* Your name */}
          {mode === "play" && (
            <Field label="Your name">
              <input value={name} onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl px-4 py-3 font-body text-white text-sm"
                style={{ background: "#0F1318", border: "1px solid #1E2530" }}
                placeholder="You" autoComplete="off" />
            </Field>
          )}

          {/* AI count */}
          <Field label={`AI players: ${bots}`}>
            <input type="range" min={minBots} max={maxBots} value={bots}
              onChange={(e) => setBotCount(Number(e.target.value))}
              className="w-full" style={{ accentColor: "#00D4FF" }} />
            <p className="font-body text-xs mt-1" style={{ color: "#4A5568" }}>
              {mode === "play" ? `${bots + 1} players total (you + ${bots} AI)` : `${bots} AI players`}
            </p>
          </Field>

          {/* Skill */}
          <Field label="AI skill">
            <div className="flex gap-2">
              {SKILLS.map((s) => (
                <button key={s.label} onClick={() => setSkill(s.value)}
                  className="flex-1 py-3 rounded-xl font-body text-sm btn-press"
                  style={{
                    background: skill === s.value ? "rgba(0,212,255,0.12)" : "#0F1318",
                    border: skill === s.value ? "1px solid rgba(0,212,255,0.5)" : "1px solid #1E2530",
                    color: skill === s.value ? "#00D4FF" : "#fff",
                  }}>
                  {s.label}
                </button>
              ))}
            </div>
            <p className="font-body text-xs mt-1" style={{ color: "#4A5568" }}>
              {SKILLS.find((s) => s.value === skill)?.hint}
            </p>
          </Field>

          <button onClick={start} disabled={!dbReady}
            className="btn-press w-full py-5 rounded-2xl font-display font-black uppercase text-2xl tracking-wide mt-2"
            style={{
              background: dbReady ? "linear-gradient(135deg, #00D4FF 0%, #0090CC 100%)" : "#1E2530",
              color: dbReady ? "#080A0F" : "#4A5568",
              boxShadow: dbReady ? "0 0 40px rgba(0,212,255,0.2)" : "none",
            }}>
            {dbReady ? "Start game ⚽" : "Loading database…"}
          </button>

          <button onClick={previewWinner}
            className="btn-press w-full py-3.5 rounded-2xl font-body font-bold text-sm uppercase tracking-wide"
            style={{ background: "#161B23", border: "1px solid rgba(255,184,0,0.35)", color: "#FFB800" }}>
            👑 Preview winner screen
          </button>

          <a href="/killer/wc-test"
            className="btn-press block text-center py-3.5 rounded-2xl font-display font-black text-lg uppercase tracking-wide"
            style={{ background: "linear-gradient(135deg, #00C176, #2D6CFF)", color: "#04140C" }}>
            🌍 World Cup mode
          </a>

          <p className="font-body text-xs text-center" style={{ color: "#4A5568" }}>
            Tip: in <b>Play</b> mode you answer on your turn; in <b>Spectate</b> mode you just watch
            the AI play. If you get knocked out, you keep spectating until a winner is crowned.
          </p>
        </div>
      </div>
    );
  }

  // ── Live game ───────────────────────────────────────────────────────────────
  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", position: "relative" }}>
      <BotDriver skill={skill} />

      {phase === "order_reveal" && <OrderReveal onDone={doOrderRevealDone} />}
      {phase === "playing" && <GameScreen />}
      {phase === "game_over" && winner && (
        <WinnerScreen winner={winner} players={players} onPlayAgain={() => startTestGame(config)} />
      )}

      {/* Test-mode floating controls */}
      <div className="fixed left-0 right-0 flex justify-center pointer-events-none"
        style={{ bottom: "calc(env(safe-area-inset-bottom, 8px) + 8px)", zIndex: 60 }}>
        <div className="pointer-events-auto flex items-center gap-2 rounded-full px-3 py-2"
          style={{ background: "rgba(8,10,15,0.9)", border: "1px solid rgba(255,184,0,0.3)", backdropFilter: "blur(8px)" }}>
          <span className="font-body text-xs px-1" style={{ color: "#FFB800" }}>🧪 TEST</span>
          <button onClick={() => startTestGame(config)}
            className="font-body text-xs px-3 py-1.5 rounded-full btn-press"
            style={{ background: "#161B23", border: "1px solid #1E2530", color: "#fff" }}>
            Restart
          </button>
          <button onClick={previewWinner}
            className="font-body text-xs px-3 py-1.5 rounded-full btn-press"
            style={{ background: "#161B23", border: "1px solid rgba(255,184,0,0.35)", color: "#FFB800" }}>
            👑 Winner
          </button>
          <button onClick={newGame}
            className="font-body text-xs px-3 py-1.5 rounded-full btn-press"
            style={{ background: "#161B23", border: "1px solid #1E2530", color: "#fff" }}>
            Settings
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="font-body text-xs uppercase tracking-widest mb-2" style={{ color: "#4A5568" }}>{label}</p>
      {children}
    </div>
  );
}
