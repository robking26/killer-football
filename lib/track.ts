// track.ts — fire-and-forget play-stat events to /api/track. Uses sendBeacon so
// it never blocks the game; a no-op on the server.
function post(body: object) {
  try {
    const json = JSON.stringify(body);
    if (navigator.sendBeacon) navigator.sendBeacon("/api/track", new Blob([json], { type: "application/json" }));
    else fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: json, keepalive: true }).catch(() => {});
  } catch { /* ignore */ }
}

export function track(fields: string[]): void {
  if (typeof window === "undefined" || !fields.length) return;
  post({ fields });
}

// Stable anonymous device id (no PII) for DAU/WAU/MAU.
function deviceId(): string {
  try {
    let id = localStorage.getItem("fk:uid");
    if (!id) { id = (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)) + Date.now().toString(36); localStorage.setItem("fk:uid", id); }
    return id;
  } catch { return "anon"; }
}

// Counts a unique active user for the day/week/month.
export function trackVisit(): void {
  if (typeof window === "undefined") return;
  post({ fields: ["visit"], uid: deviceId() });
}
