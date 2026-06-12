"use client";
// GameEntry — the homepage for a competition (Premier League or World Cup).
// It only chooses how to play: each mode is its own page (Local / Vs bots live
// under /killer/{test,wc-test}/{mode}; Network hands off to the /killer lobby).
// The Prem ↔ World Cup toggle swaps the homepage in place with a dramatic
// curtain, updating the URL so the back journey stays contextual.
import { useRef, useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import confetti from "canvas-confetti";
import { useKillerStore } from "@/lib/killerStore";
import { setVariant, GameVariant } from "@/lib/gameVariant";
import ExampleQuestions from "./ExampleQuestions";

export default function GameEntry({ initialVariant }: { initialVariant: GameVariant }) {
  const router = useRouter();
  const [variant, setVariantState] = useState<GameVariant>(initialVariant);
  const isWC = variant === "wc";
  const base = isWC ? "/worldcup" : "/prem";
  const fromTag = isWC ? "worldcup" : "prem";
  const shellRef = useRef<HTMLDivElement>(null);

  // Curtain transition when switching between the Prem & World Cup homepages.
  const [curtain, setCurtain] = useState<{ active: boolean; to: GameVariant; phase: "cover" | "reveal" }>({ active: false, to: "wc", phase: "cover" });

  // Mirror the active variant into the module + store so theming follows.
  useEffect(() => {
    setVariant(variant);
    useKillerStore.setState({ gameVariant: variant });
  }, [variant]);

  const switchVariant = useCallback(() => {
    if (curtain.active) return;
    setCurtain({ active: true, to: isWC ? "pl" : "wc", phase: "cover" });
  }, [curtain.active, isWC]);

  // Share the homepage (Prem or World Cup depending on where you are). The link
  // unfurls with the competition's OG image automatically.
  const shareHome = useCallback(() => {
    if (typeof window === "undefined") return;
    const origin = window.location.origin;
    const url = isWC ? `${origin}/worldcup` : `${origin}/`;
    const game = isWC ? "World Cup Killer" : "Prem Killer";
    const text = `Can you survive ${game}? Last one standing wins. Play now: ${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }, [isWC]);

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

        <div className="flex flex-col gap-3">
          <VariantToggle isWC={curtain.active ? curtain.to === "wc" : isWC} onToggle={switchVariant} />

          <ExampleQuestions variant={variant} />

          <ModeButton title="Vs bots" sub="You against the AI" emoji="🤖" onClick={() => router.push(`${base}/bots`)} />
          <ModeButton title="Local game" sub="Up to 8 players, 1 device" emoji="📱" onClick={() => router.push(`${base}/local`)} />
          <ModeButton title="Network game" sub="Up to 8 players, up to 8 devices" emoji="🌐"
            onClick={() => router.push(`${base}/network`)} />

          <a href={`/howtoplay?from=${fromTag}`}
            className="btn-press block w-full text-center py-3.5 rounded-2xl font-body font-semibold text-sm mt-1"
            style={{ background: "transparent", color: "var(--text)", border: "1px solid rgba(255,255,255,0.1)" }}>
            How to play
          </a>

          <div className="flex justify-center flex-wrap gap-2 mt-3">
            <button onClick={shareHome}
              className="btn-press flex items-center gap-1.5 rounded-full font-body"
              style={{ height: 34, padding: "0 16px", background: "transparent", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text2)", fontSize: 12, fontWeight: 600 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
              Share
            </button>
            <a href={`/feedback?from=${fromTag}`}
              className="flex items-center gap-1.5 rounded-full font-body"
              style={{ height: 34, padding: "0 16px", background: "transparent", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text2)", fontSize: 12, fontWeight: 600, textDecoration: "none" }}>
              💬 Leave a comment
            </a>
            <a href="https://ko-fi.com/borkylabs" target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-1.5 rounded-full font-body"
              style={{ height: 34, padding: "0 16px", background: "transparent", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text2)", fontSize: 12, fontWeight: 600 }}>
              ☕ Support Borky Labs
            </a>
          </div>
        </div>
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
                  setVariantState(curtain.to);
                  shellRef.current?.scrollTo({ top: 0 }); // land on the new homepage at the top
                  try { window.history.replaceState(null, "", toWC ? "/worldcup" : "/prem"); } catch {}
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
function ModeButton({ title, sub, emoji, onClick }: { title: string; sub: string; emoji: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="btn-press w-full rounded-2xl"
      style={{ background: "var(--card)", border: "1px solid var(--line)" }}>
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

// Creative competition toggle — a sliding knob (ball ⚽ ↔ globe 🌍) that flips
// between Prem and World Cup, triggering the dramatic switch transition.
function VariantToggle({ isWC, onToggle }: { isWC: boolean; onToggle: () => void }) {
  return (
    <div className="flex justify-center">
      <button onClick={onToggle} aria-label="Switch competition"
        className="btn-press relative flex items-stretch rounded-full"
        style={{ width: 248, height: 52, background: "var(--card-2)", border: "1px solid var(--line)" }}>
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
<span style={{ fontSize: 15 }}>🌍🏆</span> WC
        </div>
      </button>
    </div>
  );
}
