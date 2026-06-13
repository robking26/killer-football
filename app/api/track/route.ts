import { NextRequest, NextResponse } from "next/server";
import { bumpStats } from "@/lib/statsStore";

// Only known event fields may be incremented (this endpoint is public).
const OK = /^(games_started|games_completed|killer_taken|killer_won|mode:(local|bots|network)|variant:(pl|wc)|diff:(rookie|decent|brutal))$/;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const fields = (Array.isArray(body.fields) ? body.fields : [])
      .filter((f: unknown): f is string => typeof f === "string" && OK.test(f))
      .slice(0, 8);
    if (fields.length) await bumpStats(fields);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
