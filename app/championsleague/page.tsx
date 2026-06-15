"use client";
// Champions League Killer — standalone entry. Reachable only via /championsleague
// (not linked from the main homepage). UEFA-style navy/starball branding.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { setVariant } from "@/lib/gameVariant";
import { useKillerStore } from "@/lib/killerStore";
import { primeHaptics } from "@/lib/haptics";

export default function ChampionsLeagueHome() {
  const router = useRouter();
  const base = "/championsleague";

  useEffect(() => { setVariant("cl"); useKillerStore.setState({ gameVariant: "cl" }); }, []);

  const go = (path: string) => { primeHaptics(); router.push(path); };

  return (
    <div className="theme-cl" style={{ height: "100dvh", overflowY: "auto", background: "var(--app-bg)", position: "relative" }}>
      {/* Starry navy backdrop */}
      <div style={{ position: "fixed", inset: 0, pointerEvents: "none",
        background: "radial-gradient(700px circle at 84% 2%, rgba(77,124,255,0.28), transparent 56%), radial-gradient(620px circle at 6% 100%, rgba(199,212,255,0.10), transparent 60%)" }} />

      <div className="max-w-md mx-auto px-6 py-10 flex flex-col gap-6 relative">
        {/* Title */}
        <div className="text-center">
          <div style={{ fontSize: 40, lineHeight: 1 }}>✦ ⚽ ✦</div>
          <h1 className="font-display font-black uppercase leading-none mt-3" style={{ fontSize: 52, letterSpacing: "-0.02em" }}>
            <span style={{ color: "#C7D4FF" }}>Champions</span><br />
            <span style={{ color: "#fff" }}>League Killer</span>
          </h1>
          <p className="font-body text-xs mt-3 uppercase tracking-widest" style={{ color: "var(--text2)" }}>
            Champions League trivia · last man standing
          </p>
          <p className="font-body text-xs mt-2" style={{ color: "var(--text3)" }}>1992/93 – 2025/26 · {"✨"} preview</p>
        </div>

        <div className="flex flex-col gap-3">
          <ModeButton title="Vs bots" sub="You against the AI" emoji="🤖" onClick={() => go(`${base}/bots`)} />
          <ModeButton title="Local game" sub="Up to 8 players, 1 device" emoji="📱" onClick={() => go(`${base}/local`)} />
          <ModeButton title="Network game" sub="Up to 8 players, up to 8 devices" emoji="🌐" onClick={() => go(`${base}/network`)} />

          <a href="/howtoplay?from=championsleague"
            className="btn-press block w-full text-center py-3.5 rounded-2xl font-body font-semibold text-sm mt-1"
            style={{ background: "transparent", color: "var(--text)", border: "1px solid rgba(255,255,255,0.1)" }}>
            How to play
          </a>
        </div>
      </div>
    </div>
  );
}

function ModeButton({ title, sub, emoji, onClick }: { title: string; sub: string; emoji: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="btn-press w-full rounded-2xl"
      style={{ background: "var(--card)", border: "1px solid var(--line)" }}>
      <span className="flex items-center gap-4 text-left px-5 py-4 w-full">
        <span style={{ fontSize: 27 }}>{emoji}</span>
        <span className="block">
          <span className="font-display font-black text-xl uppercase leading-none block" style={{ color: "#fff" }}>{title}</span>
          <span className="font-body text-xs mt-1 block" style={{ color: "var(--text2)" }}>{sub}</span>
        </span>
      </span>
    </button>
  );
}
