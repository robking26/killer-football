"use client";
import { useEffect, useState } from "react";
import { loadPlayers } from "@/lib/players";

interface Props {
  onLoaded: () => void;
}

export default function DatabaseLoader({ onLoaded }: Props) {
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const tick = setInterval(() => {
      setProgress((p) => Math.min(p + 3, 85));
    }, 80);

    loadPlayers()
      .then(() => {
        clearInterval(tick);
        if (mounted) {
          setProgress(100);
          setTimeout(onLoaded, 400);
        }
      })
      .catch((e) => {
        clearInterval(tick);
        if (mounted) setError(String(e));
      });

    return () => {
      mounted = false;
      clearInterval(tick);
    };
  }, [onLoaded]);

  return (
    <div className="flex flex-col items-center justify-center h-full px-8">
      <div className="mb-8">
        <span
          className="font-display font-black text-4xl uppercase tracking-tight gradient-text"
        >
          PREM KILLER
        </span>
      </div>

      {error ? (
        <div
          className="rounded-2xl p-5 text-center max-w-sm"
          style={{ background: "rgba(255,59,59,0.1)", border: "1px solid rgba(255,59,59,0.3)" }}
        >
          <p className="font-body text-sm mb-2" style={{ color: "#FF3B3B" }}>⚠️ Failed to load database</p>
          <p className="font-body text-xs" style={{ color: "#4A5568" }}>
            Make sure players.json is uploaded to /public/data/
          </p>
        </div>
      ) : (
        <div className="w-full max-w-xs">
          <div className="flex justify-between mb-2">
            <span className="font-body text-xs uppercase tracking-widest" style={{ color: "#4A5568" }}>
              Loading database
            </span>
            <span className="font-display font-bold text-sm" style={{ color: "#00D4FF" }}>
              {progress}%
            </span>
          </div>
          <div
            className="w-full rounded-full overflow-hidden"
            style={{ height: "3px", background: "#1E2530" }}
          >
            <div
              className="h-full rounded-full transition-all duration-100"
              style={{
                width: `${progress}%`,
                background: "linear-gradient(90deg, #00D4FF, #0090CC)",
                boxShadow: "0 0 8px rgba(0,212,255,0.5)",
              }}
            />
          </div>
          <p className="text-center mt-6 font-body text-xs" style={{ color: "#4A5568" }}>
            5,000+ Premier League players
          </p>
        </div>
      )}
    </div>
  );
}
