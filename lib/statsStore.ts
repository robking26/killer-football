// statsStore.ts — play-stat aggregates in Vercel KV / Upstash Redis.
//   stats            HASH   field -> count  (lifetime counters)
//   daily:<field>    HASH   YYYY-MM-DD -> count  (trend series)
//   dau|wau|mau:<k>  SET    device ids (TTL)     -> SCARD = active users
// Atomic HINCRBY / SADD; falls back to an in-memory shim when KV isn't set up.
const REST_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REST_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

// Fields that also get a per-day series for trends/sparklines.
const DAILY = new Set([
  "visit", "games_started", "games_completed",
  "answers_correct", "answers_wrong", "answers_timeout",
  "killer_taken", "killer_won", "share_clicked", "share_completed", "share_visit",
]);

export function statsConfigured(): boolean { return !!(REST_URL && REST_TOKEN); }

// ── in-memory fallback (dev / no KV) ──────────────────────────────────────────
const memH: Record<string, Record<string, number>> = {};
const memS: Record<string, Set<string>> = {};
const memHS: Record<string, Record<string, string>> = {};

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

function hincr(key: string, field: string) {
  if (!statsConfigured()) { (memH[key] ??= {})[field] = ((memH[key]?.[field]) || 0) + 1; return Promise.resolve(); }
  return kv(["HINCRBY", key, field, 1]);
}
function sadd(key: string, member: string, ttl: number) {
  if (!statsConfigured()) { (memS[key] ??= new Set()).add(member); return Promise.resolve(); }
  return Promise.all([kv(["SADD", key, member]), kv(["EXPIRE", key, ttl])]);
}
function hincrBy(key: string, field: string, by: number) {
  if (!statsConfigured()) { (memH[key] ??= {})[field] = ((memH[key]?.[field]) || 0) + by; return Promise.resolve(); }
  return kv(["HINCRBY", key, field, by]);
}
function hset(key: string, field: string, val: string) {
  if (!statsConfigured()) { (memHS[key] ??= {})[field] = val; return Promise.resolve(); }
  return kv(["HSET", key, field, val]);
}
// SADD that reports whether the member was newly added (1 = new).
async function saddNew(key: string, member: string): Promise<boolean> {
  if (!statsConfigured()) {
    const set = (memS[key] ??= new Set());
    if (set.has(member)) return false;
    set.add(member); return true;
  }
  return Number(await kv(["SADD", key, member])) === 1;
}
// Size of the intersection of two sets (for cohort retention).
async function sinterCard(a: string, b: string): Promise<number> {
  if (!statsConfigured()) {
    const sa = memS[a], sb = memS[b];
    if (!sa || !sb) return 0;
    let c = 0; for (const m of sa) if (sb.has(m)) c++; return c;
  }
  return Number(await kv(["SINTERCARD", 2, a, b])) || 0;
}

export function dayKey(d = new Date()): string { return d.toISOString().slice(0, 10); }
export function monthKey(d = new Date()): string { return d.toISOString().slice(0, 7); }
export function weekKey(d = new Date()): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const wk = Math.ceil((((t.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(wk).padStart(2, "0")}`;
}

// ── ingest ───────────────────────────────────────────────────────────────────
const RETAIN_TTL = 60 * 60 * 24 * 45; // keep daily-active sets ~45d for retention

export async function record(fields: string[], uid?: string, aid?: string): Promise<void> {
  const today = dayKey();
  const ops: Promise<unknown>[] = [];
  for (const f of fields) {
    ops.push(hincr("stats", f));
    if (DAILY.has(f)) ops.push(hincr(`daily:${f}`, today));
  }
  // Accounts bridge: link anon device → account id once sign-in provides one.
  // `aid` is never set until auth ships, so this is dormant (zero extra writes).
  if (uid && aid) ops.push(hset("identity", uid, aid));
  if (uid && fields.includes("visit")) {
    // Daily-active set doubles as the retention cohort source, so keep it ~45d.
    ops.push(sadd(`dau:${today}`, uid, RETAIN_TTL));
    ops.push(sadd(`wau:${weekKey()}`, uid, 60 * 60 * 24 * 14));
    ops.push(sadd(`mau:${monthKey()}`, uid, 60 * 60 * 24 * 45));
    // Retention bookkeeping: global users set tells us new vs returning;
    // first/last seen + per-day "new" cohort sets power the cohort table.
    ops.push(hset("user:last", uid, today));
    const isNew = await saddNew("users", uid);
    if (isNew) {
      ops.push(hset("user:first", uid, today));
      ops.push(sadd(`new:${today}`, uid, RETAIN_TTL));
      ops.push(hincr("stats", "new_users"));
      ops.push(hincr("daily:new_users", today));
    }
  }
  await Promise.all(ops);
}

// ── per-question quality ──────────────────────────────────────────────────────
export interface QEvent { id: string; text: string; difficulty: number; variant: string; outcome: "correct" | "wrong" | "timeout"; ms: number; elim: boolean }
export interface QStat { id: string; text: string; difficulty: number; variant: string; seen: number; correct: number; wrong: number; timeout: number; elim: number; correctPct: number; avgMs: number }

export async function recordQuestion(q: QEvent): Promise<void> {
  const ops: Promise<unknown>[] = [
    hset("q:meta", q.id, JSON.stringify({ t: q.text, d: q.difficulty, v: q.variant })),
    hincrBy("q:seen", q.id, 1),
    hincrBy(`q:${q.outcome}`, q.id, 1),
    hincrBy("q:ms", q.id, Math.round(q.ms)),
  ];
  if (q.elim) ops.push(hincrBy("q:elim", q.id, 1));
  await Promise.all(ops);
}

async function hgetallRaw(key: string): Promise<Record<string, string>> {
  if (!statsConfigured()) return { ...(memHS[key] || {}) };
  const res = await kv(["HGETALL", key]);
  const out: Record<string, string> = {};
  if (Array.isArray(res)) for (let i = 0; i < res.length; i += 2) out[String(res[i])] = String(res[i + 1]);
  else if (res && typeof res === "object") for (const [k, v] of Object.entries(res as Record<string, unknown>)) out[k] = String(v);
  return out;
}

export async function getQuestions(): Promise<QStat[]> {
  const [meta, seen, correct, wrong, timeout, ms, elim] = await Promise.all([
    hgetallRaw("q:meta"), getHash("q:seen"), getHash("q:correct"), getHash("q:wrong"), getHash("q:timeout"), getHash("q:ms"), getHash("q:elim"),
  ]);
  const out: QStat[] = [];
  for (const id of Object.keys(meta)) {
    let m: { t: string; d: number; v: string };
    try { m = JSON.parse(meta[id]); } catch { continue; }
    const s = seen[id] || 0;
    const c = correct[id] || 0, w = wrong[id] || 0, to = timeout[id] || 0;
    const answered = c + w + to;
    out.push({ id, text: m.t, difficulty: m.d, variant: m.v, seen: s, correct: c, wrong: w, timeout: to, elim: elim[id] || 0,
      correctPct: answered ? Math.round((c / answered) * 100) : 0, avgMs: answered ? Math.round((ms[id] || 0) / answered) : 0 });
  }
  return out;
}

// ── reads ────────────────────────────────────────────────────────────────────
async function getHash(key: string): Promise<Record<string, number>> {
  if (!statsConfigured()) return { ...(memH[key] || {}) };
  return asObj(await kv(["HGETALL", key]));
}
function asObj(res: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (Array.isArray(res)) for (let i = 0; i < res.length; i += 2) out[String(res[i])] = Number(res[i + 1]) || 0;
  else if (res && typeof res === "object") for (const [k, v] of Object.entries(res as Record<string, unknown>)) out[k] = Number(v) || 0;
  return out;
}

export async function getStats(): Promise<Record<string, number>> {
  if (!statsConfigured()) return { ...(memH["stats"] || {}) };
  return asObj(await kv(["HGETALL", "stats"]));
}

/** Daily counts for a metric, last `days` days, oldest→newest. */
export async function getSeries(metric: string, days = 14): Promise<{ date: string; value: number }[]> {
  const map = statsConfigured() ? asObj(await kv(["HGETALL", `daily:${metric}`])) : (memH[`daily:${metric}`] || {});
  const out: { date: string; value: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(); d.setUTCDate(d.getUTCDate() - i);
    const k = dayKey(d);
    out.push({ date: k, value: map[k] || 0 });
  }
  return out;
}

async function scard(key: string): Promise<number> {
  if (!statsConfigured()) return memS[key]?.size || 0;
  return Number(await kv(["SCARD", key])) || 0;
}

export async function getActive(): Promise<{ dau: number; dauPrev: number; wau: number; mau: number }> {
  const yest = new Date(); yest.setUTCDate(yest.getUTCDate() - 1);
  const [dau, dauPrev, wau, mau] = await Promise.all([
    scard(`dau:${dayKey()}`), scard(`dau:${dayKey(yest)}`),
    scard(`wau:${weekKey()}`), scard(`mau:${monthKey()}`),
  ]);
  return { dau, dauPrev, wau, mau };
}

// ── retention & return visits ──────────────────────────────────────────────────
export interface Cohort { date: string; size: number; d1: number; d7: number | null }
export interface Retention {
  totalUsers: number;        // all unique devices ever seen
  newToday: number;
  returningToday: number;    // active today but first seen before today
  returnedUsers: number;     // users who came back on a later day at least once
  returnRate: number;        // returnedUsers / totalUsers, %
  cohorts: Cohort[];         // last ~7 daily cohorts, newest first
}

function shift(date: string, days: number): string {
  const d = new Date(date + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + days);
  return dayKey(d);
}

export async function getRetention(): Promise<Retention> {
  const today = dayKey();
  const [totalUsers, dauToday, newToday, first, last] = await Promise.all([
    scard("users"), scard(`dau:${today}`), scard(`new:${today}`),
    hgetallRaw("user:first"), hgetallRaw("user:last"),
  ]);
  const returningToday = Math.max(0, dauToday - newToday);

  // Returned-at-all: a device whose last-seen day is after its first-seen day.
  let returnedUsers = 0;
  for (const id of Object.keys(first)) if (last[id] && last[id] > first[id]) returnedUsers++;
  const returnRate = totalUsers ? Math.round((returnedUsers / totalUsers) * 100) : 0;

  // Daily cohorts: of the users first seen on day D, how many were active again
  // on D+1 (and D+7, once that day has passed)?
  const cohorts: Cohort[] = [];
  for (let i = 1; i <= 7; i++) {
    const d = shift(today, -i);
    const size = await scard(`new:${d}`);
    if (!size) continue;
    const d1 = await sinterCard(`new:${d}`, `dau:${shift(d, 1)}`);
    const d7 = shift(d, 7) <= today ? await sinterCard(`new:${d}`, `dau:${shift(d, 7)}`) : null;
    cohorts.push({
      date: d, size,
      d1: Math.round((d1 / size) * 100),
      d7: d7 === null ? null : Math.round((d7 / size) * 100),
    });
  }
  return { totalUsers, newToday, returningToday, returnedUsers, returnRate, cohorts };
}
