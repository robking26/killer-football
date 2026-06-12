"use client";
// NameKeyboard — the on-screen keyboard for entering player names on touch
// devices. Same iOS-style layout as the game keyboard but no suggestion engine:
// it just edits a plain string. Shown only on mobile (the caller gates on
// useTouchKeyboard); desktop uses the native input instead.
import { useEffect, useRef, useState } from "react";

const ROWS_ALPHA = [
  ["q","w","e","r","t","y","u","i","o","p"],
  ["a","s","d","f","g","h","j","k","l"],
  ["MODE","z","x","c","v","b","n","m","⌫"],
];
const ROWS_NUM = [
  ["1","2","3","4","5","6","7","8","9","0"],
  ["-","'",".",",","!","?","@","&","#"],
  ["MODE","(",")","/","\\","_",":","⌫"],
];

interface Props {
  value: string;
  onChange: (v: string) => void;
  onDone: () => void;
  maxLength?: number;
}

export default function NameKeyboard({ value, onChange, onDone, maxLength = 20 }: Props) {
  const [numMode, setNumMode] = useState(false);
  const [pressed, setPressed] = useState<string | null>(null);
  const holdRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pressRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const valRef = useRef(value);
  valRef.current = value;

  // Tap anywhere outside the keyboard (and not on another name field) closes it.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("[data-namekb]") || t.closest("[data-namefield]"))) return;
      onDone();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [onDone]);

  // Auto-capitalise the first letter of each word (no manual shift key).
  const shifted = !numMode && (value === "" || value.endsWith(" "));
  const set = (v: string) => onChange(v.slice(0, maxLength));

  function press(key: string) {
    if (key === "⌫") { set(valRef.current.slice(0, -1)); return; }
    if (key === "MODE") { setNumMode((m) => !m); return; }
    const char = shifted ? key.toUpperCase() : key;
    set(valRef.current + char);
  }

  function startBackspaceHold() {
    holdRef.current = setInterval(() => set(valRef.current.slice(0, -1)), 75);
  }
  function stopHold() {
    if (holdRef.current) { clearInterval(holdRef.current); holdRef.current = null; }
    if (pressRef.current) { clearTimeout(pressRef.current); pressRef.current = null; }
    setPressed(null);
  }

  const ROWS = numMode ? ROWS_NUM : ROWS_ALPHA;
  const done = value.trim().length > 0;

  return (
    <div data-namekb style={{
      position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 100,
      background: "var(--bg2)", borderTop: "1px solid var(--border2)", borderRadius: "20px 20px 0 0",
      paddingBottom: "env(safe-area-inset-bottom, 8px)", boxShadow: "0 -8px 40px rgba(0,0,0,0.55)",
      userSelect: "none", WebkitUserSelect: "none",
    } as React.CSSProperties}>
      <div style={{ display: "flex", justifyContent: "center", padding: "8px 0 4px" }}>
        <div style={{ width: 32, height: 3, borderRadius: 2, background: "var(--border2)" }} />
      </div>

      <div style={{ padding: "5px 5px 3px", display: "flex", flexDirection: "column", gap: 5 }}>
        {ROWS.map((row, ri) => (
          <div key={ri} style={{ display: "flex", gap: 4, justifyContent: "center" }}>
            {row.map((key) => {
              const isBack = key === "⌫";
              const isMode = key === "MODE";
              const isSpecial = isBack || isMode;
              const isActive = pressed === key;
              const label = isMode ? (numMode ? "ABC" : "123") : isBack ? "⌫" : shifted ? key.toUpperCase() : key;
              return (
                <button key={key}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setPressed(key);
                    press(key);
                    if (isBack) pressRef.current = setTimeout(() => startBackspaceHold(), 380);
                  }}
                  onPointerUp={stopHold} onPointerLeave={stopHold} onPointerCancel={stopHold}
                  style={{
                    height: 44, flex: isSpecial ? "0 0 46px" : 1, maxWidth: isSpecial ? 46 : 40,
                    borderRadius: 9, border: "none",
                    background: isActive ? "var(--text)" : isSpecial ? "var(--surface3)" : "var(--surface2)",
                    color: isActive ? "var(--bg)" : isBack ? "var(--text2)" : "var(--text)",
                    fontSize: isMode ? 13 : 17, fontWeight: 700, fontFamily: "Inter,-apple-system,sans-serif",
                    cursor: "pointer", boxShadow: isActive ? "none" : "0 1px 0 rgba(0,0,0,0.5)",
                    transform: isActive ? "scale(0.92) translateY(1px)" : "none",
                    transition: "background 0.05s,transform 0.05s,box-shadow 0.05s",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    WebkitTapHighlightColor: "transparent", touchAction: "none",
                  } as React.CSSProperties}>
                  {label}
                </button>
              );
            })}
          </div>
        ))}

        <div style={{ display: "flex", gap: 4 }}>
          <button
            onPointerDown={(e) => { e.preventDefault(); set(""); setPressed("clear"); }}
            onPointerUp={stopHold} onPointerLeave={stopHold}
            style={{
              height: 44, flex: "0 0 60px", borderRadius: 9, border: "none",
              background: pressed === "clear" ? "var(--text)" : "var(--surface3)",
              color: pressed === "clear" ? "var(--bg)" : "var(--text2)",
              fontSize: 13, fontWeight: 700, letterSpacing: "0.04em", cursor: "pointer",
              boxShadow: pressed === "clear" ? "none" : "0 1px 0 rgba(0,0,0,0.5)",
              transform: pressed === "clear" ? "scale(0.92) translateY(1px)" : "none",
              transition: "background 0.05s,transform 0.05s", fontFamily: "Inter,-apple-system,sans-serif",
              WebkitTapHighlightColor: "transparent", touchAction: "none",
            } as React.CSSProperties}>
            clear
          </button>

          <button
            onPointerDown={(e) => { e.preventDefault(); set(valRef.current + " "); setPressed("space"); }}
            onPointerUp={stopHold} onPointerLeave={stopHold}
            style={{
              height: 44, flex: 1, borderRadius: 9, border: "none",
              background: pressed === "space" ? "var(--text)" : "var(--surface2)",
              color: pressed === "space" ? "var(--bg)" : "var(--text3)",
              fontSize: 13, fontWeight: 600, letterSpacing: "0.05em", cursor: "pointer",
              boxShadow: pressed === "space" ? "none" : "0 1px 0 rgba(0,0,0,0.5)",
              transform: pressed === "space" ? "scale(0.92) translateY(1px)" : "none",
              transition: "background 0.05s,transform 0.05s", fontFamily: "Inter,-apple-system,sans-serif",
              WebkitTapHighlightColor: "transparent", touchAction: "none",
            } as React.CSSProperties}>
            space
          </button>

          <button
            onPointerDown={(e) => { e.preventDefault(); setPressed("done"); onDone(); }}
            onPointerUp={stopHold} onPointerLeave={stopHold}
            style={{
              height: 44, flex: "0 0 72px", borderRadius: 9, border: "none",
              background: done ? (pressed === "done" ? "var(--brand-dim)" : "linear-gradient(135deg,var(--brand),var(--brand-2))") : "var(--surface3)",
              color: done ? "var(--brand-ink)" : "var(--text3)",
              fontSize: 13, fontWeight: 800, letterSpacing: "0.03em", cursor: "pointer",
              boxShadow: done ? (pressed === "done" ? "none" : "0 1px 0 rgba(0,0,0,0.4),0 3px 12px rgba(0,212,255,0.25)") : "0 1px 0 rgba(0,0,0,0.5)",
              transform: pressed === "done" ? "scale(0.92) translateY(1px)" : "none",
              transition: "background 0.05s,transform 0.05s", fontFamily: "Inter,-apple-system,sans-serif",
              WebkitTapHighlightColor: "transparent", touchAction: "none",
            } as React.CSSProperties}>
            done
          </button>
        </div>
      </div>
    </div>
  );
}
