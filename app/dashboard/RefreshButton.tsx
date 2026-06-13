"use client";
// RefreshButton — re-runs the (force-dynamic) dashboard server render in place
// via router.refresh(), so the numbers update without a blank full-page reload.
// The icon spins and a top progress bar shows while the refresh is in flight.
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

export default function RefreshButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [active, setActive] = useState(false);

  const refresh = () => {
    setActive(true);
    startTransition(() => router.refresh());
  };

  // Hold the spin a beat after the new data lands so the update is perceptible.
  useEffect(() => {
    if (!isPending && active) {
      const t = setTimeout(() => setActive(false), 450);
      return () => clearTimeout(t);
    }
  }, [isPending, active]);

  const busy = isPending || active;

  return (
    <>
      {busy && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, height: 3, zIndex: 100,
          background: "linear-gradient(90deg, transparent, #04F5FF, transparent)", backgroundSize: "200% 100%",
          animation: "dashBar 0.9s linear infinite" }} />
      )}
      <button onClick={refresh} disabled={busy}
        style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "#15131F",
          border: "1px solid #272340", borderRadius: 12, padding: "10px 14px", color: "#fff",
          fontSize: 13, fontWeight: 700, cursor: busy ? "default" : "pointer", opacity: busy ? 0.85 : 1 }}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#04F5FF" strokeWidth="2.4"
          strokeLinecap="round" strokeLinejoin="round"
          style={{ animation: busy ? "dashSpin 0.7s linear infinite" : "none", transformOrigin: "center" }}>
          <polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" />
          <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
        </svg>
        {busy ? "Refreshing…" : "Refresh"}
      </button>
    </>
  );
}
