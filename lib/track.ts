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
  post({ fields, ...identity() });
}

// Stable anonymous device id (no PII) for DAU/WAU/MAU.
function deviceId(): string {
  try {
    let id = localStorage.getItem("fk:uid");
    if (!id) { id = (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)) + Date.now().toString(36); localStorage.setItem("fk:uid", id); }
    return id;
  } catch { return "anon"; }
}

// ── Accounts bridge (dormant until sign-in ships) ─────────────────────────────
// Every event already carries the anon device id; when auth exists it should
// call setAccountId() once after sign-in. From then on events also carry `aid`,
// the server links anon→account, and the device's existing history (first/last
// seen, retention) is inherited instead of resetting to zero. No-op today.
function accountId(): string | undefined {
  try { return localStorage.getItem("fk:account") || undefined; } catch { return undefined; }
}
export function setAccountId(id: string): void { try { localStorage.setItem("fk:account", id); } catch { /* ignore */ } }
export function clearAccountId(): void { try { localStorage.removeItem("fk:account"); } catch { /* ignore */ } }

// Identity carried on every event: always the anon uid, plus the account id once set.
function identity(): { uid: string; aid?: string } {
  const aid = accountId();
  return aid ? { uid: deviceId(), aid } : { uid: deviceId() };
}

// Counts a unique active user for the day/week/month. Referrer lets the server
// classify traffic source; the `s` param (set on shared links) lets it credit
// traffic that arrived from a share.
export function trackVisit(): void {
  if (typeof window === "undefined") return;
  let ref = "", s = "";
  try { ref = document.referrer || ""; } catch { /* ignore */ }
  try { s = new URLSearchParams(window.location.search).get("s") || ""; } catch { /* ignore */ }
  post({ fields: ["visit"], ...identity(), ref, s });
}

// Tags a shared URL so the landing visit can be credited to a share (and to
// which surface: home page, lobby invite, …).
function appendShareTag(url: string, tag: string): string {
  try { const u = new URL(url); u.searchParams.set("s", tag); return u.toString(); }
  catch { return url + (url.includes("?") ? "&" : "?") + "s=" + tag; }
}

// Opens the native share sheet when available so we can detect a *completed*
// share (the promise resolves only when the OS confirms it went through),
// falling back to WhatsApp otherwise. Always records the click; records a
// completion only when confirmed. `tag` identifies the share surface.
export async function shareLink(opts: { url: string; text: string; title?: string; tag: string }): Promise<void> {
  if (typeof window === "undefined") return;
  const tagged = appendShareTag(opts.url, opts.tag);
  const message = `${opts.text} ${tagged}`;
  track(["share_clicked", `share_src:${opts.tag}`]);
  const nav = navigator as Navigator & { share?: (d: { title?: string; text?: string; url?: string }) => Promise<void> };
  if (nav.share) {
    try {
      await nav.share({ title: opts.title, text: opts.text, url: tagged });
      track(["share_completed", `share_done:${opts.tag}`]);
    } catch { /* user cancelled or share dismissed — counts as a click only */ }
    return;
  }
  // Desktop / no Web Share API: WhatsApp. Completion isn't observable here.
  window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank");
}

// Records a WhatsApp-only share (e.g. a branded WhatsApp button) and returns
// the tagged URL to share. Completion can't be observed via wa.me.
export function trackShareTag(tag: string, url: string): string {
  if (typeof window !== "undefined") track(["share_clicked", `share_src:${tag}`]);
  return appendShareTag(url, tag);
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
  post({ q: { id: questionId(q.text), text: q.text.slice(0, 160), difficulty: q.difficulty, variant: q.variant, outcome: q.outcome, ms: q.ms, elim: q.elim }, ...identity() });
}

// ── Growth funnel ─────────────────────────────────────────────────────────────
// Per-device journey flags (localStorage) power the conversion metrics on the
// growth dashboard. Anonymous; improves once accounts land (identity bridge).
function lsGet(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
function lsSet(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* ignore */ } }

// Records `field` once per device the first time the user reaches a milestone.
function markOnce(flag: string, field: string): void {
  if (typeof window === "undefined" || lsGet(flag)) return;
  lsSet(flag, "1");
  track([field]);
}
// On conversion: if the user previously hit `haveFlag` and hasn't converted, count it once.
function convertOnce(haveFlag: string, doneFlag: string, field: string): void {
  if (typeof window === "undefined" || !lsGet(haveFlag) || lsGet(doneFlag)) return;
  lsSet(doneFlag, "1");
  track([field]);
}

export const markBotPlayer = () => markOnce("fk:botplayer", "g_botplayer");
export const markWinner = () => markOnce("fk:winner", "g_winner");
export const markKillerWin = () => markOnce("fk:killerwin", "g_killerwin");
export const markJoiner = () => markOnce("fk:joiner", "g_joiner");

// A room was created — count it, plus any pending journey conversions.
export function trackRoomCreated(): void {
  if (typeof window === "undefined") return;
  track(["room_created"]);
  convertOnce("fk:botplayer", "fk:bot_room", "g_bot_room");
  convertOnce("fk:winner", "fk:winner_room", "g_winner_room");
  convertOnce("fk:killerwin", "fk:killer_room", "g_killer_room");
  convertOnce("fk:joiner", "fk:joiner_room", "g_joiner_room");
}

// Network room size (human players) at game start — feeds avg players/room.
export function trackRoomSize(humans: number): void {
  if (typeof window === "undefined") return;
  track([`room_size:${Math.max(1, Math.min(8, humans | 0))}`]);
}

// First answer this page-load (activation): visitor → first answer submitted.
let firstAnswerSent = false;
export function trackFirstAnswer(): void {
  if (typeof window === "undefined" || firstAnswerSent) return;
  firstAnswerSent = true;
  track(["first_answer"]);
}

// Session length bucket, sent on page hide.
export function trackSessionEnd(startMs: number): void {
  if (typeof window === "undefined") return;
  const m = (Date.now() - startMs) / 60000;
  const b = m < 1 ? "u1" : m < 3 ? "1_3" : m < 5 ? "3_5" : m < 10 ? "5_10" : "10p";
  track([`sess:${b}`]);
}
