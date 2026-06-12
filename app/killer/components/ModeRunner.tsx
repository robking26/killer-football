"use client";
// ModeRunner — a single game mode (Local pass-and-play, or Vs bots) on its own
// page. Owns the setup form and then the live game, and always links back to the
// variant's homepage (/killer/test or /killer/wc-test).
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useKillerStore } from "@/lib/killerStore";
import { loadPlayers, loadWorldCup } from "@/lib/players";
import { setVariant, GameVariant } from "@/lib/gameVariant";
import { doOrderRevealDone } from "@/lib/gameLogic";
import { startTestGame, startLocalGame, startKillerTest } from "@/lib/testMode";
import { primeHaptics } from "@/lib/haptics";

import OrderReveal from "./OrderReveal";
import GameScreen from "./GameScreen";
import WinnerScreen from "./WinnerScreen";
import BotDriver from "./BotDriver";

const SKILLS = [
  { label: "Rookie", value: 0.4, hint: "Forgiving" },
  { label: "Decent", value: 0.65, hint: "Balanced" },
  { label: "Pro", value: 0.85, hint: "Ruthless" },
];

export default function ModeRunner({ variant, mode }: { variant: GameVariant; mode: "local" | "bots" }) {
  const router = useRouter();
  const isWC = variant === "wc";
  const home = isWC ? "/killer/wc-test" : "/killer/test";

  const [dbReady, setDbReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [killerFlag, setKillerFlag] = useState(false);

  // Local setup
  const [names, setNames] = useState<string[]>(["", ""]);
  // Bots setup
  const [botName, setBotName] = useState("You");
  const [botCount, setBotCount] = useState(3);
  const [skill, setSkill] = useState(0.65);

  const phase   = useKillerStore((s) => s.phase);
  const winner  = useKillerStore((s) => s.winner);
  const players = useKillerStore((s) => s.players);
  const turnActive     = useKillerStore((s) => s.turnActive);
  const activePlayerId = useKillerStore((s) => s.activePlayerId);
  const myPlayerId     = useKillerStore((s) => s.myPlayerId);
  const localMode      = useKillerStore((s) => s.localMode);
  const playing = started && (phase === "order_reveal" || phase === "playing" || phase === "game_over");

  // Whether this device is mid-answer (keyboard up). When it is, hide the
  // Restart/Home control bar so it doesn't sit over the keyboard.
  const activeP = players.find((p) => p.id === activePlayerId);
  const myP     = players.find((p) => p.id === myPlayerId);
  const answering = phase === "playing" && turnActive && (
    localMode ? (!!activeP && !activeP.isEliminated) : (activePlayerId === myPlayerId && !!myP && !myP.isEliminated)
  );

  // Apply the variant + load its database on mount.
  useEffect(() => {
    setVariant(variant);
    useKillerStore.setState({ gameVariant: variant });
    setDbReady(false);
    (isWC ? loadWorldCup() : loadPlayers()).then(() => setDbReady(true)).catch((e) => console.error("[ModeRunner DB]", e));
  }, [variant, isWC]);

  // Killer-Question quick test (?killer=1): auto-launch as soon as the DB is ready.
  useEffect(() => { setKillerFlag(new URLSearchParams(window.location.search).get("killer") === "1"); }, []);
  useEffect(() => {
    if (mode === "bots" && killerFlag && dbReady && !started) {
      primeHaptics(); setStarted(true); startKillerTest(botName.trim() || "You");
    }
  }, [mode, killerFlag, dbReady, started, botName]);

  const startLocal = useCallback(() => { primeHaptics(); setStarted(true); startLocalGame(names); }, [names]);
  const startBots = useCallback(() => {
    primeHaptics(); setStarted(true);
    startTestGame({ humanName: botName.trim() || "You", botCount, skill });
  }, [botName, botCount, skill]);
  const replay = useCallback(() => {
    primeHaptics();
    if (mode === "local") startLocalGame(names);
    else startTestGame({ humanName: botName.trim() || "You", botCount, skill });
  }, [mode, names, botName, botCount, skill]);
  const goHome = useCallback(() => {
    useKillerStore.setState({ phase: "home", turnActive: false, winner: null });
    router.push(home);
  }, [router, home]);

  const accentBtn = { background: "linear-gradient(135deg, var(--accent), var(--accent-2))", color: "#08121f" };

  // ── Live game ───────────────────────────────────────────────────────────────
  if (playing) {
    return (
      <div className={isWC ? "theme-wc" : ""} style={{ height: "100dvh", display: "flex", flexDirection: "column", position: "relative", background: "var(--app-bg)" }}>
        {mode === "bots" && <BotDriver skill={skill} />}
        {phase === "order_reveal" && <OrderReveal onDone={doOrderRevealDone} />}
        {phase === "playing" && <GameScreen />}
        {phase === "game_over" && winner && <WinnerScreen winner={winner} players={players} onPlayAgain={replay} />}

        {!answering && (
          <div className="fixed left-0 right-0 flex justify-center pointer-events-none" style={{ bottom: "calc(env(safe-area-inset-bottom, 8px) + 8px)", zIndex: 40 }}>
            <div className="pointer-events-auto flex items-center gap-2 rounded-full px-3 py-2" style={{ background: "rgba(8,10,15,0.9)", border: "1px solid rgba(var(--accent-rgb),0.4)", backdropFilter: "blur(8px)" }}>
              <span className="font-body text-xs px-1" style={{ color: "var(--accent)" }}>{isWC ? "🌍" : "⚽"} {mode === "local" ? "LOCAL" : "BOTS"}</span>
              <button onClick={replay} className="font-body text-xs px-3 py-1.5 rounded-full btn-press" style={{ background: "var(--card)", border: "1px solid var(--line)", color: "#fff" }}>Restart</button>
              <button onClick={goHome} className="font-body text-xs px-3 py-1.5 rounded-full btn-press" style={{ background: "var(--card)", border: "1px solid var(--line)", color: "#fff" }}>Home</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── Setup ─────────────────────────────────────────────────────────────────────
  return (
    <div className={isWC ? "theme-wc" : ""} style={{ height: "100dvh", overflowY: "auto", background: "var(--app-bg)", position: "relative" }}>
      <div style={{ position: "fixed", inset: 0, pointerEvents: "none",
        background: isWC
          ? "radial-gradient(680px circle at 88% 4%, rgba(45,108,255,0.20), transparent 58%), radial-gradient(560px circle at 4% 98%, rgba(46,230,166,0.16), transparent 60%)"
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
              <p className="font-body text-sm mt-1" style={{ color: "var(--text2)" }}>Pass-and-play on one phone. Hand it round each turn.</p>
            </div>

            <Field label="Players">
              <div className="flex items-center gap-3">
                <Stepper value={names.length} min={2} max={8} onChange={(n) => setNames((a) => (
                  n > a.length ? [...a, ...Array(n - a.length).fill("")] : a.slice(0, n)
                ))} />
                <p className="font-body text-sm" style={{ color: "var(--text2)" }}>sharing one phone</p>
              </div>
            </Field>

            <Field label="Names">
              <div className="flex flex-col gap-2">
                {names.map((nm, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="font-display font-black text-sm w-6 text-center flex-shrink-0" style={{ color: "var(--accent)" }}>{i + 1}</span>
                    <input value={nm} onChange={(e) => setNames((a) => a.map((x, j) => (j === i ? e.target.value : x)))}
                      className="flex-1 rounded-xl px-4 py-3 font-body text-white text-sm" style={{ background: "var(--card-2)", border: "1px solid var(--line)" }}
                      placeholder={`Player ${i + 1}`} maxLength={16} />
                  </div>
                ))}
              </div>
            </Field>

            <StartButton disabled={!dbReady || names.map((n) => n.trim()).filter(Boolean).length < 2} onClick={startLocal} ready={dbReady} style={accentBtn} label="Start game ⚽" />
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="font-display font-black text-3xl uppercase text-white leading-none">Vs bots</h2>
              <p className="font-body text-sm mt-1" style={{ color: "var(--text2)" }}>You against the AI. Last one standing wins.</p>
            </div>

            <Field label="Your name">
              <input value={botName} onChange={(e) => setBotName(e.target.value)} className="w-full rounded-xl px-4 py-3.5 font-body text-white text-sm" style={{ background: "var(--card-2)", border: "1px solid var(--line)" }} placeholder="You" maxLength={16} />
            </Field>

            <Field label="AI opponents">
              <div className="flex items-center gap-3">
                <Stepper value={botCount} min={1} max={7} onChange={setBotCount} />
                <p className="font-body text-sm" style={{ color: "var(--text2)" }}>{botCount + 1} players in total</p>
              </div>
            </Field>

            <Field label="AI difficulty">
              <div className="flex gap-2">
                {SKILLS.map((s) => {
                  const on = skill === s.value;
                  return (
                    <button key={s.label} onClick={() => setSkill(s.value)} className="flex-1 py-3 rounded-xl font-body btn-press flex flex-col items-center gap-0.5"
                      style={{ background: on ? "rgba(var(--accent-rgb),0.14)" : "var(--card-2)", border: on ? "1px solid rgba(var(--accent-rgb),0.5)" : "1px solid var(--line)" }}>
                      <span className="font-display font-black text-sm uppercase" style={{ color: on ? "var(--accent)" : "#fff" }}>{s.label}</span>
                      <span className="font-body text-[10px]" style={{ color: on ? "var(--accent)" : "var(--text2)", opacity: on ? 0.85 : 1 }}>{s.hint}</span>
                    </button>
                  );
                })}
              </div>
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
