import Link from "next/link";

function sections(isWC: boolean) {
  const comp = isWC ? "World Cup" : "Premier League";
  const example = isWC
    ? 'Name a player who scored at the 2014 World Cup'
    : 'Name an English forward with over 100 PL goals';
  return [
    {
      tag: "The game",
      title: "Last one standing",
      body: `Take turns answering ${comp} trivia. Be the last player still in to win. Play against bots, share one device with friends, or have everyone join on their own phone.`,
    },
    {
      tag: "Lives",
      title: "Three lives each",
      body: "You start with three lives ❤️. A wrong answer or running out of time costs you one. Lose all three and you're out, but you can keep watching until someone wins.",
    },
    {
      tag: "Your turn",
      title: "30 seconds on the clock",
      body: `When it's your turn a question pops up, like "${example}". Type a player who fits and lock it in before time runs out. Each player can only be named once.`,
    },
    {
      tag: "Difficulty",
      title: "It gets brutal",
      body: "Early questions are easy with loads of possible answers. Round by round they tighten up, down to just a handful of obscure names. The longer you last, the harder it gets.",
    },
    {
      tag: "The Killer Question",
      title: "Risk it all",
      body: "At a random point you can gamble on the Killer Question. It might be easy, it might be brutal. Get it right and you win an extra life. Get it wrong and you're out on the spot, however many lives you had. Only one player can ever win it.",
    },
    {
      tag: "Winning",
      title: "Take the crown",
      body: "The last player with a life left wins 🏆.",
    },
  ];
}

export default async function HowToPlay({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  const isWC = from === "worldcup";
  const home = from === "worldcup" ? "/worldcup" : from === "prem" ? "/prem" : "/killer";
  const comp = isWC ? "World Cup Killer" : "Prem Killer";

  return (
    <div className={isWC ? "theme-wc" : ""} style={{ position: "fixed", inset: 0, overflowY: "auto", overflowX: "hidden", WebkitOverflowScrolling: "touch", background: "var(--app-bg)", color: "var(--text)" }}>
      <div style={{ position: "absolute", top: -90, right: 0, width: 360, height: 360, borderRadius: "50%",
        background: "radial-gradient(circle, rgba(var(--accent-rgb),0.16), transparent 65%)", pointerEvents: "none", zIndex: 0 }} />

      <div style={{ maxWidth: 480, margin: "0 auto", padding: "24px 20px", paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 120px)", position: "relative", zIndex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 26 }}>
          <Link href={home} style={{ width: 42, height: 42, borderRadius: 13, flexShrink: 0,
            background: "var(--card)", border: "1px solid var(--line)", color: "#fff", fontSize: 18, textDecoration: "none",
            display: "flex", alignItems: "center", justifyContent: "center" }}>←</Link>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: "var(--accent)", letterSpacing: "0.14em", textTransform: "uppercase" }}>{comp}</div>
            <div className="font-display" style={{ fontSize: 26, fontWeight: 900, letterSpacing: "-0.02em", textTransform: "uppercase" }}>How to Play</div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16,
          background: "var(--card)", border: "1px solid var(--line)", borderRadius: 16, padding: "14px 18px" }}>
          <span style={{ fontSize: 22 }}>❤️</span><span style={{ fontSize: 22 }}>❤️</span><span style={{ fontSize: 22 }}>❤️</span>
          <span style={{ fontSize: 22, opacity: 0.3, marginLeft: 4 }}>💀</span>
          <span style={{ marginLeft: "auto", fontSize: 13, color: "var(--text2)" }}>Three lives, last one standing</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {sections(isWC).map((s) => (
            <div key={s.tag} style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 20, padding: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 8 }}>{s.tag}</div>
              <div className="font-display" style={{ fontSize: 22, fontWeight: 900, textTransform: "uppercase", letterSpacing: "-0.01em", marginBottom: 8 }}>{s.title}</div>
              <div style={{ fontSize: 14.5, color: "var(--text2)", lineHeight: 1.6 }}>{s.body}</div>
            </div>
          ))}
        </div>

        <Link href={home} style={{ display: "flex", alignItems: "center", justifyContent: "center",
          height: 58, borderRadius: 18, marginTop: 22, textDecoration: "none",
          background: "linear-gradient(135deg, var(--accent), var(--accent-2))", color: "#08121f", fontSize: 18, fontWeight: 800 }}>
          Let&apos;s play →
        </Link>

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
