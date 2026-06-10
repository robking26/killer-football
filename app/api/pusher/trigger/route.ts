import { NextRequest, NextResponse } from "next/server";
import Pusher from "pusher";

export async function POST(req: NextRequest) {
  const appId = process.env.PUSHER_APP_ID;
  const key = process.env.PUSHER_KEY;
  const secret = process.env.PUSHER_SECRET;
  const cluster = process.env.PUSHER_CLUSTER;

  if (!appId || !key || !secret || !cluster) {
    return NextResponse.json({ error: "Pusher not configured" }, { status: 500 });
  }

  const pusher = new Pusher({ appId, key, secret, cluster, useTLS: true });

  const { channel, event, data } = await req.json();

  if (!channel || !event) {
    return NextResponse.json({ error: "Missing channel or event" }, { status: 400 });
  }

  await pusher.trigger(channel, event, data);
  return NextResponse.json({ ok: true });
}
