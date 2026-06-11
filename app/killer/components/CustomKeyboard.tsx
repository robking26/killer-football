"use client";
// CustomKeyboard — on-screen keyboard with a live suggestion strip, reused from
// the 147.football project. Avoids the native mobile keyboard (which covers the
// question) and feeds suggestions straight from the player database. The parent
// owns the text value; this component only emits key/suggestion/submit events.
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface Suggestion { id: string; name: string }

interface Props {
  value: string;
  onChange: (v: string) => void;
  suggestions: Suggestion[];
  onPick: (name: string) => void;
  onSubmit: () => void;
  urgent?: boolean;
}

const ALPHA: string[][] = [
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
  ["z", "x", "c", "v", "b", "n", "m"],
];
const ALT: string[][] = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["-", "'", ".", "&"],
  ["z", "x", "c", "v", "b", "n", "m"], // keep letters reachable on row 3
];

export default function CustomKeyboard({ value, onChange, suggestions, onPick, onSubmit, urgent }: Props) {
  const [alt, setAlt] = useState(false);
  const rows = alt ? ALT : ALPHA;

  const press = (ch: string) => onChange((value + ch).slice(0, 40));
  const backspace = () => onChange(value.slice(0, -1));

  return (
    <div
      className="flex-shrink-0"
      style={{
        background: "#0B0E13",
        borderTop: urgent ? "2px solid #FF3B3B" : "1px solid #1E2530",
        paddingBottom: "calc(env(safe-area-inset-bottom, 8px) + 6px)",
        transition: "border-color 0.3s ease",
      }}
    >
      {/* Suggestion strip */}
      <div className="px-3 pt-2.5 pb-1.5" style={{ minHeight: 44 }}>
        {suggestions.length === 0 ? (
          <p className="font-body text-sm py-1.5 px-1" style={{ color: "#4A5568" }}>
            {value ? "No matches — keep typing" : "Start typing a player name…"}
          </p>
        ) : (
          <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
            <AnimatePresence initial={false}>
              {suggestions.map((s) => (
                <motion.button
                  key={s.id}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  onPointerDown={(e) => { e.preventDefault(); onPick(s.name); }}
                  className="flex-shrink-0 font-body text-sm px-3.5 py-2 rounded-xl btn-press whitespace-nowrap"
                  style={{ background: "#161B23", border: "1px solid #2A3340", color: "#fff" }}
                >
                  {s.name}
                </motion.button>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Keys */}
      <div className="px-1.5 flex flex-col gap-1.5">
        {rows.map((row, ri) => (
          <div key={ri} className="flex justify-center gap-1.5">
            {/* Row 3 gets the 123/ABC toggle on the left and backspace on the right */}
            {ri === 2 && (
              <Key wide label={alt ? "ABC" : "123"} onTap={() => setAlt((a) => !a)} muted />
            )}
            {row.map((ch) => (
              <Key key={ch} label={ch} display={ch.toUpperCase()} onTap={() => press(ch)} />
            ))}
            {ri === 2 && <Key wide label="⌫" onTap={backspace} muted />}
          </div>
        ))}

        {/* Bottom action row */}
        <div className="flex gap-1.5 px-0.5 pt-0.5">
          <Key flex={1} label="clear" onTap={() => onChange("")} muted />
          <Key flex={3} label="space" onTap={() => press(" ")} />
          <button
            onPointerDown={(e) => { e.preventDefault(); onSubmit(); }}
            className="font-display font-black uppercase text-sm rounded-xl btn-press"
            style={{
              flex: 1.4,
              height: 46,
              background: value.trim() ? "linear-gradient(135deg, #00D4FF, #0090CC)" : "#1E2530",
              color: value.trim() ? "#080A0F" : "#4A5568",
            }}
          >
            go →
          </button>
        </div>
      </div>
    </div>
  );
}

function Key({
  label, display, onTap, wide, flex, muted,
}: { label: string; display?: string; onTap: () => void; wide?: boolean; flex?: number; muted?: boolean }) {
  return (
    <button
      onPointerDown={(e) => { e.preventDefault(); onTap(); }}
      className={`font-body rounded-xl btn-press flex items-center justify-center ${wide ? "px-3" : ""}`}
      style={{
        flex: flex ?? 1,
        minWidth: wide ? 46 : 0,
        height: 46,
        fontSize: label.length > 1 ? 13 : 18,
        background: muted ? "#161B23" : "#2A3340",
        color: "#fff",
        border: "1px solid #1E2530",
      }}
    >
      {display ?? label}
    </button>
  );
}
