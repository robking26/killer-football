// feedbackStore.ts — server-side storage for feedback submissions.
// Persists to Vercel KV / Upstash Redis (via its REST API — no extra dependency)
// when the env vars are present; otherwise falls back to an in-memory list
// (ephemeral, fine for local dev). To enable persistence in production, add a
// KV / Upstash store in Vercel and it injects KV_REST_API_URL + KV_REST_API_TOKEN.
export interface Feedback {
  id: string;
  type: "bug" | "feedback" | "other";
  message: string;
  name?: string;
  email?: string;
  emailConsent?: boolean; // ticked = OK to email for marketing/updates
  contact?: string; // legacy single-field records
  variant?: string;
  ts: number;
  ua?: string;
}

const REST_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REST_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY = "feedback:list";
const mem: Feedback[] = [];

export function kvConfigured(): boolean {
  return !!(REST_URL && REST_TOKEN);
}

async function kv(cmd: (string | number)[]): Promise<unknown> {
  const r = await fetch(REST_URL as string, {
    method: "POST",
    headers: { Authorization: `Bearer ${REST_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`KV ${r.status}`);
  return (await r.json()).result;
}

export async function addFeedback(f: Feedback): Promise<void> {
  if (!kvConfigured()) { mem.unshift(f); return; }
  await kv(["LPUSH", KEY, JSON.stringify(f)]);
  await kv(["LTRIM", KEY, 0, 999]); // keep the most recent 1000
}

export async function listFeedback(limit = 300): Promise<Feedback[]> {
  if (!kvConfigured()) return mem.slice(0, limit);
  const res = (await kv(["LRANGE", KEY, 0, limit - 1])) as string[];
  return res
    .map((s) => { try { return JSON.parse(s) as Feedback; } catch { return null; } })
    .filter((x): x is Feedback => !!x);
}
