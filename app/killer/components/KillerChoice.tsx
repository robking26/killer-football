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
      initial={{ opacity: 0, y: 14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
      className="rounded-2xl overflow-hidden"
      style={{ background: "linear-gradient(160deg, #2A0610, #160410)", border: "1px solid rgba(255,59,90,0.45)", boxShadow: "0 14px 40px rgba(255,40,70,0.16)" }}
    >
      <div className="px-5 pt-5 pb-4 text-center">
        <motion.div
          animate={{ scale: [1, 1.12, 1] }} transition={{ duration: 1.6, repeat: Infinity }}
          style={{ fontSize: 46, lineHeight: 1, filter: "drop-shadow(0 6px 18px rgba(255,40,70,0.5))" }}
        >
          ☠️
        </motion.div>
        <h3 className="font-display font-black uppercase mt-2" style={{ fontSize: 24, color: "#fff", letterSpacing: "-0.01em" }}>
          The Killer Question
        </h3>
        <p className="font-body text-xs mt-2" style={{ color: "#FFB3BF", lineHeight: 1.45 }}>
          Mystery difficulty — could be a gift, could be brutal.
        </p>

        <div className="flex items-stretch gap-2.5 mt-4 text-left">
          <div className="flex-1 rounded-xl px-3 py-2.5" style={{ background: "rgba(0,255,133,0.08)", border: "1px solid rgba(0,255,133,0.28)" }}>
            <p className="font-display font-black text-lg" style={{ color: "#3DF59B" }}>+1 life</p>
            <p className="font-body text-[11px]" style={{ color: "#9FE9C4" }}>if you answer right</p>
          </div>
          <div className="flex-1 rounded-xl px-3 py-2.5" style={{ background: "rgba(255,59,90,0.10)", border: "1px solid rgba(255,59,90,0.32)" }}>
            <p className="font-display font-black text-lg" style={{ color: "#FF5A74" }}>You&apos;re out</p>
            <p className="font-body text-[11px]" style={{ color: "#F3A6B2" }}>if you get it wrong</p>
          </div>
        </div>
      </div>

      {/* countdown */}
      <div style={{ height: 3, background: "rgba(255,255,255,0.08)" }}>
        <div style={{ height: "100%", width: `${pct}%`, background: "#FF3B5A", transition: "width 0.08s linear" }} />
      </div>

      <div className="flex gap-2.5 p-4">
        <button onClick={onSafe} className="btn-press flex-1 py-3.5 rounded-xl font-display font-black uppercase text-sm"
          style={{ background: "var(--card-2)", border: "1px solid var(--line)", color: "#fff" }}>
          Play it safe
        </button>
        <button onClick={onTake} className="btn-press flex-1 py-3.5 rounded-xl font-display font-black uppercase text-sm"
          style={{ background: "linear-gradient(135deg, #FF3B5A, #B11030)", color: "#fff", boxShadow: "inset 0 -3px 0 rgba(0,0,0,0.22)" }}>
          ☠️ Take it
        </button>
      </div>
    </motion.div>
  );
}
