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

// Counts a unique active user for the day/week/month. Referrer lets the server
// classify traffic source (social / search / referral / direct).
export function trackVisit(): void {
  if (typeof window === "undefined") return;
  let ref = "";
  try { ref = document.referrer || ""; } catch { /* ignore */ }
  post({ fields: ["visit"], uid: deviceId(), ref });
}

// Stable id for a procedurally-generated question, derived from its text. The
// same constraints produce the same description, so recurring questions
// aggregate. djb2 → base36, capped to the [a-z0-9]{1,12} the API accepts.
export function questionId(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36).slice(0, 12);
}

export interface TrackQuestion {
  text: string;
  difficulty: number;
  variant: string;
  outcome: "correct" | "wrong" | "timeout";
  ms: number;
  elim: boolean;
}

// Fire-and-forget per-question quality event (host only — it owns validation).
export function trackQuestion(q: TrackQuestion): void {
  if (typeof window === "undefined" || !q.text) return;
  post({ q: { id: questionId(q.text), text: q.text.slice(0, 160), difficulty: q.difficulty, variant: q.variant, outcome: q.outcome, ms: q.ms, elim: q.elim } });
}
