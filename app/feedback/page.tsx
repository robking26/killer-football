"use client";
import { useEffect, useState } from "react";

const TYPES = [
  { key: "bug", emoji: "🐞", label: "Found a bug" },
  { key: "feedback", emoji: "💬", label: "Feedback" },
  { key: "other", emoji: "✨", label: "Other" },
] as const;

export default function FeedbackPage() {
  const [type, setType] = useState<(typeof TYPES)[number]["key"]>("feedback");
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [home, setHome] = useState("/");
  const [isWC, setIsWC] = useState(false);

  useEffect(() => {
    const from = new URLSearchParams(window.location.search).get("from");
    if (from === "worldcup") { setHome("/worldcup"); setIsWC(true); }
    else if (from === "prem") setHome("/prem");
  }, []);

  const submit = async () => {
    if (!name.trim() || !message.trim() || sending) return;
    setSending(true); setError("");
    try {
      const r = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, message: message.trim(), name: name.trim(), email: email.trim(), emailConsent: consent && !!email.trim(), variant: isWC ? "worldcup" : "prem" }),
      });
      if (!r.ok) throw new Error();
      setSent(true);
    } catch {
      setError("Couldn't send — please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={isWC ? "theme-wc" : ""} style={{ position: "fixed", inset: 0, overflowY: "auto", overflowX: "hidden", background: "var(--app-bg)", color: "var(--text)" }}>
      <div style={{ position: "absolute", top: -90, right: 0, width: 360, height: 360, borderRadius: "50%",
        background: "radial-gradient(circle, rgba(var(--accent-rgb),0.16), transparent 65%)", pointerEvents: "none", zIndex: 0 }} />

      <div style={{ maxWidth: 480, margin: "0 auto", padding: "24px 20px 80px", position: "relative", zIndex: 1 }}>
        <a href={home} className="font-body text-sm" style={{ color: "var(--text2)", textDecoration: "none" }}>← Back</a>

        {sent ? (
          <div className="flex flex-col items-center text-center" style={{ paddingTop: 80 }}>
            <div style={{ fontSize: 56 }}>🙏</div>
            <h1 className="font-display font-black uppercase mt-3" style={{ fontSize: 28 }}>Thank you!</h1>
            <p className="font-body text-sm mt-2" style={{ color: "var(--text2)" }}>Your message has been sent. We read every one.</p>
            <a href={home} className="btn-press mt-8 px-6 py-3.5 rounded-2xl font-display font-black uppercase text-sm"
              style={{ background: "linear-gradient(135deg, var(--accent), var(--accent-2))", color: "#08121f", textDecoration: "none" }}>
              Back to the game
            </a>
          </div>
        ) : (
          <>
            <h1 className="font-display font-black uppercase leading-none mt-5" style={{ fontSize: 30 }}>Leave a comment</h1>
            <p className="font-body text-sm mt-1" style={{ color: "var(--text2)" }}>Found a bug or got an idea? Tell us.</p>

            <p className="font-body text-xs uppercase tracking-widest mt-6 mb-2" style={{ color: "var(--text2)" }}>What's this about?</p>
            <div className="flex gap-2">
              {TYPES.map((t) => {
                const on = type === t.key;
                return (
                  <button key={t.key} onClick={() => setType(t.key)}
                    className="flex-1 py-3 rounded-xl font-body btn-press flex flex-col items-center gap-1"
                    style={{ background: on ? "rgba(var(--accent-rgb),0.14)" : "var(--card-2)", border: on ? "1px solid rgba(var(--accent-rgb),0.5)" : "1px solid var(--line)" }}>
                    <span style={{ fontSize: 22 }}>{t.emoji}</span>
                    <span className="font-body text-xs font-semibold" style={{ color: on ? "var(--accent)" : "#fff" }}>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <p className="font-body text-xs uppercase tracking-widest mt-5 mb-2" style={{ color: "var(--text2)" }}>Your name</p>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Your name"
              onFocus={(e) => { e.target.placeholder = ""; }} onBlur={(e) => { e.target.placeholder = "Your name"; }}
              className="w-full rounded-xl px-4 py-3.5 font-body text-white text-sm" style={{ background: "var(--card-2)", border: "1px solid var(--line)" }} />

            <p className="font-body text-xs uppercase tracking-widest mt-4 mb-2" style={{ color: "var(--text2)" }}>Your message</p>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={4000} rows={6}
              placeholder={type === "bug" ? "Bug details" : type === "other" ? "Your comments" : "Your feedback"}
              onFocus={(e) => { e.target.placeholder = ""; }}
              onBlur={(e) => { e.target.placeholder = type === "bug" ? "Bug details" : type === "other" ? "Your comments" : "Your feedback"; }}
              className="w-full rounded-xl px-4 py-3 font-body text-white text-sm"
              style={{ background: "var(--card-2)", border: "1px solid var(--line)", resize: "vertical", minHeight: 120 }} />

            <p className="font-body text-xs uppercase tracking-widest mt-4 mb-2" style={{ color: "var(--text2)" }}>Email <span style={{ textTransform: "none", letterSpacing: 0 }}>(optional for a reply)</span></p>
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" autoCapitalize="off" autoCorrect="off" maxLength={200} placeholder="you@example.com"
              onFocus={(e) => { e.target.placeholder = ""; }} onBlur={(e) => { e.target.placeholder = "you@example.com"; }}
              className="w-full rounded-xl px-4 py-3.5 font-body text-white text-sm" style={{ background: "var(--card-2)", border: "1px solid var(--line)" }} />

            <button type="button" onClick={() => setConsent((c) => !c)}
              className="flex items-center gap-3 mt-3 text-left w-full rounded-xl px-4 py-3.5"
              style={{
                background: consent ? "rgba(var(--accent-rgb),0.14)" : "var(--card-2)",
                border: consent ? "2px solid var(--accent)" : "2px solid var(--line)",
              }}>
              <span className="flex-shrink-0 flex items-center justify-center rounded-md" style={{
                width: 28, height: 28,
                background: consent ? "var(--accent)" : "transparent",
                border: consent ? "2px solid var(--accent)" : "2px solid var(--text2)",
                color: "#08121f", fontSize: 18, fontWeight: 900, lineHeight: 1 }}>
                {consent ? "✓" : ""}
              </span>
              <span className="font-body text-xs" style={{ color: consent ? "var(--text)" : "var(--text2)", lineHeight: 1.45 }}>
                It&apos;s OK to email me occasional updates about Killer (new features, competitions). No spam, opt out any time.
              </span>
            </button>

            {error && <p className="font-body text-sm mt-3" style={{ color: "#FF3B3B" }}>{error}</p>}

            <button onClick={submit} disabled={!name.trim() || !message.trim() || sending}
              className="btn-press w-full py-4 rounded-2xl font-display font-black uppercase text-xl tracking-wide mt-6"
              style={!message.trim() || sending ? { background: "#1E2530", color: "var(--text2)" } : { background: "linear-gradient(135deg, var(--accent), var(--accent-2))", color: "#08121f" }}>
              {sending ? "Sending…" : "Send"}
            </button>
          </>
        )}

        {/* Support link — always available at the bottom */}
        <div className="flex justify-center mt-10">
          <a href="https://ko-fi.com/borkylabs" target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1.5 rounded-full font-body"
            style={{ height: 38, padding: "0 18px", background: "transparent", border: "1px solid rgba(255,255,255,0.12)", color: "var(--text2)", fontSize: 13, fontWeight: 600, textDecoration: "none" }}>
            ☕ Support Borky Labs
          </a>
        </div>
      </div>
    </div>
  );
}
