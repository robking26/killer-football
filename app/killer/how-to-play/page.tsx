import Link from "next/link";

function sections(isWC: boolean) {
  const comp = isWC ? "World Cup" : "Premier League";
  const example = isWC
    ? 'Name a player who scored at the 2014 World Cup'
    : 'Name an English forward with over 100 PL goals';
  return [
    {
      tag: "The game",
      title: "Last man standing",
      body: `Take turns answering ${comp} trivia. A wrong answer or a timeout costs a life — outlast everyone else to win. Play on one phone, against bots, or with friends on their own phones via a 4-letter room code.`,
    },
    {
      tag: "Lives",
      title: "Three lives each",
      body: "Everyone starts with 3 ❤️. A wrong answer — or running out of time — costs a life. Lose all three and you're eliminated (you keep watching until there's a winner).",
    },
    {
      tag: "Your turn",
      title: "30 seconds on the clock",
      body: `Play goes in the drawn order. On your turn a question appears (e.g. "${example}"). Type a player who fits using the on-screen keyboard and lock it in before the timer runs out. Each player can only be named once per game.`,
    },
    {
      tag: "Difficulty",
      title: "It gets brutal",
      body: "Early rounds are gentle — around 50 possible answers. As the rounds climb the net tightens: 30, then 15, then as few as 5 obscure answers. The longer the game runs, the nastier the questions.",
    },
    {
      tag: "The Killer Question",
      title: "Risk it all",
      body: "From a random round onward, on your turn you can gamble on the Killer Question — a mystery that could be easy or brutal. Answer right and you win an extra life. Answer wrong and you're eliminated on the spot, no matter how many lives you held. It can only be won once in the whole game.",
    },
    {
      tag: "Winning",
      title: "Be the last standing",
      body: "When only one player still has a life left, they're crowned champion 🏆.",
    },
  ];
}

export default async function HowToPlay({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  const isWC = from === "wc-test";
  const home = from === "wc-test" ? "/killer/wc-test" : from === "test" ? "/killer/test" : "/killer";
  const comp = isWC ? "World Cup Killer" : "Prem Killer";

  return (
    <div className={isWC ? "theme-wc" : ""} style={{ position: "fixed", inset: 0, overflowY: "auto", overflowX: "hidden", WebkitOverflowScrolling: "touch", background: "var(--app-bg)", color: "var(--text)" }}>
      {/* glow (kept within bounds so it never causes horizontal scroll) */}
      <div style={{ position: "absolute", top: -90, right: 0, width: 360, height: 360, borderRadius: "50%",
        background: "radial-gradient(circle, rgba(var(--accent-rgb),0.16), transparent 65%)", pointerEvents: "none", zIndex: 0 }} />

      <div style={{ maxWidth: 480, margin: "0 auto", padding: "24px 20px", paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 120px)", position: "relative", zIndex: 1 }}>
        {/* header */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 26 }}>
          <Link href={home} style={{ width: 42, height: 42, borderRadius: 13, flexShrink: 0,
            background: "var(--card)", border: "1px solid var(--line)", color: "#fff", fontSize: 18, textDecoration: "none",
            display: "flex", alignItems: "center", justifyContent: "center" }}>←</Link>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: "var(--accent)", letterSpacing: "0.14em", textTransform: "uppercase" }}>{comp}</div>
            <div className="font-display" style={{ fontSize: 26, fontWeight: 900, letterSpacing: "-0.02em", textTransform: "uppercase" }}>How to Play</div>
          </div>
        </div>

        {/* lives strip */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16,
          background: "var(--card)", border: "1px solid var(--line)", borderRadius: 16, padding: "14px 18px" }}>
          <span style={{ fontSize: 22 }}>❤️</span><span style={{ fontSize: 22 }}>❤️</span><span style={{ fontSize: 22 }}>❤️</span>
          <span style={{ fontSize: 22, opacity: 0.3, marginLeft: 4 }}>💀</span>
          <span style={{ marginLeft: "auto", fontSize: 13, color: "var(--text2)" }}>3 lives · last one standing</span>
        </div>

        {/* sections */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {sections(isWC).map((s) => (
            <div key={s.tag} style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 20, padding: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 8 }}>{s.tag}</div>
              <div className="font-display" style={{ fontSize: 22, fontWeight: 900, textTransform: "uppercase", letterSpacing: "-0.01em", marginBottom: 8 }}>{s.title}</div>
              <div style={{ fontSize: 14.5, color: "var(--text2)", lineHeight: 1.6 }}>{s.body}</div>
            </div>
          ))}
        </div>

        {/* CTA — back to the homepage you came from */}
        <Link href={home} style={{ display: "flex", alignItems: "center", justifyContent: "center",
          height: 58, borderRadius: 18, marginTop: 22, textDecoration: "none",
          background: "linear-gradient(135deg, var(--accent), var(--accent-2))", color: "#08121f", fontSize: 18, fontWeight: 800 }}>
          Let&apos;s play →
        </Link>

        {/* Ko-fi */}
        <div style={{ display: "flex", justifyContent: "center", marginTop: 22 }}>
          <a href="https://ko-fi.com/borkylabs" target="_blank" rel="noopener noreferrer"
            style={{ display: "flex", alignItems: "center", gap: 6, height: 36, padding: "0 18px", borderRadius: 999,
              background: "var(--card)", border: "1px solid var(--line)", color: "var(--text2)", fontSize: 12, fontWeight: 600, textDecoration: "none" }}>
            ☕ Support Borky Labs
          </a>
        </div>
      </div>
    </div>
  );
}
