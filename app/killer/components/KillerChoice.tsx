"use client";
// KillerChoice — shown to the active player during the "offer" phase. They can
// take the Killer Question (mystery difficulty, huge stakes) or play it safe.
// A countdown bar adds pressure; if it runs out the host auto-plays-on.
import { useEffect, useState } from "react";
import { motion } from "framer-motion";

const DECISION_MS = 16000;

export default function KillerChoice({ onTake, onSafe }: { onTake: () => void; onSafe: () => void }) {
  const [pct, setPct] = useState(100);
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => {
      const left = Math.max(0, 1 - (Date.now() - start) / DECISION_MS);
      setPct(left * 100);
      if (left <= 0) clearInterval(id);
    }, 80);
    return () => clearInterval(id);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
      className="rounded-2xl overflow-hidden"
      style={{ background: "var(--card)", border: "1px solid rgba(255,59,90,0.35)" }}
    >
      <div className="px-5 pt-5 pb-4 text-center">
        <div style={{ fontSize: 34, lineHeight: 1 }}>☠️</div>
        <h3 className="font-display font-black uppercase mt-1.5" style={{ fontSize: 22, color: "#fff", letterSpacing: "-0.01em" }}>
          The Killer Question
        </h3>
        <p className="font-body text-xs mt-1.5" style={{ color: "var(--text2)" }}>
          Mystery difficulty — your call.
        </p>

        {/* Stakes — two calm one-liners */}
        <div className="flex flex-col gap-1.5 mt-4 text-left">
          <div className="flex items-center gap-2 font-body text-sm">
            <span style={{ color: "#3DF59B" }}>✓</span>
            <span style={{ color: "var(--text)" }}>Right — <strong style={{ color: "#3DF59B" }}>+1 life</strong></span>
          </div>
          <div className="flex items-center gap-2 font-body text-sm">
            <span style={{ color: "#FF5A74" }}>✕</span>
            <span style={{ color: "var(--text)" }}>Wrong — <strong style={{ color: "#FF5A74" }}>instantly out</strong></span>
          </div>
        </div>
      </div>

      {/* subtle countdown */}
      <div style={{ height: 2, background: "rgba(255,255,255,0.06)" }}>
        <div style={{ height: "100%", width: `${pct}%`, background: "rgba(255,90,116,0.7)", transition: "width 0.08s linear" }} />
      </div>

      <div className="flex gap-2.5 p-4">
        <button onClick={onSafe} className="btn-press flex-1 py-3.5 rounded-xl font-display font-black uppercase text-sm"
          style={{ background: "var(--card-2)", border: "1px solid var(--line)", color: "#fff" }}>
          Play it safe
        </button>
        <button onClick={onTake} className="btn-press flex-1 py-3.5 rounded-xl font-display font-black uppercase text-sm"
          style={{ background: "#E0294A", color: "#fff" }}>
          ☠️ Take it
        </button>
      </div>
    </motion.div>
  );
}
