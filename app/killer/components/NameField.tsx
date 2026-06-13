"use client";
// NameField — a name input that uses the custom on-screen keyboard on touch
// devices and the native input on desktop (even when the desktop window is
// dragged narrow). A module-level active id ensures only one custom keyboard is
// open at a time, so tapping another field switches straight to it.
import { useEffect, useId, useRef, useState } from "react";
import { useTouchKeyboard } from "@/lib/useTouchKeyboard";
import NameKeyboard from "./NameKeyboard";

let activeFieldId: string | null = null;
const subscribers = new Set<() => void>();
function setActiveField(id: string | null) { activeFieldId = id; subscribers.forEach((s) => s()); }

interface Props {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  maxLength?: number;
  autoFocus?: boolean;
}

export default function NameField({ value, onChange, placeholder, maxLength = 20, autoFocus }: Props) {
  const touch = useTouchKeyboard();
  const id = useId();
  const [, force] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cb = () => force((n) => n + 1);
    subscribers.add(cb);
    return () => { subscribers.delete(cb); if (activeFieldId === id) setActiveField(null); };
  }, [id]);

  if (!touch) {
    return (
      <input value={value} onChange={(e) => onChange(e.target.value.slice(0, maxLength))}
        placeholder={placeholder} maxLength={maxLength} autoFocus={autoFocus}
        onFocus={(e) => { e.target.placeholder = ""; }}
        onBlur={(e) => { e.target.placeholder = placeholder ?? ""; }}
        className="w-full rounded-xl px-4 py-3.5 font-body text-white text-sm"
        style={{ background: "var(--card-2)", border: "1px solid var(--line)" }} />
    );
  }

  const open = activeFieldId === id;
  return (
    <>
      <div ref={boxRef} data-namefield
        onClick={() => { setActiveField(id); setTimeout(() => boxRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 60); }}
        className="w-full rounded-xl px-4 py-3.5 flex items-center"
        style={{ background: "var(--card-2)", minHeight: 48, cursor: "pointer",
          border: open ? "1px solid rgba(var(--accent-rgb),0.6)" : "1px solid var(--line)" }}>
        {value
          ? <span className="font-body text-white text-sm" style={{ wordBreak: "break-word" }}>{value}</span>
          : open
          ? null
          : <span className="font-body text-sm" style={{ color: "var(--text3)" }}>{placeholder}</span>}
        {open && <span className="answer-caret ml-0.5" />}
      </div>
      {open && <NameKeyboard value={value} onChange={onChange} maxLength={maxLength} onDone={() => setActiveField(null)} />}
    </>
  );
}
