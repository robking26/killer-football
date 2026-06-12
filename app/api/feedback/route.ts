import { NextRequest, NextResponse } from "next/server";
import { addFeedback, Feedback } from "@/lib/feedbackStore";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const type: Feedback["type"] = body.type === "bug" || body.type === "other" ? body.type : "feedback";
    const message = String(body.message || "").trim().slice(0, 4000);
    const name = String(body.name || "").trim().slice(0, 80);
    if (!name) return NextResponse.json({ ok: false, error: "Name required" }, { status: 400 });
    if (!message) return NextResponse.json({ ok: false, error: "Message required" }, { status: 400 });

    const email = String(body.email || "").trim().slice(0, 200) || undefined;
    const f: Feedback = {
      id: Math.random().toString(36).slice(2, 10),
      type,
      message,
      name,
      email,
      emailConsent: !!email && body.emailConsent === true,
      variant: String(body.variant || "").slice(0, 20) || undefined,
      ts: Date.now(),
      ua: req.headers.get("user-agent")?.slice(0, 200) || undefined,
    };
    await addFeedback(f);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[feedback]", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
