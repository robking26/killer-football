"use client";
// Root error boundary — catches errors that escape the layout itself.
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("[global error]", error); }, [error]);
  return (
    <html>
      <body style={{ margin: 0, background: "#0E0A24", color: "#fff", fontFamily: "system-ui, sans-serif" }}>
        <div style={{ position: "fixed", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
          <div style={{ fontSize: 44 }}>😵</div>
          <h1 style={{ fontSize: 22, fontWeight: 900, textTransform: "uppercase", marginTop: 8 }}>Something broke</h1>
          <p style={{ color: "#B6B0D2", fontSize: 14, marginTop: 8, maxWidth: 360 }}>{error?.message || "An unexpected error occurred."}</p>
          {error?.digest && <p style={{ color: "#8C86B2", fontSize: 11, marginTop: 6 }}>digest: {error.digest}</p>}
          <button onClick={reset} style={{ marginTop: 22, padding: "12px 20px", borderRadius: 14, background: "#1A1338", border: "1px solid #2F2656", color: "#fff", fontWeight: 700 }}>Try again</button>
        </div>
      </body>
    </html>
  );
}
