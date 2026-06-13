import { NextRequest, NextResponse } from "next/server";
import { record } from "@/lib/statsStore";

// Only known event fields may be incremented (this endpoint is public).
const OK = /^(visit|games_started|games_completed|answers_correct|answers_wrong|answers_timeout|killer_taken|killer_won|share_clicked|elim_round:(1[0-5]|[1-9])|mode:(local|bots|network)|variant:(pl|wc)|diff:(rookie|decent|brutal))$/;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const fields = (Array.isArray(body.fields) ? body.fields : [])
      .filter((f: unknown): f is string => typeof f === "string" && OK.test(f))
      .slice(0, 8);
    const uid = typeof body.uid === "string" ? body.uid.slice(0, 40) : undefined;
    if (fields.length) await record(fields, uid);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
