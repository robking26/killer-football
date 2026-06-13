// statsStore.ts — server-side play-stat counters in Vercel KV / Upstash Redis
// (same store as feedback). Atomic HINCRBY per event; falls back to in-memory
// when KV isn't configured. Mirrors feedbackStore's connection approach.
const REST_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REST_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY = "stats";
const mem: Record<string, number> = {};

export function statsConfigured(): boolean {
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

export async function bumpStats(fields: string[]): Promise<void> {
  if (!fields.length) return;
  if (!statsConfigured()) { for (const f of fields) mem[f] = (mem[f] || 0) + 1; return; }
  await Promise.all(fields.map((f) => kv(["HINCRBY", KEY, f, 1])));
}

export async function getStats(): Promise<Record<string, number>> {
  if (!statsConfigured()) return { ...mem };
  const res = await kv(["HGETALL", KEY]);
  const out: Record<string, number> = {};
  if (Array.isArray(res)) {
    for (let i = 0; i < res.length; i += 2) out[String(res[i])] = Number(res[i + 1]) || 0;
  } else if (res && typeof res === "object") {
    for (const [k, v] of Object.entries(res as Record<string, unknown>)) out[k] = Number(v) || 0;
  }
  return out;
}
