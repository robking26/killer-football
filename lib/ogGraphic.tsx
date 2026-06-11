import { ImageResponse } from "next/og";

export const ogSize = { width: 1200, height: 630 };
export const ogAlt = "Prem Killer — Premier League last-man-standing trivia";

// Emojis from the app, drawn as inline SVG so the card renders identically with
// no network/font fetch (matches the homepage's ❤️❤️❤️💀 / 🏆).
const svg = (s: string) => `data:image/svg+xml;base64,${Buffer.from(s).toString("base64")}`;
const HEART = svg(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#FF3B3B" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`,
);
const SKULL = svg(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><path fill="#C9D2DC" d="M18 3C10.8 3 5 8.4 5 15c0 3.9 2 7 5 8.7V27c0 1.7 1.3 3 3 3h1v-3h2v3h4v-3h2v3h1c1.7 0 3-1.3 3-3v-3.3c3-1.7 5-4.8 5-8.7C31 8.4 25.2 3 18 3z"/><circle cx="12.5" cy="15.5" r="3.2" fill="#10141A"/><circle cx="23.5" cy="15.5" r="3.2" fill="#10141A"/><path fill="#10141A" d="M18 17l-2.2 4.2h4.4z"/></svg>`,
);
const TROPHY = svg(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><path fill="#FFB800" d="M9 5h18v7a9 9 0 0 1-18 0V5z"/><path fill="#FFD24D" d="M9 5h18v4a9 9 0 0 1-18 0V5z"/><path fill="#FFB800" d="M9 7H4v2c0 3.3 2.7 6 6 6v-3a3 3 0 0 1-3-3V7zm18 0h5v2c0 3.3-2.7 6-6 6v-3a3 3 0 0 0 3-3V7z"/><rect x="16" y="19" width="4" height="6" fill="#E69A00"/><rect x="11" y="25" width="14" height="3.4" rx="1" fill="#FFD24D"/><rect x="9" y="28" width="18" height="4" rx="1.6" fill="#FFB800"/></svg>`,
);

export function renderOg() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%", width: "100%", display: "flex", flexDirection: "column",
          justifyContent: "space-between", background: "#080A0F", color: "#fff",
          padding: "70px 76px", position: "relative", fontFamily: "sans-serif",
        }}
      >
        {/* ambient cyan glows, like the homepage */}
        <div style={{ position: "absolute", inset: 0, display: "flex",
          background: "radial-gradient(680px circle at 88% 8%, rgba(0,212,255,0.20), transparent 60%)" }} />
        <div style={{ position: "absolute", inset: 0, display: "flex",
          background: "radial-gradient(520px circle at 6% 96%, rgba(0,209,193,0.12), transparent 60%)" }} />

        {/* top: badge */}
        <div style={{ display: "flex" }}>
          <div style={{ display: "flex", fontSize: 24, fontWeight: 700, letterSpacing: 4, color: "#00D4FF",
            padding: "10px 22px", borderRadius: 999, background: "rgba(0,212,255,0.08)", border: "2px solid rgba(0,212,255,0.30)" }}>
            BORKY LABS
          </div>
        </div>

        {/* hero */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", lineHeight: 0.92 }}>
            <div style={{ display: "flex", fontSize: 184, fontWeight: 800, letterSpacing: -7,
              backgroundImage: "linear-gradient(135deg, #00D4FF 0%, #0090CC 100%)",
              backgroundClip: "text", WebkitBackgroundClip: "text", color: "transparent" }}>PREM</div>
          </div>
          <div style={{ display: "flex", lineHeight: 0.92, marginTop: -6 }}>
            <div style={{ display: "flex", fontSize: 184, fontWeight: 800, letterSpacing: -7, color: "#fff" }}>KILLER</div>
          </div>
          <div style={{ display: "flex", fontSize: 30, color: "#4A5568", letterSpacing: 6, marginTop: 18 }}>
            LAST MAN STANDING · PREMIER LEAGUE TRIVIA
          </div>
        </div>

        {/* bottom: lives + trophy */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <img src={HEART} width={48} height={48} />
            <img src={HEART} width={48} height={48} style={{ marginLeft: 10 }} />
            <img src={HEART} width={48} height={48} style={{ marginLeft: 10 }} />
            <img src={SKULL} width={48} height={48} style={{ marginLeft: 16, opacity: 0.55 }} />
            <div style={{ display: "flex", fontSize: 30, color: "#9BA3B8", marginLeft: 22 }}>
              3 lives each · up to 8 players
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center" }}>
            <img src={TROPHY} width={54} height={54} />
            <div style={{ display: "flex", fontSize: 30, fontWeight: 700, color: "#FFB800", marginLeft: 14 }}>
              Last one wins
            </div>
          </div>
        </div>
      </div>
    ),
    { ...ogSize },
  );
}
