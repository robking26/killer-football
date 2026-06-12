"use client";
// GameEntry — the home screen for a given variant (Premier League or World Cup).
// Three ways to play: Local (pass-and-play, up to 8 on one device), Vs bots
// (you + AI), or Network (host/join a room). Local + Vs bots run on this device;
// Network hands off to the existing realtime lobby at /killer.
import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { useKillerStore } from "@/lib/killerStore";
import { loadPlayers, loadWorldCup } from "@/lib/players";
import { setVariant, GameVariant } from "@/lib/gameVariant";
import { doOrderRevealDone } from "@/lib/gameLogic";
import { startTestGame, startLocalGame } from "@/lib/testMode";

import OrderReveal from "./OrderReveal";
import GameScreen from "./GameScreen";
import WinnerScreen from "./WinnerScreen";
import BotDriver from "./BotDriver";

const SKILLS = [
  { label: "Rookie", value: 0.4 },
  { label: "Decent", value: 0.65 },
  { label: "Pro", value: 0.85 },
];

type Screen = "home" | "local" | "bots";
type Mode = "local" | "bots" | null;

export default function GameEntry({ initialVariant }: { initialVariant: GameVariant }) {
  const router = useRouter();
  const [variant, setVariantState] = useState<GameVariant>(initialVariant);
  const isWC = variant === "wc";

  const [dbReady, setDbReady] = useState(false);
  const [screen, setScreen] = useState<Screen>("home");
  const [mode, setMode] = useState<Mode>(null);
  // Curtain transition when switching between the Prem & World Cup homepages.
  const [curtain, setCurtain] = useState<{ active: boolean; to: GameVariant; phase: "cover" | "reveal" }>({ active: false, to: "wc", phase: "cover" });

  // Local setup
  const [names, setNames] = useState<string[]>(["", ""]);
  // Bots setup
  const [botName, setBotName] = useState("You");
  const [botCount, setBotCount] = useState(3);
  const [skill, setSkill] = useState(0.65);

  const phase   = useKillerStore((s) => s.phase);
  const winner  = useKillerStore((s) => s.winner);
  const players = useKillerStore((s) => s.players);
  const playing = mode !== null && (phase === "order_reveal" || phase === "playing" || phase === "game_over");

  // Apply the active variant + load its database whenever it changes.
  useEffect(() => {
    setVariant(variant);
    useKillerStore.setState({ gameVariant: variant });
    setDbReady(false);
    (variant === "wc" ? loadWorldCup() : loadPlayers())
      .then(() => setDbReady(true))
      .catch((e) => console.error("[GameEntry DB]", e));
  }, [variant]);
  useEffect(() => () => setVariant("pl"), []);

  // Delightful curtain swap between the two homepages (no page reload).
  const switchVariant = useCallback(() => {
    if (curtain.active) return;
    setCurtain({ active: true, to: isWC ? "pl" : "wc", phase: "cover" });
  }, [curtain.active, isWC]);

  const toHome = useCallback(() => {
    setMode(null);
    setScreen("home");
    useKillerStore.setState({ phase: "home", turnActive: false, winner: null });
  }, []);

  const startLocal = useCallback(() => { setMode("local"); startLocalGame(names); }, [names]);
  const startBots = useCallback(() => {
    setMode("bots");
    startTestGame({ humanName: botName.trim() || "You", botCount, skill });
  }, [botName, botCount, skill]);
  const replay = useCallback(() => {
    if (mode === "local") startLocalGame(names);
    else startTestGame({ humanName: botName.trim() || "You", botCount, skill });
  }, [mode, names, botName, botCount, skill]);

  const accentBtn = { background: "linear-gradient(135deg, var(--accent), var(--accent-2))", color: "#08121f" };

  // ── Live game ───────────────────────────────────────────────────────────────
  if (playing) {
    return (
      <div className={isWC ? "theme-wc" : ""} style={{ height: "100dvh", display: "flex", flexDirection: "column", position: "relative", background: "var(--app-bg)" }}>
        {mode === "bots" && <BotDriver skill={skill} />}
        {phase === "order_reveal" && <OrderReveal onDone={doOrderRevealDone} />}
        {phase === "playing" && <GameScreen />}
        {phase === "game_over" && winner && <WinnerScreen winner={winner} players={players} onPlayAgain={replay} />}

        <div className="fixed left-0 right-0 flex justify-center pointer-events-none" style={{ bottom: "calc(env(safe-area-inset-bottom, 8px) + 8px)", zIndex: 60 }}>
          <div className="pointer-events-auto flex items-center gap-2 rounded-full px-3 py-2" style={{ background: "rgba(8,10,15,0.9)", border: "1px solid rgba(var(--accent-rgb),0.4)", backdropFilter: "blur(8px)" }}>
            <span className="font-body text-xs px-1" style={{ color: "var(--accent)" }}>{isWC ? "🌍" : "⚽"} {mode === "local" ? "LOCAL" : "BOTS"}</span>
            <button onClick={replay} className="font-body text-xs px-3 py-1.5 rounded-full btn-press" style={{ background: "var(--card)", border: "1px solid var(--line)", color: "#fff" }}>Restart</button>
            <button onClick={toHome} className="font-body text-xs px-3 py-1.5 rounded-full btn-press" style={{ background: "var(--card)", border: "1px solid var(--line)", color: "#fff" }}>Home</button>
          </div>
        </div>
      </div>
    );
  }

  // ── Setup / home shell ────────────────────────────────────────────────────────
  return (
    <div className={isWC ? "theme-wc" : ""} style={{ height: "100dvh", overflowY: "auto", background: "var(--app-bg)", position: "relative" }}>
      <div style={{ position: "fixed", inset: 0, pointerEvents: "none",
        background: isWC
          ? "radial-gradient(700px circle at 88% 6%, rgba(45,108,255,0.16), transparent 60%), radial-gradient(560px circle at 4% 96%, rgba(0,193,118,0.14), transparent 60%)"
          : "radial-gradient(640px circle at 86% 8%, rgba(0,212,255,0.12), transparent 60%)" }} />

      <div className="max-w-md mx-auto px-6 py-10 flex flex-col gap-6 relative">

        {/* Title */}
        <div className="text-center">
          {isWC ? (
            <h1 className="font-display font-black uppercase leading-none" style={{ fontSize: 54, letterSpacing: "-0.02em" }}>
              <span className="wc-hero">World Cup</span><br /><span style={{ color: "#fff" }}>Killer</span>
            </h1>
          ) : (
            <h1 className="font-display font-black uppercase leading-none" style={{ fontSize: 60, letterSpacing: "-0.02em" }}>
              <span className="gradient-text">Prem</span><br /><span style={{ color: "#fff" }}>Killer</span>
            </h1>
          )}
          <p className="font-body text-xs mt-3 uppercase tracking-widest" style={{ color: "#4A5568" }}>
            {isWC ? "World Cup trivia · last man standing" : "Premier League trivia · last man standing"}
          </p>
        </div>

        {screen === "home" && (
          <div className="flex flex-col gap-3">
            <ModeButton title="Local game" sub="2–8 players, one phone" emoji="📱" onClick={() => setScreen("local")} primary />
            <ModeButton title="Vs bots" sub="You against the AI" emoji="🤖" onClick={() => setScreen("bots")} />
            <ModeButton
              title="Network game"
              sub="Host or join a room"
              emoji="🌐"
              onClick={() => router.push(isWC ? "/killer?mode=wc" : "/killer")}
            />

            <button onClick={switchVariant}
              className="btn-press block w-full text-center py-3.5 mt-3 rounded-2xl font-display font-black text-base uppercase tracking-wide"
              style={isWC
                ? { background: "var(--card)", border: "1px solid var(--line)", color: "#fff" }
                : { background: "linear-gradient(135deg, #00C176, #2D6CFF)", color: "#04140C" }}>
              {isWC ? "← Premier League" : "🌍 World Cup mode"}
            </button>
          </div>
        )}

        {screen === "local" && (
          <div className="flex flex-col gap-4">
            <Back onClick={() => setScreen("home")} />
            <div>
              <h2 className="font-display font-black text-3xl uppercase text-white leading-none">Local game</h2>
              <p className="font-body text-sm mt-1" style={{ color: "#4A5568" }}>Add 2–8 players. Pass the phone each turn.</p>
            </div>
            <div className="flex flex-col gap-2">
              {names.map((nm, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="font-display font-black text-sm w-6 text-center" style={{ color: "var(--accent)" }}>{i + 1}</span>
                  <input value={nm} onChange={(e) => setNames((a) => a.map((x, j) => (j === i ? e.target.value : x)))}
                    className="flex-1 rounded-xl px-4 py-3 font-body text-white text-sm" style={{ background: "var(--card-2)", border: "1px solid var(--line)" }}
                    placeholder={`Player ${i + 1}`} maxLength={16} />
                  {names.length > 2 && (
                    <button onClick={() => setNames((a) => a.filter((_, j) => j !== i))} className="btn-press w-9 h-9 rounded-xl flex-shrink-0" style={{ background: "var(--card)", border: "1px solid var(--line)", color: "#4A5568" }}>✕</button>
                  )}
                </div>
              ))}
              {names.length < 8 && (
                <button onClick={() => setNames((a) => [...a, ""])} className="btn-press py-3 rounded-xl font-body text-sm" style={{ background: "var(--card)", border: "1px dashed var(--line)", color: "var(--accent)" }}>+ Add player</button>
              )}
            </div>
            <StartButton disabled={!dbReady || names.map((n) => n.trim()).filter(Boolean).length < 2} onClick={startLocal} ready={dbReady} style={accentBtn} label="Start game ⚽" />
          </div>
        )}

        {screen === "bots" && (
          <div className="flex flex-col gap-5">
            <Back onClick={() => setScreen("home")} />
            <div>
              <h2 className="font-display font-black text-3xl uppercase text-white leading-none">Vs bots</h2>
              <p className="font-body text-sm mt-1" style={{ color: "#4A5568" }}>You against AI players.</p>
            </div>
            <Field label="Your name">
              <input value={botName} onChange={(e) => setBotName(e.target.value)} className="w-full rounded-xl px-4 py-3 font-body text-white text-sm" style={{ background: "var(--card-2)", border: "1px solid var(--line)" }} placeholder="You" maxLength={16} />
            </Field>
            <Field label={`AI players: ${botCount}`}>
              <input type="range" min={1} max={7} value={botCount} onChange={(e) => setBotCount(Number(e.target.value))} className="w-full" style={{ accentColor: "var(--accent)" }} />
            </Field>
            <Field label="AI skill">
              <div className="flex gap-2">
                {SKILLS.map((s) => (
                  <button key={s.label} onClick={() => setSkill(s.value)} className="flex-1 py-3 rounded-xl font-body text-sm btn-press"
                    style={{ background: skill === s.value ? "rgba(var(--accent-rgb),0.14)" : "var(--card-2)", border: skill === s.value ? "1px solid rgba(var(--accent-rgb),0.5)" : "1px solid var(--line)", color: skill === s.value ? "var(--accent)" : "#fff" }}>
                    {s.label}
                  </button>
                ))}
              </div>
            </Field>
            <StartButton disabled={!dbReady} onClick={startBots} ready={dbReady} style={accentBtn} label="Kick off ⚽" />
          </div>
        )}
      </div>

      {/* ── Delightful homepage switch curtain ──────────────────────────────── */}
      <AnimatePresence>
        {curtain.active && (
          <motion.div
            key="curtain"
            className="fixed inset-0 flex flex-col items-center justify-center"
            style={{ zIndex: 100, overflow: "hidden",
              background: curtain.to === "wc"
                ? "linear-gradient(150deg, #0A1A3A 0%, #14264F 60%, #0A1A3A 100%)"
                : "radial-gradient(120% 90% at 50% 30%, #0E1626 0%, #080A0F 70%)" }}
            initial={{ y: "100%" }}
            animate={{ y: curtain.phase === "cover" ? "0%" : "-100%" }}
            transition={{ duration: curtain.phase === "cover" ? 0.5 : 0.6, ease: curtain.phase === "cover" ? [0.34, 1.2, 0.64, 1] : [0.4, 0, 0.9, 1] }}
            onAnimationComplete={() => {
              if (curtain.phase === "cover") {
                setVariantState(curtain.to);
                setScreen("home");
                setMode(null);
                try { window.history.replaceState(null, "", curtain.to === "wc" ? "/killer/wc-test" : "/killer/test"); } catch {}
                setCurtain((c) => ({ ...c, phase: "reveal" }));
              } else {
                setCurtain({ active: false, to: "wc", phase: "cover" });
              }
            }}
          >
            {/* tri-colour sweep bar for World Cup */}
            {curtain.to === "wc" && (
              <motion.div className="wc-bar" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.5 }}
                style={{ position: "absolute", top: "32%", left: 0, right: 0, height: 4, transformOrigin: "left" }} />
            )}
            <motion.div
              initial={{ scale: 0.3, rotate: -40, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ type: "spring", stiffness: 200, damping: 12, delay: 0.05 }}
              style={{ fontSize: 96, lineHeight: 1, filter: "drop-shadow(0 10px 30px rgba(0,0,0,0.5))" }}
            >
              {curtain.to === "wc" ? "🌍" : "⚽"}
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }}
              className="font-display font-black uppercase mt-4 text-center" style={{ fontSize: 44, letterSpacing: "-0.02em", lineHeight: 0.95 }}
            >
              {curtain.to === "wc" ? (
                <span className="wc-hero">World Cup</span>
              ) : (
                <span style={{ background: "linear-gradient(135deg,#00D4FF,#0090CC)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>Prem</span>
              )}
              <br /><span style={{ color: "#fff" }}>Killer</span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ModeButton({ title, sub, emoji, onClick, primary, disabled }: { title: string; sub: string; emoji: string; onClick: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <button onClick={disabled ? undefined : onClick} disabled={disabled}
      className="btn-press w-full rounded-2xl px-5 py-4 flex items-center gap-4 text-left"
      style={{
        background: primary ? "linear-gradient(135deg, var(--accent), var(--accent-2))" : "var(--card)",
        border: primary ? "none" : "1px solid var(--line)",
        opacity: disabled ? 0.5 : 1,
      }}>
      <span style={{ fontSize: 26 }}>{emoji}</span>
      <div>
        <p className="font-display font-black text-xl uppercase leading-none" style={{ color: primary ? "#08121f" : "#fff" }}>{title}</p>
        <p className="font-body text-xs mt-1" style={{ color: primary ? "rgba(8,18,31,0.7)" : "#4A5568" }}>{sub}</p>
      </div>
    </button>
  );
}

function StartButton({ disabled, onClick, ready, style, label }: { disabled: boolean; onClick: () => void; ready: boolean; style: React.CSSProperties; label: string }) {
  return (
    <button onClick={onClick} disabled={disabled}
      className="btn-press w-full py-5 rounded-2xl font-display font-black uppercase text-2xl tracking-wide mt-1"
      style={disabled ? { background: "#1E2530", color: "#4A5568" } : style}>
      {ready ? label : "Loading…"}
    </button>
  );
}

function Back({ onClick }: { onClick: () => void }) {
  return <button onClick={onClick} className="font-body text-sm self-start" style={{ color: "#4A5568" }}>← Back</button>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="font-body text-xs uppercase tracking-widest mb-2" style={{ color: "#4A5568" }}>{label}</p>
      {children}
    </div>
  );
}
