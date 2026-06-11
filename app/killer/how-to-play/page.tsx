import Link from "next/link";

const SECTIONS = [
  {
    tag: "The game",
    title: "Last man standing",
    body: "Up to 8 players join one room on their own phones with a 4-letter code. Take turns answering Premier League trivia. Outlast everyone else to win.",
  },
  {
    tag: "Lives",
    title: "Three lives each",
    body: "Everyone starts with 3 ❤️. A wrong answer — or running out of time — costs a life. Lose all three and you're eliminated (you keep watching until there's a winner).",
  },
  {
    tag: "Your turn",
    title: "30 seconds on the clock",
    body: "Play goes in the drawn order. On your turn a question appears (e.g. \"Name an English forward with over 100 PL goals\"). Type a player who fits using the on-screen keyboard and lock it in before the timer runs out. Each player can only be named once per game.",
  },
  {
    tag: "Difficulty",
    title: "It gets brutal",
    body: "Early rounds are gentle — around 50 possible answers. As the rounds climb the net tightens: 30, then 15, then as few as 5 obscure answers. The longer the game runs, the nastier the questions.",
  },
  {
    tag: "The 8-ball",
    title: "Risk it for a life",
    body: "Once a game, on your turn, the gold 8-ball offers a brutally hard question (only a handful of answers). Get it right and you gain a life. Get it wrong and a harder one waits for the next player.",
  },
  {
    tag: "Winning",
    title: "Be the last standing",
    body: "When only one player still has a life left, they're crowned champion 🏆.",
  },
];

export default function HowToPlay() {
  return (
    <div style={{ position: "fixed", inset: 0, overflowY: "auto", overflowX: "hidden", WebkitOverflowScrolling: "touch", background: "var(--bg)", color: "var(--text)" }}>
      {/* glow (kept within bounds so it never causes horizontal scroll) */}
      <div style={{ position: "absolute", top: -90, right: 0, width: 360, height: 360, borderRadius: "50%",
        background: "radial-gradient(circle, rgba(0,212,255,0.14), transparent 65%)", pointerEvents: "none", zIndex: 0 }} />

      <div style={{ maxWidth: 480, margin: "0 auto", padding: "24px 20px", paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 120px)", position: "relative", zIndex: 1 }}>
        {/* header */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 26 }}>
          <Link href="/killer" style={{ width: 42, height: 42, borderRadius: 13, flexShrink: 0,
            background: "#161B23", border: "1px solid #2A3340", color: "#fff", fontSize: 18, textDecoration: "none",
            display: "flex", alignItems: "center", justifyContent: "center" }}>←</Link>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: "var(--brand)", letterSpacing: "0.14em", textTransform: "uppercase" }}>Prem Killer</div>
            <div className="font-display" style={{ fontSize: 26, fontWeight: 900, letterSpacing: "-0.02em", textTransform: "uppercase" }}>How to Play</div>
          </div>
        </div>

        {/* lives strip */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16,
          background: "#161B23", border: "1px solid #1E2530", borderRadius: 16, padding: "14px 18px" }}>
          <span style={{ fontSize: 22 }}>❤️</span><span style={{ fontSize: 22 }}>❤️</span><span style={{ fontSize: 22 }}>❤️</span>
          <span style={{ fontSize: 22, opacity: 0.3, marginLeft: 4 }}>💀</span>
          <span style={{ marginLeft: "auto", fontSize: 13, color: "#9BA3B8" }}>3 lives · last one standing</span>
        </div>

        {/* sections */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {SECTIONS.map((s) => (
            <div key={s.tag} style={{ background: "var(--surface)", border: "1px solid var(--border2)", borderRadius: 20, padding: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--brand)", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 8 }}>{s.tag}</div>
              <div className="font-display" style={{ fontSize: 22, fontWeight: 900, textTransform: "uppercase", letterSpacing: "-0.01em", marginBottom: 8 }}>{s.title}</div>
              <div style={{ fontSize: 14.5, color: "var(--text2)", lineHeight: 1.6 }}>{s.body}</div>
            </div>
          ))}
        </div>

        {/* CTA */}
        <Link href="/killer" style={{ display: "flex", alignItems: "center", justifyContent: "center",
          height: 58, borderRadius: 18, marginTop: 22, textDecoration: "none",
          background: "linear-gradient(135deg, #00D4FF, #0090CC)", color: "#080A0F", fontSize: 18, fontWeight: 800 }}>
          Play now →
        </Link>

        {/* Ko-fi */}
        <div style={{ display: "flex", justifyContent: "center", marginTop: 22 }}>
          <a href="https://ko-fi.com/borkylabs" target="_blank" rel="noopener noreferrer"
            style={{ display: "flex", alignItems: "center", gap: 6, height: 36, padding: "0 18px", borderRadius: 999,
              background: "#161B23", border: "1px solid #1E2530", color: "#9BA3B8", fontSize: 12, fontWeight: 600, textDecoration: "none" }}>
            ☕ Support Borky Labs
          </a>
        </div>
      </div>
    </div>
  );
}
