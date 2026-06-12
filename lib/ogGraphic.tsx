import { ImageResponse } from "next/og";

export const ogSize = { width: 1200, height: 630 };
export function ogAlt(variant: "pl" | "wc" = "pl") {
  return variant === "wc" ? "World Cup Killer. Last one standing World Cup trivia." : "Prem Killer. Last one standing Premier League trivia.";
}

// App emojis drawn as inline SVG so the card renders identically with no font
// fetch (matches the ❤️❤️❤️💀 / 🏆 used across the UI).
const svg = (s: string) => `data:image/svg+xml;base64,${Buffer.from(s).toString("base64")}`;
const HEART = svg(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#FF3B3B" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`,
);
const SKULL = svg(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><path fill="#C9D2DC" d="M18 3C10.8 3 5 8.4 5 15c0 3.9 2 7 5 8.7V27c0 1.7 1.3 3 3 3h1v-3h2v3h4v-3h2v3h1c1.7 0 3-1.3 3-3v-3.3c3-1.7 5-4.8 5-8.7C31 8.4 25.2 3 18 3z"/><circle cx="12.5" cy="15.5" r="3.2" fill="#10141A"/><circle cx="23.5" cy="15.5" r="3.2" fill="#10141A"/><path fill="#10141A" d="M18 17l-2.2 4.2h4.4z"/></svg>`,
);

export function renderOg(variant: "pl" | "wc" = "pl") {
  const wc = variant === "wc";
  const bg = wc ? "#0A1A3A" : "#0E0A24";
  const g1 = wc ? "rgba(46,230,166,0.22)" : "rgba(4,245,255,0.20)";
  const g2 = wc ? "rgba(45,108,255,0.20)" : "rgba(139,92,246,0.22)";
  const grad = wc ? "linear-gradient(135deg, #2EE6A6 0%, #2D6CFF 100%)" : "linear-gradient(120deg, #04F5FF 0%, #00FF85 60%, #2D9CFF 100%)";
  const accent = wc ? "#2EE6A6" : "#04F5FF";
  const line1 = wc ? "WORLD CUP" : "PREM";
  const line1Size = wc ? 134 : 178;
  const comp = wc ? "WORLD CUP TRIVIA" : "PREMIER LEAGUE TRIVIA";

  return new ImageResponse(
    (
      <div style={{ height: "100%", width: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: bg, color: "#fff", fontFamily: "sans-serif", position: "relative" }}>
        {/* dramatic glows, like the slates */}
        <div style={{ position: "absolute", inset: 0, display: "flex", background: `radial-gradient(760px circle at 50% 2%, ${g1}, transparent 62%)` }} />
        <div style={{ position: "absolute", inset: 0, display: "flex", background: `radial-gradient(680px circle at 50% 108%, ${g2}, transparent 60%)` }} />

        {/* title */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", lineHeight: 0.88 }}>
          <div style={{ display: "flex", fontSize: line1Size, fontWeight: 800, letterSpacing: -6, backgroundImage: grad, backgroundClip: "text", WebkitBackgroundClip: "text", color: "transparent" }}>{line1}</div>
          <div style={{ display: "flex", fontSize: 178, fontWeight: 800, letterSpacing: -6, color: "#fff", marginTop: -8, textShadow: `0 0 46px ${accent}66` }}>KILLER</div>
        </div>

        {/* hearts + skull */}
        <div style={{ display: "flex", alignItems: "center", marginTop: 44 }}>
          <img src={HEART} width={64} height={64} />
          <img src={HEART} width={64} height={64} style={{ marginLeft: 16 }} />
          <img src={HEART} width={64} height={64} style={{ marginLeft: 16 }} />
          <img src={SKULL} width={64} height={64} style={{ marginLeft: 30 }} />
        </div>

        {/* tagline */}
        <div style={{ display: "flex", fontSize: 38, fontWeight: 800, color: "#fff", letterSpacing: 2, marginTop: 36 }}>LAST ONE STANDING WINS</div>
        <div style={{ display: "flex", fontSize: 26, fontWeight: 700, color: accent, letterSpacing: 7, marginTop: 14 }}>{comp}</div>
      </div>
    ),
    { ...ogSize },
  );
}
