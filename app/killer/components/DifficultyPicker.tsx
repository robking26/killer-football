"use client";
import { Difficulty, DIFFICULTIES } from "@/lib/difficulty";

export default function DifficultyPicker({ value, onChange }: { value: Difficulty; onChange: (d: Difficulty) => void }) {
  return (
    <div>
      <div className="flex gap-2">
        {DIFFICULTIES.map((d) => {
          const on = value === d.key;
          return (
            <button key={d.key} onClick={() => onChange(d.key)}
              className="flex-1 py-3 rounded-xl font-body btn-press flex flex-col items-center gap-0.5"
              style={{ background: on ? "rgba(var(--accent-rgb),0.14)" : "var(--card-2)", border: on ? "1px solid rgba(var(--accent-rgb),0.5)" : "1px solid var(--line)" }}>
              <span className="font-display font-black text-sm uppercase" style={{ color: on ? "var(--accent)" : "#fff" }}>{d.label}</span>
              <span className="font-body text-[10px]" style={{ color: on ? "var(--accent)" : "var(--text2)", opacity: on ? 0.85 : 1 }}>{d.hint}</span>
            </button>
          );
        })}
      </div>
      <p className="font-body text-[11px] mt-2" style={{ color: "var(--text3)" }}>
        Rookie reveals each player&apos;s nation and position as you type. Decent and Brutal don&apos;t.
      </p>
    </div>
  );
}
