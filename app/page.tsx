"use client";
// Football Killer — the home hub. Pick a question pack (FUT-style cards), then
// Quick Play (vs bots) or Play With Mates (online room / local). The selected
// pack themes the page and maps to its game routes.
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { PACKS, Pack } from "@/lib/packs";
import { setVariant } from "@/lib/gameVariant";
import { useKillerStore } from "@/lib/killerStore";
import { primeHaptics } from "@/lib/haptics";
import PackCard from "./killer/components/PackCard";
import ExampleQuestions from "./killer/components/ExampleQuestions";

const SHOW_EXAMPLES = false; // kept on the homepage but hidden for now

export default function Home() {
  const router = useRouter();
  const [pack, setPack] = useState<Pack>(PACKS[0]);
  const [mates, setMates] = useState(false);

  // Theme the hub + prime the engine for the chosen pack.
  useEffect(() => {
    setVariant(pack.variant);
    useKillerStore.setState({ gameVariant: pack.variant });
  }, [pack.variant]);

  const select = (p: Pack) => { primeHaptics(); setPack(p); };
  const go = (path: string) => { primeHaptics(); router.push(path); };

  return (
    <div className={pack.theme} style={{ height: "100dvh", overflowY: "auto", background: "var(--app-bg)", position: "relative", transition: "background 0.4s ease" }}>
      {/* per-pack ambient glow */}
      <div style={{ position: "fixed", inset: 0, pointerEvents: "none", transition: "background 0.4s ease",
        background: `radial-gradient(680px circle at 86% 0%, ${pack.accent2}33, transparent 56%), radial-gradient(620px circle at 6% 100%, ${pack.accent}2e, transparent 60%)` }} />

      <div className="max-w-md mx-auto px-6 pt-10 pb-12 flex flex-col gap-7 relative">
        {/* Brand */}
        <div className="text-center">
          <div style={{ fontSize: 30, lineHeight: 1 }}>⚽</div>
          <h1 className="font-display font-black uppercase gradient-text leading-none mt-2" style={{ fontSize: 56, letterSpacing: "-0.03em" }}>
            Football<br />Killer
          </h1>
          <div className="flex items-center justify-center gap-2 mt-4">
            <Chip>Ball Knowledge</Chip>
            <Chip>Last Man Standing</Chip>
          </div>
        </div>

        {/* Pack picker */}
        <div>
          <p className="font-body text-xs uppercase tracking-widest text-center mb-3" style={{ color: "var(--text2)" }}>Choose your pack</p>
          <div className="flex gap-3 overflow-x-auto pb-2 -mx-6 px-6" style={{ scrollSnapType: "x mandatory" }}>
            {PACKS.map((p) => (
              <div key={p.id} style={{ scrollSnapAlign: "center" }}>
                <PackCard pack={p} selected={pack.id === p.id} onSelect={() => select(p)} />
              </div>
            ))}
          </div>
          <p className="font-body text-xs text-center mt-1" style={{ color: "var(--text3)" }}>{pack.blurb}</p>
        </div>

        {/* Play */}
        <div className="flex flex-col gap-3">
          <button onClick={() => go(`/${pack.id}/bots`)}
            className="btn-press w-full py-5 rounded-2xl font-display font-black uppercase text-2xl tracking-wide"
            style={{ background: "linear-gradient(135deg, var(--accent), var(--accent-2))", color: "var(--brand-ink)" }}>
            ⚡ Quick Play
          </button>

          <button onClick={() => { primeHaptics(); setMates((m) => !m); }}
            className="btn-press w-full py-5 rounded-2xl font-display font-black uppercase text-2xl tracking-wide"
            style={{ background: "var(--card)", border: "1px solid var(--line)", color: "#fff" }}>
            👥 Play With Mates
          </button>

          <AnimatePresence initial={false}>
            {mates && (
              <motion.div
                initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.25 }} style={{ overflow: "hidden" }}>
                <div className="flex flex-col gap-2.5 pt-1">
                  <MateBtn emoji="🏟️" title="Create a room" sub="Host — friends join you" onClick={() => go(`/${pack.id}/network?go=create`)} />
                  <MateBtn emoji="🔑" title="Join a room" sub="Enter a 4-letter code" onClick={() => go(`/${pack.id}/network?go=join`)} />
                  <MateBtn emoji="📱" title="Local game" sub="Up to 8 players, one device" onClick={() => go(`/${pack.id}/local`)} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer links */}
        <div className="flex items-center justify-center gap-2 mt-1 flex-wrap">
          <a href={`/howtoplay?from=${pack.id}`} className="flex items-center gap-1.5 rounded-full font-body"
            style={{ height: 34, padding: "0 16px", background: "transparent", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text2)", fontSize: 12, fontWeight: 600, textDecoration: "none" }}>
            How to play
          </a>
          <a href={`/feedback?from=${pack.id}`} className="flex items-center gap-1.5 rounded-full font-body"
            style={{ height: 34, padding: "0 16px", background: "transparent", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text2)", fontSize: 12, fontWeight: 600, textDecoration: "none" }}>
            💬 Leave a comment
          </a>
          <a href="https://ko-fi.com/borkylabs" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 rounded-full font-body"
            style={{ height: 34, padding: "0 16px", background: "transparent", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text2)", fontSize: 12, fontWeight: 600, textDecoration: "none" }}>
            ☕ Support us
          </a>
        </div>

        {SHOW_EXAMPLES && <ExampleQuestions variant={pack.variant} />}
      </div>
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="font-body font-bold uppercase" style={{ fontSize: 10.5, letterSpacing: "0.14em", color: "var(--brand-ink)",
      background: "linear-gradient(135deg, var(--accent), var(--accent-2))", borderRadius: 999, padding: "5px 11px" }}>
      {children}
    </span>
  );
}

function MateBtn({ emoji, title, sub, onClick }: { emoji: string; title: string; sub: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="btn-press w-full rounded-2xl" style={{ background: "var(--card-2)", border: "1px solid var(--line)" }}>
      <span className="flex items-center gap-3.5 text-left px-5 py-3.5 w-full">
        <span style={{ fontSize: 23 }}>{emoji}</span>
        <span className="block">
          <span className="font-display font-black text-lg uppercase leading-none block" style={{ color: "#fff" }}>{title}</span>
          <span className="font-body text-xs mt-0.5 block" style={{ color: "var(--text2)" }}>{sub}</span>
        </span>
      </span>
    </button>
  );
}
