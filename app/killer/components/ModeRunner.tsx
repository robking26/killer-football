"use client";
// ModeRunner — a single game mode (Local pass-and-play, or Vs bots) on its own
// page. Owns the setup form and then the live game, and always links back to the
// variant's homepage (/killer/test or /killer/wc-test).
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useKillerStore } from "@/lib/killerStore";
import { loadForVariant } from "@/lib/players";
import { setVariant, GameVariant, VARIANT_META } from "@/lib/gameVariant";
import { doOrderRevealDone, pauseGame, resumeGame } from "@/lib/gameLogic";
import { startTestGame, startLocalGame, startKillerTest } from "@/lib/testMode";
import { primeHaptics } from "@/lib/haptics";
import { track } from "@/lib/track";

import OrderReveal from "./OrderReveal";
import GameScreen from "./GameScreen";
import WinnerScreen from "./WinnerScreen";
import BotDriver from "./BotDriver";
import NameField from "./NameField";
import DifficultyPicker from "./DifficultyPicker";
import { Difficulty, botSkillFor } from "@/lib/difficulty";

export default function ModeRunner({ variant, mode }: { variant: GameVariant; mode: "local" | "bots" }) {
  const router = useRouter();
  const meta = VARIANT_META[variant];
  const home = meta.home;
  const themeClass = meta.theme;

  const [dbReady, setDbReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [killerFlag, setKillerFlag] = useState(false);

  // Local setup
  const [names, setNames] = useState<string[]>(["", ""]);
  const [localBots, setLocalBots] = useState(0); // AI players added to a local game
  // Bots setup — empty so "You" is a true placeholder (blank falls back to "You").
  const [botName, setBotName] = useState("");
  const [botCount, setBotCount] = useState(3);
  // Shared by local + bots; for bots it also sets the AI skill.
  const [difficulty, setDifficulty] = useState<Difficulty>("rookie");

  const phase    = useKillerStore((s) => s.phase);
  const winner   = useKillerStore((s) => s.winner);
  const players  = useKillerStore((s) => s.players);
  const myId     = useKillerStore((s) => s.myPlayerId);
  const playing  = started && (phase === "order_reveal" || phase === "playing" || phase === "game_over");
  const hasBots  = players.some((p) => p.id.startsWith("bot-"));

  // Vs-bots: when the human is knocked out mid-game (and the game isn't already
  // ending — 2+ players still in), offer play again / see who wins.
  const me = players.find((p) => p.id === myId) ?? null;
  const stillIn = players.filter((p) => !p.isEliminated).length;
  const humanOut = mode === "bots" && phase === "playing" && !winner && !!me && me.isEliminated && stillIn > 1;
  const [elimSeen, setElimSeen] = useState(false); // chose an option (or already acted)
  const [showChoice, setShowChoice] = useState(false);
  useEffect(() => {
    if (humanOut && !elimSeen) {
      // Freeze the game immediately so it can't finish (and count as completed)
      // while the eliminated player decides; show the choice after the result.
      pauseGame();
      const t = setTimeout(() => setShowChoice(true), 2200);
      return () => clearTimeout(t);
    }
    setShowChoice(false);
  }, [humanOut, elimSeen]);

  // Apply the variant + load its database on mount.
  useEffect(() => {
    setVariant(variant);
    useKillerStore.setState({ gameVariant: variant });
    setDbReady(false);
    loadForVariant(variant).then(() => setDbReady(true)).catch((e) => console.error("[ModeRunner DB]", e));
  }, [variant]);

  // Killer-Question quick test (?killer=1): auto-launch as soon as the DB is ready.
  useEffect(() => { setKillerFlag(new URLSearchParams(window.location.search).get("killer") === "1"); }, []);
  useEffect(() => {
    if (mode === "bots" && killerFlag && dbReady && !started) {
      primeHaptics(); setStarted(true); startKillerTest(botName.trim() || "You");
    }
  }, [mode, killerFlag, dbReady, started, botName]);

  const startLocal = useCallback(() => { primeHaptics(); setElimSeen(false); setStarted(true); startLocalGame(names, difficulty, localBots); }, [names, difficulty, localBots]);
  const startBots = useCallback(() => {
    primeHaptics(); setElimSeen(false); setStarted(true);
    startTestGame({ humanName: botName.trim() || "You", botCount, skill: botSkillFor(difficulty), difficulty });
  }, [botName, botCount, difficulty]);
  const replay = useCallback(() => {
    primeHaptics(); setElimSeen(false); setShowChoice(false);
    if (mode === "local") startLocalGame(names, difficulty, localBots);
    else startTestGame({ humanName: botName.trim() || "You", botCount, skill: botSkillFor(difficulty), difficulty });
  }, [mode, names, localBots, botName, botCount, difficulty]);

  const onPlayAgain = useCallback(() => { track(["elim_play_again"]); replay(); }, [replay]);
  const onPlayOn = useCallback(() => { track(["elim_play_on"]); setElimSeen(true); setShowChoice(false); resumeGame(); }, []);
  const goHome = useCallback(() => {
    useKillerStore.setState({ phase: "home", turnActive: false, winner: null });
    router.push(home);
  }, [router, home]);

  const accentBtn = { background: "linear-gradient(135deg, var(--accent), var(--accent-2))", color: "#08121f" };

  // ── Live game ───────────────────────────────────────────────────────────────
  if (playing) {
    return (
      <div className={themeClass} style={{ height: "100dvh", display: "flex", flexDirection: "column", position: "relative", background: "var(--app-bg)" }}>
        {hasBots && <BotDriver skill={botSkillFor(difficulty)} />}
        {phase === "order_reveal" && <OrderReveal onDone={doOrderRevealDone} />}
        {phase === "playing" && <GameScreen />}
        {showChoice && <ElimChoice onPlayAgain={onPlayAgain} onPlayOn={onPlayOn} />}
        {phase === "game_over" && winner && <WinnerScreen winner={winner} players={players} onPlayAgain={replay} onExit={goHome} />}
      </div>
    );
  }

  // ── Setup ─────────────────────────────────────────────────────────────────────
  return (
    <div className={themeClass} style={{ height: "100dvh", overflowY: "auto", background: "var(--app-bg)", position: "relative" }}>
      <div style={{ position: "fixed", inset: 0, pointerEvents: "none",
        background: variant === "wc"
          ? "radial-gradient(680px circle at 88% 4%, rgba(45,108,255,0.20), transparent 58%), radial-gradient(560px circle at 4% 98%, rgba(46,230,166,0.16), transparent 60%)"
          : variant === "cl"
          ? "radial-gradient(680px circle at 88% 4%, rgba(58,99,255,0.22), transparent 58%), radial-gradient(560px circle at 4% 98%, rgba(255,255,255,0.06), transparent 60%)"
          : "radial-gradient(620px circle at 88% 2%, rgba(4,245,255,0.16), transparent 56%), radial-gradient(580px circle at 4% 96%, rgba(139,92,246,0.22), transparent 60%)" }} />

      <div className="max-w-md mx-auto px-6 py-10 flex flex-col gap-5 relative">
        <button onClick={goHome} className="font-body text-sm self-start" style={{ color: "var(--text2)" }}>← Home</button>

        {/* Quick-test launching screen */}
        {mode === "bots" && killerFlag ? (
          <div className="flex flex-col items-center justify-center gap-3 mt-16">
            <div style={{ fontSize: 40 }}>☠️</div>
            <p className="font-display font-black uppercase text-xl text-white">Loading the Killer…</p>
          </div>
        ) : mode === "local" ? (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="font-display font-black text-3xl uppercase text-white leading-none">Local game</h2>
              <p className="font-body text-sm mt-1" style={{ color: "var(--text2)" }}>Up to 8 players on 1 device. Hand it round each turn.</p>
            </div>

            <Field label="Players">
              <div className="flex items-center gap-3">
                <Stepper value={names.length} min={2} max={8 - localBots} onChange={(n) => setNames((a) => (
                  n > a.length ? [...a, ...Array(n - a.length).fill("")] : a.slice(0, n)
                ))} />
                <p className="font-body text-sm" style={{ color: "var(--text2)" }}>sharing one phone</p>
              </div>
            </Field>

            <Field label="AI players">
              <div className="flex flex-col gap-2">
                {Array.from({ length: localBots }).map((_, i) => (
                  <div key={i} className="flex items-center justify-between rounded-xl px-4 py-3"
                    style={{ background: "var(--card-2)", border: "1px solid var(--line)" }}>
                    <span className="font-body font-semibold text-sm" style={{ color: "var(--text)" }}>🤖 Bot player {i + 1}</span>
                    <button onClick={() => setLocalBots((b) => Math.max(0, b - 1))}
                      className="w-6 h-6 rounded-full flex items-center justify-center font-body text-xs"
                      style={{ background: "var(--line)", color: "var(--text2)" }}>✕</button>
                  </div>
                ))}
                <button onClick={() => setLocalBots((b) => b + 1)} disabled={names.length + localBots >= 8}
                  className="btn-press self-start rounded-xl px-4 py-2.5 font-body font-bold text-sm"
                  style={{ background: names.length + localBots >= 8 ? "var(--card)" : "var(--card-2)", border: "1px solid var(--line)", color: names.length + localBots >= 8 ? "var(--text3)" : "var(--accent)", opacity: names.length + localBots >= 8 ? 0.5 : 1 }}>
                  + Bot Player 🤖
                </button>
              </div>
            </Field>

            <Field label="Names">
              <div className="flex flex-col gap-2">
                {names.map((nm, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="font-display font-black text-sm w-6 text-center flex-shrink-0" style={{ color: "var(--accent)" }}>{i + 1}</span>
                    <div className="flex-1">
                      <NameField value={nm} onChange={(v) => setNames((a) => a.map((x, j) => (j === i ? v : x)))}
                        placeholder={`Player ${i + 1}`} maxLength={16} />
                    </div>
                  </div>
                ))}
              </div>
            </Field>

            <Field label="Difficulty">
              <DifficultyPicker value={difficulty} onChange={setDifficulty} />
            </Field>

            <StartButton disabled={!dbReady} onClick={startLocal} ready={dbReady} style={accentBtn} label="Start game ⚽" />
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="font-display font-black text-3xl uppercase text-white leading-none">Vs bots</h2>
              <p className="font-body text-sm mt-1" style={{ color: "var(--text2)" }}>You against the AI. Last one standing wins.</p>
            </div>

            <Field label="Your name">
              <NameField value={botName} onChange={setBotName} placeholder="You" maxLength={16} />
            </Field>

            <Field label="AI opponents">
              <div className="flex items-center gap-3">
                <Stepper value={botCount} min={1} max={7} onChange={setBotCount} />
                <p className="font-body text-sm" style={{ color: "var(--text2)" }}>{botCount + 1} players in total</p>
              </div>
            </Field>

            <Field label="Difficulty">
              <DifficultyPicker value={difficulty} onChange={setDifficulty} />
            </Field>

            <StartButton disabled={!dbReady} onClick={startBots} ready={dbReady} style={accentBtn} label="Kick off ⚽" />
          </div>
        )}
      </div>
    </div>
  );
}

function StartButton({ disabled, onClick, ready, style, label }: { disabled: boolean; onClick: () => void; ready: boolean; style: React.CSSProperties; label: string }) {
  return (
    <button onClick={onClick} disabled={disabled}
      className="btn-press w-full py-5 rounded-2xl font-display font-black uppercase text-2xl tracking-wide mt-1"
      style={disabled ? { background: "#1E2530", color: "var(--text2)" } : style}>
      {ready ? label : "Loading…"}
    </button>
  );
}

function Stepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (n: number) => void }) {
  const btn = (label: string, to: number, disabled: boolean) => (
    <button onClick={() => !disabled && onChange(to)} disabled={disabled}
      className="btn-press w-11 h-11 rounded-xl flex items-center justify-center font-display font-black text-2xl"
      style={{ background: "var(--card-2)", border: "1px solid var(--line)", color: disabled ? "var(--text3)" : "var(--accent)", opacity: disabled ? 0.5 : 1 }}>
      {label}
    </button>
  );
  return (
    <div className="flex items-center gap-3">
      {btn("−", value - 1, value <= min)}
      <span className="font-display font-black text-2xl text-white w-7 text-center tabular-nums">{value}</span>
      {btn("+", value + 1, value >= max)}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="font-body text-xs uppercase tracking-widest mb-2" style={{ color: "var(--text2)" }}>{label}</p>
      {children}
    </div>
  );
}

// Shown when the human is knocked out of a vs-bots game: restart, or keep
// watching the AI battle it out.
function ElimChoice({ onPlayAgain, onPlayOn }: { onPlayAgain: () => void; onPlayOn: () => void }) {
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, background: "rgba(6,8,15,0.78)", backdropFilter: "blur(6px)" }}>
      <div className="rounded-3xl w-full max-w-sm px-6 py-8 text-center" style={{ background: "var(--card)", border: "1px solid var(--line)" }}>
        <div style={{ fontSize: 44 }}>💀</div>
        <h2 className="font-display font-black uppercase text-3xl text-white mt-2 leading-none">You&apos;re out</h2>
        <p className="font-body text-sm mt-2 mb-7" style={{ color: "var(--text2)" }}>Fancy another go, or watch the bots fight to the finish?</p>
        <button onClick={onPlayAgain}
          className="btn-press w-full py-4 rounded-2xl font-display font-black uppercase text-xl tracking-wide"
          style={{ background: "linear-gradient(135deg, var(--accent), var(--accent-2))", color: "#08121f" }}>
          Play again ⚽
        </button>
        <button onClick={onPlayOn}
          className="btn-press w-full py-3.5 rounded-2xl font-body font-semibold text-sm mt-3"
          style={{ background: "transparent", color: "var(--text)", border: "1px solid var(--line)" }}>
          See who wins
        </button>
      </div>
    </div>
  );
}
