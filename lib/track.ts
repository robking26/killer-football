// track.ts — fire-and-forget play-stat events to /api/track. Uses sendBeacon
// so it never blocks the game; a no-op on the server.
export function track(fields: string[]): void {
  if (typeof window === "undefined" || !fields.length) return;
  try {
    const body = JSON.stringify({ fields });
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
    } else {
      fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
    }
  } catch { /* ignore */ }
}
