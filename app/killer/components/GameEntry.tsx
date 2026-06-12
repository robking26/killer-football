"use client";
// GameEntry — the home screen for a given variant (Premier League or World Cup).
// Three ways to play: Local (pass-and-play, up to 8 on one device), Vs bots
// (you + AI), or Network (host/join a room). Local + Vs bots run on this device;
// Network hands off to the existing realtime lobby at /killer.
import { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import confetti from "canvas-confetti";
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
import ExampleQuestions from "./ExampleQuestions";

const SKILLS = [
  { label: "Rookie", value: 0.4, hint: "Forgiving" },
  { label: "Decent", value: 0.65, hint: "Balanced" },
  { label: "Pro", value: 0.85, hint: "Ruthless" },
];

type Screen = "home" | "local" | "bots" | "network";
type Mode = "local" | "bots" | null;

export default function GameEntry({ initialVariant }: { initialVariant: GameVariant }) {
  const router = useRouter();
  const [variant, setVariantState] = useState<GameVariant>(initialVariant);
  const isWC = variant === "wc";
  const shellRef = useRef<HTMLDivElement>(null);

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

  const startLocal = useCallback(() => { primeHaptics(); setMode("local"); startLocalGame(names); }, [names]);
  const startBots = useCallback(() => {
    primeHaptics();
    setMode("bots");
    startTestGame({ humanName: botName.trim() || "You", botCount, skill });
  }, [botName, botCount, skill]);
  // Quick-test the Killer Question: a vs-bots game with it armed at round 2.
  const startKiller = useCallback(() => {
    primeHaptics();
    setMode("bots");
    startKillerTest(botName.trim() || "You");
  }, [botName]);
  const replay = useCallback(() => {
    primeHaptics();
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
    <div ref={shellRef} className={isWC ? "theme-wc" : ""} style={{ height: "100dvh", overflowY: "auto", background: "var(--app-bg)", position: "relative" }}>
      {/* Background — soft accent glows, tinted per competition */}
      <div style={{ position: "fixed", inset: 0, pointerEvents: "none",
        background: isWC
          ? "radial-gradient(680px circle at 88% 4%, rgba(45,108,255,0.20), transparent 58%), radial-gradient(560px circle at 4% 98%, rgba(46,230,166,0.16), transparent 60%)"
          : "radial-gradient(620px circle at 88% 2%, rgba(4,245,255,0.16), transparent 56%), radial-gradient(580px circle at 4% 96%, rgba(139,92,246,0.22), transparent 60%), radial-gradient(520px circle at 52% 118%, rgba(0,255,133,0.10), transparent 60%)" }} />

      <div className="max-w-md mx-auto px-6 py-10 flex flex-col gap-6 relative">

        {/* Title */}
        <div className="text-center">
          {isWC ? (
            <h1 className="font-display font-black uppercase leading-none" style={{ fontSize: 56, letterSpacing: "-0.02em" }}>
              <span className="wc-hero">World Cup</span><br /><span style={{ color: "#fff" }}>Killer</span>
            </h1>
          ) : (
            <h1 className="font-display font-black uppercase leading-none" style={{ fontSize: 60, letterSpacing: "-0.02em" }}>
              <span className="pl-hero">Prem</span><br /><span style={{ color: "#fff" }}>Killer</span>
            </h1>
          )}
          <p className="font-body text-xs mt-3 uppercase tracking-widest" style={{ color: "var(--text2)" }}>
            {isWC ? "World Cup trivia · last man standing" : "Premier League trivia · last man standing"}
          </p>
        </div>

        {screen === "home" && (
          <div className="flex flex-col gap-3">
            <ExampleQuestions variant={variant} />

            <ModeButton title="Local game" sub="2–8 players, one phone" emoji="📱" onClick={() => setScreen("local")} />
            <ModeButton title="Vs bots" sub="You against the AI" emoji="🤖" onClick={() => setScreen("bots")} />
            <ModeButton title="Network game" sub="Host or join a room" emoji="🌐" onClick={() => setScreen("network")} />

            {/* Dev quick-link — jump straight into a game with the Killer armed. */}
            <button onClick={startKiller} disabled={!dbReady}
              className="btn-press w-full rounded-xl py-3 flex items-center justify-center gap-2 font-display font-black uppercase text-sm mt-0.5"
              style={{ background: "rgba(255,59,90,0.10)", border: "1px solid rgba(255,59,90,0.4)", color: "#FF5A74", opacity: dbReady ? 1 : 0.5 }}>
              ☠️ Test the Killer Question
            </button>

            <a href="/killer/how-to-play"
              className="btn-press block w-full text-center py-3.5 rounded-2xl font-body font-semibold text-sm mt-1"
              style={{ background: "transparent", color: "var(--text)", border: "1px solid var(--line)" }}>
              How to play
            </a>

            <VariantToggle isWC={isWC} onToggle={switchVariant} />
            <p className="text-center font-body" style={{ color: "var(--text2)", fontSize: 11, marginTop: 8 }}>
              Tap to switch competition
            </p>

            <div className="flex justify-center mt-3">
              <a href="https://ko-fi.com/borkylabs" target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1.5 rounded-full font-body"
                style={{ height: 34, padding: "0 16px", background: "var(--card-2)", border: "1px solid var(--line)", color: "var(--text2)", fontSize: 12, fontWeight: 600 }}>
                ☕ Support Borky Labs
              </a>
            </div>
          </div>
        )}

        {screen === "local" && (
          <div className="flex flex-col gap-5">
            <Back onClick={() => setScreen("home")} />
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
        )}

        {screen === "bots" && (
          <div className="flex flex-col gap-5">
            <Back onClick={() => setScreen("home")} />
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
                <p className="font-body text-sm" style={{ color: "var(--text2)" }}>
                  {botCount + 1} players in total
                </p>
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

        {screen === "network" && (
          <div className="flex flex-col gap-5">
            <Back onClick={() => setScreen("home")} />
            <div>
              <h2 className="font-display font-black text-3xl uppercase text-white leading-none">Network game</h2>
              <p className="font-body text-sm mt-1" style={{ color: "var(--text2)" }}>Everyone plays on their own phone. Host a room or join with a 4-letter code.</p>
            </div>

            <button onClick={() => router.push(isWC ? "/killer?mode=wc&start=create" : "/killer?start=create")}
              className="btn-press w-full rounded-2xl" style={{ ...accentBtn }}>
              <span className="flex items-center gap-4 text-left px-5 py-4 w-full">
                <span style={{ fontSize: 27 }}>🏟️</span>
                <span className="block">
                  <span className="font-display font-black text-xl uppercase leading-none block" style={{ color: "#08121f" }}>Create room</span>
                  <span className="font-body text-xs mt-1 block" style={{ color: "rgba(8,18,31,0.72)" }}>Host — friends join you</span>
                </span>
              </span>
            </button>

            <button onClick={() => router.push(isWC ? "/killer?mode=wc&start=join" : "/killer?start=join")}
              className="btn-press w-full rounded-2xl" style={{ background: "var(--card)", border: "1px solid var(--line)" }}>
              <span className="flex items-center gap-4 text-left px-5 py-4 w-full">
                <span style={{ fontSize: 27 }}>🔑</span>
                <span className="block">
                  <span className="font-display font-black text-xl uppercase leading-none block" style={{ color: "#fff" }}>Join room</span>
                  <span className="font-body text-xs mt-1 block" style={{ color: "var(--text2)" }}>Enter a 4-letter code</span>
                </span>
              </span>
            </button>
          </div>
        )}
      </div>

      {/* ── Dramatic homepage switch curtain ────────────────────────────────── */}
      <AnimatePresence>
        {curtain.active && (() => {
          const toWC = curtain.to === "wc";
          const ray = toWC ? "#2EE6A6" : "#04F5FF";
          const cols = toWC
            ? ["#00C176", "#2D6CFF", "#FFC93C", "#E63946", "#ffffff"]
            : ["#04F5FF", "#00FF85", "#2D9CFF", "#8B5CF6", "#ffffff"];
          return (
            <motion.div
              key="curtain"
              className="fixed inset-0 flex flex-col items-center justify-center"
              style={{ zIndex: 100, overflow: "hidden",
                background: toWC
                  ? "radial-gradient(130% 100% at 50% 35%, #16315F 0%, #0A1A3A 55%, #050D22 100%)"
                  : "radial-gradient(130% 100% at 50% 35%, #2D1A60 0%, #0E0A24 55%, #070418 100%)" }}
              initial={{ y: "100%" }}
              animate={{ y: curtain.phase === "cover" ? "0%" : "-110%" }}
              transition={{ duration: curtain.phase === "cover" ? 0.55 : 0.62,
                ease: curtain.phase === "cover" ? [0.16, 1.3, 0.5, 1] : [0.7, 0, 0.84, 0] }}
              onAnimationComplete={() => {
                if (curtain.phase === "cover") {
                  setVariantState(curtain.to); setScreen("home"); setMode(null);
                  shellRef.current?.scrollTo({ top: 0 }); // land on the new homepage at the top
                  try { window.history.replaceState(null, "", toWC ? "/killer/wc-test" : "/killer/test"); } catch {}
                  // celebratory burst
                  confetti({ particleCount: 130, spread: 100, startVelocity: 48, origin: { y: 0.46 }, colors: cols, scalar: 1.1 });
                  confetti({ particleCount: 60, angle: 60, spread: 75, origin: { x: 0, y: 0.65 }, colors: cols });
                  confetti({ particleCount: 60, angle: 120, spread: 75, origin: { x: 1, y: 0.65 }, colors: cols });
                  setTimeout(() => setCurtain((c) => ({ ...c, phase: "reveal" })), 900);
                } else {
                  setCurtain({ active: false, to: "wc", phase: "cover" });
                }
              }}
            >
              {/* spinning rays */}
              <motion.div animate={{ rotate: 360 }} transition={{ duration: 9, ease: "linear", repeat: Infinity }}
                style={{ position: "absolute", width: "200vw", height: "200vw", borderRadius: "50%",
                  background: `repeating-conic-gradient(from 0deg, ${ray}22 0deg 5deg, transparent 5deg 18deg)`,
                  WebkitMaskImage: "radial-gradient(closest-side, #000 16%, transparent 64%)",
                  maskImage: "radial-gradient(closest-side, #000 16%, transparent 64%)" }} />
              {/* shockwave ring */}
              <motion.div initial={{ scale: 0, opacity: 0.7 }} animate={{ scale: 3.6, opacity: 0 }} transition={{ duration: 1.0, ease: "easeOut", delay: 0.08 }}
                style={{ position: "absolute", width: 220, height: 220, borderRadius: "50%", border: `3px solid ${ray}` }} />
              {/* white flash */}
              <motion.div initial={{ opacity: 0.55 }} animate={{ opacity: 0 }} transition={{ duration: 0.45 }}
                style={{ position: "absolute", inset: 0, background: "#fff" }} />

              {/* emoji slam */}
              <motion.div
                initial={{ scale: 0.1, rotate: -70, opacity: 0 }}
                animate={{ scale: [0.1, 1.35, 1], rotate: [-70, 14, 0], opacity: 1 }}
                transition={{ duration: 0.7, times: [0, 0.65, 1], ease: "easeOut" }}
                style={{ fontSize: 124, lineHeight: 1, position: "relative", filter: `drop-shadow(0 12px 36px ${ray}88)` }}
              >
                {toWC ? "🌍" : "⚽"}
              </motion.div>
              {/* title slam */}
              <motion.div
                initial={{ scale: 1.8, opacity: 0, y: 8 }} animate={{ scale: 1, opacity: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 320, damping: 13, delay: 0.16 }}
                className="font-display font-black uppercase mt-3 text-center relative" style={{ fontSize: 52, letterSpacing: "-0.02em", lineHeight: 0.9 }}
              >
                <span className={toWC ? "wc-hero" : "pl-hero"}>{toWC ? "World Cup" : "Prem"}</span>
                <br /><span style={{ color: "#fff", textShadow: `0 0 30px ${ray}66` }}>Killer</span>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}

// All three modes share the same weight: a dark card with a tinted icon tile.
function ModeButton({ title, sub, emoji, onClick, disabled }: { title: string; sub: string; emoji: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button onClick={disabled ? undefined : onClick} disabled={disabled}
      className="btn-press w-full rounded-2xl"
      style={{ background: "var(--card)", border: "1px solid var(--line)", opacity: disabled ? 0.5 : 1 }}>
      <span className="flex items-center gap-4 text-left px-5 py-4 w-full">
        <span className="flex items-center justify-center flex-shrink-0 rounded-xl"
          style={{ width: 46, height: 46, fontSize: 24, background: "rgba(var(--accent-rgb),0.12)", border: "1px solid rgba(var(--accent-rgb),0.22)" }}>
          {emoji}
        </span>
        <span className="block">
          <span className="font-display font-black text-xl uppercase leading-none block" style={{ color: "#fff" }}>{title}</span>
          <span className="font-body text-xs mt-1 block" style={{ color: "var(--text2)" }}>{sub}</span>
        </span>
      </span>
    </button>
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

function Back({ onClick }: { onClick: () => void }) {
  return <button onClick={onClick} className="font-body text-sm self-start" style={{ color: "var(--text2)" }}>← Back</button>;
}

// Big tappable −/+ stepper for picking a count.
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

// Creative competition toggle — a sliding knob (ball ⚽ ↔ globe 🌍) that flips
// between Prem and World Cup, triggering the dramatic switch transition.
function VariantToggle({ isWC, onToggle }: { isWC: boolean; onToggle: () => void }) {
  return (
    <div className="flex justify-center mt-6">
      <button onClick={onToggle} aria-label="Switch competition"
        className="btn-press relative flex items-stretch rounded-full"
        style={{ width: 248, height: 52, background: "var(--card-2)", border: "1px solid var(--line)" }}>
        {/* sliding knob */}
        <motion.div
          initial={false}
          animate={{ left: isWC ? 124 : 4 }}
          transition={{ type: "spring", stiffness: 480, damping: 30 }}
          style={{
            position: "absolute", top: 4, width: 120, height: 42, borderRadius: 999,
            background: isWC ? "linear-gradient(135deg,#00C176,#2D6CFF)" : "linear-gradient(135deg,#04F5FF,#00FF85)",
            boxShadow: isWC ? "0 5px 20px rgba(45,108,255,0.45)" : "0 5px 20px rgba(4,245,255,0.4)",
          }}
        />
        <div className="relative flex-1 flex items-center justify-center gap-1.5 font-display font-black uppercase"
          style={{ zIndex: 1, fontSize: 14, letterSpacing: "0.02em", color: isWC ? "var(--text3)" : "#06140c" }}>
          <span style={{ fontSize: 15 }}>⚽</span> Prem
        </div>
        <div className="relative flex-1 flex items-center justify-center gap-1.5 font-display font-black uppercase"
          style={{ zIndex: 1, fontSize: 14, letterSpacing: "0.02em", color: isWC ? "#06140c" : "var(--text3)" }}>
          WC <span style={{ fontSize: 15 }}>🌍🏆</span>
        </div>
      </button>
    </div>
  );
}
