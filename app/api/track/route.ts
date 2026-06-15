import { NextRequest, NextResponse } from "next/server";
import { record, recordQuestion, QEvent } from "@/lib/statsStore";

// Only known counter fields may be incremented (this endpoint is public).
const OK = /^(visit|games_started|games_completed|answers_correct|answers_wrong|answers_timeout|killer_taken|killer_won|share_clicked|share_completed|share_src:[a-z]{1,8}|share_done:[a-z]{1,8}|elim_play_again|elim_play_on|elim_round:(1[0-5]|[1-9])|mode:(local|bots|network)|variant:(pl|wc)|diff:(rookie|decent|brutal)|room_created|room_joined|room_size:[1-8]|first_answer|g_(botplayer|bot_room|winner|winner_room|killerwin|killer_room|joiner|joiner_room)|sess:(u1|1_3|3_5|5_10|10p))$/;

function device(ua: string): string {
  if (/ipad|tablet/i.test(ua)) return "tablet";
  if (/mobile|android|iphone|ipod/i.test(ua)) return "mobile";
  return "desktop";
}
function browser(ua: string): string {
  if (/edg/i.test(ua)) return "edge";
  if (/opr|opera/i.test(ua)) return "opera";
  if (/firefox|fxios/i.test(ua)) return "firefox";
  if (/chrome|crios/i.test(ua)) return "chrome";
  if (/safari/i.test(ua)) return "safari";
  return "other";
}
function source(ref: string): string {
  const r = ref.toLowerCase();
  if (!r) return "direct";
  if (/whatsapp|wa\.me|facebook|fb\.|instagram|t\.co|twitter|x\.com|reddit|tiktok|linkedin|snapchat|telegram/.test(r)) return "social";
  if (/google|bing|duckduckgo|yahoo|ecosia|search/.test(r)) return "search";
  if (/footballkiller\.com|localhost/.test(r)) return "direct";
  return "referral";
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Per-question quality event.
    if (body.q && typeof body.q === "object") {
      const q = body.q;
      const valid = typeof q.id === "string" && /^[a-z0-9]{1,12}$/.test(q.id)
        && typeof q.text === "string"
        && (q.outcome === "correct" || q.outcome === "wrong" || q.outcome === "timeout");
      if (valid) {
        const ev: QEvent = {
          id: q.id, text: String(q.text).slice(0, 160),
          difficulty: Math.max(1, Math.min(8, Number(q.difficulty) || 1)),
          variant: q.variant === "wc" ? "wc" : "pl",
          outcome: q.outcome, ms: Math.max(0, Math.min(120000, Number(q.ms) || 0)), elim: !!q.elim,
        };
        await recordQuestion(ev);
      }
      return NextResponse.json({ ok: true });
    }

    const fields = (Array.isArray(body.fields) ? body.fields : [])
      .filter((f: unknown): f is string => typeof f === "string" && OK.test(f))
      .slice(0, 8);
    const uid = typeof body.uid === "string" ? body.uid.slice(0, 40) : undefined;
    // Account id is absent until sign-in ships; when present the store links
    // it to the anon device id so prior history carries over. No-op today.
    const aid = typeof body.aid === "string" && /^[A-Za-z0-9_.-]{1,64}$/.test(body.aid) ? body.aid : undefined;

    // On a visit, capture audience dimensions server-side (trusted).
    const extra: string[] = [];
    if (fields.includes("visit")) {
      const ua = req.headers.get("user-agent") || "";
      const cc = (req.headers.get("x-vercel-ip-country") || "ZZ").toUpperCase();
      extra.push(`device:${device(ua)}`, `browser:${browser(ua)}`,
        `country:${/^[A-Z]{2}$/.test(cc) ? cc : "ZZ"}`);
      // A shared link carries `?s=<surface>` — credit the visit to the share
      // (and to which surface) rather than the referrer-based source.
      const sTag = typeof body.s === "string" && /^[a-z]{1,8}$/.test(body.s) ? body.s : "";
      if (sTag) extra.push("share_visit", "src:share", `share_in:${sTag}`);
      else extra.push(`src:${source(typeof body.ref === "string" ? body.ref : "")}`);
    }

    if (fields.length) await record([...fields, ...extra], uid, aid);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
