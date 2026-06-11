"use client";
// /killer/wc-test — World Cup variant, playable from the test environment.
// Single device, you (or spectate) vs AI, World Cup questions + an original
// tournament-inspired theme. Sets the game variant to "wc" and loads the
// World Cup player database.
import { useEffect, useState, useCallback } from "react";
import { useKillerStore } from "@/lib/killerStore";
import { loadWorldCup } from "@/lib/players";
import { setVariant } from "@/lib/gameVariant";
import { resetWorldCupHistory } from "@/lib/worldCupQuestions";
import { doOrderRevealDone } from "@/lib/gameLogic";
import { startTestGame, TestConfig } from "@/lib/testMode";

import OrderReveal from "../components/OrderReveal";
import GameScreen from "../components/GameScreen";
import WinnerScreen from "../components/WinnerScreen";
import BotDriver from "../components/BotDriver";

const SKILLS = [
  { label: "Rookie", value: 0.4 },
  { label: "Decent", value: 0.65 },
  { label: "Pro", value: 0.85 },
];

export default function WorldCupTestPage() {
  const [dbReady, setDbReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [mode, setMode] = useState<"play" | "spectate">("play");
  const [name, setName] = useState("You");
  const [botCount, setBotCount] = useState(3);
  const [skill, setSkill] = useState(0.65);

  const phase   = useKillerStore((s) => s.phase);
  const winner  = useKillerStore((s) => s.winner);
  const players = useKillerStore((s) => s.players);

  // Switch the game to the World Cup dataset/engine while this page is mounted.
  useEffect(() => {
    setVariant("wc");
    loadWorldCup()
      .then((ps) => { console.log("[WC DB]", ps.length, "players"); setDbReady(true); })
      .catch((e) => console.error("[WC DB] failed", e));
    return () => setVariant("pl");
  }, []);

  const config: TestConfig = { humanName: mode === "spectate" ? "" : (name.trim() || "You"), botCount, skill };

  const begin = useCallback(() => { resetWorldCupHistory(); startTestGame(config); setStarted(true); }, [config]);
  const newGame = useCallback(() => { setStarted(false); useKillerStore.setState({ phase: "home", turnActive: false, winner: null }); }, []);
  const previewWinner = useCallback(() => {
    resetWorldCupHistory(); startTestGame(config);
    const ps = useKillerStore.getState().players;
    const winId = config.humanName ? "you" : ps[0]?.id;
    const w = ps.find((p) => p.id === winId) ?? ps[0];
    if (!w) return;
    const upd = ps.map((p, i) => p.id === w.id
      ? { ...p, isEliminated: false, isSpectating: false, lives: Math.max(1, p.lives) }
      : { ...p, isEliminated: true, isSpectating: true, lives: 0, eliminatedAt: i + 1 });
    useKillerStore.setState({ players: upd, winner: w, phase: "game_over", turnActive: false });
    setStarted(true);
  }, [config]);

  // ── Setup ───────────────────────────────────────────────────────────────────
  if (!started) {
    const minBots = mode === "spectate" ? 2 : 1;
    const maxBots = mode === "spectate" ? 8 : 7;
    const bots = Math.min(Math.max(botCount, minBots), maxBots);

    return (
      <div className="theme-wc" style={{ height: "100dvh", overflowY: "auto", background: "var(--app-bg)", position: "relative" }}>
        <div style={{ position: "fixed", inset: 0, pointerEvents: "none",
          background: "radial-gradient(700px circle at 88% 6%, rgba(45,108,255,0.18), transparent 60%), radial-gradient(600px circle at 4% 96%, rgba(0,193,118,0.16), transparent 60%)" }} />
        <div className="max-w-md mx-auto px-6 py-10 flex flex-col gap-6 relative">
          {/* tri-colour bar */}
          <div className="wc-bar" style={{ height: 5, borderRadius: 999, width: 120 }} />
          <div>
            <span className="font-body text-xs uppercase tracking-widest px-2 py-1 rounded-lg"
              style={{ background: "rgba(0,193,118,0.12)", color: "#00C176" }}>
              🌍 World Cup · test
            </span>
            <h1 className="font-display font-black uppercase mt-4 leading-none" style={{ fontSize: 56, letterSpacing: "-0.02em" }}>
              <span className="wc-hero">World Cup</span><br />
              <span style={{ color: "#fff" }}>Killer</span>
            </h1>
            <p className="font-body text-sm mt-2" style={{ color: "#4A5568" }}>
              Last man standing — every turn, name a player who fits a World Cup clue.
              8,482 players, 1930–2022. Opponents are AI.
            </p>
          </div>

          <Field label="Mode">
            <div className="flex gap-2">
              {(["play", "spectate"] as const).map((m) => (
                <button key={m} onClick={() => setMode(m)} className="flex-1 py-3 rounded-xl font-body text-sm btn-press"
                  style={{ background: mode === m ? "rgba(0,193,118,0.14)" : "#0F1318",
                    border: mode === m ? "1px solid rgba(0,193,118,0.5)" : "1px solid #1E2530",
                    color: mode === m ? "#00C176" : "#fff" }}>
                  {m === "play" ? "Play (you + AI)" : "Spectate (AI only)"}
                </button>
              ))}
            </div>
          </Field>

          {mode === "play" && (
            <Field label="Your name">
              <input value={name} onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl px-4 py-3 font-body text-white text-sm"
                style={{ background: "#0F1318", border: "1px solid #1E2530" }} placeholder="You" />
            </Field>
          )}

          <Field label={`AI players: ${bots}`}>
            <input type="range" min={minBots} max={maxBots} value={bots}
              onChange={(e) => setBotCount(Number(e.target.value))} className="w-full" style={{ accentColor: "#00C176" }} />
          </Field>

          <Field label="AI skill">
            <div className="flex gap-2">
              {SKILLS.map((s) => (
                <button key={s.label} onClick={() => setSkill(s.value)} className="flex-1 py-3 rounded-xl font-body text-sm btn-press"
                  style={{ background: skill === s.value ? "rgba(0,193,118,0.14)" : "#0F1318",
                    border: skill === s.value ? "1px solid rgba(0,193,118,0.5)" : "1px solid #1E2530",
                    color: skill === s.value ? "#00C176" : "#fff" }}>
                  {s.label}
                </button>
              ))}
            </div>
          </Field>

          <button onClick={begin} disabled={!dbReady}
            className="btn-press w-full py-5 rounded-2xl font-display font-black uppercase text-2xl tracking-wide mt-1"
            style={{ background: dbReady ? "linear-gradient(135deg, #00C176, #2D6CFF)" : "#1E2530",
              color: dbReady ? "#04140C" : "#4A5568", boxShadow: dbReady ? "0 0 40px rgba(0,193,118,0.25)" : "none" }}>
            {dbReady ? "Kick off ⚽" : "Loading squads…"}
          </button>

          <button onClick={previewWinner} disabled={!dbReady}
            className="btn-press w-full py-3.5 rounded-2xl font-body font-bold text-sm uppercase tracking-wide"
            style={{ background: "#161B23", border: "1px solid rgba(255,201,60,0.4)", color: "#FFC93C" }}>
            🏆 Preview winner screen
          </button>

          <a href="/killer/test" className="block text-center py-3 font-body text-sm" style={{ color: "#4A5568" }}>
            ← Back to Premier League test
          </a>
        </div>
      </div>
    );
  }

  // ── Live game ─────────────────────────────────────────────────────────────────
  return (
    <div className="theme-wc" style={{ height: "100dvh", display: "flex", flexDirection: "column", position: "relative", background: "var(--app-bg)" }}>
      <BotDriver skill={skill} />
      {phase === "order_reveal" && <OrderReveal onDone={doOrderRevealDone} />}
      {phase === "playing" && <GameScreen />}
      {phase === "game_over" && winner && (
        <WinnerScreen winner={winner} players={players} onPlayAgain={() => { resetWorldCupHistory(); startTestGame(config); }} />
      )}

      <div className="fixed left-0 right-0 flex justify-center pointer-events-none"
        style={{ bottom: "calc(env(safe-area-inset-bottom, 8px) + 8px)", zIndex: 60 }}>
        <div className="pointer-events-auto flex items-center gap-2 rounded-full px-3 py-2"
          style={{ background: "rgba(8,10,15,0.9)", border: "1px solid rgba(0,193,118,0.4)", backdropFilter: "blur(8px)" }}>
          <span className="font-body text-xs px-1" style={{ color: "#00C176" }}>🌍 WC TEST</span>
          <button onClick={() => { resetWorldCupHistory(); startTestGame(config); }}
            className="font-body text-xs px-3 py-1.5 rounded-full btn-press" style={{ background: "#161B23", border: "1px solid #1E2530", color: "#fff" }}>Restart</button>
          <button onClick={previewWinner}
            className="font-body text-xs px-3 py-1.5 rounded-full btn-press" style={{ background: "#161B23", border: "1px solid rgba(255,201,60,0.4)", color: "#FFC93C" }}>🏆 Winner</button>
          <button onClick={newGame}
            className="font-body text-xs px-3 py-1.5 rounded-full btn-press" style={{ background: "#161B23", border: "1px solid #1E2530", color: "#fff" }}>Settings</button>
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
