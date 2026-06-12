"use client";
// Error boundary — surfaces the real client-side error (and a recovery path)
// instead of Next's opaque "a client-side exception has occurred" screen.
import { useEffect } from "react";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("[app error]", error); }, [error]);
  return (
    <div style={{ position: "fixed", inset: 0, overflowY: "auto", background: "#0E0A24", color: "#fff",
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
      <div style={{ fontSize: 44 }}>😵</div>
      <h1 className="font-display" style={{ fontSize: 24, fontWeight: 900, textTransform: "uppercase", marginTop: 8 }}>Something broke</h1>
      <p style={{ color: "#B6B0D2", fontSize: 14, marginTop: 8, maxWidth: 360 }}>
        {error?.message || "An unexpected error occurred."}
      </p>
      {error?.digest && <p style={{ color: "#8C86B2", fontSize: 11, marginTop: 6 }}>digest: {error.digest}</p>}
      <div style={{ display: "flex", gap: 10, marginTop: 22 }}>
        <button onClick={reset} style={{ padding: "12px 20px", borderRadius: 14, background: "#1A1338", border: "1px solid #2F2656", color: "#fff", fontWeight: 700 }}>Try again</button>
        <a href="/killer/test" style={{ padding: "12px 20px", borderRadius: 14, background: "linear-gradient(135deg,#04F5FF,#00FF85)", color: "#08121f", fontWeight: 800, textDecoration: "none" }}>Home</a>
      </div>
    </div>
  );
}
