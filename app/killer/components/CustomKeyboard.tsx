"use client";
import { useEffect, useRef, useState } from "react";
import { useKillerStore } from "@/lib/killerStore";
import { Player } from "@/lib/players";

// iOS-style layout: backspace on the RIGHT of row 3, shift/123 on the LEFT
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
  onSubmit: (name: string) => void;
  visible: boolean;
  onClose: () => void;
  suggestions: Player[];
  usedIds: Set<string>;
  onPickSuggestion: (name: string) => void;
}

export default function CustomKeyboard({ onSubmit, visible, onClose, suggestions, usedIds, onPickSuggestion }: Props) {
  const { inputValue, setInput, difficulty } = useKillerStore();
  const showDetails = difficulty === "rookie"; // only Rookie reveals nation + position
  const [shifted, setShifted] = useState(true);
  const [numMode, setNumMode] = useState(false);
  const [pressed, setPressed] = useState<string | null>(null);
  const pressRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Suggestion scroll: track touch to distinguish tap vs scroll
  const sugTouchStartX = useRef(0);
  const sugTouchStartY = useRef(0);
  const sugScrolling = useRef(false);
  const overlayTouchStart = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (inputValue === "" || inputValue.endsWith(" ")) setShifted(true);
    else setShifted(false);
  }, [inputValue]);

  function press(key: string) {
    if (key === "⌫") { setInput(inputValue.slice(0, -1)); return; }
    if (key === "MODE") { setNumMode(m => !m); return; }
    const char = (!numMode && shifted) ? key.toUpperCase() : key;
    setInput(inputValue + char);
  }

  const firstPickable = suggestions.findIndex((p) => !usedIds.has(p.id));

  function handleSubmit() {
    const pick = suggestions.find((p) => !usedIds.has(p.id));
    if (pick) onPickSuggestion(pick.name);
    else if (inputValue.trim()) { const v = inputValue; setInput(""); onSubmit(v); }
  }

  function startBackspaceHold() {
    holdRef.current = setInterval(() => {
      const cur = useKillerStore.getState().inputValue;
      useKillerStore.getState().setInput(cur.slice(0, -1));
    }, 75);
  }
  function stopHold() {
    if (holdRef.current) { clearInterval(holdRef.current); holdRef.current = null; }
    if (pressRef.current) { clearTimeout(pressRef.current); pressRef.current = null; }
    setPressed(null);
  }

  const ROWS = numMode ? ROWS_NUM : ROWS_ALPHA;
  const hasInput = inputValue.trim().length > 0 || firstPickable >= 0;

  return (
    <>
      {/* Tap-off overlay — allows scroll through, only closes on intentional tap */}
      {visible && (
        <div
          onTouchStart={e => {
            overlayTouchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }}
          onTouchEnd={e => {
            const dx = Math.abs(e.changedTouches[0].clientX - overlayTouchStart.current.x);
            const dy = Math.abs(e.changedTouches[0].clientY - overlayTouchStart.current.y);
            if (dx < 8 && dy < 8) onClose();
          }}
          style={{ position:"fixed", inset:0, zIndex:99, background:"transparent" }}
        />
      )}

      <div style={{
        position:"fixed", bottom:0, left:0, right:0,
        transform: visible ? "translateY(0)" : "translateY(110%)",
        transition: "transform 0.28s cubic-bezier(0.4,0,0.2,1)",
        zIndex: 100,
        background: "var(--bg2)",
        borderTop: "1px solid var(--border2)",
        borderRadius: "20px 20px 0 0",
        paddingBottom: "env(safe-area-inset-bottom, 8px)",
        boxShadow: "0 -8px 40px rgba(0,0,0,0.55)",
        userSelect: "none", WebkitUserSelect: "none",
      } as React.CSSProperties}>

        {/* Handle */}
        <div style={{ display:"flex", justifyContent:"center", padding:"8px 0 4px" }}>
          <div style={{ width:32, height:3, borderRadius:2, background:"var(--border2)" }} />
        </div>

        {/* Suggestion strip */}
        <div
          onTouchStart={e => {
            sugTouchStartX.current = e.touches[0].clientX;
            sugTouchStartY.current = e.touches[0].clientY;
            sugScrolling.current = false;
          }}
          onTouchMove={e => {
            const dx = Math.abs(e.touches[0].clientX - sugTouchStartX.current);
            const dy = Math.abs(e.touches[0].clientY - sugTouchStartY.current);
            if (dx > 6 || dy > 6) sugScrolling.current = true;
          }}
          onTouchEnd={e => {
            if (sugScrolling.current) return;
            const el = e.target as HTMLElement;
            const btn = el.closest("[data-suggest]") as HTMLElement | null;
            if (btn) {
              const name = btn.getAttribute("data-suggest") || "";
              if (name) { e.preventDefault(); onPickSuggestion(name); }
            }
          }}
          style={{
            display:"flex", overflowX:"auto", overflowY:"hidden",
            scrollbarWidth:"none",
            WebkitOverflowScrolling:"touch",
            borderBottom:"1px solid var(--border)",
            minHeight:48, maxHeight:48,
            touchAction:"pan-x",
          } as React.CSSProperties}
        >
          {suggestions.length === 0 && (
            <div style={{ flex:1, display:"flex", alignItems:"center", padding:"0 16px",
              fontSize:13, color:"var(--text3)", whiteSpace:"nowrap" }}>
              {inputValue.length > 0 ? "No matches" : "Start typing a player name…"}
            </div>
          )}
          {suggestions.map((p, i) => {
            const isUsed = usedIds.has(p.id);
            const highlight = i === firstPickable;
            return (
            <div
              key={p.id}
              {...(isUsed ? {} : { "data-suggest": p.name, onClick: () => onPickSuggestion(p.name) })}
              style={{
                flexShrink:0, padding:"0 18px", height:48,
                borderRight:"1px solid var(--border)",
                background: highlight ? "var(--surface2)" : "transparent",
                display:"flex", flexDirection:"column", alignItems:"flex-start", justifyContent:"center",
                gap:1, cursor: isUsed ? "default" : "pointer", opacity: isUsed ? 0.45 : 1,
              }}
            >
              <span style={{ fontSize:14, fontWeight:700, color: isUsed ? "var(--text3)" : (highlight ? "var(--brand)" : "var(--text)"), whiteSpace:"nowrap", textDecoration: isUsed ? "line-through" : "none" }}>
                {p.name}
              </span>
              {isUsed ? (
                <span style={{ fontSize:10, fontWeight:700, color:"var(--text3)", letterSpacing:"0.08em", whiteSpace:"nowrap" }}>USED</span>
              ) : showDetails && (
                <span style={{ fontSize:10, fontWeight:600, color:"var(--text3)", letterSpacing:"0.04em", whiteSpace:"nowrap" }}>
                  {p.position} · {p.nationality}
                </span>
              )}
            </div>
            );
          })}
        </div>

        {/* Keys */}
        <div style={{ padding:"5px 5px 3px", display:"flex", flexDirection:"column", gap:5 }}>
          {ROWS.map((row, ri) => (
            <div key={ri} style={{ display:"flex", gap:4, justifyContent:"center" }}>
              {row.map(key => {
                const isBack = key === "⌫";
                const isMode = key === "MODE";
                const isSpecial = isBack || isMode;
                const isActive = pressed === key;
                const label = isMode ? (numMode ? "ABC" : "123") : isBack ? "⌫" : (!numMode && shifted) ? key.toUpperCase() : key;

                return (
                  <button
                    key={key}
                    onPointerDown={e => {
                      e.preventDefault();
                      setPressed(key);
                      if (isBack) {
                        press(key);
                        pressRef.current = setTimeout(() => startBackspaceHold(), 380);
                      } else {
                        press(key);
                      }
                    }}
                    onPointerUp={stopHold}
                    onPointerLeave={stopHold}
                    onPointerCancel={stopHold}
                    style={{
                      height:44,
                      flex: isSpecial ? "0 0 46px" : 1,
                      maxWidth: isSpecial ? 46 : 40,
                      borderRadius:9, border:"none",
                      background: isActive ? "var(--text)" : isSpecial ? "var(--surface3)" : "var(--surface2)",
                      color: isActive ? "var(--bg)" : isBack ? "var(--text2)" : "var(--text)",
                      fontSize: isMode ? 13 : 17, fontWeight: 700,
                      fontFamily:"Inter,-apple-system,sans-serif",
                      cursor:"pointer",
                      boxShadow: isActive ? "none" : "0 1px 0 rgba(0,0,0,0.5)",
                      transform: isActive ? "scale(0.92) translateY(1px)" : "none",
                      transition:"background 0.05s,transform 0.05s,box-shadow 0.05s",
                      display:"flex", alignItems:"center", justifyContent:"center",
                      WebkitTapHighlightColor:"transparent",
                      touchAction:"none",
                    } as React.CSSProperties}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          ))}

          {/* Bottom row: clear | space bar | go */}
          <div style={{ display:"flex", gap:4 }}>
            <button
              onPointerDown={e => { e.preventDefault(); setInput(""); setPressed("clear"); }}
              onPointerUp={stopHold} onPointerLeave={stopHold}
              style={{
                height:44, flex:"0 0 60px", borderRadius:9, border:"none",
                background: pressed==="clear" ? "var(--text)" : "var(--surface3)",
                color: pressed==="clear" ? "var(--bg)" : "var(--text2)",
                fontSize:13, fontWeight:700, letterSpacing:"0.04em",
                cursor:"pointer",
                boxShadow: pressed==="clear" ? "none" : "0 1px 0 rgba(0,0,0,0.5)",
                transform: pressed==="clear" ? "scale(0.92) translateY(1px)" : "none",
                transition:"background 0.05s,transform 0.05s",
                fontFamily:"Inter,-apple-system,sans-serif",
                WebkitTapHighlightColor:"transparent", touchAction:"none",
              } as React.CSSProperties}
            >
              clear
            </button>

            <button
              onPointerDown={e => { e.preventDefault(); setInput(inputValue + " "); setPressed("space"); }}
              onPointerUp={stopHold} onPointerLeave={stopHold}
              style={{
                height:44, flex:1, borderRadius:9, border:"none",
                background: pressed==="space" ? "var(--text)" : "var(--surface2)",
                color: pressed==="space" ? "var(--bg)" : "var(--text3)",
                fontSize:13, fontWeight:600, letterSpacing:"0.05em",
                cursor:"pointer",
                boxShadow: pressed==="space" ? "none" : "0 1px 0 rgba(0,0,0,0.5)",
                transform: pressed==="space" ? "scale(0.92) translateY(1px)" : "none",
                transition:"background 0.05s,transform 0.05s",
                fontFamily:"Inter,-apple-system,sans-serif",
                WebkitTapHighlightColor:"transparent", touchAction:"none",
              } as React.CSSProperties}
            >
              space
            </button>

            <button
              onPointerDown={e => { e.preventDefault(); setPressed("go"); handleSubmit(); }}
              onPointerUp={stopHold} onPointerLeave={stopHold}
              style={{
                height:44, flex:"0 0 72px", borderRadius:9, border:"none",
                background: hasInput
                  ? pressed==="go" ? "var(--brand-dim)" : "linear-gradient(135deg,var(--brand),var(--brand-2))"
                  : "var(--surface3)",
                color: hasInput ? "var(--brand-ink)" : "var(--text3)",
                fontSize:13, fontWeight:800, letterSpacing:"0.03em",
                cursor:"pointer",
                boxShadow: hasInput
                  ? pressed==="go" ? "none" : "0 1px 0 rgba(0,0,0,0.4),0 3px 12px rgba(0,212,255,0.25)"
                  : "0 1px 0 rgba(0,0,0,0.5)",
                transform: pressed==="go" ? "scale(0.92) translateY(1px)" : "none",
                transition:"background 0.05s,transform 0.05s",
                fontFamily:"Inter,-apple-system,sans-serif",
                WebkitTapHighlightColor:"transparent", touchAction:"none",
              } as React.CSSProperties}
            >
              {suggestions.length > 0 ? "pick →" : "go →"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
