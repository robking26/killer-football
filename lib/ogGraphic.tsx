import { ImageResponse } from "next/og";

export const ogSize = { width: 1200, height: 630 };
export const ogAlt = "Prem Killer — Premier League last-man-standing trivia";

// Branded share card shown when a /killer link is posted (WhatsApp, etc.).
export function renderOg() {
  const heart = (dim?: boolean) => ({
    width: 34, height: 34, borderRadius: "50%",
    background: dim ? "#222B36" : "#FF3B3B",
    boxShadow: dim ? "none" : "0 0 18px rgba(255,59,59,0.55)",
  });

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%", width: "100%", display: "flex", flexDirection: "column",
          justifyContent: "space-between", background: "#080A0F", color: "#fff",
          padding: "72px 76px", position: "relative", fontFamily: "sans-serif",
        }}
      >
        {/* cyan glow */}
        <div style={{ position: "absolute", inset: 0, display: "flex",
          background: "radial-gradient(700px circle at 86% 12%, rgba(0,212,255,0.22), transparent 60%)" }} />

        {/* top */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 26, letterSpacing: 8, color: "#00D4FF", fontWeight: 700 }}>
            PREMIER LEAGUE TRIVIA
          </div>
          <div style={{ display: "flex", marginTop: 14, lineHeight: 1 }}>
            <div style={{ display: "flex", fontSize: 168, fontWeight: 800, color: "#00D4FF", letterSpacing: -4 }}>PREM</div>
            <div style={{ display: "flex", fontSize: 168, fontWeight: 800, color: "#fff", letterSpacing: -4, marginLeft: 28 }}>KILLER</div>
          </div>
          <div style={{ display: "flex", fontSize: 40, color: "#9BA3B8", marginTop: 8 }}>
            Last man standing
          </div>
        </div>

        {/* lives */}
        <div style={{ display: "flex", alignItems: "center" }}>
          <div style={{ display: "flex", gap: 12 }}>
            <div style={heart()} /><div style={heart()} /><div style={heart()} /><div style={heart(true)} />
          </div>
          <div style={{ display: "flex", fontSize: 30, color: "#9BA3B8", marginLeft: 22 }}>
            3 lives · a wrong answer costs one · 0 = eliminated
          </div>
        </div>

        {/* bottom pills */}
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ display: "flex", fontSize: 28, color: "#fff", padding: "12px 26px", borderRadius: 999,
            background: "#161B23", border: "1px solid #2A3340" }}>Up to 8 players</div>
          <div style={{ display: "flex", fontSize: 28, color: "#fff", padding: "12px 26px", borderRadius: 999,
            background: "#161B23", border: "1px solid #2A3340" }}>Join with a 4-letter code</div>
        </div>
      </div>
    ),
    { ...ogSize },
  );
}
